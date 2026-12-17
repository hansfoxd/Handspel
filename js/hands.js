// Camera + MediaPipe Hand Landmarker, fully local (./wasm and ./models).
// Produces up to two hands in mirrored, screen-normalised coordinates plus
// per-hand gesture state (extended fingers, pinch, fist).

import { FilesetResolver, HandLandmarker } from '../vendor/vision_bundle.mjs';

const FINGERS = [[1, 2, 3, 4], [5, 6, 7, 8], [9, 10, 11, 12], [13, 14, 15, 16], [17, 18, 19, 20]];

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
// Cosine of the bend between segment a→b and segment b→c (1 = straight).
function straightness(a, b, c) {
  const ux = b.x - a.x, uy = b.y - a.y, uz = b.z - a.z;
  const vx = c.x - b.x, vy = c.y - b.y, vz = c.z - b.z;
  const d = Math.hypot(ux, uy, uz) * Math.hypot(vx, vy, vz);
  return d ? (ux * vx + uy * vy + uz * vz) / d : 0;
}

// Works on world landmarks (metric, hand-centred) so the result does not
// depend on where the hand is in frame or how it is rotated.
export function classifyHand(w, out, wasPinching = false) {
  const palm = dist(w[0], w[9]);
  const ext = out.ext;
  // Thumb: straight, and its tip is further from the pinky knuckle than its
  // own middle joint is (false when it is folded across the palm).
  ext[0] = straightness(w[2], w[3], w[4]) > 0.55
    && dist(w[4], w[17]) > dist(w[3], w[17]) * 1.04
    && dist(w[4], w[5]) > palm * 0.42;
  for (let f = 1; f < 5; f++) {
    const [m, p, d, t] = FINGERS[f];
    ext[f] = straightness(w[m], w[p], w[t]) > 0.45 && dist(w[t], w[0]) > dist(w[p], w[0]) * 1.08;
  }
  out.count = ext[0] + ext[1] + ext[2] + ext[3] + ext[4];
  out.fist = !ext[1] && !ext[2] && !ext[3] && !ext[4];
  const pinchGap = dist(w[4], w[8]) / palm;
  out.pinch = !out.fist && pinchGap < (wasPinching ? 0.42 : 0.28);
  return out;
}

function makeSlot() {
  return {
    active: false, misses: 0,
    pts: new Float32Array(63),          // mirrored screen-normalised x, y and relative z
    ext: [false, false, false, false, false],
    count: 0, pinch: false, fist: false,
  };
}

export class HandTracker {
  constructor() {
    this.landmarker = null;
    this.delegate = '';
    this.facing = 'environment';        // 'environment' = back camera, 'user' = front camera
    this.video = null;
    this.stream = null;
    this.slots = [makeSlot(), makeSlot()];
    this.fresh = false;                 // true on frames where a new detection ran
    this.viewAspect = 1;
    this.lastVideoTime = -1;
    this.detPerSec = 0; this._detN = 0; this._detT = 0;
    this.smoothing = 0.6;               // 1 = raw landmarks, lower = steadier
    this.error = ''; this.failures = 0; this.switching = false; this.lastDetect = 0;
  }

  make(delegate) {
    return HandLandmarker.createFromOptions(this.fileset, {
      baseOptions: { modelAssetPath: './models/hand_landmarker.task', delegate },
      runningMode: 'VIDEO',
      numHands: 2,
      minHandDetectionConfidence: 0.5,
      minHandPresenceConfidence: 0.5,
      minTrackingConfidence: 0.5,
    });
  }

  async init() {
    this.fileset = await FilesetResolver.forVisionTasks('./wasm');
    try {
      this.landmarker = await this.make('GPU');
      this.delegate = 'GPU';
    } catch (err) {
      this.landmarker = await this.make('CPU');
      this.delegate = 'CPU';
    }
  }

  // Swap between the fast GPU path and the slower but more compatible CPU
  // path. Some phones accept the GPU path and then never find a hand.
  async setDelegate(delegate) {
    if (this.switching || !this.fileset) return;
    this.switching = true;
    const old = this.landmarker;
    this.landmarker = null;
    try {
      if (old) old.close();
      this.landmarker = await this.make(delegate);
      this.delegate = delegate;
      this.error = ''; this.failures = 0;
    } catch (err) {
      this.error = String(err && err.message || err);
    }
    for (const s of this.slots) s.active = false;
    this.switching = false;
  }

  async startCamera(video) {
    if (this.stream) return;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error('Camera needs HTTPS or localhost');
    }
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: this.facing, width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30, max: 30 } },
    });
    // Trust what the phone actually opened; only the front camera is mirrored.
    const got = this.stream.getVideoTracks()[0].getSettings().facingMode;
    this.mirror = (got || this.facing) === 'user';
    this.video = video;
    video.srcObject = this.stream;
    await video.play();
  }

  stopCamera() {
    if (this.stream) for (const tr of this.stream.getTracks()) tr.stop();
    this.stream = null;
    if (this.video) this.video.srcObject = null;
    for (const s of this.slots) s.active = false;
  }

  get ready() { return !!(this.landmarker && this.stream); }

  // Sum of extended fingers over visible hands, or null when none is visible.
  get total() {
    let any = false, n = 0;
    for (const s of this.slots) if (s.active) { any = true; n += s.count; }
    return any ? n : null;
  }

  // Base 4 digit from one hand: index finger is 1, thumb is 2 (other fingers
  // are ignored). Null when no hand is visible.
  get twoFinger() {
    for (const s of this.slots) if (s.active) return (s.ext[1] ? 1 : 0) + (s.ext[0] ? 2 : 0);
    return null;
  }

  // Ordinary number from both hands: a finger is 1, the thumb is 5, and the
  // hand on the left side of the picture counts tens. With `onesOnly`, a single
  // hand is read as ones wherever it is. Null when no hand is visible.
  handNumber(onesOnly = false) {
    const seen = this.slots.filter((s) => s.active);
    if (!seen.length) return null;
    const val = (s) => (s.ext[1] ? 1 : 0) + (s.ext[2] ? 1 : 0) + (s.ext[3] ? 1 : 0) + (s.ext[4] ? 1 : 0) + (s.ext[0] ? 5 : 0);
    if (seen.length === 1) return onesOnly || seen[0].pts[0] >= 0.5 ? val(seen[0]) : val(seen[0]) * 10;
    seen.sort((a, b) => a.pts[0] - b.pts[0]);
    return onesOnly ? val(seen[1]) : val(seen[0]) * 10 + val(seen[1]);
  }

  // Runs detection only when the camera has delivered a new frame, so the
  // tracker never does more work than the camera's own frame rate.
  update(nowMs) {
    this.fresh = false;
    const v = this.video;
    if (!this.landmarker || !v || v.readyState < 2 || !v.videoWidth) return;
    // Normally one detection per new camera frame. Some browsers do not
    // advance currentTime for a live camera, so also run at least 10 times a second.
    const since = nowMs - this.lastDetect;
    if (since < 30 || (v.currentTime === this.lastVideoTime && since < 100)) return;
    this.lastVideoTime = v.currentTime;
    this.lastDetect = nowMs;

    let res;
    try {
      res = this.landmarker.detectForVideo(v, nowMs);
      this.failures = 0;
    } catch (err) {
      this.error = String(err && err.message || err);
      // A GPU path that keeps throwing is replaced by the CPU path.
      if (++this.failures >= 3 && this.delegate === 'GPU') this.setDelegate('CPU');
      return;
    }
    this.fresh = true;
    this._detN++;
    if (nowMs - this._detT > 1000) { this.detPerSec = this._detN; this._detN = 0; this._detT = nowMs; }

    // The camera image is fitted to the screen with "cover", like the video
    // backdrop, so the skeleton lands exactly on top of the visible hand.
    const va = v.videoWidth / v.videoHeight, sa = this.viewAspect;
    const kx = va > sa ? va / sa : 1, ky = va > sa ? 1 : sa / va;

    const found = res.landmarks || [];
    const used = [false, false];
    const assign = new Array(found.length).fill(-1);
    // Keep each physical hand in the same slot from frame to frame.
    for (let i = 0; i < found.length && i < 2; i++) {
      const wx = ((this.mirror ? 1 - found[i][0].x : found[i][0].x) - 0.5) * kx + 0.5, wy = (found[i][0].y - 0.5) * ky + 0.5;
      let best = -1, bestD = 0.3;
      for (let s = 0; s < 2; s++) {
        const slot = this.slots[s];
        if (used[s] || !slot.active) continue;
        const d = Math.hypot(slot.pts[0] - wx, slot.pts[1] - wy);
        if (d < bestD) { bestD = d; best = s; }
      }
      if (best >= 0) { assign[i] = best; used[best] = true; }
    }
    for (let i = 0; i < found.length && i < 2; i++) {
      if (assign[i] < 0) { const s = used[0] ? 1 : 0; assign[i] = s; used[s] = true; }
    }

    for (let i = 0; i < found.length && i < 2; i++) {
      const slot = this.slots[assign[i]], lm = found[i];
      const a = slot.active ? this.smoothing : 1;
      for (let j = 0; j < 21; j++) {
        const x = ((this.mirror ? 1 - lm[j].x : lm[j].x) - 0.5) * kx + 0.5;
        const y = (lm[j].y - 0.5) * ky + 0.5;
        const z = lm[j].z * kx;
        slot.pts[j * 3] += (x - slot.pts[j * 3]) * a;
        slot.pts[j * 3 + 1] += (y - slot.pts[j * 3 + 1]) * a;
        slot.pts[j * 3 + 2] += (z - slot.pts[j * 3 + 2]) * a;
      }
      classifyHand(res.worldLandmarks[i], slot, slot.active && slot.pinch);
      slot.active = true; slot.misses = 0;
    }
    // Tolerate a single dropped frame before declaring a hand gone.
    for (let s = 0; s < 2; s++) {
      if (!used[s] && this.slots[s].active && ++this.slots[s].misses > 2) this.slots[s].active = false;
    }
  }
}
