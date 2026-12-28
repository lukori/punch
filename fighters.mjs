// Two fighters drawn from joints. Units: a fighter is about 200 high, feet at y = 0, facing right.
const POSES = {
  //        hip        chest       head       rear fist   lead fist   rear foot  lead foot
  guard: [[-6, -88], [2, -142], [10, -176], [26, -146], [46, -152], [-36, 0], [32, 0]],
  jab:   [[8, -86], [24, -138], [32, -172], [34, -148], [118, -150], [-38, 0], [42, 0]],
  cross: [[14, -84], [32, -134], [38, -168], [124, -166], [48, -140], [-34, 0], [40, 0]],
  body:  [[12, -76], [32, -122], [42, -155], [116, -106], [52, -134], [-38, 0], [44, 0]],
  air:   [[-2, -87], [10, -140], [18, -174], [22, -148], [84, -150], [-36, 0], [36, 0]],   // a punch that does not reach
  block: [[-10, -84], [-6, -134], [-2, -164], [20, -162], [28, -178], [-38, 0], [30, 0]],
  hurt:  [[-16, -86], [-32, -136], [-50, -164], [-6, -112], [12, -118], [-46, 0], [26, 0]],
  win:   [[0, -90], [0, -146], [4, -180], [-34, -216], [38, -218], [-26, 0], [26, 0]],
  down:  [[-50, -14], [-104, -16], [-142, -16], [-92, -8], [-60, -6], [40, -6], [54, -8]],
};
const HOLD = { jab: 170, cross: 170, body: 170, air: 150, block: 160, hurt: 200 };

export class Fighter {
  constructor(color, trim) {
    this.color = color; this.trim = trim;
    this.joints = POSES.guard.map(p => [...p]);
    this.pose = 'guard'; this.until = 0; this.swing = 0;
  }
  act(pose, now) { this.pose = pose; this.until = HOLD[pose] ? now + HOLD[pose] : Infinity; }
  // Alternates arms; a boom goes to the body, a paf to the head.
  punch(kind, now) { this.act(this.swing++ % 2 ? (kind === 'b' ? 'body' : 'cross') : (kind === 'b' ? 'body' : 'jab'), now); }

  // Jump straight to the end of the current move, so a hit lands the instant it is felt.
  snap() { this.joints = POSES[this.pose].map(p => [...p]); }

  update(now, dt, bounce) {
    if (now > this.until) { this.pose = 'guard'; this.until = Infinity; }
    const fast = this.pose === 'guard' ? 0.012 : this.pose === 'down' ? 0.007 : 0.045;
    const k = 1 - Math.exp(-dt * fast);
    POSES[this.pose].forEach((p, i) => {
      const dip = this.pose === 'guard' && i < 5 ? bounce * 7 : 0;
      this.joints[i][0] += (p[0] - this.joints[i][0]) * k;
      this.joints[i][1] += (p[1] + dip - this.joints[i][1]) * k;
    });
  }

  draw(g, x, ground, scale, facing) {
    const [hip, chest, head, rearFist, leadFist, rearFoot, leadFoot] = this.joints;
    g.save();
    g.translate(x, ground); g.scale(scale * facing, scale);
    g.lineCap = g.lineJoin = 'round';
    const limb = (a, b, reach, bend, width, color) => {
      const dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy) || 1;
      const lift = Math.sqrt(Math.max(0, reach * reach - d * d / 4)) * bend;
      g.strokeStyle = color; g.lineWidth = width;
      g.beginPath(); g.moveTo(...a);
      g.lineTo((a[0] + b[0]) / 2 - dy / d * lift, (a[1] + b[1]) / 2 + dx / d * lift);
      g.lineTo(...b); g.stroke();
    };
    const dot = (p, r, color) => { g.fillStyle = color; g.beginPath(); g.arc(p[0], p[1], r, 0, 7); g.fill(); };
    const shoulder = [chest[0], chest[1] + 4];
    limb(shoulder, rearFist, 50, 1, 15, this.color); dot(rearFist, 14, this.trim);
    limb(hip, rearFoot, 48, -1, 20, this.color);
    limb(hip, leadFoot, 48, -1, 20, this.color);
    g.strokeStyle = this.color; g.lineWidth = 38;
    g.beginPath(); g.moveTo(...hip); g.lineTo(...chest); g.stroke();
    g.strokeStyle = this.trim; g.lineWidth = 9;                        // belt
    g.beginPath(); g.moveTo(hip[0] - 15, hip[1] - 4); g.lineTo(hip[0] + 15, hip[1] - 4); g.stroke();
    dot(head, 19, this.color);
    g.strokeStyle = this.trim; g.lineWidth = 7;                        // headband
    g.beginPath(); g.moveTo(head[0] - 17, head[1] - 5); g.lineTo(head[0] + 17, head[1] - 5);
    g.moveTo(head[0] - 17, head[1] - 5); g.lineTo(head[0] - 34, head[1] + 3); g.stroke();
    limb(shoulder, leadFist, 50, 1, 15, this.color); dot(leadFist, 14, this.trim);
    g.restore();
  }
}
