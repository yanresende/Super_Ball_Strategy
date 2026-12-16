import type {
  AiDifficulty,
  ConditionalDefenseOrder,
  GridCoord,
  MatchState,
  PlannedOrder,
  RoundPlan,
  TeamSide,
} from './types';
import {
  GRID_HEIGHT,
  GRID_WIDTH,
  MAX_PA_PER_ROUND,
  TEAM_TACTIC_SPIRIT_COST,
  getGoalCenter,
  getOppositeSide,
  manhattanDistance,
  sameCoord,
} from './constants';
import { computeReachableTiles } from './formation';
import { computeShotPreview, createSeededRng, type RngSource } from './math';

/**
 * IA Simultânea 11v11 (Poda de Zona Ativa < 5ms).
 * Suporta 3 níveis de dificuldade: 'easy' (2 PA), 'normal' (3 PA), 'tactical' (3 PA + Chain Shot / Co-op).
 */
export function generateAiRoundPlan(
  state: MatchState,
  side: TeamSide,
  rng: RngSource = createSeededRng(`ai_${state.matchId}_${state.roundNumber}_${side}`),
  difficulty: AiDifficulty = 'normal'
): RoundPlan {
  const maxAiPa = difficulty === 'easy' ? 2 : difficulty === 'normal' ? 3 : MAX_PA_PER_ROUND;
  const team = state.teams[side];
  const enemySide = getOppositeSide(side);
  const attackGoal = getGoalCenter(enemySide);
  const defendGoal = getGoalCenter(side);

  const myUnits = state.units.filter(
    (u) => u.side === side && !u.onBench && u.coord && !u.statusEffects.includes('stunned')
  );
  const enemyUnits = state.units.filter((u) => u.side === enemySide && !u.onBench && u.coord);

  const orders: PlannedOrder[] = [];
  const usedActors = new Set<string>();
  const reservedMoveTargets: GridCoord[] = [];
  let spiritBudget = team.teamSpirit;

  const pushOrder = (order: Omit<PlannedOrder, 'orderIndex'>) => {
    if (orders.length >= maxAiPa) return;
    if (order.actorId) usedActors.add(order.actorId);
    if (order.moveTo) reservedMoveTargets.push(order.moveTo);
    orders.push({
      ...order,
      orderIndex: (orders.length + 1) as 1 | 2 | 3 | 4,
    });
  };

  const carrier = myUnits.find((u) => u.id === state.ball.carrierUnitId);
  const enemyCarrier = enemyUnits.find((u) => u.id === state.ball.carrierUnitId);

  // 0. Tática Especial de Time em rodadas decisivas (Rodada >= 5 e Espírito >= 18)
  const captain = myUnits.find((u) => u.isCaptain);
  if (
    captain &&
    !team.teamTacticUsed &&
    spiritBudget >= TEAM_TACTIC_SPIRIT_COST &&
    (state.roundNumber >= 5 || team.score < state.teams[enemySide].score)
  ) {
    spiritBudget -= TEAM_TACTIC_SPIRIT_COST;
    pushOrder({
      type: 'USE_TEAM_TACTIC',
      actorId: captain.id,
      teamTacticId: team.teamTacticId,
    });
  }

  // 1. Se a bola está solta, manda o atleta mais próximo buscar!
  if (state.ball.loose && !state.ball.carrierUnitId) {
    const loosePos = state.ball.loose.coord;
    const chaser = myUnits
      .filter((u) => u.role !== 'GK' && !usedActors.has(u.id))
      .sort((a, b) => manhattanDistance(a.coord!, loosePos) - manhattanDistance(b.coord!, loosePos))[0];
    if (chaser) {
      const reachable = computeReachableTiles(state, chaser, {
        useSprint: chaser.stamina >= 3,
        blockedAllyTargets: reservedMoveTargets,
      });
      const bestTile = reachable.sort(
        (a, b) => manhattanDistance(a, loosePos) - manhattanDistance(b, loosePos)
      )[0];
      if (bestTile) {
        pushOrder({
          type: 'MOVE',
          actorId: chaser.id,
          moveTo: bestTile,
          useSprint: chaser.stamina >= 3 && manhattanDistance(chaser.coord!, bestTile) > chaser.stats.mov,
        });
      }
    }
  }

  // 2. Com posse de bola: decide entre Chutar, Passar para Ponto Futuro ou Avançar/Driblar
  if (carrier && carrier.coord && !usedActors.has(carrier.id)) {
    const reachable = computeReachableTiles(state, carrier, {
      useSprint: carrier.stamina >= 4,
      blockedAllyTargets: reservedMoveTargets,
    });
    const candidateCoords: GridCoord[] = [carrier.coord, ...reachable];

    const chHissatsuReady = carrier.hissatsus
      .filter(
        (h) =>
          h.category === 'CH' &&
          h.remainingCooldown === 0 &&
          (h.maxUsesPerMatch === undefined || h.usesSpent < h.maxUsesPerMatch) &&
          carrier.stamina >= h.staminaCost &&
          spiritBudget >= h.spiritCost &&
          !h.requiresCoopPartner
      )
      .sort((a, b) => b.powerBonus - a.powerBonus)[0];

    // Melhor posição de chute dentro do alcance (até 8 tiles com Hissatsu CH, 6 normal no campo 20x11)
    const maxShotDist = chHissatsuReady ? 8 : 6;
    const bestShotSpot = candidateCoords
      .filter((c) => manhattanDistance(c, attackGoal) <= maxShotDist)
      .sort((a, b) => manhattanDistance(a, attackGoal) - manhattanDistance(b, attackGoal))[0];

    if (bestShotSpot && carrier.role !== 'GK') {
      const chHissatsu = chHissatsuReady;
      const preview = computeShotPreview(state, carrier, bestShotSpot, chHissatsu);
      if (
        preview.chancePercent >= (difficulty === 'tactical' ? 24 : 30) ||
        manhattanDistance(bestShotSpot, attackGoal) <= 5
      ) {
        if (chHissatsu) spiritBudget -= chHissatsu.spiritCost;
        pushOrder({
          type: chHissatsu ? 'USE_HISSATSU' : 'SHOOT',
          actorId: carrier.id,
          moveTo: sameCoord(bestShotSpot, carrier.coord) ? undefined : bestShotSpot,
          hissatsuId: chHissatsu?.hissatsuId,
          targetCoord: attackGoal,
        });

        // No modo Tático, tenta emendar CHAIN_SUPPORT com um segundo atacante!
        if (difficulty === 'tactical' && chHissatsu && orders.length < maxAiPa) {
          const chainAlly = myUnits.find(
            (u) =>
              u.id !== carrier.id &&
              u.role !== 'GK' &&
              !usedActors.has(u.id) &&
              u.coord &&
              manhattanDistance(u.coord, attackGoal) <= 6 &&
              u.hissatsus.some(
                (h) =>
                  h.category === 'CH' &&
                  h.supportsChainShot &&
                  h.remainingCooldown === 0 &&
                  u.stamina >= h.staminaCost &&
                  spiritBudget >= h.spiritCost
              )
          );
          if (chainAlly) {
            const chainH = chainAlly.hissatsus.find(
              (h) =>
                h.category === 'CH' &&
                h.supportsChainShot &&
                h.remainingCooldown === 0 &&
                chainAlly.stamina >= h.staminaCost &&
                spiritBudget >= h.spiritCost
            );
            if (chainH) {
              spiritBudget -= chainH.spiritCost;
              pushOrder({
                type: 'CHAIN_SUPPORT',
                actorId: chainAlly.id,
                hissatsuId: chainH.hissatsuId,
                linkedShooterId: carrier.id,
              });
            }
          }
        }
      }
    }

    // Se ainda não agiu com o portador: tenta passe enfiado (through-ball) para aliado mais avançado!
    if (!usedActors.has(carrier.id)) {
      const forwardAllies = myUnits
        .filter(
          (u) =>
            u.id !== carrier.id &&
            u.role !== 'GK' &&
            !usedActors.has(u.id) &&
            manhattanDistance(carrier.coord!, u.coord!) <= 10
        )
        .sort(
          (a, b) =>
            manhattanDistance(a.coord!, attackGoal) - manhattanDistance(b.coord!, attackGoal)
        );

      const receiver = forwardAllies[0];
      const carrierDist = manhattanDistance(carrier.coord, attackGoal);
      if (
        receiver &&
        receiver.coord &&
        (carrier.role === 'GK' || manhattanDistance(receiver.coord, attackGoal) < carrierDist - 1)
      ) {
        // Planeja corrida do receptor para ponto futuro no espaço livre (Through-Ball + Run Sync!)
        const recReachable = computeReachableTiles(state, receiver, {
          useSprint: receiver.stamina >= 4,
          blockedAllyTargets: reservedMoveTargets,
        });
        const futureTile =
          recReachable
            .filter(
              (c) =>
                manhattanDistance(carrier.coord!, c) <= 10 &&
                !enemyUnits.some((e) => sameCoord(e.coord, c))
            )
            .sort((a, b) => {
              const aSpace = enemyUnits.some((e) => e.coord && manhattanDistance(e.coord, a) <= 1) ? 2 : 0;
              const bSpace = enemyUnits.some((e) => e.coord && manhattanDistance(e.coord, b) <= 1) ? 2 : 0;
              return manhattanDistance(a, attackGoal) + aSpace - (manhattanDistance(b, attackGoal) + bSpace);
            })[0] ?? receiver.coord;

        const isLob = manhattanDistance(carrier.coord, futureTile) > 8;
        pushOrder({
          type: isLob ? 'LOB' : 'PASS',
          actorId: carrier.id,
          targetUnitId: receiver.id,
          targetCoord: futureTile,
        });

        // PA 2: receptor corre para o ponto futuro e chuta de primeira se estiver perto!
        if (!sameCoord(futureTile, receiver.coord)) {
          const canShootAfter = manhattanDistance(futureTile, attackGoal) <= 6;
          const recCh = canShootAfter
            ? receiver.hissatsus.find(
                (h) =>
                  h.category === 'CH' &&
                  h.remainingCooldown === 0 &&
                  receiver.stamina >= h.staminaCost &&
                  spiritBudget >= h.spiritCost &&
                  !h.requiresCoopPartner
              )
            : undefined;
          if (recCh) spiritBudget -= recCh.spiritCost;
          pushOrder({
            type: canShootAfter ? (recCh ? 'USE_HISSATSU' : 'SHOOT') : 'MOVE',
            actorId: receiver.id,
            moveTo: futureTile,
            useSprint: receiver.stamina >= 4 && manhattanDistance(receiver.coord, futureTile) > receiver.stats.mov,
            hissatsuId: recCh?.hissatsuId,
            targetCoord: canShootAfter ? attackGoal : undefined,
          });
        }
      } else {
        // Avança com a bola (ou usa drible Hissatsu se pressionado)
        const advanceTile = reachable
          .filter((c) => !enemyUnits.some((e) => sameCoord(e.coord, c)))
          .sort((a, b) => manhattanDistance(a, attackGoal) - manhattanDistance(b, attackGoal))[0];

        const rivalNearCarrier = enemyUnits.some(
          (e) => e.coord && manhattanDistance(carrier.coord!, e.coord) <= 2
        );
        const drHissatsu =
          carrier.statusEffects.includes('under_pressure') || rivalNearCarrier
            ? carrier.hissatsus.find(
                (h) =>
                  h.category === 'DR' &&
                  h.remainingCooldown === 0 &&
                  carrier.stamina >= h.staminaCost &&
                  spiritBudget >= h.spiritCost
              )
            : undefined;

        if (advanceTile) {
          if (drHissatsu) spiritBudget -= drHissatsu.spiritCost;
          pushOrder({
            type: drHissatsu ? 'USE_HISSATSU' : 'MOVE',
            actorId: carrier.id,
            moveTo: advanceTile,
            hissatsuId: drHissatsu?.hissatsuId,
          });
        } else {
          pushOrder({ type: 'HOLD', actorId: carrier.id });
        }
      }
    }
  }

  // 3. Sem posse de bola: pressiona / dá tackle no portador rival!
  if (enemyCarrier && enemyCarrier.coord) {
    const defenders = myUnits
      .filter((u) => u.role !== 'GK' && !usedActors.has(u.id))
      .sort(
        (a, b) =>
          manhattanDistance(a.coord!, enemyCarrier.coord!) -
          manhattanDistance(b.coord!, enemyCarrier.coord!)
      );

    const presser = defenders[0];
    if (presser && presser.coord) {
      const reachable = computeReachableTiles(state, presser, {
        useSprint: presser.stamina >= 3,
        blockedAllyTargets: reservedMoveTargets,
      });
      const interceptTile = reachable.sort(
        (a, b) =>
          manhattanDistance(a, enemyCarrier.coord!) - manhattanDistance(b, enemyCarrier.coord!)
      )[0];

      const blHissatsu =
        presser.stamina >= 2
          ? presser.hissatsus.find(
              (h) =>
                h.category === 'BL' &&
                h.remainingCooldown === 0 &&
                presser.stamina >= h.staminaCost &&
                spiritBudget >= h.spiritCost
            )
          : undefined;

      const closeEnough =
        interceptTile && manhattanDistance(interceptTile, enemyCarrier.coord) <= 1;

      if (closeEnough && interceptTile) {
        if (blHissatsu) spiritBudget -= blHissatsu.spiritCost;
        pushOrder({
          type: blHissatsu ? 'USE_HISSATSU' : 'TACKLE',
          actorId: presser.id,
          moveTo: interceptTile,
          targetUnitId: enemyCarrier.id,
          hissatsuId: blHissatsu?.hissatsuId,
        });
      } else if (interceptTile) {
        pushOrder({
          type: 'MOVE',
          actorId: presser.id,
          moveTo: interceptTile,
        });
      }
    }
  }

  // 3B. Sem posse de bola: 2º marcador fecha linha de passe / cobre a zaga (defesa ativa!)
  if (enemyCarrier && enemyCarrier.coord && orders.length < maxAiPa) {
    const dangerousForward = enemyUnits
      .filter((e) => e.id !== enemyCarrier.id && e.role !== 'GK' && e.coord)
      .sort((a, b) => manhattanDistance(a.coord!, defendGoal) - manhattanDistance(b.coord!, defendGoal))[0];

    const backDefender = myUnits
      .filter((u) => (u.role === 'DF' || u.role === 'MF') && !usedActors.has(u.id))
      .sort((a, b) => {
        const ref = dangerousForward?.coord ?? enemyCarrier.coord!;
        return manhattanDistance(a.coord!, ref) - manhattanDistance(b.coord!, ref);
      })[0];

    if (backDefender?.coord) {
      const targetRef = dangerousForward?.coord
        ? {
            x: Math.round((enemyCarrier.coord.x + dangerousForward.coord.x + defendGoal.x) / 3),
            y: Math.round((enemyCarrier.coord.y + dangerousForward.coord.y) / 2),
          }
        : {
            x: Math.round((enemyCarrier.coord.x + defendGoal.x) / 2),
            y: enemyCarrier.coord.y,
          };
      const reach = computeReachableTiles(state, backDefender, { blockedAllyTargets: reservedMoveTargets });
      const coverTile = reach
        .filter((c) => !enemyUnits.some((e) => sameCoord(e.coord, c)))
        .sort((a, b) => manhattanDistance(a, targetRef) - manhattanDistance(b, targetRef))[0];
      if (coverTile) {
        pushOrder({ type: 'MOVE', actorId: backDefender.id, moveTo: coverTile });
      }
    }
  }

  // 4. Preenche PA restantes com movimentação tática inteligente (infiltração nas alas + cobertura defensiva)
  while (orders.length < maxAiPa) {
    // Se sobrar o último PA no ataque, movimenta 1 defensor/volante para dar equilíbrio defensivo
    const needDefensiveBalance = Boolean(carrier) && orders.length === maxAiPa - 1;
    const poolCandidates = myUnits.filter((u) => u.role !== 'GK' && !usedActors.has(u.id));
    const filteredPool = needDefensiveBalance
      ? poolCandidates.filter((u) => u.role === 'DF' || u.role === 'MF')
      : poolCandidates;
    const candidate = (filteredPool.length > 0 ? filteredPool : poolCandidates).sort((a, b) => {
      const ref = needDefensiveBalance ? state.ball.coord : carrier ? attackGoal : state.ball.coord;
      return manhattanDistance(a.coord!, ref) - manhattanDistance(b.coord!, ref);
    })[0];
    if (!candidate || !candidate.coord) break;

    if (candidate.stamina <= 2) {
      pushOrder({ type: 'HOLD', actorId: candidate.id });
      continue;
    }

    const reachable = computeReachableTiles(state, candidate, {
      blockedAllyTargets: reservedMoveTargets,
    });
    const goalRef = needDefensiveBalance
      ? {
          x: Math.max(2, Math.min(GRID_WIDTH - 3, Math.round((state.ball.coord.x + defendGoal.x) / 2))),
          y: Math.max(1, Math.min(GRID_HEIGHT - 2, candidate.coord.y)),
        }
      : carrier
        ? {
            x: Math.max(1, Math.min(GRID_WIDTH - 2, attackGoal.x + (side === 'home' ? -3 : 3))),
            y: candidate.coord.y,
          }
        : {
            x: Math.round((state.ball.coord.x + defendGoal.x) / 2),
            y: Math.max(1, Math.min(GRID_HEIGHT - 2, state.ball.coord.y + (rng.next() < 0.5 ? -1 : 1))),
          };

    const best = reachable
      .filter((c) => !enemyUnits.some((e) => sameCoord(e.coord, c)))
      .sort((a, b) => manhattanDistance(a, goalRef) - manhattanDistance(b, goalRef))[0];

    if (best) {
      pushOrder({ type: 'MOVE', actorId: candidate.id, moveTo: best });
    } else {
      pushOrder({ type: 'HOLD', actorId: candidate.id });
    }
  }

  // 5. Ordem Defensiva Condicional inteligente no GK (custo zero se não disparar!)
  let conditionalDefense: ConditionalDefenseOrder | undefined;
  const gk = myUnits.find((u) => u.role === 'GK');
  if (gk) {
    const gkH = gk.hissatsus
      .filter(
        (h) =>
          h.category === 'GK' &&
          h.remainingCooldown === 0 &&
          (h.maxUsesPerMatch === undefined || h.usesSpent < h.maxUsesPerMatch) &&
          gk.stamina >= h.staminaCost &&
          team.teamSpirit >= h.spiritCost
      )
      .sort((a, b) => b.powerBonus - a.powerBonus)[0];

    if (gkH) {
      conditionalDefense = {
        defenderId: gk.id,
        hissatsuId: gkH.hissatsuId,
        triggerRule: state.roundNumber >= 10 ? 'ANY_SHOT' : 'DANGEROUS_THREAT',
      };
    }
  }

  return {
    roundNumber: state.roundNumber,
    side,
    orders,
    conditionalDefense,
  };
}
