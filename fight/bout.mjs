// The rules of the real fight, counted in bars. No drawing. Times are ms on the page's clock.
//
// The line on screen is a help that goes away as the rhythm moves inside:
//   learn bars   the line is fully there
//   fade bars    it fades out little by little
//   alone bars   it is gone
//   then the rival shows a new rhythm for one bar, and the line is back.
// Only clean bars count. A miss brings the line back faintly, two in a row bring it back fully.
//
// Blows: the last hit of a clean bar is heavy, and of every second clean bar in a row a finisher.
// One note missed: the rival strikes and I block it. Two in a row: his blows land.
export const RULES = {
  good: 200,                      // ms from the beat that still counts
  learn: 8, fade: 4, alone: 4,    // clean bars in each stage
  lights: 0.6, heavy: 0.7, finisher: 1.7,   // damage, out of 100. lights = all the light blows of a bar together
  fadeBonus: 1.5, aloneBonus: 2,  // damage is multiplied while the line fades / is gone
  hurt: 7,                        // damage to me from each blow I take
  heal: 1.5,                      // what I get back for a clean bar
};
// x = hit, eight eighths in a bar. Every fight opens with the plain 4.
export const RIVALS = [
  { name: 'טיק', bpm: 76, rhythms: ['x.x.x.x.', 'x.x.x...', 'x...x.x.'] },
  { name: 'טוק', bpm: 88, rhythms: ['x.x.x.x.', 'x.xxx...', 'x.x...x.'] },
  { name: 'סינקופה', bpm: 100, rhythms: ['x.x.x.x.', 'x..x..x.', 'x..x.x..'] },
];

export class Bout {
  constructor(rival, start, rules = {}, onEvent = () => {}) {
    this.rival = rival; this.rules = { ...RULES, ...rules };
    this.beat = 60000 / rival.bpm; this.start = start; this.onEvent = onEvent;
    this.bars = [];                // { show, pattern, clean }. show = the rival demonstrates, I only listen
    this.notes = []; this.shows = [];
    this.next = 0;                 // first note not decided yet
    this.graded = 0;               // bars already summed up
    this.rhythm = 0; this.progress = 0;       // clean bars on this rhythm
    this.playerHp = this.rivalHp = 100;
    this.streak = this.best = this.missed = this.alone = this.run = 0;     // run = clean bars in a row
    this.messy = false;            // an extra hit since the last note
    this.lastHit = -Infinity; this.over = null;
    this.write(); this.write();
  }
  get total() { return this.rules.learn + this.rules.fade + this.rules.alone; }
  barAt(t) { return Math.floor((t - this.start) / this.beat / 4); }

  write(show = false) {
    const bar = this.bars.length, pattern = this.rival.rhythms[this.rhythm % this.rival.rhythms.length], t0 = this.start + bar * this.beat * 4;
    this.bars.push({ show, pattern, clean: true });
    const steps = [...pattern].flatMap((c, i) => c === 'x' ? [i] : []);
    steps.forEach((s, i) => (show ? this.shows : this.notes).push({ t: t0 + s * this.beat / 2, bar, i, last: i === steps.length - 1, of: steps.length, grade: null }));
  }

  // How visible the line is, 1..0. It fades smoothly inside a bar too.
  line(now) {
    const bar = this.bars[this.barAt(now)], { learn, fade } = this.rules;
    if (!bar || bar.show || this.barAt(now) < 0) return 1;
    // The last bar alone: the line rises during its final beat, bringing the new rhythm.
    if (bar.gone) return Math.max(0, (now - this.start) / this.beat - this.barAt(now) * 4 - 3);
    const inside = bar.clean && this.barAt(now) === this.graded ? (now - this.start) / this.beat / 4 % 1 : 0;
    return Math.max(0, Math.min(1, 1 - (this.progress + inside - learn) / fade));
  }

  hit(t) {
    if (this.over || t - this.lastHit < 150) return;
    this.lastHit = t;
    let note = null;
    for (const n of this.notes.slice(Math.max(0, this.next - 2), this.next + 4))
      if (!n.grade && Math.abs(t - n.t) <= this.rules.good && (!note || Math.abs(t - n.t) < Math.abs(t - note.t))) note = n;
    const bar = this.bars[this.barAt(t)];
    if (!note) {
      if (!bar || bar.show) return this.onEvent({ type: 'air', free: true });          // trying the new rhythm along with him costs nothing
      this.messy = true; this.streak = 0; bar.clean = false;
      return this.onEvent({ type: 'air' });
    }
    const off = t - note.t, mine = this.bars[note.bar];
    note.grade = 'hit'; this.missed = 0;
    if (this.messy) { this.messy = false; mine.clean = false; return this.onEvent({ type: 'dodged', off }); }   // hitting non-stop gets nowhere
    this.streak++; this.best = Math.max(this.best, this.streak);
    const power = !note.last || !mine.clean ? 'light' : this.run % 2 ? 'finisher' : 'heavy', line = this.line(note.t);
    if (line === 0) this.alone++;
    const damage = power === 'light' ? this.rules.lights / Math.max(1, note.of - 1) : this.rules[power];
    this.rivalHp = Math.max(0, this.rivalHp - damage * (line === 0 ? this.rules.aloneBonus : line < 1 ? this.rules.fadeBonus : 1));
    // count = the place in the choreography of 16: four bars of four, the last blow of a bar is always the 4th.
    this.onEvent({ type: 'punch', power, off, streak: this.streak, line, count: this.countOf(note) });
    if (!this.rivalHp) this.end('win');
  }

  countOf(note) { return (this.run + (note.bar > this.graded && this.bars[this.graded].clean ? 1 : 0)) % 4 * 4 + (note.last ? 4 : note.i % 3 + 1); }
  // The blow that comes next, for the picture only: the fighter loads up before it. much is 0 when the line is gone,
  // so his body never gives the rhythm away.
  coming(now) {
    const i = this.notes.findIndex((n, k) => k >= this.next && !n.grade), note = this.notes[i]; if (!note || this.over) return null;
    const last = this.notes[i - 1], room = Math.min(320, last ? (note.t - last.t) * .75 : 320), u = Math.max(0, Math.min(1, 1 - (note.t - now) / room));
    return { count: this.countOf(note), light: !note.last || !this.bars[note.bar].clean, much: u * u * (3 - 2 * u) * this.line(note.t) };
  }

  tick(now) {
    for (; !this.over && this.next < this.notes.length; this.next++) {
      const n = this.notes[this.next];
      if (n.grade) continue;
      if (now <= n.t + this.rules.good) break;
      n.grade = 'miss'; this.streak = 0; this.missed++; this.messy = false; this.bars[n.bar].clean = this.bars[n.bar].gone = false;
      const { learn, fade } = this.rules;
      if (this.progress >= learn) this.progress = this.missed > 1 ? learn : Math.max(learn, Math.min(this.progress, learn + fade) - Math.ceil(fade / 2));
      if (this.missed === 1) { this.onEvent({ type: 'block' }); continue; }
      this.playerHp = Math.max(0, this.playerHp - this.rules.hurt);
      this.onEvent({ type: 'hurt' });
      if (!this.playerHp) this.end('lose');
    }
    // A bar is summed up as soon as it ends, and the one after next is written then.
    while (!this.over && this.graded < this.barAt(now)) {
      const bar = this.bars[this.graded++];
      if (!bar.show) {
        if (bar.clean) { this.progress++; this.run++; this.playerHp = Math.min(100, this.playerHp + this.rules.heal); } else this.run = 0;
        this.onEvent({ type: 'bar', clean: bar.clean, progress: this.progress });
      }
      const playing = this.bars[this.graded];
      if (!playing.show && this.progress >= this.total - 1) { this.rhythm++; this.progress = -1; playing.gone = true; this.write(true); }     // -1: the bar now playing is still the old rhythm
      else this.write();
    }
  }
  // After a pause: the bar that was interrupted is played again from its first beat, at `at`.
  rewind(now, at) {
    const b = Math.max(0, this.barAt(now)), by = at - this.start - b * this.beat * 4;
    this.start += by; this.lastHit = -Infinity; this.messy = false; this.missed = 0; this.bars[b].clean = true;
    for (const n of [...this.notes, ...this.shows]) { n.t += by; if (n.bar === b) n.grade = null; }
    const first = this.notes.findIndex(n => n.bar >= b); this.next = first < 0 ? this.notes.length : first;
    return b;
  }
  // The opponent has the upper hand until I am back on the beat.
  threatens() { return this.missed > 0; }
  end(result) { this.over = result; this.onEvent({ type: 'over', result }); }
}
