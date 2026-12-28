// The music of the journey: an original piece in A minor, played live by the browser on the same beat as the game.
// Five channels. The game says how many are playing; each new one comes in at the start of a bar.
export const CHANNELS = ['bass', 'drums', 'arpeggio', 'strings', 'melody'];

const hz = midi => 440 * 2 ** ((midi - 69) / 12);
// Eight bars, then around again. bass = lowest note, chord = notes of the harmony.
const CHORDS = [
  { bass: 33, chord: [57, 60, 64] },   // Am
  { bass: 29, chord: [57, 60, 65] },   // F
  { bass: 36, chord: [55, 60, 64] },   // C
  { bass: 31, chord: [55, 59, 62] },   // G
  { bass: 33, chord: [57, 60, 64] },   // Am
  { bass: 29, chord: [57, 60, 65] },   // F
  { bass: 38, chord: [57, 62, 65] },   // Dm
  { bass: 31, chord: [55, 59, 62] },   // G
];
// [eighth in the bar, length in eighths, note]
const THEME = [
  [[0, 3, 69], [3, 3, 76], [6, 1, 74], [7, 1, 72]], [[0, 3, 72], [3, 3, 69], [6, 2, 72]], [[0, 3, 67], [3, 3, 72], [6, 1, 74], [7, 1, 76]], [[0, 6, 74], [6, 2, 71]],
  [[0, 3, 69], [3, 3, 76], [6, 2, 79]], [[0, 3, 77], [3, 1, 76], [4, 4, 72]], [[0, 3, 74], [3, 1, 76], [4, 2, 77], [6, 1, 76], [7, 1, 74]], [[0, 4, 74], [4, 2, 71], [6, 2, 67]],
];
const ANSWER = [
  [[0, 6, 76], [6, 2, 72]], [[0, 4, 77], [4, 4, 72]], [[0, 6, 79], [6, 2, 76]], [[0, 4, 74], [4, 4, 79]],
  [[0, 3, 81], [3, 3, 76], [6, 2, 72]], [[0, 4, 77], [4, 4, 81]], [[0, 3, 77], [3, 3, 74], [6, 2, 69]], [[0, 6, 71], [6, 2, 67]],
];
const ARP = [0, 1, 2, 3, 4, 3, 2, 1, 0, 2, 1, 3, 2, 4, 3, 1];

export class Score {
  constructor(ctx, volume = 1) {
    this.ctx = ctx; this.fresh = true;
    const g = (v, to) => { const n = ctx.createGain(); n.gain.value = v; if (to) n.connect(to); return n; };
    const limit = ctx.createDynamicsCompressor(); limit.threshold.value = -9; limit.ratio.value = 8; limit.attack.value = .004; limit.release.value = .16; limit.connect(g(.6, ctx.destination));
    this.master = g(volume, limit);
    this.duck = g(1, this.master);                         // everything but the drums gives way to the kick
    // A large room.
    const len = ctx.sampleRate * 2.6, ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let low = 0; for (let i = 0; i < len; i++) { const u = i / len; low += (Math.random() * 2 - 1 - low) * (.75 - .6 * u); d[i] = low * (1 - u) ** 3.2; } }
    const room = ctx.createConvolver(); room.buffer = ir; this.room = g(1, room); room.connect(g(.55, this.master));
    // An echo of three sixteenths for the arpeggio and the player's notes.
    this.echo = ctx.createDelay(2); this.echoBack = g(.38, this.echo); this.echo.connect(this.echoBack); this.echo.connect(g(.4, this.duck)); this.echo.connect(g(.25, this.room));
    this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const n = this.noise.getChannelData(0); for (let i = 0; i < n.length; i++) n[i] = Math.random() * 2 - 1;
  }

  // ---- building blocks ----------------------------------------------------------------------
  out(gain, pan, to, room = 0) {
    const g = this.ctx.createGain(), p = this.ctx.createStereoPanner(); g.gain.value = 0; p.pan.value = pan; g.connect(p); p.connect(to);
    if (room) { const r = this.ctx.createGain(); r.gain.value = room; p.connect(r); r.connect(this.room); }
    g.peak = gain; return g;
  }
  shape(g, at, attack, length, release, sustain = .7) {
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(g.peak, at + attack);
    g.gain.setTargetAtTime(g.peak * sustain, at + attack, Math.max(.02, length * .3)); g.gain.setTargetAtTime(0, at + length, release / 3);
    return at + length + release * 2;
  }
  osc(type, f, at, end, to, cents = 0) { const o = this.ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, at); o.detune.value = cents; o.connect(to); o.start(at); o.stop(end); return o; }
  low(from, to, at, time, q, next) { const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = q; f.frequency.setValueAtTime(from, at); f.frequency.exponentialRampToValueAtTime(to, at + time); f.connect(next); return f; }
  hiss(at, type, f, q, length, gain, pan = 0, room = 0) {
    const s = this.ctx.createBufferSource(), b = this.ctx.createBiquadFilter(), g = this.out(gain, pan, this.master, room); s.buffer = this.noise; s.loop = true; b.type = type; b.frequency.value = f; b.Q.value = q;
    g.gain.setValueAtTime(gain, at); g.gain.exponentialRampToValueAtTime(.0008, at + length); s.connect(b); b.connect(g); s.start(at, Math.random() * .8); s.stop(at + length + .02);
  }

  // ---- the instruments ------------------------------------------------------------------------
  bass(at, midi, length) {
    const g = this.out(.25, 0, this.duck), end = this.shape(g, at, .008, length, .09, .6), f = this.low(1100, 260, at, .28, 5, g);
    this.osc('sawtooth', hz(midi), at, end, f); this.osc('sawtooth', hz(midi + 12), at, end, f, 7); this.osc('sine', hz(midi), at, end, g);
  }
  kick(at, gain = .95) {
    const g = this.out(gain, 0, this.master, .1); g.gain.setValueAtTime(gain, at); g.gain.exponentialRampToValueAtTime(.001, at + .42);
    const o = this.osc('sine', 150, at, at + .45, g); o.frequency.exponentialRampToValueAtTime(46, at + .11); this.hiss(at, 'lowpass', 1800, .7, .02, gain * .5);
    this.duck.gain.cancelScheduledValues(at); this.duck.gain.setValueAtTime(.55, at); this.duck.gain.linearRampToValueAtTime(1, at + .22);
  }
  snare(at, gain = .85) {      // closer to a big hand drum than to a drum kit
    const g = this.out(gain, .05, this.master, .55); g.gain.setValueAtTime(gain, at); g.gain.exponentialRampToValueAtTime(.001, at + .2);
    const o = this.osc('triangle', 240, at, at + .22, g); o.frequency.exponentialRampToValueAtTime(150, at + .1); this.hiss(at, 'bandpass', 2100, .6, .19, gain * .85, .05, .6);
  }
  tom(at, midi, pan, gain = .55) { const g = this.out(gain, pan, this.master, .45); g.gain.setValueAtTime(gain, at); g.gain.exponentialRampToValueAtTime(.001, at + .4); const o = this.osc('sine', hz(midi) * 1.7, at, at + .42, g); o.frequency.exponentialRampToValueAtTime(hz(midi), at + .09); this.hiss(at, 'lowpass', 900, .7, .04, gain * .5, pan); }
  crash(at, gain = .22) { this.hiss(at, 'highpass', 5200, .4, 2.2, gain, -.2, .5); this.hiss(at, 'bandpass', 3400, .5, 1.3, gain * .7, .3, .4); }
  pluck(at, midi, gain, pan) {
    const g = this.out(gain, pan, this.duck, .22), send = this.ctx.createGain(); send.gain.value = .5; const end = this.shape(g, at, .003, .05, .22, .5), f = this.low(3800, 500, at, .16, 3, g);
    this.osc('sawtooth', hz(midi), at, end, f, -6); this.osc('square', hz(midi), at, end, f, 6); g.connect(send); send.connect(this.echo);
  }
  strings(at, midi, length, pan) {
    const g = this.out(.1, pan, this.duck, .8), end = this.shape(g, at, .34, length, .5, .95), f = this.low(500, 2300, at, length * .8, .6, g);
    for (const cents of [-11, 4, 12]) { const o = this.osc('sawtooth', hz(midi), at, end, f, cents); const v = this.ctx.createOscillator(), d = this.ctx.createGain(); v.frequency.value = 4.6 + pan; d.gain.value = 5; v.connect(d); d.connect(o.detune); v.start(at); v.stop(end); }
  }
  horn(at, midi, length) {
    const g = this.out(.2, -.08, this.duck, .6), send = this.ctx.createGain(); send.gain.value = .22; const end = this.shape(g, at, .035, length, .16, .8), f = this.low(700, 2600, at, .12, 1.2, g);
    const v = this.ctx.createOscillator(), d = this.ctx.createGain(); v.frequency.value = 5.3; d.gain.setValueAtTime(0, at); d.gain.linearRampToValueAtTime(14, at + Math.min(.6, length)); v.connect(d); v.start(at); v.stop(end);
    for (const [type, cents, up] of [['sawtooth', -5, 0], ['sawtooth', 6, 0], ['triangle', 0, 12]]) d.connect(this.osc(type, hz(midi + up), at, end, f, cents).detune);
    g.connect(send); send.connect(this.echo);
  }

  // ---- played by the game -----------------------------------------------------------------------
  // One sixteenth note. n counts from the start of the journey, beat is in seconds, layers = channels playing,
  // rhythm = the 8 eighths the player is asked to hit ('x' = hit): the bass plays exactly that.
  step(n, at, beat, layers, rhythm) {
    const s = n % 16, bar = Math.floor(n / 16), { bass, chord } = CHORDS[bar % 8], six = beat / 4, e = s / 2;
    this.echo.delayTime.value = six * 3;
    if (s === 0 && layers > (this.layers ?? 1)) this.crash(at);
    if (s === 0) this.layers = layers;
    if (s % 2 === 0 && rhythm[e] === 'x') {
      let long = 1; while (e + long < 8 && rhythm[e + long] !== 'x') long++;
      const last = !rhythm.slice(e + 1).includes('x') && e > 0;
      this.bass(at, bass + (last ? 12 : 0), Math.min(long, 3) * six * 2 * .82);
    }
    if (layers > 1) {
      const fill = bar % 8 === 7 && s >= 8;
      if (s === 0 || s === 8 || (s === 6 && bar % 2) || (s === 11 && bar % 4 === 2)) this.kick(at, s % 8 ? .7 : .95);
      if (s === 4 || s === 12) this.snare(at);
      if (s % 2 === 0) this.hiss(at, 'highpass', 7800, .8, s % 4 ? .05 : .09, s % 4 ? .12 : .075, .3); else if (bar % 2) this.hiss(at, 'highpass', 9000, .8, .03, .04, -.3);
      if (fill && s % 2 === 0) this.tom(at, [50, 47, 43, 38][(s - 8) / 2], [-.5, -.15, .2, .5][(s - 8) / 2]);
    }
    if (layers > 2) { const a = ARP[(s + (bar % 2) * 3) % 16], up = [...chord, chord[0] + 12, chord[1] + 12]; this.pluck(at, up[a] + 12, s % 4 ? .15 : .21, Math.sin(n * .7) * .6); }
    if (layers > 3 && (s === 0 || this.fresh)) chord.concat(chord[0] - 12).forEach((m, i) => this.strings(at, m, (16 - s) * six, [-.8, -.3, .8, .4][i]));
    if (layers > 4 && s % 2 === 0) for (const [when, long, midi] of (Math.floor(bar / 8) % 2 ? ANSWER : THEME)[bar % 8]) if (when === e) this.horn(at, midi, long * six * 2 * .93);
    this.fresh = false;
  }
  // The player's own instrument: a bell that climbs the harmony of this bar, so a hit is always in tune.
  // The steady hand: a small drum on its own side, under the bell.
  pulse(at) { this.tom(at, 45, .45, .42); }
  hit(at, bar, streak) {
    const { chord } = CHORDS[((bar % 8) + 8) % 8], i = (streak - 1) % 8, midi = chord[i % 3] + 12 * (1 + Math.floor(i / 3));
    const g = this.out(.3, 0, this.master, .7), send = this.ctx.createGain(); send.gain.value = .4; g.gain.setValueAtTime(.3, at); g.gain.exponentialRampToValueAtTime(.001, at + .9);
    const c = this.osc('sine', hz(midi), at, at + .95, g), m = this.ctx.createOscillator(), d = this.ctx.createGain(); m.frequency.value = hz(midi) * 3.01; d.gain.setValueAtTime(hz(midi) * 2.2, at); d.gain.exponentialRampToValueAtTime(1, at + .35);
    m.connect(d); d.connect(c.frequency); m.start(at); m.stop(at + .95); this.osc('triangle', hz(midi - 12), at, at + .95, g); g.connect(send); send.connect(this.echo);
    this.hiss(at, 'bandpass', 1500, .5, .28, .24, 0, .6);
  }
  stop() { const now = this.ctx.currentTime; this.master.gain.setTargetAtTime(0, now, .05); setTimeout(() => this.master.disconnect(), 600); }
}
