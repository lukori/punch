// Where hits come from. Every source calls onHit({ src, t, kind }):
//   t = when it happened on the page's clock, kind = 'b' | 'p' | null (null = any hit).
// A microphone source (boom / paf) can be added here without touching the game.
import { HitDetector, DEFAULTS } from './hits.mjs';

export function microbit(onHit, onStatus, query = new URLSearchParams(location.search)) {
  const params = {};
  for (const k in DEFAULTS) if (Number(query.get(k))) params[k] = Number(query.get(k));
  const detector = new HitDetector(params, h => {
    if (h.src === 'body') onHit({ src: 'microbit', t: h.at, kind: null });
  });
  let seen = -Infinity;
  // The micro:bit arrives through server.py, so only on the computer it is plugged into.
  const events = ['localhost', '127.0.0.1'].includes(location.hostname) ? new EventSource('/events') : {};
  events.onmessage = e => {
    if (e.data === '!off') { seen = -Infinity; return; }
    seen = performance.now();
    detector.line(e.data, seen);
  };
  setInterval(() => onStatus(performance.now() - seen < 1500), 300);
  return detector;
}

// hands: also listen to one key for each hand, F / J or the arrows. The space bar belongs to no hand.
const HANDS = { KeyF: 'left', ArrowLeft: 'left', KeyJ: 'right', ArrowRight: 'right' };
export function keyboard(onHit, hands = false) {
  addEventListener('keydown', e => {
    const hand = hands ? HANDS[e.code] : undefined;
    if ((e.code !== 'Space' && !hand) || e.repeat || e.target.closest?.('button, a')) return;
    e.preventDefault();
    onHit({ src: 'keyboard', t: performance.now(), kind: null, hand });
  });
}

// A finger on the screen, for phones. side: which half of the screen, for games with two hands.
export function touch(onHit) {
  addEventListener('pointerdown', e => {
    if (e.pointerType !== 'touch' || e.target.closest?.('button, a, #debug')) return;
    onHit({ src: 'touch', t: performance.now(), kind: null, hand: e.clientX < innerWidth / 2 ? 'left' : 'right' });
  });
}
