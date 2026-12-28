// Training before the fight: the master plays one bar, the player gives it back.
// The order teaches the one thing the fight needs: a steady 4 that goes on through silence.
import { Fight } from '../rhythm.mjs';

export const LESSON = [
  { pattern: 'b.b.b.b.', say: 'ארבע מכות שוות' },
  { pattern: 'b.b.b.b.', say: 'שוב, אותו דבר' },
  { pattern: 'b.b.b...', say: 'שלוש, והרביעית שקטה' },
  { pattern: 'b...b...', say: 'מכה, שקט, מכה, שקט' },
  { pattern: 'b.b.b...', say: 'השקט הוא חלק מהקצב' },
  { pattern: 'b.b.b.b.', say: 'ארבע מכות שוות, בפעם האחרונה' },
];

export class Lesson extends Fight {
  constructor(bpm, start, { rules, onEvent }) {
    super({ name: '', bpm, patterns: LESSON.map(l => l.pattern) }, start,
      { rules: { ...rules, damage: 0, penalty: 0, counter: 0 }, onEvent });
  }
  round(k) {
    while (this.rounds.length <= k) {
      const i = this.rounds.length, pattern = LESSON[Math.min(i, LESSON.length - 1)].pattern, answer = this.start + (2 * i + 1) * this.bar;
      this.rounds.push({ pattern, answer, extras: 0, notes: [...pattern].flatMap((kind, step) =>
        kind === '.' ? [] : [{ kind, step, t: answer + step * this.beat / 2, off: null, grade: null }]) });
    }
    return this.rounds[k];
  }
  get endsAt() { return this.start + LESSON.length * 2 * this.bar; }
}
