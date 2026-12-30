// Where hits come from. Every source calls onHit({ src, t, kind }):
//   t = when it happened on the page's clock, kind = 'b' | 'p' | null (null = any hit).
// A microphone source (boom / paf) can be added here without touching the game.
import { HitDetector, DEFAULTS } from './hits.mjs?v=3';

export function microbit(onHit, onStatus, query = new URLSearchParams(location.search)) {
  const params = {};
  for (const k in DEFAULTS) if (Number(query.get(k))) params[k] = Number(query.get(k));
  // Two micro:bits can play: A = the one on the cable, B = the other one, by radio. Each has its own detector, so both hands can hit together.
  const listen = board => new HitDetector(params, h => {
    if (h.src === 'body') return onHit({ src: 'microbit', board, t: h.at, kind: null });      // false = dropped as an echo
  });
  const detector = listen('A'), other = listen('B');
  other.params = detector.params;
  let seen = -Infinity;
  const heard = text => {
    const now = performance.now();
    if (/^[AE],/.test(text)) seen = now;
    if (text.startsWith('B,')) other.line('A' + text.slice(1), now); else detector.line(text, now);
  };
  // On the computer that runs server.py the micro:bit arrives through it. On the site, the browser reads the cable itself.
  if (['localhost', '127.0.0.1'].includes(location.hostname)) {
    new EventSource('/events').onmessage = e => { if (e.data === '!off') seen = -Infinity; else heard(e.data); };
  } else if (navigator.serial) cable(heard, () => { seen = -Infinity; });
  setInterval(() => onStatus(performance.now() - seen < 1500), 300);
  return detector;
}

// The connect button, under the play button. Only browsers that can read a USB cable get it (Chrome and Edge on a computer).
function cable(heard, gone) {
  const button = document.createElement('button');
  // The micro:bit face. Its look tells the state, the words are in the tooltip: outline = not connected, blinking = connecting, full = connected, red = a problem.
  button.innerHTML = '<svg viewBox="0 0 76 44" width="38" height="22" aria-hidden="true"><rect x="5" y="5" width="66" height="34" rx="17"/><circle cx="25" cy="22" r="5.5"/><circle cx="51" cy="22" r="5.5"/></svg>';
  const say = (text, state) => { button.title = text; button.setAttribute('aria-label', text); button.dataset.state = state; };
  button.id = 'cable'; (document.querySelector('#panel') ?? document.body).append(button);
  const idle = 'חיבור מיקרוביט'; say(idle, 'off');
  let port = null;
  async function open(p) {
    if (port) return;
    port = p; button.disabled = true; say('מתחבר…', 'wait');
    let lines = 0, problem = 'החיבור תפוס, לנסות שוב';       // usually another program holds the cable, such as server.py
    const quiet = setTimeout(() => { if (!lines) say('אין נתונים מהמיקרוביט', 'problem'); }, 3000);      // connected, but not running microbit/main.py
    try {
      await p.open({ baudRate: 115200 }); problem = idle;
      const reader = p.readable.getReader(), decoder = new TextDecoder();
      for (let rest = ''; ;) {
        const { value, done } = await reader.read();
        if (done) break;
        const parts = (rest + decoder.decode(value, { stream: true })).split('\n'); rest = parts.pop().slice(-200);
        for (const line of parts) { if (/^[AE],/.test(line) && !lines++) say('המיקרוביט מחובר', 'on'); heard(line.trim()); }
      }
    } catch { /* busy, or unplugged */ }
    clearTimeout(quiet); gone(); port = null; button.disabled = false; say(problem, problem === idle ? 'off' : 'problem');
    p.close().catch(() => {});
  }
  button.onclick = async () => {
    button.blur();
    try { open(await navigator.serial.requestPort({ filters: [{ usbVendorId: 0x0d28 }] })); } catch { /* the choice was cancelled */ }
  };
  // A micro:bit that was allowed once connects by itself, also when the cable is plugged back in.
  navigator.serial.getPorts().then(list => { if (list[0]) open(list[0]); });
  navigator.serial.addEventListener('connect', e => open(e.target));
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
