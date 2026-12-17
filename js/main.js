// Beat Digits: screens, camera check, lessons, rhythm practice.

import { Scene } from './scene.js';
import { AudioEngine } from './audio.js';
import { HandTracker } from './hands.js';
import { TIERS, TIER_BLURBS_BASE4, nextProblem, answerOptions } from './problems.js';
import { LESSONS } from './lessons.js';

const VERSION = 'v8';
const $ = (id) => document.getElementById(id);
const el = {
  cam: $('cam'), gl: $('gl'), hud: $('hud'), coach: $('coach'),
  timer: $('timer').firstElementChild, score: $('score'), combo: $('combo'),
  equation: $('equation'), eqText: $('eqText'), eqAns: $('eqAns'), feedback: $('feedback'),
  pad: $('pad'), padRing: $('padRing'), padNum: $('padNum'), status: $('status'),
  file: $('file'), songHint: $('songHint'), clearSong: $('clearSong'),
  hold: $('hold'), holdOut: $('holdOut'), startBtn: $('startBtn'), offline: $('offline'), best: $('best'),
  modeHint: $('modeHint'), tierHint: $('tierHint'),
  check: $('check'), checkCard: $('check').firstElementChild, checkTitle: $('checkTitle'), checkText: $('checkText'),
  checkDiag: $('checkDiag'), checkRetry: $('checkRetry'), checkMode: $('checkMode'),
  coachBar: $('coachBar').firstElementChild, coachStep: $('coachStep'), coachCard: $('coachCard'), coachText: $('coachText'),
  coachShow: $('coachShow'), coachAns: $('coachAns'), coachFig: $('coachFig'), coachHint: $('coachHint'),
  live: $('live'), coachStatus: $('coachStatus'),
  lessonList: $('lessonList'), continueBtn: $('continueBtn'),
};
const PANELS = ['home', 'setup', 'pause', 'results', 'done'];

const MODE_HINTS = {
  fingers: 'Show the answer on your hands and hold still: finger 1, thumb 5, left hand tens.',
  strike: 'Touch, punch or pinch the floating answer.',
};
const BASE4_FINGERS_HINT = 'One hand, one digit at a time: fist is 0, index finger is 1, thumb is 2, both is 3.';
const MIN_WINDOW_BASE4_S = { 1: 3.0, 2: 5.0, 3: 6.0 };  // base 4 answers take more gestures
const MIN_WINDOW_S = { 1: 2.0, 2: 4.0, 3: 4.5 };        // never less thinking time than this, whatever the tempo
const DWELL_MS = 80;                                     // touch must rest this long on a node to count
const LESSON_HOLD_MS = 700;                              // unhurried confirm time while learning

// --------------------------------------------------------------- storage
function load(key) { try { return JSON.parse(localStorage.getItem(key)) || {}; } catch (e) { return {}; } }
function save(key, val) { try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) { /* private mode */ } }
const settings = Object.assign({ mode: 'fingers', tier: 1, hold: 450, base: 'decimal', camera: 'environment' }, load('bd-settings'));
if (!settings.hands) { settings.hands = true; settings.base = 'decimal'; }   // the course moved to ordinary numbers
const progress = Object.assign({ done: 0 }, load('bd-progress2'));       // lessons completed, in order
const base = () => (settings.base === 'base4' ? 4 : 10);
const bestKey = () => `${settings.mode}-${settings.tier}${base() === 4 ? '-base4' : ''}`;

// ---------------------------------------------------------------- engines
const scene = new Scene(el.gl);
const audio = new AudioEngine();
const tracker = new HandTracker();
let trackerError = null;
const trackerReady = tracker.init().catch((err) => { trackerError = err; console.warn('Hand tracker failed to load', err); });

const app = { state: 'home', camOk: false };
function show(name) {
  for (const p of PANELS) $(p).hidden = p !== name;
  el.hud.hidden = !(app.state === 'playing' || app.state === 'paused');
  el.coach.hidden = app.state !== 'lesson';
  el.check.hidden = app.state !== 'check';
  // Camera image at full strength while checking and learning, dimmer behind the rhythm game.
  document.body.dataset.view = app.state === 'check' || app.state === 'lesson' ? 'full' : 'dim';
  document.body.dataset.mode = settings.mode;
}
function setState(state, panel = '') { app.state = state; show(panel); }

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  scene.resize(w, h);
  tracker.viewAspect = w / h;
}
window.addEventListener('resize', resize);
window.addEventListener('orientationchange', () => setTimeout(resize, 250));
resize();

let wakeLock = null;
async function keepAwake(on) {
  try {
    if (on && !wakeLock) wakeLock = await navigator.wakeLock.request('screen');
    if (!on && wakeLock) { await wakeLock.release(); wakeLock = null; }
  } catch (e) { wakeLock = null; }
}

function releaseCamera() {
  tracker.stopCamera();
  el.cam.classList.remove('on');
  keepAwake(false);
}

// Short confirmation tones for the lessons.
function tone(freq, dur = 0.12, gain = 0.15) {
  if (!audio.ctx || audio.ctx.state !== 'running') return;
  const c = audio.ctx, o = c.createOscillator(), g = c.createGain(), t = c.currentTime;
  o.type = 'sine'; o.frequency.value = freq;
  g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(c.destination); o.start(t); o.stop(t + dur + 0.02);
}

// ----------------------------------------------------------- camera check
// Shown before every lesson and practice session. It does not let go until a
// hand has actually been tracked, so a silent tracking failure cannot hide.
const check = { waiting: false, resolve: null, t0: 0, seen: 0, switched: false, done: false, diagT: 0 };

function checkMsg(title, text, cls = '') {
  el.checkTitle.textContent = title;
  el.checkText.textContent = text;
  el.checkCard.className = `check-card ${cls}`;
}

function cameraErrorText(err) {
  const name = err && err.name;
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'Camera access was refused. Allow the camera for this site in your browser settings, then try again.';
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'No camera was found on this device. Try the other camera.';
  if (name === 'NotReadableError') return 'The camera is in use by another app. Close it and try again.';
  return `The camera could not start: ${(err && err.message) || err}`;
}

// Resolves true (hand tracked), false (continue without camera) or null (back).
function ensureCamera() {
  return new Promise((resolve) => {
    Object.assign(check, { waiting: false, resolve, switched: false, done: false, seen: 0 });
    setState('check');
    el.checkRetry.hidden = true; el.checkMode.hidden = true; $('checkCam').hidden = true;
    el.checkDiag.textContent = '';
    runCheck();
  });
}

async function runCheck() {
  el.checkRetry.hidden = true;
  checkMsg('Loading hand tracking', 'This can take a little while the first time.');
  await trackerReady;
  if (app.state !== 'check') return;
  if (trackerError || !tracker.landmarker) {
    el.checkRetry.hidden = true;
    checkMsg('Hand tracking did not load', `${(trackerError && trackerError.message) || tracker.error || 'Unknown error'}. Reload the page while online, or continue and tap the answers.`, 'fail');
    return;
  }
  checkMsg('Starting the camera', 'Allow camera access if your phone asks.');
  try {
    tracker.facing = settings.camera;
    await tracker.startCamera(el.cam);
    el.cam.classList.toggle('mirror', tracker.mirror);
  } catch (err) {
    if (app.state !== 'check') return;
    el.checkRetry.hidden = false; $('checkCam').hidden = false;
    checkMsg('No camera', cameraErrorText(err), 'fail');
    return;
  }
  if (app.state !== 'check') { releaseCamera(); return; }
  el.cam.classList.add('on');
  keepAwake(true);
  checkMsg('Hold up one hand', tracker.mirror
    ? 'Front camera: palm towards the screen, whole hand in view, about an arm\'s length away.'
    : 'Back camera: hold your hand behind the phone, whole hand in view. Use Switch camera for the front one.');
  el.checkMode.hidden = false; $('checkCam').hidden = false;
  Object.assign(check, { waiting: true, t0: performance.now(), seen: 0 });
}

function finishCheck(result) {
  if (!check.resolve) return;
  check.waiting = false;
  const resolve = check.resolve; check.resolve = null;
  if (result !== true) releaseCamera();
  app.camOk = result === true;
  resolve(result);
}

function updateCheck(now, dt) {
  if (!check.waiting) return;
  const hands = tracker.slots.filter((s) => s.active).length;
  check.seen = hands ? check.seen + dt : 0;
  if (check.seen > 0.6 && !check.done) {
    check.done = true;
    checkMsg('Hand found', 'Tracking works. Starting.', 'ok');
    setTimeout(() => finishCheck(true), 700);
  }
  const waited = now - check.t0;
  if (!check.done && !hands && !tracker.switching) {
    // Some phones accept the fast tracking mode and then never find a hand.
    if (waited > 7000 && !check.switched && tracker.delegate === 'GPU') {
      check.switched = true; check.t0 = now;
      checkMsg('Trying another tracking mode', 'Keep your hand up.');
      tracker.setDelegate('CPU').then(() => { if (check.waiting && !check.done) checkMsg('Hold up one hand', 'Palm towards the camera, whole hand in view.'); });
    } else if (waited > 12000) {
      checkMsg('Still looking for your hand', 'Try more light, move the hand closer or further away, and keep the whole hand inside the picture.');
    }
  }
  if (now - check.diagT > 400) {
    check.diagT = now;
    const v = el.cam;
    el.checkDiag.textContent = `${VERSION} · ${tracker.switching ? 'switching' : tracker.delegate} · ${tracker.mirror ? 'front' : 'back'} camera ${v.videoWidth}×${v.videoHeight} · ${tracker.detPerSec} checks/s · hands ${hands}${tracker.error ? ` · ${tracker.error.slice(0, 80)}` : ''}`;
  }
}

$('checkSkip').addEventListener('click', () => finishCheck(false));
$('checkBack').addEventListener('click', () => finishCheck(null));
el.checkRetry.addEventListener('click', runCheck);
$('checkCam').addEventListener('click', () => {
  settings.camera = settings.camera === 'user' ? 'environment' : 'user';
  save('bd-settings', settings);
  check.waiting = false;
  releaseCamera();
  runCheck();
});
el.checkMode.addEventListener('click', async () => {
  check.switched = true; check.t0 = performance.now();
  await tracker.setDelegate(tracker.delegate === 'GPU' ? 'CPU' : 'GPU');
});

// ------------------------------------------------------------ finger input
const finger = { cand: null, since: 0, last: null, released: true, hist: [], shown: null };

// Reads the current finger count (or two-finger digit) and runs the
// hold-to-confirm timer. Returns { count, progress, hit }.
function pollFinger(nowMs, twoFinger, active, holdMs) {
  if (tracker.fresh) {
    const t = twoFinger ? tracker.twoFinger : tracker.handNumber();
    finger.hist.push(t === null ? -1 : t);
    if (finger.hist.length > 3) finger.hist.shift();
    // Majority of the last three detections, so one bad frame cannot reset a hold.
    const h = finger.hist;
    const v = h.length < 3 ? h[h.length - 1] : (h[0] === h[1] || h[0] === h[2] ? h[0] : h[1] === h[2] ? h[1] : h[2]);
    finger.shown = v < 0 ? null : v;
  }
  const count = app.camOk ? finger.shown : null;
  let prog = 0, hit = null;
  if (count === null) {
    finger.cand = null; finger.released = true;
  } else {
    if (count !== finger.cand) {
      finger.cand = count; finger.since = nowMs;
      if (count !== finger.last) finger.released = true;
    }
    if (active) {
      // Repeating the previous gesture without letting go takes a longer hold,
      // so the last answer cannot fire again by accident on the next problem.
      const need = count === finger.last && !finger.released ? holdMs * 2.5 : holdMs;
      prog = Math.min(1, (nowMs - finger.since) / need);
      if (prog >= 1) {
        finger.last = count; finger.released = false; finger.since = nowMs;
        hit = count; prog = 0;
      }
    }
  }
  return { count, progress: prog, hit };
}

// ----------------------------------------------------------------- lessons
const lesson = { idx: 0, two: false, steps: [], i: 0, guide: false, lockUntil: 0, t0: 0, manual: 0, shown: null, since: 0, moved: false, nagged: -1, liveKey: '' };
const LESSON_WRONG_MS = 3000;         // a wrong number held this long gets a gentle hint
const LESSON_GUIDE_MS = 14000;        // after this long on one step the answer picture appears

// One whole hand showing 0 to 9, drawn as the back of a real hand the way you
// see your own: raised fingers are worth 1 each, the thumb 5. Raised fingers
// get a bright outline. `left` draws the left hand (thumb on the right).
// `labels` writes each raised finger's worth above it; `scale` is 10 for the tens hand.
function handSvg(v, left = false, labels = false, scale = 1) {
  const k = v % 5, thumb = v >= 5;
  const X = (x) => (left ? 120 - x : x);
  // centre x, width, knuckle y, raised length
  const F = [[41, 15, 82, 50], [57, 15, 78, 56], [72, 14, 81, 50], [86, 12, 88, 38]];
  let shapes = '', text = '';
  // Folded fingers first so raised ones overlap them.
  F.forEach(([x, w, y], n) => {
    if (n < k) return;
    shapes += `<rect class="skin fold" x="${x - w / 2}" y="${y - 15}" width="${w}" height="26" rx="${w / 2}"/><path class="crease" d="M${x - w / 2 + 3} ${y - 4}h${w - 6}"/>`;
  });
  shapes += thumb ? '' : '<g transform="rotate(-18 36 112)"><rect class="skin fold" x="24" y="86" width="16" height="30" rx="8"/></g>';
  // Back of the hand and wrist.
  shapes += '<path class="skin" d="M33 84 Q32 76 42 76 L86 78 Q94 80 94 90 L92 122 Q90 136 82 140 L82 156 L44 156 L44 140 Q32 132 32 116 Z"/>';
  shapes += '<path class="crease" d="M41 84q0 5 0 0M57 81q0 5 0 0M72 83q0 5 0 0M86 90q0 5 0 0"/>';
  F.forEach(([x, w, y, len], n) => {
    if (n >= k) return;
    const top = y - len;
    shapes += `<rect class="skin up" x="${x - w / 2}" y="${top}" width="${w}" height="${len + 8}" rx="${w / 2}"/>`
      + `<rect class="nail" x="${x - w / 2 + 3}" y="${top + 3}" width="${w - 6}" height="10" rx="${(w - 6) / 2}"/>`
      + `<path class="crease" d="M${x - w / 2 + 3} ${top + len * 0.42}h${w - 6}M${x - w / 2 + 3} ${top + len * 0.72}h${w - 6}"/>`;
    if (labels) text += `<text x="${X(x)}" y="${top - 5 - (scale > 1 && n % 2 ? 11 : 0)}" text-anchor="middle">${scale}</text>`;
  });
  if (thumb) {
    shapes += '<g transform="rotate(-42 36 112)"><rect class="skin up" x="27" y="62" width="18" height="58" rx="9"/><rect class="nail" x="31" y="65" width="10" height="12" rx="5"/><path class="crease" d="M31 88h10"/></g>';
    if (labels) text += `<text x="${X(4)}" y="60" text-anchor="middle">${5 * scale}</text>`;
  }
  return `<svg class="hand" viewBox="${left ? 14 : -6} -12 112 170" aria-hidden="true"><g${left ? ' transform="translate(120 0) scale(-1 1)"' : ''}>${shapes}</g>${text}</svg>`;
}

// A number drawn on hands: right hand only below ten in one-hand lessons,
// otherwise left (tens) and right (ones) side by side.
function figure(n, two, labels = true) {
  const tens = Math.floor(n / 10), ones = n % 10;
  const hands = two || tens
    ? `<span class="pair">${handSvg(tens, true, labels, 10)}${handSvg(ones, false, labels, 1)}</span>`
    : handSvg(ones, false, labels, 1);
  return `<span class="fig">${hands}<b>${n}</b></span>`;
}

el.live.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b || app.state !== 'lesson') return;
  const step = Number(b.dataset.step);
  const max = lesson.two ? 99 : 9;
  lesson.manual = Math.max(0, Math.min(max, lesson.manual + step));
});

function renderHome() {
  const n = LESSONS.length, next = Math.min(progress.done, n - 1);
  el.continueBtn.textContent = progress.done >= n ? 'Repeat the last lesson' : `${progress.done ? 'Continue with' : 'Start'} lesson ${next + 1}`;
  el.continueBtn.dataset.idx = String(next);
  el.lessonList.innerHTML = LESSONS.map((l, i) => {
    const state = i < progress.done ? 'done' : i === progress.done ? 'next' : 'locked';
    const label = { done: 'DONE', next: 'NEXT', locked: 'LOCKED' }[state];
    return `<li><button class="${state}" data-idx="${i}" ${state === 'locked' ? 'disabled' : ''}><span class="n">${i + 1}</span><span><b>${l.title}</b><small>${l.blurb}</small></span><span class="state">${label}</span></button></li>`;
  }).join('');
  $('version').textContent = VERSION;
}

function goHome() {
  releaseCamera();
  audio.pause();
  scene.clearNodes();
  game.cur = null;
  renderHome();
  setState('home', 'home');
}

async function startLesson(idx) {
  audio.ensure(); audio.ctx.resume();           // inside the tap, so tones can play
  const cam = await ensureCamera();
  if (cam === null) { goHome(); return; }
  Object.assign(lesson, { idx, two: !!LESSONS[idx].two, steps: LESSONS[idx].steps(), i: 0, manual: 0 });
  scene.twoFinger = false;
  el.coach.classList.toggle('two', lesson.two);
  setState('lesson');
  beginStep();
}

function beginStep() {
  const now = performance.now();
  Object.assign(lesson, { guide: false, t0: now, since: now, moved: false, nagged: -1, lockUntil: now + 500, liveKey: '' });
  el.coachCard.className = '';
  el.coachHint.textContent = '';
  renderStep();
}

const esc = (t) => String(t).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));

function renderStep() {
  const s = lesson.steps[lesson.i], n = lesson.steps.length;
  el.coachStep.textContent = `Lesson ${lesson.idx + 1} · ${lesson.i + 1} of ${n}`;
  el.coachBar.style.transform = `scaleX(${lesson.i / n})`;
  el.coach.classList.toggle('tell', !!s.tell);
  el.coachShow.textContent = s.show || '';
  el.coachAns.textContent = '';
  if (s.tell) {
    $('coachHead').textContent = s.head;
    el.coachText.textContent = s.text[0];
    let more = s.text.slice(1).map((t) => `<p>${esc(t)}</p>`).join('');
    if (s.rows) more += `<table>${s.rows.map(([a, b]) => `<tr><td>${esc(a)}</td><td>${esc(b)}</td></tr>`).join('')}</table>`;
    $('coachMore').innerHTML = more;
    el.coachFig.innerHTML = s.fig ? s.fig.map((v, k) => (k && s.show ? '<i class="arrow">→</i>' : '') + figure(v, lesson.two)).join('') : '';
    el.coachFig.className = s.fig && s.fig.length === 1 ? 'solo' : '';
    $('coachBack').disabled = lesson.i === 0;
    $('coachNext').textContent = lesson.i + 1 >= n ? 'Finish' : lesson.steps[lesson.i + 1].tell ? 'Next' : 'Try it';
    el.coachCard.scrollTop = 0;
    return;
  }
  $('coachHead').textContent = '';
  $('coachMore').innerHTML = '';
  el.coachText.textContent = s.say;
  renderTarget();
}

// The picture of the answer: from the start on guided steps, later on the others.
function renderTarget() {
  const s = lesson.steps[lesson.i];
  el.coachFig.className = 'solo';
  el.coachFig.innerHTML = s.guide || lesson.guide ? figure(s.expect, lesson.two) : '';
}

function lessonNext() {
  if (app.state !== 'lesson' || !lesson.steps[lesson.i].tell) return;
  tone(520, 0.05, 0.06);
  if (++lesson.i >= lesson.steps.length) lessonComplete(); else beginStep();
}
function lessonBack() {
  if (app.state !== 'lesson' || lesson.i === 0) return;
  lesson.i--;
  beginStep();
}
// Switch between the back and the screen-side camera without leaving the lesson.
$('coachCam').addEventListener('click', async () => {
  settings.camera = settings.camera === 'user' ? 'environment' : 'user';
  save('bd-settings', settings);
  tracker.stopCamera();
  try {
    tracker.facing = settings.camera;
    await tracker.startCamera(el.cam);
    el.cam.classList.toggle('mirror', tracker.mirror);
    el.cam.classList.add('on');
    app.camOk = true;
  } catch (err) {
    app.camOk = false;
    el.cam.classList.remove('on');
  }
  lesson.liveKey = '';
});
$('coachNext').addEventListener('click', lessonNext);
$('coachBack').addEventListener('click', lessonBack);

function lessonCorrect() {
  const s = lesson.steps[lesson.i];
  tone(880, 0.16);
  el.coachCard.className = 'good';
  el.coachHint.textContent = '';
  if (s.show !== String(s.expect)) el.coachAns.textContent = `= ${s.expect}`;
  lesson.lockUntil = performance.now() + 1000;
  const at = lesson.i;
  setTimeout(() => {
    if (app.state !== 'lesson' || lesson.i !== at) return;
    if (++lesson.i >= lesson.steps.length) lessonComplete(); else beginStep();
  }, 1000);
}

// What the hands show right now, steadied over the last three detections.
function lessonReading() {
  if (!app.camOk) return lesson.manual;
  if (tracker.fresh) {
    const t = tracker.handNumber(!lesson.two);
    const h = finger.hist;
    h.push(t === null ? -1 : t);
    if (h.length > 3) h.shift();
    const v = h.length < 3 ? h[h.length - 1] : (h[0] === h[1] || h[0] === h[2] ? h[0] : h[1] === h[2] ? h[1] : h[2]);
    finger.shown = v < 0 ? null : v;
  }
  return finger.shown;
}

function renderLive(r, prog) {
  const key = `${r}|${app.camOk}|${lesson.two}`;
  if (key !== lesson.liveKey) {
    lesson.liveKey = key;
    const v = r === null ? 0 : r, tens = Math.floor(v / 10), ones = v % 10;
    const steps = (d) => (app.camOk ? '' : `<span class="pm"><button data-step="${-d}" aria-label="less">−</button><button data-step="${d}" aria-label="more">+</button></span>`);
    const hand = (val, left, name, d) => `<div class="lh${r === null ? ' off' : ''}">${handSvg(val, left)}<small>${name}</small>${steps(d)}</div>`;
    el.live.innerHTML = `${lesson.two ? hand(tens, true, 'TENS', 10) : ''}<div class="num"><b>${r === null ? '–' : r}</b><small>${app.camOk ? 'CAMERA SEES' : 'TAP + AND −'}</small></div>${hand(ones, false, 'ONES', 1)}<i class="fill"></i>`;
  }
  el.live.lastElementChild.style.transform = `scaleX(${prog})`;
}

// A step is passed when the hands show the answer and hold still. Other
// numbers are never marked wrong, because adding passes through them.
function updateLesson(nowMs) {
  const s = lesson.steps[lesson.i];
  const r = lessonReading();
  if (s.tell) { renderLive(r, 0); el.coachStatus.textContent = ''; return; }
  if (r !== lesson.shown) {
    if (lesson.shown !== null || nowMs - lesson.t0 > 600) lesson.moved = true;
    lesson.shown = r; lesson.since = nowMs;
  }
  let prog = 0;
  if (nowMs >= lesson.lockUntil && r !== null) {
    const held = nowMs - Math.max(lesson.since, lesson.lockUntil);
    if (r === s.expect) {
      // Hands still showing the last answer must hold longer, so nothing passes by accident.
      const need = lesson.moved ? LESSON_HOLD_MS : LESSON_HOLD_MS * 3;
      prog = Math.min(1, held / need);
      if (prog >= 1) { renderLive(r, 1); lessonCorrect(); return; }
    } else if (held > LESSON_WRONG_MS && lesson.nagged !== r && el.coachCard.className !== 'good') {
      lesson.nagged = r;
      el.coachHint.textContent = `Your hands show ${r}. That is not it yet, keep going.`;
    }
    if (!lesson.guide && !s.guide && nowMs - lesson.t0 > LESSON_GUIDE_MS) {
      lesson.guide = true;
      renderTarget();
      el.coachHint.textContent = `The answer is ${s.expect}. Make your hands look like the picture.`;
    }
  }
  renderLive(r, prog);
  el.coachStatus.textContent = app.camOk
    ? (r === null ? 'SHOW YOUR HAND TO THE CAMERA' : 'HOLD THE ANSWER STILL')
    : 'NO CAMERA · USE THE BUTTONS';
}

function lessonComplete() {
  if (lesson.idx + 1 > progress.done) { progress.done = lesson.idx + 1; save('bd-progress2', progress); }
  tone(660, 0.15); setTimeout(() => tone(990, 0.25), 150);
  const last = lesson.idx + 1 >= LESSONS.length;
  $('doneTitle').textContent = `Lesson ${lesson.idx + 1} complete`;
  $('doneText').textContent = last
    ? 'That is the whole method. Keep using it for everyday sums. Rhythm practice adds music and a time limit.'
    : `Next: ${LESSONS[lesson.idx + 1].title}. Repeat this lesson first if it still felt slow.`;
  $('doneNext').textContent = last ? 'Rhythm practice' : `Start lesson ${lesson.idx + 2}`;
  setState('done', 'done');
}

el.lessonList.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (b && !b.disabled) startLesson(Number(b.dataset.idx));
});
el.continueBtn.addEventListener('click', () => startLesson(Number(el.continueBtn.dataset.idx)));
$('coachExit').addEventListener('click', goHome);
$('doneHome').addEventListener('click', goHome);
$('doneNext').addEventListener('click', () => {
  if (lesson.idx + 1 >= LESSONS.length) { releaseCamera(); openSetup(); } else startLesson(lesson.idx + 1);
});

// ---------------------------------------------------------- rhythm practice
function applySettings() {
  for (const seg of document.querySelectorAll('.seg')) {
    for (const b of seg.children) b.setAttribute('aria-pressed', String(b.dataset.v === String(settings[seg.dataset.setting])));
  }
  const b4 = base() === 4;
  el.modeHint.textContent = b4 && settings.mode === 'fingers' ? BASE4_FINGERS_HINT : MODE_HINTS[settings.mode];
  el.tierHint.textContent = b4 ? TIER_BLURBS_BASE4[settings.tier] : TIERS[settings.tier].blurb;
  el.hold.value = settings.hold;
  el.holdOut.textContent = `${settings.hold} ms`;
  const best = load('bd-best')[bestKey()];
  el.best.textContent = best ? `Best ${best.toLocaleString()}` : '';
  save('bd-settings', settings);
}
for (const seg of document.querySelectorAll('.seg')) {
  seg.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const key = seg.dataset.setting;
    settings[key] = key === 'tier' ? Number(b.dataset.v) : b.dataset.v;
    applySettings();
  });
}
el.hold.addEventListener('input', () => { settings.hold = Number(el.hold.value); applySettings(); });

function openSetup() { applySettings(); setState('setup', 'setup'); }
$('practiceBtn').addEventListener('click', openSetup);
$('setupBack').addEventListener('click', goHome);

$('pickBtn').addEventListener('click', () => el.file.click());
el.file.addEventListener('change', () => {
  const f = el.file.files[0];
  if (!f) return;
  audio.setFile(f);
  el.songHint.textContent = f.name;
  el.songHint.classList.remove('err');
  el.clearSong.hidden = false;
});
el.clearSong.addEventListener('click', () => {
  audio.setFile(null);
  el.file.value = '';
  el.songHint.textContent = 'No song chosen. A built-in 100 BPM beat will play.';
  el.songHint.classList.remove('err');
  el.clearSong.hidden = true;
});
audio.onEnded = () => { if (app.state === 'playing') finish(); };

const game = {
  cur: null, spawnAfter: 0,
  score: 0, combo: 0, bestCombo: 0, correct: 0, wrong: 0, missed: 0, onBeat: 0, times: [], bpms: [],
  buffer: '',
};
const handState = [0, 1].map(() => ({ node: -1, enter: 0, valid: false, pinch: false }));
const cursors = [null, null];

let starting = false;
async function startPractice() {
  if (starting) return;
  starting = true;
  audio.unlock();                       // must happen inside the tap
  const cam = await ensureCamera();
  starting = false;
  if (cam === null) { openSetup(); return; }
  Object.assign(game, { cur: null, score: 0, combo: 0, bestCombo: 0, correct: 0, wrong: 0, missed: 0, onBeat: 0, times: [], bpms: [], buffer: '' });
  scene.twoFinger = base() === 4 && settings.mode === 'fingers';
  try {
    await audio.play(true);
  } catch (err) {
    el.songHint.textContent = 'This browser could not play that file. Try another, or use the built-in beat.';
    el.songHint.classList.add('err');
    releaseCamera();
    openSetup();
    return;
  }
  game.spawnAfter = audio.time + 1.6;   // short count-in
  el.score.textContent = '0'; el.combo.textContent = '';
  el.eqText.textContent = 'Ready'; el.eqAns.textContent = ''; el.equation.className = '';
  el.timer.style.transform = 'scaleX(0)';
  setState('playing');
  if (!app.camOk) flash(settings.mode === 'fingers' ? 'NO CAMERA · TYPE DIGITS' : 'NO CAMERA · TAP ANSWERS', 'warn');
}

function pause() {
  if (app.state !== 'playing') return;
  audio.pause();
  setState('paused', 'pause');
}

async function resume() {
  if (app.state !== 'paused') return;
  audio.unlock();
  await audio.play(false);
  setState('playing');
}

function finish() {
  audio.pause();
  releaseCamera();
  scene.clearNodes();
  game.cur = null;
  const attempts = game.correct + game.wrong + game.missed;
  const avg = game.times.length ? game.times.reduce((a, b) => a + b, 0) / game.times.length : 0;
  const bpms = game.bpms.slice().sort((a, b) => a - b);
  $('resTitle').textContent = `${settings.mode === 'fingers' ? 'Finger shapes' : 'Strike'} · ${TIERS[settings.tier].name}${base() === 4 ? ' · Base 4' : ''}`;
  $('resScore').textContent = game.score.toLocaleString();
  $('resAcc').textContent = attempts ? `${Math.round(100 * game.correct / attempts)}%` : '–';
  $('resTime').textContent = avg ? `${avg.toFixed(2)} s` : '–';
  $('resSolved').textContent = `${game.correct} / ${game.correct + game.missed}`;
  $('resCombo').textContent = String(game.bestCombo);
  $('resBeat').textContent = game.correct ? `${Math.round(100 * game.onBeat / game.correct)}%` : '–';
  $('resBpm').textContent = bpms.length ? `${Math.round(bpms[bpms.length >> 1])} BPM` : '–';
  const best = load('bd-best'), key = bestKey();
  if (game.score > (best[key] || 0)) { best[key] = game.score; save('bd-best', best); }
  setState('results', 'results');
}

function flash(text, cls) {
  el.feedback.textContent = text;
  el.feedback.className = '';
  void el.feedback.offsetWidth;         // restart the animation
  el.feedback.className = `show ${cls}`;
}

function renderAnswer() {
  const c = game.cur;
  if (!c || settings.mode !== 'fingers' || c.direct) { el.eqAns.textContent = ''; return; }
  el.eqAns.textContent = `= ${game.buffer}${'_'.repeat(c.digits - game.buffer.length)}`;
}

function spawn(now) {
  let p = nextProblem(settings.tier, base());
  // Two hands show 0 to 99.
  while (settings.mode === 'fingers' && p.base === 10 && p.answer > 99) p = nextProblem(settings.tier, base());
  const period = audio.period;
  let beats = TIERS[settings.tier].windowBeats;
  while (beats * period < (base() === 4 ? MIN_WINDOW_BASE4_S : MIN_WINDOW_S)[settings.tier]) beats += 2;
  game.cur = Object.assign(p, { t0: now, deadline: now + beats * period, direct: p.base === 10 });
  game.buffer = '';
  finger.since = performance.now();
  el.equation.className = p.text.length > 9 ? 'long pop' : 'pop';
  el.eqText.textContent = p.text;
  renderAnswer();
  if (settings.mode === 'strike') {
    scene.showNodes(answerOptions(p), (v) => v.toString(p.base));
    // A hand already resting where a node appears must leave and come back.
    for (let h = 0; h < 2; h++) {
      const c = cursors[h];
      handState[h].node = c ? scene.nodeAt(c.x, c.y) : -1;
      handState[h].valid = false;
    }
  }
}

function submit(value, nodeIndex = -1) {
  const c = game.cur;
  if (!c) return;
  const now = audio.time;
  if (value === c.answer) {
    const left = Math.max(0, (c.deadline - now) / (c.deadline - c.t0));
    const onBeat = Math.abs(audio.beatError(now)) < audio.period * 0.14;
    const pts = Math.round((100 * settings.tier + 100 * left + (onBeat ? 50 : 0)) * (1 + Math.min(game.combo, 20) * 0.1));
    game.score += pts; game.combo++; game.correct++;
    game.bestCombo = Math.max(game.bestCombo, game.combo);
    if (onBeat) game.onBeat++;
    game.times.push(now - c.t0);
    el.score.textContent = game.score.toLocaleString();
    el.combo.textContent = game.combo > 1 ? `×${game.combo}` : '';
    el.eqAns.textContent = `= ${c.label}`;
    el.equation.classList.remove('pop'); el.equation.classList.add('good');
    flash(onBeat ? `+${pts} · ON BEAT` : `+${pts}`, 'good');
    if (nodeIndex >= 0) { scene.hitNode(nodeIndex, true); scene.clearNodes(); }
    else scene.burst(0, scene.toWorldY(0.52), 0x4dff88, 40);
    game.cur = null;
    game.spawnAfter = now + 0.25 + TIERS[settings.tier].restBeats * audio.period;
  } else {
    game.wrong++; game.combo = 0; game.buffer = '';
    el.combo.textContent = '';
    el.equation.classList.remove('pop', 'bad');
    void el.equation.offsetWidth;
    el.equation.classList.add('bad');
    flash('NOT QUITE', 'bad');
    if (nodeIndex >= 0) scene.hitNode(nodeIndex, false);
    renderAnswer();
    if (navigator.vibrate) navigator.vibrate(30);
  }
}

function miss(now) {
  const c = game.cur;
  game.missed++; game.combo = 0;
  el.combo.textContent = '';
  el.eqAns.textContent = `= ${c.label}`;
  el.equation.className = el.equation.className.replace('pop', '') + ' reveal';
  flash('TOO SLOW', 'warn');
  scene.clearNodes(c.answer);
  game.cur = null;
  game.spawnAfter = now + audio.period;
}

// One confirmed finger gesture: a whole answer in decimal Tier 1, otherwise a digit.
function enterCount(n) {
  const c = game.cur;
  if (!c) return;
  // Hand numbers pass through other values while fingers move, so only the answer counts.
  if (c.direct) { if (n === c.answer) submit(n); return; }
  if (n >= c.base) { flash('ONE DIGIT AT A TIME', 'warn'); return; }
  game.buffer += String(n);
  renderAnswer();
  if (game.buffer.length >= c.digits) submit(parseInt(game.buffer, c.base));
}

function updateFingers(nowMs) {
  const r = pollFinger(nowMs, base() === 4, !!game.cur, settings.hold);
  if (r.hit !== null) enterCount(r.hit);
  el.pad.classList.toggle('none', r.count === null);
  el.padNum.textContent = r.count === null ? (app.camOk ? 'SHOW HANDS' : 'KEYS') : String(r.count);
  el.padRing.style.strokeDashoffset = String(100 - r.progress * 100);
}

function updateCursors() {
  const strike = app.state === 'playing' && settings.mode === 'strike';
  for (let h = 0; h < 2; h++) {
    const s = tracker.slots[h];
    if (!s.active || !strike) { cursors[h] = null; continue; }
    const p = s.pts;
    let u, v;
    if (s.pinch) { u = (p[12] + p[24]) / 2; v = (p[13] + p[25]) / 2; }   // between thumb and index tips
    else if (s.fist) { u = p[27]; v = p[28]; }                           // knuckles of a punch
    else { u = p[24]; v = p[25]; }                                       // index fingertip
    const c = cursors[h] || (cursors[h] = { x: 0, y: 0, pinch: false });
    c.x = scene.toWorldX(u); c.y = scene.toWorldY(v); c.pinch = s.pinch;
  }
}

function updateStrike(nowMs) {
  for (const n of scene.nodes) n.hover = 0;
  for (let h = 0; h < 2; h++) {
    const c = cursors[h], st = handState[h];
    if (!c) { st.node = -1; st.pinch = false; continue; }
    let node = game.cur ? scene.nodeAt(c.x, c.y) : -1;
    // Hysteresis: a fingertip trembling on a node's edge has not left it.
    if (node < 0 && st.node >= 0 && game.cur && scene.nodeNear(st.node, c.x, c.y, 1.3)) node = st.node;
    if (node !== st.node) { st.node = node; st.enter = nowMs; st.valid = true; }
    const pinched = c.pinch && !st.pinch;
    st.pinch = c.pinch;
    if (node < 0) continue;
    scene.nodes[node].hover = 1;
    if (!scene.nodeArmed(node)) continue;
    if (pinched || (st.valid && nowMs - st.enter >= DWELL_MS)) {
      st.valid = false;
      submit(scene.nodes[node].value, node);
      if (!game.cur) return;
    }
  }
}

function updatePractice(ts, a) {
  const now = audio.time;
  let gate = -1;
  if (a.beat && a.bpm) game.bpms.push(a.bpm);
  if (!game.cur && a.beat && now >= game.spawnAfter) spawn(now);
  if (game.cur) {
    gate = (now - game.cur.t0) / (game.cur.deadline - game.cur.t0);
    if (gate >= 1) { miss(now); gate = -1; }
  }
  if (settings.mode === 'fingers') updateFingers(ts); else updateStrike(ts);
  el.timer.style.transform = `scaleX(${gate < 0 ? 0 : 1 - gate})`;
  el.timer.style.background = gate > 0.75 ? 'var(--bad)' : gate > 0.5 ? 'var(--warn)' : 'var(--good)';
  if (ts - statusT > 500) {
    statusT = ts;
    const hands = tracker.slots.filter((s) => s.active).length;
    const song = audio.hasFile ? ` · ${Math.round(audio.progress * 100)}%` : '';
    el.status.textContent = `${base() === 4 ? 'BASE 4 · ' : ''}${a.bpm ? `${Math.round(a.bpm)} BPM` : 'FINDING BEAT'} · ${app.camOk ? `${hands} HAND${hands === 1 ? '' : 'S'}` : 'NO CAMERA'}${song}`;
  }
  return gate;
}

// ------------------------------------------------------------------- loop
let lastTs = 0, slowFrames = 0, fpsN = 0, fpsT = 0, statusT = 0, idleSkip = 0;

function frame(ts) {
  requestAnimationFrame(frame);
  const live = app.state === 'playing' || app.state === 'lesson' || app.state === 'check';
  // On menus the backdrop only needs ~20 fps; keep the phone cool.
  if (!live && (idleSkip = (idleSkip + 1) % 3) !== 0) return;
  const dt = Math.min(0.05, (ts - lastTs) / 1000 || 0.016);
  lastTs = ts;

  const a = audio.update();
  let gate = -1;
  if (live) {
    tracker.update(ts);
    updateCursors();
    if (app.state === 'check') updateCheck(ts, dt);
    else if (app.state === 'lesson') updateLesson(ts);
    else gate = updatePractice(ts, a);
    // Sustained low frame rate: render at a lower resolution.
    fpsN++;
    if (ts - fpsT > 2000) {
      const fps = fpsN * 1000 / (ts - fpsT);
      fpsN = 0; fpsT = ts;
      slowFrames = fps < 45 ? slowFrames + 1 : 0;
      if (slowFrames >= 2) { scene.lowerQuality(); slowFrames = 0; }
    }
  } else {
    fpsN = 0; fpsT = ts;
  }
  scene.setHands(tracker.slots, cursors);
  scene.update(dt, a, gate);
  scene.render();
}
requestAnimationFrame(frame);

// ----------------------------------------------------------------- inputs
el.startBtn.addEventListener('click', startPractice);
$('againBtn').addEventListener('click', startPractice);
$('menuBtn').addEventListener('click', goHome);
$('pauseBtn').addEventListener('click', pause);
$('resumeBtn').addEventListener('click', resume);
$('endBtn').addEventListener('click', finish);
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });

// Tap / click an answer node (also the fallback when there is no camera).
el.gl.addEventListener('pointerdown', (e) => {
  if (app.state !== 'playing' || settings.mode !== 'strike' || !game.cur) return;
  const node = scene.nodeAt(scene.toWorldX(e.clientX / window.innerWidth), scene.toWorldY(e.clientY / window.innerHeight));
  if (node >= 0) submit(scene.nodes[node].value, node);
});

// Keyboard fallback for desktop: type the answer.
window.addEventListener('keydown', (e) => {
  if (app.state === 'lesson') {
    if (/^[0-9]$/.test(e.key)) lesson.manual = (lesson.manual * 10 + Number(e.key)) % (lesson.two ? 100 : 10);
    else if (e.key === 'Backspace') lesson.manual = 0;
    else if (e.key === 'Enter' || e.key === 'ArrowRight') lessonNext();
    else if (e.key === 'ArrowLeft') lessonBack();
    return;
  }
  if (e.key === 'Escape' || e.key === 'p') { if (app.state === 'playing') pause(); else resume(); return; }
  if (app.state !== 'playing' || !game.cur) return;
  if (e.key === 'Backspace') { game.buffer = ''; renderAnswer(); return; }
  if (!/^[0-9]$/.test(e.key) || Number(e.key) >= game.cur.base) return;
  game.buffer += e.key;
  if (game.buffer.length >= game.cur.digits) submit(parseInt(game.buffer, game.cur.base));
  else renderAnswer();
});

// ---------------------------------------------------------------- offline
function offlineStatus(text, ok) {
  el.offline.textContent = text;
  el.offline.classList.toggle('ok', !!ok);
}
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.addEventListener('message', (e) => {
    const m = e.data || {};
    if (m.type === 'precache-progress') offlineStatus(`Saving for offline ${m.done}/${m.total}`);
    if (m.type === 'offline-ready') offlineStatus('Offline ready', true);
  });
  // When a newer version has finished installing, load it as soon as the home screen is showing.
  const hadWorker = !!navigator.serviceWorker.controller;
  let reloadWanted = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadWorker) reloadWanted = true; });
  setInterval(() => { if (reloadWanted && (app.state === 'home' || app.state === 'setup')) { reloadWanted = false; location.reload(); } }, 1000);
  navigator.serviceWorker.register('./sw.js').then(() => navigator.serviceWorker.ready).then((reg) => {
    if (reg.active) reg.active.postMessage('status');
  }).catch(() => offlineStatus('Offline cache failed to install'));
} else {
  offlineStatus('Offline cache needs HTTPS or localhost');
}

applySettings();
renderHome();
setState('home', 'home');
window.__beatDigits = { app, game, lesson, progress, audio, tracker, scene, settings, check };   // handy in the console
