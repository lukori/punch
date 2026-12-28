// All sounds are synthesised. Times are ms on the page's clock.
let ctx, noise, out, shift = 0;

export async function startSound() {
  if (!ctx) {
    ctx = new AudioContext({ latencyHint: 'interactive' });
    out = ctx.createDynamicsCompressor();
    out.connect(ctx.destination);
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  await ctx.resume();
  await new Promise(r => setTimeout(r, 120));
  // Match the sound clock to the page clock, including output delay where the browser knows it.
  const s = ctx.getOutputTimestamp?.();
  shift = s?.performanceTime && s.contextTime ? s.contextTime - s.performanceTime / 1000
    : ctx.currentTime - performance.now() / 1000;
}

const when = t => Math.max(ctx.currentTime, t / 1000 + shift);

function envelope(at, peak, length) {
  const g = ctx.createGain();
  g.gain.setValueAtTime(peak, at);
  g.gain.exponentialRampToValueAtTime(0.001, at + length);
  g.connect(out);
  return g;
}
function tone(at, from, to, length, peak, type = 'sine') {
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(from, at);
  o.frequency.exponentialRampToValueAtTime(to, at + length * 0.6);
  o.connect(envelope(at, peak, length));
  o.start(at); o.stop(at + length);
}
function hiss(at, frequency, length, peak, type = 'bandpass') {
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter();
  s.buffer = noise; f.type = type; f.frequency.value = frequency;
  s.connect(f).connect(envelope(at, peak, length));
  s.start(at, Math.random() * 0.5, length);
}

export const audio = () => ctx;
export { tone, hiss, when };

export const play = {
  b: t => { const a = when(t); tone(a, 150, 48, 0.32, 0.9); hiss(a, 300, 0.05, 0.5, 'lowpass'); },
  p: t => { const a = when(t); hiss(a, 1900, 0.18, 0.9); tone(a, 260, 170, 0.1, 0.4, 'triangle'); },
  tick: (t, strong) => tone(when(t), strong ? 1500 : 1050, strong ? 1400 : 1000, 0.05, strong ? 0.22 : 0.13, 'square'),
  punch: () => { const a = when(0); hiss(a, 700, 0.12, 0.9, 'lowpass'); tone(a, 110, 45, 0.2, 0.8); },
  whiff: () => hiss(when(0), 2600, 0.09, 0.15),
  hurt: () => { const a = when(0); tone(a, 190, 70, 0.22, 0.35, 'sawtooth'); },
  bell: () => { const a = when(0); for (const f of [620, 930, 1480]) tone(a, f, f * 0.995, 1.1, 0.16); },
};
