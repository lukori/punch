// The universe: a path of black holes, planets, stars and the ship. Everything is drawn in greys,
// then turned into pure black and white pixels at the end.
import * as THREE from '../vendor/three.module.js';
THREE.ColorManagement.enabled = false;

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0), HOLE = 5.2;
const smooth = u => u * u * (3 - 2 * u);

// ---- shaders -----------------------------------------------------------------------------
const holeMaterial = () => new THREE.ShaderMaterial({
  transparent: true, side: THREE.DoubleSide, uniforms: { time: { value: 0 }, near: { value: 0 } },
  vertexShader: 'varying vec2 p; void main(){ p = uv*2.-1.; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: `varying vec2 p; uniform float time, near;
    void main(){
      float r = length(p), a = atan(p.y, p.x);
      if (r > 1.) discard;
      if (r < .4) { gl_FragColor = vec4(0.,0.,0.,1.); return; }
      if (r < .45) { gl_FragColor = vec4(1.); return; }
      float arms = .5 + .5*sin(a*3. + log(r)*9. + time*3.);
      float dark = pow(1. - (r-.45)/.55, 1.4) * (.35 + .75*arms) * (.75 + near*.5);
      gl_FragColor = vec4(0.,0.,0., clamp(dark,0.,1.));
    }` });
const planetMaterial = new THREE.ShaderMaterial({
  vertexShader: 'varying vec3 n, v; void main(){ n = normalize(mat3(modelMatrix)*normal); vec4 w = modelMatrix*vec4(position,1.); v = normalize(cameraPosition-w.xyz); gl_Position = projectionMatrix*viewMatrix*w; }',
  fragmentShader: `varying vec3 n, v; void main(){
      float light = dot(normalize(n), normalize(vec3(-.5,.7,.45)))*.62 + .55;
      if (dot(normalize(n), normalize(v)) < .2) light = 0.;
      gl_FragColor = vec4(vec3(clamp(light,0.,1.)),1.); }` });
const starShader = {
  vertexShader: `uniform vec3 eye, pull; uniform float box; attribute float end, size;
    void main(){ vec3 q = mod(position - eye + box*.5, box) - box*.5 + eye - pull*end;
      gl_Position = projectionMatrix*viewMatrix*vec4(q,1.); gl_PointSize = size; }`,
  fragmentShader: 'void main(){ gl_FragColor = vec4(0.,0.,0.,1.); }' };

// ---- the ship, drawn in layers like a sprite. # = black, o = white. Nose is at the top. ----
const LAYERS = [
  [ '....#....',
    '....#....',
    '...###...',
    '...#o#...',
    '...###...',
    '..#####..',
    '.##o#o##.',
    '####.####',
    '#.##.##.#',
    '#..#.#..#' ],
  [ '.........',
    '.........',
    '....#....',
    '....o....',
    '....o....',
    '....#....',
    '...###...',
    '...#.#...',
    '.........',
    '.........' ],
];
function buildShip() {
  const S = 0.24, ship = new THREE.Group();
  const box = new THREE.BoxGeometry(S, S, S), rim = new THREE.BoxGeometry(S * 1.9, S * 1.9, S * 1.9);
  // Drawn after the holes: first a white rim, then the ship itself on top of it.
  const paint = (color, extra) => new THREE.MeshBasicMaterial({ color, transparent: true, ...extra });
  const black = paint(0x000000), white = paint(0xffffff), halo = paint(0xffffff, { depthWrite: false });
  LAYERS.forEach((rows, y) => rows.forEach((row, z) => [...row].forEach((c, x) => {
    if (c === '.') return;
    const at = [(x - 4) * S, y * S, (z - 5) * S];
    const m = new THREE.Mesh(box, c === 'o' ? white : black); m.position.set(...at); m.renderOrder = 2; ship.add(m);
    const h = new THREE.Mesh(rim, halo); h.position.set(...at); h.renderOrder = 1; ship.add(h);
  })));
  const flames = [-1, 1].map(side => {
    const f = new THREE.Mesh(new THREE.BoxGeometry(S, S, 1).translate(0, 0, 0.5), black);
    f.position.set(side * S * 1.5, 0, S * 4.5); f.renderOrder = 2; ship.add(f); return f;
  });
  return { ship, flames };
}

export class World {
  constructor(canvas, look) {
    this.look = look;           // { pixels, back, spacing, softness }
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false });
    this.renderer.setPixelRatio(1);
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xffffff);
    this.camera = new THREE.PerspectiveCamera(62, 1, 0.1, 600);
    this.target = new THREE.WebGLRenderTarget(4, 4, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    this.ink = new THREE.ShaderMaterial({
      uniforms: { map: { value: this.target.texture }, invert: { value: 0 } },
      vertexShader: 'varying vec2 p; void main(){ p = uv; gl_Position = vec4(position.xy,0.,1.); }',
      fragmentShader: `varying vec2 p; uniform sampler2D map; uniform float invert;
        float b2(vec2 a){ a = floor(a); return fract(a.x/2. + a.y*a.y*.75); }
        float b4(vec2 a){ return b2(.5*a)*.25 + b2(a); }
        void main(){ float on = step(b4(gl_FragCoord.xy)*.94 + .03, texture2D(map,p).r);
          gl_FragColor = vec4(vec3(mix(on, 1.-on, invert)),1.); }`, depthTest: false });
    this.screen = new THREE.Scene();
    this.screen.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.ink));
    this.flat = new THREE.Camera();

    Object.assign(this, buildShip());
    this.scene.add(this.ship);
    this.approach = new THREE.Mesh(new THREE.TorusGeometry(1, 0.03, 4, 48), new THREE.MeshBasicMaterial({ color: 0 }));
    this.scene.add(this.approach);
    this.makeStars();
    this.trail = Array.from({ length: 90 }, () => V(0, -9999, 0));
    this.trailMesh = new THREE.Points(new THREE.BufferGeometry().setFromPoints(this.trail),
      new THREE.PointsMaterial({ color: 0, size: 1, sizeAttenuation: false }));
    this.trailMesh.frustumCulled = false; this.scene.add(this.trailMesh);
    this.reset();
  }

  makeStars() {
    const n = 900, pos = [], end = [], size = [], lines = [], lineEnd = [];
    for (let i = 0; i < n; i++) {
      const p = [0, 1, 2].map(() => Math.random() * 220);
      pos.push(...p); end.push(0); size.push(Math.random() < 0.12 ? 2 : 1);
      if (i < 260) { lines.push(...p, ...p); lineEnd.push(0, 1); }
    }
    this.starUniforms = { eye: { value: V() }, pull: { value: V() }, box: { value: 220 } };
    const make = (Kind, p, e, s) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
      g.setAttribute('end', new THREE.Float32BufferAttribute(e, 1));
      g.setAttribute('size', new THREE.Float32BufferAttribute(s, 1));
      const m = new Kind(g, new THREE.ShaderMaterial({ ...starShader, uniforms: this.starUniforms }));
      m.frustumCulled = false; this.scene.add(m); return m;
    };
    make(THREE.Points, pos, end, size);
    this.streaks = make(THREE.LineSegments, lines, lineEnd, lineEnd);
  }

  reset() {
    for (const h of this.holes ?? []) this.drop(h);
    this.holes = []; this.heading = { yaw: 0, pitch: 0 };
    this.progress = 0.5; this.leg = null; this.invert = 0; this.flipAt = null;
    this.bump = 0; this.speed = 0; this.lookAt = null; this.shown = V();
    this.addHole(1, true);
  }
  drop(h) { this.scene.remove(h.mesh); h.mesh.material.dispose(); if (h.planet) this.scene.remove(h.planet); h.gone = true; }

  // beats = the time to the next note: more time, a longer way and a bigger turn.
  addHole(beats, first = false) {
    const last = this.holes.at(-1), h = { beats, index: this.holes.length };
    const turn = Math.min(1, 0.45 + beats * 0.28);
    if (!first) {
      this.heading.yaw += (Math.random() < 0.5 ? -1 : 1) * (0.25 + Math.random() * 0.75) * turn;
      this.heading.pitch = Math.max(-0.6, Math.min(0.6, this.heading.pitch * 0.5 + (Math.random() - 0.5) * 1.3 * turn));
    }
    const { yaw, pitch } = this.heading;
    h.dir = V(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
    h.length = this.look.spacing * Math.pow(last?.beats ?? 1, 0.7);
    h.at = last ? last.at.clone().addScaledVector(last.dir.clone().add(h.dir).normalize(), h.length) : V();
    h.sum = (last?.sum ?? 0) + (last ? h.length : 0);
    h.stunt = beats >= 1.5 ? (Math.random() < 0.5 ? 'loop' : 'spiral') : Math.random() < 0.3 ? 'roll' : null;
    h.spin = Math.random() < 0.5 ? -1 : 1;
    h.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), holeMaterial());
    h.mesh.scale.setScalar(HOLE / 0.4 * 2);
    h.mesh.position.copy(h.at); h.mesh.lookAt(h.at.clone().add(h.dir));
    this.scene.add(h.mesh);
    if (!first && Math.random() < 0.4) {
      const r = 5 + Math.random() * 13, side = V().crossVectors(h.dir, UP).normalize().multiplyScalar(Math.random() < 0.5 ? -1 : 1);
      h.planet = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 16), planetMaterial);
      h.planet.position.copy(h.at).addScaledVector(side, r + 26 + Math.random() * 30).addScaledVector(UP, (Math.random() - 0.5) * 40);
      this.scene.add(h.planet);
    }
    this.holes.push(h);
  }

  // Position on the plain path. Whole numbers are holes: 3.5 is halfway between holes 3 and 4.
  path(p) {
    const i = Math.max(0, Math.min(this.holes.length - 2, Math.floor(p))), u = p - i;
    const a = this.holes[i], b = this.holes[i + 1], k = b.length * 0.42;
    if (u < 0) return a.at.clone().addScaledVector(a.dir, u * b.length);
    const v = 1 - u;
    return a.at.clone().multiplyScalar(v * v * v)
      .addScaledVector(a.at.clone().addScaledVector(a.dir, k), 3 * v * v * u)
      .addScaledVector(b.at.clone().addScaledVector(b.dir, -k), 3 * v * u * u)
      .addScaledVector(b.at, u * u * u);
  }
  // The point a given distance behind p.
  behind(p, distance) {
    let i = Math.max(0, Math.floor(p)), at = this.holes[i].sum + (p - i) * this.holes[i + 1].length - distance;
    while (i > 0 && this.holes[i].sum > at) i--;
    return i + (at - this.holes[i].sum) / this.holes[i + 1].length;
  }
  // Tricks are added on top of the path, so the camera keeps flying calmly behind.
  trick(p) {
    const i = Math.max(0, Math.floor(p)), u = p - i, h = this.holes[i], out = V();
    let roll = 0;
    const w = smooth(Math.max(0, Math.min(1, (u - 0.12) / 0.7)));
    if (h.stunt === 'roll') roll = w * Math.PI * 2 * h.spin;
    if (h.stunt === 'loop') out.addScaledVector(UP, (1 - Math.cos(w * Math.PI * 2)) * 2.6).addScaledVector(h.dir, Math.sin(w * Math.PI * 2) * 3);
    if (h.stunt === 'spiral') {
      const side = V().crossVectors(h.dir, UP).normalize(), a = w * Math.PI * 4 * h.spin, r = Math.sin(w * Math.PI) * 3.4;
      out.addScaledVector(side, Math.sin(a) * r).addScaledVector(UP, Math.cos(a) * r);
      roll = a;
    }
    return { out, roll };
  }

  // ---- called by the game ----------------------------------------------------------------
  // Shoot through the hole ahead and reach the mouth of the one after it at time `until`.
  jump(now, until, gaps, flip) {
    const hole = Math.floor(this.progress) + 1;
    while (this.holes.length < hole + 6) this.addHole(gaps[this.holes.length - hole] ?? 1);
    // The hole being left now decides the trick, by the real time until the next note.
    const h = this.holes[hole];
    if (gaps[0] >= 1.5 && !['loop', 'spiral'].includes(h.stunt)) h.stunt = Math.random() < 0.5 ? 'loop' : 'spiral';
    if (gaps[0] < 1.5 && ['loop', 'spiral'].includes(h.stunt)) h.stunt = null;
    this.leg = { from: this.progress, to: hole + 0.94, t0: now, t1: Math.max(now + 150, until) };
    if (flip) this.flipAt = hole;
  }
  stumble() { this.bump = 1; }

  resize(w, h) {
    this.px = Math.max(2, Math.round(h / this.look.pixels));
    this.w = Math.ceil(w / this.px); this.h = Math.ceil(h / this.px);
    this.renderer.setSize(this.w, this.h, false);
    this.target.setSize(this.w, this.h);
    this.camera.aspect = this.w / this.h; this.camera.updateProjectionMatrix();
  }

  frame(now, dt, nextNote, beat, calm) {
    if (this.holes.length < 6) while (this.holes.length < 6) this.addHole(1);
    if (this.leg) {
      const u = Math.min(1, (now - this.leg.t0) / (this.leg.t1 - this.leg.t0));
      this.progress = this.leg.from + (this.leg.to - this.leg.from) * (1 - Math.pow(1 - u, 1.8));
    }
    const p = this.progress, i = Math.floor(p), ahead = this.holes[i + 1];
    const { out, roll } = calm ? { out: V(), roll: 0 } : this.trick(p);
    const at = this.path(p).add(out);
    at.y += Math.sin(now / 420) * 0.12;
    const step = at.distanceTo(this.shown);
    this.speed += (Math.min(90, step / Math.max(dt, 1) * 1000) - this.speed) * Math.min(1, dt / 90);

    // Ship: nose along the way it moves, leaning into turns.
    const soon = Math.min(i + 0.999, p + 0.03), front = this.path(soon).add(calm ? V() : this.trick(soon).out);
    const dir = front.sub(this.path(p).add(out));
    if (dir.length() < 0.01) dir.copy(ahead.dir);
    this.ship.position.copy(at);
    this.ship.up.copy(UP);
    const before = this.ship.quaternion.clone();
    this.ship.lookAt(at.clone().sub(dir));          // the nose is at -z
    const lean = V().crossVectors(dir.clone().normalize(), ahead.dir).y;
    this.ship.rotateZ(roll + lean * 1.1);
    before.slerp(this.ship.quaternion, Math.min(1, dt / 45)); this.ship.quaternion.copy(before);
    this.bump *= Math.exp(-dt / 160);
    if (this.bump > 0.02) this.ship.rotateZ(Math.sin(now / 18) * this.bump * 0.8);
    for (const f of this.flames) f.scale.z = 0.15 + this.speed / 45 * (0.8 + Math.random() * 0.4);

    // Camera: behind and a little above, looking past the ship at the hole ahead.
    const cp = this.behind(p, this.look.back), eye = this.path(cp).addScaledVector(UP, 2.4);
    const want = this.path(p).lerp(ahead.at, 0.35);
    this.lookAt = this.lookAt ? this.lookAt.lerp(want, 1 - Math.exp(-dt / this.look.softness)) : want;
    this.camera.position.copy(eye); this.camera.lookAt(this.lookAt);
    this.camera.fov = 62 + (calm ? 0 : Math.min(26, this.speed * 0.34)); this.camera.updateProjectionMatrix();
    // The universe flips while the camera is inside the hole, so the screen is already dark.
    if (this.flipAt !== null && cp >= this.flipAt) { this.invert = 1 - this.invert; this.flipAt = null; }

    this.starUniforms.eye.value.copy(eye);
    this.starUniforms.pull.value.copy(this.path(p).sub(this.path(p - 0.02))).normalize().multiplyScalar(this.speed * 0.11);
    this.streaks.visible = this.speed > 14;
    this.trail.pop(); this.trail.unshift(at.clone());
    this.trailMesh.geometry.setFromPoints(this.trail);

    // A ring closes on the hole and touches its edge exactly on the note.
    const wait = nextNote === null ? 0 : Math.max(0, nextNote - now) / beat;
    this.approach.visible = nextNote !== null && wait < 1.2;
    this.approach.position.copy(ahead.at); this.approach.quaternion.copy(ahead.mesh.quaternion);
    this.approach.scale.setScalar(HOLE * (1.12 + wait * 1.6));
    this.holes.forEach((h, n) => {
      if (h.gone) return;
      if (n < cp - 1.2) return this.drop(h);
      h.mesh.material.uniforms.time.value = now / 1000 * h.spin;
      h.mesh.material.uniforms.near.value = n === i + 1 ? Math.max(0, 1 - wait) : 0;
    });
    this.shown.copy(at);

    this.ink.uniforms.invert.value = this.invert;
    this.renderer.setRenderTarget(this.target); this.renderer.render(this.scene, this.camera);
    this.renderer.setRenderTarget(null); this.renderer.render(this.screen, this.flat);
  }
}
