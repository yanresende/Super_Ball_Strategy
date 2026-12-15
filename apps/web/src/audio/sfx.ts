import type { MatchEventKind } from '@raio-tatico/shared-engine';

// Motor de SFX 16-bit procedural (Web Audio API — zero assets externos)
class RetroSfxEngine {
  private ctx: AudioContext | null = null;
  public muted = false;

  private ensureCtx(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return null;
      this.ctx = new Ctx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private tone(
    freqStart: number,
    freqEnd: number,
    durationSec: number,
    type: OscillatorType = 'square',
    gainPeak = 0.08,
    delaySec = 0
  ) {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime + delaySec;
    // Pequena variação de pitch (+/- 4%) conforme GDD Seção 14
    const jitter = 0.96 + Math.random() * 0.08;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart * jitter, now);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd * jitter), now + durationSec);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  }

  public playUiClick() {
    this.tone(520, 680, 0.05, 'triangle', 0.05);
  }

  public playLockPlan() {
    this.tone(330, 440, 0.07, 'square', 0.07, 0);
    this.tone(440, 660, 0.09, 'square', 0.07, 0.06);
  }

  public playEvent(kind: MatchEventKind) {
    switch (kind) {
      case 'PLANS_REVEALED':
        // WHOOSH-CLACK!
        this.tone(180, 640, 0.14, 'sawtooth', 0.07, 0);
        this.tone(880, 440, 0.07, 'square', 0.08, 0.12);
        break;
      case 'TEAM_TACTIC_ACTIVATED':
        this.tone(262, 523, 0.15, 'sawtooth', 0.09, 0);
        this.tone(330, 659, 0.15, 'sawtooth', 0.09, 0.12);
        this.tone(392, 784, 0.28, 'square', 0.1, 0.24);
        break;
      case 'UNIT_MOVED':
        this.tone(220, 310, 0.06, 'triangle', 0.04);
        break;
      case 'FORMATION_SHIFT':
        this.tone(280, 340, 0.08, 'sine', 0.035);
        break;
      case 'PATH_COLLISION':
      case 'DUEL_RESOLVED':
      case 'LOOSE_BALL_CONTEST':
        this.tone(240, 90, 0.12, 'sawtooth', 0.09);
        break;
      case 'BALL_TRAJECTORY':
        this.tone(380, 560, 0.09, 'triangle', 0.06);
        break;
      case 'PASS_INTERCEPTED':
        this.tone(480, 220, 0.14, 'square', 0.08);
        break;
      case 'HISSATSU_CUTIN':
        this.tone(320, 920, 0.22, 'sawtooth', 0.09, 0);
        this.tone(640, 1280, 0.18, 'square', 0.07, 0.14);
        break;
      case 'HISSATSU_CLASH':
        this.tone(160, 80, 0.18, 'sawtooth', 0.11, 0);
        this.tone(520, 1100, 0.22, 'square', 0.09, 0.06);
        this.tone(240, 60, 0.24, 'sawtooth', 0.11, 0.2);
        break;
      case 'CHAIN_SHOT_LINKED':
        this.tone(440, 880, 0.12, 'square', 0.09, 0);
        this.tone(660, 1320, 0.18, 'sawtooth', 0.09, 0.1);
        break;
      case 'CRITICAL_TRIGGERED':
        // Estalo Relâmpago!
        this.tone(1200, 300, 0.08, 'sawtooth', 0.11, 0);
        this.tone(1500, 500, 0.12, 'square', 0.1, 0.06);
        this.tone(980, 1760, 0.16, 'sawtooth', 0.09, 0.13);
        break;
      case 'MIRACLE_SAVE':
        // Halo cristalino de Defesa Milagrosa
        this.tone(523, 784, 0.14, 'triangle', 0.09, 0);
        this.tone(784, 1046, 0.16, 'triangle', 0.09, 0.1);
        this.tone(1046, 1568, 0.28, 'sine', 0.09, 0.2);
        break;
      case 'GOAL_SCORED':
        // Fanfarra de Gol!
        this.tone(523, 523, 0.12, 'square', 0.1, 0);
        this.tone(659, 659, 0.12, 'square', 0.1, 0.11);
        this.tone(784, 784, 0.14, 'square', 0.1, 0.22);
        this.tone(1046, 1046, 0.38, 'sawtooth', 0.11, 0.35);
        break;
      case 'SAVE_MADE':
        this.tone(200, 360, 0.14, 'triangle', 0.08);
        break;
      case 'ORDER_CANCELLED_REFUND':
        // Escudo quebrando + chime de reembolso
        this.tone(360, 180, 0.09, 'sawtooth', 0.07, 0);
        this.tone(660, 880, 0.12, 'sine', 0.07, 0.09);
        break;
      case 'TIDE_EVENT':
      case 'TERRAIN_TRIGGERED':
        this.tone(280, 420, 0.16, 'sine', 0.07);
        break;
      default:
        break;
    }
  }
}

export const sfx = new RetroSfxEngine();
