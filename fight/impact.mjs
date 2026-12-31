// Every blow has its own sound, built in layers the way fighting games do it:
//   crack = the first milliseconds, sharp and exact   slap = skin and cloth, a few tiny bursts
//   body  = the weight in the middle                  sub  = the punch in the stomach
//   grit  = a crushed old-arcade layer                tail = the space around the fighters
// They are computed once, sample by sample, so playing them costs nothing and starts at once.
export const RATE = 48000;

function band(type, f, q) {
  const w = 2 * Math.PI * Math.min(f, RATE * .45) / RATE, a = Math.sin(w) / (2 * q), c = Math.cos(w), a0 = 1 + a;
  const [b0, b1, b2] = type === 'low' ? [(1 - c) / 2, 1 - c, (1 - c) / 2] : type === 'high' ? [(1 + c) / 2, -1 - c, (1 + c) / 2] : [a, 0, -a];
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  return x => { const y = (b0 * x + b1 * x1 + b2 * x2 + 2 * c * y1 - (1 - a) * y2) / a0; x2 = x1; x1 = x; y2 = y1; y1 = y; return y; };
}
const rnd = () => Math.random() * 2 - 1, S = s => Math.floor(s * RATE);

class Mix {
  constructor(length) { this.l = new Float32Array(S(length)); this.r = new Float32Array(S(length)); }
  add(i, l, r = l) { if (i < this.l.length) { this.l[i] += l; this.r[i] += r; } }
  sub(from, to, sweep, decay, gain, at = 0) { let ph = 0; for (let i = 0, n = S(decay * 7); i < n; i++) { const t = i / RATE; ph += (to + (from - to) * Math.exp(-t / sweep)) / RATE; this.add(S(at) + i, Math.sin(ph * 6.2832) * Math.exp(-t / decay) * gain * .55 * Math.min(1, i / 24)); } return this; }
  noise(type, f, q, decay, gain, at = 0, wide = 0, attack = 0) { const a = band(type, f, q), b = band(type, f, q); for (let i = 0, n = S(decay * 7 + attack); i < n; i++) { const t = i / RATE, e = (t < attack ? (t / attack) ** 2 : Math.exp(-(t - attack) / decay)) * gain, x = rnd(), l = a(x), r = b(x * (1 - wide) + rnd() * wide); this.add(S(at) + i, l * e, r * e); } return this; }
  slap(f, gain, bursts = [0, .006, .013]) { bursts.forEach((t, k) => this.noise('band', f * (1 + k * .22), .9, .0065 + k * .004, 2.8 * gain * (1 - k * .22), t, .25)); return this; }
  crack(gain) { return this.noise('high', 3200, .7, .003, gain * 1.3).noise('band', 4600, .7, .009, gain * 1.8, .001, .4); }
  // Few bits and few samples, like the chips of the old machines.
  grit(from, to, length, gain, hold = 9) { let ph = 0, v = 0; for (let i = 0, n = S(length); i < n; i++) { const u = i / n; ph += from * (to / from) ** u / RATE; if (i % hold === 0) v = Math.round(((ph % 1 < .5 ? 1 : -1) * .5 + rnd() * .7) * 5) / 5; this.add(i, v * gain * (1 - u) ** 2); } return this; }
  ring(freqs, decay, gain, at = 0) { freqs.forEach((f, k) => { for (let i = 0, n = S(decay * 6); i < n; i++) { const t = i / RATE, y = Math.sin(6.2832 * f * t) * Math.exp(-t / (decay / (1 + k * .4))) * gain / (1 + k * .5); this.add(S(at) + i, y * (k % 2 ? 1 : .6), y * (k % 2 ? .6 : 1)); } }); return this; }
  tail(gain, decay, dark = 1400) { return this.noise('low', dark, .6, decay, gain, .012, 1, .008); }
  // A voice, the way the old machines spoke: a buzz (the throat) through five moving resonances (the mouth).
  // path = [seconds, pitch, loudness, breath, F1, F2, F3], gliding from one to the next.
  voice(path, gain, at = 0) {
    const n = S(path.at(-1)[0]), wide = [90, 110, 150, 220, 300], f = [0, 0, 0, 3500, 4400], c = wide.map(() => [0, 0, 0, 0, 0]);
    let ph = 0, k = 0, x1 = 0, y1 = 0;
    for (let i = 0; i < n; i++) {
      const t = i / RATE; while (t > path[k + 1][0]) k++;
      const a = path[k], b = path[k + 1], u = (t - a[0]) / (b[0] - a[0]), e = u * u * (3 - 2 * u), v = j => a[j] + (b[j] - a[j]) * e;
      if (i % 48 === 0) { f[0] = v(4); f[1] = v(5); f[2] = v(6); c.forEach((q, j) => { const r = Math.exp(-Math.PI * wide[j] / RATE); q[2] = -r * r; q[1] = 2 * r * Math.cos(6.2832 * f[j] / RATE); q[0] = 1 - q[1] - q[2]; }); }
      ph = (ph + v(1) * (1 + .012 * Math.sin(t * 34)) / RATE) % 1;
      const o6 = ph / .6, open = ph < .6 ? 6.75 * (o6 * o6 - o6 ** 3) : 0, flow = open - x1; x1 = open;      // the throat opens slowly and shuts fast
      let y = flow * 26 * v(2) + rnd() * v(3) * .5;
      for (const q of c) { const o = q[0] * y + q[1] * q[3] + q[2] * q[4]; q[4] = q[3]; q[3] = o; y = o; }
      this.add(S(at) + i, (y - y1 * .85) * 2.4 * gain); y1 = y;      // a shout is bright
    }
    return this;
  }
  echo(time, back) { const d = S(time); for (let i = d; i < this.l.length; i++) { this.l[i] += this.r[i - d] * back; this.r[i] += this.l[i - d] * back * .8; } return this; }
  // Push into the loudness of modern games, then bring the top to `peak`.
  done(drive, peak) {
    let top = 0; const n = this.l.length, fade = S(.02);
    for (const c of [this.l, this.r]) for (let i = 0; i < n; i++) { c[i] = Math.tanh(c[i] * drive) * Math.min(1, (n - i) / fade); top = Math.max(top, Math.abs(c[i])); }
    for (const c of [this.l, this.r]) for (let i = 0; i < n; i++) c[i] *= peak / top;
    return [this.l, this.r];
  }
}

export const SOUNDS = {
  jab: () => new Mix(.34).crack(.9).slap(1900, 1.5).noise('band', 420, .8, .03, 1.5).sub(210, 78, .018, .055, .9).grit(420, 90, .06, .16).tail(.1, .07).done(1.7, .66),
  cross: () => new Mix(.42).crack(.8).slap(1500, 1.6).noise('band', 330, .8, .042, 1.8).sub(190, 62, .024, .08, 1.15).grit(360, 70, .08, .17).tail(.13, .09).done(1.9, .76),
  body: () => new Mix(.46).crack(.3).slap(700, 1.5, [0, .009]).noise('low', 380, .8, .06, 2.4).sub(140, 50, .03, .11, 1.4).tail(.1, .08, 700).done(1.8, .8),
  kick: () => new Mix(.55).crack(1).slap(1250, 2, [0, .007, .015, .026]).noise('band', 260, .7, .06, 2.1).sub(180, 48, .03, .12, 1.4).grit(300, 50, .11, .18).tail(.2, .13).done(2, .84),
  lowKick: () => new Mix(.42).crack(1.2).slap(2300, 1.8, [0, .005, .011]).noise('band', 520, .8, .035, 1.6).sub(170, 60, .02, .07, 1).tail(.12, .08).done(1.9, .76),
  sideKick: () => new Mix(.55).crack(.6).slap(900, 1.8, [0, .008, .018]).noise('low', 520, .8, .065, 2.4).sub(160, 44, .034, .13, 1.5).grit(240, 45, .1, .15).tail(.18, .13, 1000).done(2, .86),
  heavy: () => new Mix(1.15).crack(1.4).slap(1100, 2.4, [0, .006, .014, .024, .036]).noise('band', 210, .7, .1, 2.6).sub(230, 38, .045, .24, 1.9).grit(520, 36, .2, .3, 14).noise('band', 2600, .5, .09, .5, .02, 1).tail(.42, .24).done(2.4, .95),
  finisher: () => new Mix(2.4).crack(1.7).slap(900, 2.8, [0, .005, .012, .022, .036, .054]).noise('low', 420, .8, .16, 3).sub(300, 30, .07, .5, 2.2).sub(90, 26, .3, .6, .9, .09).grit(900, 30, .42, .42, 20).noise('band', 1700, .4, .3, .55, .05, 1).noise('high', 4200, .6, .5, .16, .04, 1).tail(.7, .6, 1100).done(2.7, 1),
  block: () => new Mix(.9).crack(1.6).ring([523, 1187, 1741, 2903, 4211], .13, .5).noise('band', 900, 1, .03, 1.6).sub(200, 80, .02, .06, .8).tail(.2, .16, 3000).done(1.8, .85),
  whoosh: () => new Mix(.3).noise('band', 900, 1.1, .05, 1, 0, .5, .035).noise('band', 2100, 1.2, .035, .6, .02, .7, .03).done(1.2, .34),
  // The player is hit: close, dull, with a short ringing in the ears.
  hurt: () => new Mix(1).crack(.5).noise('low', 300, .9, .09, 3).sub(150, 36, .04, .2, 1.9).slap(600, 1.2, [0, .01]).ring([3150], .22, .045, .03).tail(.25, .2, 500).done(2.2, .92),
  fall: () => new Mix(.9).noise('low', 260, .8, .09, 2.8).sub(110, 34, .04, .17, 1.8).slap(500, .8, [0, .03, .07]).noise('band', 1500, .5, .16, .2, .03, 1).tail(.3, .22, 800).done(2, .85),
  // The announcer: "K" at 0, "O" at KO_SECOND.
  ko: () => new Mix(2.6).noise('band', 2700, 1.6, .008, 2.4).voice([
    [0, 150, 0, .5, 480, 2050, 2750], [.05, 158, 0, .45, 500, 1950, 2600], [.075, 162, 1, .04, 540, 1880, 2550], [.24, 166, 1, .03, 460, 2020, 2600], [.4, 150, .85, .03, 330, 2200, 2800],
    [.5, 158, .75, .03, 430, 1350, 2450], [.57, 164, 1.1, .04, 570, 980, 2400], [.85, 142, 1.05, .04, 520, 900, 2380], [1.2, 108, .7, .05, 390, 780, 2300], [1.42, 88, 0, 0, 360, 740, 2300]], 1)
    .echo(.17, .3).sub(120, 34, .05, .22, .5).done(1.5, 1),
};
export const KO_SECOND = 500;      // ms from the start of the voice to the "O"
const TAKES = 3;          // three takes of each, so two equal blows never sound copied
const MOVE = { uppercut: 'heavy', round: 'heavy', mega: 'finisher', flying: 'finisher' };
const buffers = {}; let ctx, bus;

const names = Object.keys(SOUNDS).flatMap(n => Array(TAKES).fill(n));
function make(name) { const [l, r] = SOUNDS[name](), b = new AudioBuffer({ length: l.length, numberOfChannels: 2, sampleRate: RATE }); b.copyToChannel(l, 0); b.copyToChannel(r, 1); (buffers[name] ??= []).push(b); }
// Prepared little by little while the menu is showing.
export function prepare() { const n = names.shift(); if (n) { make(n); setTimeout(prepare, 5); } }

export function connect(context, volume = 1) {
  if (ctx === context) return;
  ctx = context; bus = ctx.createGain(); bus.gain.value = volume;
  const soft = ctx.createWaveShaper(), n = 2049; soft.curve = Float32Array.from({ length: n }, (_, i) => { const x = (i / (n - 1) * 2 - 1); return Math.abs(x) < .8 ? x : Math.sign(x) * (.8 + .2 * Math.tanh((Math.abs(x) - .8) / .2)); });
  bus.connect(soft); soft.connect(ctx.destination);          // no compressor here: it would add a delay
}
let last = {};
// at = audio time, or nothing for right now. pan: -1 left, 1 right.
export function sound(name, { at = 0, pan = 0, gain = 1 } = {}) {
  name = MOVE[name] ?? name; if (!ctx) return;
  while (!buffers[name]?.length) make(name);
  const takes = buffers[name], i = ((last[name] ?? 0) + 1 + Math.floor(Math.random() * Math.max(1, takes.length - 1))) % takes.length; last[name] = i;
  const s = ctx.createBufferSource(), g = ctx.createGain(), p = ctx.createStereoPanner(); s.buffer = takes[i]; s.playbackRate.value = .96 + Math.random() * .08; g.gain.value = gain; p.pan.value = pan;
  s.connect(g); g.connect(p); p.connect(bus); s.start(at);
}
