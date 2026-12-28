// The arena, the camera and everything that makes a hit feel big: freeze, stretch, rays, ink drops, flash.
import * as THREE from '/vendor/three.module.js';
import { solid, brush, stroke, INK } from '/space/ink.mjs';
import { Figure } from '/fight/figure.mjs';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const GAP = 0.93;       // each fighter's distance from the middle
// freeze: ms the picture stands still. zoom, tilt, turn: what the camera does.
const POWER = {
  light: { freeze: 45, shake: .05, zoom: .06, burst: .35, drops: 7, star: .34, push: .05 },
  heavy: { freeze: 110, shake: .13, zoom: .24, burst: .85, drops: 18, star: .62, push: .16 },
  finisher: { freeze: 230, shake: .22, zoom: .24, burst: 1.15, drops: 34, star: .85, push: .22, turn: 1 },
};

// The moves follow the count: two phrases of 8. The 4th is heavy and the 8th is the finisher, always.
const COMBO = [
  'jab', 'cross', 'kick', 'uppercut', 'body', 'lowKick', 'sideKick', 'mega',
  'lowKick', 'jab', 'sideKick', 'round', 'cross', 'body', 'kick', 'flying',
];
const LIMB = { jab: 'hf', kick: 'fb', lowKick: 'fb', round: 'fb', sideKick: 'ff', flying: 'ff' };     // the rest hit with the back hand
const REACTION = { body: 'hurtLow', sideKick: 'hurtLow', lowKick: 'hurtLeg', mega: 'launched', flying: 'launched' };

// Camera angles. a: around the fighters (0 = from the side, minus = over the player's shoulder, plus = over the rival's).
// y: camera height, far: distance, roll: tilt, move: slow travel per second. The camera never crosses to the other side,
// so the player is always on the left.
export const SHOTS = {
  side: { a: 0, y: 1.29, far: 1, roll: 0, move: .03 },
  mine: { a: -.98, y: 1.75, far: .98, roll: .03, move: .035 },
  hero: { a: .5, y: .38, far: .95, roll: -.07, move: -.04 },
  crane: { a: -.42, y: 3.5, far: 1.12, roll: 0, move: .06 },
  his: { a: .98, y: 1.6, far: .98, roll: -.03, move: -.035 },
  low: { a: -.35, y: .3, far: 1.25, roll: .06, move: .05 },
  close: { a: .28, y: 1.45, far: .78, roll: .05, move: -.03 },
  threat: { a: -.85, y: .45, far: .9, roll: -.1, move: .02 },
};
const REEL = ['side', 'mine', 'hero', 'crane', 'his', 'close', 'low'];

export class Stage {
  constructor(canvas, look, calm) {
    Object.assign(this, { look, calm });
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false }); this.renderer.setPixelRatio(1);
    this.scene = new THREE.Scene(); this.scene.background = new THREE.Color(1, 0, 0);
    this.camera = new THREE.PerspectiveCamera(36, 1, .1, 300);
    this.target = new THREE.WebGLRenderTarget(4, 4, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    this.ink = new THREE.ShaderMaterial({ uniforms: { map: { value: this.target.texture }, res: { value: new THREE.Vector2() }, focus: { value: new THREE.Vector2() },
      seed: { value: 0 }, unit: { value: 1 }, invert: { value: 0 }, fringe: { value: 0 }, burst: { value: 0 } },
      vertexShader: 'varying vec2 p; void main(){ p = uv; gl_Position = vec4(position.xy,0.,1.); }', fragmentShader: INK, depthTest: false });
    this.screen = new THREE.Scene(); this.screen.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.ink)); this.flat = new THREE.Camera();
    this.arena(); this.effects(); this.reset(0);
  }

  arena() {
    const add = (g, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); this.scene.add(o); return o; };
    add(new THREE.CylinderGeometry(6.2, 6.4, .3, 56), solid(1, .12), 0, -.15, 0);
    add(new THREE.CylinderGeometry(7.4, 7.6, .3, 56), solid(1, .2), 0, -.5, 0);
    for (const [r, w] of [[5.6, .02], [2.9, .014]]) add(stroke(u => V(Math.cos(u * 6.283) * r, .012, Math.sin(u * 6.283) * r), u => w * (.5 + Math.abs(Math.sin(u * 7))), 120, 4), brush);
    // The sun is only a loose brush circle, so the fighters in front of it stay clear.
    for (let k = 0; k < 3; k++) add(stroke(u => { const a = u * 6.6 + k * 2, r = 7.2 + k * .16 + Math.sin(a * 2 + k) * .12; return V(Math.cos(a) * r, Math.sin(a) * r, 0); }, u => (k ? .03 : .2) * Math.sin(u * 3.1) + .015, 120, 4), brush, 3, 7.5, -48);
    const rock = solid(.95, .4);
    for (const [x, z, h, r] of [[-34, -60, 17, 15], [-17, -72, 25, 14], [30, -66, 20, 17], [47, -58, 12, 14], [10, -82, 14, 20], [-52, -52, 11, 15],
      [66, -36, 22, 16], [82, -14, 15, 17], [74, 12, 24, 16], [-68, -30, 21, 16], [-80, -6, 16, 18], [-72, 20, 23, 16]]) {
      const g = new THREE.ConeGeometry(r, h, 9, 6), a = g.attributes.position;
      for (let i = 0; i < a.count; i++) { const y = a.getY(i) / h + .5; if (y < .99) { a.setX(i, a.getX(i) * (1 + Math.sin(i * 7.3) * .16)); a.setZ(i, a.getZ(i) * (1 + Math.cos(i * 5.1) * .16)); } }
      add(g, rock, x, h / 2 - 5, z);
    }
    const bamboo = solid(.8, .7), leaf = brush;
    const cane = (x, z, h, r) => {
      for (let y = -.4, i = 0; y < h; i++) { const l = .7 + Math.sin(i * 3 + x) * .12; const m = add(new THREE.CylinderGeometry(r * .92, r, l * .96, 8), bamboo, x + y * .03, y + l / 2, z); m.rotation.z = -.03; y += l; }
      for (let i = 0; i < 9; i++) { const y = h * (.45 + Math.random() * .6), s = Math.random() < .5 ? -1 : 1, d = .5 + Math.random() * .6; add(stroke(u => V(s * u * d, -u * u * d * .55, (Math.random() < 0 ? 1 : 0)), u => .045 * Math.sin(u * 2.9 + .15), 10, 4), leaf, x + y * .03, y, z); }
    };
    for (const [x, z, h, r] of [[-5.6, -5.2, 6, .08], [-6.5, -4.4, 7, .1], [-4.7, -7, 6.5, .07], [6.2, -5.4, 7, .1], [7.2, -4.6, 6, .08], [5.2, -7.4, 7, .075], [8.3, -6, 7, .09], [-8, -6, 7, .09],
      [8.6, -2.6, 7, .1], [9.6, -.4, 6, .08], [9.2, 2.2, 7, .09], [-8.8, -2.4, 7, .1], [-9.8, 0, 6, .08], [-9.2, 2.4, 7, .09]]) cane(x, z, h, r);
  }

  effects() {
    // Star of the impact.
    const points = []; for (let i = 0; i < 22; i++) { const a = i / 22 * 6.283, r = i % 2 ? .36 : .72 + .5 * Math.abs(Math.sin(i * 2.7)); points.push(new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r)); }
    this.star = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape(points)), solid(1, .85, 0, 1)); this.star.visible = false; this.scene.add(this.star);
    this.starCore = new THREE.Mesh(this.star.geometry, solid(1, .35, 0, 1, 1)); this.starCore.scale.setScalar(.5); this.starCore.position.z = .02; this.star.add(this.starCore);
    this.drops = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), solid(0, .5), 90); this.drops.frustumCulled = false; this.scene.add(this.drops);
    this.dropAt = Array.from({ length: 90 }, () => ({ at: V(0, -9, 0), v: V(), size: 0 })); this.nextDrop = 0;
    // The brush mark left by a fast fist or foot.
    this.trailMax = 14; this.trailPos = new Float32Array(this.trailMax * 6); const uv = [], index = [];
    for (let i = 0; i < this.trailMax; i++) { uv.push(i / this.trailMax, 0, i / this.trailMax, 1); if (i) index.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2, i * 2 - 1, i * 2 + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.trailPos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(index);
    this.trail = new THREE.Mesh(g, brush); this.trail.frustumCulled = false; this.scene.add(this.trail);
  }

  reset(rival) {
    this.me?.dispose(); this.foe?.dispose();
    this.me = new Figure(this.scene, 'me', -GAP, 1); this.foe = new Figure(this.scene, rival, GAP, -1);
    this.t = this.t ?? 0; this.freeze = this.shake = this.burst = this.zoom = this.turn = this.flash = this.drift = 0; this.starAge = 1; this.swing = null; this.count = this.clashes = 0; this.tension = this.lean = this.back = 0; this.ending = null;
    this.shot = 'side'; this.shotTime = 0; this.eye = { ...SHOTS.side };
  }

  // ---- called by the game -----------------------------------------------------------------
  film(name) { if (this.calm) return; if (typeof name === 'number') name = REEL[name % REEL.length]; if (name !== this.shot) { this.shot = name; this.shotTime = 0; } }
  // One fighter hits the other. The blow lands at once: the player's hand has already hit the pad.
  // count: how many in a row this is, from 1.
  strike(by, power, count = ++this.count) {
    const from = this[by], to = this[by === 'me' ? 'foe' : 'me'];
    let step = (count - 1) % COMBO.length;
    if (power === 'light' && step % 4 === 3) step -= 3;       // light blows never borrow the big moves
    const move = COMBO[step]; this.tilt = count % 2 ? 1 : -1; this.move = move;
    from.act(move); to.act(REACTION[move] ?? 'hurtHigh');
    this.impact(from, LIMB[move] ?? 'hb', POWER[power], by === 'me' ? 1 : -1);
  }
  impact(from, limb, p, dir) {
    this.swing = { from, limb, left: 170, points: [] };
    this.pending = { p, limb, from, dir, in: 34 };
  }
  land({ p, limb, from, dir }) {
    const at = from.point(limb); at.x += dir * .08; at.z += .25;
    this.star.position.copy(at); this.starSize = p.star; this.starAge = 0; this.star.rotation.z = Math.random() * 6;
    this.freeze = this.calm ? 0 : p.freeze; this.shake = this.calm ? 0 : p.shake; this.burst = this.calm ? 0 : p.burst; this.focus = at;
    if (!this.calm) { this.zoom = Math.max(this.zoom, p.zoom); if (p.turn) { this.turn = 1; this.flash = 70; } }
    this.drift += dir * p.push;
    for (let i = 0; i < p.drops; i++) {
      const d = this.dropAt[this.nextDrop++ % this.dropAt.length], a = (Math.random() - .35) * 2.2, s = 1.5 + Math.random() * 4.5;
      d.at.copy(at); d.v.set(Math.cos(a) * s * dir, Math.sin(a) * s + 1, (Math.random() - .5) * 3); d.size = .012 + Math.random() ** 3 * .06;
    }
  }
  // The rival strikes, with a punch or a kick, and the player blocks it.
  clash() { const move = ['jab', 'kick', 'cross', 'round'][this.clashes++ % 4]; this.foe.act(move); this.me.act('block'); this.impact(this.foe, LIMB[move] ?? 'hb', { ...POWER.heavy, push: 0, drops: 10, zoom: .16, star: .4 }, 0); }
  whiff() { this.me.act('whiff'); }
  dodge() { this.me.act('jab'); this.foe.act('dodge'); }
  finish(winner) { this[winner].stance = 'win'; const lost = this[winner === 'me' ? 'foe' : 'me']; lost.act('down'); this.turn = this.calm ? 0 : 1; this.ending = winner; }

  resize(w, h) {
    const k = Math.min(devicePixelRatio, 1100 / h); this.w = Math.round(w * k); this.h = Math.round(h * k);
    this.renderer.setSize(this.w, this.h, false); this.target.setSize(this.w, this.h);
    this.unit = this.h / 760; this.ink.uniforms.res.value.set(this.w, this.h); this.ink.uniforms.unit.value = this.unit;
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
  }

  // breath: 0..1, highest exactly on the beat. tension: 0..1, how close the rival is to striking.
  frame(now, dt, breath, tension = 0) {
    let slow = dt;
    if (this.pending) { this.pending.in -= dt; if (this.pending.in <= 0) { const p = this.pending; this.pending = null; this.me.update(this.t, 20, 0); this.foe.update(this.t, 20, 0); this.land(p); } }
    if (this.freeze > 0) { this.freeze -= dt; slow = dt * .04; }
    this.t += slow; const fade = ms => Math.exp(-dt / ms), hold = this.freeze > 0;
    this.me.update(this.t, slow, breath); this.foe.update(this.t, slow, breath);

    const drawing = Math.floor(now / 1000 * this.look.boil);
    if (drawing !== this.drawing) { this.drawing = drawing; this.ink.uniforms.seed.value = drawing * .618 % 7; brush.uniforms.seed.value = drawing * .37 % 5; }

    // The brush mark behind the fist.
    const sw = this.swing;
    if (sw) {
      sw.left -= slow; const at = sw.from.point(sw.limb); at.z -= .06;
      if (!sw.points.length || sw.points.at(-1).distanceTo(at) > .04) sw.points.push(at);
      if (sw.points.length === 2 && sw.points[0].distanceTo(at) > .3) { const [a] = sw.points; sw.points = Array.from({ length: 8 }, (_, i) => a.clone().lerp(at, i / 7).add(V(0, Math.sin(i / 7 * 3.14) * .13, 0))); }
      const n = Math.min(sw.points.length, this.trailMax), pts = sw.points.slice(-n), life = clamp(sw.left / 170);
      for (let i = 0; i < this.trailMax; i++) {
        const p = pts[Math.min(i, n - 1)], a = pts[Math.max(0, Math.min(i, n - 1) - 1)], b = pts[Math.min(i + 1, n - 1)];
        const dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1, w = .1 * life * Math.min(1, i / n);
        this.trailPos.set([p.x - dy / l * w, p.y + dx / l * w, p.z, p.x + dy / l * w, p.y - dx / l * w, p.z], i * 6);
      }
      this.trail.geometry.attributes.position.needsUpdate = true; this.trail.visible = life > 0; if (life <= 0) this.swing = null;
    } else this.trail.visible = false;

    this.starAge += slow / 130; this.star.visible = this.starAge < 1;
    this.star.quaternion.copy(this.camera.quaternion); this.star.rotateZ(this.starSize * 9); this.star.scale.setScalar((this.starSize ?? 1) * (.75 + .5 * this.starAge) * (1 - this.starAge * .6));
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), k = slow / 1000;
    this.dropAt.forEach((d, i) => {
      if (d.at.y > -1) { d.v.y -= 11 * k; d.at.addScaledVector(d.v, k); }
      q.setFromUnitVectors(V(1, 0, 0), d.v.clone().normalize().lengthSq() ? d.v.clone().normalize() : V(1, 0, 0));
      this.drops.setMatrixAt(i, m.compose(d.at, q, V(d.size * (1 + d.v.length() * .22), d.size, d.size)));
    });
    this.drops.instanceMatrix.needsUpdate = true;

    // Camera: a side view that never quite stands still, and lunges into the big hits.
    if (!hold) { this.zoom *= fade(260); this.turn *= fade(this.ending ? 1400 : 300); }
    this.shake *= fade(90); this.burst *= fade(hold ? 400 : 90); this.drift *= fade(2500); this.flash -= dt; this.tension += (tension - this.tension) * (1 - fade(180));
    this.me.push = this.drift; this.foe.push = -this.drift;
    // Follow whoever is thrown, and step back at the end to see both.
    const thrown = this.ending ? (this.ending === 'me' ? .75 : -.75) : this.foe.name === 'launched' && this.foe.busy ? .5 : 0;
    this.lean += (thrown - this.lean) * (1 - fade(130)); this.back += ((this.ending ? .22 : 0) - this.back) * (1 - fade(500));
    // Swing to the current angle, then keep travelling slowly.
    const goal = SHOTS[this.ending ? 'side' : this.shot], e = this.eye, soft = 1 - fade(this.look.swing); this.shotTime += dt / 1000;
    for (const k of ['y', 'far', 'roll']) e[k] += (goal[k] - e[k]) * soft;
    e.a += ((goal.a + goal.move * Math.min(8, this.shotTime)) * this.look.angle - e.a) * soft;
    const span = 4.6 * (.62 + .38 * Math.cos(e.a)), near = Math.max(4.1, span / (2 * Math.tan(18 * Math.PI / 180) * this.camera.aspect));
    const a = clamp(e.a + this.turn * (e.a > .1 ? -.62 : .62), -1.15, 1.15), far = near * e.far * (1 + this.back - this.zoom * .8 - this.tension * .05);
    const middle = V(this.drift * .75, 1.17 + this.zoom * .5, 0); if (this.focus) middle.lerp(V(this.focus.x, middle.y, 0), clamp(this.zoom * 1.4, 0, .5));
    middle.x += this.lean;
    this.camera.position.set(middle.x + Math.sin(a) * far, e.y - this.zoom * .9, Math.cos(a) * far);
    this.camera.position.x += Math.sin(now * .09) * this.shake; this.camera.position.y = Math.max(.25, this.camera.position.y + Math.cos(now * .071) * this.shake);
    this.camera.lookAt(middle); this.camera.rotateZ(e.roll + this.zoom * .18 * (this.tilt ?? 1)); this.camera.updateMatrixWorld();

    const U = this.ink.uniforms;
    if (this.focus) { const f = this.focus.clone().project(this.camera); U.focus.value.set((f.x * .5 + .5) * this.w, (f.y * .5 + .5) * this.h); }
    U.burst.value = this.burst; U.invert.value = this.flash > 0 ? 1 : 0; U.fringe.value = this.look.fringe * (1 + this.burst * 5);
    this.renderer.setRenderTarget(this.target); this.renderer.render(this.scene, this.camera);
    this.renderer.setRenderTarget(null); this.renderer.render(this.screen, this.flat);
  }
}
