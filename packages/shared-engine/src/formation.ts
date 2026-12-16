import type {
  GridCoord,
  MatchState,
  PlayerUnit,
  PlannedOrder,
  ShiftPreview,
  TeamSide,
} from './types';
import {
  FORMATION_ANCHORS,
  GRID_HEIGHT,
  GRID_WIDTH,
  getTileAt,
  isInPenaltyBox,
  isInsideGrid,
  manhattanDistance,
  mirrorCoordForSide,
  sameCoord,
  getOppositeSide,
} from './constants';

export function getEffectiveMoveRange(
  unit: PlayerUnit,
  useSprint = false,
  bonusMov = 0
): number {
  // No campo 20x11, atletas de linha dos presets clássicos (mov 3..4) ganham +1 tile para acompanhar a escala
  const baseMov =
    unit.role !== 'GK' && unit.stats.mov <= 4 && !unit.id.startsWith('draft_')
      ? unit.stats.mov + 1
      : unit.stats.mov;
  let mov = baseMov + bonusMov;
  if (unit.stamina <= 1) mov -= 1; // Exausto (-1 MOV)
  if (useSprint && unit.stamina >= 1) mov += 1;
  return Math.max(1, mov);
}

const CARDINAL_DIRS: GridCoord[] = [
  { x: 1, y: 0 },
  { x: -1, y: 0 },
  { x: 0, y: 1 },
  { x: 0, y: -1 },
];

export function computeReachableTiles(
  state: MatchState,
  unit: PlayerUnit,
  options?: {
    useSprint?: boolean;
    bonusMov?: number;
    blockedAllyTargets?: GridCoord[];
  }
): GridCoord[] {
  if (!unit.coord || unit.onBench || unit.statusEffects.includes('stunned')) {
    return [];
  }

  const startTile = getTileAt(state.tiles, unit.coord);
  const sandPenalty = startTile?.terrain === 'soft_sand' ? -1 : 0;
  const maxCost = Math.max(
    1,
    getEffectiveMoveRange(unit, options?.useSprint, (options?.bonusMov ?? 0) + sandPenalty)
  );
  const start = unit.coord;
  const distMap = new Map<string, number>();
  const key = (c: GridCoord) => `${c.x},${c.y}`;

  const queue: Array<{ coord: GridCoord; cost: number }> = [{ coord: start, cost: 0 }];
  distMap.set(key(start), 0);

  const reachable: GridCoord[] = [];
  const enemySide = getOppositeSide(unit.side);

  while (queue.length > 0) {
    queue.sort((a, b) => a.cost - b.cost);
    const current = queue.shift()!;

    if (current.cost > 0) {
      // GK só pode atuar na própria Grande Área (3x5)
      if (unit.role !== 'GK' || isInPenaltyBox(current.coord, unit.side)) {
        const occupiedByAllyPlanned = options?.blockedAllyTargets?.some((c) =>
          sameCoord(c, current.coord)
        );
        if (!occupiedByAllyPlanned) {
          reachable.push(current.coord);
        }
      }
    }

    if (current.cost >= maxCost) continue;

    for (const dir of CARDINAL_DIRS) {
      const next: GridCoord = { x: current.coord.x + dir.x, y: current.coord.y + dir.y };
      if (!isInsideGrid(next)) continue;
      if (unit.role === 'GK' && !isInPenaltyBox(next, unit.side)) continue;

      const tile = getTileAt(state.tiles, next);
      let stepCost = 1;
      if (tile?.terrain === 'puddle') stepCost += 1; // Poça custa +1 mov

      const nextCost = current.cost + stepCost;
      if (nextCost > maxCost) continue;

      // Não atravessa tiles já ocupados por rivais (mas pode parar nele se for tackle/colisão)
      const rivalHere = state.units.some(
        (u) => !u.onBench && u.side === enemySide && sameCoord(u.coord, next)
      );
      const prevBest = distMap.get(key(next));
      if (prevBest === undefined || nextCost < prevBest) {
        distMap.set(key(next), nextCost);
        if (!rivalHere) {
          queue.push({ coord: next, cost: nextCost });
        } else {
          // Pode mirar tile com rival como destino final (colisão/desarme), sem atravessar
          if (unit.role !== 'GK' || isInPenaltyBox(next, unit.side)) {
            reachable.push(next);
          }
        }
      }
    }
  }

  // Deduplica mantendo ordem estável
  const seen = new Set<string>();
  return reachable.filter((c) => {
    const k = key(c);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

export function findShortestPath(
  state: MatchState,
  unit: PlayerUnit,
  target: GridCoord,
  maxSteps: number
): GridCoord[] {
  if (!unit.coord || sameCoord(unit.coord, target)) return [];
  const start = unit.coord;
  const key = (c: GridCoord) => `${c.x},${c.y}`;
  const enemySide = getOppositeSide(unit.side);

  const rivalCoords = new Set<string>();
  const allyCoords = new Set<string>();
  for (const u of state.units) {
    if (u.onBench || !u.coord || u.id === unit.id) continue;
    if (u.side === enemySide) rivalCoords.add(key(u.coord));
    else allyCoords.add(key(u.coord));
  }

  // Passada 1: evita rivais e aliados parados em casas intermediárias (desvia limpo na diagonal!)
  // Passada 2 (fallback): evita apenas rivais em casas intermediárias (permite passar por aliado)
  const runBfs = (avoidAllies: boolean): GridCoord[] | null => {
    const visited = new Set<string>([key(start)]);
    const parent = new Map<string, GridCoord>();
    const queue: Array<{ coord: GridCoord; steps: number }> = [{ coord: start, steps: 0 }];

    while (queue.length > 0) {
      const cur = queue.shift()!;
      if (sameCoord(cur.coord, target)) {
        const path: GridCoord[] = [];
        let trace: GridCoord | undefined = target;
        while (trace && !sameCoord(trace, start)) {
          path.unshift(trace);
          trace = parent.get(key(trace));
        }
        return path;
      }
      if (cur.steps >= maxSteps) continue;

      // Prioriza direções que aproximam de target (alternando eixo em diagonais)
      const dirs = [...CARDINAL_DIRS].sort((a, b) => {
        const na = { x: cur.coord.x + a.x, y: cur.coord.y + a.y };
        const nb = { x: cur.coord.x + b.x, y: cur.coord.y + b.y };
        const da = manhattanDistance(na, target);
        const db = manhattanDistance(nb, target);
        if (da !== db) return da - db;
        const pa = avoidAllies && allyCoords.has(key(na)) ? 1 : 0;
        const pb = avoidAllies && allyCoords.has(key(nb)) ? 1 : 0;
        return pa - pb;
      });

      for (const dir of dirs) {
        const next: GridCoord = { x: cur.coord.x + dir.x, y: cur.coord.y + dir.y };
        const k = key(next);
        if (!isInsideGrid(next) || visited.has(k)) continue;
        if (unit.role === 'GK' && !isInPenaltyBox(next, unit.side)) continue;
        const isFinal = sameCoord(next, target);
        // Não atravessa rival em casas intermediárias (só pode entrar se for o destino final de tackle/colisão)
        if (!isFinal && rivalCoords.has(k)) continue;
        if (avoidAllies && !isFinal && allyCoords.has(k)) continue;

        visited.add(k);
        parent.set(k, cur.coord);
        queue.push({ coord: next, steps: cur.steps + 1 });
      }
    }
    return null;
  };

  const cleanPath = runBfs(true) ?? runBfs(false);
  if (cleanPath) return cleanPath;

  // Fallback passo reto em direção ao alvo
  const fallback: GridCoord[] = [];
  let cx = start.x;
  let cy = start.y;
  for (let i = 0; i < maxSteps; i++) {
    const dx = target.x - cx;
    const dy = target.y - cy;
    if (dx === 0 && dy === 0) break;
    if (Math.abs(dx) >= Math.abs(dy)) cx += Math.sign(dx);
    else cy += Math.sign(dy);
    fallback.push({ x: cx, y: cy });
  }
  return fallback;
}

// ============================================================================
// BLOCO 2: FORMATION_SHIFT 100% DETERMINÍSTICO (GDD v3.1 Seção 10)
// ============================================================================
export function getFormationTargetAnchor(
  state: MatchState,
  unit: PlayerUnit
): GridCoord {
  const team = state.teams[unit.side];
  const anchors = FORMATION_ANCHORS[team.formation];
  const slot = anchors[unit.formationSlotIndex] ?? anchors[0]!;

  // Goleiro sem ordem manual recua 1 tile por rodada rumo a (0,4) / (15,4)
  if (unit.role === 'GK') {
    return mirrorCoordForSide({ x: 0, y: Math.floor(GRID_HEIGHT / 2) }, unit.side);
  }

  // Perspectiva normalizada (Home ataca 0 -> 15)
  const normBallX =
    unit.side === 'home' ? state.ball.coord.x : GRID_WIDTH - 1 - state.ball.coord.x;
  const ballY = state.ball.coord.y;

  let zoneOffsetX = 0;
  if (normBallX <= 4) zoneOffsetX = -2; // Zona DEF
  else if (normBallX >= 11) zoneOffsetX = 2; // Zona ATK

  let targetX = slot.homeAnchor.x + zoneOffsetX;
  let targetY = slot.homeAnchor.y;

  // Ajuste de Postura Tática
  if (team.stance === 'high_press') {
    targetX += 1;
  } else if (team.stance === 'low_block') {
    targetX -= 1;
  } else if (team.stance === 'counter') {
    if (unit.role === 'FW' || unit.positionLabel === 'PE' || unit.positionLabel === 'PD' || unit.positionLabel === 'AE' || unit.positionLabel === 'AD') {
      targetX += 1;
    } else if (unit.role === 'DF' || unit.positionLabel === 'VOL') {
      targetX -= 1;
    }
  } else if (team.stance === 'possession') {
    targetY += Math.sign(ballY - targetY);
  }

  targetX = Math.max(1, Math.min(14, targetX));
  targetY = Math.max(0, Math.min(8, targetY));

  return mirrorCoordForSide({ x: targetX, y: targetY }, unit.side);
}

export function computeSingleUnitShift(
  state: MatchState,
  unit: PlayerUnit,
  occupiedCoords: GridCoord[]
): GridCoord | null {
  if (!unit.coord || unit.onBench || unit.statusEffects.includes('stunned')) {
    return null;
  }

  const target = getFormationTargetAnchor(state, unit);
  const dx = target.x - unit.coord.x;
  const dy = target.y - unit.coord.y;
  if (dx === 0 && dy === 0) return null;

  const candidates: GridCoord[] = [];
  if (Math.abs(dx) >= Math.abs(dy)) {
    if (dx !== 0) candidates.push({ x: unit.coord.x + Math.sign(dx), y: unit.coord.y });
    if (dy !== 0) candidates.push({ x: unit.coord.x, y: unit.coord.y + Math.sign(dy) });
  } else {
    if (dy !== 0) candidates.push({ x: unit.coord.x, y: unit.coord.y + Math.sign(dy) });
    if (dx !== 0) candidates.push({ x: unit.coord.x + Math.sign(dx), y: unit.coord.y });
  }

  const currentTile = getTileAt(state.tiles, unit.coord);
  const enemySide = getOppositeSide(unit.side);

  for (const cand of candidates) {
    if (!isInsideGrid(cand)) continue;
    if (unit.role === 'GK' && !isInPenaltyBox(cand, unit.side)) continue;
    if (occupiedCoords.some((c) => sameCoord(c, cand))) continue;

    // Travas de segurança do GDD: não entrar em terreno punitivo
    const tile = getTileAt(state.tiles, cand);
    if (tile) {
      if (tile.terrain === 'puddle' || tile.terrain === 'energy_core') continue;
      if (tile.terrain === 'soft_sand' && currentTile?.terrain === 'grass') continue;
    }

    // Zagueiros/Volantes não invadem a Grande Área rival via shift
    if (
      (unit.role === 'DF' || unit.positionLabel === 'VOL') &&
      isInPenaltyBox(cand, enemySide)
    ) {
      continue;
    }

    return cand;
  }

  return null;
}

export function getFormationShiftPreviews(
  state: MatchState,
  side: TeamSide,
  plannedOrders: PlannedOrder[]
): ShiftPreview[] {
  const commandedIds = new Set(plannedOrders.map((o) => o.actorId).filter(Boolean));
  const occupied: GridCoord[] = [];

  for (const u of state.units) {
    if (u.onBench || !u.coord) continue;
    if (u.side === side) {
      const order = plannedOrders.find((o) => o.actorId === u.id);
      if (order?.moveTo) {
        occupied.push(order.moveTo);
      } else {
        occupied.push(u.coord);
      }
    } else {
      occupied.push(u.coord);
    }
  }

  const previews: ShiftPreview[] = [];
  const candidates = state.units
    .filter((u) => u.side === side && !u.onBench && u.coord && !commandedIds.has(u.id))
    .sort((a, b) => a.catalogIndex - b.catalogIndex);

  for (const unit of candidates) {
    const next = computeSingleUnitShift(state, unit, occupied);
    if (next && unit.coord) {
      previews.push({ unitId: unit.id, from: { ...unit.coord }, to: next });
      // Atualiza ocupação para os próximos shifts determinísticos
      const idx = occupied.findIndex((c) => sameCoord(c, unit.coord));
      if (idx >= 0) occupied[idx] = next;
      else occupied.push(next);
    }
  }

  return previews;
}
