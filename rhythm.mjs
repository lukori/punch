// The rules of a fight, with no sound or drawing. All times are ms on the page's clock.
// Each round is two bars: the opponent plays a pattern (call), then the player repeats it (answer).
// A pattern is 8 eighth notes: b = boom, p = paf, . = silence.
export const RULES = {
  perfect: 90,       // ms from the exact moment that still counts as perfect
  good: 200,         // ms that still counts as a hit
  damage: 9,         // taken by the opponent for a perfect bar
  penalty: 7,        // taken by the player for a completely missed bar
  counter: 2,        // taken by the player for a hit where there is no note
  helpBonus: 0.25,   // extra damage for each help that has been removed
  tempo: 1,          // speed of everything, 0.8 = 20% slower
};

export const OPPONENTS = [
  { name: 'טיק', bpm: 66, patterns: ['b.b.p...', 'b...p...', 'b.p.b.p.', 'b.b.b.p.'] },
  { name: 'טוק', bpm: 76, patterns: ['b.b.p...', 'b.bbp...', 'b.b.pp..', 'bbb.p...'] },
  { name: 'סינקופה', bpm: 86, patterns: ['b.bbp...', 'b..bp...', 'bb.bp...', 'b..b.bp.'] },
];

// How much the player is helped while answering.
export const HELP = { heart: 0, beat: 1, full: 2 };

export class Fight {
  constructor(opponent, start, { rules = {}, random = Math.random, onEvent = () => {} } = {}) {
    this.opponent = opponent;
    this.rules = { ...RULES, ...rules };
    this.beat = 60000 / (opponent.bpm * this.rules.tempo);
    this.bar = this.beat * 4;
    this.start = start;
    this.random = random;
    this.onEvent = onEvent;
    this.rounds = [];
    this.playerHp = this.opponentHp = 100;
    this.help = HELP.full;
    this.streak = 0;
    this.lastHit = -Infinity;
    this.scored = 0;       // rounds already summed up
    this.over = null;      // 'win' | 'lose'
  }

  round(k) {
    while (this.rounds.length <= k) {
      const i = this.rounds.length, before = this.rounds[i - 1]?.pattern;
      const choices = this.opponent.patterns.filter(p => p !== before);
      const pattern = i ? choices[Math.floor(this.random() * choices.length)] : this.opponent.patterns[0];
      const answer = this.start + (2 * i + 1) * this.bar;
      const notes = [...pattern].flatMap((kind, step) =>
        kind === '.' ? [] : [{ kind, step, t: answer + step * this.beat / 2, off: null, grade: null }]);
      this.rounds.push({ pattern, notes, answer, extras: 0 });
    }
    return this.rounds[k];
  }

  // Where we are: which round, whose turn, and how far into the bar (0..1).
  at(now) {
    const bars = (now - this.start) / this.bar;
    const bar = Math.max(0, Math.floor(bars));
    return { k: bar >> 1, phase: bars < 0 ? 'count' : bar % 2 ? 'answer' : 'call', pos: bars - Math.floor(bars) };
  }

  hit(t) {
    if (this.over) return null;
    // Too soon to be a separate note: the pad is still shaking from the last hit.
    if (t - this.lastHit < this.beat / 2 * 0.65) return null;
    const { k, phase } = this.at(t);
    let best = null;
    for (const r of [this.round(k), this.rounds[k - 1]]) for (const n of r?.notes ?? [])
      if (!n.grade && Math.abs(t - n.t) <= this.rules.good && (!best || Math.abs(t - n.t) < Math.abs(t - best.t))) best = n;
    if (!best) {
      if (phase !== 'answer') return null;
      this.lastHit = t;
      this.round(k).extras++;
      this.playerHp = Math.max(0, this.playerHp - this.rules.counter);
      this.emit({ type: 'extra', t });
      if (this.playerHp <= 0) this.end('lose');
      return null;
    }
    this.lastHit = t;
    best.off = t - best.t;
    best.grade = Math.abs(best.off) <= this.rules.perfect ? 'perfect' : 'good';
    const notes = this.rounds.find(r => r.notes.includes(best)).notes.length;
    const bonus = 1 + (HELP.full - this.help) * this.rules.helpBonus;
    this.opponentHp = Math.max(0, this.opponentHp
      - this.rules.damage / notes * (best.grade === 'perfect' ? 1 : 0.6) * bonus);
    this.emit({ type: 'hit', note: best, grade: best.grade, off: best.off });
    if (this.opponentHp <= 0) this.end('win');
    return best;
  }

  tick(now) {
    const last = this.at(now).k;
    for (let k = this.scored; k <= last && !this.over; k++) {
      const r = this.round(k);
      for (const n of r.notes) if (!n.grade && now > n.t + this.rules.good) {
        n.grade = 'miss';
        this.playerHp = Math.max(0, this.playerHp - this.rules.penalty / r.notes.length);
        this.emit({ type: 'miss', note: n });
        if (this.playerHp <= 0) return this.end('lose');
      }
      if (now > r.answer + this.bar + this.rules.good) { this.scored = k + 1; this.score(r); }
    }
  }

  // Remove a help after two clean rounds in a row; give one back after a weak round.
  score(r) {
    const hits = r.notes.filter(n => n.off !== null);
    const accuracy = Math.max(0, hits.length - r.extras) / r.notes.length;
    const drift = hits.length ? hits.reduce((s, n) => s + n.off, 0) / hits.length : null;
    const before = this.help;
    this.streak = accuracy === 1 ? this.streak + 1 : 0;
    if (this.streak >= 2 && this.help > HELP.heart) { this.help--; this.streak = 0; }
    else if (accuracy < 0.7 && this.help < HELP.full) this.help++;
    this.emit({ type: 'round', accuracy, drift, help: this.help, changed: this.help - before });
  }

  end(result) {
    this.over = result;
    this.emit({ type: 'over', result });
  }

  emit(e) { this.onEvent(e); return e; }
}

// Warm-up: how late this player's hits arrive compared to the beats they were aiming at.
// Covers headphone delay, sensor delay and habit. Returns null if there were too few steady hits.
export function measureOffset(hits, beats) {
  const gap = beats[1] - beats[0];
  const offs = beats.map(b => hits.map(h => h - b).filter(d => Math.abs(d) < gap / 2)
    .sort((x, y) => Math.abs(x) - Math.abs(y))[0]).filter(d => d !== undefined).sort((a, b) => a - b);
  if (offs.length < Math.ceil(beats.length * 0.6)) return null;
  const mid = offs[offs.length >> 1];
  const near = offs.filter(d => Math.abs(d - mid) < 120).length;
  return near < offs.length * 0.6 ? null : Math.round(mid);
}
