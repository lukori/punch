// The rhythm of the journey, with no drawing. All times are ms on the page's clock.
// A bar is 8 eighth notes, x = hit. Every hit on time is one jump through a black hole.
export const TUNING = {
  bpm: 84,
  good: 200,       // ms from the exact moment that still opens the hole
  barsPerLevel: 4, // the same rhythm repeats this many bars before it can change
  quietAfter: 16,  // jumps in a row before the metronome starts to fade
};
export const RHYTHMS = [
  'x.x.x.x.',   // 1 2 3 4
  'x.x.x...',   // 1 2 3 -
  'x...x...',   // 1 - 3 -      long flights
  'x.x...x.',   // 1 2 - 4
  'x.xxx...',   // 1 2 and 3 -
  'x..x..x.',   // 3 + 3 + 2, the rhythm under much dance music
];

export class Voyage {
  constructor(start, tuning = {}, onEvent = () => {}) {
    this.tuning = { ...TUNING, ...tuning };
    this.beat = 60000 / this.tuning.bpm;
    this.start = start;
    this.onEvent = onEvent;
    this.notes = [];          // { t, level, off, grade }
    this.bars = 0;            // bars written so far
    this.level = 0; this.rhythms = this.levels();
    this.next = 0;            // first note not yet decided
    this.streak = this.best = this.jumps = 0;
    this.strays = 0;          // hits on nothing since the last grading
    this.lastHit = -Infinity;
    this.write(2);
  }

  levels() { return RHYTHMS; }
  above(level) { return Math.min(this.rhythms.length - 1, level + 1); }     // where a good player goes next

  // Two bars are always known ahead, so the dots and the holes can be shown early.
  write(until) {
    for (; this.bars < until; this.bars++) {
      if (this.bars && this.bars % this.tuning.barsPerLevel === 0) this.grade();
      const t0 = this.start + this.bars * this.beat * 4;
      this.addBar(t0, this.rhythms[this.level]);
    }
  }
  addBar(t0, pattern, hand) {
    [...pattern].forEach((c, i) => { if (c === 'x') this.notes.push({ t: t0 + i * this.beat / 2, level: this.level, hand, off: null, grade: null }); });
  }
  share(done) { return done.filter(n => n.grade === 'hit').length / (done.length + this.strays); }
  grade() {
    const done = this.notes.slice(this.gradedFrom ?? 0, this.next);
    this.gradedFrom = this.next;
    if (!done.length) return;
    const share = this.share(done);
    this.strays = 0;
    const level = share >= 0.75 ? this.above(this.level) : share < 0.4 ? Math.max(0, this.level - 1) : this.level;
    if (level !== this.level) { this.level = level; this.onEvent({ type: 'level', level, share }); }
  }

  hit(t) {
    if (t - this.lastHit < this.beat / 2 * 0.6) return null;   // the pad still shaking
    this.lastHit = t;
    let best = null;
    for (const n of this.notes.slice(Math.max(0, this.next - 2), this.next + 4))
      if (!n.grade && Math.abs(t - n.t) <= this.tuning.good && (!best || Math.abs(t - n.t) < Math.abs(t - best.t))) best = n;
    if (!best) { this.streak = 0; this.strays++; this.onEvent({ type: 'stray', t }); return null; }
    best.grade = 'hit'; best.off = t - best.t;
    this.jumps++; this.streak++; this.best = Math.max(this.best, this.streak);
    const after = this.notes[this.notes.indexOf(best) + 1];
    this.onEvent({ type: 'jump', off: best.off, streak: this.streak, until: after.t, beats: (after.t - best.t) / this.beat });
    return best;
  }

  tick(now) {
    this.write(Math.floor((now - this.start) / (this.beat * 4)) + 3);
    for (; this.next < this.notes.length; this.next++) {
      const n = this.notes[this.next];
      if (n.grade) continue;
      if (now <= n.t + this.tuning.good) break;
      n.grade = 'miss'; this.streak = 0;
      this.onEvent({ type: 'miss' });
    }
  }

  // The notes still to come, soonest first.
  upcoming() { return this.notes.slice(this.next).filter(n => !n.grade); }
  // 1 = full metronome, 0 = silent: the rhythm is only in the player's head.
  metronome() { return Math.max(0, Math.min(1, 1 - (this.streak - this.tuning.quietAfter) / 8)); }
}
