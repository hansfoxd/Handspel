// Local audio playback + real-time beat tracking. Nothing leaves the device:
// the chosen file is played from a blob URL and analysed with an AnalyserNode.

const DEFAULT_PERIOD = 0.5;     // seconds per beat until a tempo is found
const MIN_PERIOD = 0.4;         // 150 BPM
const MAX_PERIOD = 0.8;         // 75 BPM
const DETECT_LAG = 0.03;        // analysis window + smoothing delay, seconds

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.el = null;             // <audio> element for the user's file
    this.elSource = null;
    this.fileUrl = null;
    this.hasFile = false;
    this.onEnded = null;
    this.synthBpm = 100;
    this.synthTimer = 0;
    this.playing = false;
    this.out = { bass: 0, level: 0, beat: false, onset: false, bpm: 0, phase: 0, locked: false, period: DEFAULT_PERIOD };
    this.resetTracker();
  }

  // Must be called from a user gesture the first time (autoplay policies).
  ensure() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    this.ctx = new AC({ latencyHint: 'interactive' });
    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 2048;
    this.analyser.smoothingTimeConstant = 0.3;
    this.analyser.minDecibels = -90;
    this.analyser.maxDecibels = -5;
    this.input = this.ctx.createGain();
    this.input.connect(this.analyser);
    this.analyser.connect(this.ctx.destination);
    this.freq = new Float32Array(this.analyser.frequencyBinCount);

    this.el = new Audio();
    this.el.preload = 'auto';
    this.el.addEventListener('ended', () => { this.playing = false; if (this.onEnded) this.onEnded(); });
    this.elSource = this.ctx.createMediaElementSource(this.el);
    this.elSource.connect(this.input);

    // Short noise buffer shared by the built-in hat/snare.
    const n = Math.floor(this.ctx.sampleRate * 0.25);
    this.noise = this.ctx.createBuffer(1, n, this.ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  }

  get time() { return this.ctx ? this.ctx.currentTime : 0; }

  setFile(file) {
    this.pendingFile = file || null;
    this.hasFile = !!file;
  }

  // Call synchronously inside the tap handler so mobile browsers treat both
  // the context and the media element as user-activated.
  unlock() {
    this.ensure();
    this.ctx.resume();
    if (this.pendingFile !== undefined) {
      if (this.fileUrl) URL.revokeObjectURL(this.fileUrl);
      this.fileUrl = this.pendingFile ? URL.createObjectURL(this.pendingFile) : null;
      this.pendingFile = undefined;
      if (this.fileUrl) { this.el.src = this.fileUrl; this.el.load(); }
    }
    if (this.hasFile) {
      const p = this.el.play();
      if (p) p.then(() => { if (!this.playing) this.el.pause(); }).catch(() => {});
    }
  }

  async play(fromStart = false) {
    this.ensure();
    await this.ctx.resume();
    this.playing = true;
    if (fromStart) this.resetTracker();
    if (this.hasFile) {
      if (fromStart) this.el.currentTime = 0;
      await this.el.play();
    } else {
      this.startSynth();
    }
  }

  pause() {
    this.playing = false;
    if (!this.ctx) return;
    if (this.hasFile) this.el.pause();
    this.stopSynth();
    this.ctx.suspend();
  }

  get progress() {
    if (!this.hasFile || !this.el || !this.el.duration) return 0;
    return this.el.currentTime / this.el.duration;
  }

  // ---------------------------------------------------------- built-in beat
  startSynth() {
    this.stopSynth();
    this.step = 0;
    this.nextNote = this.ctx.currentTime + 0.12;
    this.synthTimer = setInterval(() => this.schedule(), 25);
  }

  stopSynth() {
    clearInterval(this.synthTimer);
    this.synthTimer = 0;
  }

  schedule() {
    const eighth = 60 / this.synthBpm / 2;
    if (this.nextNote < this.ctx.currentTime) this.nextNote = this.ctx.currentTime + 0.05;
    while (this.nextNote < this.ctx.currentTime + 0.15) {
      this.playStep(this.step, this.nextNote);
      this.nextNote += eighth;
      this.step++;
    }
  }

  playStep(step, t) {
    const c = this.ctx;
    const s = step % 16;
    if (s % 2 === 0) {                       // kick on every beat
      const o = c.createOscillator(), g = c.createGain();
      o.frequency.setValueAtTime(150, t);
      o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
      g.gain.setValueAtTime(0.9, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
      o.connect(g).connect(this.input);
      o.start(t); o.stop(t + 0.28);
    }
    const hat = (gain, dur, hp) => {
      const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
      src.buffer = this.noise;
      f.type = 'highpass'; f.frequency.value = hp;
      g.gain.setValueAtTime(gain, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      src.connect(f).connect(g).connect(this.input);
      src.start(t); src.stop(t + dur + 0.02);
    };
    if (s % 2 === 1) hat(0.12, 0.04, 7000);
    if (s === 4 || s === 12) hat(0.28, 0.13, 1800);  // backbeat
    // Quiet pentatonic pluck so it reads as music rather than a metronome.
    const scale = [220, 261.63, 293.66, 329.63, 392, 440, 523.25];
    const pattern = [0, 2, 4, 2, 5, 4, 2, 1, 0, 3, 4, 6, 5, 4, 2, 3];
    const o = c.createOscillator(), g = c.createGain();
    o.type = 'triangle';
    o.frequency.value = scale[pattern[s]];
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.11, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
    o.connect(g).connect(this.input);
    o.start(t); o.stop(t + 0.22);
  }

  // ------------------------------------------------------------ beat tracker
  resetTracker() {
    this.mean = 0; this.prevE = 0; this.peak = 1e-4; this.levelPeak = 1e-4;
    this.lastT = 0; this.lastOnset = -1; this.onsets = [];
    this.period = DEFAULT_PERIOD; this.locked = false; this.pendingPeriod = 0;
    this.lastBeat = 0; this.nextBeat = 0; this.offCount = 0;
  }

  // Signed distance (seconds) from `t` to the nearest beat on the grid.
  beatError(t = this.time) {
    const e = t - this.lastBeat;
    return e - Math.round(e / this.period) * this.period;
  }

  // Call once per animation frame.
  update() {
    const out = this.out;
    out.beat = false; out.onset = false;
    if (!this.ctx || this.ctx.state !== 'running' || !this.playing) {
      out.bass *= 0.9; out.level *= 0.9;
      return out;
    }
    const t = this.ctx.currentTime;
    const dt = Math.min(0.1, Math.max(0.001, t - this.lastT));
    this.lastT = t;
    if (!this.nextBeat) { this.lastBeat = t; this.nextBeat = t + this.period; }

    // Bass-band energy (35–150 Hz), converted from dB to linear amplitude so
    // that kicks stand out from the sustained low end.
    this.analyser.getFloatFrequencyData(this.freq);
    const binHz = this.ctx.sampleRate / this.analyser.fftSize;
    const lo = Math.max(1, Math.round(35 / binHz)), hi = Math.max(lo + 1, Math.round(150 / binHz));
    const top = Math.round(4000 / binHz);
    let e = 0, lvl = 0;
    for (let i = lo; i <= hi; i++) e += Math.pow(10, Math.max(-120, this.freq[i]) / 20);
    for (let i = hi + 1; i <= top; i += 4) lvl += Math.pow(10, Math.max(-120, this.freq[i]) / 20);
    e /= (hi - lo + 1);

    this.peak = Math.max(e, this.peak * Math.exp(-dt / 6), 1e-4);
    this.levelPeak = Math.max(lvl, this.levelPeak * Math.exp(-dt / 6), 1e-4);
    out.bass = e / this.peak;
    out.level = lvl / this.levelPeak;

    // Onset = energy well above its recent average and still rising.
    const isOnset = e > this.mean * 1.45 + this.peak * 0.03 && e > this.prevE * 1.08 && t - this.lastOnset > 0.2;
    this.mean += (e - this.mean) * Math.min(1, dt / 0.9);
    this.prevE = e;

    if (isOnset) {
      out.onset = true;
      this.lastOnset = t;
      this.onsets.push(t);
      while (this.onsets.length > 40 || t - this.onsets[0] > 12) this.onsets.shift();
      this.estimateTempo();

      if (!this.locked) {
        // No tempo yet: follow the bass hits directly.
        if (t - this.lastBeat > 0.25) { out.beat = true; this.lastBeat = t; }
        this.nextBeat = this.lastBeat + this.period;
      } else {
        const hit = t - DETECT_LAG;        // when the bass actually landed
        const err = this.beatError(hit);
        if (Math.abs(err) < this.period * 0.18) {   // on the grid: nudge phase towards it
          this.lastBeat += err * 0.3; this.nextBeat += err * 0.3;
          this.offCount = 0;
        } else if (++this.offCount >= 3) { // three hits in a row off the grid: snap to them
          this.offCount = 0;
          if (t - this.lastBeat > this.period * 0.5) out.beat = true;
          this.lastBeat = hit; this.nextBeat = hit + this.period;
        }
      }
    }

    // The grid keeps ticking through quiet passages.
    while (t >= this.nextBeat) {
      out.beat = true;
      this.lastBeat = this.nextBeat;
      this.nextBeat += this.period;
    }

    out.period = this.period;
    out.locked = this.locked;
    out.bpm = this.locked ? 60 / this.period : 0;
    out.phase = Math.min(1, Math.max(0, (t - this.lastBeat) / this.period));
    return out;
  }

  // Histogram of gaps between nearby onsets, folded into 75–150 BPM.
  estimateTempo() {
    const on = this.onsets;
    if (on.length < 6) return;
    const gaps = [];
    for (let i = 0; i < on.length; i++) {
      for (let j = i + 1; j < on.length && j <= i + 4; j++) {
        let d = on[j] - on[i];
        if (d > 3) break;
        while (d < MIN_PERIOD) d *= 2;
        while (d >= MAX_PERIOD) d /= 2;
        gaps.push(d);
      }
    }
    let best = 0, bestSum = 0;
    for (const g of gaps) {
      let n = 0, sum = 0;
      for (const h of gaps) if (Math.abs(h - g) < g * 0.035) { n++; sum += h; }
      if (n > best) { best = n; bestSum = sum; }
    }
    if (best < Math.max(5, gaps.length * 0.25)) return;
    const p = bestSum / best;
    if (!this.locked) {
      this.period = p; this.locked = true;
      this.nextBeat = this.lastBeat + p;
    } else if (Math.abs(p - this.period * 2) < p * 0.06 || Math.abs(p * 2 - this.period) < this.period * 0.06) {
      // Same tempo read an octave apart (it sits near the folding boundary): keep the current one.
    } else if (Math.abs(p - this.period) < this.period * 0.06) {
      const np = this.period + (p - this.period) * 0.25;
      this.nextBeat += np - this.period;
      this.period = np;
      this.pendingPeriod = 0;
    } else if (this.pendingPeriod && Math.abs(p - this.pendingPeriod) < p * 0.04) {
      if (++this.pendingCount >= 4) {      // a new tempo has held for a while
        this.period = p; this.nextBeat = this.lastBeat + p; this.pendingPeriod = 0;
      }
    } else {
      this.pendingPeriod = p; this.pendingCount = 1;
    }
  }
}
