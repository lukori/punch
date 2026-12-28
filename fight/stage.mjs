// The arena, the camera and everything that makes a hit feel big: freeze, stretch, rays, ink drops, flash.
import * as THREE from '../vendor/three.module.js';
import { brush, stroke } from '../space/ink.mjs';
import { Painter, SKIES, light, matter, line, leaf, loft, join } from './look.mjs?v=2';
import { Figure } from './figure.mjs?v=2';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const GAP = 0.93;       // each fighter's distance from the middle
// freeze: ms the picture stands still. zoom, tilt, turn: what the camera does.
const POWER = {
  light: { freeze: 45, shake: .05, zoom: .06, burst: .35, drops: 7, star: .34, push: .05, force: .72 },
  heavy: { freeze: 110, shake: .13, zoom: .24, burst: .85, drops: 18, star: .62, push: .16, force: 1.05 },
  finisher: { freeze: 230, shake: .22, zoom: .24, burst: 1.15, drops: 34, star: .85, push: .22, turn: 1, force: 1.15 },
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
    this.painter = new Painter(canvas); this.scene = new THREE.Scene(); this.camera = new THREE.PerspectiveCamera(36, 1, .1, 300);
    this.arena(); this.effects(); this.reset(0); this.dress(true);
  }
  // ink: true = paper, black and red. false = color. Works at any moment, also in the middle of a fight.
  dress(ink) { light.ink.value = ink ? 1 : 0; this.disc.visible = !ink; this.me.dress(); this.foe.dress(); }

  arena() {
    let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;      // the same place every time
    const add = (g, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); this.scene.add(o); return o; };
    const ring = (rad, w, m, y = .006) => add(stroke(u => V(Math.cos(u * 6.283) * rad, y, Math.sin(u * 6.283) * rad), u => w * (.35 + Math.abs(Math.sin(u * 7 + rad))), 160, 4), m);
    // The floor: a round stage of stone slabs on two steps.
    const stone = matter({ color: 'stone', grain: .22, code: .12 }), soft = line(.45), softer = line(.68);
    add(new THREE.CylinderGeometry(6.2, 6.3, .34, 96), stone, 0, -.17, 0); add(new THREE.CylinderGeometry(7.5, 7.7, .4, 96), matter({ color: 'step', grain: .3, code: .2 }), 0, -.54, 0);
    ring(5.75, .02, line(.15)); ring(5.55, .009, soft); ring(3.9, .008, soft); ring(2.1, .008, soft);
    for (const [from, to, n] of [[2.1, 3.9, 12], [3.9, 5.55, 20]]) for (let i = 0; i < n; i++) {
      const a = (i + .5 + (rnd() - .5) * .25) / n * 6.283; add(stroke(u => { const q = from + (to - from) * u; return V(Math.cos(a) * q, .005, Math.sin(a) * q); }, u => .007 * (.5 + Math.sin(u * 3.1)), 8, 4), softer);
    }
    for (let i = 0; i < 9; i++) {             // cracks
      let a = rnd() * 6.283, q = 1.2 + rnd() * 3.8; const pts = [V(Math.cos(a) * q, .006, Math.sin(a) * q)]; let way = rnd() * 6.283;
      for (let k = 0; k < 5; k++) { way += (rnd() - .5) * 1.5; pts.push(pts.at(-1).clone().add(V(Math.cos(way) * .16, 0, Math.sin(way) * .16))); }
      const c = new THREE.CatmullRomCurve3(pts); add(stroke(u => c.getPoint(Math.min(1, u)), u => .011 * (1 - u) + .001, 20, 4), soft);
    }
    for (let i = 0; i < 44; i++) { const a = i / 44 * 6.283; add(stroke(u => V(Math.cos(a) * 6.32, -.02 - u * .3, Math.sin(a) * 6.32), () => .008, 3, 4), soft); }
    // Grass in the cracks of the edge.
    const blades = []; const blade = loft([[0, .012, .012, .012], [.5, .009, .009, .009, .06], [1, .001, .001, .001, .2]], { sides: 5, steps: 5 });
    for (let i = 0; i < 34; i++) { const a = rnd() * 6.283, q = 6.1 + rnd() * .5; if (Math.sin(a) > .55) continue; for (let k = 0; k < 7; k++) blades.push([blade, { at: [Math.cos(a) * q + (rnd() - .5) * .22, q > 6.25 ? -.32 : 0, Math.sin(a) * q + (rnd() - .5) * .22], turn: [0, rnd() * 6.283, 0], size: [1.3, .16 + rnd() * .3, 1.3] }]); }
    add(join(blades), matter({ color: 'moss', code: .55, inkFar: .12 }));

    // The sun is only a loose brush circle, so the fighters in front of it stay clear.
    for (let k = 0; k < 4; k++) add(stroke(u => { const a = u * 6.5 + k * 1.7, q = 7.4 + k * .17 + Math.sin(a * 2 + k) * .12; return V(Math.cos(a) * q, Math.sin(a) * q, 0); }, u => (k ? .03 : .26) * Math.sin(u * 3.1) ** .7 + .012, 150, 4), line(k ? .5 : .22), 3, 7.8, -58);
    this.disc = add(new THREE.CircleGeometry(7.2, 90), matter({ color: 'disc', glow: 1, code: .3, far: .04, mist: 9.5 }), 3, 7.8, -58.4);
    // Mountains: sharp ridges, paler with every range, melting into mist at the foot.
    const mountain = (x, z, h, w, far) => {
      const color = far > .7 ? 'hillGold' : x < 0 ? 'hillWarm' : 'hillCool';
      const g = new THREE.CylinderGeometry(0, 1, 1, 72, 26, true), a = g.attributes.position, p1 = rnd() * 6, p2 = rnd() * 6, p3 = rnd() * 6;
      for (let i = 0; i < a.count; i++) {
        const y = a.getY(i) + .5, q = Math.atan2(a.getZ(i), a.getX(i)), down = 1 - y, ridge = 1 - Math.abs(Math.sin(q * 2.5 + p1 + down * .9)), fine = 1 - Math.abs(Math.sin(q * 6.5 + p2 - down * 2.4));
        const rad = w * (Math.pow(down, 1.35) * .9 + .1 * down) * (.72 + .42 * ridge + .16 * fine + .05 * Math.sin(q * 17 + p3 + down * 9));
        a.setXYZ(i, Math.cos(q) * rad + Math.sin(y * 5 + p1) * w * .05 * y, h * (y + .05 * Math.sin(down * 11 + q * 3 + p2) * down), Math.sin(q) * rad);
      }
      g.computeVertexNormals(); add(g, matter({ color, grain: .3, code: .4 + far * .12 + rnd() * .03, far: far * .75, inkFar: far, mist: h * .42 }), x, -3, z);
    };
    for (const [x, z, h, w, far] of [[-30, -58, 21, 13, .42], [-15, -76, 31, 14, .66], [27, -62, 23, 15, .46], [45, -54, 15, 13, .42], [10, -92, 22, 22, .76], [-50, -50, 15, 14, .45], [-38, -96, 38, 17, .78], [36, -98, 36, 19, .78],
      [66, -36, 27, 16, .5], [84, -14, 19, 17, .58], [76, 12, 28, 16, .55], [-68, -30, 26, 16, .5], [-84, -6, 20, 18, .58], [-74, 20, 27, 16, .55]]) mountain(x, z, h, w, far);
    // A pagoda far away.
    const roof = loft([[0, 1, 1, 1], [.12, .78, .78, .78], [.4, .5, .5, .5], [1, .3, .3, .3]], { sides: 4, steps: 10 }), box = new THREE.BoxGeometry(1, 1, 1), tower = [];
    for (let k = 0; k < 5; k++) { const s = 1 - k * .15; tower.push([box, { at: [0, k * 1.25 + .4, 0], turn: [0, .785, 0], size: [1.15 * s, .9, 1.15 * s] }], [roof, { at: [0, k * 1.25 + .8, 0], size: [1.5 * s, .5, 1.5 * s], tag: .05 }]); }
    tower.push([new THREE.ConeGeometry(.06, 1.6, 6), { at: [0, 7, 0], tag: .05 }]);
    const temple = add(join(tower), matter({ color: 'tower', code: .62, far: .25, inkFar: .5 }), -12.5, .2, -38); temple.scale.setScalar(.95); temple.rotation.y = .3;
    // Birds.
    for (const [x, y, s] of [[-7, 13, .5], [-5.6, 13.7, .36], [-8.6, 13.9, .3], [13, 15, .4]]) add(stroke(u => V((u - .5) * 2 * s, Math.abs(Math.sin((u - .5) * 3.4)) * .42 * s, 0), u => .05 * s * Math.sin(u * 3.14) + .012, 14, 4), line(.4), x, y, -46);

    // Two stone lanterns.
    const lamp = join([[new THREE.CylinderGeometry(.3, .36, .16, 6), { at: [0, .08, 0] }], [new THREE.CylinderGeometry(.09, .12, .78, 12), { at: [0, .55, 0], tag: .04 }], [new THREE.CylinderGeometry(.27, .17, .14, 6), { at: [0, .98, 0], tag: .08 }],
      [new THREE.CylinderGeometry(.18, .18, .28, 6), { at: [0, 1.19, 0], tag: .12 }], ...[0, 1, 2].map(k => [box, { at: [Math.cos(k * 2.094 + .52) * .15, 1.19, Math.sin(k * 2.094 + .52) * .15], turn: [0, -(k * 2.094 + .52), 0], size: [.03, .17, .11], tag: .2 }]),
      [loft([[0, .42, .42, .42], [.3, .28, .28, .28], [1, .05, .05, .05]], { sides: 6, steps: 8 }), { at: [0, 1.32, 0], size: [1, .26, 1], tag: .04 }], [new THREE.SphereGeometry(.065, 14, 10), { at: [0, 1.65, 0], tag: .1 }]]);
    for (const [x, z] of [[-3.7, -4.5], [4.1, -4.2]]) { const o = add(lamp, matter({ color: 'step', code: .66, ink: [1, .16], inkFar: .2 }), x, 0, z); o.rotation.y = x; o.scale.setScalar(1.12); }

    // Bamboo, with leaves that move.
    const cane = [], leaves = [[], []], shape = new THREE.BufferGeometry(), px = [], ix = [];
    for (let i = 0; i <= 6; i++) { const u = i / 6, w = .075 * Math.sin(Math.min(1, u * 1.25 + .08) * 2.6) * (1 - u * u * .6); px.push(u, -u * u * .3, w * 1.3, u, -u * u * .3, -w * 1.3); if (i < 6) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3); }
    shape.setAttribute('position', new THREE.Float32BufferAttribute(px, 3)); shape.setIndex(ix);
    const canes = [[-5.6, -5.2, 6, .08], [-6.5, -4.4, 7, .1], [-4.7, -7, 6.5, .07], [6.2, -5.4, 7, .1], [7.2, -4.6, 6, .08], [5.2, -7.4, 7, .075], [8.3, -6, 7, .09], [-8, -6, 7, .09], [-7.2, -7.8, 8, .085], [6.9, -8.4, 8, .085],
      [8.6, -2.6, 7, .1], [9.6, -.4, 6, .08], [9.2, 2.2, 7, .09], [-8.8, -2.4, 7, .1], [-9.8, 0, 6, .08], [-9.2, 2.4, 7, .09]];
    const nodes = (l, q) => loft([[0, q * 1.12, q * 1.12, q * 1.12], [.05, q * .94, q * .94, q * .94], [.5, q * .9, q * .9, q * .9], [.95, q * .94, q * .94, q * .94], [1, q * 1.14, q * 1.14, q * 1.14]], { sides: 12, steps: 14, open: true });
    canes.forEach(([x, z, h, q], n) => {
      const sway = (n % 2 ? 1 : -1) * .012, bend = y => sway * y * y, part = nodes(1, q);
      for (let y = -.6, i = 0; y < h; i++) { const l = .62 + Math.sin(i * 3 + x) * .1; cane.push([part, { at: [x + bend(y), y, z], turn: [0, 0, -sway * 2 * y], size: [1 - y * .05, l * .985, 1 - y * .05], tag: (i % 2) * .05 }]); y += l; }
      for (let i = 0; i < 15; i++) {
        const y = h * (.42 + rnd() * .62), way = rnd() * 6.283, out = .15 + rnd() * .75, at = V(x + bend(y) + Math.cos(way) * out, y - out * .1, z + Math.sin(way) * out);
        cane.push([new THREE.CylinderGeometry(.006, .012, 1, 5).translate(0, .5, 0), { at: [x + bend(y), y - .12, z], turn: [Math.sin(way) * 1.3, 0, -Math.cos(way) * 1.3], size: [1, out, 1], tag: .1 }]);
        for (let k = 0; k < 4; k++) leaves[z < -5.5 ? 1 : 0].push(new THREE.Matrix4().compose(at, new THREE.Quaternion().setFromEuler(new THREE.Euler((rnd() - .5) * 1.4, -way + (k - 1.5) * .55, -.25 - rnd() * .5, 'YZX')), V(.38 + rnd() * .42, .9, .8)));
      }
    });
    add(join(cane), matter({ color: 'cane', code: .72, far: .18, inkFar: .3 }));
    leaves.forEach((list, k) => { const m = new THREE.InstancedMesh(shape, leaf(k ? .42 : .12, 'leaf', k ? .66 : .42), list.length); list.forEach((x, i) => m.setMatrixAt(i, x)); m.frustumCulled = false; this.scene.add(m); });
    // Leaves that fall across the stage, some of them close to the eye.
    this.falling = new THREE.InstancedMesh(shape, leaf(0, 'hillWarm', .05), 20); this.falling.frustumCulled = false; this.scene.add(this.falling);
    this.fall = Array.from({ length: 20 }, (_, i) => ({ x: rnd() * 14 - 7, y: rnd() * 5, z: i < 2 ? 1 + rnd() * .8 : -1 - rnd() * 5, v: .22 + rnd() * .3, a: rnd() * 6, s: .1 + rnd() * .09 }));
  }

  effects() {
    // Star of the impact.
    const points = []; for (let i = 0; i < 22; i++) { const a = i / 22 * 6.283, r = i % 2 ? .36 : .72 + .5 * Math.abs(Math.sin(i * 2.7)); points.push(new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r)); }
    this.star = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape(points)), matter({ color: 'flash', glow: 1, code: .85, hero: 1 })); this.star.visible = false; this.scene.add(this.star);
    this.starCore = new THREE.Mesh(this.star.geometry, matter({ color: 'red', glow: 1, code: .35, hero: 1, ink: [1, 1, 0, 1] })); this.starCore.scale.setScalar(.5); this.starCore.position.z = .02; this.star.add(this.starCore);
    this.drops = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), matter({ color: 'dark', code: .5, ink: [0, 0] }), 90); this.drops.frustumCulled = false; this.scene.add(this.drops);
    this.dropAt = Array.from({ length: 90 }, () => ({ at: V(0, -9, 0), v: V(), size: 0 })); this.nextDrop = 0;
    // Ink that fell stays on the floor for the whole fight.
    const blot = [], bi = []; for (let i = 0; i < 26; i++) { const a = i / 26 * 6.283, q = 1 + .22 * Math.sin(a * 3 + 1) + .3 * Math.max(0, Math.sin(a * 7)) ** 6 + .1 * Math.sin(a * 11); blot.push(Math.cos(a) * q, 0, Math.sin(a) * q); if (i) bi.push(0, i, (i + 1) % 26); }
    const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute(blot, 3)); bg.setAttribute('normal', new THREE.Float32BufferAttribute(blot.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); bg.setIndex(bi);
    this.blots = new THREE.InstancedMesh(bg, matter({ color: 'dark', code: .12, ink: [0, 0] }), 70); this.blots.frustumCulled = false; this.scene.add(this.blots); this.nextBlot = 0;
    // A ring that opens from a strong hit.
    this.wave = new THREE.Mesh(stroke(u => V(Math.cos(u * 6.283), Math.sin(u * 6.283), 0), u => .012 + .03 * Math.abs(Math.sin(u * 9.4 + 1)), 90, 4), brush); this.wave.visible = false; this.wave.frustumCulled = false; this.scene.add(this.wave);
    // The brush mark left by a fast fist or foot.
    this.trailMax = 14; this.trailPos = new Float32Array(this.trailMax * 6); const uv = [], index = [];
    for (let i = 0; i < this.trailMax; i++) { uv.push(i / this.trailMax, 0, i / this.trailMax, 1); if (i) index.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2, i * 2 - 1, i * 2 + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.trailPos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(index);
    this.trail = new THREE.Mesh(g, brush); this.trail.frustumCulled = false; this.scene.add(this.trail);
  }

  reset(rival) {
    this.me?.dispose(); this.foe?.dispose(); this.blots.count = this.nextBlot = 0; this.waveAge = 1;
    this.me = new Figure(this.scene, 'me', -GAP, 1); this.foe = new Figure(this.scene, rival, GAP, -1); this.painter.uniforms.heaven.value = SKIES[rival % SKIES.length];
    this.t = this.t ?? 0; this.freeze = this.shake = this.burst = this.zoom = this.turn = this.flash = this.drift = 0; this.starAge = 1; this.swing = null; this.count = this.clashes = 0; this.tension = this.lean = this.back = 0; this.ending = null; this.fell = false; this.struck = null; this.roam = 0;
    this.shot = 'side'; this.shotTime = 0; this.eye = { ...SHOTS.side };
  }

  // ---- called by the game -----------------------------------------------------------------
  film(name) { if (this.calm) return; if (typeof name === 'number') name = REEL[name % REEL.length]; if (name !== this.shot) { this.shot = name; this.shotTime = 0; } }
  // One fighter hits the other. The blow lands at once: the player's hand has already hit the pad.
  // count: how many in a row this is, from 1.
  strike(by, power, count = ++this.count) {
    const from = this[by], to = this[by === 'me' ? 'foe' : 'me'];
    const move = this.choose(power === 'light', count); this.tilt = count % 2 ? 1 : -1; this.move = move;
    from.act(move); to.act(REACTION[move] ?? 'hurtHigh', POWER[power].force);
    this.impact(from, LIMB[move] ?? 'hb', POWER[power], by === 'me' ? 1 : -1);
  }
  choose(light, count) {
    let step = (count - 1) % COMBO.length;
    if (light && step % 4 === 3) step -= 3;       // light blows never borrow the big moves
    return COMBO[step];
  }
  // The next blow is coming ({ count, light, much } from the rules, or nothing): the player loads up for it.
  prepare(next) { this.me.prepare(next ? this.choose(next.light, next.count) : 'jab', next?.much ?? 0); }
  impact(from, limb, p, dir) {
    this.swing = { from, limb, left: 170, points: [] };
    this.pending = { p, limb, from, dir, in: 34 };
  }
  land({ p, limb, from, dir }) {
    const at = from.point(limb); at.x += dir * .08; at.z += .25;
    this.star.position.copy(at); this.starSize = p.star; this.starAge = 0; if (p.freeze > 60 && !this.calm) { this.waveAge = 0; this.wave.position.copy(at); } this.star.rotation.z = Math.random() * 6;
    this.freeze = this.calm ? 0 : p.freeze; this.shake = this.calm ? 0 : p.shake; this.burst = this.calm ? 0 : p.burst; this.focus = at; this.struck = from === this.me ? this.foe : this.me; this.struck.gust = 1.4;
    if (!this.calm) { this.zoom = Math.max(this.zoom, p.zoom); if (p.turn) { this.turn = 1; this.flash = light.ink.value ? 70 : 150; } }
    this.drift += dir * p.push;
    for (let i = 0; i < p.drops; i++) {
      const d = this.dropAt[this.nextDrop++ % this.dropAt.length], a = (Math.random() - .35) * 2.2, s = 1.5 + Math.random() * 4.5;
      d.at.copy(at); d.v.set(Math.cos(a) * s * dir, Math.sin(a) * s + 1, (Math.random() - .5) * 3); d.size = .012 + Math.random() ** 3 * .06;
    }
  }
  splash(who) {
    this.shake = this.calm ? 0 : .1; const at = who.point('chest');
    for (let i = 0; i < 16; i++) { const d = this.dropAt[this.nextDrop++ % this.dropAt.length], a = i / 16 * 6.283; d.at.set(at.x, .06, at.z); d.v.set(Math.cos(a) * (1 + Math.random() * 1.6), 1 + Math.random() * 1.8, Math.sin(a) * 1.6); d.size = .012 + Math.random() ** 3 * .05; }
  }
  // The rival strikes, with a punch or a kick, and the player blocks it.
  clash() { const move = ['jab', 'kick', 'cross', 'round'][this.clashes++ % 4]; this.foe.act(move); this.me.act('block'); this.impact(this.foe, LIMB[move] ?? 'hb', { ...POWER.heavy, push: 0, drops: 10, zoom: .16, star: .4 }, 0); }
  whiff() { this.me.act('whiff'); }
  dodge() { this.me.act('jab'); this.foe.act('dodge'); }
  finish(winner) { this[winner].stance = 'win'; const lost = this[winner === 'me' ? 'foe' : 'me']; lost.act('down'); this.turn = this.calm ? 0 : 1; this.ending = winner; }

  resize(w, h) {
    this.painter.resize(w, h);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
  }

  // breath: 0..1, highest exactly on the beat. tension: 0..1, how close the rival is to striking.
  frame(now, dt, breath, tension = 0) {
    let slow = dt; this.painter.watch(dt);
    if (this.pending) { this.pending.in -= dt; if (this.pending.in <= 0) { const p = this.pending; this.pending = null; this.me.update(this.t, 20, 0); this.foe.update(this.t, 20, 0); this.land(p); } }
    if (this.freeze > 0) { this.freeze -= dt; slow = dt * .04; }
    this.t += slow; const fade = ms => Math.exp(-dt / ms), hold = this.freeze > 0;
    // While the picture is frozen, only the one who was hit trembles.
    if (this.struck) this.struck.shiver = hold ? Math.sin(now * .19) * .022 * clamp(this.freeze / 60) : 0;
    this.foe.prepare('cross', this.ending ? 0 : this.tension * .75);
    this.me.update(this.t, slow, breath); this.foe.update(this.t, slow, breath);

    const drawing = Math.floor(now / 1000 * this.look.boil);
    if (drawing !== this.drawing) { this.drawing = drawing; this.painter.uniforms.seed.value = drawing * .618 % 7; brush.uniforms.seed.value = drawing * .37 % 5; }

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
    this.waveAge += slow / 240; this.wave.visible = this.waveAge < 1; this.wave.quaternion.copy(this.camera.quaternion);
    this.wave.scale.setScalar(.3 + 1.7 * (1 - (1 - Math.min(1, this.waveAge)) ** 3));
    this.dropAt.forEach((d, i) => {
      if (d.at.y > -1) {
        const above = d.at.y > .01; d.v.y -= 11 * k; d.at.addScaledVector(d.v, k);
        if (above && d.at.y <= .01 && Math.hypot(d.at.x, d.at.z) < 5.9) {
          const n = this.nextBlot++ % 70, s = d.size * (1.3 + Math.random()); this.blots.count = Math.min(70, this.nextBlot);
          this.blots.setMatrixAt(n, m.compose(V(d.at.x, .009, d.at.z), q.setFromAxisAngle(V(0, 1, 0), Math.atan2(-d.v.z, d.v.x)), V(s * 1.7, 1, s))); this.blots.instanceMatrix.needsUpdate = true; d.at.y = -40;
        } else if (d.at.y < -.9) d.at.y = -40;          // out of sight
      }
      q.setFromUnitVectors(V(1, 0, 0), d.v.clone().normalize().lengthSq() ? d.v.clone().normalize() : V(1, 0, 0));
      this.drops.setMatrixAt(i, m.compose(d.at, q, V(d.size * (1 + d.v.length() * .22), d.size, d.size)));
    });
    this.drops.instanceMatrix.needsUpdate = true; light.time.value = now / 1000;
    if (!this.calm) this.fall.forEach((f, i) => {
      f.y -= f.v * k; f.x += (.35 + Math.sin(now / 900 + f.a) * .4) * k; if (f.y < .02) { f.y = 4.5 + Math.random(); f.x = Math.random() * 14 - 8; }
      this.falling.setMatrixAt(i, m.compose(V(f.x, f.y, f.z), q.setFromEuler(new THREE.Euler(Math.sin(now / 700 + f.a), now / 1300 + f.a, Math.cos(now / 800 + f.a))), V(f.s * 1.5, f.s, f.s * 2)));
    });
    this.falling.instanceMatrix.needsUpdate = true;

    // Camera: a side view that never quite stands still, and lunges into the big hits.
    if (!hold) { this.zoom *= fade(260); this.turn *= fade(this.ending ? 1400 : 300); }
    this.shake *= fade(90); this.burst *= fade(hold ? 400 : 90); this.drift *= fade(2500); this.flash -= dt; this.tension += (tension - this.tension) * (1 - fade(180));
    // Both of them shift a little along the stage, always at the same distance.
    const roam = this.ending || this.calm || this.me.stance !== 'guard' ? 0 : Math.sin(this.t / 1500) * .09 + Math.sin(this.t / 830) * .04; this.roam = (this.roam ?? 0) + (roam - (this.roam ?? 0)) * (1 - fade(300));
    this.me.push = this.drift + this.roam; this.foe.push = -this.drift - this.roam;
    // The thrown body hits the floor.
    if (this.ending) { const lost = this[this.ending === 'me' ? 'foe' : 'me']; if (lost.name === 'down' && lost.time > 500 && !this.fell) { this.fell = true; this.splash(lost); } }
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

    const U = this.painter.uniforms;
    if (this.focus) { const f = this.focus.clone().project(this.camera); U.focus.value.set((f.x * .5 + .5) * this.painter.w, (f.y * .5 + .5) * this.painter.h); }
    U.burst.value = this.burst; U.surge.value += ((this.burst > .3 ? 1 : 0) - U.surge.value) * (1 - fade(this.burst > .3 ? 60 : 700)); U.invert.value = this.flash > 0 ? 1 : 0; U.fringe.value = this.look.fringe * (light.ink.value ? 1 : .43) * (1 + this.burst * 5);
    this.painter.paint(this.scene, this.camera, V((this.me.group.position.x + this.foe.group.position.x) / 2, .9, 0));
  }
}
