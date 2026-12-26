// made by alienGraphs | client/src/audio/SoundEngine.ts
import { MAP_ID } from '@rpg/shared';
import { StudioMusicEngine } from './StudioMusicEngine.js';

const MAX_SFX_VOICES = 20;

// ===== SHATTER-PROOF STUDIO SOUND ENGINE =====
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private limiter: DynamicsCompressorNode | null = null;
  private sfxReverbSend: GainNode | null = null;
  private music: StudioMusicEngine | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private activeVoices = 0;
  private muted = false;
  private bgmMuted = false;
  private pageHidden = false;
  private volume = 0.42;
  private inSafeZone = true;
  private mapId: number = MAP_ID.STARHAVEN_BASE;

  constructor() {
    if (typeof window !== 'undefined') {
      const resumeHandler = (): void => {
        if (!this.ctx) {
          this.unlock();
        } else if (this.ctx.state === 'suspended' && !this.pageHidden) {
          void this.ctx.resume();
        }
      };
      // Persistent non-once resume listeners keep Android Chrome WebAudio alive
      window.addEventListener('pointerdown', resumeHandler, { passive: true });
      window.addEventListener('touchstart', resumeHandler, { passive: true });
      window.addEventListener('keydown', resumeHandler, { passive: true });

      document.addEventListener('visibilitychange', () => {
        this.pageHidden = document.hidden;
        if (!this.ctx) return;
        if (document.hidden) {
          this.music?.setMuted(true);
          if (this.ctx.state === 'running') {
            void this.ctx.suspend();
          }
        } else {
          if (this.ctx.state === 'suspended') {
            void this.ctx.resume();
          }
          this.music?.setMuted(this.bgmMuted || this.muted);
        }
      });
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

      // Studio DynamicsCompressorNode master bus (zero clipping / zero shattering)
      this.limiter = this.ctx.createDynamicsCompressor();
      this.limiter.threshold.value = -12;
      this.limiter.ratio.value = 10;
      this.limiter.knee.value = 8;
      this.limiter.attack.value = 0.003;
      this.limiter.release.value = 0.16;

      this.masterGain.connect(this.limiter);
      this.limiter.connect(this.ctx.destination);

      this.music = new StudioMusicEngine(this.ctx, this.masterGain);
      this.noiseBuf = this.music.getNoiseBuffer();
      this.sfxReverbSend = this.ctx.createGain();
      this.sfxReverbSend.gain.value = 0.24;
      this.sfxReverbSend.connect(this.music.getReverbNode());

      this.music.setMuted(this.bgmMuted || this.pageHidden || this.muted);
      this.music.setSceneTrack(this.mapId);
      this.music.start();
    }
    if (this.ctx.state === 'suspended' && !this.pageHidden) {
      void this.ctx.resume();
    }
  }

  // ===== VOLUME, MUTE & SCENE TRACK =====
  setVolume(level: number): void {
    this.volume = Math.max(0, Math.min(1, level));
    if (this.masterGain && this.ctx && !this.muted) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.03);
    }
  }

  getVolume(): number { return this.volume; }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : this.volume, this.ctx.currentTime, 0.03);
    }
    this.music?.setMuted(muted || this.bgmMuted || this.pageHidden);
  }

  isMuted(): boolean { return this.muted; }

  toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  toggleBgm(): boolean {
    this.bgmMuted = !this.bgmMuted;
    this.music?.setMuted(this.bgmMuted || this.pageHidden || this.muted);
    return this.bgmMuted;
  }

  isBgmMuted(): boolean { return this.bgmMuted; }
  setZone(inSafeZone: boolean): void { this.inSafeZone = inSafeZone; }

  setSceneTrack(mapId: number): void {
    this.mapId = mapId;
    this.music?.setSceneTrack(mapId);
  }

  setMapZone(mapId: number, inSafeZone: boolean): void {
    this.inSafeZone = inSafeZone;
    this.setSceneTrack(mapId);
  }

  getInSafeZone(): boolean { return this.inSafeZone; }

  // ===== MODERN SYNTH PRIMITIVES =====
  private canPlay(): boolean {
    return Boolean(this.ctx && this.masterGain && !this.muted && !this.pageHidden && this.ctx.state === 'running');
  }

  private track(src: OscillatorNode | AudioBufferSourceNode, nodes: AudioNode[]): boolean {
    if (this.activeVoices >= MAX_SFX_VOICES) return false;
    this.activeVoices += 1;
    src.onended = () => {
      this.activeVoices = Math.max(0, this.activeVoices - 1);
      for (let i = 0; i < nodes.length; i++) {
        try { nodes[i]!.disconnect(); } catch { /* noop */ }
      }
    };
    return true;
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    durationSec: number,
    type: OscillatorType,
    volume: number,
    delaySec = 0,
    wet = false,
  ): void {
    if (!this.canPlay() || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime + delaySec;
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    const lp = this.ctx.createBiquadFilter();
    if (!this.track(osc, [osc, lp, env])) return;
    osc.type = type === 'square' ? 'triangle' : type;
    osc.frequency.setValueAtTime(Math.max(30, freqStart), now);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, freqEnd), now + durationSec);
    }
    lp.type = 'lowpass';
    lp.frequency.value = type === 'sawtooth' ? 2800 : 5200;
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(volume, now + 0.008);
    env.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
    osc.connect(lp);
    lp.connect(env);
    env.connect(this.masterGain);
    if (wet && this.sfxReverbSend) env.connect(this.sfxReverbSend);
    osc.start(now);
    osc.stop(now + durationSec + 0.03);
  }

  private playNoise(
    filterFreq: number,
    filterType: BiquadFilterType,
    durationSec: number,
    volume: number,
    delaySec = 0,
    q = 1.5,
    wet = false,
  ): void {
    if (!this.canPlay() || !this.ctx || !this.masterGain || !this.noiseBuf) return;
    const now = this.ctx.currentTime + delaySec;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const flt = this.ctx.createBiquadFilter();
    flt.type = filterType;
    flt.frequency.value = filterFreq;
    flt.Q.value = q;
    const env = this.ctx.createGain();
    if (!this.track(src, [src, flt, env])) return;
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(volume, now + 0.006);
    env.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
    src.connect(flt);
    flt.connect(env);
    env.connect(this.masterGain);
    if (wet && this.sfxReverbSend) env.connect(this.sfxReverbSend);
    src.start(now);
    src.stop(now + durationSec + 0.02);
  }

  // ===== EQUIP / UNEQUIP & UI SFX =====
  playEquipSfx(): void {
    // Crisp metallic latch + crystalline shimmer chord
    this.playNoise(4800, 'bandpass', 0.055, 0.22, 0, 3.2, false);
    this.playTone(980, 1480, 0.08, 'triangle', 0.22, 0, false);
    this.playTone(1318.5, 1318.5, 0.28, 'sine', 0.16, 0.045, true);
    this.playTone(1975.5, 1975.5, 0.34, 'sine', 0.14, 0.085, true);
    this.playTone(2637.0, 2637.0, 0.42, 'triangle', 0.08, 0.115, true);
  }

  playUnequipSfx(): void {
    // Soft metallic release latch + descending airy chime
    this.playNoise(3200, 'bandpass', 0.05, 0.16, 0, 2.5, false);
    this.playTone(1240, 740, 0.09, 'triangle', 0.18, 0, false);
    this.playTone(987.77, 739.99, 0.22, 'sine', 0.13, 0.05, true);
  }

  playEquipClink(): void { this.playEquipSfx(); }
  playUiClick(): void { this.playTone(760, 1080, 0.045, 'sine', 0.11, 0); }

  // ===== COMBAT & WORLD SFX =====
  playStep(): void {
    this.playNoise(650, 'lowpass', 0.04, 0.06, 0, 1.0);
    this.playTone(125, 78, 0.04, 'sine', 0.04);
  }

  playCastStart(skillId: number): void {
    if (skillId === 2) {
      this.playTone(587.33, 880, 0.26, 'sine', 0.15, 0, true);
      this.playTone(880, 1174.66, 0.26, 'triangle', 0.09, 0.05, true);
    } else if (skillId === 3) {
      this.playTone(196, 392, 0.28, 'sawtooth', 0.11, 0, true);
      this.playNoise(1800, 'bandpass', 0.22, 0.08, 0, 2.0, true);
    } else {
      this.playTone(440, 980, 0.24, 'triangle', 0.14, 0, true);
      this.playNoise(3600, 'highpass', 0.14, 0.05, 0.04, 1.5, true);
    }
  }

  playSkillHit(skillId: number, isCrit: boolean): void {
    if (skillId === 3) {
      this.playTone(160, 42, 0.34, 'sine', isCrit ? 0.34 : 0.24, 0, true);
      this.playNoise(900, 'lowpass', 0.26, isCrit ? 0.26 : 0.18, 0, 1.2, true);
    } else {
      this.playTone(isCrit ? 220 : 165, 58, 0.18, 'sine', isCrit ? 0.28 : 0.18);
      this.playNoise(2600, 'bandpass', 0.12, isCrit ? 0.18 : 0.11, 0, 1.8, true);
    }
    if (isCrit) {
      this.playTone(1174.66, 1760, 0.18, 'sine', 0.16, 0.025, true);
      this.playTone(1567.98, 2093, 0.24, 'triangle', 0.11, 0.055, true);
    }
  }

  playHeal(): void {
    this.playTone(587.33, 587.33, 0.22, 'sine', 0.14, 0, true);
    this.playTone(739.99, 739.99, 0.24, 'sine', 0.14, 0.08, true);
    this.playTone(880.0, 1174.66, 0.32, 'sine', 0.16, 0.16, true);
  }

  playMonsterHit(isCrit: boolean): void {
    this.playTone(isCrit ? 190 : 145, 52, 0.13, 'sine', isCrit ? 0.24 : 0.16);
    this.playNoise(1500, 'bandpass', 0.09, isCrit ? 0.15 : 0.09, 0, 1.4);
  }

  playMonsterDie(): void {
    this.playTone(380, 92, 0.24, 'triangle', 0.16, 0, true);
    this.playNoise(2200, 'bandpass', 0.22, 0.11, 0.02, 2.2, true);
  }

  playDropSpawn(): void {
    this.playTone(1046.5, 1318.5, 0.16, 'sine', 0.13, 0, true);
  }

  playPickup(): void {
    this.playTone(783.99, 1046.5, 0.1, 'sine', 0.15, 0, true);
    this.playTone(1174.66, 1567.98, 0.22, 'triangle', 0.16, 0.055, true);
  }

  playPlayerDeath(): void {
    this.playTone(329.63, 196.0, 0.36, 'triangle', 0.18, 0, true);
    this.playTone(196.0, 98.0, 0.55, 'sine', 0.2, 0.2, true);
  }

  playRespawn(): void {
    this.playTone(392.0, 587.33, 0.22, 'triangle', 0.15, 0, true);
    this.playTone(587.33, 880.0, 0.38, 'sine', 0.16, 0.12, true);
  }

  playLevelUp(): void {
    this.playTone(587.33, 587.33, 0.22, 'triangle', 0.16, 0, true);
    this.playTone(739.99, 739.99, 0.22, 'triangle', 0.16, 0.1, true);
    this.playTone(880.0, 880.0, 0.26, 'triangle', 0.18, 0.2, true);
    this.playTone(1174.66, 1174.66, 0.58, 'sine', 0.22, 0.3, true);
    this.playTone(1479.98, 1479.98, 0.58, 'sine', 0.12, 0.34, true);
  }

  playBlocked(): void {
    this.playTone(165, 110, 0.12, 'triangle', 0.12);
  }

  playLaserBolt(): void {
    this.playTone(1420, 260, 0.13, 'sawtooth', 0.1, 0, true);
    this.playNoise(4200, 'highpass', 0.08, 0.06, 0, 2.0);
  }

  playMeleeSlash(): void {
    this.playNoise(3400, 'bandpass', 0.11, 0.18, 0, 1.8);
    this.playTone(420, 110, 0.09, 'triangle', 0.14);
  }

  playChestOpen(): void {
    this.playTone(523.25, 659.25, 0.16, 'triangle', 0.16, 0, true);
    this.playTone(783.99, 1046.5, 0.24, 'triangle', 0.16, 0.09, true);
    this.playTone(1318.5, 1760.0, 0.42, 'sine', 0.16, 0.18, true);
  }

  playWarpDash(): void {
    this.playNoise(1800, 'bandpass', 0.18, 0.16, 0, 1.6, true);
    this.playTone(680, 190, 0.16, 'sine', 0.14, 0, true);
    this.playTone(920, 1640, 0.14, 'triangle', 0.09, 0.02, true);
  }

  playNpcChime(): void {
    this.playTone(659.25, 659.25, 0.18, 'sine', 0.13, 0, true);
    this.playTone(987.77, 987.77, 0.28, 'sine', 0.13, 0.08, true);
  }

  playDuelHorn(): void {
    this.playTone(220, 220, 0.45, 'sawtooth', 0.14, 0, true);
    this.playTone(329.63, 329.63, 0.55, 'sawtooth', 0.12, 0.12, true);
  }

  playDoorUnlock(): void {
    this.playTone(246.94, 493.88, 0.24, 'triangle', 0.15, 0, true);
    this.playTone(493.88, 739.99, 0.28, 'triangle', 0.16, 0.1, true);
    this.playTone(987.77, 1479.98, 0.42, 'sine', 0.17, 0.22, true);
  }

  playPartyChime(): void {
    this.playTone(587.33, 587.33, 0.14, 'triangle', 0.13, 0, true);
    this.playTone(880.0, 1174.66, 0.26, 'sine', 0.15, 0.08, true);
  }
}
