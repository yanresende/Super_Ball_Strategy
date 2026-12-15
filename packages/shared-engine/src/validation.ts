import type { MatchState, PlayerUnit, RoundPlan } from './types';
import {
  MAX_PA_PER_ROUND,
  TEAM_CAP_BUDGET,
  TEAM_TACTIC_SPIRIT_COST,
  isInsideGrid,
  manhattanDistance,
  sameCoord,
} from './constants';
import { getEffectiveMoveRange } from './formation';
import { HISSATSU_LIBRARY } from './catalog';

export interface ValidationResult {
  valid: boolean;
  errors: string[];
}

export function validateSquad(units: PlayerUnit[]): ValidationResult {
  const errors: string[] = [];
  if (units.length !== 14) {
    errors.push(`Elenco deve conter exatamente 14 atletas (recebido: ${units.length}).`);
  }
  const starters = units.filter((u) => !u.onBench);
  const bench = units.filter((u) => u.onBench);
  if (starters.length !== 11) {
    errors.push(`Elenco deve ter 11 titulares (recebido: ${starters.length}).`);
  }
  if (bench.length !== 3) {
    errors.push(`Elenco deve ter 3 reservas SUB (recebido: ${bench.length}).`);
  }
  const gks = starters.filter((u) => u.role === 'GK');
  if (gks.length !== 1) {
    errors.push(`Elenco titular deve ter exatamente 1 GK (recebido: ${gks.length}).`);
  }
  const totalCap = units.reduce((sum, u) => sum + u.capCost, 0);
  if (totalCap > TEAM_CAP_BUDGET) {
    errors.push(`Orçamento excedeu o Cap de ${TEAM_CAP_BUDGET} pontos (atual: ${totalCap}).`);
  }
  return { valid: errors.length === 0, errors };
}

export function validateRoundPlan(state: MatchState, plan: RoundPlan): ValidationResult {
  const errors: string[] = [];
  const team = state.teams[plan.side];

  if (plan.orders.length > MAX_PA_PER_ROUND) {
    errors.push(`Máximo de ${MAX_PA_PER_ROUND} PA por rodada.`);
  }

  const usedActors = new Set<string>();
  let plannedSpiritSpend = 0;

  for (const order of plan.orders) {
    if (order.type === 'CHANGE_STANCE' || order.type === 'CHANGE_FORMATION') {
      continue;
    }

    if (!order.actorId) {
      errors.push(`Ordem ${order.orderIndex} sem actorId.`);
      continue;
    }

    if (usedActors.has(order.actorId)) {
      errors.push(`Atleta ${order.actorId} não pode receber mais de 1 PA na mesma rodada.`);
      continue;
    }
    usedActors.add(order.actorId);

    const actor = state.units.find((u) => u.id === order.actorId && u.side === plan.side);
    if (!actor || actor.onBench || !actor.coord) {
      errors.push(`Atleta ${order.actorId} não está em campo.`);
      continue;
    }

    if (actor.statusEffects.includes('stunned') && order.type !== 'SUBSTITUTE') {
      errors.push(`${actor.name} está Atordoado e não pode agir nesta rodada.`);
      continue;
    }

    if (order.moveTo) {
      if (!isInsideGrid(order.moveTo)) {
        errors.push(`Destino de movimento fora do grid para ${actor.name}.`);
      } else {
        const maxMov = getEffectiveMoveRange(actor, order.useSprint);
        const dist = manhattanDistance(actor.coord, order.moveTo);
        const isTeleport =
          order.hissatsuId && HISSATSU_LIBRARY[order.hissatsuId]?.isTeleport;
        if (!isTeleport && dist > maxMov + 2) {
          errors.push(`Movimento de ${actor.name} excede alcance permitido.`);
        }
      }
    }

    if (order.type === 'USE_TEAM_TACTIC') {
      if (team.teamTacticUsed) {
        errors.push('Tática Especial de Time já foi utilizada nesta partida.');
      }
      if (!actor.isCaptain) {
        errors.push('Apenas o Capitão pode ativar a Tática Especial de Time.');
      }
      plannedSpiritSpend += TEAM_TACTIC_SPIRIT_COST;
    }

    if (order.hissatsuId) {
      const h = actor.hissatsus.find((item) => item.hissatsuId === order.hissatsuId);
      if (!h) {
        errors.push(`${actor.name} não possui o Hissatsu ${order.hissatsuId}.`);
      } else {
        if (h.remainingCooldown > 0) {
          errors.push(`${h.name} está em recarga (${h.remainingCooldown}r).`);
        }
        if (h.maxUsesPerMatch !== undefined && h.usesSpent >= h.maxUsesPerMatch) {
          errors.push(`${h.name} já atingiu o limite de usos na partida.`);
        }
        const sprintCost = order.useSprint ? 1 : 0;
        if (actor.stamina < h.staminaCost + sprintCost) {
          errors.push(`${actor.name} não tem Fôlego suficiente para ${h.name}.`);
        }
        plannedSpiritSpend += h.spiritCost;
      }
    }

    if (order.type === 'SUBSTITUTE') {
      if (team.substitutionsLeft <= 0) {
        errors.push('Sem substituições restantes.');
      }
      const sub = state.units.find(
        (u) => u.id === order.benchInUnitId && u.side === plan.side && u.onBench
      );
      if (!sub) {
        errors.push('Reserva selecionado inválido.');
      }
    }
  }

  // Checa destinos de movimento duplicados entre aliados
  const moveTargets = plan.orders
    .filter((o) => o.moveTo)
    .map((o) => o.moveTo!);
  for (let i = 0; i < moveTargets.length; i++) {
    for (let j = i + 1; j < moveTargets.length; j++) {
      if (sameCoord(moveTargets[i], moveTargets[j])) {
        errors.push('Dois aliados não podem ser planejados para o mesmo tile alvo.');
      }
    }
  }

  if (plannedSpiritSpend > team.teamSpirit) {
    errors.push(
      `Espírito insuficiente (necessário: ${plannedSpiritSpend}, atual: ${team.teamSpirit}).`
    );
  }

  // Ordem Defensiva Condicional
  if (plan.conditionalDefense) {
    const def = state.units.find(
      (u) => u.id === plan.conditionalDefense!.defenderId && u.side === plan.side && !u.onBench
    );
    if (!def) {
      errors.push('Defensor da Ordem Condicional inválido.');
    } else {
      const h = def.hissatsus.find(
        (item) => item.hissatsuId === plan.conditionalDefense!.hissatsuId
      );
      if (!h) {
        errors.push('Hissatsu da Ordem Condicional inválido.');
      } else if (h.remainingCooldown > 0) {
        errors.push(`${h.name} está em recarga.`);
      } else if (def.stamina < h.staminaCost) {
        errors.push(`${def.name} não tem Fôlego para a Ordem Condicional.`);
      }
    }
  }

  return { valid: errors.length === 0, errors };
}
