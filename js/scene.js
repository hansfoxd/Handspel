// Three.js scene: beat-reactive tunnel, deadline gate, answer nodes, hand
// skeletons and hit particles. Everything is unlit and instanced so it stays
// cheap on mobile GPUs.

import * as THREE from '../vendor/three.module.js';

const BONES = [[0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8], [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16], [13, 17], [17, 18], [18, 19], [19, 20], [0, 17]];
const TIPS = [4, 8, 12, 16, 20];
const CAM_Z = 10, FOV = 55;
const RINGS = 34, RING_GAP = 3.2, STARS = 220, SPARKS = 160, MAX_NODES = 4;
const HAND_COLORS = [0x3df2ff, 0xb9ff4a];

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0), _c = new THREE.Color();
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);

export class Scene {
  constructor(canvas) {
    this.renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: false, stencil: false, powerPreference: 'high-performance' });
    this.renderer.setClearColor(0x000000, 0);
    this.pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    this.renderer.setPixelRatio(this.pixelRatio);
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 200);
    this.camera.position.z = CAM_Z;
    this.H = Math.tan(THREE.MathUtils.degToRad(FOV / 2)) * CAM_Z;   // half-height of the z=0 plane
    this.W = this.H;
    this.kick = 0; this.travel = 0; this.spin = 0;
    this.buildTunnel(); this.buildGate(); this.buildNodes(); this.buildHands(); this.buildSparks();
  }

  // ------------------------------------------------------------------ setup
  buildTunnel() {
    const geo = new THREE.TorusGeometry(1, 0.0045, 3, 6);
    this.rings = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial(), RINGS);
    this.rings.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < RINGS; i++) this.rings.setColorAt(i, _c.set(0x000000));
    this.rings.frustumCulled = false;
    this.scene.add(this.rings);

    const pos = new Float32Array(STARS * 3);
    for (let i = 0; i < STARS; i++) {
      const r = 4 + Math.random() * 12, a = Math.random() * Math.PI * 2;
      pos[i * 3] = Math.cos(a) * r; pos[i * 3 + 1] = Math.sin(a) * r; pos[i * 3 + 2] = -Math.random() * 110 + 8;
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0x8899bb, size: 0.09, sizeAttenuation: true }));
    this.stars.frustumCulled = false;
    this.scene.add(this.stars);
  }

  buildGate() {
    this.gate = new THREE.Mesh(new THREE.TorusGeometry(1, 0.022, 4, 40), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    this.gate.visible = false;
    this.scene.add(this.gate);
  }

  buildNodes() {
    const shell = new THREE.IcosahedronGeometry(1, 1), core = new THREE.IcosahedronGeometry(0.9, 1);
    this.nodes = [];
    for (let i = 0; i < MAX_NODES; i++) {
      const group = new THREE.Group();
      const wire = new THREE.Mesh(shell, new THREE.MeshBasicMaterial({ color: 0xffffff, wireframe: true }));
      const body = new THREE.Mesh(core, new THREE.MeshBasicMaterial({ color: 0x05080d }));
      const canvas = document.createElement('canvas');
      canvas.width = 256; canvas.height = 128;
      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
      label.scale.set(2.4, 1.2, 1);
      label.renderOrder = 5;
      group.add(body, wire, label);
      group.visible = false;
      this.scene.add(group);
      this.nodes.push({ group, wire, canvas, tex, label, x: 0, y: 0, r: 1, value: 0, state: 'off', t: 0, hover: 0 });
    }
  }

  buildHands() {
    const mat = () => new THREE.MeshBasicMaterial({ depthTest: false, depthWrite: false });
    this.bones = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 5, 1, true), mat(), BONES.length * 2);
    this.joints = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), mat(), 42);
    for (const mesh of [this.bones, this.joints]) {
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.frustumCulled = false;
      mesh.renderOrder = 10;
      for (let i = 0; i < mesh.count; i++) {
        mesh.setMatrixAt(i, ZERO);
        mesh.setColorAt(i, _c.set(HAND_COLORS[i < mesh.count / 2 ? 0 : 1]));
      }
      this.scene.add(mesh);
    }
    this.cursors = [0, 1].map((h) => {
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.84, 1, 24),
        new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false, depthWrite: false }));
      ring.renderOrder = 11; ring.visible = false;
      this.scene.add(ring);
      return ring;
    });
    this.world = [new Float32Array(63), new Float32Array(63)];
  }

  buildSparks() {
    this.sparkPos = new Float32Array(SPARKS * 3).fill(999);
    this.sparkVel = new Float32Array(SPARKS * 3);
    this.sparkLife = new Float32Array(SPARKS);
    const col = new Float32Array(SPARKS * 3);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.sparkPos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3).setUsage(THREE.DynamicDrawUsage));
    this.sparks = new THREE.Points(g, new THREE.PointsMaterial({
      size: 0.22, vertexColors: true, depthTest: false, transparent: true, blending: THREE.AdditiveBlending,
    }));
    this.sparks.frustumCulled = false; this.sparks.renderOrder = 12;
    this.scene.add(this.sparks);
    this.sparkNext = 0;
  }

  resize(w, h) {
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.W = this.H * this.camera.aspect;
    this.layoutNodes();
  }

  // Drop resolution a step when the device cannot hold frame rate.
  lowerQuality() {
    if (this.pixelRatio <= 1) return false;
    this.pixelRatio = Math.max(1, this.pixelRatio - 0.25);
    this.renderer.setPixelRatio(this.pixelRatio);
    return true;
  }

  // Screen-normalised (0..1, y down) → world units on the z=0 plane.
  toWorldX(u) { return (u - 0.5) * 2 * this.W; }
  toWorldY(v) { return (0.5 - v) * 2 * this.H; }

  // ------------------------------------------------------------------ nodes
  layoutNodes() {
    const portrait = this.camera.aspect < 1;
    const spots = portrait
      ? [[0.27, 0.47], [0.73, 0.47], [0.27, 0.72], [0.73, 0.72]]
      : [[0.14, 0.6], [0.38, 0.68], [0.62, 0.68], [0.86, 0.6]];
    const r = Math.min(this.W * 0.36, this.H * 0.2);
    this.nodes.forEach((n, i) => {
      n.x = this.toWorldX(spots[i][0]); n.y = this.toWorldY(spots[i][1]); n.r = r;
      n.group.position.set(n.x, n.y, 0);
    });
  }

  showNodes(values, fmt = String) {
    this.nodes.forEach((n, i) => {
      if (i >= values.length) { n.state = 'off'; n.group.visible = false; return; }
      n.value = values[i]; n.state = 'in'; n.t = 0; n.hover = 0;
      const ctx = n.canvas.getContext('2d');
      ctx.clearRect(0, 0, 256, 128);
      const text = fmt(values[i]);
      ctx.font = `700 ${text.length > 2 ? 84 : 100}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = '#fff';
      ctx.fillText(text, 128, 70);
      n.tex.needsUpdate = true;
      n.wire.material.color.set(0xffffff);
      n.label.visible = true;
      n.group.visible = true;
      n.group.scale.setScalar(0.001);
    });
  }

  // Index of the live node containing world point (x, y), or -1.
  nodeAt(x, y) {
    for (let i = 0; i < MAX_NODES; i++) {
      const n = this.nodes[i];
      if ((n.state === 'in' || n.state === 'idle') && Math.hypot(x - n.x, y - n.y) < n.r * 1.08) return i;
    }
    return -1;
  }

  nodeArmed(i) { return this.nodes[i].state === 'idle'; }

  nodeNear(i, x, y, factor) {
    const n = this.nodes[i];
    return (n.state === 'in' || n.state === 'idle') && Math.hypot(x - n.x, y - n.y) < n.r * factor;
  }

  hitNode(i, correct) {
    const n = this.nodes[i];
    n.state = correct ? 'pop' : 'bad'; n.t = 0;
    n.wire.material.color.set(correct ? 0x4dff88 : 0xff3355);
    this.burst(n.x, n.y, correct ? 0x4dff88 : 0xff3355, correct ? 46 : 14);
  }

  clearNodes(revealValue = null) {
    for (const n of this.nodes) {
      if (n.state === 'in' || n.state === 'idle') {
        if (revealValue !== null && n.value === revealValue) {   // show the answer that was missed
          n.state = 'reveal'; n.t = 0; n.wire.material.color.set(0xffc23d);
        } else { n.state = 'out'; n.t = 0; }
      }
    }
  }

  // ------------------------------------------------------------------ hands
  // slots: HandTracker slots. Returns nothing; world-space points are kept in
  // this.world for hit-testing. `cursor[h]` = {x, y, pinch} or null.
  setHands(slots, cursors) {
    for (let h = 0; h < 2; h++) {
      const slot = slots[h], w = this.world[h];
      const bi = h * BONES.length, ji = h * 21;
      if (!slot || !slot.active) {
        for (let i = 0; i < BONES.length; i++) this.bones.setMatrixAt(bi + i, ZERO);
        for (let i = 0; i < 21; i++) this.joints.setMatrixAt(ji + i, ZERO);
        this.cursors[h].visible = false;
        continue;
      }
      // Push each joint along its camera ray by its relative depth: the
      // on-screen position stays exact while nearer joints draw larger.
      for (let j = 0; j < 21; j++) {
        const d = Math.max(-2.5, Math.min(2.5, -slot.pts[j * 3 + 2] * 2 * this.W));
        const k = (CAM_Z - d) / CAM_Z;
        w[j * 3] = this.toWorldX(slot.pts[j * 3]) * k;
        w[j * 3 + 1] = this.toWorldY(slot.pts[j * 3 + 1]) * k;
        w[j * 3 + 2] = d;
      }
      const palm = Math.hypot(w[27] - w[0], w[28] - w[1], w[29] - w[2]) || 1;
      const br = palm * 0.022, jr = palm * 0.042;
      for (let i = 0; i < BONES.length; i++) {
        const [a, b] = BONES[i];
        _a.set(w[a * 3], w[a * 3 + 1], w[a * 3 + 2]); _b.set(w[b * 3], w[b * 3 + 1], w[b * 3 + 2]);
        _p.addVectors(_a, _b).multiplyScalar(0.5);
        _s.subVectors(_b, _a);
        const len = _s.length() || 1e-4;
        _q.setFromUnitVectors(_up, _s.divideScalar(len));
        _m.compose(_p, _q, _s.set(br, len, br));
        this.bones.setMatrixAt(bi + i, _m);
      }
      _q.identity();
      for (let j = 0; j < 21; j++) {
        const f = TIPS.indexOf(j);
        const lit = f >= 0 && slot.ext[f] && (!this.twoFinger || f < 2);           // fingertips that currently count
        const r = lit ? jr * 1.6 : jr;
        _m.compose(_p.set(w[j * 3], w[j * 3 + 1], w[j * 3 + 2]), _q, _s.set(r, r, r));
        this.joints.setMatrixAt(ji + j, _m);
        if (f >= 0) this.joints.setColorAt(ji + j, _c.set(lit ? 0xffffff : HAND_COLORS[h]));
      }
      const cur = cursors && cursors[h], ring = this.cursors[h];
      ring.visible = !!cur;
      if (cur) {
        ring.position.set(cur.x, cur.y, 0.01);
        ring.scale.setScalar(palm * (cur.pinch ? 0.12 : 0.22));
        ring.material.color.set(cur.pinch ? 0xffc23d : 0xffffff);
      }
    }
    this.bones.instanceMatrix.needsUpdate = true;
    this.joints.instanceMatrix.needsUpdate = true;
    this.joints.instanceColor.needsUpdate = true;
  }

  // ---------------------------------------------------------------- effects
  burst(x, y, color, count = 30) {
    _c.set(color);
    const col = this.sparks.geometry.attributes.color.array;
    for (let n = 0; n < count; n++) {
      const i = this.sparkNext; this.sparkNext = (i + 1) % SPARKS;
      const a = Math.random() * Math.PI * 2, sp = 2 + Math.random() * 7;
      this.sparkPos[i * 3] = x; this.sparkPos[i * 3 + 1] = y; this.sparkPos[i * 3 + 2] = 0.2;
      this.sparkVel[i * 3] = Math.cos(a) * sp; this.sparkVel[i * 3 + 1] = Math.sin(a) * sp; this.sparkVel[i * 3 + 2] = (Math.random() - 0.3) * 4;
      this.sparkLife[i] = 0.35 + Math.random() * 0.35;
      col[i * 3] = _c.r; col[i * 3 + 1] = _c.g; col[i * 3 + 2] = _c.b;
    }
    this.sparks.geometry.attributes.color.needsUpdate = true;
  }

  // gate: 0..1 progress of the current problem towards its deadline, or -1.
  update(dt, audio, gate) {
    if (audio.beat) this.kick = 1;
    this.kick *= Math.exp(-dt * 7);
    const bass = audio.bass || 0, kick = this.kick;

    // Tunnel speed follows tempo and surges with low-frequency energy.
    const speed = 5 + (audio.bpm ? audio.bpm / 12 : 4) + bass * 14 + kick * 10;
    this.travel += speed * dt;
    this.spin += dt * 0.08;
    const span = RINGS * RING_GAP;
    for (let i = 0; i < RINGS; i++) {
      const z = ((i * RING_GAP + this.travel) % span) - span + 3;
      const near = 1 + (z - 3) / span;                            // 0 far → 1 near
      const rad = 7.2 * (1 + kick * 0.07 * near);
      _q.setFromAxisAngle(_a.set(0, 0, 1), this.spin + i * 0.26);
      _m.compose(_p.set(0, 0, z), _q, _s.set(rad, rad, rad));
      this.rings.setMatrixAt(i, _m);
      // Fade in from the distance and out again just before passing the hand plane.
      const lum = near * near * Math.min(1, (3 - z) / 6) * (0.22 + bass * 0.25 + kick * 0.5);
      _c.setHSL(0.52 + (i % 6) * 0.012 + kick * 0.04, 0.9, Math.min(0.5, lum * 0.5));
      this.rings.setColorAt(i, _c);
    }
    this.rings.instanceMatrix.needsUpdate = true;
    this.rings.instanceColor.needsUpdate = true;

    const sp = this.stars.geometry.attributes.position;
    for (let i = 0; i < STARS; i++) {
      let z = sp.array[i * 3 + 2] + speed * dt * 1.4;
      if (z > 10) z -= 118;
      sp.array[i * 3 + 2] = z;
    }
    sp.needsUpdate = true;

    this.gate.visible = gate >= 0;
    if (gate >= 0) {
      const g = Math.min(1, gate);
      this.gate.position.z = -75 + 80 * g;
      const r = 6.4 * (1 + kick * 0.05);
      this.gate.scale.set(r, r, r);
      this.gate.rotation.z = -this.spin * 3;
      this.gate.material.color.setHSL(0.38 * (1 - g * g), 1, 0.55);     // green → amber → red
    }

    for (const n of this.nodes) {
      if (n.state === 'off') continue;
      n.t += dt;
      let s = 1;
      if (n.state === 'in') { s = Math.min(1, n.t / 0.22); if (s >= 1) n.state = 'idle'; s = 1 - (1 - s) * (1 - s); }
      else if (n.state === 'idle') s = 1 + n.hover * 0.12 + kick * 0.05;
      else if (n.state === 'pop') { s = 1 + n.t * 5; n.label.visible = false; if (n.t > 0.16) n.state = 'off'; }
      else if (n.state === 'bad' || n.state === 'out') { s = Math.max(0, 1 - n.t / 0.2); if (s <= 0) n.state = 'off'; }
      else if (n.state === 'reveal') { s = 1.1; if (n.t > 0.7) { n.state = 'out'; n.t = 0; } }
      if (n.state === 'off') { n.group.visible = false; continue; }
      n.group.scale.setScalar(Math.max(0.001, s * n.r));
      n.wire.rotation.y += dt * 0.7; n.wire.rotation.x += dt * 0.3;
    }

    const col = this.sparks.geometry.attributes.color;
    for (let i = 0; i < SPARKS; i++) {
      if (this.sparkLife[i] <= 0) continue;
      this.sparkLife[i] -= dt;
      if (this.sparkLife[i] <= 0) { this.sparkPos[i * 3 + 2] = 999; continue; }
      for (let k = 0; k < 3; k++) this.sparkPos[i * 3 + k] += this.sparkVel[i * 3 + k] * dt;
      const fade = Math.exp(-dt * 4);
      col.array[i * 3] *= fade; col.array[i * 3 + 1] *= fade; col.array[i * 3 + 2] *= fade;
    }
    this.sparks.geometry.attributes.position.needsUpdate = true;
    col.needsUpdate = true;
  }

  render() { this.renderer.render(this.scene, this.camera); }
}
