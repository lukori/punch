// A fighter: a skeleton moved by poses, with limbs that stretch as far as the hand or foot has to go.
// Local space: facing +x, feet at y = 0, about 1.9 tall. +z is the side near the camera.
import * as THREE from '../vendor/three.module.js';
import { solid, brush } from '../space/ink.mjs';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);
const ARM = 0.37, LEG = 0.54;

// ---- poses: hip, chest, head, lead hand, back hand, lead foot, back foot, then numbers ------
const JOINTS = ['hip', 'chest', 'head', 'hf', 'hb', 'ff', 'fb'], NUMBERS = ['twist', 'fistF', 'fistB', 'x', 'y', 'spin'];
const GUARD = {
  hip: [0, .94, 0], chest: [.05, 1.42, 0], head: [.12, 1.77, 0], hf: [.5, 1.5, .1], hb: [.3, 1.42, -.1], ff: [.36, 0, .13], fb: [-.4, 0, -.13],
  twist: .45, fistF: 1, fistB: 1, x: 0, y: 0, spin: 0,
};
const pose = p => ({ ...GUARD, ...p });
export const POSES = {
  guard: GUARD,
  coil: pose({ hip: [-.08, .86, 0], chest: [-.08, 1.33, 0], head: [0, 1.67, 0], hf: [.36, 1.4, .12], hb: [-.05, 1.3, -.15], twist: .8 }),
  jab: pose({ hip: [.22, .88, 0], chest: [.4, 1.38, 0], head: [.42, 1.7, 0], hf: [1.62, 1.66, .02], hb: [.42, 1.4, -.12], ff: [.72, 0, .13], twist: 1.25, fistF: 1.7 }),
  cross: pose({ hip: [.26, .86, 0], chest: [.44, 1.34, 0], head: [.5, 1.66, 0], hf: [.55, 1.45, .15], hb: [1.62, 1.6, .02], ff: [.72, 0, .13], fb: [-.5, .02, -.1], twist: -1.1, fistB: 1.7 }),
  body: pose({ hip: [.24, .72, 0], chest: [.46, 1.14, 0], head: [.56, 1.44, 0], hf: [.5, 1.35, .15], hb: [1.45, 1.14, .02], ff: [.78, 0, .13], fb: [-.58, .02, -.1], twist: -1.1, fistB: 1.7 }),
  kick: pose({ hip: [.2, 1.02, 0], chest: [-.14, 1.42, 0], head: [-.2, 1.76, 0], hf: [.1, 1.45, .32], hb: [-.62, 1.25, -.3], ff: [-.12, 0, .05], fb: [1.66, 1.66, .03], twist: -.6 }),
  lowKick: pose({ hip: [.24, .88, 0], chest: [-.04, 1.33, 0], head: [-.06, 1.67, 0], hf: [.3, 1.5, .25], hb: [-.45, 1.1, -.3], ff: [-.02, 0, .06], fb: [1.55, .5, .03], twist: -.8 }),
  sideKick: pose({ hip: [.2, 1, 0], chest: [-.28, 1.28, 0], head: [-.5, 1.54, 0], hf: [.12, 1.42, .3], hb: [-.62, 1.05, -.2], ff: [1.62, 1.18, .04], fb: [-.14, 0, -.04], twist: 1.1 }),
  round: pose({ hip: [.28, 1.08, 0], chest: [-.3, 1.36, 0], head: [-.52, 1.62, 0], hf: [-.1, 1.75, .4], hb: [-.95, 1.15, -.35], ff: [-.02, .03, .05], fb: [1.62, 1.86, .04], twist: -1.2, y: .06 }),
  hurtLeg: pose({ hip: [-.12, .7, 0], chest: [.14, 1.16, 0], head: [.3, 1.46, 0], hf: [.62, 1.0, .25], hb: [.4, .8, -.25], ff: [.12, .05, .13], fb: [-.42, 0, -.13], twist: .1, x: -.12 }),
  uppercut: pose({ hip: [.42, 1.05, 0], chest: [.6, 1.56, 0], head: [.52, 1.92, 0], hf: [.55, 1.25, .2], hb: [1.6, 1.98, .02], ff: [.72, .04, .13], fb: [-.35, .02, -.1], twist: -1, fistB: 2.6, y: .12 }),
  flying: pose({ hip: [.3, 1.2, 0], chest: [-.08, 1.55, 0], head: [-.06, 1.9, 0], hf: [.12, 1.6, .4], hb: [-.75, 1.75, -.35], ff: [1.72, 1.5, .03], fb: [.02, .82, -.08], twist: .2, y: .25 }),
  mega: pose({ hip: [.3, .8, 0], chest: [.62, 1.3, 0], head: [.6, 1.62, 0], hf: [-.35, 1.2, .3], hb: [1.75, 1.6, .02], ff: [.95, 0, .13], fb: [-.85, .02, -.1], twist: -1.3, fistB: 4 }),
  whiff: pose({ hip: [.08, .9, 0], chest: [.2, 1.38, 0], head: [.26, 1.7, 0], hf: [.95, 1.5, .1], twist: .9 }),
  hurtHigh: pose({ hip: [.12, .9, 0], chest: [-.18, 1.36, 0], head: [-.62, 1.6, 0], hf: [.55, 1.05, .3], hb: [.35, .95, -.3], ff: [.42, .04, .13], twist: -.3, x: -.22 }),
  hurtLow: pose({ hip: [-.32, .92, 0], chest: [.12, 1.24, 0], head: [.42, 1.36, 0], hf: [.72, 1.1, .2], hb: [.62, .92, -.2], ff: [.3, 0, .13], fb: [-.3, 0, -.13], twist: .1, x: -.28 }),
  launched: pose({ hip: [-.1, 1.1, 0], chest: [-.5, 1.3, 0], head: [-.92, 1.36, 0], hf: [.25, 1.85, .35], hb: [.1, 1.75, -.35], ff: [.7, 1.35, .15], fb: [.62, 1, -.15], twist: 0, x: -.75, y: .4, spin: .35 }),
  dodge: pose({ hip: [-.12, .88, 0], chest: [-.42, 1.3, 0], head: [-.6, 1.58, 0], hf: [.1, 1.4, .2], hb: [-.15, 1.3, -.2], twist: .6, x: -.12 }),
  block: pose({ hip: [-.05, .86, 0], chest: [-.02, 1.34, 0], head: [-.02, 1.66, 0], hf: [.42, 1.78, .1], hb: [.36, 1.6, -.06], ff: [.42, 0, .13], fb: [-.52, 0, -.13], twist: .2, fistF: 1.2, fistB: 1.2, x: -.08 }),
  crane: pose({ hip: [-.12, 1.02, 0], chest: [-.14, 1.52, 0], head: [-.06, 1.87, 0], hf: [.42, 2.12, .25], hb: [-.72, 2.02, -.25], ff: [.22, .62, .12], fb: [-.14, 0, -.03], twist: .3 }),
  bow: pose({ hip: [-.1, .96, 0], chest: [.22, 1.38, 0], head: [.5, 1.58, 0], hf: [.46, 1.28, .05], hb: [.44, 1.26, -.05], ff: [.1, 0, .11], fb: [-.1, 0, -.11], twist: 0 }),
  stand: pose({ hip: [0, 1.03, 0], chest: [.0, 1.53, 0], head: [.05, 1.88, 0], hf: [-.02, .92, .3], hb: [-.05, .92, -.3], ff: [.12, 0, .12], fb: [-.12, 0, -.12], twist: .2 }),
  win: pose({ hip: [0, 1.03, 0], chest: [-.05, 1.54, 0], head: [-.05, 1.9, 0], hf: [.18, 2.36, .2], hb: [-.3, 1.05, -.3], ff: [.2, 0, .13], fb: [-.22, 0, -.13], twist: .2, fistF: 1.5 }),
  down: pose({ hip: [-.5, .16, 0], chest: [-.98, .15, 0], head: [-1.34, .14, 0], hf: [-1.1, .06, .62], hb: [-1.35, .06, -.55], ff: [.32, .08, .25], fb: [.12, .5, -.1], twist: 0, x: -.6 }),
};
const flat = p => [...JOINTS.flatMap(j => p[j]), ...NUMBERS.map(n => p[n])];
const FLAT = Object.fromEntries(Object.entries(POSES).map(([k, p]) => [k, flat(p)]));
const EASE = { snap: u => 1 - (1 - u) ** 4, soft: u => u * u * (3 - 2 * u), hold: () => 1, back: u => 1 + 2.2 * (u - 1) ** 3 + 1.2 * (u - 1) ** 2 };

// Each action: [ms, pose, ease]. After the last one the fighter returns to its stance.
const ACTIONS = {
  jab: [[38, 'jab', 'snap'], [120, 'jab', 'hold'], [230, null, 'soft']],
  cross: [[38, 'cross', 'snap'], [120, 'cross', 'hold'], [230, null, 'soft']],
  body: [[38, 'body', 'snap'], [120, 'body', 'hold'], [230, null, 'soft']],
  kick: [[42, 'kick', 'snap'], [150, 'kick', 'hold'], [240, null, 'soft']],
  lowKick: [[42, 'lowKick', 'snap'], [130, 'lowKick', 'hold'], [230, null, 'soft']],
  sideKick: [[42, 'sideKick', 'snap'], [150, 'sideKick', 'hold'], [240, null, 'soft']],
  round: [[45, 'round', 'snap'], [170, 'round', 'hold'], [250, null, 'soft']],
  hurtLeg: [[45, 'hurtLeg', 'snap'], [90, 'hurtLeg', 'hold'], [260, null, 'back']],
  uppercut: [[45, 'uppercut', 'snap'], [170, 'uppercut', 'hold'], [250, null, 'soft']],
  flying: [[45, 'flying', 'snap'], [180, 'flying', 'hold'], [250, null, 'soft']],
  mega: [[45, 'mega', 'snap'], [200, 'mega', 'hold'], [250, null, 'soft']],
  whiff: [[45, 'whiff', 'snap'], [180, null, 'soft']],
  hurtHigh: [[45, 'hurtHigh', 'snap'], [90, 'hurtHigh', 'hold'], [260, null, 'back']],
  hurtLow: [[45, 'hurtLow', 'snap'], [90, 'hurtLow', 'hold'], [260, null, 'back']],
  launched: [[170, 'launched', 'snap'], [110, 'launched', 'hold'], [240, null, 'soft']],
  dodge: [[60, 'dodge', 'snap'], [110, 'dodge', 'hold'], [220, null, 'soft']],
  block: [[35, 'block', 'snap'], [200, 'block', 'hold'], [240, null, 'soft']],
  down: [[260, 'launched', 'snap'], [300, 'down', 'soft'], [1e9, 'down', 'hold']],
  win: [[350, 'win', 'back'], [1e9, 'win', 'hold']],
};

// ---- shapes ---------------------------------------------------------------------------------
// A limb one unit long, from y = 0 to 1, with a radius profile.
const limb = (profile, sides = 10) => new THREE.LatheGeometry(profile.map(([y, r]) => new THREE.Vector2(r, y)), sides);
const SHAPES = {
  upperArm: limb([[0, .062], [.25, .068], [.6, .055], [1, .042]]), foreArm: limb([[0, .043], [.25, .054], [.7, .04], [1, .03]]),
  thigh: limb([[0, .105], [.3, .1], [1, .06]]), shin: limb([[0, .06], [.28, .066], [.75, .042], [1, .034]]),
  baggyThigh: limb([[0, .125], [.4, .16], [1, .15]]), baggyShin: limb([[0, .15], [.35, .17], [.72, .13], [.84, .06], [1, .045]]),
  sleeve: limb([[-.06, .09], [.35, .105], [.55, .12]]),
  ball: new THREE.SphereGeometry(1, 14, 10),
};
const RINGS = [[0, .115, .15], [.2, .1, .135], [.42, .092, .12], [.66, .115, .165], [.86, .12, .2], [1, .07, .1]];   // along the back: depth, half width

// A ribbon hanging from a point: scarf, braid, sash. Lives in world space.
class Ribbon {
  constructor(scene, material, n, length, width) {
    Object.assign(this, { n, gap: length / n, width });
    this.at = Array.from({ length: n + 1 }, () => V()); this.old = this.at.map(p => p.clone()); this.fresh = true;
    const g = new THREE.BufferGeometry(); this.pos = new Float32Array((n + 1) * 6); const uv = [], index = [];
    for (let i = 0; i <= n; i++) { uv.push(i / n, 0, i / n, 1); if (i < n) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3); }
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(index);
    this.mesh = new THREE.Mesh(g, material); this.mesh.frustumCulled = false; scene.add(this.mesh); this.scene = scene;
  }
  update(root, wind, t, dt) {
    if (this.fresh) { this.at.forEach((p, i) => { p.copy(root).addScaledVector(wind, i * this.gap / wind.length()); this.old[i].copy(p); }); this.fresh = false; }
    const k = Math.min(dt, 34) / 1000;
    this.at.forEach((p, i) => {
      if (!i) { p.copy(root); return; }
      const v = p.clone().sub(this.old[i]).multiplyScalar(Math.exp(-k * 4)); this.old[i].copy(p);
      p.add(v).addScaledVector(wind, k * k * 9); p.y -= k * k * 5.5; p.y += Math.sin(t / 170 - i * .9) * k * k * 16;
    });
    for (let pass = 0; pass < 3; pass++) for (let i = 1; i <= this.n; i++) {
      const d = this.at[i].clone().sub(this.at[i - 1]), l = d.length() || 1;
      this.at[i].copy(this.at[i - 1]).addScaledVector(d, this.gap / l);
      if (this.at[i].y < .03) this.at[i].y = .03;
    }
    for (let i = 0; i <= this.n; i++) {
      const a = this.at[Math.max(0, i - 1)], b = this.at[Math.min(this.n, i + 1)], w = this.width(i / this.n);
      const dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1, p = this.at[i];
      this.pos.set([p.x - dy / l * w, p.y + dx / l * w, p.z, p.x + dy / l * w, p.y - dx / l * w, p.z], i * 6);
    }
    this.mesh.geometry.attributes.position.needsUpdate = true;
  }
}

// ---- who is who -----------------------------------------------------------------------------
const black = code => solid(.36, code, 0, 1), white = code => solid(1, code, 0, 1), red = code => solid(1, code, 0, 1, 1), dark = code => solid(.08, code, 0, 1);

export class Figure {
  // look: 'me' or 0, 1, 2 for the three rivals. side: 1 faces right, -1 faces left.
  constructor(scene, look, x, side) {
    Object.assign(this, { scene, look, home: x, side });
    this.group = new THREE.Group(); this.group.scale.x = side; scene.add(this.group);
    this.now = FLAT.stand.slice(); this.stance = 'stand'; this.queue = []; this.time = 0; this.push = 0; this.ribbons = [];
    const me = look === 'me', baggy = !me;
    const top = me ? black(.1) : red(.1), leg = me ? black : red, arm = me ? black : white;
    this.part = {};
    const add = (name, geometry, material, parent = this.group) => { const m = new THREE.Mesh(geometry, material); m.frustumCulled = false; parent.add(m); this.part[name] = m; return m; };
    const torso = new THREE.BufferGeometry(), index = [], S = 14; this.torso = new Float32Array(RINGS.length * S * 3);
    for (let r = 0; r + 1 < RINGS.length; r++) for (let j = 0; j < S; j++) { const a = r * S + j, b = r * S + (j + 1) % S; index.push(a, b, a + S, b, b + S, a + S); }
    torso.setAttribute('position', new THREE.BufferAttribute(this.torso, 3)); torso.setIndex(index); add('torso', torso, top);
    for (const [s, code] of [['F', .5], ['B', .28]]) {
      add('ua' + s, SHAPES.upperArm, arm(code)); add('fa' + s, SHAPES.foreArm, me ? arm(code) : dark(code)); add('el' + s, SHAPES.ball, this.part['ua' + s].material);
      add('fist' + s, SHAPES.ball, (me ? black : white)(code + .09));
      if (baggy) add('sl' + s, SHAPES.sleeve, red(code + .15));
      const l = leg(code + .22); add('th' + s, baggy ? SHAPES.baggyThigh : SHAPES.thigh, l); add('sh' + s, baggy ? SHAPES.baggyShin : SHAPES.shin, l);
      add('kn' + s, SHAPES.ball, l); add('foot' + s, SHAPES.ball, me ? white(code + .3) : dark(code + .3));
    }
    add('neck', SHAPES.foreArm, me ? black(.8) : white(.8));
    this.head = new THREE.Group(); this.group.add(this.head); this.makeHead(add);
    const belt = this.belt = add('belt', new THREE.TorusGeometry(1, .22, 6, 16), me ? white(.02) : dark(.02)); belt.scale.setScalar(.1);
    const thin = w => u => w * (1 - u * .55);
    if (me) this.ribbons.push([new Ribbon(scene, white(.66), 9, .95, thin(.062)), 'nape'], [new Ribbon(scene, white(.76), 8, .75, thin(.05)), 'nape']);
    else this.ribbons.push([new Ribbon(scene, dark(.66), 7, .62, thin(.045)), 'belt']);
    if (look === 1) this.ribbons.push([new Ribbon(scene, dark(.9), 10, .95, u => .05 * (1 - u * .5) * (.75 + .35 * Math.abs(Math.sin(u * 19)))), 'nape']);
    this.shadow = new THREE.Mesh(new THREE.CircleGeometry(1, 28).rotateX(-Math.PI / 2), brush); scene.add(this.shadow);
  }

  makeHead(add) {
    const h = this.head, me = this.look === 'me', skin = me ? black(.62) : white(.62), hair = dark(.9);
    const put = (geometry, material, x, y, z, sx, sy = sx, sz = sx) => { const m = add('h' + Math.random(), geometry, material, h); m.position.set(x, y, z); m.scale.set(sx, sy, sz); return m; };
    put(SHAPES.ball, skin, 0, .02, 0, .115, .145, .1); if (me) put(SHAPES.ball, skin, .022, -.085, 0, .06, .06, .05); else put(SHAPES.ball, skin, .035, -.075, 0, .075, .07, .062);
    const nose = put(new THREE.ConeGeometry(1, 1, 5), skin, .125, -.01, 0, .025, .07, .025); nose.rotation.z = -.35;
    if (me) {
      for (const s of [1, -1]) put(SHAPES.ball, white(.2), .07, .015, .055 * s, .05, .02, .042).rotation.z = .3;   // one round light for an eye
      const band = put(new THREE.TorusGeometry(1, .16, 6, 18).rotateX(Math.PI / 2), white(.4), 0, .078, 0, .112, .13, .1); band.rotation.z = -.12;
      for (let i = 0; i < 6; i++) { const c = put(new THREE.ConeGeometry(1, 1, 5), skin, -.03 - i * .016, .15 - i * .028, (i % 2 - .5) * .06, .036, .13, .036); c.rotation.z = .5 + i * .28; }
      return;
    }
    for (const s of [1, -1]) {
      const brow = put(SHAPES.ball, hair, .1, .045, .05 * s, .035, .012, .03); brow.rotation.z = -.5;
      put(SHAPES.ball, hair, .102, .012, .05 * s, .016, .012, .012);
    }
    if (this.look === 0) {          // wide straw hat and a long moustache
      const hat = put(new THREE.ConeGeometry(1, 1, 18, 1), solid(1, .33, .25, 1), -.01, .15, 0, .34, .19, .34); hat.rotation.z = -.12;
      for (const s of [1, -1]) { const m = put(new THREE.ConeGeometry(1, 1, 4), hair, .115, -.12, .035 * s, .012, .16, .012); m.rotation.z = Math.PI - .2; }
    } else if (this.look === 1) {   // shaved front and a braid
      put(SHAPES.ball, hair, -.035, .045, 0, .098, .135, .104); put(SHAPES.ball, hair, -.13, .06, 0, .05);
    } else {                        // a wild mane
      for (let i = 0; i < 16; i++) {
        const a = .55 + i * .165, c = put(new THREE.ConeGeometry(1, 1, 5), hair, Math.cos(a) * .1 - .02, .03 + Math.sin(a) * .13, (i % 3 - 1) * .055, .05, .2 + (i % 4) * .035, .05);
        c.rotation.z = a - Math.PI / 2;
      }
      put(SHAPES.ball, hair, -.03, .05, 0, .11, .14, .106);
    }
  }

  act(name) {
    this.name = name; this.time = 0; this.from = this.now.slice();
    this.queue = ACTIONS[name];
  }
  get busy() { return this.queue.length > 0; }

  // dt is visual time, so a hit can freeze or slow the picture. breath: 0..1, 1 on the beat.
  update(t, dt, breath) {
    this.time += dt;
    const stance = FLAT[this.stance];
    if (this.queue.length) {
      let left = this.time, i = 0, from = this.from;
      while (i < this.queue.length && left > this.queue[i][0]) { left -= this.queue[i][0]; from = FLAT[this.queue[i][1]] ?? stance; i++; }
      if (i === this.queue.length) { this.queue = []; this.now = stance.slice(); }
      else { const [ms, to, ease] = this.queue[i], u = EASE[ease](left / ms), goal = to ? FLAT[to] : stance; this.now = from.map((a, n) => a + (goal[n] - a) * u); }
    } else { const k = 1 - Math.exp(-dt / 70); this.now = this.now.map((a, n) => a + (stance[n] - a) * k); }

    const p = {}; JOINTS.forEach((j, i) => p[j] = V(...this.now.slice(i * 3, i * 3 + 3))); NUMBERS.forEach((n, i) => p[n] = this.now[JOINTS.length * 3 + i]);
    if (!['down', 'launched'].includes(this.name) || !this.busy) {
      const dip = breath * .05; p.hip.y -= dip; p.chest.y -= dip * 1.3; p.head.y -= dip * 1.4; p.hf.y -= dip * 1.8; p.hb.y -= dip * 1.8;
      if (!this.busy) { p.hf.x += Math.sin(t / 300) * .02; p.hb.y += Math.sin(t / 260) * .015; }
    }
    this.group.position.set(this.home + (this.push + p.x) * this.side, p.y, 0); this.group.rotation.z = p.spin * this.side;
    this.pose = p; this.build(p); this.group.updateMatrixWorld(true);
    const wind = V(-this.side * 1.15, .1, .1);
    for (const [r, where] of this.ribbons) r.update(this.group.localToWorld(where === 'nape' ? p.head.clone().add(V(-.12, .05, 0)) : p.hip.clone().add(V(-.1, .08, .1))), wind, t, dt);
    const high = Math.max(0, Math.min(p.ff.y, p.fb.y) + p.y); this.shadow.position.set(this.home + (this.push + p.x + (p.hip.x + p.chest.x) / 2) * this.side, .012, 0);
    this.shadow.scale.set(.62 - Math.min(.3, high * .3), 1, .2);
  }

  bone(mesh, a, b, r = 1) {
    const d = b.clone().sub(a), l = d.length() || .001;
    mesh.position.copy(a); mesh.quaternion.setFromUnitVectors(UP, d.divideScalar(l)); mesh.scale.set(r, l, r);
  }
  // Where the elbow or knee goes. Too far to reach: the limb is straight and simply longer.
  bend(a, c, half, pole) {
    const d = c.clone().sub(a), l = d.length(), mid = a.clone().addScaledVector(d, .5);
    if (l >= half * 2) return mid;
    d.divideScalar(l || 1); const out = pole.clone().addScaledVector(d, -pole.dot(d)).normalize();
    return mid.addScaledVector(out, Math.sqrt(half * half - l * l / 4));
  }

  build(p) {
    const P = this.part, S = 14, up = p.chest.clone().sub(p.hip).normalize(), c = Math.cos(p.twist), s = Math.sin(p.twist);
    const top = p.chest.clone().addScaledVector(up, .12), bow = V(-.05, 0, 0);
    RINGS.forEach(([u, depth, wide], r) => {
      const at = p.hip.clone().addScaledVector(up, -.05).lerp(top, u).addScaledVector(bow, Math.sin(u * Math.PI)), tw = p.twist * (.25 + .75 * u), ct = Math.cos(tw), st = Math.sin(tw);
      for (let j = 0; j < S; j++) {
        const a = j / S * Math.PI * 2, x = Math.cos(a) * depth, z = Math.sin(a) * wide, fx = x * ct + z * st, fz = -x * st + z * ct;
        this.torso.set([at.x + fx * up.y, at.y - fx * up.x, at.z + fz], (r * S + j) * 3);
      }
    });
    P.torso.geometry.attributes.position.needsUpdate = true;
    this.belt.position.copy(p.hip).addScaledVector(up, .1); this.belt.quaternion.setFromUnitVectors(V(0, 0, 1), up); this.belt.scale.set(.115, .135, .16);
    for (const [k, side] of [['F', 1], ['B', -1]]) {
      const hand = p[side > 0 ? 'hf' : 'hb'], foot = p[side > 0 ? 'ff' : 'fb'], big = p['fist' + k];
      const shoulder = p.chest.clone().addScaledVector(up, .04).add(V(s * .19 * side, 0, c * .19 * side)), hip = p.hip.clone().add(V(s * .03 * side, -.02, .085 * side));
      const elbow = this.bend(shoulder, hand, ARM, V(-.35, -1, .35 * side)), thin = Math.min(1.15, Math.max(.62, Math.sqrt(ARM * 2 / Math.max(.1, shoulder.distanceTo(hand)))));
      this.bone(P['ua' + k], shoulder, elbow, thin); this.bone(P['fa' + k], elbow, hand, thin * (1 + (big - 1) * .22));
      P['el' + k].position.copy(elbow); P['el' + k].scale.setScalar(.043 * thin);
      if (P['sl' + k]) this.bone(P['sl' + k], shoulder, elbow, 1);
      const f = P['fist' + k]; f.position.copy(hand).add(hand.clone().sub(elbow).normalize().multiplyScalar(.045 * big)); f.scale.set(.068 * big, .058 * big, .055 * big);
      const ankle = foot.clone().add(V(0, .07, 0)), knee = this.bend(hip, ankle, LEG, V(1, .15, .2 * side));
      const long = Math.min(1, Math.max(.7, Math.sqrt(LEG * 2 / Math.max(.1, hip.distanceTo(ankle)))));
      this.bone(P['th' + k], hip, knee, long); this.bone(P['sh' + k], knee, ankle, long);
      P['kn' + k].position.copy(knee); P['kn' + k].scale.setScalar((this.look === 'me' ? .061 : .15) * long);
      const shoe = P['foot' + k], air = foot.y > .3; shoe.position.copy(ankle).add(air ? V(.03, .03, 0) : V(.05, -.025, 0)); shoe.scale.set(air ? .055 : .125, air ? .14 : .048, .052);
    }
    this.bone(P.neck, top.clone().addScaledVector(up, -.06), p.head.clone().add(V(-.02, -.05, 0)), 1.15);
    this.head.position.copy(p.head).add(V(0, .02, 0)); const n = p.head.clone().sub(p.chest); this.head.rotation.z = -Math.atan2(n.x, n.y) * .75 + .15;
  }

  // World position of a hand or foot.
  point(name) { return this.group.localToWorld(this.pose[name].clone()); }
  dispose() {
    this.scene.remove(this.group, this.shadow); for (const [r] of this.ribbons) { this.scene.remove(r.mesh); r.mesh.geometry.dispose(); }
  }
}
