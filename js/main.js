// Beat Digits: game loop, input modes, HUD and menus.

import { Scene } from './scene.js';
import { AudioEngine } from './audio.js';
import { HandTracker } from './hands.js';
import { TIERS, TIER_BLURBS_BASE4, nextProblem, answerOptions } from './problems.js';

const $ = (id) => document.getElementById(id);
const el = {
  cam: $('cam'), gl: $('gl'), hud: $('hud'), menu: $('menu'), pause: $('pause'), results: $('results'),
  timer: $('timer').firstElementChild, score: $('score'), combo: $('combo'),
  equation: $('equation'), eqText: $('eqText'), eqAns: $('eqAns'), feedback: $('feedback'),
  pad: $('pad'), padRing: $('padRing'), padNum: $('padNum'), status: $('status'),
  file: $('file'), songHint: $('songHint'), clearSong: $('clearSong'),
  hold: $('hold'), holdOut: $('holdOut'), holdOpt: $('holdOpt'),
  startBtn: $('startBtn'), startHint: $('startHint'), offline: $('offline'), best: $('best'),
  modeHint: $('modeHint'), tierHint: $('tierHint'),
};

const MODE_HINTS = {
  fingers: 'Hold up the answer with one or two hands. Past Tier 1, enter one digit at a time; a fist is 0.',
  strike: 'Touch, punch or pinch the floating answer.',
};
const BASE4_FINGERS_HINT = 'Base 4, one hand, one digit at a time: fist is 0, index finger is 1, thumb is 2, both is 3.';
const MIN_WINDOW_BASE4_S = { 1: 3.0, 2: 5.0, 3: 6.0 };  // base 4 answers take more gestures
const MIN_WINDOW_S = { 1: 2.0, 2: 4.0, 3: 4.5 };   // never less thinking time than this, whatever the tempo
const DWELL_MS = 80;                                // touch must rest this long on a node to count

// --------------------------------------------------------------- settings
const settings = Object.assign({ mode: 'fingers', tier: 1, hold: 450, backdrop: 'dim', base: 'decimal' }, load('bd-settings'));
const base = () => (settings.base === 'base4' ? 4 : 10);
function load(key) { try { return JSON.parse(localStorage.getItem(key)) || {}; } catch (e) { return {}; } }
function save(key, val) { try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) { /* private mode */ } }

const bestKey = () => `${settings.mode}-${settings.tier}${base() === 4 ? '-base4' : ''}`;

function applySettings() {
  document.body.dataset.mode = settings.mode;
  document.body.dataset.backdrop = settings.backdrop;
  for (const seg of document.querySelectorAll('.seg')) {
    for (const b of seg.children) b.setAttribute('aria-pressed', String(b.dataset.v === String(settings[seg.dataset.setting])));
  }
  const b4 = base() === 4;
  el.modeHint.textContent = b4 && settings.mode === 'fingers' ? BASE4_FINGERS_HINT : MODE_HINTS[settings.mode];
  el.tierHint.textContent = b4 ? TIER_BLURBS_BASE4[settings.tier] : TIERS[settings.tier].blurb;
  scene.twoFinger = b4 && settings.mode === 'fingers';
  el.hold.value = settings.hold;
  el.holdOut.textContent = `${settings.hold} ms`;
  el.holdOpt.hidden = settings.mode !== 'fingers';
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

// ---------------------------------------------------------------- engines
const scene = new Scene(el.gl);
const audio = new AudioEngine();
const tracker = new HandTracker();
let trackerError = null;
const trackerReady = tracker.init().catch((err) => { trackerError = err; console.warn('Hand tracker failed to load', err); });

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  scene.resize(w, h);
  tracker.viewAspect = w / h;
}
window.addEventListener('resize', resize);
window.addEventListener('orientationchange', () => setTimeout(resize, 250));
resize();

// ------------------------------------------------------------------ music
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
audio.onEnded = () => { if (game.state === 'playing') finish(); };

// ------------------------------------------------------------------- game
const game = {
  state: 'menu', cur: null, spawnAfter: 0,
  score: 0, combo: 0, bestCombo: 0, correct: 0, wrong: 0, missed: 0, onBeat: 0, times: [], bpms: [],
  buffer: '', camOk: false,
};
const finger = { cand: null, since: 0, last: null, released: true, hist: [], shown: null };
const handState = [0, 1].map(() => ({ node: -1, enter: 0, valid: false, pinch: false }));
const cursors = [null, null];
let wakeLock = null;

function show(name) {
  el.menu.hidden = name !== 'menu';
  el.pause.hidden = name !== 'pause';
  el.results.hidden = name !== 'results';
  el.hud.hidden = name === 'menu' || name === 'results';
}

let starting = false;
async function start() {
  if (starting) return;
  starting = true;
  audio.unlock();                       // must happen inside the tap
  el.startBtn.disabled = true;
  el.startHint.classList.remove('err');
  el.startHint.textContent = 'Starting camera';
  game.camOk = false;
  try {
    await trackerReady;
    if (trackerError) throw trackerError;
    await tracker.startCamera(el.cam);
    el.cam.classList.add('on');
    game.camOk = true;
  } catch (err) {
    console.warn('Camera unavailable', err);
  }
  Object.assign(game, { cur: null, score: 0, combo: 0, bestCombo: 0, correct: 0, wrong: 0, missed: 0, onBeat: 0, times: [], bpms: [], buffer: '' });
  try {
    await audio.play(true);
  } catch (err) {
    el.songHint.textContent = 'This browser could not play that file. Try another, or use the built-in beat.';
    el.songHint.classList.add('err');
    tracker.stopCamera();
    el.cam.classList.remove('on');
    el.startBtn.disabled = false; el.startHint.textContent = '';
    starting = false;
    return;
  }
  game.spawnAfter = audio.time + 1.6;   // short count-in
  game.state = 'playing';
  el.score.textContent = '0'; el.combo.textContent = '';
  el.eqText.textContent = 'Ready'; el.eqAns.textContent = ''; el.equation.className = '';
  el.timer.style.transform = 'scaleX(0)';
  show('game');
  if (!game.camOk) flash(settings.mode === 'fingers' ? 'NO CAMERA · TYPE DIGITS' : 'NO CAMERA · TAP ANSWERS', 'warn');
  el.startBtn.disabled = false; el.startHint.textContent = '';
  starting = false;
  try { wakeLock = await navigator.wakeLock.request('screen'); } catch (e) { /* optional */ }
}

function pause() {
  if (game.state !== 'playing') return;
  game.state = 'paused';
  audio.pause();
  show('pause');
}

async function resume() {
  if (game.state !== 'paused') return;
  audio.unlock();
  await audio.play(false);
  game.state = 'playing';
  show('game');
}

function finish() {
  game.state = 'results';
  audio.pause();
  tracker.stopCamera();
  el.cam.classList.remove('on');
  scene.clearNodes();
  game.cur = null;
  if (wakeLock) { wakeLock.release().catch(() => {}); wakeLock = null; }
  const attempts = game.correct + game.wrong + game.missed;
  const avg = game.times.length ? game.times.reduce((a, b) => a + b, 0) / game.times.length : 0;
  const bpms = game.bpms.slice().sort((a, b) => a - b);
  $('resTitle').textContent = `${settings.mode === 'fingers' ? 'Finger count' : 'Strike'} · ${TIERS[settings.tier].name}${base() === 4 ? ' · Base 4' : ''}`;
  $('resScore').textContent = game.score.toLocaleString();
  $('resAcc').textContent = attempts ? `${Math.round(100 * game.correct / attempts)}%` : '–';
  $('resTime').textContent = avg ? `${avg.toFixed(2)} s` : '–';
  $('resSolved').textContent = `${game.correct} / ${game.correct + game.missed}`;
  $('resCombo').textContent = String(game.bestCombo);
  $('resBeat').textContent = game.correct ? `${Math.round(100 * game.onBeat / game.correct)}%` : '–';
  $('resBpm').textContent = bpms.length ? `${Math.round(bpms[bpms.length >> 1])} BPM` : '–';
  const best = load('bd-best'), key = bestKey();
  if (game.score > (best[key] || 0)) { best[key] = game.score; save('bd-best', best); }
  applySettings();
  show('results');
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
  const p = nextProblem(settings.tier, base());
  const period = audio.period;
  let beats = TIERS[settings.tier].windowBeats;
  while (beats * period < (base() === 4 ? MIN_WINDOW_BASE4_S : MIN_WINDOW_S)[settings.tier]) beats += 2;
  game.cur = Object.assign(p, { t0: now, deadline: now + beats * period, direct: settings.tier === 1 && p.base === 10 });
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

// One confirmed finger gesture: a whole answer in Tier 1, otherwise a digit.
function enterCount(n) {
  const c = game.cur;
  if (!c) return;
  if (c.direct) { submit(n); return; }
  if (n >= c.base) { flash('ONE DIGIT AT A TIME', 'warn'); return; }
  game.buffer += String(n);
  renderAnswer();
  if (game.buffer.length >= c.digits) submit(parseInt(game.buffer, c.base));
}

function updateFingers(nowMs) {
  if (tracker.fresh) {
    const t = base() === 4 ? tracker.twoFinger : tracker.total;
    finger.hist.push(t === null ? -1 : t);
    if (finger.hist.length > 3) finger.hist.shift();
    // Majority of the last three detections, so one bad frame cannot reset a hold.
    const h = finger.hist;
    const v = h.length < 3 ? h[h.length - 1] : (h[0] === h[1] || h[0] === h[2] ? h[0] : h[1] === h[2] ? h[1] : h[2]);
    finger.shown = v < 0 ? null : v;
  }
  const count = game.camOk ? finger.shown : null;
  let progress = 0;
  if (count === null) {
    finger.cand = null; finger.released = true;
  } else {
    if (count !== finger.cand) {
      finger.cand = count; finger.since = nowMs;
      if (count !== finger.last) finger.released = true;
    }
    if (game.cur) {
      // Repeating the previous gesture without letting go takes a longer hold,
      // so the last answer cannot fire again by accident on the next problem.
      const need = count === finger.last && !finger.released ? settings.hold * 2.5 : settings.hold;
      progress = Math.min(1, (nowMs - finger.since) / need);
      if (progress >= 1) {
        finger.last = count; finger.released = false; finger.since = nowMs;
        enterCount(count);
        progress = 0;
      }
    }
  }
  el.pad.classList.toggle('none', count === null);
  el.padNum.textContent = count === null ? (game.camOk ? 'SHOW HANDS' : 'KEYS') : String(count);
  el.padRing.style.strokeDashoffset = String(100 - progress * 100);
}

function updateCursors() {
  for (let h = 0; h < 2; h++) {
    const s = tracker.slots[h];
    if (!s.active || settings.mode !== 'strike') { cursors[h] = null; continue; }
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

// ------------------------------------------------------------------- loop
let lastTs = 0, slowFrames = 0, fpsN = 0, fpsT = 0, statusT = 0, idleSkip = 0;

function frame(ts) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (ts - lastTs) / 1000 || 0.016);
  const playing = game.state === 'playing';
  // Outside a session the backdrop only needs ~20 fps; keep the phone cool.
  if (!playing && (idleSkip = (idleSkip + 1) % 3) !== 0) return;
  lastTs = ts;

  const a = audio.update();
  let gate = -1;
  if (playing) {
    tracker.update(ts);
    updateCursors();
    const now = audio.time;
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
      el.status.textContent = `${base() === 4 ? 'BASE 4 · ' : ''}${a.bpm ? `${Math.round(a.bpm)} BPM` : 'FINDING BEAT'} · ${game.camOk ? `${hands} HAND${hands === 1 ? '' : 'S'}` : 'NO CAMERA'}${song}`;
    }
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
  scene.update(playing ? dt : dt * 3, a, gate);
  scene.render();
}
requestAnimationFrame(frame);

// ----------------------------------------------------------------- inputs
el.startBtn.addEventListener('click', start);
$('againBtn').addEventListener('click', start);
$('menuBtn').addEventListener('click', () => { game.state = 'menu'; show('menu'); });
$('pauseBtn').addEventListener('click', pause);
$('resumeBtn').addEventListener('click', resume);
$('endBtn').addEventListener('click', finish);
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });

// Tap / click an answer node (also the fallback when there is no camera).
el.gl.addEventListener('pointerdown', (e) => {
  if (game.state !== 'playing' || settings.mode !== 'strike' || !game.cur) return;
  const node = scene.nodeAt(scene.toWorldX(e.clientX / window.innerWidth), scene.toWorldY(e.clientY / window.innerHeight));
  if (node >= 0) submit(scene.nodes[node].value, node);
});

// Keyboard fallback for desktop testing: type the answer.
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' || e.key === 'p') { if (game.state === 'playing') pause(); else resume(); return; }
  if (game.state !== 'playing' || !game.cur) return;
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
  navigator.serviceWorker.register('./sw.js').then(() => navigator.serviceWorker.ready).then((reg) => {
    if (reg.active) reg.active.postMessage('status');
  }).catch(() => offlineStatus('Offline cache failed to install'));
} else {
  offlineStatus('Offline cache needs HTTPS or localhost');
}

applySettings();
show('menu');
window.__beatDigits = { game, audio, tracker, scene, settings };   // handy in the console
