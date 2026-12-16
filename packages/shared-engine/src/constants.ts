import type {
  ArenaId,
  ElementType,
  FormationSlotAnchor,
  FormationType,
  GridCoord,
  TeamSide,
  TeamTacticId,
  TerrainType,
  Tile,
} from './types';

export const GRID_WIDTH = 20;
export const GRID_HEIGHT = 11;
export const MAX_ROUNDS = 24;
export const HALFTIME_AFTER_ROUND = 12;
export const CLIMAX_START_ROUND = 20;
export const MAX_PA_PER_ROUND = 4;
export const MAX_STAMINA = 8;
export const MAX_TEAM_SPIRIT = 30;
export const TEAM_CAP_BUDGET = 38;
export const TEAM_TACTIC_SPIRIT_COST = 18;
export const PLANNING_DURATION_MS = 40_000;
export const HALFTIME_STAMINA_RECOVERY = 4;

export const ELEMENT_BEATS: Record<ElementType, ElementType> = {
  fire: 'wood',
  wood: 'wind',
  wind: 'earth',
  earth: 'fire',
};

export const ELEMENT_META: Record<
  ElementType,
  { label: string; short: string; color: string; symbol: string }
> = {
  fire: { label: 'Fogo', short: 'F', color: '#E63946', symbol: '▲' },
  wood: { label: 'Bosque', short: 'B', color: '#2A9D8F', symbol: '●' },
  wind: { label: 'Vento', short: 'V', color: '#00B4D8', symbol: '≈' },
  earth: { label: 'Terra', short: 'T', color: '#D97706', symbol: '◆' },
};

export const TEAM_TACTIC_META: Record<
  TeamTacticId,
  { name: string; school: string; description: string; spiritCost: number }
> = {
  formacao_relampago: {
    name: 'Formação Relâmpago',
    school: 'Escola Estrela',
    description:
      'Atacantes e meias aliados ganham +2 MOV na Subfase 1 e ignoram PATH_COLLISION nesta rodada.',
    spiritCost: TEAM_TACTIC_SPIRIT_COST,
  },
  espiral_mare: {
    name: 'Espiral da Maré',
    school: 'Colégio Cascata',
    description:
      'Onda varre X=4..11, empurrando rivais 1 tile para trás e anulando o FORMATION_SHIFT inimigo.',
    spiritCost: TEAM_TACTIC_SPIRIT_COST,
  },
  armadilha_polar: {
    name: 'Armadilha Polar',
    school: 'Instituto Pico Branco',
    description:
      'Congela X=6..9: passes rasteiros rivais sofrem -35% e rivais que entram deslizam +1 tile.',
    spiritCost: TEAM_TACTIC_SPIRIT_COST,
  },
  tempestade_pressao: {
    name: 'Tempestade de Pressão',
    school: 'Academia Trovão',
    description:
      'Defensores e volantes ganham +25% em Duelos/Interceptações; rivais adjacentes perdem -1 Fôlego.',
    spiritCost: TEAM_TACTIC_SPIRIT_COST,
  },
};

export const ARENA_META: Record<
  ArenaId,
  { name: string; subtitle: string; terrainSummary: string; themeColor: string }
> = {
  escola_estrela: {
    name: 'Campo da Escola Estrela',
    subtitle: '100% Gramado Clássico',
    terrainSummary: 'Campo equilibrado sem penalidades de terreno.',
    themeColor: '#22c55e',
  },
  floresta_cachoeiras: {
    name: 'Floresta das Cachoeiras',
    subtitle: 'Poças d\'Água no Meio-Campo',
    terrainSummary: 'Poças (+1 mov, Passe Rasteiro -25%, LOB ignora, Bosque/Vento +10%).',
    themeColor: '#0ea5e9',
  },
  praia_ondas: {
    name: 'Praia das Ondas',
    subtitle: 'Areia Fofa + Evento de Maré',
    terrainSummary: 'Bordas Y=0/8 em Areia Fofa (-1 MOV, +15% aéreos). Maré nas rodadas 4, 8 e 11 firma Y=8 (+10% passe).',
    themeColor: '#eab308',
  },
  pico_branco: {
    name: 'Arena Glacial do Pico Branco',
    subtitle: 'Placas de Gelo Centrais',
    terrainSummary: 'Gelo (X=5..10, Y=2..6): deslize +1 tile, Passe Rasteiro +2 tiles, Desarme -10% (erro atordoa).',
    themeColor: '#38bdf8',
  },
  cratera_trovao: {
    name: 'Cratera do Trovão',
    subtitle: '4 Núcleos de Energia',
    terrainSummary: 'Terminar ação em (3,2)/(3,6)/(12,2)/(12,6): +3 Espírito e +15% Hissatsu Fogo/Vento (-1 Fôlego).',
    themeColor: '#a855f7',
  },
};

export const TIDE_TRIGGER_ROUNDS = [4, 8, 12, 16, 20, 23] as const;

export function getElementMultiplier(attacker: ElementType, defender: ElementType): number {
  if (ELEMENT_BEATS[attacker] === defender) return 1.2;
  if (ELEMENT_BEATS[defender] === attacker) return 0.8;
  return 1.0;
}

export function clampProbability(diff: number): number {
  const raw = Math.round(50 + diff * 0.9);
  return Math.max(5, Math.min(95, raw));
}

export function manhattanDistance(a: GridCoord, b: GridCoord): number {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
}

export function sameCoord(a: GridCoord | null | undefined, b: GridCoord | null | undefined): boolean {
  if (!a || !b) return false;
  return a.x === b.x && a.y === b.y;
}

export function isInsideGrid(c: GridCoord): boolean {
  return c.x >= 0 && c.x < GRID_WIDTH && c.y >= 0 && c.y < GRID_HEIGHT;
}

export function mirrorCoordForSide(coord: GridCoord, side: TeamSide): GridCoord {
  if (side === 'home') return { x: coord.x, y: coord.y };
  return { x: GRID_WIDTH - 1 - coord.x, y: coord.y };
}

export function isInPenaltyBox(coord: GridCoord, defendingSide: TeamSide): boolean {
  const inY = coord.y >= 3 && coord.y <= 7;
  if (!inY) return false;
  return defendingSide === 'home'
    ? coord.x >= 0 && coord.x <= 2
    : coord.x >= GRID_WIDTH - 3 && coord.x <= GRID_WIDTH - 1;
}

export function getGoalCenter(defendingSide: TeamSide): GridCoord {
  const midY = Math.floor(GRID_HEIGHT / 2);
  return defendingSide === 'home' ? { x: 0, y: midY } : { x: GRID_WIDTH - 1, y: midY };
}

export function getOppositeSide(side: TeamSide): TeamSide {
  return side === 'home' ? 'away' : 'home';
}

// Âncoras base para campo 20x11 (Zona MID, perspectiva Home atacando 0 -> 19, centro Y = 5)
// Slot 0 = GK, Slots 1..10 = jogadores de linha com corredores laterais e entrelinhas reais
export const FORMATION_ANCHORS: Record<FormationType, FormationSlotAnchor[]> = {
  '4-3-3': [
    { slotIndex: 0, role: 'GK', label: 'GK', homeAnchor: { x: 0, y: 5 } },
    { slotIndex: 1, role: 'DF', label: 'LE', homeAnchor: { x: 5, y: 1 } },
    { slotIndex: 2, role: 'DF', label: 'ZAG', homeAnchor: { x: 4, y: 4 } },
    { slotIndex: 3, role: 'DF', label: 'ZAG', homeAnchor: { x: 4, y: 6 } },
    { slotIndex: 4, role: 'DF', label: 'LD', homeAnchor: { x: 5, y: 9 } },
    { slotIndex: 5, role: 'MF', label: 'VOL', homeAnchor: { x: 8, y: 5 } },
    { slotIndex: 6, role: 'MF', label: 'MEI', homeAnchor: { x: 10, y: 3 } },
    { slotIndex: 7, role: 'MF', label: 'MC', homeAnchor: { x: 9, y: 7 } },
    { slotIndex: 8, role: 'FW', label: 'PE', homeAnchor: { x: 13, y: 1 } },
    { slotIndex: 9, role: 'FW', label: 'ATA', homeAnchor: { x: 14, y: 5 } },
    { slotIndex: 10, role: 'FW', label: 'PD', homeAnchor: { x: 13, y: 9 } },
  ],
  '4-2-3-1': [
    { slotIndex: 0, role: 'GK', label: 'GK', homeAnchor: { x: 0, y: 5 } },
    { slotIndex: 1, role: 'DF', label: 'LE', homeAnchor: { x: 5, y: 1 } },
    { slotIndex: 2, role: 'DF', label: 'ZAG', homeAnchor: { x: 4, y: 4 } },
    { slotIndex: 3, role: 'DF', label: 'ZAG', homeAnchor: { x: 4, y: 6 } },
    { slotIndex: 4, role: 'DF', label: 'LD', homeAnchor: { x: 5, y: 9 } },
    { slotIndex: 5, role: 'MF', label: 'VOL', homeAnchor: { x: 8, y: 4 } },
    { slotIndex: 6, role: 'MF', label: 'VOL', homeAnchor: { x: 8, y: 6 } },
    { slotIndex: 7, role: 'MF', label: 'PE', homeAnchor: { x: 12, y: 1 } },
    { slotIndex: 8, role: 'MF', label: 'MEI', homeAnchor: { x: 12, y: 5 } },
    { slotIndex: 9, role: 'MF', label: 'PD', homeAnchor: { x: 12, y: 9 } },
    { slotIndex: 10, role: 'FW', label: 'ATA', homeAnchor: { x: 14, y: 5 } },
  ],
  '3-5-2': [
    { slotIndex: 0, role: 'GK', label: 'GK', homeAnchor: { x: 0, y: 5 } },
    { slotIndex: 1, role: 'DF', label: 'ZAG', homeAnchor: { x: 4, y: 3 } },
    { slotIndex: 2, role: 'DF', label: 'ZAG', homeAnchor: { x: 4, y: 5 } },
    { slotIndex: 3, role: 'DF', label: 'ZAG', homeAnchor: { x: 4, y: 7 } },
    { slotIndex: 4, role: 'MF', label: 'AE', homeAnchor: { x: 9, y: 1 } },
    { slotIndex: 5, role: 'MF', label: 'VOL', homeAnchor: { x: 8, y: 5 } },
    { slotIndex: 6, role: 'MF', label: 'MEI', homeAnchor: { x: 11, y: 3 } },
    { slotIndex: 7, role: 'MF', label: 'MC', homeAnchor: { x: 11, y: 7 } },
    { slotIndex: 8, role: 'MF', label: 'AD', homeAnchor: { x: 9, y: 9 } },
    { slotIndex: 9, role: 'FW', label: 'ATA', homeAnchor: { x: 14, y: 4 } },
    { slotIndex: 10, role: 'FW', label: 'ATA', homeAnchor: { x: 14, y: 6 } },
  ],
  '4-4-2': [
    { slotIndex: 0, role: 'GK', label: 'GK', homeAnchor: { x: 0, y: 5 } },
    { slotIndex: 1, role: 'DF', label: 'LE', homeAnchor: { x: 5, y: 1 } },
    { slotIndex: 2, role: 'DF', label: 'ZAG', homeAnchor: { x: 4, y: 4 } },
    { slotIndex: 3, role: 'DF', label: 'ZAG', homeAnchor: { x: 4, y: 6 } },
    { slotIndex: 4, role: 'DF', label: 'LD', homeAnchor: { x: 5, y: 9 } },
    { slotIndex: 5, role: 'MF', label: 'ME', homeAnchor: { x: 10, y: 1 } },
    { slotIndex: 6, role: 'MF', label: 'VOL', homeAnchor: { x: 8, y: 4 } },
    { slotIndex: 7, role: 'MF', label: 'MC', homeAnchor: { x: 9, y: 6 } },
    { slotIndex: 8, role: 'MF', label: 'MD', homeAnchor: { x: 10, y: 9 } },
    { slotIndex: 9, role: 'FW', label: 'ATA', homeAnchor: { x: 14, y: 4 } },
    { slotIndex: 10, role: 'FW', label: 'ATA', homeAnchor: { x: 14, y: 6 } },
  ],
};

// Posições iniciais de Kickoff (cada time em seu próprio campo X <= 9)
export function getKickoffCoord(
  formation: FormationType,
  slotIndex: number,
  side: TeamSide,
  hasKickoff: boolean
): GridCoord {
  const anchors = FORMATION_ANCHORS[formation];
  const anchor = anchors[slotIndex] ?? anchors[0]!;
  let x = anchor.homeAnchor.x;
  let y = anchor.homeAnchor.y;
  const midX = Math.floor(GRID_WIDTH / 2) - 1; // 9
  const midY = Math.floor(GRID_HEIGHT / 2); // 5

  if (slotIndex === 0) {
    x = 0;
    y = midY;
  } else {
    x = Math.min(midX, Math.max(1, Math.round(anchor.homeAnchor.x * 0.62)));
    const isKickoffStriker =
      (formation === '4-3-3' && slotIndex === 9) ||
      (formation === '4-2-3-1' && slotIndex === 10) ||
      (formation === '3-5-2' && slotIndex === 9) ||
      (formation === '4-4-2' && slotIndex === 9);
    if (hasKickoff && isKickoffStriker) {
      x = midX;
      y = midY;
    } else if (!hasKickoff && x === midX && y === midY) {
      x = midX - 1;
    } else if (!hasKickoff && formation === '4-2-3-1' && slotIndex === 8) {
      x = midX - 2;
      y = midY;
    }
  }

  return mirrorCoordForSide({ x, y }, side);
}

export function buildArenaTiles(arenaId: ArenaId): Tile[] {
  const tiles: Tile[] = [];
  const lastX = GRID_WIDTH - 1;
  const lastY = GRID_HEIGHT - 1;
  for (let y = 0; y < GRID_HEIGHT; y++) {
    for (let x = 0; x < GRID_WIDTH; x++) {
      let terrain: TerrainType = 'grass';

      if (arenaId === 'floresta_cachoeiras') {
        const isPuddleA = x >= 6 && x <= 8 && y >= 2 && y <= 4;
        const isPuddleB = x >= 11 && x <= 13 && y >= 6 && y <= 8;
        if (isPuddleA || isPuddleB) terrain = 'puddle';
      } else if (arenaId === 'praia_ondas') {
        if (y === 0 || y === lastY) terrain = 'soft_sand';
      } else if (arenaId === 'pico_branco') {
        if (x >= 6 && x <= 13 && y >= 3 && y <= 7) terrain = 'ice';
      } else if (arenaId === 'cratera_trovao') {
        if ((x === 4 || x === 15) && (y === 2 || y === 8)) terrain = 'energy_core';
      }

      const isPenaltyBox: TeamSide | undefined =
        y >= 3 && y <= 7 ? (x <= 2 ? 'home' : x >= GRID_WIDTH - 3 ? 'away' : undefined) : undefined;
      const isGoalTile: TeamSide | undefined =
        y >= 4 && y <= 6 ? (x === 0 ? 'home' : x === lastX ? 'away' : undefined) : undefined;

      tiles.push({ x, y, terrain, isPenaltyBox, isGoalTile });
    }
  }
  return tiles;
}

export function getTileAt(tiles: Tile[], coord: GridCoord): Tile | undefined {
  if (!isInsideGrid(coord)) return undefined;
  return tiles[coord.y * GRID_WIDTH + coord.x];
}
