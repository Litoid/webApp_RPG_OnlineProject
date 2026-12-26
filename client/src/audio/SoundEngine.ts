// made by alienGraphs | client/src/audio/SoundEngine.ts
import { MAP_ID } from '@rpg/shared';

// ===== TWILIGHT SYNTH BGM THEMES =====
interface ZoneTheme {
  readonly tempoMs: number;
  readonly chords: readonly (readonly number[])[];
  readonly arp: readonly number[];
  readonly bass: readonly number[];
  readonly cutoffHz: number;
  readonly arpWave: OscillatorType;
}

const STARHAVEN_THEME: ZoneTheme = {
  tempoMs: 420,
  chords: [
    [261.63, 329.63, 392.0, 493.88],
    [220.0, 261.63, 329.63, 392.0],
    [174.61, 220.0, 261.63, 329.63],
    [196.0, 246.94, 293.66, 392.0],
  ],
  arp: [523.25, 659.25, 783.99, 987.77, 783.99, 659.25, 587.33, 659.25],
  bass: [130.81, 110.0, 87.31, 98.0],
  cutoffHz: 1150,
  arpWave: 'triangle',
};

const OUTPOST_THEME: ZoneTheme = {
  tempoMs: 320,
  chords: [
    [196.0, 246.94, 293.66, 369.99],
    [164.81, 196.0, 246.94, 293.66],
    [220.0, 261.63, 329.63, 392.0],
    [146.83, 220.0, 261.63, 329.63],
  ],
  arp: [392.0, 493.88, 587.33, 739.99, 659.25, 587.33, 493.88, 440.0],
  bass: [98.0, 82.41, 110.0, 73.42],
  cutoffHz: 1450,
  arpWave: 'sine',
};

const VAULT_THEME: ZoneTheme = {
  tempoMs: 360,
  chords: [
    [146.83, 174.61, 220.0, 261.63],
    [130.81, 155.56, 196.0, 233.08],
    [116.54, 146.83, 174.61, 220.0],
    [110.0, 130.81, 164.81, 207.65],
  ],
  arp: [293.66, 349.23, 440.0, 523.25, 415.3, 349.23, 329.63, 293.66],
  bass: [73.42, 65.41, 58.27, 55.0],
  cutoffHz: 860,
  arpWave: 'sawtooth',
};

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private bgmGain: GainNode | null = null;
  private bgmFilter: BiquadFilterNode | null = null;
  private bgmTimer: number | null = null;
  private muted = false;
  private bgmMuted = false;
  private volume = 0.35;
  private inSafeZone = true;
  private mapId: number = MAP_ID.STARHAVEN_BASE;
  private noteStep = 0;

  constructor() {
    if (typeof window !== 'undefined') {
      const unlockHandler = (): void => {
        this.unlock();
      };
      window.addEventListener('pointerdown', unlockHandler, { once: true, passive: true });
      window.addEventListener('keydown', unlockHandler, { once: true, passive: true });
    }
  }

  unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtor =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtor) return;
      this.ctx = new AudioCtor();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.volume;
      this.masterGain.connect(this.ctx.destination);

      this.bgmFilter = this.ctx.createBiquadFilter();
      this.bgmFilter.type = 'lowpass';
      this.bgmFilter.frequency.value = 1150;
      this.bgmFilter.Q.value = 1.2;

      this.bgmGain = this.ctx.createGain();
      this.bgmGain.gain.value = this.bgmMuted ? 0 : 0.14;
      this.bgmFilter.connect(this.bgmGain);
      this.bgmGain.connect(this.masterGain);
      this.startBgmLoop();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  // ===== VOLUME & MUTE =====
  setVolume(level: number): void {
    this.volume = Math.max(0, Math.min(1, level));
    if (this.masterGain && this.ctx && !this.muted) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.03);
    }
  }

  getVolume(): number {
    return this.volume;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : this.volume, this.ctx.currentTime, 0.03);
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  toggleBgm(): boolean {
    this.bgmMuted = !this.bgmMuted;
    if (this.bgmGain && this.ctx) {
      this.bgmGain.gain.setTargetAtTime(this.bgmMuted ? 0 : 0.14, this.ctx.currentTime, 0.08);
    }
    return this.bgmMuted;
  }

  isBgmMuted(): boolean {
    return this.bgmMuted;
  }

  setZone(inSafeZone: boolean): void {
    this.inSafeZone = inSafeZone;
  }

  setMapZone(mapId: number, inSafeZone: boolean): void {
    const changed = this.mapId !== mapId;
    this.mapId = mapId;
    this.inSafeZone = inSafeZone;
    if (changed && this.bgmTimer !== null) {
      window.clearInterval(this.bgmTimer);
      this.bgmTimer = null;
      this.startBgmLoop();
    }
  }

  private getActiveTheme(): ZoneTheme {
    if (this.mapId === MAP_ID.VOID_VAULT) return VAULT_THEME;
    if (this.mapId === MAP_ID.STARHAVEN_BASE || this.inSafeZone) return STARHAVEN_THEME;
    return OUTPOST_THEME;
  }

  // ===== BGM SYNTH LOOP =====
  private startBgmLoop(): void {
    if (this.bgmTimer !== null) return;
    const theme = this.getActiveTheme();
    this.bgmTimer = window.setInterval(() => {
      if (!this.ctx || !this.bgmFilter || this.muted || this.bgmMuted || this.ctx.state !== 'running') {
        return;
      }
      const active = this.getActiveTheme();
      const now = this.ctx.currentTime;
      const step = this.noteStep;
      const bar = Math.floor(step / 8) % active.chords.length;
      this.bgmFilter.frequency.setTargetAtTime(active.cutoffHz, now, 0.18);

      // Warm pad chord swell on each bar downbeat
      if (step % 8 === 0) {
        const chord = active.chords[bar]!;
        const padDur = (active.tempoMs * 8) / 1000;
        for (let i = 0; i < chord.length; i++) {
          const osc = this.ctx.createOscillator();
          const env = this.ctx.createGain();
          osc.type = i % 2 === 0 ? 'sawtooth' : 'triangle';
          osc.frequency.setValueAtTime(chord[i]!, now);
          osc.detune.setValueAtTime((i - 1.5) * 4, now);
          env.gain.setValueAtTime(0.0001, now);
          env.gain.linearRampToValueAtTime(0.11, now + 0.35);
          env.gain.exponentialRampToValueAtTime(0.0001, now + padDur + 0.2);
          osc.connect(env);
          env.connect(this.bgmFilter);
          osc.start(now);
          osc.stop(now + padDur + 0.25);
        }
      }

      // Gentle sub-bass pulse on beats 0 and 4
      if (step % 4 === 0) {
        const bassFreq = active.bass[bar] ?? 110;
        const bOsc = this.ctx.createOscillator();
        const bEnv = this.ctx.createGain();
        bOsc.type = 'sine';
        bOsc.frequency.setValueAtTime(bassFreq, now);
        bEnv.gain.setValueAtTime(0.0001, now);
        bEnv.gain.linearRampToValueAtTime(0.32, now + 0.04);
        bEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.9);
        bOsc.connect(bEnv);
        bEnv.connect(this.bgmFilter);
        bOsc.start(now);
        bOsc.stop(now + 0.95);
      }

      // Dreamy arpeggiated synth bell lead
      const arpFreq = active.arp[step % active.arp.length] ?? 523.25;
      const aOsc = this.ctx.createOscillator();
      const aEnv = this.ctx.createGain();
      aOsc.type = active.arpWave;
      aOsc.frequency.setValueAtTime(arpFreq, now);
      aEnv.gain.setValueAtTime(0.0001, now);
      aEnv.gain.linearRampToValueAtTime(active.arpWave === 'sawtooth' ? 0.1 : 0.2, now + 0.02);
      aEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.38);
      aOsc.connect(aEnv);
      aEnv.connect(this.bgmFilter);
      aOsc.start(now);
      aOsc.stop(now + 0.4);

      this.noteStep += 1;
    }, theme.tempoMs);
  }

  private playTone(
    freqStart: number, freqEnd: number, durationSec: number,
    type: OscillatorType, volume: number, delaySec = 0,
  ): void {
    if (!this.ctx || !this.masterGain || this.muted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime + delaySec;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + durationSec);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  }

  // ===== PHASE 2 SFX =====
  playStep(): void { this.playTone(180, 120, 0.045, 'triangle', 0.06); }
  playCastStart(skillId: number): void {
    if (skillId === 2) this.playTone(523.25, 783.99, 0.22, 'sine', 0.14);
    else if (skillId === 3) this.playTone(220, 440, 0.24, 'sawtooth', 0.1);
    else this.playTone(440, 880, 0.2, 'triangle', 0.14);
  }
  playSkillHit(skillId: number, isCrit: boolean): void {
    if (skillId === 3) {
      this.playTone(180, 55, 0.26, 'sawtooth', isCrit ? 0.26 : 0.18);
      this.playTone(620, 180, 0.12, 'square', 0.1);
    } else {
      this.playTone(isCrit ? 880 : 620, 220, 0.14, 'triangle', isCrit ? 0.24 : 0.16);
    }
    if (isCrit) this.playTone(1046.5, 1318.5, 0.12, 'square', 0.12, 0.03);
  }
  playHeal(): void {
    this.playTone(523.25, 523.25, 0.1, 'sine', 0.16, 0);
    this.playTone(659.25, 659.25, 0.1, 'sine', 0.16, 0.08);
    this.playTone(783.99, 1046.5, 0.18, 'sine', 0.18, 0.16);
  }
  playMonsterHit(isCrit: boolean): void { this.playTone(isCrit ? 240 : 170, 75, 0.12, 'square', isCrit ? 0.2 : 0.13); }
  playMonsterDie(): void {
    this.playTone(520, 160, 0.2, 'triangle', 0.16);
    this.playTone(300, 90, 0.18, 'sine', 0.12, 0.06);
  }
  playDropSpawn(): void { this.playTone(880, 1174.66, 0.1, 'sine', 0.11); }
  playPickup(): void {
    this.playTone(659.25, 659.25, 0.07, 'triangle', 0.14, 0);
    this.playTone(987.77, 1318.5, 0.12, 'triangle', 0.16, 0.06);
  }
  playPlayerDeath(): void {
    this.playTone(392.0, 261.63, 0.28, 'sawtooth', 0.15, 0);
    this.playTone(261.63, 130.81, 0.42, 'triangle', 0.18, 0.22);
  }
  playRespawn(): void {
    this.playTone(392.0, 523.25, 0.16, 'triangle', 0.16, 0);
    this.playTone(523.25, 783.99, 0.24, 'sine', 0.18, 0.12);
  }
  playLevelUp(): void {
    this.playTone(523.25, 523.25, 0.1, 'square', 0.14, 0);
    this.playTone(659.25, 659.25, 0.1, 'square', 0.14, 0.1);
    this.playTone(783.99, 783.99, 0.1, 'square', 0.14, 0.2);
    this.playTone(1046.5, 1046.5, 0.28, 'triangle', 0.2, 0.3);
  }
  playBlocked(): void { this.playTone(190, 140, 0.12, 'square', 0.1); }

  // ===== PHASE 3 SFX =====
  playLaserBolt(): void { this.playTone(1240, 280, 0.11, 'sawtooth', 0.11); }
  playMeleeSlash(): void { this.playTone(360, 95, 0.09, 'triangle', 0.14); }
  playEquipClink(): void {
    this.playTone(980, 1480, 0.07, 'sine', 0.12, 0);
    this.playTone(1320, 1760, 0.09, 'triangle', 0.1, 0.05);
  }
  playChestOpen(): void {
    this.playTone(440, 554.37, 0.12, 'triangle', 0.15, 0);
    this.playTone(659.25, 880, 0.18, 'triangle', 0.16, 0.09);
    this.playTone(1174.66, 1567.98, 0.26, 'sine', 0.14, 0.18);
  }
  playWarpDash(): void {
    this.playTone(620, 180, 0.14, 'sine', 0.13);
    this.playTone(900, 1400, 0.1, 'triangle', 0.08, 0.02);
  }
  playNpcChime(): void {
    this.playTone(659.25, 659.25, 0.09, 'sine', 0.12, 0);
    this.playTone(987.77, 987.77, 0.16, 'sine', 0.12, 0.08);
  }

  // ===== PHASE 4 SFX =====
  playDoorUnlock(): void {
    this.playTone(220, 440, 0.18, 'sawtooth', 0.12, 0);
    this.playTone(440, 659.25, 0.2, 'triangle', 0.16, 0.1);
    this.playTone(880, 1318.5, 0.3, 'sine', 0.16, 0.22);
  }

  playPartyChime(): void {
    this.playTone(587.33, 587.33, 0.08, 'triangle', 0.12, 0);
    this.playTone(880.0, 1174.66, 0.18, 'sine', 0.14, 0.08);
  }
}
