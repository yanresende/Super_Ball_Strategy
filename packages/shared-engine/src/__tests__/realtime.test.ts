import { describe, expect, it } from 'vitest';
import {
  RT_HALF_DURATION_SEC,
  RT_TOTAL_DURATION_SEC,
  activateHissatsuCard,
  canActivateHissatsuCardNow,
  computeTeamBonds,
  createMatchState,
  createRealTimeMatch,
  getArchetypeMultiplier,
  performQuickSub,
  resolveSlowMoDecision,
  resumeFromHalftime,
  setLivePosture,
  stepRealTimeMatch,
} from '../index';

describe('Fly High RealTimeMatchEngine & Team Bonds', () => {
  it('aplica ciclo de contra-jogo (+20%) dos 4 arquétipos', () => {
    expect(getArchetypeMultiplier('power', 'receive')).toBeCloseTo(1.2);
    expect(getArchetypeMultiplier('receive', 'quick')).toBeCloseTo(1.2);
    expect(getArchetypeMultiplier('quick', 'block')).toBeCloseTo(1.2);
    expect(getArchetypeMultiplier('block', 'power')).toBeCloseTo(1.2);
    expect(getArchetypeMultiplier('power', 'power')).toBe(1);
  });

  it('detecta vínculos de escola (3+) e duplas canônicas automaticamente', () => {
    const summary = computeTeamBonds([
      { id: 'mamoru-endou', name: 'Mamoru Endou', teams: ['Escola Raimon'], groups: [] },
      { id: 'heigorou-kabeyama', name: 'Heigorou Kabeyama', teams: ['Escola Raimon'], groups: [] },
      { id: 'shuuya-gouenji', name: 'Shuuya Gouenji', teams: ['Escola Raimon'], groups: [] },
      { id: 'yuuto-kidou', name: 'Yuuto Kidou', teams: ['Instituto Imperial'], groups: [] },
      { id: 'shirou-fubuki', name: 'Shirou Fubuki', teams: ['Alpina'], groups: [] },
    ]);

    const ids = summary.bonds.map((b) => b.id);
    expect(ids).toContain('school_raimon');
    expect(ids).toContain('duo_trovao_relampago');
    expect(ids).toContain('duo_fogo_cruzado');
    expect(ids).toContain('duo_muralha_raimon');
    expect(summary.modifiers.staminaDrainMult).toBeCloseTo(0.85);
    expect(summary.modifiers.moraleGainMult).toBeCloseTo(1.15);
    expect(summary.modifiers.gouenjiKidouShotBonus).toBeCloseTo(0.15);
    expect(summary.modifiers.gouenjiFubukiShotBonus).toBeCloseTo(0.18);
  });

  it('simula partida completa de 3 minutos (2x90s) em modo Auto com intervalo e estatísticas', () => {
    const base = createMatchState({
      homeSchool: 'estrela',
      awaySchool: 'cascata',
    });
    const rt = createRealTimeMatch(base, {
      localSide: 'home',
      controlMode: 'auto',
      speed: 2,
    });

    let sawHalftime = false;
    let steps = 0;
    while (rt.phase !== 'FINISHED' && steps < 4000) {
      stepRealTimeMatch(rt, 0.1);
      if (rt.phase === 'HALFTIME') {
        sawHalftime = true;
        expect(rt.elapsedSec).toBe(RT_HALF_DURATION_SEC);
        resumeFromHalftime(rt);
      }
      steps += 1;
    }

    expect(sawHalftime).toBe(true);
    expect(rt.phase).toBe('FINISHED');
    expect(rt.elapsedSec).toBe(RT_TOTAL_DURATION_SEC);
    expect(rt.teams.home.stats.shots + rt.teams.away.stats.shots).toBeGreaterThan(0);
    expect(rt.teams.home.stats.hissatsusUsed + rt.teams.away.stats.hissatsusUsed).toBeGreaterThan(0);
  });

  it('dispara janela slow-motion de 2s no modo Manual e resolve Hissatsu com VFX e Moral', () => {
    const base = createMatchState({
      homeSchool: 'estrela',
      awaySchool: 'trovao',
    });
    const rt = createRealTimeMatch(base, {
      localSide: 'home',
      controlMode: 'manual',
      speed: 1,
    });

    // Deixa todos titulares do home com 100% de carga para garantir trigger no primeiro duelo decisivo
    for (const u of Object.values(rt.units)) {
      if (u.unit.side === 'home' && !u.unit.onBench) {
        u.charge = 100;
      }
    }

    let triggeredPrompt = false;
    for (let i = 0; i < 400; i++) {
      stepRealTimeMatch(rt, 0.05);
      if (rt.slowMoPrompt) {
        triggeredPrompt = true;
        expect(rt.slowMoPrompt.totalSec).toBe(2.0);
        const moraleBefore = rt.teams.home.morale;
        resolveSlowMoDecision(rt, true);
        expect(rt.slowMoPrompt).toBeNull();
        expect(rt.activeClash).not.toBeNull();
        expect(rt.lastVfxEvent).not.toBeNull();
        expect(rt.teams.home.morale).toBeGreaterThanOrEqual(moraleBefore);
        break;
      }
    }

    expect(triggeredPrompt).toBe(true);
  });

  it('realiza substituição em 1 clique do banco com 100% de fôlego e postura ao vivo', () => {
    const base = createMatchState({
      homeSchool: 'estrela',
      awaySchool: 'cascata',
    });
    const rt = createRealTimeMatch(base, { localSide: 'home' });
    setLivePosture(rt, 'home', 'high_press');
    expect(rt.teams.home.posture).toBe('high_press');

    const starter = Object.values(rt.units).find(
      (u) => u.unit.side === 'home' && !u.unit.onBench && u.unit.role !== 'GK'
    )!;
    const bench = Object.values(rt.units).find(
      (u) => u.unit.side === 'home' && u.unit.onBench
    )!;
    starter.staminaPct = 22;

    performQuickSub(rt, 'home', starter.unit.id, bench.unit.id);
    expect(starter.unit.onBench).toBe(true);
    expect(bench.unit.onBench).toBe(false);
    expect(bench.staminaPct).toBe(100);
    expect(rt.teams.home.subsUsed).toBe(1);
  });

  it('bloqueia ativação de cartas de Hissatsu fora de contexto (sem bola / GK sem chute)', () => {
    const base = createMatchState({
      homeSchool: 'estrela',
      awaySchool: 'cascata',
    });
    const rt = createRealTimeMatch(base, { localSide: 'home' });
    rt.phase = 'BUILDUP';
    rt.possessionSide = 'home';

    const gk = Object.values(rt.units).find((u) => u.unit.side === 'home' && u.unit.role === 'GK')!;
    const fw = Object.values(rt.units).find((u) => u.unit.side === 'home' && u.unit.role === 'FW')!;
    gk.charge = 100;
    fw.charge = 100;
    rt.ball.carrierId = null;

    // GK não pode ativar durante ataque próprio
    expect(canActivateHissatsuCardNow(rt, gk.unit.id).ok).toBe(false);
    // Atacante sem a bola nos pés não pode ativar
    expect(canActivateHissatsuCardNow(rt, fw.unit.id).ok).toBe(false);
    activateHissatsuCard(rt, fw.unit.id);
    expect(fw.charge).toBe(100); // Não gastou carga

    // Com a bola nos pés, atacante pode ativar!
    rt.ball.carrierId = fw.unit.id;
    rt.ball.inFlight = false;
    expect(canActivateHissatsuCardNow(rt, fw.unit.id).ok).toBe(true);

    // GK só pode ativar quando o adversário está chutando ao gol!
    rt.possessionSide = 'away';
    rt.phase = 'SHOT_CLASH';
    expect(canActivateHissatsuCardNow(rt, gk.unit.id).ok).toBe(true);
  });

  it('IA tática adapta postura e formação dinamicamente quando está perdendo no fim', () => {
    const base = createMatchState({
      homeSchool: 'estrela',
      awaySchool: 'cascata',
    });
    const rt = createRealTimeMatch(base, { localSide: 'home', controlMode: 'auto', aiVsAi: true });
    rt.half = 2;
    rt.elapsedSec = 140; // 40s restantes
    rt.teams.home.score = 2;
    rt.teams.away.score = 0; // Away perdendo de 2x0 no fim!

    stepRealTimeMatch(rt, 0.05);
    expect(rt.teams.away.posture).toBe('high_press');
    expect(rt.teams.away.formation).toBe('3-5-2');
    expect(rt.teams.home.posture).toBe('counter');
    expect(rt.teams.home.formation).toBe('4-2-3-1');
  });
});
