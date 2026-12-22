import type { Outcome } from "@shared/protocol";
import { get } from "@/state/store";
let ctx: AudioContext | null = null;
export function unlockSound() { try { ctx ??= new AudioContext(); void ctx.resume(); } catch { /* no sound on this computer */ } }
function noise(ms: number, freq: number, gain: number, type: BiquadFilterType = "lowpass") {
  if (!ctx || !get().settings.sound) return;
  const n = Math.floor((ctx.sampleRate * ms) / 1000), buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 2;
  const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  src.buffer = buf; f.type = type; f.frequency.value = freq; g.gain.value = gain; src.connect(f).connect(g).connect(ctx.destination); src.start();
}
function tone(freq: number, to: number, ms: number, gain: number, delay = 0, type: OscillatorType = "sine") {
  if (!ctx || !get().settings.sound) return;
  const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + delay;
  o.type = type; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(to, t + ms / 1000);
  g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + ms / 1000); o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + ms / 1000);
}
export const sound = {
  swing: () => noise(130, 900, 0.12, "bandpass"),
  hit: (power: number) => { tone(170, 48, 170, 0.5 + power * 0.3); noise(90, 2600, 0.35); noise(220, 5200, 0.08, "highpass"); },
  block: () => { tone(120, 70, 90, 0.25); noise(60, 900, 0.25); },
  body: (power: number) => { tone(110, 42, 210, 0.55 + power * 0.3); noise(140, 700, 0.4); },
  land(o: Outcome, power: number) { if (o === "block") this.block(); else if (o === "head") this.hit(power); else if (o === "body") this.body(power); },
  bell: (n = 1) => { for (let i = 0; i < n; i++) { tone(880, 860, 900, 0.18, i * 0.28); tone(2210, 2180, 500, 0.06, i * 0.28); } },
  tick: () => tone(520, 500, 90, 0.14),
};
