export type BgmLayer = 'base' | 'heroic' | 'climax';

// Trilha Sonora Dinâmica 16-bit (3 camadas sincronizadas: Base / Heroica / Clímax + Ducking -8dB)
const BASS_NOTES = [110, 110, 146.83, 146.83, 130.81, 130.81, 164.81, 146.83]; // A2-D3-C3-E3
const LEAD_HEROIC = [440, 523.25, 587.33, 659.25, 587.33, 523.25, 493.88, 523.25];
const LEAD_CLIMAX = [587.33, 659.25, 783.99, 880, 783.99, 659.25, 783.99, 1046.5];

class DynamicBgmEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private timer: number | null = null;
  private step = 0;
  public layer: BgmLayer = 'base';
  public enabled = false;

  private ensureAudio(): boolean {
    if (typeof window === 'undefined') return false;
    if (!this.ctx) {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return false;
      this.ctx = new Ctx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.045;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return true;
  }

  public start() {
    if (!this.ensureAudio()) return;
    this.enabled = true;
    if (this.timer !== null) return;
    this.timer = window.setInterval(() => this.tick(), 210);
  }

  public stop() {
    this.enabled = false;
    if (this.timer !== null) {
      window.clearInterval(this.timer);
      this.timer = null;
    }
  }

  public toggle(): boolean {
    if (this.enabled) {
      this.stop();
      return false;
    }
    this.start();
    return true;
  }

  public setLayer(layer: BgmLayer) {
    this.layer = layer;
  }

  // Ducking -8dB durante Cut-Ins e Clashes de Hissatsu (GDD Seção 14)
  public duck(durationMs = 900) {
    if (!this.ctx || !this.masterGain || !this.enabled) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(0.018, now, 0.04);
    this.masterGain.gain.setTargetAtTime(0.045, now + durationMs / 1000, 0.12);
  }

  private playVoice(freq: number, dur: number, type: OscillatorType, vol: number) {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(vol, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  private tick() {
    if (!this.enabled || !this.ctx) return;
    const idx = this.step % 8;

    // Camada 1 (Base): baixo pulsante presente em todos os estados
    const bass = BASS_NOTES[idx]!;
    this.playVoice(bass, 0.18, 'triangle', 0.85);

    // Camada 2 (Heroica): melodia synth + contra-tempo na resolução/ataques
    if (this.layer === 'heroic' || this.layer === 'climax') {
      const lead = (this.layer === 'climax' ? LEAD_CLIMAX : LEAD_HEROIC)[idx]!;
      this.playVoice(lead, 0.15, 'square', 0.42);
    }

    // Camada 3 (Clímax Rodadas 10..12 / Gol de Ouro): arpejo agudo enérgico
    if (this.layer === 'climax' && this.step % 2 === 0) {
      const arp = LEAD_CLIMAX[(idx + 2) % 8]! * 1.5;
      this.playVoice(arp, 0.09, 'sawtooth', 0.25);
    }

    this.step++;
  }
}

export const bgm = new DynamicBgmEngine();
