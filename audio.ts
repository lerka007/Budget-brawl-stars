class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;

  public setMuted(m: boolean) {
    this.muted = m;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public unlock() {
    if (this.muted) return;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  private tone(
    type: OscillatorType,
    startFreq: number,
    endFreq: number,
    duration: number,
    volume = 0.14,
    delay = 0
  ) {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  private noise(duration: number, volume = 0.12, cutoff = 1200) {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const bufferSize = Math.floor(this.ctx.sampleRate * duration);
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = cutoff;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, this.ctx.currentTime + duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start();
  }

  public shot(brawler: string, isSuper = false) {
    if (brawler === 'shuli') {
      this.noise(isSuper ? 0.24 : 0.14, isSuper ? 0.22 : 0.14, isSuper ? 900 : 1400);
      this.tone('sawtooth', isSuper ? 180 : 210, 48, isSuper ? 0.24 : 0.13, isSuper ? 0.18 : 0.11);
    } else if (brawler === 'burli') {
      this.tone('triangle', 320, 620, 0.12, 0.1);
    } else if (brawler === 'kosyara') {
      this.tone('square', isSuper ? 520 : 640, 170, 0.065, isSuper ? 0.09 : 0.065);
    } else if (brawler === 'supernova') {
      if (isSuper) {
        this.tone('sawtooth', 160, 640, 0.22, 0.16);
        this.tone('triangle', 480, 90, 0.35, 0.18, 0.1);
        this.noise(0.28, 0.18, 1800);
      } else {
        this.tone('sine', 520, 190, 0.14, 0.12);
        this.tone('triangle', 840, 320, 0.1, 0.07);
      }
    } else if (brawler === 'liun') {
      if (isSuper) {
        this.tone('sine', 300, 920, 0.26, 0.12);
        this.tone('triangle', 600, 1240, 0.22, 0.08, 0.08);
      } else {
        this.tone('triangle', 760, 260, 0.06, 0.075);
      }
    } else if (brawler === 'emza') {
      if (isSuper) {
        this.noise(0.32, 0.14, 2400);
        this.tone('sine', 240, 480, 0.25, 0.11);
      } else {
        this.noise(0.18, 0.13, 3000);
      }
    } else if (brawler === 'melodi') {
      if (isSuper) {
        this.tone('triangle', 523, 784, 0.1, 0.12);
        this.tone('triangle', 659, 1046, 0.14, 0.12, 0.06);
      } else {
        const notes = [523, 587, 659, 784, 880];
        const f = notes[Math.floor(Math.random() * notes.length)];
        this.tone('sine', f, f * 1.04, 0.11, 0.1);
      }
    }
  }

  public splash() {
    this.noise(0.16, 0.11, 2200);
    this.tone('sine', 420, 180, 0.12, 0.09);
  }

  public explosion() {
    this.noise(0.2, 0.16, 850);
    this.tone('sawtooth', 220, 52, 0.22, 0.12);
  }

  public hit() {
    this.tone('triangle', 260, 120, 0.055, 0.075);
  }

  public crateBreak() {
    this.noise(0.16, 0.15, 700);
    this.tone('square', 160, 70, 0.1, 0.1);
  }

  public pickup(kind: 'cube' | 'gem') {
    if (kind === 'gem') {
      this.tone('sine', 660, 990, 0.14, 0.12);
      this.tone('sine', 990, 1320, 0.16, 0.1, 0.06);
    } else {
      this.tone('triangle', 440, 760, 0.12, 0.12);
    }
  }

  public kill() {
    this.tone('square', 520, 780, 0.09, 0.11);
    this.tone('square', 780, 1040, 0.16, 0.11, 0.08);
  }

  public superReady() {
    this.tone('triangle', 523, 659, 0.11, 0.12);
    this.tone('triangle', 659, 784, 0.14, 0.12, 0.08);
    this.tone('sine', 1046, 1046, 0.22, 0.11, 0.16);
  }

  public victory() {
    const notes = [523, 659, 784, 1047];
    notes.forEach((f, i) => {
      this.tone('triangle', f, f, 0.22, 0.14, i * 0.1);
    });
  }

  public defeat() {
    const notes = [330, 294, 262, 196];
    notes.forEach((f, i) => {
      this.tone('sawtooth', f, f * 0.94, 0.24, 0.1, i * 0.13);
    });
  }

  public boxShake() {
    this.noise(0.08, 0.1, 900);
    this.tone('triangle', 190, 120, 0.07, 0.1);
  }

  public boxReveal(isBrawler: boolean) {
    if (isBrawler) {
      [523, 659, 784, 988, 1319].forEach((f, i) => {
        this.tone('triangle', f, f, 0.28, 0.15, i * 0.075);
      });
    } else {
      this.tone('sine', 523, 784, 0.18, 0.13);
      this.tone('sine', 784, 1047, 0.22, 0.12, 0.09);
    }
  }
}

export const sound = new SoundEngine();
