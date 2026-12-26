// made by alienGraphs | client/src/audio/SceneCompositions.ts
import { MAP_ID } from '@rpg/shared';

// ===== COMPOSITION INTERFACES =====
export interface SceneComposition {
  readonly id: number;
  readonly name: string;
  readonly bpm: number;
  readonly chords: readonly (readonly number[])[];
  readonly bassRoots: readonly number[];
  readonly pianoArp: readonly number[];
  readonly pianoStabs: readonly number[];
  readonly violinNotes: readonly number[];
  readonly padCutoffHz: number;
  readonly stabMode: boolean;
  readonly trillViolin: boolean;
}

// ===== 3 DISTINCT SCENE COMPOSITIONS =====
// Map 0: Starhaven Base — 122 BPM, D Major (uplifting twilight progressive house)
export const STARHAVEN_COMP: SceneComposition = {
  id: MAP_ID.STARHAVEN_BASE,
  name: 'Starhaven Base',
  bpm: 122,
  chords: [
    [293.66, 369.99, 440.0, 554.37], // Dmaj7
    [246.94, 293.66, 369.99, 440.0], // Bm7
    [196.0, 246.94, 293.66, 369.99], // Gmaj7
    [220.0, 277.18, 329.63, 392.0],  // A7sus/A
  ],
  bassRoots: [73.42, 61.74, 49.0, 55.0],
  pianoArp: [
    587.33, 0, 739.99, 880.0, 0, 1108.73, 880.0, 739.99,
    587.33, 659.25, 0, 739.99, 880.0, 0, 659.25, 554.37,
  ],
  pianoStabs: [1, 0, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 1, 0],
  violinNotes: [880.0, 987.77, 1108.73, 739.99],
  padCutoffHz: 1550,
  stabMode: false,
  trillViolin: false,
};

// Map 1: Nebula Outpost — 126 BPM, A Minor (driving cosmic progressive house)
export const OUTPOST_COMP: SceneComposition = {
  id: MAP_ID.NEBULA_OUTPOST,
  name: 'Nebula Outpost',
  bpm: 126,
  chords: [
    [220.0, 261.63, 329.63, 392.0],  // Am7
    [174.61, 220.0, 261.63, 329.63], // Fmaj7
    [130.81, 196.0, 261.63, 329.63], // Cmaj
    [196.0, 246.94, 293.66, 392.0],  // G
  ],
  bassRoots: [55.0, 43.65, 65.41, 49.0],
  pianoArp: [
    440.0, 523.25, 659.25, 0, 523.25, 659.25, 783.99, 0,
    659.25, 523.25, 0, 493.88, 523.25, 0, 392.0, 440.0,
  ],
  pianoStabs: [1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 0],
  violinNotes: [659.25, 783.99, 880.0, 783.99],
  padCutoffHz: 1850,
  stabMode: true,
  trillViolin: false,
};

// Map 2: Void Vault — 130 BPM, E Phrygian / Harmonic Minor (cinematic dark orchestral)
export const VAULT_COMP: SceneComposition = {
  id: MAP_ID.VOID_VAULT,
  name: 'Void Vault',
  bpm: 130,
  chords: [
    [164.81, 196.0, 246.94, 329.63], // Em
    [174.61, 220.0, 261.63, 329.63], // F (Phrygian bII)
    [164.81, 207.65, 246.94, 329.63], // E (Phrygian dominant)
    [146.83, 174.61, 220.0, 293.66], // Dm
  ],
  bassRoots: [41.2, 43.65, 41.2, 36.71],
  pianoArp: [
    164.81, 329.63, 0, 196.0, 174.61, 349.23, 0, 220.0,
    164.81, 207.65, 246.94, 0, 146.83, 220.0, 0, 155.56,
  ],
  pianoStabs: [1, 0, 1, 0, 0, 0, 1, 0, 1, 0, 0, 1, 0, 0, 1, 0],
  violinNotes: [659.25, 698.46, 622.25, 587.33],
  padCutoffHz: 1120,
  stabMode: true,
  trillViolin: true,
};

export function getSceneComposition(mapId: number): SceneComposition {
  if (mapId === MAP_ID.VOID_VAULT) return VAULT_COMP;
  if (mapId === MAP_ID.NEBULA_OUTPOST) return OUTPOST_COMP;
  return STARHAVEN_COMP;
}

// ===== ALGORITHMIC HALL REVERB IR =====
export function createHallReverbIR(ctx: AudioContext, durationSec = 2.4, decay = 2.8): AudioBuffer {
  const rate = ctx.sampleRate;
  const length = Math.max(1, Math.floor(rate * durationSec));
  const buffer = ctx.createBuffer(2, length, rate);
  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < length; i++) {
      const t = i / length;
      const env = Math.pow(1 - t, decay) * (1 - Math.exp(-i / (rate * 0.015)));
      const white = (Math.random() * 2 - 1);
      lp = lp * 0.62 + white * 0.38;
      data[i] = lp * env * 0.55;
    }
    const taps = ch === 0 ? [0.018, 0.031, 0.052, 0.079] : [0.022, 0.037, 0.061, 0.091];
    for (let k = 0; k < taps.length; k++) {
      const idx = Math.floor(taps[k]! * rate);
      if (idx < length) {
        data[idx] = (data[idx] ?? 0) + (0.28 / (k + 1));
      }
    }
  }
  return buffer;
}
