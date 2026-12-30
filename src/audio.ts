class SoundFX {
  private ctx: AudioContext | null = null;
  public muted = false;

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    try {
      if (!this.ctx) {
        const AudioCtor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        this.ctx = new AudioCtor();
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  private tone(startFreq: number, endFreq: number, dur: number, type: OscillatorType, vol: number): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + dur);
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + dur);
  }

  public doc(): void {
    this.tone(740, 1280, 0.085, 'sine', 0.065);
  }

  public lane(): void {
    this.tone(360, 460, 0.055, 'sine', 0.04);
  }

  public jump(): void {
    this.tone(240, 560, 0.14, 'triangle', 0.075);
  }

  public slide(): void {
    this.tone(340, 120, 0.12, 'sawtooth', 0.04);
  }

  public powerup(): void {
    this.tone(520, 880, 0.12, 'triangle', 0.08);
    setTimeout(() => this.tone(880, 1320, 0.18, 'sine', 0.075), 90);
  }

  public shieldBreak(): void {
    this.tone(620, 180, 0.24, 'sawtooth', 0.075);
  }

  public stamp(): void {
    this.tone(170, 55, 0.26, 'square', 0.09);
  }

  public click(): void {
    this.tone(520, 620, 0.045, 'triangle', 0.045);
  }
}

export const sfx = new SoundFX();
