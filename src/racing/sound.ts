import { progress, save } from './progress';

/** Proste dźwięki tworzone w locie, bez plików. */
let context: AudioContext | null = null;
let engine: { osc: OscillatorNode; gain: GainNode } | null = null;

function audio(): AudioContext | null {
  if (progress.muted) return null;
  try {
    context ??= new AudioContext();
  } catch {
    return null;
  }
  // Przeglądarka pozwala na dźwięk dopiero po dotknięciu ekranu.
  if (context.state === 'suspended' && !document.hidden) void context.resume();
  return context;
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden) void context?.suspend();
  else if (!progress.muted) void context?.resume();
});

function tone(from: number, to: number, seconds: number, type: OscillatorType = 'square', volume = 0.12, delay = 0): void {
  const ctx = audio();
  if (!ctx) return;
  const start = ctx.currentTime + delay;
  const osc = new OscillatorNode(ctx, { type, frequency: from });
  const gain = new GainNode(ctx, { gain: volume });
  osc.frequency.setValueAtTime(from, start);
  osc.frequency.exponentialRampToValueAtTime(to, start + seconds);
  gain.gain.setValueAtTime(volume, start);
  gain.gain.exponentialRampToValueAtTime(0.001, start + seconds);
  osc.connect(gain).connect(ctx.destination);
  osc.start(start);
  osc.stop(start + seconds);
}

function noise(seconds: number, volume: number): void {
  const ctx = audio();
  if (!ctx) return;
  const buffer = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 2;
  const source = new AudioBufferSourceNode(ctx, { buffer });
  const filter = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 1400 });
  source.connect(filter).connect(new GainNode(ctx, { gain: volume })).connect(ctx.destination);
  source.start();
}

/** Krótkie drgnięcie telefonu. */
export function buzz(milliseconds: number): void {
  if (progress.vibration) navigator.vibrate?.(milliseconds);
}

export const sound = {
  beep: () => tone(440, 440, 0.18),
  go: () => tone(880, 880, 0.45),
  coin: () => {
    tone(990, 990, 0.08);
    tone(1320, 1320, 0.2, 'square', 0.12, 0.08);
  },
  pickup: () => tone(330, 990, 0.3, 'triangle', 0.3),
  jump: () => tone(220, 660, 0.3, 'sine', 0.3),
  bump: () => tone(140, 50, 0.2, 'triangle', 0.4),
  slip: () => tone(900, 300, 0.5, 'sawtooth', 0.06),
  crash: (power: number) => noise(0.35, Math.min(0.7, 0.15 + power / 1000)),
  rocket: () => {
    noise(0.5, 0.35);
    tone(260, 1100, 0.45, 'sawtooth', 0.07);
  },
  shot: () => {
    noise(0.07, 0.3);
    tone(190, 60, 0.07, 'square', 0.09);
  },
  thrust: () => {
    noise(0.9, 0.4);
    tone(110, 520, 0.8, 'sawtooth', 0.06);
  },
  ricochet: () => tone(1500 + Math.random() * 900, 600, 0.09, 'triangle', 0.08),
  rustle: () => noise(0.18, 0.25),
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, f, 0.25, 'square', 0.12, i * 0.15)),
  lose: () => [392, 330, 262].forEach((f, i) => tone(f, f, 0.3, 'triangle', 0.25, i * 0.22)),

  /** Warkot silnika: im szybciej, tym wyżej. */
  engine(speed: number): void {
    const ctx = audio();
    if (!ctx) return;
    if (!engine) {
      const osc = new OscillatorNode(ctx, { type: 'sawtooth', frequency: 50 });
      const filter = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 420 });
      const gain = new GainNode(ctx, { gain: 0 });
      osc.connect(filter).connect(gain).connect(ctx.destination);
      osc.start();
      engine = { osc, gain };
    }
    engine.osc.frequency.setTargetAtTime(48 + speed * 0.13, ctx.currentTime, 0.08);
    engine.gain.gain.setTargetAtTime(0.07, ctx.currentTime, 0.1);
  },
  stopEngine(): void {
    engine?.osc.stop();
    engine = null;
  },
  toggle(): void {
    progress.muted = !progress.muted;
    if (progress.muted) this.stopEngine();
    save();
  },
};
