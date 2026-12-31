// A fighter: a skeleton moved by poses, with limbs that stretch as far as the hand or foot has to go.
// Local space: facing +x, feet at y = 0, about 1.9 tall. +z is the side near the camera.
import * as THREE from '../vendor/three.module.js';
import { light, matter, loft, join } from './look.mjs?v=3';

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
// Loading up before a blow, and the bounce of a body that hits the floor.
Object.assign(POSES, {
  load: pose({ hip: [-.1, .84, 0], chest: [-.1, 1.3, 0], head: [.02, 1.64, 0], hf: [.3, 1.42, .14], hb: [-.12, 1.32, -.18], twist: .85 }),
  loadBack: pose({ hip: [-.06, .82, 0], chest: [-.03, 1.28, 0], head: [.08, 1.62, 0], hf: [.46, 1.5, .12], hb: [-.24, 1.26, -.22], twist: 1 }),
  loadKick: pose({ hip: [.07, .86, 0], chest: [.12, 1.34, 0], head: [.2, 1.68, 0], hf: [.52, 1.52, .16], hb: [.12, 1.44, -.16], fb: [-.5, .1, -.13], twist: .9 }),
  loadFront: pose({ hip: [-.16, .86, 0], chest: [-.12, 1.34, 0], head: [-.02, 1.67, 0], hf: [.36, 1.5, .16], hb: [.1, 1.4, -.16], ff: [.24, .12, .13], twist: .8 }),
  deep: pose({ hip: [-.16, .68, 0], chest: [-.1, 1.1, 0], head: [.06, 1.42, 0], hf: [.42, 1.3, .16], hb: [-.46, .98, -.26], fb: [-.5, 0, -.13], twist: 1.35, fistB: 1.25 }),
  bounce: pose({ hip: [-.5, .3, 0], chest: [-.98, .2, 0], head: [-1.32, .3, 0], hf: [-1, .3, .62], hb: [-1.25, .28, -.55], ff: [.32, .34, .25], fb: [.14, .66, -.1], twist: 0, x: -.68 }),
});
const LOAD = { jab: 'load', cross: 'loadBack', body: 'loadBack', uppercut: 'deep', mega: 'deep', kick: 'loadKick', lowKick: 'loadKick', round: 'loadKick', sideKick: 'loadFront', flying: 'loadFront' };
const flat = p => [...JOINTS.flatMap(j => p[j]), ...NUMBERS.map(n => p[n])];
const FLAT = Object.fromEntries(Object.entries(POSES).map(([k, p]) => [k, flat(p)]));
const EASE = { snap: u => 1 - (1 - u) ** 4, soft: u => u * u * (3 - 2 * u), hold: () => 1, fall: u => u * u, rise: u => 1 - (1 - u) ** 2, back: u => 1 + 2.2 * (u - 1) ** 3 + 1.2 * (u - 1) ** 2 };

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
  down: [[260, 'launched', 'snap'], [250, 'down', 'fall'], [100, 'bounce', 'rise'], [130, 'down', 'fall'], [1e9, 'down', 'hold']],
  win: [[350, 'win', 'back'], [1e9, 'win', 'hold']],
};

// Going back to the stance is not one move: the hand comes home first, then the body, then the head. [starts, ends] out of 0..1.
const HOME = { hip: [.1, .9], chest: [.06, .94], head: [.16, 1], hf: [0, .74], hb: [0, .8], ff: [.04, .84], fb: [.04, .84], twist: [0, .9] };
const between = (u, [a, b]) => { u = Math.min(1, Math.max(0, (u - a) / (b - a))); return u * u * (3 - 2 * u); };
const HURT = ['hurtHigh', 'hurtLow', 'hurtLeg', 'block', 'dodge'], KICKS = { kick: 'fb', lowKick: 'fb', round: 'fb', sideKick: 'ff', flying: 'ff' };
// A weight on a spring. pull: how stiff, calm: how fast it settles.
class Spring {
  constructor(pull, calm) { Object.assign(this, { pull, calm, at: 0, v: 0, fresh: true }); }
  step(goal, dt) {
    if (this.fresh) { this.at = goal; this.fresh = false; }
    for (let left = Math.min(dt, 60) / 1000; left > 1e-6; left -= 1 / 240) { const k = Math.min(left, 1 / 240); this.v += ((goal - this.at) * this.pull - this.v * this.calm) * k; this.at += this.v * k; }
    return this.at;
  }
}

// ---- shapes ---------------------------------------------------------------------------------
// Limbs are one unit long, from y = 0 to 1. +x is where the knee or the elbow points.
const cloth = (n, deep) => (u, a) => deep * Math.sin(a * n + u * 7) * Math.sin(u * 3.1) + deep * .7 * Math.sin(u * 26 + Math.cos(a) * 2.2) * u;
const ball = new THREE.SphereGeometry(1, 22, 16);
const SHAPES = {
  ball,
  upperArm: loft([[0, .05, .052, .055], [.2, .06, .058, .06], [.5, .052, .064, .052], [.8, .043, .048, .042], [1, .042, .04, .04]]),
  foreArm: loft([[0, .042, .04, .042], [.2, .055, .05, .056], [.5, .046, .044, .048], [.85, .03, .03, .036], [1, .029, .029, .035]]),
  wrap: loft([[.56, .049, .048, .051], [.66, .042, .041, .046], [.74, .043, .042, .047], [.82, .037, .036, .042], [.9, .039, .038, .043], [1.04, .035, .035, .041]], { steps: 14 }),
  thigh: loft([[0, .1, .108, .098], [.25, .108, .1, .098], [.6, .086, .078, .076], [.9, .062, .054, .058], [1, .058, .05, .055]]),
  shin: loft([[0, .057, .052, .055], [.12, .056, .062, .056], [.3, .048, .086, .062], [.55, .042, .066, .05], [.85, .034, .037, .034], [1, .035, .037, .035]]),
  baggyThigh: loft([[0, .125, .13, .125], [.4, .155, .155, .15], [1, .15, .145, .15]], { sides: 28, steps: 26, fold: cloth(4, .05) }),
  baggyShin: loft([[0, .148, .145, .148], [.35, .165, .185, .165], [.68, .14, .16, .14], [.82, .075, .08, .075], [.86, .06, .06, .06]], { sides: 28, steps: 28, fold: cloth(5, .055) }),
  ankle: loft([[.8, .056, .058, .056], [.87, .05, .052, .05], [.92, .053, .055, .053], [1, .044, .046, .044]], { steps: 10 }),
  sleeve: loft([[-.1, .08, .08, .08], [.1, .095, .09, .098], [.4, .1, .1, .105], [.6, .125, .118, .125]], { sides: 26, steps: 18, fold: cloth(5, .05), open: true }),
  skirt: loft([[0, .125, .135, .165], [.4, .15, .16, .185], [1, .2, .2, .225]], { sides: 30, steps: 14, fold: (u, a) => .1 * u * Math.sin(a * 6), open: true }),
};
// A closed hand. +y is where it hits, +x is the back of the elbow, fingers side by side along z.
const FIST = join([
  [ball, { at: [.004, -.006, 0], size: [.034, .046, .046] }], [ball, { at: [.012, -.03, 0], size: [.03, .034, .036] }],
  ...[-1.5, -.5, .5, 1.5].flatMap((k, i) => [[ball, { at: [.002, .036 - Math.abs(k) * .003, k * .0235], size: [.04, .021, .0128], tag: i % 2 ? .035 : .07 }], [ball, { at: [-.031, .014, k * .0225], size: [.017, .032, .0124], tag: i % 2 ? .07 : .035 }]]),
  [ball, { at: [-.045, -.004, .008], turn: [1.15, 0, .1], size: [.0145, .034, .0145], tag: .105 }],
]);
// The hero's scarf, wound twice around the neck.
const COWL = join([[loft([[-.05, .155, .165, .185], [.03, .15, .16, .165], [.1, .1, .115, .11], [.13, .085, .1, .09]], { sides: 30, steps: 14, fold: (u, a) => .05 * Math.sin(a * 3 + u * 9), open: true }), {}], [new THREE.TorusGeometry(1, .24, 10, 34).rotateX(Math.PI / 2), { at: [-.01, .1, 0], turn: [.12, 0, -.2], size: [.108, .16, .105], tag: .05 }]]);
const lathe = keys => loft(keys, { sides: 20, steps: 16 });
// The foot points to +x, its ankle is at 0.
const FOOT = {
  upper: join([[lathe([[-.07, .03, .035, .034, .01], [0, .045, .04, .044], [.09, .035, .032, .048, -.012], [.17, .02, .022, .046, -.03], [.205, .012, .012, .03, -.036]]), { at: [0, -.022, 0], turn: [0, 0, -Math.PI / 2] }], [ball, { at: [-.004, .012, 0], size: [.042, .05, .04] }]]),
  sole: join([[lathe([[-.085, .01, .01, .03], [-.03, .013, .013, .042], [.07, .013, .013, .05], [.16, .013, .013, .05], [.215, .009, .009, .028]]), { at: [0, -.06, 0], turn: [0, 0, -Math.PI / 2] }]]),
};
// A head carved from a ball: sockets, nose, cheeks and a chin. Faces +x.
function skull(jaw) {
  const g = new THREE.SphereGeometry(1, 48, 40), p = g.attributes.position, near = (v, at, wide) => Math.exp(-(((v - at) / wide) ** 2));
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i); const low = Math.max(0, -y), front = Math.max(0, x), az = Math.abs(z);
    let X = x * (x > 0 ? .1 : .118) * (1 - low * .12), Y = y * (y > 0 ? .128 : .15), Z = z * .094 * (1 - low * low * (1 - jaw) * .75);
    X += front ? .012 * near(y, .3, .13) * near(z, 0, .75) - .02 * near(y, .1, .13) * near(az, .4, .2) + .033 * near(y, -.15, .13) * near(z, 0, .15) + .016 * near(y, .02, .16) * near(z, 0, .1)
      + .009 * near(y, -.42, .06) * near(z, 0, .24) + .008 * near(y, -.55, .06) * near(z, 0, .2) - .006 * near(y, -.485, .025) * near(z, 0, .25) + .022 * near(y, -.8, .2) * near(z, 0, .4) : 0;
    Z += Math.sign(z) * .008 * near(y, -.12, .18) * near(x, .55, .3);
    p.setXYZ(i, X, Y, Z);
  }
  g.computeVertexNormals(); return g;
}
// A lock of hair or a spike: starts thick, bends and ends in a point.
const lock = loft([[0, .5, .5, .5], [.35, .42, .42, .36, .08], [.7, .22, .22, .2, .3], [1, .015, .015, .015, .62]], { sides: 9, steps: 9 });
// The body along the spine: [height, front, back, half width], thin and strong or loose cloth.
const TORSO = {
  me: [[0, .1, .12, .135], [.16, .092, .108, .128], [.34, .086, .088, .11], [.52, .1, .094, .13], [.7, .122, .108, .17], [.84, .116, .112, .188], [.94, .085, .095, .15], [1.02, .05, .058, .075]],
  foe: [[0, .115, .125, .15], [.16, .106, .112, .14], [.34, .104, .1, .13], [.52, .112, .104, .148], [.7, .13, .116, .182], [.84, .124, .12, .2], [.94, .092, .1, .162], [1.02, .055, .06, .08]],
};
const RINGS = TORSO.me.length * 2 - 1, SIDES = 24;

// A ribbon hanging from a point: scarf, braid, sash. Lives in world space.
class Ribbon {
  constructor(scene, material, n, length, width, light = 1) {       // light: how much the wind carries it
    Object.assign(this, { n, gap: length / n, width, light });
    this.at = Array.from({ length: n + 1 }, () => V()); const flat = []; this.old = this.at.map(p => p.clone()); this.fresh = true;
    const g = new THREE.BufferGeometry(); this.pos = new Float32Array((n + 1) * 6); const uv = [], index = [];
    for (let i = 0; i <= n; i++) { uv.push(i / n, 0, i / n, 1); flat.push(0, .3, 1, 0, .3, 1); if (i < n) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3); }
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(flat, 3)); g.setIndex(index);
    this.mesh = new THREE.Mesh(g, material); this.mesh.frustumCulled = false; this.mesh.layers.enable(1); scene.add(this.mesh); this.scene = scene;
  }
  update(root, wind, t, dt) {
    this.sway = t / 400;
    if (this.fresh) { this.at.forEach((p, i) => { p.copy(root).addScaledVector(wind, i * this.gap / wind.length()); this.old[i].copy(p); }); this.fresh = false; }
    const k = Math.min(dt, 34) / 1000;
    this.at.forEach((p, i) => {
      if (!i) { p.copy(root); return; }
      const v = p.clone().sub(this.old[i]).multiplyScalar(Math.exp(-k * 4)); this.old[i].copy(p);
      p.add(v).addScaledVector(wind, k * k * 9 * this.light); p.y -= k * k * 5.5; p.y += Math.sin(t / 170 - i * .9) * k * k * 16;
    });
    for (let pass = 0; pass < 3; pass++) for (let i = 1; i <= this.n; i++) {
      const d = this.at[i].clone().sub(this.at[i - 1]), l = d.length() || 1;
      this.at[i].copy(this.at[i - 1]).addScaledVector(d, this.gap / l);
      if (this.at[i].y < .03) this.at[i].y = .03;
    }
    this.draw();
  }
  draw() {
    for (let i = 0; i <= this.n; i++) {
      const a = this.at[Math.max(0, i - 1)], b = this.at[Math.min(this.n, i + 1)], w = this.width(i / this.n);
      const dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1, p = this.at[i];
      const turn = w * (.35 + .4 * Math.sin(i * .7 + this.sway)), c = w * .85; this.pos.set([p.x - dy / l * c, p.y + dx / l * c, p.z + turn, p.x + dy / l * c, p.y - dx / l * c, p.z - turn], i * 6);
    }
    this.mesh.geometry.attributes.position.needsUpdate = true;
  }
}

// A wide piece of cloth that flies behind: the same thread, with a smooth folded sheet hung on it.
const LONG = 26, ACROSS = 15;
class Cape extends Ribbon {
  constructor(...a) {
    super(...a); const g = this.mesh.geometry = new THREE.BufferGeometry(), index = [];
    for (let i = 0; i + 1 < LONG; i++) for (let j = 0; j + 1 < ACROSS; j++) { const k = i * ACROSS + j; index.push(k, k + ACROSS, k + 1, k + 1, k + ACROSS, k + ACROSS + 1); }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(LONG * ACROSS * 3), 3)); g.setIndex(index); this.curve = new THREE.CatmullRomCurve3(this.at);
  }
  draw() {
    const pos = this.mesh.geometry.attributes.position, c = this.curve, d = V();
    for (let i = 0; i < LONG; i++) {
      const u = i / (LONG - 1), p = c.getPoint(u); c.getTangent(u, d); const l = Math.hypot(d.x, d.y) || 1, w = this.width(u);
      for (let j = 0; j < ACROSS; j++) {
        const v = j / (ACROSS - 1) * 2 - 1, s = v * w * (1 + .1 * Math.sin(u * 9 - this.sway * 2 + v)), end = u * u * .07 * Math.sin(v * 5 + 1) * (u > .5 ? 1 : 0);      // an uneven hem
        const fold = u * (.05 * Math.sin(v * 7 + u * 4 + this.sway) + .03 * Math.sin(v * 13 - u * 6 + this.sway * 1.6)) - (1 - u) * .07 * v * v;
        pos.setXYZ(i * ACROSS + j, p.x - d.y / l * s + d.x * end, p.y + d.x / l * s + d.y * end, p.z + fold - .02 + v * w * .45);
      }
    }
    pos.needsUpdate = true; this.mesh.geometry.computeVertexNormals();
  }
}

// ---- who is who -----------------------------------------------------------------------------
const hero = 1;
const paint = (color, rim = .5) => code => matter({ color, rim, code, hero });
const suit = paint('suit', .8), pants = paint('pants', .8), cloak = paint('cloak', .7), white = paint('cream', 0), red = paint('red'), wine = paint('wine'), dark = paint('dark', .4), sash = paint('sky', 0);

export class Figure {
  // look: 'me' or 0, 1, 2 for the three rivals. side: 1 faces right, -1 faces left.
  constructor(scene, look, x, side) {
    Object.assign(this, { scene, look, home: x, side });
    this.group = new THREE.Group(); this.group.scale.x = side; scene.add(this.group);
    this.now = FLAT.stand.slice(); this.stance = 'stand'; this.queue = []; this.time = 0; this.push = 0; this.ribbons = [];
    this.sink = new Spring(260, 17); this.drag = new Spring(240, 15); this.hem = new Spring(120, 8); this.load = { name: 'load', much: 0 }; this.force = 1; this.gust = 0; this.shiver = 0;
    this.slip = { ff: 0, fb: 0 }; this.steps = {}; this.wasAt = null;
    const me = look === 'me', leg = me ? pants : wine, skinny = paint(me ? 'skin' : 'pale', 0), arm = me ? suit : skinny;
    this.part = {}; this.made = [];
    const add = (name, geometry, material, parent = this.group) => { const m = new THREE.Mesh(geometry, material); m.frustumCulled = false; m.layers.enable(1); parent.add(m); this.part[name] = m; return m; };
    const own = g => { this.made.push(g); return g; };
    this.rings = this.along(TORSO[me ? 'me' : 'foe']);
    add('torso', own(this.sheet(RINGS, SIDES, true)), me ? suit(.1) : red(.1));
    for (const [s, code] of [['F', .5], ['B', .28]]) {
      const skin = arm(code); add('ua' + s, SHAPES.upperArm, skin); add('fa' + s, SHAPES.foreArm, me ? skin : dark(code)); add('el' + s, ball, skin); add('de' + s, ball, me ? this.part.torso.material : skin);
      if (me) add('wr' + s, SHAPES.wrap, white(code + .05)); else add('sl' + s, SHAPES.sleeve, red(code + .15));
      add('fist' + s, FIST, skinny(code + .09));
      const l = leg(code + .22); add('th' + s, me ? SHAPES.thigh : SHAPES.baggyThigh, l); add('sh' + s, me ? SHAPES.shin : SHAPES.baggyShin, l); add('kn' + s, ball, l);
      if (!me) add('an' + s, SHAPES.ankle, white(code + .27));
      const foot = this.part['foot' + s] = new THREE.Group(); this.group.add(foot);
      add('up' + s, FOOT.upper, (me ? white : dark)(code + .3), foot); add('so' + s, FOOT.sole, (me ? dark : white)(code + .35), foot);
    }
    add('neck', SHAPES.foreArm, skinny(.8)); if (me) add('cowl', COWL, cloak(.2));
    this.head = new THREE.Group(); this.group.add(this.head); this.makeHead((name, g, m) => add(name, own(g), m, this.head));
    add('belt', own(new THREE.TorusGeometry(1, .2, 10, 32)), me ? sash(.02) : dark(.02));
    add('skirt', SHAPES.skirt, (me ? suit : wine)(.17));
    if (!me) {
      this.lapels = [1, -1].map(k => [k, add('lapel' + k, own(this.sheet(10, 2, false)), (look === 2 ? dark : white)(k > 0 ? .24 : .2))]);
    }
    const thin = w => u => w * (1 - u * .55);
    if (me) this.ribbons.push([new Cape(scene, cloak(.93), 12, 1.4, u => .085 + .13 * Math.sin(u * 2.3), 3), 'back'], [new Ribbon(scene, white(.66), 12, 1, thin(.058)), 'nape'], [new Ribbon(scene, white(.76), 10, .8, thin(.046)), 'nape'], [new Ribbon(scene, sash(.86), 7, .42, thin(.034)), 'belt']);
    else this.ribbons.push([new Ribbon(scene, dark(.66), 9, .66, thin(.046)), 'belt'], [new Ribbon(scene, dark(.74), 8, .5, thin(.04)), 'belt']);
    if (look === 1) this.ribbons.push([new Ribbon(scene, dark(.9), 14, 1, u => .05 * (1 - u * .5) * (.75 + .35 * Math.abs(Math.sin(u * 19)))), 'nape']);
    this.dress();
  }
  // Some of the player's clothes and the details of the face exist only in color.
  dress() {
    if (this.look !== 'me') return; const color = !light.ink.value;
    for (const n of ['cowl', 'skirt', 'eyes', 'face']) this.part[n].visible = color;
    this.ribbons[0][0].mesh.visible = color;
  }
  // Torso rings, smoothly between the given ones.
  along(keys) {
    return Array.from({ length: RINGS }, (_, i) => { const k = i / 2, a = keys[Math.floor(k)], b = keys[Math.ceil(k)], p = keys[Math.floor(k) - 1] ?? a, n = keys[Math.ceil(k) + 1] ?? b;
      return i % 2 ? a.map((v, j) => (v + b[j]) * .5625 - (p[j] + n[j]) * .0625) : a; });
  }
  // An empty grid of points that is filled again in every frame.
  sheet(rows, across, round) {
    const g = new THREE.BufferGeometry(), index = [], n = round ? across : across - 1;
    for (let r = 0; r + 1 < rows; r++) for (let j = 0; j < n; j++) { const a = r * across + j, b = r * across + (j + 1) % across; index.push(a, a + across, b, b, a + across, b + across); }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(rows * across * 3), 3)); g.setIndex(index); return g;
  }

  makeHead(add) {
    const me = this.look === 'me', skin = [[skull(me ? .55 : .75), { at: [0, .01, 0] }]], hair = [], other = [], eyes = [];
    const spike = (list, x, y, z, turn, long, wide, tag = 0) => list.push([lock, { at: [x, y, z], turn, size: [wide, long, wide], tag }]);
    for (const s of [1, -1]) skin.push([ball, { at: [-.008, -.012, .092 * s], turn: [0, .3 * s, .15], size: [.015, .026, .008], tag: .05 }]);
    if (me) {
      for (const s of [1, -1]) other.push([ball, { at: [.08, .017, .04 * s], turn: [0, -.42 * s, .16], size: [.011, .0095, .024], tag: .1 }]), eyes.push([ball, { at: [.0885, .0175, .0375 * s], turn: [0, -.42 * s, 0], size: [.0045, .0088, .0095] }]);         // narrow bright eyes
      other.push([new THREE.TorusGeometry(1, .13, 10, 40).rotateX(Math.PI / 2), { at: [-.004, .07, 0], turn: [0, 0, -.12], size: [.112, .14, .094], tag: .12 }], [ball, { at: [-.118, .082, 0], size: [.02, .022, .026], tag: .2 }]);
      for (let i = 0; i < 22; i++) { const a = i / 22, r = i % 3 - 1; spike(hair, .045 - a * .15, .1 + Math.sin(a * 2.6) * .035 - a * .05, r * .046, [r * .5, 0, .25 + a * 1.75], .1 + (i % 4) * .018, .05, (i % 3) * .035); }
      const face = []; for (const s of [1, -1]) face.push([ball, { at: [.09, .036, .038 * s], turn: [.3 * s, -.35 * s, -.3], size: [.012, .0065, .028] }]);
      face.push([ball, { at: [.09, -.062, 0], size: [.006, .003, .018] }]);
      add('skin', join(skin), paint('skin', 0)(.62)); add('hair', join(hair), matter({ color: 'dark', rim: .4, code: .72, hero, ink: [.3, .02, .66] })); add('light', join(other), white(.3)); add('eyes', join(eyes), matter({ color: 'eye', glow: 1, code: .45, hero })); add('face', join(face), dark(.4)); return;
    }
    for (const s of [1, -1]) {
      other.push([ball, { at: [.084, .024, .039 * s], turn: [0, -.4 * s, .12], size: [.009, .0085, .019] }], [ball, { at: [.096, .05, .039 * s], turn: [.35 * s, -.35 * s, -.38], size: [.011, .0085, .03] }]);
    }
    other.push([ball, { at: [.093, -.062, 0], size: [.007, .0035, .022] }]);
    if (this.look === 0) {          // wide straw hat and a long moustache
      const hat = loft([[0, .37, .37, .37], [.18, .26, .26, .26], [.5, .15, .15, .15], [.8, .062, .062, .062], [1, .008, .008, .008]], { sides: 48, steps: 22, fold: (u, a) => .016 * Math.sin(a * 24) * (1 - u) + .012 * Math.sin(u * 40), open: true });
      for (const s of [1, -1]) spike(other, .1, -.045, .014 * s, [.35 * s, 0, Math.PI - .25], .15, .02), other.push([ball, { at: [.092, -.045, .018 * s], turn: [.4 * s, 0, 0], size: [.012, .009, .02] }]);
      spike(other, .085, -.115, 0, [0, 0, Math.PI - .1], .1, .03);
      hair.push([ball, { at: [-.03, .03, 0], size: [.1, .125, .1] }]);
      // Woven in twelve parts: a line between every two.
      const parts = Array.from({ length: 12 }, (_, k) => { const g = hat.clone(); g.setIndex([...hat.index.array].filter((_, i) => Math.floor(Math.floor(i / 6) % 48 / 4) === k)); return [g, { at: [-.01, .085, 0], turn: [0, 0, -.12], size: [1, .2, 1], tag: (k % 2) * .035 }]; });
      add('hat', join(parts), matter({ color: 'straw', rim: .5, code: .33, hero }));
    } else if (this.look === 1) {   // shaved front and a braid
      hair.push([ball, { at: [-.036, .035, 0], size: [.1, .13, .101] }], [ball, { at: [-.13, .06, 0], size: [.046, .05, .046], tag: .05 }], [new THREE.TorusGeometry(1, .3, 8, 20).rotateY(Math.PI / 2), { at: [-.112, .058, 0], size: .034, tag: .1 }]);
    } else {                        // a wild mane
      hair.push([ball, { at: [-.03, .045, 0], size: [.108, .13, .104] }]);
      for (let i = 0; i < 34; i++) { const a = i / 34, r = i % 5 - 2; spike(hair, Math.cos(.6 + a * 2.9) * .08 - .02, .03 + Math.sin(.6 + a * 2.9) * .1, r * .036, [r * .28, 0, a * 2.7 - .95], .2 + (i % 4) * .045, .085, (i % 3) * .035); }
      for (const s of [1, -1]) spike(hair, .0, -.02, .088 * s, [0, 0, Math.PI - .15], .12, .05, .035);
    }
    add('skin', join(skin), paint('pale', 0)(.62)); if (hair.length) add('hair', join(hair), dark(.84)); add('light', join(other), dark(.45));
  }

  // force: how hard a blow lands on the one who takes it. A light jab only makes him flinch.
  act(name, force = 1) {
    this.name = name; this.time = 0; this.from = this.now.slice(); this.force = HURT.includes(name) ? force : 1;
    this.queue = ACTIONS[name]; this.sink.v -= HURT.includes(name) ? 1.1 * force : .5; this.gust = 1; this.landed = false; if (name === 'launched' || name === 'down') this.steps = {};
  }
  get busy() { return this.queue.length > 0; }
  // Getting ready for the next blow. much: 0 (loose) .. 1 (fully loaded).
  prepare(move, much) { this.load.name = LOAD[move] ?? 'load'; this.load.much = this.stance === 'guard' ? much : 0; }
  rest() {
    const s = FLAT[this.stance], k = this.load.much; if (k <= 0) return s;
    const l = FLAT[this.load.name]; return s.map((a, i) => a + (l[i] - a) * k);
  }

  // dt is visual time, so a hit can freeze or slow the picture. breath: 0..1, 1 on the beat.
  update(t, dt, breath) {
    this.time += dt;
    const stance = this.rest(), aim = name => this.force === 1 ? FLAT[name] : FLAT[name].map((a, n) => FLAT.guard[n] + (a - FLAT.guard[n]) * this.force);
    if (this.queue.length) {
      let left = this.time, i = 0, from = this.from;
      while (i < this.queue.length && left > this.queue[i][0]) { left -= this.queue[i][0]; from = this.queue[i][1] ? aim(this.queue[i][1]) : stance; i++; }
      if (i === this.queue.length) { this.queue = []; this.now = stance.slice(); }
      else {
        const [ms, to, ease] = this.queue[i];
        if (!to) this.now = this.homeward(from, stance, left / ms);
        else {
          const goal = aim(to), u = EASE[ease](left / ms); this.now = from.map((a, n) => a + (goal[n] - a) * u);
          // The blow carries on a little past its mark, then gives.
          if (ease === 'hold' && ms < 1e6) { const past = .1 * Math.exp(-left / 60) * Math.sin(left / 32); this.now = this.now.map((a, n) => a + (goal[n] - this.from[n]) * past); }
        }
      }
    } else { const k = 1 - Math.exp(-dt / 60); this.now = this.now.map((a, n) => a + (stance[n] - a) * k); }

    const p = {}; JOINTS.forEach((j, i) => p[j] = V(...this.now.slice(i * 3, i * 3 + 3))); NUMBERS.forEach((n, i) => p[n] = this.now[JOINTS.length * 3 + i]);
    const flying = ['down', 'launched'].includes(this.name) && this.busy, ready = this.stance === 'guard' && !flying;
    // The weight goes down on every beat, and moves from one leg to the other.
    const heavy = Math.max(-.16, Math.min(.1, this.sink.step(0, dt)));
    if (!flying) {
      const dip = breath * .05 - heavy; p.hip.y -= dip; p.chest.y -= dip * 1.3; p.head.y -= dip * 1.4; p.hf.y -= dip * 1.8; p.hb.y -= dip * 1.8;
      const loose = ready ? (this.busy ? .35 : 1) * (1 - this.load.much * .7) : 0, w = Math.sin(t / 520 + (this.look === 'me' ? 0 : 1.7)), c = Math.cos(t / 260);
      p.hip.x += w * .045 * loose; p.chest.x += w * .03 * loose; p.hip.z += w * .025 * loose; p.hip.y -= Math.abs(w) * .012 * loose; p.twist += w * .1 * loose;
      p.hf.x += Math.sin(t / 300) * .03 * loose; p.hf.y += c * .025 * loose; p.hb.y += Math.sin(t / 260) * .025 * loose; p.hb.x -= c * .02 * loose;
      if (this.stance !== 'guard' && !this.busy) p.chest.y += Math.sin(t / 700) * .008;
    }
    const x = this.push + p.x; this.group.position.set(this.home + x * this.side + this.shiver, p.y, 0); this.group.rotation.z = p.spin * this.side;
    this.feet(p, x, dt, flying);
    // The head and the clothes come a moment after the body.
    const late = Math.max(-.2, Math.min(.2, this.drag.step(x + p.chest.x, dt) - x - p.chest.x)); if (!flying) { p.head.x += late * .4; p.chest.x += late * .12; }
    const hem = this.hem.step(x + p.hip.x, dt) - x - p.hip.x; this.flap = Math.max(-.8, Math.min(.8, hem * 2.6));
    this.pose = p; this.build(p); this.group.updateMatrixWorld(true);
    this.gust *= Math.exp(-dt / 160);
    const wind = V(-this.side * (1.15 + this.gust * 2.4), .1 + this.gust * .9, .1);
    for (const [r, where] of this.ribbons) r.update(this.group.localToWorld(where === 'nape' ? p.head.clone().add(V(-.12, .05, 0)) : where === 'back' ? p.chest.clone().add(V(-.1, .06, 0)) : p.hip.clone().add(V(-.1, .08, .1))), wind, t, dt);
  }
  // On the way back every part has its own time, a foot is lifted and not dragged, and a kick folds before it comes down.
  homeward(from, to, u) {
    const out = from.map((a, n) => { const j = n < JOINTS.length * 3 ? JOINTS[Math.floor(n / 3)] : NUMBERS[n - JOINTS.length * 3]; return a + (to[n] - a) * between(u, HOME[j] ?? [0, 1]); });
    const put = (j, axis, v) => out[JOINTS.indexOf(j) * 3 + axis] = v, get = (list, j, axis) => list[JOINTS.indexOf(j) * 3 + axis];
    for (const j of ['ff', 'fb']) {
      const x0 = get(from, j, 0), y0 = get(from, j, 1), x1 = get(to, j, 0), y1 = get(to, j, 1);
      if (KICKS[this.name] === j) { put(j, 0, x0 + (x1 - x0) * between(u, [0, .72])); put(j, 1, y0 + (y1 - y0) * between(u, [.16, .92])); if (u > .86 && !this.landed) { this.landed = true; this.sink.v -= .9; } }
      else put(j, 1, get(out, j, 1) + Math.min(.12, Math.abs(x1 - x0) * .3) * Math.sin(between(u, HOME[j]) * Math.PI));
    }
    return out;
  }
  // Feet stay where they are on the floor while the body moves, until it is time for a step.
  feet(p, x, dt, flying) {
    const moved = this.wasAt === null ? 0 : x - this.wasAt; this.wasAt = x;
    for (const j of ['ff', 'fb']) {
      if (flying || p[j].y > .2 || Math.abs(moved) > .5) { this.slip[j] = 0; delete this.steps[j]; continue; }
      this.slip[j] = Math.max(-.32, Math.min(.32, this.slip[j] - moved));
      const other = j === 'ff' ? 'fb' : 'ff', s = this.steps[j];
      if (!s && !this.steps[other] && Math.abs(this.slip[j]) > .075 && Math.abs(this.slip[j]) >= Math.abs(this.slip[other])) this.steps[j] = { from: this.slip[j], u: 0 };
      if (s) { s.u = Math.min(1, s.u + dt / 150); this.slip[j] = s.from * (1 - between(s.u, [0, 1])); p[j].y += Math.sin(s.u * Math.PI) * (.04 + Math.abs(s.from) * .25); if (s.u >= 1) { delete this.steps[j]; this.sink.v -= .16; } }
      p[j].x += this.slip[j];
    }
  }

  // Lays a limb from a to b, turned so that its +x looks to pole.
  bone(mesh, a, b, pole, r = 1) {
    const y = b.clone().sub(a), l = y.length() || .001; y.divideScalar(l);
    mesh.position.copy(a); mesh.quaternion.copy(this.turn(y, pole)); mesh.scale.set(r, l, r);
  }
  turn(y, pole) {
    const x = pole.clone().addScaledVector(y, -pole.dot(y)); if (x.lengthSq() < 1e-6) x.set(y.y, -y.x, 0); x.normalize();
    return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, V().crossVectors(x, y)));
  }
  // Where the elbow or knee goes. Too far to reach: the limb is straight and simply longer.
  bend(a, c, half, pole) {
    const d = c.clone().sub(a), l = d.length(), mid = a.clone().addScaledVector(d, .5);
    if (l >= half * 2) return mid;
    d.divideScalar(l || 1); const out = pole.clone().addScaledVector(d, -pole.dot(d)).normalize();
    return mid.addScaledVector(out, Math.sqrt(half * half - l * l / 4));
  }

  build(p) {
    const P = this.part, up = p.chest.clone().sub(p.hip).normalize(), c = Math.cos(p.twist), s = Math.sin(p.twist);
    const top = p.chest.clone().addScaledVector(up, .12), low = p.hip.clone().addScaledVector(up, -.05);
    // A point on the body: u = height along the spine, a = around it (0 = the front), k = how far out.
    const skin = (r, a, k, to, at) => {
      const [u, front, back, wide] = this.rings[r], tw = p.twist * (.25 + .75 * u), ct = Math.cos(tw), st = Math.sin(tw), cx = Math.cos(a), hem = 1 + (this.lapels ? .018 * Math.sin(a * 5 + u * 13) : 0);
      const x = cx * (cx > 0 ? front : back) * k * hem, z = Math.sin(a) * wide * k * hem, fx = x * ct + z * st, bow = -.05 * Math.sin(u * Math.PI);
      to[at] = low.x + (top.x - low.x) * u + bow + fx * up.y; to[at + 1] = low.y + (top.y - low.y) * u - fx * up.x; to[at + 2] = low.z + (top.z - low.z) * u - x * st + z * ct;
    };
    const body = P.torso.geometry, bp = body.attributes.position;
    for (let r = 0; r < RINGS; r++) for (let j = 0; j < SIDES; j++) skin(r, j / SIDES * Math.PI * 2, 1, bp.array, (r * SIDES + j) * 3);
    bp.needsUpdate = true; body.computeVertexNormals();
    for (const [k, m] of this.lapels ?? []) {                    // the collar crosses over the chest
      const lp = m.geometry.attributes.position;
      for (let i = 0; i < 10; i++) { const u = i / 9, r = Math.round((1 - u) * (RINGS - 2) + 2 * u), a = k * (1.15 - 1.55 * u); for (const e of [0, 1]) skin(r, a + (e - .5) * (.42 - .12 * u), 1.05 + (k > 0 ? .02 : 0), lp.array, (i * 2 + e) * 3); }
      lp.needsUpdate = true; m.geometry.computeVertexNormals();
    }
    P.belt.position.copy(p.hip).addScaledVector(up, .1); P.belt.quaternion.setFromUnitVectors(V(0, 0, 1), up); P.belt.scale.set(.112, .138, .13);
    if (P.skirt) { P.skirt.position.copy(P.belt.position); P.skirt.quaternion.copy(this.turn(V(this.flap * .9, -1, 0).addScaledVector(up, -.6).normalize(), V(1, 0, 0))); P.skirt.scale.set(1 + Math.abs(this.flap) * .5, .24, 1 + Math.abs(this.flap) * .3); }
    for (const [k, side] of [['F', 1], ['B', -1]]) {
      const hand = p[side > 0 ? 'hf' : 'hb'], foot = p[side > 0 ? 'ff' : 'fb'], big = p['fist' + k];
      const shoulder = p.chest.clone().addScaledVector(up, .04).add(V(s * .19 * side, 0, c * .19 * side)), hip = p.hip.clone().add(V(s * .03 * side, -.02, .085 * side));
      const out = V(-.35, -1, .35 * side), elbow = this.bend(shoulder, hand, ARM, out), thin = Math.min(1.12, Math.max(.7, Math.sqrt(ARM * 2 / Math.max(.1, shoulder.distanceTo(hand)))));
      const fore = thin * (1 + (big - 1) * .22);
      this.bone(P['ua' + k], shoulder, elbow, out, thin); this.bone(P['fa' + k], elbow, hand, out, fore);
      P['el' + k].position.copy(elbow); P['el' + k].scale.setScalar(.043 * thin);
      P['de' + k].position.copy(shoulder).addScaledVector(up, -.012); P['de' + k].scale.set(.068, .076, .066);
      if (P['wr' + k]) this.bone(P['wr' + k], elbow, hand, out, fore * 1.02);
      if (P['sl' + k]) this.bone(P['sl' + k], shoulder, elbow, out, 1);
      const f = P['fist' + k], y = hand.clone().sub(elbow).normalize(); f.position.copy(hand).addScaledVector(y, .04 * big); f.quaternion.copy(this.turn(y, out)); f.scale.setScalar(1.12 * big);
      const ankle = foot.clone().add(V(0, .075, 0)), front = V(1, .15, .2 * side), knee = this.bend(hip, ankle, LEG, front);
      const long = Math.min(1, Math.max(.74, Math.sqrt(LEG * 2 / Math.max(.1, hip.distanceTo(ankle)))));
      this.bone(P['th' + k], hip, knee, front, long); this.bone(P['sh' + k], knee, ankle, front, long); if (P['an' + k]) this.bone(P['an' + k], knee, ankle, front, long);
      P['kn' + k].position.copy(knee); P['kn' + k].scale.setScalar((this.look === 'me' ? .058 : .15) * long);
      // Flat on the ground, or square to the leg in the air.
      const shoe = P['foot' + k], air = Math.min(1, Math.max(0, (foot.y - .04) / .3)); shoe.position.copy(ankle);
      shoe.quaternion.identity().slerp(this.turn(knee.clone().sub(ankle).normalize(), V(.6, 1, 0)), air); shoe.scale.setScalar(1.08);
    }
    if (P.cowl) { P.cowl.position.copy(top).addScaledVector(up, -.02); P.cowl.quaternion.copy(this.turn(up, V(1, 0, -.35 * s))); }
    this.bone(P.neck, top.clone().addScaledVector(up, -.07), p.head.clone().add(V(-.02, -.05, 0)), V(1, 0, 0), 1.25);
    this.head.position.copy(p.head).add(V(0, .02, 0)); const n = p.head.clone().sub(p.chest); this.head.rotation.z = -Math.atan2(n.x, n.y) * .75 + .15;
  }

  // World position of a hand or foot.
  point(name) { return this.group.localToWorld(this.pose[name].clone()); }
  dispose() {
    this.scene.remove(this.group); this.made.forEach(g => g.dispose()); this.group.traverse(m => m.material?.dispose()); for (const [r] of this.ribbons) { this.scene.remove(r.mesh); r.mesh.geometry.dispose(); r.mesh.material.dispose(); }
  }
}
