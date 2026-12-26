// made by alienGraphs | client/src/audio/SoundEngine.ts
const PRONTERA_NOTES: readonly number[] = [
  523.25, 659.25, 783.99, 659.25,
  587.33, 698.46, 880.0, 698.46,
  523.25, 659.25, 783.99, 1046.5,
  987.77, 783.99, 659.25, 587.33,
];

const FIELD_NOTES: readonly number[] = [
  392.0, 493.88, 587.33, 493.88,
  440.0, 523.25, 659.25, 587.33,
  392.0, 493.88, 587.33, 783.99,
  659.25, 587.33, 493.88, 440.0,
];

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private bgmGain: GainNode | null = null;
  private bgmTimer: number | null = null;
  private muted = false;
  private volume = 0.5;
  private inSafeZone = true;
  private noteStep = 0;

  constructor() {
    if (typeof window !== 'undefined') {
      const unlockHandler = (): void => {
        this.unlock();
        if (this.ctx && this.ctx.state === 'running') {
          window.removeEventListener('touchend', unlockHandler);
          window.removeEventListener('click', unlockHandler);
          window.removeEventListener('pointerdown', unlockHandler);
          window.removeEventListener('keydown', unlockHandler);
        }
      };
      window.addEventListener('touchend', unlockHandler, { passive: true });
      window.addEventListener('click', unlockHandler, { passive: true });
      window.addEventListener('pointerdown', unlockHandler, { passive: true });
      window.addEventListener('keydown', unlockHandler, { passive: true });
    }
  }

  unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtor =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtor) return;
      try {
        this.ctx = new AudioCtor();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.muted ? 0 : this.volume;
        this.masterGain.connect(this.ctx.destination);

        this.bgmGain = this.ctx.createGain();
        this.bgmGain.gain.value = 0.14;
        this.bgmGain.connect(this.masterGain);
        this.startBgmLoop();
      } catch {
        return;
      }
    }
    if (this.ctx.state !== 'running') {
      void this.ctx.resume().then(() => {
        if (this.bgmTimer === null) this.startBgmLoop();
      }).catch(() => { /* retry on next gesture */ });
    }
  }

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
  }

  isMuted(): boolean { return this.muted; }

  toggleMute(): boolean {
    this.unlock();
    this.setMuted(!this.muted);
    return this.muted;
  }

  setZone(inSafeZone: boolean): void { this.inSafeZone = inSafeZone; }

  private startBgmLoop(): void {
    if (this.bgmTimer !== null) return;
    this.bgmTimer = window.setInterval(() => {
      if (!this.ctx || !this.bgmGain || this.muted || this.ctx.state !== 'running') return;
      const notes = this.inSafeZone ? PRONTERA_NOTES : FIELD_NOTES;
      const freq = notes[this.noteStep % notes.length] ?? 523.25;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      osc.type = this.inSafeZone ? 'triangle' : 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(this.inSafeZone ? 0.55 : 0.22, now + 0.03);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 0.34);
      osc.connect(env);
      env.connect(this.bgmGain);
      osc.start(now);
      osc.stop(now + 0.36);
      this.noteStep += 1;
    }, 380);
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    durationSec: number,
    type: OscillatorType,
    volume: number,
    delaySec = 0,
  ): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    if (this.ctx.state !== 'running') {
      void this.ctx.resume().catch(() => { /* ignore */ });
      return;
    }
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

  playStep(): void { this.playTone(180, 120, 0.045, 'triangle', 0.08); }

  playCastStart(skillId: number): void {
    if (skillId === 2) this.playTone(523.25, 783.99, 0.22, 'sine', 0.18);
    else if (skillId === 3) this.playTone(220, 440, 0.24, 'sawtooth', 0.14);
    else this.playTone(440, 880, 0.2, 'triangle', 0.18);
  }

  playSkillHit(skillId: number, isCrit: boolean): void {
    if (skillId === 3) {
      this.playTone(180, 55, 0.26, 'sawtooth', isCrit ? 0.3 : 0.22);
      this.playTone(620, 180, 0.12, 'square', 0.14);
    } else {
      this.playTone(isCrit ? 880 : 620, 220, 0.14, 'triangle', isCrit ? 0.28 : 0.2);
    }
    if (isCrit) this.playTone(1046.5, 1318.5, 0.12, 'square', 0.16, 0.03);
  }

  playHeal(): void {
    this.playTone(523.25, 523.25, 0.1, 'sine', 0.2, 0);
    this.playTone(659.25, 659.25, 0.1, 'sine', 0.2, 0.08);
    this.playTone(783.99, 1046.5, 0.18, 'sine', 0.22, 0.16);
  }

  playMonsterHit(isCrit: boolean): void { this.playTone(isCrit ? 240 : 170, 75, 0.12, 'square', isCrit ? 0.24 : 0.16); }

  playMonsterDie(): void {
    this.playTone(520, 160, 0.2, 'triangle', 0.2);
    this.playTone(300, 90, 0.18, 'sine', 0.15, 0.06);
  }

  playDropSpawn(): void { this.playTone(880, 1174.66, 0.1, 'sine', 0.14); }

  playPickup(): void {
    this.playTone(659.25, 659.25, 0.07, 'triangle', 0.18, 0);
    this.playTone(987.77, 1318.5, 0.12, 'triangle', 0.2, 0.06);
  }

  playPlayerDeath(): void {
    this.playTone(392.0, 261.63, 0.28, 'sawtooth', 0.18, 0);
    this.playTone(261.63, 130.81, 0.42, 'triangle', 0.22, 0.22);
  }

  playRespawn(): void {
    this.playTone(392.0, 523.25, 0.16, 'triangle', 0.2, 0);
    this.playTone(523.25, 783.99, 0.24, 'sine', 0.22, 0.12);
  }

  playLevelUp(): void {
    this.playTone(523.25, 523.25, 0.1, 'square', 0.18, 0);
    this.playTone(659.25, 659.25, 0.1, 'square', 0.18, 0.1);
    this.playTone(783.99, 783.99, 0.1, 'square', 0.18, 0.2);
    this.playTone(1046.5, 1046.5, 0.28, 'triangle', 0.24, 0.3);
  }

  playBlocked(): void { this.playTone(190, 140, 0.12, 'square', 0.14); }
  playLaserBolt(): void { this.playTone(1240, 280, 0.11, 'sawtooth', 0.14); }
  playMeleeSlash(): void { this.playTone(360, 95, 0.09, 'triangle', 0.18); }

  playEquipClink(): void {
    this.playTone(980, 1480, 0.07, 'sine', 0.16, 0);
    this.playTone(1320, 1760, 0.09, 'triangle', 0.14, 0.05);
  }

  playChestOpen(): void {
    this.playTone(440, 554.37, 0.12, 'triangle', 0.18, 0);
    this.playTone(659.25, 880, 0.18, 'triangle', 0.2, 0.09);
    this.playTone(1174.66, 1567.98, 0.26, 'sine', 0.18, 0.18);
  }

  playWarpDash(): void {
    this.playTone(620, 180, 0.14, 'sine', 0.18);
    this.playTone(900, 1400, 0.1, 'triangle', 0.12, 0.02);
  }

  playNpcChime(): void {
    this.playTone(659.25, 659.25, 0.09, 'sine', 0.16, 0);
    this.playTone(987.77, 987.77, 0.16, 'sine', 0.16, 0.08);
  }
}
