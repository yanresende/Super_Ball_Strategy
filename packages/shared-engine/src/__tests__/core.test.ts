import { describe, it, expect } from 'vitest';
import {
  ALL_PLAYER_TEMPLATES,
  ALL_SCHOOL_IDS,
  DRAFT_CHARACTERS,
  TACTICAL_PUZZLES,
  TEAM_CAP_BUDGET,
  clampProbability,
  computeReachableTiles,
  createMatchState,
  createSeededRng,
  decodeSquadCode,
  encodeSquadCode,
  generateAiRoundPlan,
  getDefaultCustomSquad,
  getElementMultiplier,
  getFormationShiftPreviews,
  getSnakeDraftOrder,
  getTileAt,
  instantiateSchoolRoster,
  pickAiDraftCharacter,
  resolveSimultaneousRound,
  validateRoundPlan,
  validateSquad,
  type DraftCharacter,
  type RoundPlan,
} from '../index';

describe('shared-engine core math & squads (v3.1.0)', () => {
  it('aplica o ciclo elemental Fogo > Bosque > Vento > Terra > Fogo', () => {
    expect(getElementMultiplier('fire', 'wood')).toBe(1.2);
    expect(getElementMultiplier('wood', 'wind')).toBe(1.2);
    expect(getElementMultiplier('wind', 'earth')).toBe(1.2);
    expect(getElementMultiplier('earth', 'fire')).toBe(1.2);
    expect(getElementMultiplier('wood', 'fire')).toBe(0.8);
    expect(getElementMultiplier('fire', 'wind')).toBe(1.0);
  });

  it('mantém a curva RPG sempre entre 5% e 95%', () => {
    expect(clampProbability(0)).toBe(50);
    expect(clampProbability(20)).toBe(68);
    expect(clampProbability(100)).toBe(95);
    expect(clampProbability(-100)).toBe(5);
  });

  it('valida os 4 colégios oficiais (56 atletas únicos, índices 0..55) dentro do Cap 38', () => {
    expect(ALL_SCHOOL_IDS).toEqual(['estrela', 'cascata', 'pico_branco', 'trovao']);
    expect(ALL_PLAYER_TEMPLATES.length).toBe(56);

    const uniqueIdx = new Set(ALL_PLAYER_TEMPLATES.map((p) => p.catalogIndex));
    expect(uniqueIdx.size).toBe(56);

    for (const schoolId of ALL_SCHOOL_IDS) {
      const roster = instantiateSchoolRoster(schoolId, 'home');
      expect(validateSquad(roster).valid).toBe(true);
      const totalCap = roster.reduce((sum, u) => sum + u.capCost, 0);
      expect(totalCap).toBeLessThanOrEqual(TEAM_CAP_BUDGET);
    }
  });
});

describe('shared-engine simultaneous turn mechanics', () => {
  it('gera preview determinístico de FORMATION_SHIFT e executa na Subfase 1', () => {
    const state = createMatchState({ matchId: 'test_shift' });
    const previews = getFormationShiftPreviews(state, 'home', []);
    expect(previews.length).toBeGreaterThan(0);

    const emptyHome: RoundPlan = { roundNumber: 1, side: 'home', orders: [] };
    const emptyAway: RoundPlan = { roundNumber: 1, side: 'away', orders: [] };
    const res = resolveSimultaneousRound(state, emptyHome, emptyAway, createSeededRng('shift1'));

    expect(res.events.some((e) => e.kind === 'PLANS_REVEALED')).toBe(true);
    expect(res.events.some((e) => e.kind === 'FORMATION_SHIFT')).toBe(true);
    expect(res.nextState.roundNumber).toBe(2);
  });

  it('conecta Passe no Ponto Futuro com Sincronia de Corrida (+5%)', () => {
    const state = createMatchState({ matchId: 'test_lead_pass', initialSpirit: 20 });
    const carrier = state.units.find((u) => u.id === state.ball.carrierUnitId)!;
    const winger = state.units.find((u) => u.side === 'home' && u.positionLabel === 'PE')!;

    // Coloca ponta livre em (7, 1) para correr 2 tiles até (9, 1)
    winger.coord = { x: 7, y: 1 };
    const futureCoord = { x: 9, y: 1 };

    // Afasta rivais da linha e do ponto futuro
    for (const u of state.units) {
      if (u.side === 'away' && u.coord && u.coord.y <= 2) {
        u.coord = { x: 14, y: 7 };
      }
    }

    const homePlan: RoundPlan = {
      roundNumber: 1,
      side: 'home',
      orders: [
        { orderIndex: 1, type: 'PASS', actorId: carrier.id, targetUnitId: winger.id, targetCoord: futureCoord },
        { orderIndex: 2, type: 'MOVE', actorId: winger.id, moveTo: futureCoord },
      ],
    };
    const awayPlan: RoundPlan = { roundNumber: 1, side: 'away', orders: [] };

    expect(validateRoundPlan(state, homePlan).valid).toBe(true);
    const res = resolveSimultaneousRound(state, homePlan, awayPlan, createSeededRng('lead_ok'));
    const passEv = res.events.find((e) => e.kind === 'BALL_TRAJECTORY');
    expect(passEv).toBeDefined();
    expect(passEv?.payload.hasRunSync).toBe(true);
    expect(res.nextState.ball.carrierUnitId).toBe(winger.id);
  });

  it('garante custo zero na Ordem Defensiva Condicional quando não há chute', () => {
    const state = createMatchState({ matchId: 'test_cond_zero', initialSpirit: 20 });
    const awayGk = state.units.find((u) => u.side === 'away' && u.role === 'GK')!;

    const homePlan: RoundPlan = { roundNumber: 1, side: 'home', orders: [] };
    const awayPlan: RoundPlan = {
      roundNumber: 1,
      side: 'away',
      orders: [],
      conditionalDefense: {
        defenderId: awayGk.id,
        hissatsuId: 'escudo_vitorias_regias',
        triggerRule: 'ANY_SHOT',
      },
    };

    const res = resolveSimultaneousRound(state, homePlan, awayPlan, createSeededRng('cond_zero'));
    expect(res.nextState.teams.away.teamSpirit).toBe(20);
    const nextGk = res.nextState.units.find((u) => u.id === awayGk.id)!;
    expect(nextGk.stamina).toBe(8);
  });

  it('executa Fair Refund se o chutador perder a posse na Subfase 2', () => {
    const state = createMatchState({ matchId: 'test_refund', initialSpirit: 20 });
    const kael = state.units.find((u) => u.side === 'home' && u.templateId === 'estrela_kael')!;
    const rafa = state.units.find((u) => u.side === 'away' && u.templateId === 'cascata_rafa')!;

    kael.coord = { x: 11, y: 4 };
    rafa.coord = { x: 12, y: 4 };
    state.ball.carrierUnitId = kael.id;
    state.ball.coord = { ...kael.coord };
    // Garante que Rafa vença o desarme com folga
    rafa.stats.def = 150;

    const homePlan: RoundPlan = {
      roundNumber: 1,
      side: 'home',
      orders: [
        { orderIndex: 1, type: 'USE_HISSATSU', actorId: kael.id, hissatsuId: 'furacao_carmesim' },
      ],
    };
    const awayPlan: RoundPlan = {
      roundNumber: 1,
      side: 'away',
      orders: [
        { orderIndex: 1, type: 'TACKLE', actorId: rafa.id, targetUnitId: kael.id },
      ],
    };

    const res = resolveSimultaneousRound(state, homePlan, awayPlan, createSeededRng('refund_seed'));
    const stole = res.nextState.ball.carrierUnitId === rafa.id;
    expect(stole).toBe(true);
    expect(res.events.some((e) => e.kind === 'ORDER_CANCELLED_REFUND')).toBe(true);
    // Espírito do Furacão Carmesim (12) não foi gasto!
    expect(res.nextState.teams.home.teamSpirit).toBe(20);
  });

  it('simula uma partida completa de 24 rodadas (IA vs IA) com Intervalo na Rodada 12 e reinício no meio-campo', () => {
    let state = createMatchState({
      matchId: 'sim_24_rounds',
      homeSchool: 'estrela',
      awaySchool: 'cascata',
      arenaId: 'floresta_cachoeiras',
    });

    let sawHalftime = false;
    const rng = createSeededRng('full_match_v31');

    for (let safety = 0; safety < 28 && state.phase !== 'FINISHED'; safety++) {
      if (state.phase === 'HALFTIME') {
        sawHalftime = true;
        // No intervalo, a bola deve estar no meio-campo com saída do Visitante!
        const carrier = state.units.find((u) => u.id === state.ball.carrierUnitId);
        expect(carrier?.side).toBe('away');
        expect(state.ball.coord.x).toBe(10);
        expect(state.ball.coord.y).toBe(5);
        state = { ...state, phase: 'PLANNING' };
      }
      const homePlan = generateAiRoundPlan(state, 'home', rng);
      const awayPlan = generateAiRoundPlan(state, 'away', rng);
      const result = resolveSimultaneousRound(state, homePlan, awayPlan, rng);
      expect(result.events.length).toBeGreaterThan(0);
      state = result.nextState;
    }

    expect(sawHalftime).toBe(true);
    expect(state.phase).toBe('FINISHED');
    expect(state.matchMinute).toBe(90);
    expect(state.winner).not.toBeNull();
  });

  it('ativa Evento de Maré na Rodada 4 na Praia das Ondas e penaliza Areia Fofa (-1 MOV)', () => {
    const state = createMatchState({
      matchId: 'test_beach',
      homeSchool: 'estrela',
      awaySchool: 'cascata',
      arenaId: 'praia_ondas',
    });
    const winger = state.units.find((u) => u.side === 'home' && u.positionLabel === 'PE')!;
    winger.coord = { x: 5, y: 0 }; // Areia Fofa (MOV efetivo 5 -> 4)
    const reach = computeReachableTiles(state, winger);
    expect(reach.some((c) => c.x === 10 && c.y === 0)).toBe(false);

    // Simula Rodada 4 -> Y=10 vira Areia Firme!
    state.roundNumber = 4;
    const res = resolveSimultaneousRound(
      state,
      { roundNumber: 4, side: 'home', orders: [] },
      { roundNumber: 4, side: 'away', orders: [] },
      createSeededRng('tide4')
    );
    expect(res.events.some((e) => e.kind === 'TIDE_EVENT')).toBe(true);
    expect(getTileAt(res.nextState.tiles, { x: 7, y: 10 })?.terrain).toBe('firm_sand');
  });

  it('aplica deslize +1 tile no Gelo (Arena Glacial) e Núcleo de Energia na Cratera do Trovão', () => {
    // 1. Gelo: deslize +1 tile
    const iceMatch = createMatchState({
      matchId: 'test_ice',
      homeSchool: 'pico_branco',
      awaySchool: 'trovao',
      arenaId: 'pico_branco',
    });
    const yuri = iceMatch.units.find((u) => u.templateId === 'pico_yuri')!;
    yuri.coord = { x: 4, y: 3 };
    for (const u of iceMatch.units) {
      if (u.id !== yuri.id && u.coord && u.coord.y === 3 && u.coord.x >= 5 && u.coord.x <= 7) {
        u.coord = { x: 14, y: 7 };
      }
    }
    const iceRes = resolveSimultaneousRound(
      iceMatch,
      { roundNumber: 1, side: 'home', orders: [{ orderIndex: 1, type: 'MOVE', actorId: yuri.id, moveTo: { x: 6, y: 3 } }] },
      { roundNumber: 1, side: 'away', orders: [] },
      createSeededRng('ice1')
    );
    const yuriAfter = iceRes.nextState.units.find((u) => u.id === yuri.id)!;
    expect(yuriAfter.coord).toEqual({ x: 7, y: 3 });
    expect(iceRes.events.some((e) => e.kind === 'TERRAIN_TRIGGERED' && e.payload.terrain === 'ice')).toBe(true);

    // 2. Cratera do Trovão: Núcleo (4,2) dá +3 Espírito e -1 Fôlego
    const craterMatch = createMatchState({
      matchId: 'test_crater',
      homeSchool: 'trovao',
      awaySchool: 'pico_branco',
      arenaId: 'cratera_trovao',
      initialSpirit: 10,
    });
    const dante = craterMatch.units.find((u) => u.templateId === 'trovao_dante')!;
    dante.coord = { x: 2, y: 2 };
    for (const u of craterMatch.units) {
      if (u.id !== dante.id && u.coord && u.coord.x === 4 && u.coord.y === 2) {
        u.coord = { x: 4, y: 4 };
      }
    }
    const craterRes = resolveSimultaneousRound(
      craterMatch,
      { roundNumber: 1, side: 'home', orders: [{ orderIndex: 1, type: 'MOVE', actorId: dante.id, moveTo: { x: 4, y: 2 } }] },
      { roundNumber: 1, side: 'away', orders: [] },
      createSeededRng('crater1')
    );
    expect(craterRes.events.some((e) => e.kind === 'TERRAIN_TRIGGERED' && e.payload.terrain === 'energy_core')).toBe(true);
    expect(craterRes.nextState.teams.home.teamSpirit).toBe(13);
    expect(craterRes.nextState.units.find((u) => u.id === dante.id)!.stamina).toBe(7);
  });

  it('simula partida completa Pico Branco (3-5-2) vs Academia Trovão (4-4-2) na Cratera do Trovão', () => {
    let state = createMatchState({
      matchId: 'pico_vs_trovao',
      homeSchool: 'pico_branco',
      awaySchool: 'trovao',
      arenaId: 'cratera_trovao',
    });
    const rng = createSeededRng('pico_trovao_12');
    for (let i = 0; i < 28 && state.phase !== 'FINISHED'; i++) {
      if (state.phase === 'HALFTIME') state = { ...state, phase: 'PLANNING' };
      const res = resolveSimultaneousRound(
        state,
        generateAiRoundPlan(state, 'home', rng),
        generateAiRoundPlan(state, 'away', rng),
        rng
      );
      state = res.nextState;
    }
    expect(state.phase).toBe('FINISHED');
    expect(state.winner).not.toBeNull();
  });

  it('codifica e decodifica um elenco customizado em código compacto RT1 (Cap 38) e inicia partida', () => {
    const custom = getDefaultCustomSquad();
    // Mistura jogadores de colégios diferentes mantendo Cap <= 38 (troca GK Bruno(4) por Otto(4) e ATA Kael(4) por Dante(4))
    custom.unitCatalogIndexes[0] = 38; // Otto (Pico Branco GK, custo 4)
    custom.unitCatalogIndexes[9] = 42; // Dante (Trovão ATA, custo 4)
    custom.formation = '4-4-2';
    custom.stance = 'high_press';
    custom.teamTacticId = 'tempestade_pressao';

    const code = encodeSquadCode(custom);
    expect(code.startsWith('RT1-')).toBe(true);
    expect(code.length).toBe(20);

    const decoded = decodeSquadCode(code, 'Seleção Mix');
    expect(decoded.ok).toBe(true);
    if (decoded.ok) {
      expect(decoded.config.unitCatalogIndexes).toEqual(custom.unitCatalogIndexes);
      expect(decoded.config.formation).toBe('4-4-2');
      expect(decoded.config.teamTacticId).toBe('tempestade_pressao');

      const match = createMatchState({
        customHomeSquad: decoded.config,
        awaySchool: 'cascata',
      });
      expect(match.teams.home.schoolId).toBe('custom');
      expect(match.teams.home.displayName).toBe('Seleção Mix');
      expect(match.units.filter((u) => u.side === 'home' && !u.onBench).length).toBe(11);
    }

    // Checksum corrompido deve falhar
    const bad = decodeSquadCode(code.slice(0, -1) + (code.endsWith('A') ? 'B' : 'A'));
    expect(bad.ok).toBe(false);
  });

  it('ativa prorrogação Gol de Ouro ao empatar na Rodada 24 quando allowOvertime=true', () => {
    const state = createMatchState({
      matchId: 'test_golden_goal',
      homeSchool: 'estrela',
      awaySchool: 'cascata',
      allowOvertime: true,
    });
    state.roundNumber = 24;
    const res = resolveSimultaneousRound(
      state,
      { roundNumber: 24, side: 'home', orders: [] },
      { roundNumber: 24, side: 'away', orders: [] },
      createSeededRng('gg1')
    );
    expect(res.nextState.phase).toBe('PLANNING');
    expect(res.nextState.overtimeRound).toBe(1);
    expect(res.nextState.winner).toBeNull();
  });

  it('gera snapshots intermediários das subfases, respeita dificuldade da IA e valida os 3 Puzzles Táticos', () => {
    const state = createMatchState({ matchId: 'test_snap_ai' });
    const easyPlan = generateAiRoundPlan(state, 'home', createSeededRng('easy1'), 'easy');
    const tacticalPlan = generateAiRoundPlan(state, 'away', createSeededRng('tac1'), 'tactical');
    expect(easyPlan.orders.length).toBeLessThanOrEqual(2);
    expect(tacticalPlan.orders.length).toBeLessThanOrEqual(4);

    const res = resolveSimultaneousRound(state, easyPlan, tacticalPlan, createSeededRng('snap1'));
    expect(res.snapshots?.MOVEMENT_AND_SHIFT).toBeDefined();
    expect(res.snapshots?.DUELS_AND_CLASHES).toBeDefined();
    expect(res.snapshots?.PASSES_AND_SUBS).toBeDefined();
    expect(res.snapshots?.SHOTS_AND_GK).toBeDefined();

    expect(TACTICAL_PUZZLES.length).toBe(3);
    for (const pz of TACTICAL_PUZZLES) {
      const pState = pz.buildState();
      expect(pState.ball.carrierUnitId).not.toBeNull();
      expect(pz.fixedAwayPlan(pState).side).toBe('away');
    }
  });

  it('gera 100 personagens com Tiers S-C, executa Draft Serpente 11v11 e inicia partida válida', () => {
    expect(DRAFT_CHARACTERS.length).toBe(100);
    const tierS = DRAFT_CHARACTERS.filter((c) => c.tier === 'S');
    const tierC = DRAFT_CHARACTERS.filter((c) => c.tier === 'C');
    expect(tierS.length).toBeGreaterThan(10);
    expect(tierC.length).toBeGreaterThan(5);
    expect(Math.max(...tierS.map((c) => c.ovr))).toBeGreaterThan(Math.max(...tierC.map((c) => c.ovr)));

    const order = getSnakeDraftOrder(11);
    expect(order.length).toBe(22);

    const homePicked: DraftCharacter[] = [];
    const awayPicked: DraftCharacter[] = [];
    let pool = [...DRAFT_CHARACTERS];
    for (const side of order) {
      const chosen =
        side === 'home'
          ? pickAiDraftCharacter(pool, homePicked, awayPicked, '4-3-3')
          : pickAiDraftCharacter(pool, awayPicked, homePicked, '4-3-3');
      expect(chosen).not.toBeNull();
      if (side === 'home') homePicked.push(chosen!);
      else awayPicked.push(chosen!);
      pool = pool.filter((c) => c.id !== chosen!.id);
    }

    expect(homePicked.length).toBe(11);
    expect(awayPicked.length).toBe(11);
    expect(homePicked.some((c) => c.role === 'GK')).toBe(true);
    expect(awayPicked.some((c) => c.role === 'GK')).toBe(true);

    const draftMatch = createMatchState({
      matchId: 'test_draft_11v11',
      homeDraftIds: homePicked.map((c) => c.id),
      awayDraftIds: awayPicked.map((c) => c.id),
      homeFormation: '4-3-3',
      awayFormation: '4-3-3',
    });
    const homeStarters = draftMatch.units.filter((u) => u.side === 'home' && !u.onBench);
    const awayStarters = draftMatch.units.filter((u) => u.side === 'away' && !u.onBench);
    expect(homeStarters.length).toBe(11);
    expect(awayStarters.length).toBe(11);
    expect(draftMatch.ball.carrierUnitId).not.toBeNull();
  });

  it('executa Tabela de 1º Toque causal (A -> B -> C + Chute de primeira) mesmo planejada fora de ordem', () => {
    const state = createMatchState({ matchId: 'test_one_touch_combo', initialSpirit: 20 });
    const unitA = state.units.find((u) => u.id === state.ball.carrierUnitId)!;
    const unitB = state.units.find((u) => u.side === 'home' && u.positionLabel === 'MEI')!;
    const unitC = state.units.find((u) => u.side === 'home' && u.positionLabel === 'PE')!;

    unitA.coord = { x: 8, y: 5 };
    state.ball.coord = { x: 8, y: 5 };
    unitB.coord = { x: 11, y: 4 };
    unitC.coord = { x: 13, y: 3 };
    const futureC = { x: 15, y: 4 };

    // Afasta rivais da linha de passe
    for (const u of state.units) {
      if (u.side === 'away' && u.role !== 'GK' && u.coord) {
        u.coord = { x: 18, y: 9 };
      }
    }

    // Planejado intencionalmente "fora de ordem" (B passa antes de A no array!)
    const homePlan: RoundPlan = {
      roundNumber: 1,
      side: 'home',
      orders: [
        { orderIndex: 1, type: 'PASS', actorId: unitB.id, targetUnitId: unitC.id, targetCoord: futureC },
        { orderIndex: 2, type: 'PASS', actorId: unitA.id, targetUnitId: unitB.id, targetCoord: unitB.coord },
        {
          orderIndex: 3,
          type: 'SHOOT',
          actorId: unitC.id,
          moveTo: futureC,
          targetCoord: { x: 19, y: 5 },
        },
      ],
    };

    expect(validateRoundPlan(state, homePlan).valid).toBe(true);
    const res = resolveSimultaneousRound(
      state,
      homePlan,
      { roundNumber: 1, side: 'away', orders: [] },
      createSeededRng('onetouch_ok')
    );

    const passEvents = res.events.filter(
      (e) => e.kind === 'BALL_TRAJECTORY' && e.subphase === 'PASSES_AND_SUBS'
    );
    expect(passEvents.length).toBe(2);
    expect(passEvents[0]!.payload.passerId).toBe(unitA.id);
    expect(passEvents[1]!.payload.passerId).toBe(unitB.id);
    expect(res.events.some((e) => e.kind === 'GOAL_SCORED' || e.kind === 'SAVE_MADE')).toBe(true);
  });

  it('permite 2 aliados andarem na mesma direção (fila) e desvia de obstáculos na diagonal', () => {
    const state = createMatchState({ matchId: 'test_train_and_diag' });
    const a = state.units.find((u) => u.side === 'home' && u.positionLabel === 'MEI')!;
    const b = state.units.find((u) => u.side === 'home' && u.positionLabel === 'PE')!;
    const rival = state.units.find((u) => u.side === 'away' && u.positionLabel === 'VOL')!;

    // Afasta os demais para testar exatamente A atrás de B + rival bloqueando diagonal
    for (const u of state.units) {
      if (u.id !== a.id && u.id !== b.id && u.id !== rival.id && u.role !== 'GK' && u.coord) {
        u.coord = u.side === 'home' ? { x: 2, y: 1 } : { x: 17, y: 9 };
      }
    }

    // 1) A em (6,5) atrás de B em (7,5), ambos andando para a direita (A->(8,5), B->(9,5))
    //    Mesmo com A listado ANTES de B no plano!
    a.coord = { x: 6, y: 5 };
    b.coord = { x: 7, y: 5 };
    // 2) Rival em (7,4) — mas fora do caminho reto de A e B
    rival.coord = { x: 12, y: 2 };

    const resTrain = resolveSimultaneousRound(
      state,
      {
        roundNumber: 1,
        side: 'home',
        orders: [
          { orderIndex: 1, type: 'MOVE', actorId: a.id, moveTo: { x: 8, y: 5 } },
          { orderIndex: 2, type: 'MOVE', actorId: b.id, moveTo: { x: 9, y: 5 } },
        ],
      },
      { roundNumber: 1, side: 'away', orders: [] },
      createSeededRng('train1')
    );
    expect(resTrain.nextState.units.find((u) => u.id === a.id)!.coord).toEqual({ x: 8, y: 5 });
    expect(resTrain.nextState.units.find((u) => u.id === b.id)!.coord).toEqual({ x: 9, y: 5 });

    // 3) Movimento na diagonal desviando de rival em (9,5): A sai de (8,5) para (9,6) passando por (8,6)
    const state2 = resTrain.nextState;
    const a2 = state2.units.find((u) => u.id === a.id)!;
    const b2 = state2.units.find((u) => u.id === b.id)!;
    const r2 = state2.units.find((u) => u.id === rival.id)!;
    a2.coord = { x: 8, y: 5 };
    b2.coord = { x: 4, y: 2 };
    r2.coord = { x: 9, y: 5 }; // bloqueia direita direta

    const resDiag = resolveSimultaneousRound(
      state2,
      {
        roundNumber: 2,
        side: 'home',
        orders: [{ orderIndex: 1, type: 'MOVE', actorId: a2.id, moveTo: { x: 9, y: 6 } }],
      },
      { roundNumber: 2, side: 'away', orders: [] },
      createSeededRng('diag1')
    );
    expect(resDiag.nextState.units.find((u) => u.id === a2.id)!.coord).toEqual({ x: 9, y: 6 });
  });
});
