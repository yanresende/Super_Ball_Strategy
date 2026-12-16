// Contratos Oficiais v3.1.0 - Raio Tático: Liga Estelar

export type TeamSide = 'home' | 'away';

export type ElementType = 'fire' | 'wood' | 'wind' | 'earth';

export type TerrainType =
  | 'grass'
  | 'puddle'
  | 'soft_sand'
  | 'firm_sand'
  | 'ice'
  | 'energy_core';

export type FormationType = '4-3-3' | '4-4-2' | '3-5-2' | '4-2-3-1';

export type TacticalStance = 'high_press' | 'low_block' | 'counter' | 'possession';

export type HissatsuCategory = 'CH' | 'DR' | 'BL' | 'GK' | 'UTIL';

export type PositionRole = 'GK' | 'DF' | 'MF' | 'FW';

export type PositionLabel =
  | 'GK'
  | 'ZAG'
  | 'LE'
  | 'LD'
  | 'VOL'
  | 'MC'
  | 'MEI'
  | 'ME'
  | 'MD'
  | 'AE'
  | 'AD'
  | 'PE'
  | 'PD'
  | 'ATA';

export type PlayerStatus = 'under_pressure' | 'stunned' | 'exhausted' | 'isolated';

export type SchoolId = 'estrela' | 'cascata' | 'pico_branco' | 'trovao';

export type ArenaId =
  | 'escola_estrela'
  | 'floresta_cachoeiras'
  | 'praia_ondas'
  | 'pico_branco'
  | 'cratera_trovao';

export type TeamTacticId =
  | 'formacao_relampago'
  | 'espiral_mare'
  | 'armadilha_polar'
  | 'tempestade_pressao';

export type ConditionalTriggerRule =
  | 'ANY_SHOT'
  | 'HISSATSU_ONLY'
  | 'DANGEROUS_THREAT';

export type ResolutionSubphase =
  | 'REVEAL'
  | 'TEAM_TACTIC'
  | 'MOVEMENT_AND_SHIFT'
  | 'DUELS_AND_CLASHES'
  | 'PASSES_AND_SUBS'
  | 'SHOTS_AND_GK';

export interface GridCoord {
  x: number; // 0..15
  y: number; // 0..8
}

export interface Tile {
  x: number;
  y: number;
  terrain: TerrainType;
  isPenaltyBox?: TeamSide;
  isGoalTile?: TeamSide;
  tempDecal?: {
    kind: TerrainType | 'scorch' | 'crater' | 'frost' | 'splash';
    remainingRounds: number;
  };
}

export interface VisualProfile {
  bodyId: 'standard' | 'robust_gk';
  hairId: string;
  accessoryId?: string;
  portraitId: string;
  paletteIndices: {
    skin: number;
    hair: number;
    accent: number;
  };
}

export interface HissatsuDefinition {
  hissatsuId: string;
  name: string;
  category: HissatsuCategory;
  element: ElementType;
  tier: 'quick' | 'advanced' | 'ultimate';
  spiritCost: number;
  staminaCost: number;
  partnerStaminaCost?: number;
  powerBonus: number;
  cooldownTurns: number;
  maxUsesPerMatch?: number;
  supportsChainShot?: boolean;
  requiresCoopPartner?: boolean;
  isLobParabola?: boolean;
  isTeleport?: boolean;
  blocksChainShot?: boolean;
  blockReductionPct?: number;
  ignoresLineIntercept?: boolean;
  cancelsRebound?: boolean;
  pushesBlocker?: boolean;
  drainsGkStamina?: number;
  extraAdvanceTiles?: number;
  grantsFreePass?: boolean;
  autoLobOnSave?: boolean;
  description: string;
}

export interface PlayerHissatsu {
  hissatsuId: string;
  name: string;
  category: HissatsuCategory;
  element: ElementType;
  tier: 'quick' | 'advanced' | 'ultimate';
  spiritCost: number;
  staminaCost: number;
  partnerStaminaCost?: number;
  powerBonus: number;
  cooldownTurns: number;
  remainingCooldown: number;
  maxUsesPerMatch?: number;
  usesSpent: number;
  supportsChainShot?: boolean;
  requiresCoopPartner?: boolean;
  isLobParabola?: boolean;
}

export interface PlayerStats {
  chu: number;
  dri: number;
  pas: number;
  def: number;
  gol: number;
  mov: 2 | 3 | 4 | 5 | 6;
}

export interface PlayerUnit {
  id: string;
  catalogIndex: number; // 0..55
  templateId: string;
  schoolId: SchoolId;
  name: string;
  shortName: string;
  isCaptain?: boolean;
  side: TeamSide;
  role: PositionRole;
  positionLabel: PositionLabel;
  formationSlotIndex: number; // 0..10 (titulares), -1 (SUB)
  element: ElementType;
  capCost: 2 | 3 | 4;
  coord: GridCoord | null;
  onBench: boolean;
  stamina: number; // 0..8
  maxStamina: 8;
  stats: PlayerStats;
  passiveId: string;
  hissatsus: PlayerHissatsu[];
  statusEffects: PlayerStatus[];
  spentStaminaLastTurn: boolean;
  visualProfile: VisualProfile;
}

export type OrderType =
  | 'MOVE'
  | 'PASS'
  | 'LOB'
  | 'GO_AT'
  | 'TACKLE'
  | 'SHOOT'
  | 'HOLD'
  | 'USE_HISSATSU'
  | 'CHAIN_SUPPORT'
  | 'USE_TEAM_TACTIC'
  | 'SUBSTITUTE'
  | 'CHANGE_STANCE'
  | 'CHANGE_FORMATION';

export interface PlannedOrder {
  orderIndex: 1 | 2 | 3 | 4;
  type: OrderType;
  actorId?: string;
  path?: GridCoord[];
  moveTo?: GridCoord;
  useSprint?: boolean;
  targetCoord?: GridCoord;
  targetUnitId?: string;
  hissatsuId?: string;
  linkedShooterId?: string;
  partnerUnitId?: string;
  benchInUnitId?: string;
  teamTacticId?: TeamTacticId;
  newStance?: TacticalStance;
  newFormation?: FormationType;
}

export interface ConditionalDefenseOrder {
  defenderId: string;
  hissatsuId: string;
  triggerRule: ConditionalTriggerRule;
  preferredZoneY?: 3 | 4 | 5;
}

export interface RoundPlan {
  roundNumber: number;
  side: TeamSide;
  orders: PlannedOrder[];
  conditionalDefense?: ConditionalDefenseOrder;
  newStance?: TacticalStance;
  newFormation?: FormationType;
}

export interface DuelOutcome {
  chancePercent: number; // 5..95
  critChancePct: number; // 8..15
  rolledValue: number; // 1..100
  succeeded: boolean;
  isCritical: boolean;
  isMiracleSave: boolean;
  effectivePowerAtk: number;
  effectivePowerDef: number;
}

export interface LooseBallState {
  coord: GridCoord;
  fromEvent: 'LEAD_PASS_MISS' | 'REBOUND' | 'DEFLECTION';
  contestedByIds: string[];
}

export type MatchPhase =
  | 'WAITING'
  | 'KICKOFF'
  | 'PLANNING'
  | 'RESOLVING'
  | 'CORNER_KICK'
  | 'HALFTIME'
  | 'OVERTIME'
  | 'PENALTIES'
  | 'FINISHED';

export interface TeamMatchState {
  side: TeamSide;
  schoolId: SchoolId | 'custom';
  displayName: string;
  shortTag: string;
  primaryColor: string;
  secondaryColor: string;
  uniformId: string;
  score: number;
  formation: FormationType;
  stance: TacticalStance;
  teamSpirit: number; // 0..30
  maxTeamSpirit: 30;
  teamTacticId: TeamTacticId;
  teamTacticUsed: boolean;
  substitutionsLeft: number; // 0..3
  planCommitted: boolean;
}

export interface MatchState {
  matchId: string;
  rulesetVersion: '3.1.0';
  arenaId: ArenaId;
  gridWidth: 20;
  gridHeight: 11;
  tiles: Tile[];
  units: PlayerUnit[];
  ball: {
    coord: GridCoord;
    carrierUnitId: string | null;
    isAerial: boolean;
    loose?: LooseBallState;
  };
  teams: Record<TeamSide, TeamMatchState>;
  roundNumber: number; // 1..12
  maxRounds: 12;
  maxActionPointsPerRound: 4;
  matchMinute: number; // 0..90
  half: 1 | 2;
  phase: MatchPhase;
  planningDeadlineTs: number;
  winner: TeamSide | 'draw' | null;
  lastGoalBy?: TeamSide | null;
  tideRemainingRounds?: number;
  allowOvertime?: boolean;
  overtimeRound?: number; // 1..3 (Gol de Ouro)
}

export type MatchEventKind =
  | 'PLANS_REVEALED'
  | 'TEAM_TACTIC_ACTIVATED'
  | 'UNIT_MOVED'
  | 'PATH_COLLISION'
  | 'FORMATION_SHIFT'
  | 'LOOSE_BALL_CONTEST'
  | 'CORNER_SETUP'
  | 'TERRAIN_TRIGGERED'
  | 'TIDE_EVENT'
  | 'HISSATSU_CUTIN'
  | 'HISSATSU_CLASH'
  | 'CHAIN_SHOT_LINKED'
  | 'ORDER_CANCELLED_REFUND'
  | 'CRITICAL_TRIGGERED'
  | 'MIRACLE_SAVE'
  | 'KNOCKBACK_UNIT'
  | 'REBOUND_TRIGGERED'
  | 'TERRAIN_DECAL'
  | 'DUEL_RESOLVED'
  | 'BALL_TRAJECTORY'
  | 'PASS_INTERCEPTED'
  | 'GOAL_SCORED'
  | 'SAVE_MADE'
  | 'HOLD_EXECUTED'
  | 'SUBSTITUTION_DONE'
  | 'HALFTIME_REACHED'
  | 'ROUND_ENDED'
  | 'MATCH_ENDED';

export interface MatchEvent {
  seq: number;
  subphase: ResolutionSubphase;
  animationBudgetMs: number;
  kind: MatchEventKind;
  summary: string;
  payload: Record<string, unknown>;
}

export type AiDifficulty = 'easy' | 'normal' | 'tactical';

export interface ReplayLog {
  matchId: string;
  rulesetVersion: '3.1.0';
  arenaId: ArenaId;
  homeTeamName: string;
  awayTeamName: string;
  rounds: Array<{ roundNumber: number; homePlan: RoundPlan; awayPlan: RoundPlan }>;
  finalScore: { home: number; away: number };
}

export interface RoundResolutionResult {
  previousState: MatchState;
  nextState: MatchState;
  snapshots?: Partial<Record<ResolutionSubphase, MatchState>>;
  revealedPlans: {
    home: RoundPlan;
    away: RoundPlan;
  };
  events: MatchEvent[];
  totalAnimationBudgetMs: number;
}

export interface FormationSlotAnchor {
  slotIndex: number; // 0..10
  role: PositionRole;
  label: PositionLabel;
  homeAnchor: GridCoord;
}

export interface ShiftPreview {
  unitId: string;
  from: GridCoord;
  to: GridCoord;
}

export interface ActionPreview {
  chancePercent: number;
  critChancePct: number;
  effectivePowerAtk: number;
  effectivePowerDef: number;
  elementMultiplier: number;
  isStab: boolean;
  notes: string[];
}
