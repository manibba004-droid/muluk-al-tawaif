/**
 * Zero-asset procedural tactile foley via Web Audio API.
 * Muted-safe, unlocks on first user interaction, subtle volumes.
 */
let ctx: AudioContext | null = null;
let muted = false;
let volume = 0.14;

export function setAudioMuted(value: boolean): void { muted = value; }
export function isAudioMuted(): boolean { return muted; }
export function setAudioVolume(value: number): void {
  volume = Math.max(0.08, Math.min(0.18, value));
}

function ensureContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!ctx) {
    const Ctor = window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    ctx = new Ctor();
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

function noiseBurst(duration: number, filterFreq: number, gainValue: number): void {
  const audio = ensureContext();
  if (!audio || muted) return;
  const frames = Math.max(1, Math.floor(audio.sampleRate * duration));
  const buffer = audio.createBuffer(1, frames, audio.sampleRate);
  const data = buffer.getChannelData(0);
  let seed = 1234567;
  for (let i = 0; i < frames; i++) {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    data[i] = (seed / 0x40000000 - 1) * (1 - i / frames);
  }
  const source = audio.createBufferSource();
  source.buffer = buffer;
  const filter = audio.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = filterFreq;
  filter.Q.value = 0.8;
  const gain = audio.createGain();
  gain.gain.value = gainValue * volume;
  source.connect(filter).connect(gain).connect(audio.destination);
  source.start();
}

function thud(freq: number, duration: number, gainValue: number): void {
  const audio = ensureContext();
  if (!audio || muted) return;
  const osc = audio.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(freq, audio.currentTime);
  osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq * 0.55),
    audio.currentTime + duration);
  const gain = audio.createGain();
  gain.gain.setValueAtTime(gainValue * volume, audio.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + duration);
  osc.connect(gain).connect(audio.destination);
  osc.start();
  osc.stop(audio.currentTime + duration);
}

/** Soft parchment rustle: drawers, events. */
export const playParchment = () => noiseBurst(0.28, 1800, 0.55);
/** Low wooden/brass click: selection, buttons. */
export const playClick = () => { noiseBurst(0.06, 900, 0.7); thud(180, 0.09, 0.5); };
/** Muted percussion thud: war, siege fall, major decisions. */
export const playThud = () => { thud(72, 0.5, 1.6); noiseBurst(0.18, 300, 0.5); };
