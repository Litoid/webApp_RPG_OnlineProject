// made by alienGraphs | client/src/audio/StudioMusicEngine.ts
import { MAP_ID } from '@rpg/shared';
import {
  STARHAVEN_COMP,
  createHallReverbIR,
  getSceneComposition,
  type SceneComposition,
} from './SceneCompositions.js';

export { createHallReverbIR };

interface TrackBus {
  readonly dry: GainNode;
  readonly duck: GainNode;
  readonly reverbSend: GainNode;
  readonly padFilter: BiquadFilterNode;
}

const MAX_MUSIC_VOICES = 28;
const STEP_COUNT_16TH = 16;

// ===== STUDIO MUSIC ENGINE =====
export class StudioMusicEngine {
  private readonly ctx: AudioContext;
  private readonly masterOut: GainNode;
  private readonly reverb: ConvolverNode;
  private readonly reverbGain: GainNode;
  private readonly noiseBuffer: AudioBuffer;
  private readonly bus: TrackBus;

  private currentMapId: number = MAP_ID.STARHAVEN_BASE;
  private activeComp: SceneComposition = STARHAVEN_COMP;
  private timerId: number | null = null;
  private step = 0;
  private bar = 0;
  private voices = 0;
  private musicVolume = 0.22;
  private muted = false;
  private running = false;

  constructor(ctx: AudioContext, destination: AudioNode) {
    this.ctx = ctx;
    this.masterOut = ctx.createGain();
    this.masterOut.gain.value = this.musicVolume;
    this.masterOut.connect(destination);

    this.reverb = ctx.createConvolver();
    this.reverb.buffer = createHallReverbIR(ctx, 2.3, 2.7);
    this.reverbGain = ctx.createGain();
    this.reverbGain.gain.value = 0.42;
    this.reverb.connect(this.reverbGain);
    this.reverbGain.connect(this.masterOut);

    const dry = ctx.createGain();
    dry.gain.value = 0.92;
    dry.connect(this.masterOut);

    const duck = ctx.createGain();
    duck.gain.value = 1.0;
    duck.connect(dry);

    const reverbSend = ctx.createGain();
    reverbSend.gain.value = 0.55;
    reverbSend.connect(this.reverb);
    duck.connect(reverbSend);

    const padFilter = ctx.createBiquadFilter();
    padFilter.type = 'lowpass';
    padFilter.frequency.value = STARHAVEN_COMP.padCutoffHz;
    padFilter.Q.value = 0.9;
    padFilter.connect(duck);

    this.bus = { dry, duck, reverbSend, padFilter };
    this.noiseBuffer = this.buildNoiseBuffer();
  }

  getReverbNode(): ConvolverNode {
    return this.reverb;
  }

  getNoiseBuffer(): AudioBuffer {
    return this.noiseBuffer;
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.scheduleLoop();
  }

  stop(): void {
    this.running = false;
    if (this.timerId !== null) {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    this.masterOut.gain.setTargetAtTime(muted ? 0 : this.musicVolume, this.ctx.currentTime, 0.08);
  }

  setSceneTrack(mapId: number): void {
    if (this.currentMapId === mapId) return;
    this.currentMapId = mapId;
    const nextComp = getSceneComposition(mapId);
    const now = this.ctx.currentTime;
    // Smooth crossfade dip -> switch composition -> swell back in
    this.masterOut.gain.cancelScheduledValues(now);
    this.masterOut.gain.setValueAtTime(this.masterOut.gain.value, now);
    this.masterOut.gain.linearRampToValueAtTime(0.001, now + 0.35);
    window.setTimeout(() => {
      this.activeComp = nextComp;
      this.step = 0;
      this.bar = 0;
      this.bus.padFilter.frequency.setTargetAtTime(nextComp.padCutoffHz, this.ctx.currentTime, 0.25);
      if (this.running) {
        if (this.timerId !== null) {
          window.clearInterval(this.timerId);
          this.timerId = null;
        }
        this.scheduleLoop();
      }
      if (!this.muted) {
        const t = this.ctx.currentTime;
        this.masterOut.gain.cancelScheduledValues(t);
        this.masterOut.gain.setValueAtTime(0.001, t);
        this.masterOut.gain.linearRampToValueAtTime(this.musicVolume, t + 0.55);
      }
    }, 360);
  }

  private buildNoiseBuffer(): AudioBuffer {
    const len = Math.floor(this.ctx.sampleRate * 0.5);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      ch[i] = Math.random() * 2 - 1;
    }
    return buf;
  }

  private trackOsc(osc: OscillatorNode | AudioBufferSourceNode, nodes: AudioNode[]): boolean {
    if (this.voices >= MAX_MUSIC_VOICES) return false;
    this.voices += 1;
    osc.onended = () => {
      this.voices = Math.max(0, this.voices - 1);
      for (let i = 0; i < nodes.length; i++) {
        try { nodes[i]!.disconnect(); } catch { /* noop */ }
      }
    };
    return true;
  }

  private scheduleLoop(): void {
    const stepMs = (60 / this.activeComp.bpm / 4) * 1000;
    this.timerId = window.setInterval(() => {
      if (this.muted || this.ctx.state !== 'running') return;
      const now = this.ctx.currentTime;
      const stepSec = stepMs / 1000;
      const comp = this.activeComp;
      const s = this.step % STEP_COUNT_16TH;
      const chordIdx = this.bar % comp.chords.length;
      const chord = comp.chords[chordIdx]!;

      // 4-on-the-floor 909 Kick + sidechain duck
      if (s % 4 === 0) {
        this.playKick(now, comp.id === MAP_ID.VOID_VAULT ? 0.52 : 0.44);
        this.bus.duck.gain.cancelScheduledValues(now);
        this.bus.duck.gain.setValueAtTime(0.38, now);
        this.bus.duck.gain.linearRampToValueAtTime(1.0, now + stepSec * 2.4);
      }
      // Crisp stereo Clap / Snare on beats 2 & 4
      if (s === 4 || s === 12) {
        this.playClap(now, comp.id === MAP_ID.STARHAVEN_BASE ? 0.16 : 0.22);
      }
      // Offbeat & 16th hi-hats
      if (s % 4 === 2) {
        this.playHat(now, 0.14, 0.085);
      } else if (s % 2 === 1) {
        this.playHat(now, 0.055, 0.032);
      }

      // Shimmering Pad Chord at bar start
      if (s === 0) {
        this.playPadChord(now, chord, stepSec * 15.5);
        this.playViolin(now, comp.violinNotes[chordIdx]!, stepSec * 13.5, comp.trillViolin);
      }

      // Rolling sidechain Sub/Pluck Bass
      const root = comp.bassRoots[chordIdx]!;
      if (s % 4 === 0 || s % 4 === 2) {
        this.playBass(now, s % 4 === 0 ? root : root * 2, stepSec * 1.7);
      }

      // Expressive Grand Piano Lead / Stabs
      const arpFreq = comp.pianoArp[s] ?? 0;
      if (arpFreq > 0) {
        this.playGrandPiano(now, arpFreq, stepSec * (comp.stabMode ? 2.1 : 3.2), comp.id === MAP_ID.VOID_VAULT ? 0.15 : 0.12);
      }
      if (comp.stabMode && (comp.pianoStabs[s] ?? 0) === 1) {
        for (let i = 0; i < 3; i++) {
          this.playGrandPiano(now, chord[i]!, stepSec * 1.6, 0.06);
        }
      }

      this.step += 1;
      if (this.step % STEP_COUNT_16TH === 0) {
        this.bar += 1;
      }
    }, stepMs);
  }

  // ===== INSTRUMENTS =====
  private playKick(now: number, gain: number): void {
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    if (!this.trackOsc(osc, [osc, env])) return;
    osc.type = 'sine';
    osc.frequency.setValueAtTime(135, now);
    osc.frequency.exponentialRampToValueAtTime(44, now + 0.11);
    env.gain.setValueAtTime(0.001, now);
    env.gain.linearRampToValueAtTime(gain, now + 0.004);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
    osc.connect(env);
    env.connect(this.bus.dry);
    osc.start(now);
    osc.stop(now + 0.26);
  }

  private playHat(now: number, gain: number, dur: number): void {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 7200;
    const env = this.ctx.createGain();
    if (!this.trackOsc(src, [src, hp, env])) return;
    env.gain.setValueAtTime(gain, now);
    env.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    src.connect(hp);
    hp.connect(env);
    env.connect(this.bus.dry);
    src.start(now);
    src.stop(now + dur + 0.01);
  }

  private playClap(now: number, gain: number): void {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1850;
    bp.Q.value = 1.6;
    const env = this.ctx.createGain();
    if (!this.trackOsc(src, [src, bp, env])) return;
    env.gain.setValueAtTime(0.001, now);
    env.gain.linearRampToValueAtTime(gain, now + 0.005);
    env.gain.exponentialRampToValueAtTime(gain * 0.35, now + 0.03);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
    src.connect(bp);
    bp.connect(env);
    env.connect(this.bus.dry);
    env.connect(this.bus.reverbSend);
    src.start(now);
    src.stop(now + 0.16);
  }

  private playBass(now: number, freq: number, dur: number): void {
    const osc = this.ctx.createOscillator();
    const lp = this.ctx.createBiquadFilter();
    const env = this.ctx.createGain();
    if (!this.trackOsc(osc, [osc, lp, env])) return;
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, now);
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(420, now);
    lp.frequency.exponentialRampToValueAtTime(140, now + dur);
    env.gain.setValueAtTime(0.001, now);
    env.gain.linearRampToValueAtTime(0.24, now + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(lp);
    lp.connect(env);
    env.connect(this.bus.duck);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  private playGrandPiano(now: number, freq: number, dur: number, vol: number): void {
    const out = this.ctx.createGain();
    out.gain.setValueAtTime(0.0001, now);
    out.gain.linearRampToValueAtTime(vol, now + 0.008);
    out.gain.exponentialRampToValueAtTime(vol * 0.42, now + 0.14);
    out.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    out.connect(this.bus.duck);

    // Additive partials: fundamental + warm 2nd/3rd/4th harmonics
    const partials: readonly [number, number, OscillatorType][] = [
      [1, 1.0, 'triangle'],
      [2, 0.34, 'sine'],
      [3, 0.14, 'sine'],
      [4, 0.06, 'sine'],
    ];
    for (let i = 0; i < partials.length; i++) {
      const [mul, amp, wave] = partials[i]!;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      if (!this.trackOsc(osc, i === partials.length - 1 ? [osc, g, out] : [osc, g])) continue;
      osc.type = wave;
      osc.frequency.setValueAtTime(freq * mul, now);
      g.gain.value = amp;
      osc.connect(g);
      g.connect(out);
      osc.start(now);
      osc.stop(now + dur + 0.03);
    }
  }

  private playViolin(now: number, freq: number, dur: number, trill: boolean): void {
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    const f1 = this.ctx.createBiquadFilter();
    const f2 = this.ctx.createBiquadFilter();
    const env = this.ctx.createGain();
    if (!this.trackOsc(osc1, [osc1, osc2, lfo, lfoGain, f1, f2, env])) return;

    osc1.type = 'sawtooth';
    osc2.type = 'triangle';
    osc1.frequency.setValueAtTime(freq, now);
    osc2.frequency.setValueAtTime(freq * 1.003, now);
    if (trill) {
      osc1.frequency.setValueAtTime(freq * 1.0595, now + dur * 0.55);
      osc2.frequency.setValueAtTime(freq * 1.062, now + dur * 0.55);
    }

    // Expressive 5.6Hz bow vibrato LFO
    lfo.type = 'sine';
    lfo.frequency.value = 5.6;
    lfoGain.gain.value = freq * 0.008;
    lfo.connect(lfoGain);
    lfoGain.connect(osc1.frequency);
    lfoGain.connect(osc2.frequency);

    // Dual body formant filters (~1400Hz + ~2600Hz)
    f1.type = 'bandpass';
    f1.frequency.value = 1400;
    f1.Q.value = 1.4;
    f2.type = 'bandpass';
    f2.frequency.value = 2600;
    f2.Q.value = 1.8;

    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.11, now + 0.09);
    env.gain.setValueAtTime(0.095, now + dur * 0.72);
    env.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    osc1.connect(f1);
    osc2.connect(f2);
    f1.connect(env);
    f2.connect(env);
    env.connect(this.bus.reverbSend);
    env.connect(this.bus.duck);

    lfo.start(now);
    osc1.start(now);
    osc2.start(now);
    const stop = now + dur + 0.05;
    lfo.stop(stop);
    osc1.stop(stop);
    osc2.stop(stop);
  }

  private playPadChord(now: number, chord: readonly number[], dur: number): void {
    for (let i = 0; i < Math.min(3, chord.length); i++) {
      const osc = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      if (!this.trackOsc(osc, [osc, env])) break;
      osc.type = i === 0 ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(chord[i]!, now);
      osc.detune.setValueAtTime((i - 1) * 7, now);
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(0.055, now + 0.38);
      env.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      osc.connect(env);
      env.connect(this.bus.padFilter);
      osc.start(now);
      osc.stop(now + dur + 0.05);
    }
  }
}
