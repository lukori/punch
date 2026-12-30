// The journey for two hands. The right hand keeps the same steady 4 from start to end;
// the left hand begins with one hit a bar and learns to speak over it.
// Every moment that has a hit, of either hand, is one hole.
import { Voyage } from './voyage.mjs?v=2';

export const RIGHT = 'x.x.x.x.';
export const LEFT = [
  'x.......',   // on the 1
  'x...x...',   // 1 and 3
  '..x...x.',   // 2 and 4
  'x..x....',   // the first one between the beats
  'x..x..x.',   // 3 + 3 + 2
];
const TWIN = 5;   // ms: notes this close are the same moment

export class Duo extends Voyage {
  constructor(start, tuning = {}, onEvent) { super(start, { ...tuning, barsPerLevel: tuning.duoBars ?? 8 }, onEvent); }
  levels() { return LEFT; }
  addBar(t0, pattern) {
    const from = this.notes.length;
    super.addBar(t0, pattern, 'left'); super.addBar(t0, RIGHT, 'right');
    this.notes.push(...this.notes.splice(from).sort((a, b) => a.t - b.t));
  }
  // As good as the weaker hand: one hand alone does not move on.
  share(done) { return Math.min(...['left', 'right'].map(h => super.share(done.filter(n => n.hand === h)))); }
  metronome() { return 1; }

  // hand: 'left', 'right', or nothing when the pad cannot tell. Then one hit plays every hand that is due.
  hit(t, hand) {
    const last = (this.lastHits ??= {}), key = hand ?? 'any';
    if (t - (last[key] ?? -Infinity) < this.beat / 2 * 0.6) return null;
    last[key] = t;
    const near = this.notes.slice(Math.max(0, this.next - 4), this.next + 10);
    let best = null;
    for (const n of near)
      if (!n.grade && (!hand || n.hand === hand) && Math.abs(t - n.t) <= this.tuning.good && (!best || Math.abs(t - n.t) < Math.abs(t - best.t))) best = n;
    if (!best) { this.streak = 0; this.strays++; this.onEvent({ type: 'stray', t, hand }); return null; }
    const moment = near.filter(n => Math.abs(n.t - best.t) < TWIN), second = moment.some(n => n.grade === 'hit');
    const played = hand ? [best] : moment.filter(n => !n.grade);
    for (const n of played) { n.grade = 'hit'; n.off = t - n.t; }
    const hands = played.map(n => n.hand);
    if (second) { this.onEvent({ type: 'join', off: best.off, hands, streak: this.streak }); return best; }    // the other hand already opened this hole
    this.jumps++; this.streak++; this.best = Math.max(this.best, this.streak);
    const after = this.notes.find(n => n.t > best.t + TWIN);
    this.onEvent({ type: 'jump', off: best.off, hands, streak: this.streak, until: after.t, beats: (after.t - best.t) / this.beat });
    return best;
  }
  resumed() { this.lastHits = {}; }
}

// The other rhythm for two hands, a simpler one: the hands take turns and never hit together.
// R = one (right hand), L = two (left hand). One, one, two.
export const TURNS = [
  'R.R.L...',   // one, one, two, -
  'R.R.L.L.',   // one, one, two, two
  'RRL.R.L.',   // one-one-two, one, two
  'RRL.RRL.',   // one-one-two, one-one-two
  'R.L.RRL.',   // one, two, one-one-two
];
export class Turns extends Duo {
  levels() { return TURNS; }
  above(level) { return (level + 1) % TURNS.length; }      // after the last one, around again
  addBar(t0, pattern) {
    [...pattern].forEach((c, i) => { if (c !== '.') this.notes.push({ t: t0 + i * this.beat / 2, level: this.level, hand: c === 'R' ? 'right' : 'left', off: null, grade: null }); });
  }
}
