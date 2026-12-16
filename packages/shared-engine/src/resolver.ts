import type {
  ElementType,
  GridCoord,
  MatchEvent,
  MatchEventKind,
  MatchState,
  PlannedOrder,
  PlayerHissatsu,
  PlayerUnit,
  ResolutionSubphase,
  RoundPlan,
  RoundResolutionResult,
  TeamSide,
} from './types';
import {
  GRID_HEIGHT,
  GRID_WIDTH,
  HALFTIME_AFTER_ROUND,
  HALFTIME_STAMINA_RECOVERY,
  MAX_ROUNDS,
  MAX_STAMINA,
  MAX_TEAM_SPIRIT,
  PLANNING_DURATION_MS,
  TEAM_TACTIC_META,
  TEAM_TACTIC_SPIRIT_COST,
  TIDE_TRIGGER_ROUNDS,
  getElementMultiplier,
  getGoalCenter,
  getOppositeSide,
  getTileAt,
  isInPenaltyBox,
  isInsideGrid,
  manhattanDistance,
  sameCoord,
} from './constants';
import { HISSATSU_LIBRARY } from './catalog';
import {
  type RngSource,
  computePassSuccessPct,
  computeShotPreview,
  createSeededRng,
  resolveFieldDuel,
  resolveShotDuel,
} from './math';
import {
  computeSingleUnitShift,
  findShortestPath,
  getEffectiveMoveRange,
} from './formation';
import {
  refreshStatusEffects,
  resetPositionsForKickoff,
  setupCornerKick,
} from './match';

function cloneState(state: MatchState): MatchState {
  return JSON.parse(JSON.stringify(state)) as MatchState;
}

function addSpirit(state: MatchState, side: TeamSide, amount: number): void {
  const team = state.teams[side];
  team.teamSpirit = Math.max(0, Math.min(MAX_TEAM_SPIRIT, team.teamSpirit + amount));
}

function spendStamina(unit: PlayerUnit, amount: number): void {
  if (amount <= 0) return;
  unit.stamina = Math.max(0, unit.stamina - amount);
  unit.spentStaminaLastTurn = true;
}

function getUnit(state: MatchState, id?: string | null): PlayerUnit | undefined {
  if (!id) return undefined;
  return state.units.find((u) => u.id === id);
}

function getPointsOnLine(a: GridCoord, b: GridCoord): GridCoord[] {
  const pts: GridCoord[] = [];
  let x0 = a.x;
  let y0 = a.y;
  const x1 = b.x;
  const y1 = b.y;
  const dx = Math.abs(x1 - x0);
  const dy = Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx - dy;

  while (!(x0 === x1 && y0 === y1)) {
    const e2 = 2 * err;
    if (e2 > -dy) {
      err -= dy;
      x0 += sx;
    }
    if (e2 < dx) {
      err += dx;
      y0 += sy;
    }
    if (!(x0 === x1 && y0 === y1)) {
      pts.push({ x: x0, y: y0 });
    }
  }
  return pts;
}

function findHissatsu(unit: PlayerUnit, hissatsuId?: string): PlayerHissatsu | undefined {
  if (!hissatsuId) return undefined;
  return unit.hissatsus.find((h) => h.hissatsuId === hissatsuId);
}

function canAffordHissatsu(
  state: MatchState,
  unit: PlayerUnit,
  h: PlayerHissatsu
): boolean {
  const team = state.teams[unit.side];
  if (h.remainingCooldown > 0) return false;
  if (h.maxUsesPerMatch !== undefined && h.usesSpent >= h.maxUsesPerMatch) return false;
  if (unit.stamina < h.staminaCost) return false;
  if (team.teamSpirit < h.spiritCost) return false;
  return true;
}

function consumeHissatsu(state: MatchState, unit: PlayerUnit, h: PlayerHissatsu): void {
  addSpirit(state, unit.side, -h.spiritCost);
  spendStamina(unit, h.staminaCost);
  h.remainingCooldown = h.cooldownTurns + 1; // Será decrementado no fim da rodada
  h.usesSpent += 1;
}

export function resolveSimultaneousRound(
  previousState: MatchState,
  homePlan: RoundPlan,
  awayPlan: RoundPlan,
  rng: RngSource = createSeededRng(`${previousState.matchId}_${previousState.roundNumber}`)
): RoundResolutionResult {
  const state = cloneState(previousState);
  const snapshots: Partial<Record<ResolutionSubphase, MatchState>> = {};
  const events: MatchEvent[] = [];
  let seq = 1;

  const pushEvent = (
    subphase: ResolutionSubphase,
    kind: MatchEventKind,
    animationBudgetMs: number,
    summary: string,
    payload: Record<string, unknown> = {}
  ) => {
    events.push({ seq: seq++, subphase, animationBudgetMs, kind, summary, payload });
  };

  // Marca quem já estava atordoado antes da rodada começar (para limpar no fim da rodada)
  const initiallyStunned = new Set(
    state.units
      .filter((u) => u.statusEffects.includes('stunned'))
      .map((u) => u.id)
  );
  const newlyStunned = new Set<string>();

  for (const u of state.units) {
    u.spentStaminaLastTurn = false;
  }

  // Aplica mudanças de Postura / Formação incluídas no plano
  if (homePlan.newStance) state.teams.home.stance = homePlan.newStance;
  if (homePlan.newFormation) state.teams.home.formation = homePlan.newFormation;
  if (awayPlan.newStance) state.teams.away.stance = awayPlan.newStance;
  if (awayPlan.newFormation) state.teams.away.formation = awayPlan.newFormation;

  // ============================================================================
  // EVENTO DE MARÉ (Praia das Ondas - Rodadas 4, 8 e 11)
  // ============================================================================
  if (state.arenaId === 'praia_ondas') {
    const bottomY = GRID_HEIGHT - 1;
    if ((TIDE_TRIGGER_ROUNDS as readonly number[]).includes(state.roundNumber)) {
      state.tideRemainingRounds = 2;
      for (const tile of state.tiles) {
        if (tile.y === bottomY) tile.terrain = 'firm_sand';
      }
      pushEvent(
        'TEAM_TACTIC',
        'TIDE_EVENT',
        700,
        `EVENTO DE MARÉ! Borda Y=${bottomY} virou Areia Firme (+10% passe rasteiro, mov normal) por 2 rodadas!`,
        { rowY: bottomY, durationRounds: 2 }
      );
    } else if (state.tideRemainingRounds && state.tideRemainingRounds > 0) {
      state.tideRemainingRounds -= 1;
      if (state.tideRemainingRounds === 0) {
        for (const tile of state.tiles) {
          if (tile.y === bottomY) tile.terrain = 'soft_sand';
        }
      }
    }
  }

  // ============================================================================
  // SUBFASE 0: REVELAÇÃO SIMULTÂNEA (0,6s)
  // ============================================================================
  pushEvent(
    'REVEAL',
    'PLANS_REVEALED',
    600,
    `Rodada ${state.roundNumber}: planos simultâneos revelados!`,
    {
      homeOrders: homePlan.orders.length,
      awayOrders: awayPlan.orders.length,
    }
  );

  // ============================================================================
  // SUBFASE 0.5: TÁTICA ESPECIAL DE TIME (1,4s)
  // ============================================================================
  const activeTactics: Partial<Record<TeamSide, string>> = {};
  const allPlanOrders: Array<{ side: TeamSide; order: PlannedOrder }> = [
    ...homePlan.orders.map((order) => ({ side: 'home' as TeamSide, order })),
    ...awayPlan.orders.map((order) => ({ side: 'away' as TeamSide, order })),
  ];

  for (const { side, order } of allPlanOrders) {
    if (order.type !== 'USE_TEAM_TACTIC') continue;
    const team = state.teams[side];
    const cap = getUnit(state, order.actorId);
    if (
      !cap ||
      !cap.isCaptain ||
      cap.statusEffects.includes('stunned') ||
      team.teamTacticUsed ||
      team.teamSpirit < TEAM_TACTIC_SPIRIT_COST
    ) {
      continue;
    }

    const tacticId = order.teamTacticId ?? team.teamTacticId;
    team.teamTacticUsed = true;
    addSpirit(state, side, -TEAM_TACTIC_SPIRIT_COST);
    activeTactics[side] = tacticId;

    pushEvent(
      'TEAM_TACTIC',
      'TEAM_TACTIC_ACTIVATED',
      1400,
      `${team.displayName} ativou Tática Especial: ${TEAM_TACTIC_META[tacticId].name}!`,
      { side, tacticId, captainId: cap.id }
    );

    // Efeito imediato de Espiral da Maré: empurra rivais em X=4..11 1 tile para trás
    if (tacticId === 'espiral_mare') {
      const enemySide = getOppositeSide(side);
      const pushDirX = side === 'home' ? 1 : -1;
      for (const rival of state.units) {
        if (rival.side !== enemySide || rival.onBench || !rival.coord || rival.role === 'GK') continue;
        if (rival.coord.x >= 4 && rival.coord.x <= 11) {
          const dest: GridCoord = {
            x: Math.max(1, Math.min(GRID_WIDTH - 2, rival.coord.x + pushDirX)),
            y: rival.coord.y,
          };
          const occupied = state.units.some(
            (u) => !u.onBench && u.id !== rival.id && sameCoord(u.coord, dest)
          );
          if (!occupied) {
            const from = { ...rival.coord };
            rival.coord = dest;
            if (state.ball.carrierUnitId === rival.id) {
              state.ball.coord = { ...dest };
            }
            pushEvent(
              'TEAM_TACTIC',
              'KNOCKBACK_UNIT',
              220,
              `${rival.name} foi empurrado pela Espiral da Maré!`,
              { unitId: rival.id, from, to: dest }
            );
          }
        }
      }
    }
  }

  // ============================================================================
  // SUBFASE 1: MOVIMENTOS TICK A TICK, PATH_COLLISION E FORMATION_SHIFT
  // ============================================================================
  snapshots.TEAM_TACTIC = cloneState(state);
  interface MoveTracker {
    unit: PlayerUnit;
    order: PlannedOrder;
    path: GridCoord[];
    stepIndex: number;
    effectiveMov: number;
    stopped: boolean;
    isTeleport: boolean;
    ignoresCollision: boolean;
  }

  const trackers: MoveTracker[] = [];
  const movedDistanceByUnit = new Map<string, number>();

  for (const { side, order } of allPlanOrders) {
    const unit = getUnit(state, order.actorId);
    if (!unit || unit.onBench || !unit.coord || unit.statusEffects.includes('stunned')) continue;
    if (!order.moveTo || sameCoord(order.moveTo, unit.coord)) continue;

    const bonusMov =
      activeTactics[side] === 'formacao_relampago' && (unit.role === 'FW' || unit.role === 'MF')
        ? 2
        : 0;
    const ignoresCollision =
      activeTactics[side] === 'formacao_relampago' && (unit.role === 'FW' || unit.role === 'MF');

    const hDef = order.hissatsuId ? HISSATSU_LIBRARY[order.hissatsuId] : undefined;
    const isTeleport = Boolean(hDef?.isTeleport);

    if (order.useSprint) {
      const sprintCost = state.teams[side].stance === 'high_press' ? 2 : 1;
      if (unit.stamina >= sprintCost) {
        spendStamina(unit, sprintCost);
      }
    }

    const effMov = getEffectiveMoveRange(unit, order.useSprint, bonusMov);
    const path =
      order.path && order.path.length > 0
        ? order.path
        : isTeleport
          ? [order.moveTo]
          : findShortestPath(state, unit, order.moveTo, effMov);

    if (path.length > 0) {
      trackers.push({
        unit,
        order,
        path,
        stepIndex: 0,
        effectiveMov: effMov,
        stopped: false,
        isTeleport,
        ignoresCollision,
      });
    }
  }

  const collisions: Array<{ unitAId: string; unitBId: string; coord: GridCoord }> = [];
  const collisionPairs = new Set<string>();
  const addCollision = (u1: PlayerUnit, u2: PlayerUnit, coord: GridCoord) => {
    const key = [u1.id, u2.id].sort().join('|');
    if (collisionPairs.has(key)) return;
    collisionPairs.add(key);
    collisions.push({ unitAId: u1.id, unitBId: u2.id, coord: { ...coord } });
    pushEvent(
      'MOVEMENT_AND_SHIFT',
      'PATH_COLLISION',
      300,
      `Colisão em rota: ${u1.name} vs ${u2.name}!`,
      { unitAId: u1.id, unitBId: u2.id, coord }
    );
  };

  const carrierSide = getUnit(state, state.ball.carrierUnitId)?.side;
  const compareMovePriority = (a: MoveTracker, b: MoveTracker): number => {
    if (a.effectiveMov !== b.effectiveMov) return b.effectiveMov - a.effectiveMov;
    const aHasBall = state.ball.carrierUnitId === a.unit.id ? 2 : a.unit.side === carrierSide ? 1 : 0;
    const bHasBall = state.ball.carrierUnitId === b.unit.id ? 2 : b.unit.side === carrierSide ? 1 : 0;
    if (aHasBall !== bHasBall) return bHasBall - aHasBall;
    const oddFavorsHome = state.roundNumber % 2 === 1;
    if (a.unit.side !== b.unit.side) {
      return (a.unit.side === 'home') === oddFavorsHome ? -1 : 1;
    }
    return a.unit.catalogIndex - b.unit.catalogIndex;
  };

  const maxTicks = trackers.reduce((m, t) => Math.max(m, t.path.length), 0);
  const movedStartPositions = new Map<string, GridCoord>();
  for (const t of trackers) {
    if (t.unit.coord) movedStartPositions.set(t.unit.id, { ...t.unit.coord });
  }

  for (let tick = 0; tick < maxTicks; tick++) {
    const active = trackers
      .filter((t) => !t.stopped && t.stepIndex < t.path.length)
      .sort(compareMovePriority);

    // Detecta Caso B (cruzamento de frente A: P1->P2 e B: P2->P1 no mesmo tick)
    for (let i = 0; i < active.length; i++) {
      const tA = active[i]!;
      if (tA.stopped || !tA.unit.coord) continue;
      const nextA = tA.path[tA.stepIndex]!;
      for (let j = i + 1; j < active.length; j++) {
        const tB = active[j]!;
        if (tB.stopped || !tB.unit.coord) continue;
        const nextB = tB.path[tB.stepIndex]!;
        if (sameCoord(nextA, tB.unit.coord) && sameCoord(nextB, tA.unit.coord)) {
          if (tA.unit.side !== tB.unit.side && !tA.ignoresCollision && !tB.ignoresCollision) {
            tA.stopped = true;
            tB.stopped = true;
            const involvesBall =
              state.ball.carrierUnitId === tA.unit.id || state.ball.carrierUnitId === tB.unit.id;
            if (involvesBall) {
              addCollision(tA.unit, tB.unit, tA.unit.coord);
            }
          }
        }
      }
    }

    const movedThisTick = new Set<string>();
    // Múltiplas mini-passadas no mesmo tick: resolve "fila na mesma direção" (A atrás de B indo pro mesmo lado)
    // sem travar o jogador de trás!
    let madeProgress = true;
    let miniPasses = 0;
    while (madeProgress && miniPasses < 6) {
      madeProgress = false;
      miniPasses++;

      for (const tr of active) {
        if (tr.stopped || !tr.unit.coord || movedThisTick.has(tr.unit.id) || tr.stepIndex >= tr.path.length) continue;
        const nextCoord = tr.path[tr.stepIndex];
        if (!nextCoord || !isInsideGrid(nextCoord)) {
          tr.stopped = true;
          continue;
        }

        const occupant = state.units.find(
          (u) => !u.onBench && u.id !== tr.unit.id && sameCoord(u.coord, nextCoord)
        );

        if (!occupant) {
          tr.unit.coord = { ...nextCoord };
          tr.stepIndex += 1;
          movedThisTick.add(tr.unit.id);
          madeProgress = true;
          movedDistanceByUnit.set(tr.unit.id, (movedDistanceByUnit.get(tr.unit.id) ?? 0) + 1);
          if (state.ball.carrierUnitId === tr.unit.id) {
            state.ball.coord = { ...nextCoord };
          }
        } else if (occupant.side === tr.unit.side) {
          // Caso C: aliado no tile
          const occTracker = active.find((other) => other.unit.id === occupant.id);
          if (
            occTracker &&
            !occTracker.stopped &&
            !movedThisTick.has(occTracker.unit.id) &&
            occTracker.stepIndex < occTracker.path.length
          ) {
            if (sameCoord(occTracker.path[occTracker.stepIndex], tr.unit.coord)) {
              // Permuta direta entre aliados em sentidos opostos
              const tmp = { ...tr.unit.coord };
              tr.unit.coord = { ...nextCoord };
              occupant.coord = tmp;
              tr.stepIndex += 1;
              occTracker.stepIndex += 1;
              movedThisTick.add(tr.unit.id);
              movedThisTick.add(occTracker.unit.id);
              madeProgress = true;
              if (state.ball.carrierUnitId === tr.unit.id) state.ball.coord = { ...tr.unit.coord };
              if (state.ball.carrierUnitId === occupant.id) state.ball.coord = { ...occupant.coord };
            } else {
              // Aliado vai sair dessa casa neste mesmo tick -> aguarda a próxima mini-passada!
              continue;
            }
          } else if (tr.stepIndex + 1 < tr.path.length) {
            // Aliado parado em casa intermediária: permite ultrapassar para o próximo tile livre do caminho!
            const hopCoord = tr.path[tr.stepIndex + 1]!;
            const hopOcc = state.units.find(
              (u) => !u.onBench && u.id !== tr.unit.id && sameCoord(u.coord, hopCoord)
            );
            if (isInsideGrid(hopCoord) && !hopOcc && (tr.unit.role !== 'GK' || isInPenaltyBox(hopCoord, tr.unit.side))) {
              tr.unit.coord = { ...hopCoord };
              tr.stepIndex += 2;
              movedThisTick.add(tr.unit.id);
              madeProgress = true;
              movedDistanceByUnit.set(tr.unit.id, (movedDistanceByUnit.get(tr.unit.id) ?? 0) + 2);
              if (state.ball.carrierUnitId === tr.unit.id) {
                state.ball.coord = { ...hopCoord };
              }
            } else {
              tr.stopped = true;
            }
          } else {
            tr.stopped = true;
          }
        } else {
          // Rival ocupando tile alvo
          if (tr.ignoresCollision) {
            tr.stepIndex += 1;
            movedThisTick.add(tr.unit.id);
            madeProgress = true;
            continue;
          }
          const involvesBall =
            state.ball.carrierUnitId === tr.unit.id || state.ball.carrierUnitId === occupant.id;
          tr.stopped = true;
          const occTracker = trackers.find((other) => other.unit.id === occupant.id);
          if (occTracker) occTracker.stopped = true;

          if (involvesBall) {
            // Caso A1: colisão com bola -> agenda PATH_COLLISION
            addCollision(tr.unit, occupant, tr.unit.coord);
          }
        }
      }
    }
  }

  for (const tr of trackers) {
    const start = movedStartPositions.get(tr.unit.id);
    if (start && tr.unit.coord && !sameCoord(start, tr.unit.coord)) {
      pushEvent(
        'MOVEMENT_AND_SHIFT',
        'UNIT_MOVED',
        260,
        `${tr.unit.name} moveu para (${tr.unit.coord.x},${tr.unit.coord.y}).`,
        {
          unitId: tr.unit.id,
          side: tr.unit.side,
          from: start,
          to: { ...tr.unit.coord },
          steps: movedDistanceByUnit.get(tr.unit.id) ?? 1,
          isTeleport: tr.isTeleport,
        }
      );

      // Placas de Gelo (Arena Glacial) ou Armadilha Polar (X=6..9): deslize +1 tile!
      const landedTile = getTileAt(state.tiles, tr.unit.coord);
      const enemySide = getOppositeSide(tr.unit.side);
      const polarSlide =
        activeTactics[enemySide] === 'armadilha_polar' &&
        tr.unit.coord.x >= 6 &&
        tr.unit.coord.x <= 9;
      if ((landedTile?.terrain === 'ice' || polarSlide) && !tr.isTeleport) {
        const dx = Math.sign(tr.unit.coord.x - start.x);
        const dy = dx === 0 ? Math.sign(tr.unit.coord.y - start.y) : 0;
        const slideCoord: GridCoord = { x: tr.unit.coord.x + dx, y: tr.unit.coord.y + dy };
        const canSlide =
          (dx !== 0 || dy !== 0) &&
          isInsideGrid(slideCoord) &&
          (tr.unit.role !== 'GK' || isInPenaltyBox(slideCoord, tr.unit.side)) &&
          !state.units.some((u) => !u.onBench && u.id !== tr.unit.id && sameCoord(u.coord, slideCoord));
        if (canSlide) {
          const fromSlide = { ...tr.unit.coord };
          tr.unit.coord = slideCoord;
          movedDistanceByUnit.set(tr.unit.id, (movedDistanceByUnit.get(tr.unit.id) ?? 0) + 1);
          if (state.ball.carrierUnitId === tr.unit.id) {
            state.ball.coord = { ...slideCoord };
          }
          pushEvent(
            'MOVEMENT_AND_SHIFT',
            'TERRAIN_TRIGGERED',
            220,
            `${tr.unit.name} deslizou +1 tile no gelo até (${slideCoord.x},${slideCoord.y})!`,
            { unitId: tr.unit.id, terrain: 'ice', from: fromSlide, to: slideCoord }
          );
        }
      }
    }
  }

  // Bola Solta: checa se 1 ou 2+ atletas chegaram ao tile da bola solta
  let looseBallContestants: PlayerUnit[] = [];
  if (state.ball.loose && !state.ball.carrierUnitId) {
    const looseCoord = state.ball.loose.coord;
    const arrived = state.units.filter(
      (u) =>
        !u.onBench &&
        !u.statusEffects.includes('stunned') &&
        u.coord &&
        manhattanDistance(u.coord, looseCoord) <= 1
    );
    const exactHome = arrived.find((u) => u.side === 'home' && sameCoord(u.coord, looseCoord));
    const exactAway = arrived.find((u) => u.side === 'away' && sameCoord(u.coord, looseCoord));
    const nearHome = exactHome ?? arrived.find((u) => u.side === 'home');
    const nearAway = exactAway ?? arrived.find((u) => u.side === 'away');

    if (nearHome && nearAway) {
      looseBallContestants = [nearHome, nearAway];
    } else if (nearHome || nearAway) {
      const winner = (nearHome ?? nearAway)!;
      winner.coord = { ...looseCoord };
      state.ball.carrierUnitId = winner.id;
      state.ball.loose = undefined;
      addSpirit(state, winner.side, 3);
      pushEvent(
        'MOVEMENT_AND_SHIFT',
        'UNIT_MOVED',
        220,
        `${winner.name} recolheu a Bola Solta! (+3 Espírito)`,
        { unitId: winner.id, to: looseCoord, pickedLooseBall: true }
      );
    }
  }

  // FORMATION_SHIFT determinístico para todos os atletas não comandados
  const commandedIds = new Set(allPlanOrders.map((item) => item.order.actorId).filter(Boolean));
  const shiftMoves: Array<{ unitId: string; from: GridCoord; to: GridCoord }> = [];

  for (const side of ['home', 'away'] as TeamSide[]) {
    const enemySide = getOppositeSide(side);
    if (activeTactics[enemySide] === 'espiral_mare') {
      continue; // Espiral da Maré anula FORMATION_SHIFT inimigo!
    }
    const candidates = state.units
      .filter((u) => u.side === side && !u.onBench && u.coord && !commandedIds.has(u.id))
      .sort((a, b) => a.catalogIndex - b.catalogIndex);

    for (const unit of candidates) {
      const occupied = state.units
        .filter((u) => !u.onBench && u.id !== unit.id && u.coord)
        .map((u) => u.coord!);
      const next = computeSingleUnitShift(state, unit, occupied);
      if (next && unit.coord) {
        const from = { ...unit.coord };
        unit.coord = next;
        if (state.ball.carrierUnitId === unit.id) {
          state.ball.coord = { ...next };
        }
        shiftMoves.push({ unitId: unit.id, from, to: next });
      }
    }
  }

  if (shiftMoves.length > 0) {
    pushEvent(
      'MOVEMENT_AND_SHIFT',
      'FORMATION_SHIFT',
      250,
      `Reorganização tática (${shiftMoves.length} atletas ajustaram posição).`,
      { moves: shiftMoves }
    );
  }

  // Tempestade de Pressão: rivais adjacentes a DF/VOL perdem -1 Fôlego
  for (const side of ['home', 'away'] as TeamSide[]) {
    if (activeTactics[side] !== 'tempestade_pressao') continue;
    const enemySide = getOppositeSide(side);
    const pressers = state.units.filter(
      (u) => u.side === side && !u.onBench && u.coord && (u.role === 'DF' || u.positionLabel === 'VOL')
    );
    for (const rival of state.units) {
      if (rival.side !== enemySide || rival.onBench || !rival.coord) continue;
      if (pressers.some((p) => manhattanDistance(p.coord!, rival.coord!) <= 1)) {
        spendStamina(rival, 1);
      }
    }
  }

  // ============================================================================
  // SUBFASE 2: DUELOS 1v1, BOLA SOLTA, HOLD, DRIBLES E DESARMES
  // ============================================================================
  snapshots.MOVEMENT_AND_SHIFT = cloneState(state);
  const holdingUnitIds = new Set<string>();
  const dispossessedUnitIds = new Set<string>();
  const freePassUnitIds = new Set<string>();

  for (const { side, order } of allPlanOrders) {
    if (order.type !== 'HOLD') continue;
    const u = getUnit(state, order.actorId);
    if (!u || u.onBench || u.statusEffects.includes('stunned')) continue;
    u.stamina = Math.min(MAX_STAMINA, u.stamina + 2);
    addSpirit(state, side, 3);
    holdingUnitIds.add(u.id);
    pushEvent(
      'DUELS_AND_CLASHES',
      'HOLD_EXECUTED',
      250,
      `${u.name} segurou a posição (+2 Fôlego, +3 Espírito).`,
      { unitId: u.id }
    );
  }

  // Disputa de Bola Solta
  if (looseBallContestants.length === 2 && state.ball.loose) {
    const [uA, uB] = looseBallContestants as [PlayerUnit, PlayerUnit];
    const outcome = resolveFieldDuel(state, uA, uB, 'loose_ball', rng);
    const winner = outcome.succeeded ? uA : uB;
    const loser = outcome.succeeded ? uB : uA;
    winner.coord = { ...state.ball.loose.coord };
    state.ball.carrierUnitId = winner.id;
    state.ball.coord = { ...state.ball.loose.coord };
    state.ball.loose = undefined;
    addSpirit(state, winner.side, 3);

    pushEvent(
      'DUELS_AND_CLASHES',
      'LOOSE_BALL_CONTEST',
      650,
      `Disputa de Bola Solta: ${winner.name} venceu ${loser.name} (${outcome.chancePercent}%)!`,
      { winnerId: winner.id, loserId: loser.id, outcome }
    );
  }

  // Coleta duelos explícitos (TACKLE / GO_AT / Hissatsu DR ou BL) + PATH_COLLISION
  const resolvedDuelPairs = new Set<string>();

  const runDuelBetween = (
    initiator: PlayerUnit,
    target: PlayerUnit,
    mode: 'dribble' | 'tackle',
    initOrder?: PlannedOrder,
    targetOrder?: PlannedOrder
  ) => {
    const pairKey = [initiator.id, target.id].sort().join('|');
    if (resolvedDuelPairs.has(pairKey)) return;
    resolvedDuelPairs.add(pairKey);

    let initHissatsu: PlayerHissatsu | undefined;
    if (initOrder?.hissatsuId) {
      const h = findHissatsu(initiator, initOrder.hissatsuId);
      if (h && (h.category === 'DR' || h.category === 'BL') && canAffordHissatsu(state, initiator, h)) {
        initHissatsu = h;
        consumeHissatsu(state, initiator, h);
      }
    }

    let targetHissatsu: PlayerHissatsu | undefined;
    if (targetOrder?.hissatsuId) {
      const h = findHissatsu(target, targetOrder.hissatsuId);
      if (h && (h.category === 'DR' || h.category === 'BL') && canAffordHissatsu(state, target, h)) {
        targetHissatsu = h;
        consumeHissatsu(state, target, h);
      }
    }

    if (initHissatsu && targetHissatsu) {
      pushEvent(
        'DUELS_AND_CLASHES',
        'HISSATSU_CLASH',
        1100,
        `CHOQUE DE HISSATSU: ${initHissatsu.name} vs ${targetHissatsu.name}!`,
        {
          attackerId: initiator.id,
          defenderId: target.id,
          atkHissatsuId: initHissatsu.hissatsuId,
          defHissatsuId: targetHissatsu.hissatsuId,
        }
      );
    } else if (initHissatsu || targetHissatsu) {
      const used = (initHissatsu ?? targetHissatsu)!;
      const user = initHissatsu ? initiator : target;
      pushEvent(
        'DUELS_AND_CLASHES',
        'HISSATSU_CUTIN',
        900,
        `${user.name} ativou ${used.name}!`,
        { unitId: user.id, hissatsuId: used.hissatsuId, element: used.element }
      );
    }

    // Custo de 1 Fôlego em duelo comum (Tackle/Go At) sem Hissatsu
    if (!initHissatsu && initOrder && (initOrder.type === 'TACKLE' || initOrder.type === 'GO_AT')) {
      spendStamina(initiator, 1);
    }

    const outcome = resolveFieldDuel(state, initiator, target, mode, rng, initHissatsu, targetHissatsu, {
      defenderHolding: holdingUnitIds.has(target.id),
      tacticBonusDef:
        activeTactics[target.side] === 'tempestade_pressao' &&
        (target.role === 'DF' || target.positionLabel === 'VOL'),
    });

    const winner = outcome.succeeded ? initiator : target;
    const loser = outcome.succeeded ? target : initiator;

    if (outcome.isCritical) {
      pushEvent(
        'DUELS_AND_CLASHES',
        'CRITICAL_TRIGGERED',
        450,
        `ESTALO RELÂMPAGO! Crítico de ${initiator.name}!`,
        { unitId: initiator.id }
      );
    }

    // Troca posse se o vencedor não era o portador
    const previousCarrierId = state.ball.carrierUnitId;
    if (previousCarrierId === loser.id) {
      state.ball.carrierUnitId = winner.id;
      if (winner.coord) state.ball.coord = { ...winner.coord };
      dispossessedUnitIds.add(loser.id);
    }

    // Perdedor fica Atordoado por 1 rodada
    if (!loser.statusEffects.includes('stunned')) {
      loser.statusEffects.push('stunned');
    }
    newlyStunned.add(loser.id);
    addSpirit(state, winner.side, 4);

    // Efeitos especiais de Hissatsu de Drible
    const winHissatsu = winner.id === initiator.id ? initHissatsu : targetHissatsu;
    if (winHissatsu) {
      const def = HISSATSU_LIBRARY[winHissatsu.hissatsuId];
      if (def?.grantsFreePass) {
        freePassUnitIds.add(winner.id);
      }
      if (def?.extraAdvanceTiles && winner.coord) {
        const dirX = winner.side === 'home' ? 1 : -1;
        for (let step = 0; step < def.extraAdvanceTiles; step++) {
          const nextPos: GridCoord = { x: winner.coord.x + dirX, y: winner.coord.y };
          if (
            isInsideGrid(nextPos) &&
            !state.units.some((u) => !u.onBench && u.id !== winner.id && sameCoord(u.coord, nextPos))
          ) {
            winner.coord = nextPos;
            if (state.ball.carrierUnitId === winner.id) {
              state.ball.coord = { ...nextPos };
            }
          }
        }
      }
    }

    pushEvent(
      'DUELS_AND_CLASHES',
      'DUEL_RESOLVED',
      550,
      `${winner.name} venceu o duelo contra ${loser.name} (${outcome.chancePercent}% — ${loser.name} Atordoado)!`,
      {
        winnerId: winner.id,
        loserId: loser.id,
        mode,
        outcome,
        stoleBall: previousCarrierId === loser.id,
      }
    );
  };

  // 2a. PATH_COLLISIONs da Subfase 1
  for (const col of collisions) {
    const uA = getUnit(state, col.unitAId);
    const uB = getUnit(state, col.unitBId);
    if (!uA || !uB) continue;
    const orderA = allPlanOrders.find((o) => o.order.actorId === uA.id)?.order;
    const orderB = allPlanOrders.find((o) => o.order.actorId === uB.id)?.order;
    const aHasBall = state.ball.carrierUnitId === uA.id;
    if (aHasBall) {
      runDuelBetween(uA, uB, 'dribble', orderA, orderB);
    } else {
      runDuelBetween(uB, uA, 'dribble', orderB, orderA);
    }
  }

  // 2b. Ordens explícitas de TACKLE / GO_AT / Hissatsu DR ou BL
  for (const { order } of allPlanOrders) {
    const actor = getUnit(state, order.actorId);
    if (!actor || actor.onBench || !actor.coord || actor.statusEffects.includes('stunned')) continue;

    const h = findHissatsu(actor, order.hissatsuId);
    const isDuelOrder =
      order.type === 'TACKLE' ||
      order.type === 'GO_AT' ||
      (order.type === 'USE_HISSATSU' && h && (h.category === 'DR' || h.category === 'BL'));
    if (!isDuelOrder) continue;

    const enemySide = getOppositeSide(actor.side);
    const target =
      getUnit(state, order.targetUnitId) ??
      state.units.find(
        (u) =>
          u.side === enemySide &&
          !u.onBench &&
          u.coord &&
          manhattanDistance(u.coord, actor.coord!) <= 1
      );

    if (target && target.coord && manhattanDistance(actor.coord, target.coord) <= 1) {
      const targetOrder = allPlanOrders.find((o) => o.order.actorId === target.id)?.order;
      const mode: 'dribble' | 'tackle' =
        state.ball.carrierUnitId === actor.id || order.type === 'GO_AT' || h?.category === 'DR'
          ? 'dribble'
          : 'tackle';
      runDuelBetween(actor, target, mode, order, targetOrder);
    }
  }

  // ============================================================================
  // SUBFASE 3: PASSES (INCLUSIVE PONTO FUTURO), LOBS E SUBSTITUIÇÕES (SUB)
  // ============================================================================
  snapshots.DUELS_AND_CLASHES = cloneState(state);
  const runSyncUnitIds = new Set<string>();

  // 3a. Substituições (SUB)
  for (const { side, order } of allPlanOrders) {
    if (order.type !== 'SUBSTITUTE') continue;
    const team = state.teams[side];
    const outUnit = getUnit(state, order.actorId);
    const inUnit = getUnit(state, order.benchInUnitId);
    if (!outUnit || !inUnit || outUnit.onBench || !inUnit.onBench || team.substitutionsLeft <= 0) {
      continue;
    }

    const pos = outUnit.coord ? { ...outUnit.coord } : null;
    const slot = outUnit.formationSlotIndex;
    outUnit.onBench = true;
    outUnit.coord = null;
    outUnit.formationSlotIndex = -1;

    inUnit.onBench = false;
    inUnit.coord = pos;
    inUnit.formationSlotIndex = slot;
    inUnit.stamina = MAX_STAMINA;
    inUnit.statusEffects = [];
    team.substitutionsLeft -= 1;

    if (state.ball.carrierUnitId === outUnit.id) {
      state.ball.carrierUnitId = inUnit.id;
    }

    pushEvent(
      'PASSES_AND_SUBS',
      'SUBSTITUTION_DONE',
      400,
      `Substituição (${team.shortTag}): entra ${inUnit.name} (8/8 Fôlego) no lugar de ${outUnit.name}.`,
      { side, outUnitId: outUnit.id, inUnitId: inUnit.id }
    );
  }

  // 3b. Passes e Lobs em fila causal (permite Tabela de 1º Toque A -> B -> C na mesma rodada!)
  const pendingPassOrders = allPlanOrders.filter(({ order }) => {
    const actor = getUnit(state, order.actorId);
    if (!actor || actor.onBench || !actor.coord) return false;
    const h = findHissatsu(actor, order.hissatsuId);
    return (
      order.type === 'PASS' ||
      order.type === 'LOB' ||
      (order.type === 'USE_HISSATSU' && h?.category === 'UTIL')
    );
  });

  const resolvedPassActorIds = new Set<string>();
  while (pendingPassOrders.length > 0) {
    // Prioriza sempre o passe de quem está com a bola neste instante (cadeia causal A -> B -> C)
    const readyIdx = pendingPassOrders.findIndex(
      ({ order }) =>
        state.ball.carrierUnitId === order.actorId &&
        !dispossessedUnitIds.has(order.actorId ?? '') &&
        !resolvedPassActorIds.has(order.actorId ?? '')
    );

    if (readyIdx < 0) {
      // Restantes nunca receberam a bola ou foram desarmados -> Fair Refund!
      for (const { order } of pendingPassOrders) {
        const actor = getUnit(state, order.actorId);
        if (!actor) continue;
        pushEvent(
          'PASSES_AND_SUBS',
          'ORDER_CANCELLED_REFUND',
          450,
          `PLANO QUEBRADO! Passe de ${actor.name} cancelado (100% de recursos preservados).`,
          { unitId: actor.id, reason: 'DISPOSSESSED' }
        );
      }
      break;
    }

    const { side, order } = pendingPassOrders.splice(readyIdx, 1)[0]!;
    const actor = getUnit(state, order.actorId);
    if (!actor || actor.onBench || !actor.coord) continue;
    resolvedPassActorIds.add(actor.id);
    const h = findHissatsu(actor, order.hissatsuId);

    const isLob = order.type === 'LOB' || order.hissatsuId === 'lancamento_torrente';
    let usedHissatsu: PlayerHissatsu | undefined;
    if (h && h.category === 'UTIL' && canAffordHissatsu(state, actor, h)) {
      usedHissatsu = h;
      consumeHissatsu(state, actor, h);
      pushEvent(
        'PASSES_AND_SUBS',
        'HISSATSU_CUTIN',
        750,
        `${actor.name} disparou ${h.name}!`,
        { unitId: actor.id, hissatsuId: h.hissatsuId, element: h.element }
      );
    } else if (isLob) {
      spendStamina(actor, 1);
    }

    const targetUnitHint = getUnit(state, order.targetUnitId);
    const targetCoord: GridCoord | undefined =
      order.targetCoord ?? (targetUnitHint?.coord ? { ...targetUnitHint.coord } : undefined);
    if (!targetCoord || !isInsideGrid(targetCoord)) continue;

    const fromCoord = { ...actor.coord };
    const enemySide = getOppositeSide(side);

    // 1) Leitura mental: rival ocupando exatamente targetCoord -> interceptação direta!
    const exactInterceptor = state.units.find(
      (u) =>
        u.side === enemySide &&
        !u.onBench &&
        !u.statusEffects.includes('stunned') &&
        sameCoord(u.coord, targetCoord)
    );
    if (exactInterceptor) {
      state.ball.carrierUnitId = exactInterceptor.id;
      state.ball.coord = { ...targetCoord };
      state.ball.isAerial = false;
      addSpirit(state, enemySide, 4);
      pushEvent(
        'PASSES_AND_SUBS',
        'PASS_INTERCEPTED',
        550,
        `INTERCEPTADO! ${exactInterceptor.name} leu o passe de ${actor.name}! (+4 Espírito)`,
        { passerId: actor.id, interceptorId: exactInterceptor.id, from: fromCoord, to: targetCoord }
      );
      continue;
    }

    // 2) Interceptação na linha reta para Passe Rasteiro (ignorado por LOB e Passe Relâmpago)
    const ignoresLine = Boolean(
      isLob || (usedHissatsu && HISSATSU_LIBRARY[usedHissatsu.hissatsuId]?.ignoresLineIntercept)
    );
    if (!ignoresLine) {
      const linePoints = getPointsOnLine(fromCoord, targetCoord);
      const lineInterceptor = state.units.find(
        (u) =>
          u.side === enemySide &&
          !u.onBench &&
          !u.statusEffects.includes('stunned') &&
          u.coord &&
          linePoints.some((pt) => sameCoord(pt, u.coord))
      );

      if (lineInterceptor && lineInterceptor.coord) {
        let defScore = lineInterceptor.stats.def + 10;
        if (activeTactics[enemySide] === 'tempestade_pressao') defScore = Math.round(defScore * 1.25);
        const passWinChance = Math.max(5, Math.min(95, Math.round(50 + (actor.stats.pas - defScore) * 0.9)));
        if (rng.roll100() > passWinChance) {
          state.ball.carrierUnitId = lineInterceptor.id;
          state.ball.coord = { ...lineInterceptor.coord };
          state.ball.isAerial = false;
          addSpirit(state, enemySide, 4);
          pushEvent(
            'PASSES_AND_SUBS',
            'PASS_INTERCEPTED',
            550,
            `INTERCEPTADO na linha por ${lineInterceptor.name}! (+4 Espírito)`,
            {
              passerId: actor.id,
              interceptorId: lineInterceptor.id,
              from: fromCoord,
              to: { ...lineInterceptor.coord },
            }
          );
          continue;
        }
      }
    }

    // 3) Receptor aliado presente no tile alvo (ponto futuro ou atual)?
    const receiver = state.units.find(
      (u) =>
        u.side === side &&
        u.id !== actor.id &&
        !u.onBench &&
        !u.statusEffects.includes('stunned') &&
        sameCoord(u.coord, targetCoord)
    );

    if (!receiver) {
      // Ponto futuro vazio -> Bola Solta!
      state.ball.carrierUnitId = null;
      state.ball.coord = { ...targetCoord };
      state.ball.isAerial = isLob;
      state.ball.loose = {
        coord: { ...targetCoord },
        fromEvent: 'LEAD_PASS_MISS',
        contestedByIds: [],
      };
      pushEvent(
        'PASSES_AND_SUBS',
        'BALL_TRAJECTORY',
        450,
        `Passe de ${actor.name} caiu em espaço vazio (${targetCoord.x},${targetCoord.y}) — Bola Solta!`,
        { from: fromCoord, to: targetCoord, isLob, looseBall: true }
      );
      continue;
    }

    const receiverRanSteps = movedDistanceByUnit.get(receiver.id) ?? 0;
    const hasRunSync = receiverRanSteps >= 2;
    const receiverMarked = state.units.some(
      (u) =>
        u.side === enemySide &&
        !u.onBench &&
        !u.statusEffects.includes('stunned') &&
        u.coord &&
        manhattanDistance(u.coord, targetCoord) <= 1
    );

    let passPct = computePassSuccessPct(state, actor, fromCoord, targetCoord, isLob, {
      receiverMarked,
      receiverIsolated: receiver.statusEffects.includes('isolated'),
      hasRunSync,
      hissatsuId: usedHissatsu?.hissatsuId,
    });

    if (!isLob && activeTactics[enemySide] === 'armadilha_polar') {
      const crossesIce = getPointsOnLine(fromCoord, targetCoord).some((p) => p.x >= 6 && p.x <= 9);
      if (crossesIce) passPct = Math.max(5, passPct - 35);
    }

    const passSucceeded = rng.roll100() <= passPct;
    if (passSucceeded) {
      state.ball.carrierUnitId = receiver.id;
      state.ball.coord = { ...targetCoord };
      state.ball.isAerial = isLob;
      state.ball.loose = undefined;
      if (hasRunSync) runSyncUnitIds.add(receiver.id);

      let spiritGain = state.teams[side].stance === 'possession' ? 3 : 2;
      if (usedHissatsu?.hissatsuId === 'passe_relampago') spiritGain += 2;
      addSpirit(state, side, spiritGain);

      pushEvent(
        'PASSES_AND_SUBS',
        'BALL_TRAJECTORY',
        450,
        `${actor.name} conectou ${isLob ? 'lançamento' : 'passe'} para ${receiver.name}${hasRunSync ? ' (Sincronia +5%!)' : ''}!`,
        {
          passerId: actor.id,
          receiverId: receiver.id,
          from: fromCoord,
          to: targetCoord,
          isLob,
          hasRunSync,
          passPct,
        }
      );
    } else {
      state.ball.carrierUnitId = null;
      state.ball.coord = { ...targetCoord };
      state.ball.isAerial = false;
      state.ball.loose = {
        coord: { ...targetCoord },
        fromEvent: 'LEAD_PASS_MISS',
        contestedByIds: [],
      };
      pushEvent(
        'PASSES_AND_SUBS',
        'BALL_TRAJECTORY',
        450,
        `${receiver.name} não dominou o passe (${passPct}%) — Bola Solta!`,
        { from: fromCoord, to: targetCoord, isLob, looseBall: true }
      );
    }
  }

  // Corrige subfase de qualquer evento de cut-in de passe que tenha saído com typo
  for (const ev of events) {
    if ((ev.subphase as string) === 'PASSES_AND_CLASHES') {
      ev.subphase = 'PASSES_AND_SUBS';
    }
  }

  // ============================================================================
  // SUBFASE 4: FINALIZAÇÕES, CHAIN SHOTS E DUELO DE GOLEIRO
  // ============================================================================
  snapshots.PASSES_AND_SUBS = cloneState(state);
  const usedChainSupportActorIds = new Set<string>();
  let goalScoredThisRound = false;
  let cornerTriggeredThisRound = false;

  for (const { side, order } of allPlanOrders) {
    const shooter = getUnit(state, order.actorId);
    if (!shooter || shooter.onBench || !shooter.coord) continue;
    const shotHissatsuCandidate = findHissatsu(shooter, order.hissatsuId);
    const isShotOrder =
      order.type === 'SHOOT' ||
      (order.type === 'USE_HISSATSU' && shotHissatsuCandidate?.category === 'CH');
    if (!isShotOrder) continue;

    // Fair Refund se chutador não tem a bola (desarmado na Subfase 2 ou passe falhou na Subfase 3)
    if (state.ball.carrierUnitId !== shooter.id || shooter.statusEffects.includes('stunned')) {
      pushEvent(
        'SHOTS_AND_GK',
        'ORDER_CANCELLED_REFUND',
        450,
        `PLANO QUEBRADO! Chute de ${shooter.name} cancelado (100% de Espírito e Fôlego preservados).`,
        { unitId: shooter.id, hissatsuId: order.hissatsuId, reason: 'NO_BALL' }
      );
      continue;
    }

    const defSide = getOppositeSide(side);
    const gk = state.units.find((u) => u.side === defSide && u.role === 'GK' && !u.onBench);
    const goalCenter = getGoalCenter(defSide);
    const fromCoord = { ...shooter.coord };

    let shotHissatsu: PlayerHissatsu | undefined;
    if (shotHissatsuCandidate && canAffordHissatsu(state, shooter, shotHissatsuCandidate)) {
      const def = HISSATSU_LIBRARY[shotHissatsuCandidate.hissatsuId];
      let coopOk = true;
      if (def?.requiresCoopPartner) {
        const partner =
          getUnit(state, order.partnerUnitId) ??
          state.units.find(
            (ally) =>
              ally.side === side &&
              ally.id !== shooter.id &&
              !ally.onBench &&
              !ally.statusEffects.includes('stunned') &&
              ally.coord &&
              manhattanDistance(ally.coord, fromCoord) <= 2 &&
              ally.stamina >= (def.partnerStaminaCost ?? 1)
          );
        if (partner) {
          spendStamina(partner, def.partnerStaminaCost ?? 1);
        } else {
          coopOk = false;
        }
      }
      if (coopOk) {
        shotHissatsu = shotHissatsuCandidate;
        consumeHissatsu(state, shooter, shotHissatsu);
      }
    }

    const shotDef = shotHissatsu ? HISSATSU_LIBRARY[shotHissatsu.hissatsuId] : undefined;

    // Checa bloqueadores na trajetória do chute
    let blockerReductionFactor = 1.0;
    let chainBlocked = false;
    if (!shotDef?.isLobParabola) {
      const shotLine = getPointsOnLine(fromCoord, goalCenter);
      const blockers = state.units.filter(
        (u) =>
          u.side === defSide &&
          u.role !== 'GK' &&
          !u.onBench &&
          !u.statusEffects.includes('stunned') &&
          u.coord &&
          shotLine.some((pt) => sameCoord(pt, u.coord))
      );

      if (blockers.length > 0) {
        const primaryBlocker = blockers[0]!;
        const defPlan = defSide === 'home' ? homePlan : awayPlan;
        const condDef = defPlan.conditionalDefense;
        let usedBlockHissatsu: PlayerHissatsu | undefined;

        if (condDef && condDef.defenderId === primaryBlocker.id) {
          const bh = findHissatsu(primaryBlocker, condDef.hissatsuId);
          if (bh && bh.category === 'BL' && canAffordHissatsu(state, primaryBlocker, bh)) {
            usedBlockHissatsu = bh;
            consumeHissatsu(state, primaryBlocker, bh);
          }
        }

        if (usedBlockHissatsu) {
          const bDef = HISSATSU_LIBRARY[usedBlockHissatsu.hissatsuId];
          const rawRed = (bDef?.blockReductionPct ?? 30) / 100;
          blockerReductionFactor = 1 - (shotDef?.hissatsuId === 'lanca_gelo' ? rawRed * 0.5 : rawRed);
          if (bDef?.blocksChainShot) chainBlocked = true;
          pushEvent(
            'SHOTS_AND_GK',
            'HISSATSU_CUTIN',
            700,
            `${primaryBlocker.name} bloqueou a rota com ${usedBlockHissatsu.name}!`,
            { unitId: primaryBlocker.id, hissatsuId: usedBlockHissatsu.hissatsuId }
          );
        } else if (shotDef?.pushesBlocker && primaryBlocker.coord) {
          // Furacão Carmesim empurra 1 bloqueador comum para o lado!
          const pushY = primaryBlocker.coord.y < 4 ? Math.max(0, primaryBlocker.coord.y - 1) : Math.min(8, primaryBlocker.coord.y + 1);
          const fromB = { ...primaryBlocker.coord };
          primaryBlocker.coord = { x: primaryBlocker.coord.x, y: pushY };
          pushEvent(
            'SHOTS_AND_GK',
            'KNOCKBACK_UNIT',
            300,
            `${shotHissatsu!.name} empurrou ${primaryBlocker.name} para o lado!`,
            { unitId: primaryBlocker.id, from: fromB, to: { ...primaryBlocker.coord } }
          );
        } else {
          blockerReductionFactor = shotDef?.hissatsuId === 'lanca_gelo' ? 0.92 : 0.85;
        }
      }
    }

    // Checa CHAIN_SUPPORT (Apoio de Corrente de Chute simultâneo)
    let chainBonusRatio: number | undefined;
    let chainElement: ElementType | undefined;
    let shotOrigin = fromCoord;

    if (shotHissatsu && !chainBlocked) {
      const chainOrderEntry = allPlanOrders.find(
        (item) =>
          item.side === side &&
          item.order.type === 'CHAIN_SUPPORT' &&
          (!item.order.linkedShooterId || item.order.linkedShooterId === shooter.id)
      );
      if (chainOrderEntry) {
        const chainUnit = getUnit(state, chainOrderEntry.order.actorId);
        const chainH = chainUnit ? findHissatsu(chainUnit, chainOrderEntry.order.hissatsuId) : undefined;
        if (
          chainUnit &&
          chainUnit.coord &&
          !chainUnit.statusEffects.includes('stunned') &&
          chainH &&
          chainH.category === 'CH' &&
          canAffordHissatsu(state, chainUnit, chainH)
        ) {
          consumeHissatsu(state, chainUnit, chainH);
          usedChainSupportActorIds.add(chainUnit.id);
          chainBonusRatio = chainH.hissatsuId === 'bicicleta_relampago' ? 0.5 : 0.35;
          chainElement = chainH.element;
          shotOrigin = { ...chainUnit.coord };
          addSpirit(state, side, 4);
          pushEvent(
            'SHOTS_AND_GK',
            'CHAIN_SHOT_LINKED',
            750,
            `CHAIN SHOT! ${chainUnit.name} emendou ${chainH.name} (+${Math.round(chainBonusRatio * 100)}% PE)!`,
            {
              shooter1Id: shooter.id,
              shooter2Id: chainUnit.id,
              hissatsu1Id: shotHissatsu.hissatsuId,
              hissatsu2Id: chainH.hissatsuId,
              newElement: chainElement,
            }
          );
        }
      }
    }

    // Avalia Ordem Defensiva Condicional do GK (Bloco 5)
    let gkHissatsu: PlayerHissatsu | undefined;
    const defPlan = defSide === 'home' ? homePlan : awayPlan;
    if (gk && defPlan.conditionalDefense && defPlan.conditionalDefense.defenderId === gk.id) {
      const cond = defPlan.conditionalDefense;
      const gkH = findHissatsu(gk, cond.hissatsuId);
      if (gkH && gkH.category === 'GK' && canAffordHissatsu(state, gk, gkH)) {
        const basePreview = computeShotPreview(state, shooter, shotOrigin, shotHissatsu, null, {
          hasRunSync: runSyncUnitIds.has(shooter.id),
          chainBonusRatio,
          chainElement,
          blockerReductionFactor,
        });
        const atkElem = chainElement ?? shotHissatsu?.element ?? shooter.element;
        const hasElemAdv = getElementMultiplier(atkElem, gk.element) > 1.0;

        const shouldTrigger =
          cond.triggerRule === 'ANY_SHOT' ||
          (cond.triggerRule === 'HISSATSU_ONLY' && Boolean(shotHissatsu)) ||
          (cond.triggerRule === 'DANGEROUS_THREAT' && (hasElemAdv || basePreview.chancePercent >= 55));

        if (shouldTrigger) {
          gkHissatsu = gkH;
          consumeHissatsu(state, gk, gkH);
        }
      }
    }

    // Espetáculo de Cut-In / Split-Screen Clash
    if (shotHissatsu && gkHissatsu && gk) {
      pushEvent(
        'SHOTS_AND_GK',
        'HISSATSU_CLASH',
        1250,
        `DUELO ÉPICO: ${shotHissatsu.name} vs ${gkHissatsu.name}!`,
        {
          shooterId: shooter.id,
          gkId: gk.id,
          shotHissatsuId: shotHissatsu.hissatsuId,
          gkHissatsuId: gkHissatsu.hissatsuId,
        }
      );
    } else if (shotHissatsu) {
      pushEvent(
        'SHOTS_AND_GK',
        'HISSATSU_CUTIN',
        950,
        `${shooter.name} disparou ${shotHissatsu.name}!`,
        { unitId: shooter.id, hissatsuId: shotHissatsu.hissatsuId, element: shotHissatsu.element }
      );
    } else if (gkHissatsu && gk) {
      pushEvent(
        'SHOTS_AND_GK',
        'HISSATSU_CUTIN',
        850,
        `${gk.name} ativou ${gkHissatsu.name} (Ordem Condicional)!`,
        { unitId: gk.id, hissatsuId: gkHissatsu.hissatsuId, element: gkHissatsu.element }
      );
    }

    // Espírito por tentar finalização
    addSpirit(state, side, 3);

    const outcome = resolveShotDuel(state, shooter, shotOrigin, rng, shotHissatsu, gkHissatsu, {
      hasRunSync: runSyncUnitIds.has(shooter.id),
      chainBonusRatio,
      chainElement,
      blockerReductionFactor,
    });

    pushEvent(
      'SHOTS_AND_GK',
      'BALL_TRAJECTORY',
      500,
      `Chute de ${shooter.name} ao gol (${outcome.chancePercent}% de chance)!`,
      {
        shooterId: shooter.id,
        from: shotOrigin,
        to: goalCenter,
        isShot: true,
        chancePercent: outcome.chancePercent,
        element: chainElement ?? shotHissatsu?.element ?? shooter.element,
      }
    );

    if (outcome.isCritical) {
      pushEvent(
        'SHOTS_AND_GK',
        'CRITICAL_TRIGGERED',
        550,
        `ESTALO RELÂMPAGO! Chute Crítico (+30% PE) de ${shooter.name}!`,
        { unitId: shooter.id }
      );
    }

    if (outcome.succeeded) {
      state.teams[side].score += 1;
      addSpirit(state, defSide, 6); // +6 Espírito para o time que sofre gol
      state.lastGoalBy = side;
      goalScoredThisRound = true;

      pushEvent(
        'SHOTS_AND_GK',
        'GOAL_SCORED',
        1200,
        `GOOOOL! ${shooter.name} marca para ${state.teams[side].displayName}! (${state.teams.home.score} - ${state.teams.away.score})`,
        {
          scoringSide: side,
          shooterId: shooter.id,
          hissatsuName: shotHissatsu?.name ?? null,
          outcome,
          score: { home: state.teams.home.score, away: state.teams.away.score },
        }
      );

      resetPositionsForKickoff(state, defSide);
      break;
    } else {
      // Defesa do GK!
      const gkDef = gkHissatsu ? HISSATSU_LIBRARY[gkHissatsu.hissatsuId] : undefined;
      if (outcome.isMiracleSave && gk) {
        gk.stamina = Math.min(MAX_STAMINA, gk.stamina + 2);
        addSpirit(state, defSide, 5);
        pushEvent(
          'SHOTS_AND_GK',
          'MIRACLE_SAVE',
          900,
          `DEFESA MILAGROSA! ${gk.name} parou o impossível! (+2 Fôlego, +5 Espírito)`,
          { gkId: gk.id, outcome }
        );
      } else {
        addSpirit(state, defSide, 4);
      }

      if (gkHissatsu?.hissatsuId === 'escudo_vitorias_regias') addSpirit(state, defSide, 2);
      if (gkHissatsu?.hissatsuId === 'mao_sismica') addSpirit(state, defSide, 3);
      if (!gkHissatsu && shotDef?.drainsGkStamina && gk) {
        spendStamina(gk, shotDef.drainsGkStamina);
      }

      pushEvent(
        'SHOTS_AND_GK',
        'SAVE_MADE',
        650,
        `${gk?.name ?? 'Goleiro'} defendeu o chute de ${shooter.name} (rolagem ${outcome.rolledValue} vs ${outcome.chancePercent}%)!`,
        { gkId: gk?.id, shooterId: shooter.id, outcome }
      );

      const reboundCancelled = Boolean(outcome.isMiracleSave || gkDef?.cancelsRebound);

      if (gkDef?.autoLobOnSave && gk && gk.coord) {
        // Vórtice das Marés: LOB automático de até 8 tiles para um aliado avançado
        const allyTarget = state.units
          .filter((u) => u.side === defSide && !u.onBench && u.role !== 'GK' && u.coord)
          .sort((a, b) =>
            defSide === 'home' ? b.coord!.x - a.coord!.x : a.coord!.x - b.coord!.x
          )[0];
        if (allyTarget && allyTarget.coord) {
          state.ball.carrierUnitId = allyTarget.id;
          state.ball.coord = { ...allyTarget.coord };
          state.ball.isAerial = true;
          pushEvent(
            'SHOTS_AND_GK',
            'BALL_TRAJECTORY',
            450,
            `Vórtice das Marés lançou contra-ataque automático para ${allyTarget.name}!`,
            { from: { ...gk.coord }, to: { ...allyTarget.coord }, isLob: true }
          );
        }
      } else if (
        !reboundCancelled &&
        (shotHissatsu || outcome.effectivePowerAtk >= 110) &&
        rng.roll100() <= 20
      ) {
        // Escanteio Cinematográfico!
        const midY = Math.floor(GRID_HEIGHT / 2);
        const cornerY = shotOrigin.y <= midY ? 0 : GRID_HEIGHT - 1;
        const cornerInfo = setupCornerKick(state, side, cornerY);
        cornerTriggeredThisRound = true;
        pushEvent(
          'SHOTS_AND_GK',
          'CORNER_SETUP',
          650,
          `ESCANTEIO CINEMATOGRÁFICO para ${state.teams[side].displayName}!`,
          { attackingSide: side, ...cornerInfo }
        );
      } else if (!reboundCancelled && outcome.chancePercent >= 45 && rng.roll100() <= 35 && gk?.coord) {
        // Rebote -> Bola Solta na área!
        const rebX = defSide === 'home' ? 2 : GRID_WIDTH - 3;
        const rebY = Math.max(3, Math.min(GRID_HEIGHT - 4, gk.coord.y + (rng.next() < 0.5 ? -1 : 1)));
        const reboundCoord: GridCoord = { x: rebX, y: rebY };
        state.ball.carrierUnitId = null;
        state.ball.coord = reboundCoord;
        state.ball.isAerial = false;
        state.ball.loose = {
          coord: reboundCoord,
          fromEvent: 'REBOUND',
          contestedByIds: [],
        };
        pushEvent(
          'SHOTS_AND_GK',
          'REBOUND_TRIGGERED',
          500,
          `REBOTE! Bola Solta na Grande Área em (${reboundCoord.x},${reboundCoord.y})!`,
          { coord: reboundCoord }
        );
      } else if (gk && gk.coord) {
        // Defesa limpa: GK fica com a bola
        state.ball.carrierUnitId = gk.id;
        state.ball.coord = { ...gk.coord };
        state.ball.isAerial = false;
        state.ball.loose = undefined;
      }
    }
  }

  // Fair Refund para qualquer CHAIN_SUPPORT não utilizado
  for (const { order } of allPlanOrders) {
    if (order.type === 'CHAIN_SUPPORT' && order.actorId && !usedChainSupportActorIds.has(order.actorId)) {
      const u = getUnit(state, order.actorId);
      pushEvent(
        'SHOTS_AND_GK',
        'ORDER_CANCELLED_REFUND',
        350,
        `Apoio de Corrente de ${u?.name ?? 'Atleta'} não disparado — 100% reembolsado.`,
        { unitId: order.actorId, reason: 'CHAIN_UNTRIGGERED' }
      );
    }
  }

  // Cratera do Trovão: Núcleos de Energia (+3 Espírito ao custo de -1 Fôlego)
  if (state.arenaId === 'cratera_trovao') {
    for (const { side, order } of allPlanOrders) {
      const actor = getUnit(state, order.actorId);
      if (!actor || actor.onBench || !actor.coord || actor.stamina < 1) continue;
      const tile = getTileAt(state.tiles, actor.coord);
      if (tile?.terrain === 'energy_core') {
        addSpirit(state, side, 3);
        spendStamina(actor, 1);
        pushEvent(
          'SHOTS_AND_GK',
          'TERRAIN_TRIGGERED',
          260,
          `${actor.name} absorveu o Núcleo de Energia (+3 Espírito, -1 Fôlego)!`,
          { unitId: actor.id, terrain: 'energy_core', coord: { ...actor.coord } }
        );
      }
    }
  }

  // ============================================================================
  // ENCERRAMENTO DA RODADA
  // ============================================================================
  for (const unit of state.units) {
    // Decrementa recargas de Hissatsu
    for (const h of unit.hissatsus) {
      if (h.remainingCooldown > 0) h.remainingCooldown -= 1;
    }
    // Recupera +1 Fôlego se não gastou Fôlego nesta rodada
    if (!unit.onBench && !unit.spentStaminaLastTurn) {
      unit.stamina = Math.min(MAX_STAMINA, unit.stamina + 1);
    }
    // Limpa atordoamento anterior que já cumpriu sua 1 rodada de punição
    if (initiallyStunned.has(unit.id) && !newlyStunned.has(unit.id)) {
      unit.statusEffects = unit.statusEffects.filter((s) => s !== 'stunned');
    }
  }

  state.teams.home.planCommitted = false;
  state.teams.away.planCommitted = false;

  const finishedRound = state.roundNumber;
  const inOvertime = (state.overtimeRound ?? 0) > 0;
  state.matchMinute = inOvertime
    ? Math.min(120, 90 + (state.overtimeRound ?? 1) * 10)
    : Math.min(90, Math.round((finishedRound / MAX_ROUNDS) * 90));

  const isTied = state.teams.home.score === state.teams.away.score;

  // Gol de Ouro: qualquer gol encerra imediatamente a prorrogação!
  if (inOvertime && !isTied) {
    state.phase = 'FINISHED';
    state.winner = state.teams.home.score > state.teams.away.score ? 'home' : 'away';
    pushEvent(
      'SHOTS_AND_GK',
      'MATCH_ENDED',
      1100,
      `GOL DE OURO! ${state.teams[state.winner].displayName} vence na prorrogação (${state.teams.home.score} x ${state.teams.away.score})!`,
      { winner: state.winner, goldenGoal: true }
    );
  } else if (inOvertime && (state.overtimeRound ?? 0) >= 3) {
    // 3 rodadas de Gol de Ouro empatadas -> desempate automático por Espírito/CHU (Pênaltis Táticos)
    const homePen = state.teams.home.teamSpirit + rng.roll100();
    const awayPen = state.teams.away.teamSpirit + rng.roll100();
    state.winner = homePen >= awayPen ? 'home' : 'away';
    state.phase = 'FINISHED';
    pushEvent(
      'SHOTS_AND_GK',
      'MATCH_ENDED',
      1100,
      `PÊNALTIS TÁTICOS! ${state.teams[state.winner].displayName} vence a disputa decisiva!`,
      { winner: state.winner, penalties: true }
    );
  } else if (inOvertime) {
    state.overtimeRound = (state.overtimeRound ?? 0) + 1;
    state.roundNumber = finishedRound + 1;
    state.phase = 'PLANNING';
    state.planningDeadlineTs = Date.now() + PLANNING_DURATION_MS;
    pushEvent(
      'SHOTS_AND_GK',
      'ROUND_ENDED',
      350,
      `GOL DE OURO (${state.overtimeRound}/3)! Quem marcar primeiro vence!`,
      { nextRound: state.roundNumber, overtimeRound: state.overtimeRound }
    );
  } else if (finishedRound >= MAX_ROUNDS && isTied && state.allowOvertime) {
    // Entra em Gol de Ouro (até 3 rodadas extras)
    state.overtimeRound = 1;
    state.roundNumber = finishedRound + 1;
    state.phase = 'PLANNING';
    state.planningDeadlineTs = Date.now() + PLANNING_DURATION_MS;
    pushEvent(
      'SHOTS_AND_GK',
      'ROUND_ENDED',
      650,
      `EMPATE EM 90'! PRORROGAÇÃO GOL DE OURO (Rodada Extra 1/3)!`,
      { nextRound: state.roundNumber, overtimeRound: 1 }
    );
  } else if (finishedRound >= MAX_ROUNDS) {
    state.phase = 'FINISHED';
    state.winner =
      state.teams.home.score > state.teams.away.score
        ? 'home'
        : state.teams.away.score > state.teams.home.score
          ? 'away'
          : 'draw';
    pushEvent(
      'SHOTS_AND_GK',
      'MATCH_ENDED',
      1000,
      `FIM DE JOGO! ${state.teams.home.displayName} ${state.teams.home.score} x ${state.teams.away.score} ${state.teams.away.displayName}`,
      { winner: state.winner }
    );
  } else if (finishedRound === HALFTIME_AFTER_ROUND) {
    state.roundNumber = finishedRound + 1;
    state.half = 2;
    state.phase = 'HALFTIME';
    // Intervalo: +4 Fôlego em todos os titulares, +4 Espírito e saída do meio-campo para o Visitante no 2º Tempo
    for (const u of state.units) {
      if (!u.onBench) {
        u.stamina = Math.min(MAX_STAMINA, u.stamina + HALFTIME_STAMINA_RECOVERY);
      }
    }
    addSpirit(state, 'home', 4);
    addSpirit(state, 'away', 4);
    resetPositionsForKickoff(state, 'away');
    pushEvent(
      'SHOTS_AND_GK',
      'HALFTIME_REACHED',
      800,
      `INTERVALO (45')! Titulares recuperam +${HALFTIME_STAMINA_RECOVERY} Fôlego. O 2º Tempo recomeça no meio-campo!`,
      { half: 2, kickoffSide: 'away' }
    );
  } else {
    state.roundNumber = finishedRound + 1;
    if (!cornerTriggeredThisRound) {
      state.phase = 'PLANNING';
    }
    state.planningDeadlineTs = Date.now() + PLANNING_DURATION_MS;
    pushEvent(
      'SHOTS_AND_GK',
      'ROUND_ENDED',
      250,
      `Fim da Rodada ${finishedRound}. Preparando Rodada ${state.roundNumber}/${MAX_ROUNDS}.`,
      { nextRound: state.roundNumber, goalScoredThisRound }
    );
  }

  // Garante invariante espacial: nenhum par de atletas termina empilhado no mesmo tile
  const occupiedKeys = new Set<string>();
  const onPitchSorted = state.units
    .filter((u) => !u.onBench && u.coord)
    .sort((a, b) => {
      // Goleiros e portador da bola têm prioridade na casa atual
      const aPrio = (a.role === 'GK' ? 2 : 0) + (state.ball.carrierUnitId === a.id ? 1 : 0);
      const bPrio = (b.role === 'GK' ? 2 : 0) + (state.ball.carrierUnitId === b.id ? 1 : 0);
      return bPrio - aPrio;
    });

  for (const u of onPitchSorted) {
    const c = u.coord!;
    const key = `${c.x},${c.y}`;
    if (!occupiedKeys.has(key)) {
      occupiedKeys.add(key);
      continue;
    }
    // Busca a casa livre mais próxima (espiral até raio 4)
    let relocated: GridCoord | null = null;
    outer: for (let r = 1; r <= 4; r++) {
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          if (Math.abs(dx) + Math.abs(dy) !== r) continue;
          const cand: GridCoord = { x: c.x + dx, y: c.y + dy };
          if (!isInsideGrid(cand)) continue;
          if (u.role === 'GK' && !isInPenaltyBox(cand, u.side)) continue;
          const ck = `${cand.x},${cand.y}`;
          if (!occupiedKeys.has(ck)) {
            relocated = cand;
            break outer;
          }
        }
      }
    }
    if (relocated) {
      u.coord = relocated;
      occupiedKeys.add(`${relocated.x},${relocated.y}`);
      if (state.ball.carrierUnitId === u.id) {
        state.ball.coord = { ...relocated };
      }
    }
  }

  refreshStatusEffects(state);

  snapshots.SHOTS_AND_GK = cloneState(state);
  const totalAnimationBudgetMs = events.reduce((acc, ev) => acc + ev.animationBudgetMs, 0);

  return {
    previousState,
    nextState: state,
    snapshots,
    revealedPlans: { home: homePlan, away: awayPlan },
    events,
    totalAnimationBudgetMs,
  };
}
