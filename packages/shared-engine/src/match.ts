import type {
  ArenaId,
  FormationType,
  GridCoord,
  MatchState,
  PlayerStatus,
  PlayerUnit,
  SchoolId,
  TeamSide,
} from './types';
import {
  GRID_HEIGHT,
  GRID_WIDTH,
  MAX_PA_PER_ROUND,
  MAX_ROUNDS,
  MAX_TEAM_SPIRIT,
  PLANNING_DURATION_MS,
  buildArenaTiles,
  getKickoffCoord,
  getOppositeSide,
  isInPenaltyBox,
  manhattanDistance,
} from './constants';
import { SCHOOL_PRESETS, instantiateSchoolRoster } from './catalog';
import { instantiateDraftRoster } from './draftCatalog';
import { type CustomSquadConfig, instantiateCustomSquad } from './squadCode';

export interface CreateMatchOptions {
  matchId?: string;
  homeSchool?: SchoolId;
  awaySchool?: SchoolId;
  customHomeSquad?: CustomSquadConfig;
  homeDraftIds?: string[];
  awayDraftIds?: string[];
  homeFormation?: FormationType;
  awayFormation?: FormationType;
  arenaId?: ArenaId;
  kickoffSide?: TeamSide;
  initialSpirit?: number;
  allowOvertime?: boolean;
}

export function refreshStatusEffects(state: MatchState): void {
  for (const unit of state.units) {
    if (unit.onBench || !unit.coord) {
      unit.statusEffects = [];
      continue;
    }

    const nextStatuses: PlayerStatus[] = [];
    // Preserva stunned se já estiver marcado para a rodada atual
    if (unit.statusEffects.includes('stunned')) {
      nextStatuses.push('stunned');
    }

    if (unit.stamina <= 1) {
      nextStatuses.push('exhausted');
    }

    const enemySide = getOppositeSide(unit.side);
    const pressured = state.units.some(
      (other) =>
        !other.onBench &&
        other.side === enemySide &&
        other.coord &&
        !other.statusEffects.includes('stunned') &&
        manhattanDistance(unit.coord!, other.coord) <= 1
    );
    if (pressured) {
      nextStatuses.push('under_pressure');
    }

    // Trava anti-banheirinha: Isolado (-15%) na faixa final rival sem aliado a <= 5 tiles
    if (unit.role !== 'GK') {
      const inRivalFinalStrip =
        unit.side === 'home' ? unit.coord.x >= GRID_WIDTH - 3 : unit.coord.x <= 2;
      if (inRivalFinalStrip) {
        const hasNearbyAlly = state.units.some(
          (ally) =>
            ally.id !== unit.id &&
            !ally.onBench &&
            ally.side === unit.side &&
            ally.coord &&
            manhattanDistance(unit.coord!, ally.coord) <= 5
        );
        if (!hasNearbyAlly) {
          nextStatuses.push('isolated');
        }
      }
    }

    unit.statusEffects = nextStatuses;
  }
}

export function resetPositionsForKickoff(state: MatchState, kickoffSide: TeamSide): void {
  let carrier: PlayerUnit | undefined;

  const usedKickoffKeys = new Set<string>();
  for (const unit of state.units) {
    if (unit.onBench) {
      unit.coord = null;
      continue;
    }
    const formation = state.teams[unit.side].formation;
    const isKickoffTeam = unit.side === kickoffSide;
    let coord = getKickoffCoord(formation, unit.formationSlotIndex, unit.side, isKickoffTeam);
    if (usedKickoffKeys.has(`${coord.x},${coord.y}`)) {
      const dirX = unit.side === 'home' ? -1 : 1;
      for (const [dx, dy] of [
        [dirX, 0],
        [0, 1],
        [0, -1],
        [-dirX, 0],
        [dirX, 1],
        [dirX, -1],
      ]) {
        const nx = Math.max(1, Math.min(GRID_WIDTH - 2, coord.x + dx!));
        const ny = Math.max(0, Math.min(GRID_HEIGHT - 1, coord.y + dy!));
        if (!usedKickoffKeys.has(`${nx},${ny}`)) {
          coord = { x: nx, y: ny };
          break;
        }
      }
    }
    usedKickoffKeys.add(`${coord.x},${coord.y}`);
    unit.coord = coord;
    // Limpa atordoamento após gol/reinício
    unit.statusEffects = unit.statusEffects.filter((s) => s !== 'stunned');
  }

  const midY = Math.floor(GRID_HEIGHT / 2);
  const kickoffUnits = state.units.filter((u) => u.side === kickoffSide && !u.onBench && u.coord);
  carrier =
    kickoffUnits.find((u) => u.role === 'FW' && u.coord!.y === midY) ??
    kickoffUnits.find((u) => u.role === 'FW') ??
    kickoffUnits.find((u) => u.role === 'MF');

  if (carrier && carrier.coord) {
    state.ball = {
      coord: { ...carrier.coord },
      carrierUnitId: carrier.id,
      isAerial: false,
      loose: undefined,
    };
  }

  refreshStatusEffects(state);
}

export function setupCornerKick(
  state: MatchState,
  attackingSide: TeamSide,
  cornerY: number
): { takerId: string; cornerCoord: GridCoord } {
  const defSide = getOppositeSide(attackingSide);
  const lastX = GRID_WIDTH - 1;
  const midY = Math.floor(GRID_HEIGHT / 2);
  const cornerX = attackingSide === 'home' ? lastX : 0;
  const cornerCoord: GridCoord = { x: cornerX, y: cornerY === 0 ? 0 : GRID_HEIGHT - 1 };

  const attackers = state.units
    .filter((u) => u.side === attackingSide && !u.onBench && u.role !== 'GK')
    .sort((a, b) => b.stats.pas - a.stats.pas);
  const taker = attackers[0]!;
  taker.coord = { ...cornerCoord };

  const boxAttackers = attackers
    .slice(1)
    .sort((a, b) => b.stats.chu - a.stats.chu)
    .slice(0, 3);
  const atkCoords: GridCoord[] =
    attackingSide === 'home'
      ? [
          { x: lastX - 1, y: midY - 1 },
          { x: lastX - 2, y: midY },
          { x: lastX - 1, y: midY + 1 },
        ]
      : [
          { x: 1, y: midY - 1 },
          { x: 2, y: midY },
          { x: 1, y: midY + 1 },
        ];

  boxAttackers.forEach((u, idx) => {
    u.coord = { ...atkCoords[idx]! };
  });

  const defenders = state.units
    .filter((u) => u.side === defSide && !u.onBench && u.role !== 'GK')
    .sort((a, b) => b.stats.def - a.stats.def)
    .slice(0, 3);
  const defCoords: GridCoord[] =
    attackingSide === 'home'
      ? [
          { x: lastX - 1, y: midY - 2 },
          { x: lastX - 1, y: midY },
          { x: lastX - 1, y: midY + 2 },
        ]
      : [
          { x: 1, y: midY - 2 },
          { x: 1, y: midY },
          { x: 1, y: midY + 2 },
        ];

  defenders.forEach((u, idx) => {
    u.coord = { ...defCoords[idx]! };
  });

  const gk = state.units.find((u) => u.side === defSide && !u.onBench && u.role === 'GK');
  if (gk) {
    gk.coord = { x: defSide === 'home' ? 0 : lastX, y: midY };
  }

  state.ball = {
    coord: { ...cornerCoord },
    carrierUnitId: taker.id,
    isAerial: false,
    loose: undefined,
  };
  state.phase = 'CORNER_KICK';
  refreshStatusEffects(state);

  return { takerId: taker.id, cornerCoord };
}

export function createMatchState(options: CreateMatchOptions = {}): MatchState {
  const homeSchoolId = options.homeSchool ?? 'estrela';
  const awaySchoolId = options.awaySchool ?? 'cascata';
  const homePreset = SCHOOL_PRESETS[homeSchoolId];
  const awayPreset = SCHOOL_PRESETS[awaySchoolId];
  const arenaId: ArenaId = options.arenaId ?? homePreset.homeArenaId;
  const kickoffSide: TeamSide = options.kickoffSide ?? 'home';
  const initialSpirit = options.initialSpirit ?? 10;

  const isDraftMatch = Boolean(options.homeDraftIds?.length && options.awayDraftIds?.length);
  const homeFormation = options.homeFormation ?? homePreset.defaultFormation;
  const awayFormation = options.awayFormation ?? awayPreset.defaultFormation;

  const homeUnits = isDraftMatch
    ? instantiateDraftRoster(options.homeDraftIds!, 'home', homeFormation)
    : options.customHomeSquad
      ? instantiateCustomSquad(options.customHomeSquad, 'home')
      : instantiateSchoolRoster(homeSchoolId, 'home');
  const awayUnits = isDraftMatch
    ? instantiateDraftRoster(options.awayDraftIds!, 'away', awayFormation)
    : instantiateSchoolRoster(awaySchoolId, 'away');

  const homeTeamMeta = isDraftMatch
    ? {
        schoolId: 'custom' as const,
        displayName: 'Draft Estelar',
        shortTag: 'DRF',
        primaryColor: '#D9382E',
        secondaryColor: '#FEF3C7',
        uniformId: 'estrela_home',
        formation: homeFormation,
        stance: 'possession' as const,
        teamTacticId: 'formacao_relampago' as const,
      }
    : options.customHomeSquad
      ? {
          schoolId: 'custom' as const,
          displayName: options.customHomeSquad.displayName || 'Seleção Estelar',
          shortTag: 'CUS',
          primaryColor: '#D97706',
          secondaryColor: '#FEF3C7',
          uniformId: 'custom_home',
          formation: options.customHomeSquad.formation,
          stance: options.customHomeSquad.stance,
          teamTacticId: options.customHomeSquad.teamTacticId,
        }
      : {
          schoolId: homePreset.schoolId,
          displayName: homePreset.displayName,
          shortTag: homePreset.shortTag,
          primaryColor: homePreset.primaryColor,
          secondaryColor: homePreset.secondaryColor,
          uniformId: `${homePreset.schoolId}_home`,
          formation: homePreset.defaultFormation,
          stance: homePreset.defaultStance,
          teamTacticId: homePreset.teamTacticId,
        };

  const state: MatchState = {
    matchId: options.matchId ?? `match_${Date.now()}`,
    rulesetVersion: '3.1.0',
    arenaId,
    gridWidth: GRID_WIDTH,
    gridHeight: GRID_HEIGHT,
    tiles: buildArenaTiles(arenaId),
    units: [...homeUnits, ...awayUnits],
    ball: {
      coord: { x: 7, y: 4 },
      carrierUnitId: null,
      isAerial: false,
    },
    teams: {
      home: {
        side: 'home',
        ...homeTeamMeta,
        score: 0,
        teamSpirit: initialSpirit,
        maxTeamSpirit: MAX_TEAM_SPIRIT,
        teamTacticUsed: false,
        substitutionsLeft: 3,
        planCommitted: false,
      },
      away: {
        side: 'away',
        schoolId: isDraftMatch ? 'custom' : awayPreset.schoolId,
        displayName: isDraftMatch ? 'Draft Rival' : awayPreset.displayName,
        shortTag: isDraftMatch ? 'RIV' : awayPreset.shortTag,
        primaryColor: isDraftMatch ? '#2B66C8' : awayPreset.primaryColor,
        secondaryColor: isDraftMatch ? '#DBEAFE' : awayPreset.secondaryColor,
        uniformId: `${awayPreset.schoolId}_away`,
        score: 0,
        formation: isDraftMatch ? awayFormation : awayPreset.defaultFormation,
        stance: awayPreset.defaultStance,
        teamSpirit: initialSpirit,
        maxTeamSpirit: MAX_TEAM_SPIRIT,
        teamTacticId: awayPreset.teamTacticId,
        teamTacticUsed: false,
        substitutionsLeft: 3,
        planCommitted: false,
      },
    },
    roundNumber: 1,
    maxRounds: MAX_ROUNDS,
    maxActionPointsPerRound: MAX_PA_PER_ROUND,
    matchMinute: 0,
    half: 1,
    phase: 'PLANNING',
    planningDeadlineTs: Date.now() + PLANNING_DURATION_MS,
    winner: null,
    lastGoalBy: null,
    allowOvertime: options.allowOvertime ?? false,
    overtimeRound: 0,
  };

  // Garante que GK comece dentro da área mesmo se algo mudar
  resetPositionsForKickoff(state, kickoffSide);

  // Sanity: nenhum jogador de linha na área do próprio GK no kickoff
  for (const u of state.units) {
    if (!u.onBench && u.coord && u.role !== 'GK' && isInPenaltyBox(u.coord, u.side)) {
      u.coord.x = u.side === 'home' ? 3 : GRID_WIDTH - 4;
    }
  }

  return state;
}
