// The rules of the real fight: keep a steady beat. No drawing. Times are ms on the page's clock.
//   on the beat      -> I punch. Every 4th in a row is heavy, every 8th is a finisher.
//   one beat missed  -> the opponent gets ready (a warning).
//   two missed       -> the opponent hits me on every beat I miss.
//   back on the beat -> the first hit blocks, and from the second I punch again.
export const RULES = {
  good: 200,              // ms from the beat that still counts
  light: 0.6, heavy: 1.6, finisher: 3.6,   // damage to the opponent, who has 100
  hurt: 7,                // damage to me from each punch I take
  soloAfter: 16,          // beats in a row before the sound starts dropping out for a bar at a time
  soloBonus: 2,           // damage is multiplied by this while the sound is out
};
export const RIVALS = [{ name: 'טיק', bpm: 76 }, { name: 'טוק', bpm: 88 }, { name: 'סינקופה', bpm: 100 }];

export class Bout {
  constructor(rival, start, rules = {}, onEvent = () => {}) {
    this.rival = rival; this.rules = { ...RULES, ...rules };
    this.beat = 60000 / rival.bpm; this.start = start; this.onEvent = onEvent;
    this.next = 0;                 // first beat not decided yet
    this.decided = new Set();
    this.playerHp = this.rivalHp = 100;
    this.streak = this.best = this.missed = this.alone = 0;
    this.pressed = false;          // the opponent is attacking
    this.messy = false;            // an extra hit since the last beat
    this.solo = new Map(); this.lastHit = -Infinity; this.over = null;
  }
  timeOf(k) { return this.start + k * this.beat; }

  // In some bars there is no sound and no dots: the beat has to be carried inside.
  soloAt(k) {
    const bar = Math.floor(k / 4);
    if (!this.solo.has(bar)) this.solo.set(bar, bar % 2 === 1 && this.streak >= this.rules.soloAfter);
    return this.solo.get(bar) && this.streak > 0;
  }

  hit(t) {
    if (this.over || t - this.lastHit < 150) return;
    this.lastHit = t;
    const k = Math.round((t - this.start) / this.beat), off = t - this.timeOf(k);
    if (k < 0) return this.onEvent({ type: 'air' });
    if (Math.abs(off) > this.rules.good || this.decided.has(k)) {
      this.messy = true; this.streak = 0;
      return this.onEvent({ type: 'air', off });
    }
    this.decided.add(k); this.missed = 0;
    if (this.messy) { this.messy = false; return this.onEvent({ type: 'dodged', off }); }   // hitting non-stop gets nowhere
    this.streak++; this.best = Math.max(this.best, this.streak);
    if (this.pressed) { this.pressed = false; return this.onEvent({ type: 'block', off }); }
    const power = this.streak % 8 === 0 ? 'finisher' : this.streak % 4 === 0 ? 'heavy' : 'light', solo = this.soloAt(k);
    if (solo) this.alone++;
    this.rivalHp = Math.max(0, this.rivalHp - this.rules[power] * (solo ? this.rules.soloBonus : 1));
    this.onEvent({ type: 'punch', power, off, streak: this.streak, solo });
    if (!this.rivalHp) this.end('win');
  }

  tick(now) {
    for (; !this.over && now > this.timeOf(this.next) + this.rules.good; this.next++) {
      if (this.decided.has(this.next)) continue;
      this.streak = 0; this.missed++; this.messy = false;
      if (this.missed === 1 && !this.pressed) { this.onEvent({ type: 'warn' }); continue; }
      this.pressed = true;
      this.playerHp = Math.max(0, this.playerHp - this.rules.hurt);
      this.onEvent({ type: 'hurt' });
      if (!this.playerHp) this.end('lose');
    }
  }
  // Will the opponent strike on the coming beat, unless I hit it?
  threatens() { return this.missed > 0 || this.pressed; }
  end(result) { this.over = result; this.onEvent({ type: 'over', result }); }
}
