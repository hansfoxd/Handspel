# Beat Digits

Mental arithmetic answered with your hands, paced by your own music. A static, offline-first PWA:
Three.js for the scene, MediaPipe Hand Landmarker for tracking, Web Audio for playback and beat detection.
After the first load it makes no network requests at all.

## Quick start

The folder is ready to serve as-is: the libraries, the WASM runtime and the hand model are already in
`vendor/`, `wasm/` and `models/`.

```bash
npm start
```

That serves the folder at `http://localhost:5173`. Any static server works (`npx vite --host`,
`python3 -m http.server 5173`); there is no build step.

On a desktop without a webcam you can still try it: type the answer in Finger-count mode, click the
answer nodes in Strike mode.

## Re-downloading the MediaPipe and Three.js files

Only needed if you delete them or want to update versions (pinned in `package.json`).

```bash
npm run setup
```

This installs `three` and `@mediapipe/tasks-vision` into `node_modules`, then copies what the app needs:

| File | Comes from |
| --- | --- |
| `vendor/three.module.js`, `vendor/three.core.js` | `node_modules/three/build/` |
| `vendor/vision_bundle.mjs` | `node_modules/@mediapipe/tasks-vision/` |
| `wasm/vision_wasm_internal.js`, `wasm/vision_wasm_internal.wasm` | `node_modules/@mediapipe/tasks-vision/wasm/` |
| `models/hand_landmarker.task` | downloaded from Google's model storage (URL below) |

To do it by hand instead, copy the files in the table and download the model:

```bash
curl -L -o models/hand_landmarker.task https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/latest/hand_landmarker.task
```

If you change any of these files, bump `VERSION` at the top of `sw.js` so installed copies refresh
their cache.

## Installing on your phone

Camera access and service workers need a secure origin: HTTPS, or `localhost`.

**Option A: USB port forwarding (Android + Chrome)**

1. Run `npm start` on the computer.
2. Plug the phone in with USB debugging on, open `chrome://inspect/#devices` on the computer, click
   **Port forwarding**, and add `5173` → `localhost:5173`.
3. On the phone, open `http://localhost:5173` in Chrome.

**Option B: temporary HTTPS hosting (Android or iPhone)**

Upload the whole folder to GitHub Pages, Netlify or similar and open that URL on the phone. All paths
are relative, so it works from a sub-path such as `https://you.github.io/beat-digits/`.

**Then, either way**

1. Wait for the footer of the menu to read **Offline ready** (about 25 MB is cached the first time).
2. Android Chrome: menu → **Add to Home screen** / **Install app**.
   iPhone Safari: Share → **Add to Home Screen**.
3. Open it once from the home-screen icon while still online and wait for **Offline ready** again.
   On iPhone the installed app has its own storage, separate from Safari, so this first launch is
   what fills its cache.
4. Turn on Airplane Mode and launch it. From here on it runs entirely from the phone's storage.

## Playing

The app uses the back camera by default; **Switch camera** on the camera check screen changes to the front one and the choice is remembered. Prop the phone up so the camera sees your hands; portrait and landscape both work. Pick an
input mode, a tier and (optionally) a song, then tap **Start** and allow the camera.

**Finger count**

- Tier 1: hold up the answer, 0–10, across one or two hands. A fist is 0.
- Tiers 2–3: enter the answer one digit at a time. The blanks after `=` fill in as you go.
- A gesture counts once it has been held steady for the hold time (450 ms by default; change it under
  **Options**). The ring around the number shows the hold filling.
- To enter the same digit twice (`44`), drop your hand between them or just keep holding: a repeat
  needs a longer hold, which also stops your last answer firing again on the next problem.
- Fingertips that are being counted light up white on the skeleton.

**Strike**

- Four answer nodes float in front of you. Touch the right one with an index fingertip, punch it
  with a fist, or pinch it.
- A hand that is already resting where a node appears has to leave and come back (or pinch).

**Music and rhythm**

- **Choose a song** opens the phone's file picker (MP3, WAV, M4A, OGG; whatever the browser can
  decode). The file is played straight from storage and never uploaded.
- With no song chosen, a built-in 100 BPM beat plays.
- Problems appear on a beat and expire a fixed number of beats later (the bar across the top and the
  ring flying towards you). Answering on a beat earns a bonus; so do speed and streaks.
- The session ends when the song does. Pause with the button in the top-right corner.

## Lessons: calculating on your hands

The home screen opens on an eight-lesson course in ordinary numbers. The whole method is four rules:
a finger is worth 1, the thumb is worth 5, the left hand is worth ten times the right, and when there
is no room you swap for the next bigger thing (four fingers and one more for the thumb, ten ones for
one finger on the left hand). The hands hold the running number, so sums are done by moving fingers.

- Lessons 1 to 5 use one hand (0 to 9: counting, adding, swapping, taking away), so the other hand
  can hold the phone. Lessons 6 to 8 use both hands (up to 99); stand the phone up and use
  **Flip camera** so the screen-side camera watches you.
- Every lesson starts with explaining pages (read, then tap Next) and draws the hands for each step.
- A step passes when your hands show the answer and hold still. Other numbers are never marked
  wrong. The strip at the bottom shows what the camera reads.
- The camera check before each lesson shows the camera view and waits until a hand is tracked; its
  status line (version, tracking mode, camera, checks per second) helps when a hand is not found.

**Rhythm practice** is the timed game. With **Hand numbers** you show the whole answer (0 to 99) on
your hands. **Two fingers (base 4)** is still there as an alternative number system.

## Tiers

| Tier | Problems | Time per problem |
| --- | --- | --- |
| 1 | Single-digit `+` and `−`, answers 0–10 | 4 beats |
| 2 | Two-digit `+` and `−`, times tables to 12 | 8 beats |
| 3 | Mixed and two-step, e.g. `(7 × 6) − 8`, `84 ÷ 7`, `17 × 6` | 8 beats, no rest between problems |

On fast songs the window stretches by two beats at a time so it never drops under 2 s / 4 s / 4.5 s.

## How it works

| File | Role |
| --- | --- |
| `js/main.js` | Game loop, both input modes, scoring, HUD, menus |
| `js/hands.js` | Camera, Hand Landmarker, finger/pinch/fist classification, mirroring |
| `js/audio.js` | Playback, bass-energy onset detection, tempo estimate, beat grid, built-in beat |
| `js/scene.js` | Three.js tunnel, deadline ring, answer nodes, hand skeleton, particles |
| `js/problems.js` | Problem and distractor generation per tier |
| `sw.js` | Precaches every file on install, then serves cache-first |

Beat tracking reads the 35–150 Hz band from an `AnalyserNode` each frame, flags onsets where that
energy jumps above its running average, estimates tempo from the gaps between onsets (folded into
75–150 BPM, so a 174 BPM track is counted at 87), and keeps a beat grid phase-locked to the hits so
beats keep coming through quiet passages.

To keep phones cool: the camera runs at 640×480 / 30 fps and tracking runs once per camera frame,
rendering is unlit and instanced with the pixel ratio capped at 2 (and stepped down automatically if
frame rate sags), menus render at a third of the frame rate, and the camera is released between
sessions.

## Troubleshooting

- **Camera prompt never appears / "NO CAMERA"**: the page is not on HTTPS or `localhost`, or the
  permission was denied. Fix it in the browser's site settings and reload.
- **Counts flicker**: face your palm or the back of your hand to the camera with fingers spread, keep
  your hands in the lit part of the frame, or raise the hold time.
- **"FINDING BEAT" stays on**: the track has little low-frequency punch. The game still runs on a
  steady 120 BPM grid until a tempo is found.
- **Changes do not show up on the phone**: bump `VERSION` in `sw.js`, reload twice.

Three.js is MIT licensed and MediaPipe is Apache 2.0; their licence files are in `vendor/`.
