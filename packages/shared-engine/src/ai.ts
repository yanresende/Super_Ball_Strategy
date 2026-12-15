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
  const maxAiPa = difficulty === 'easy' ? 2 : 3;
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
      orderIndex: (orders.length + 1) as 1 | 2 | 3,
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

    // Melhor posição de chute dentro do alcance (até 7 tiles com Hissatsu CH, 6 normal)
    const maxShotDist = chHissatsuReady ? 7 : 6;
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

    // Se ainda não agiu com o portador: tenta passe para um aliado mais avançado (ou ponto futuro!)
    if (!usedActors.has(carrier.id)) {
      const forwardAllies = myUnits
        .filter(
          (u) =>
            u.id !== carrier.id &&
            u.role !== 'GK' &&
            !usedActors.has(u.id) &&
            manhattanDistance(carrier.coord!, u.coord!) <= 7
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
        // Planeja corrida do receptor para ponto futuro (Lead Pass!)
        const recReachable = computeReachableTiles(state, receiver, {
          blockedAllyTargets: reservedMoveTargets,
        });
        const futureTile =
          recReachable
            .filter(
              (c) =>
                manhattanDistance(carrier.coord!, c) <= 6 &&
                !enemyUnits.some((e) => sameCoord(e.coord, c))
            )
            .sort((a, b) => manhattanDistance(a, attackGoal) - manhattanDistance(b, attackGoal))[0] ??
          receiver.coord;

        const isLob = manhattanDistance(carrier.coord, futureTile) > 6;
        pushOrder({
          type: isLob ? 'LOB' : 'PASS',
          actorId: carrier.id,
          targetUnitId: receiver.id,
          targetCoord: futureTile,
        });

        // PA 2: receptor corre para o ponto futuro e chuta se estiver perto!
        if (!sameCoord(futureTile, receiver.coord)) {
          const canShootAfter = manhattanDistance(futureTile, attackGoal) <= 5;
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

  // 4. Preenche PA restantes com movimentação tática inteligente (apoio ofensivo ou fechamento)
  while (orders.length < maxAiPa) {
    const candidate = myUnits
      .filter((u) => u.role !== 'GK' && !usedActors.has(u.id))
      .sort((a, b) => {
        const ref = carrier ? attackGoal : state.ball.coord;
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
    const goalRef = carrier
      ? { x: Math.max(1, Math.min(14, attackGoal.x + (side === 'home' ? -3 : 3))), y: candidate.coord.y }
      : {
          x: Math.round((state.ball.coord.x + defendGoal.x) / 2),
          y: Math.max(1, Math.min(7, state.ball.coord.y + (rng.next() < 0.5 ? -1 : 1))),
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
