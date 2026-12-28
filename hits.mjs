// Turns raw micro:bit lines into hits. Used by the monitor page, and later by the game.
//   const d = new HitDetector({}, hit => ...);  d.line(text, performance.now());
// hit = { src: 'tilt' | 'body', side: 'left' | 'right' | null, ms, at }
//   ms = micro:bit clock (use for intervals), at = the same moment on the page's clock.
export const DEFAULTS = {
  tiltEdges: 1,     // ball movements within 15 ms needed for a hit; higher = less sensitive
  tiltQuiet: 180,   // ms the ball must be still before the next hit counts (it bounces for
                    // about 550 ms after a real hit, with pauses of up to 134 ms)
  bodyPower: 700,   // jolt needed for a hit, 1000 = 1 g; higher = less sensitive
  bodyLock: 260,    // ms after a hit in which the motion sensor is ignored (the pad shakes
                    // again 180-220 ms after a real hit)
};

const CLOCK_WINDOW = 600;   // ms

export class HitDetector {
  constructor(params = {}, onHit = () => {}, onRaw = () => {}) {
    this.params = { ...DEFAULTS, ...params };
    this.onHit = onHit;
    this.onRaw = onRaw;
    this.learned = { left: { pins: [], jolts: [] }, right: { pins: [], jolts: [] } };
    this.learning = null;
    this.reset();
  }

  reset() {
    this.prev = null;
    this.offset = 0;
    this.recent = [];
    this.lastMs = 0;
    this.lastHit = -Infinity;
    this.lastEdge = {};
  }

  // Forget what a side feels like and collect its next hits, until stopLearning().
  learn(side) {
    this.learned[side] = { pins: [], jolts: [] };
    this.learning = side;
  }
  stopLearning() { this.learning = null; }

  line(text, now) {
    const p = text.trim().split(',');
    const edge = p[0] === 'E' && p.length === 5, body = p[0] === 'A' && p.length === 5;
    if (!edge && !body) return;
    const n = p.slice(edge ? 2 : 1).map(Number);
    if (n.some(v => !Number.isFinite(v)) || p.includes('')) return;
    const ms = edge ? n[1] : n[0];
    if (ms < this.lastMs - 1000) this.reset();            // micro:bit restarted
    this.lastMs = Math.max(ms, this.lastMs);
    // The fastest recent delivery is the best clock match. Only recent: the micro:bit's clock
    // was measured running 1.2% slow, which is 11 ms of error for every second that passes.
    this.recent.push({ now, gap: now - ms });
    while (this.recent[0].now < now - CLOCK_WINDOW) this.recent.shift();
    this.offset = Math.min(...this.recent.map(r => r.gap));

    if (edge) {
      this.onRaw({ src: 'tilt', ms, pin: p[1], edges: n[2] });
      const still = ms - (this.lastEdge[p[1]] ?? -Infinity);   // each tilt sensor by itself
      this.lastEdge[p[1]] = ms;
      if (still >= this.params.tiltQuiet && n[2] >= this.params.tiltEdges) this.hit('tilt', p[1], ms);
      return;
    }
    const v = n.slice(1), prev = this.prev;
    this.prev = v;
    if (!prev) return;
    const jolt = v.map((x, i) => x - prev[i]);
    const power = Math.hypot(...jolt);
    this.onRaw({ src: 'body', ms, power });
    if (power >= this.params.bodyPower && ms - this.lastHit >= this.params.bodyLock) {
      this.lastHit = ms;
      this.hit('body', jolt, ms);
    }
  }

  hit(src, what, ms) {
    if (this.learning) this.learned[this.learning][src === 'tilt' ? 'pins' : 'jolts'].push(what);
    const side = this.learning ?? (src === 'tilt' ? this.sideOfPin(what) : this.sideOfJolt(what));
    this.onHit({ src, side, ms, at: ms + this.offset });
  }

  sideOfPin(pin) {
    const { left, right } = this.learned;
    if (!left.pins.length || !right.pins.length) return null;
    const share = s => s.pins.filter(p => p === pin).length / s.pins.length;
    const diff = share(left) - share(right);
    return Math.abs(diff) < 0.5 ? null : diff > 0 ? 'left' : 'right';
  }

  sideOfJolt(jolt) {
    const { left, right } = this.learned;
    if (!left.jolts.length || !right.jolts.length) return null;
    const match = s => s.jolts.reduce((sum, j) => sum
      + j.reduce((a, x, i) => a + x * jolt[i], 0) / (Math.hypot(...j) * Math.hypot(...jolt)), 0) / s.jolts.length;
    return match(left) > match(right) ? 'left' : 'right';
  }
}
