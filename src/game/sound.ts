type SfxName = 'ui' | 'pickup' | 'ring' | 'boost' | 'land' | 'takeoff' | 'laser' | 'hit' | 'explode' | 'win' | 'lose' | 'perfect' | 'drop';

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private thrusterOsc: OscillatorNode | null = null;
  private thrusterGain: GainNode | null = null;
  private thrusterFilter: BiquadFilterNode | null = null;
  private padTimer: number | null = null;
  private disposed = false;
  muted: boolean;

  private unlock = () => {
    this.ensure();
  };

  constructor(muted: boolean) {
    this.muted = muted;
    window.addEventListener('pointerdown', this.unlock);
    window.addEventListener('keydown', this.unlock);
  }

  private ensure(): AudioContext | null {
    if (this.disposed) return null;
    try {
      if (!this.ctx) {
        this.ctx = new AudioContext();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.muted ? 0 : 0.45;
        this.master.connect(this.ctx.destination);
        this.startAmbience();
        this.startThruster();
      }
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return this.ctx;
    } catch {
      return null;
    }
  }

  setMuted(m: boolean) {
    this.muted = m;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(m ? 0 : 0.45, this.ctx.currentTime, 0.05);
    }
  }

  toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  private startAmbience() {
    const ctx = this.ctx!;
    // Warm evolving chord pad with gentle filter sweep
    const freqs = [110, 164.81, 220, 277.18];
    const padGain = ctx.createGain();
    padGain.gain.value = 0.035;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 620;
    padGain.connect(filter).connect(this.master!);
    const padOscs: OscillatorNode[] = [];
    freqs.forEach((f, i) => {
      const osc = ctx.createOscillator();
      osc.type = i % 2 ? 'triangle' : 'sine';
      osc.frequency.value = f;
      osc.detune.value = (i - 1.5) * 6;
      osc.connect(padGain);
      osc.start();
      padOscs.push(osc);
    });
    let step = 0;
    const chords = [
      [110, 164.81, 220, 277.18],
      [98, 146.83, 196, 246.94],
      [87.31, 130.81, 174.61, 220],
      [130.81, 196, 261.63, 329.63],
    ];
    this.padTimer = window.setInterval(() => {
      if (!this.ctx || this.disposed) return;
      step = (step + 1) % chords.length;
      const t = this.ctx.currentTime;
      padOscs.forEach((o, i) => o.frequency.setTargetAtTime(chords[step][i], t, 1.8));
      filter.frequency.setTargetAtTime(480 + (step % 2) * 320, t, 2);
    }, 7000);
  }

  private startThruster() {
    const ctx = this.ctx!;
    this.thrusterOsc = ctx.createOscillator();
    this.thrusterOsc.type = 'sawtooth';
    this.thrusterOsc.frequency.value = 48;
    this.thrusterFilter = ctx.createBiquadFilter();
    this.thrusterFilter.type = 'lowpass';
    this.thrusterFilter.frequency.value = 180;
    this.thrusterGain = ctx.createGain();
    this.thrusterGain.gain.value = 0;
    this.thrusterOsc.connect(this.thrusterFilter).connect(this.thrusterGain).connect(this.master!);
    this.thrusterOsc.start();
  }

  setFlight(speedRatio: number, boosting: boolean, active: boolean) {
    if (!this.ctx || !this.thrusterGain || !this.thrusterOsc || !this.thrusterFilter) return;
    const t = this.ctx.currentTime;
    const g = active ? 0.025 + speedRatio * 0.045 + (boosting ? 0.05 : 0) : 0;
    this.thrusterGain.gain.setTargetAtTime(g, t, 0.12);
    this.thrusterOsc.frequency.setTargetAtTime(44 + speedRatio * 50 + (boosting ? 28 : 0), t, 0.1);
    this.thrusterFilter.frequency.setTargetAtTime(160 + speedRatio * 420, t, 0.12);
  }

  note(freq: number, duration = 0.35, volume = 0.2, type: OscillatorType = 'sine') {
    const ctx = this.ensure();
    if (!ctx || !this.master || this.muted) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(volume, t + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
    osc.connect(gain).connect(this.master);
    osc.start(t);
    osc.stop(t + duration + 0.03);
  }

  sfx(name: SfxName) {
    const ctx = this.ensure();
    if (!ctx || !this.master || this.muted) return;
    const specs: Record<SfxName, [OscillatorType, number, number, number, number]> = {
      ui: ['sine', 520, 760, 0.06, 0.12],
      pickup: ['sine', 740, 1480, 0.16, 0.2],
      ring: ['triangle', 440, 880, 0.28, 0.22],
      boost: ['sawtooth', 90, 260, 0.32, 0.16],
      land: ['triangle', 220, 70, 0.45, 0.25],
      takeoff: ['sawtooth', 70, 280, 0.5, 0.2],
      laser: ['square', 880, 240, 0.09, 0.08],
      hit: ['square', 180, 60, 0.14, 0.2],
      explode: ['sawtooth', 120, 28, 0.42, 0.26],
      win: ['sine', 523.25, 1046.5, 0.75, 0.25],
      lose: ['sawtooth', 220, 55, 0.7, 0.24],
      perfect: ['triangle', 880, 1320, 0.25, 0.2],
      drop: ['triangle', 260, 110, 0.12, 0.2],
    };
    const [type, f0, f1, dur, vol] = specs[name];
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(f0, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain).connect(this.master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
    if (name === 'win') {
      setTimeout(() => this.note(659.25, 0.5, 0.2), 120);
      setTimeout(() => this.note(783.99, 0.65, 0.22), 250);
    }
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    window.removeEventListener('pointerdown', this.unlock);
    window.removeEventListener('keydown', this.unlock);
    if (this.padTimer !== null) window.clearInterval(this.padTimer);
    try {
      this.thrusterOsc?.stop();
    } catch {
      // already stopped
    }
    const ctx = this.ctx;
    this.ctx = null;
    if (ctx && ctx.state !== 'closed') void ctx.close();
  }
}
