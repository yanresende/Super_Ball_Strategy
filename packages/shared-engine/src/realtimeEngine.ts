import { ELEMENT_BEATS, FORMATION_ANCHORS, GRID_HEIGHT, GRID_WIDTH } from './constants';
import { DRAFT_CHARACTERS } from './draftCatalog';
import { createSeededRng } from './math';
import {
  FLY_ARCHETYPE_META,
  computeMatchUnitBonds,
  getArchetypeFromProfile,
  getArchetypeMultiplier,
  getTeamArchetype,
  type ActiveTeamBond,
  type BondModifiers,
  type FlyArchetype,
} from './teamBonds';
import type {
  ArenaId,
  ElementType,
  FormationType,
  HissatsuCategory,
  MatchState,
  PlayerHissatsu,
  PlayerUnit,
  TeamSide,
} from './types';

export const RT_HALF_DURATION_SEC = 90;
export const RT_TOTAL_DURATION_SEC = 180; // 3 minutos reais (2x 90s)
export const RT_SLOWMO_DURATION_SEC = 2.0;
export const RT_AWAKENING_DURATION_SEC = 15.0;
export const RT_FATIGUE_THRESHOLD_PCT = 35;

export type LivePosture = 'high_press' | 'balanced' | 'counter';
export type ControlMode = 'manual' | 'auto';
export type PlaybackSpeed = 1 | 2;

export type RallyPhase =
  | 'KICKOFF'
  | 'BUILDUP'
  | 'INFILTRATION'
  | 'DECISIVE_PASS'
  | 'SHOT_CLASH'
  | 'GOAL_CELEBRATION'
  | 'HALFTIME'
  | 'FINISHED';

export type ClashKind = 'DRIBBLE' | 'PASS' | 'SHOT';

export type ClashOutcome =
  | 'CRITICAL_GOAL'
  | 'GOAL'
  | 'PERFECT_BLOCK'
  | 'PARTIAL_TOUCH_REBOUND'
  | 'DRIBBLE_WIN'
  | 'INTERCEPTED'
  | 'PASS_COMPLETE'
  | 'PASS_INTERCEPTED';

export type RtUnitPose = 'idle' | 'run' | 'kick' | 'tackle' | 'save' | 'hit' | 'win';

export interface RtUnitState {
  unit: PlayerUnit;
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  facing: -1 | 1;
  isMoving: boolean;
  actionPose: RtUnitPose;
  actionPoseTimerSec: number;
  staminaPct: number; // 0..100
  charge: number; // 0..100 (barra do Hissatsu)
  archetype: FlyArchetype;
  isStarCard: boolean;
  primedBoostSec: number; // buff temporário quando ativado ao vivo fora do slow-mo
  primaryHissatsu: PlayerHissatsu | null;
}

export interface RtBallState {
  x: number;
  y: number;
  z: number; // altura 0..1 para chutes/lobs
  carrierId: string | null;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  flightProgress: number; // 0..1
  inFlight: boolean;
  isLob: boolean;
}

export interface RtTeamState {
  side: TeamSide;
  name: string;
  primaryColor: string;
  secondaryColor: string;
  formation: FormationType;
  posture: LivePosture;
  score: number;
  morale: number; // 0..100
  awakeningRemainingSec: number; // 0..15
  archetype: FlyArchetype;
  bonds: ActiveTeamBond[];
  bondMods: BondModifiers;
  starCardIds: string[]; // 5 craques titulares na barra inferior
  consecutiveAttacks: number;
  subsUsed: number;
  lastTacticAdjustSec: number;
  stats: {
    shots: number;
    shotsOnTarget: number;
    saves: number;
    dribblesWon: number;
    passesCompleted: number;
    hissatsusUsed: number;
    awakenings: number;
  };
}

export interface RtSlowMoPrompt {
  id: number;
  kind: ClashKind;
  remainingSec: number;
  totalSec: number;
  userSide: TeamSide;
  userUnitId: string;
  userHissatsu: PlayerHissatsu;
  opponentUnitId: string;
  attackerId: string;
  defenderId: string;
  attackerSide: TeamSide;
  attackerArchetype: FlyArchetype;
  defenderArchetype: FlyArchetype;
  baseAttackPower: number;
  baseDefensePower: number;
  userIsAttacker: boolean;
  headline: string;
}

export interface RtClashBanner {
  id: number;
  kind: ClashKind;
  attackerId: string;
  defenderId: string;
  attackerName: string;
  defenderName: string;
  attackerPos: string;
  defenderPos: string;
  attackerElement: ElementType;
  defenderElement: ElementType;
  attackerSide: TeamSide;
  attackerArchetype: FlyArchetype;
  defenderArchetype: FlyArchetype;
  archetypeAdvantage: 'attacker' | 'defender' | 'neutral';
  attackerHissatsuId?: string;
  defenderHissatsuId?: string;
  attackerHissatsuName?: string;
  defenderHissatsuName?: string;
  attackPower: number;
  defensePower: number;
  outcome: ClashOutcome;
  isCritical: boolean;
  headline: string;
  subline: string;
  remainingSec: number;
  totalSec: number;
}

export interface RtVfxEvent {
  nonce: number;
  kind: ClashKind | 'AWAKENING' | 'GOAL';
  hissatsuId?: string;
  sourceUnitId?: string;
  targetUnitId?: string;
  from: { x: number; y: number };
  to: { x: number; y: number };
  outcome?: ClashOutcome;
  isCritical?: boolean;
  accent: string;
}

export interface RtTickerItem {
  id: number;
  clockLabel: string;
  text: string;
  tone: 'info' | 'clash' | 'goal' | 'awakening' | 'sub';
}

export interface RealTimeMatchState {
  seed: number;
  rngStep: number;
  arenaId: ArenaId;
  localSide: TeamSide;
  aiVsAi: boolean;
  controlMode: ControlMode;
  speed: PlaybackSpeed;
  isPaused: boolean;
  half: 1 | 2;
  elapsedSec: number; // 0..180
  phase: RallyPhase;
  phaseTimerSec: number;
  phaseDurationSec: number;
  possessionSide: TeamSide;
  lastPasserId: string | null;
  ball: RtBallState;
  teams: Record<TeamSide, RtTeamState>;
  units: Record<string, RtUnitState>;
  slowMoPrompt: RtSlowMoPrompt | null;
  activeClash: RtClashBanner | null;
  lastVfxEvent: RtVfxEvent | null;
  vfxNonce: number;
  ticker: RtTickerItem[];
  tickerSeq: number;
  halftimeAutoTimerSec: number;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function nextRand(state: RealTimeMatchState): number {
  state.rngStep += 1;
  const rng = createSeededRng(state.seed ^ Math.imul(state.rngStep, 2654435761));
  return rng.next();
}

export function formatMatchClock(elapsedSec: number): string {
  const clamped = clamp(Math.floor(elapsedSec), 0, RT_TOTAL_DURATION_SEC);
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function pickPrimaryHissatsu(unit: PlayerUnit, preferredCats?: HissatsuCategory[]): PlayerHissatsu | null {
  if (!unit.hissatsus.length) return null;
  if (preferredCats && preferredCats.length > 0) {
    for (const cat of preferredCats) {
      const found = unit.hissatsus.find((h) => h.category === cat);
      if (found) return found;
    }
  }
  if (unit.role === 'GK') {
    return unit.hissatsus.find((h) => h.category === 'GK') ?? unit.hissatsus[0]!;
  }
  if (unit.role === 'FW') {
    return (
      unit.hissatsus.find((h) => h.category === 'CH') ??
      unit.hissatsus.find((h) => h.category === 'DR') ??
      unit.hissatsus[0]!
    );
  }
  if (unit.role === 'MF') {
    return (
      unit.hissatsus.find((h) => h.category === 'DR' || h.category === 'UTIL') ??
      unit.hissatsus[0]!
    );
  }
  return unit.hissatsus.find((h) => h.category === 'BL') ?? unit.hissatsus[0]!;
}

function pickStarCardIds(units: RtUnitState[], side: TeamSide): string[] {
  const starters = units.filter((u) => u.unit.side === side && !u.unit.onBench);
  const gk = starters.find((u) => u.unit.role === 'GK');
  const outfield = starters
    .filter((u) => u.unit.role !== 'GK')
    .sort((a, b) => {
      const capScoreA = a.unit.isCaptain ? 100 : 0;
      const capScoreB = b.unit.isCaptain ? 100 : 0;
      const statA = a.unit.stats.chu + a.unit.stats.dri + a.unit.stats.pas + a.unit.stats.def + capScoreA;
      const statB = b.unit.stats.chu + b.unit.stats.dri + b.unit.stats.pas + b.unit.stats.def + capScoreB;
      return statB - statA;
    });

  // Garantir 1 GK + 1 DF/MF + 3 maiores estrelas (total 5 cartas)
  const picked: RtUnitState[] = [];
  if (gk) picked.push(gk);
  for (const u of outfield) {
    if (picked.length >= 5) break;
    picked.push(u);
  }
  return picked.map((u) => u.unit.id);
}

function getFormationTarget(
  unit: PlayerUnit,
  formation: FormationType,
  posture: LivePosture,
  hasPossession: boolean,
  ballX: number,
  ballY: number
): { x: number; y: number } {
  const anchors = FORMATION_ANCHORS[formation];
  const slot = clamp(unit.formationSlotIndex, 0, anchors.length - 1);
  const anchorCoord = anchors[slot]?.homeAnchor ?? { x: 8, y: 5 };
  let baseX = unit.side === 'home' ? anchorCoord.x : GRID_WIDTH - 1 - anchorCoord.x;
  let baseY = anchorCoord.y;

  if (unit.role === 'GK') {
    const gkX = unit.side === 'home' ? 0.7 : GRID_WIDTH - 1.7;
    const gkY = clamp(GRID_HEIGHT / 2 - 0.5 + (ballY - 5) * 0.22, 3.6, 6.4);
    return { x: gkX, y: gkY };
  }

  const dir = unit.side === 'home' ? 1 : -1;
  // Deslocamento dinâmico pela posse + postura + bola
  const postureShift =
    posture === 'high_press' ? 2.1 : posture === 'counter' ? -1.4 : 0.4;
  const possShift = hasPossession ? 2.2 : -1.5;
  const ballPullX = (ballX - GRID_WIDTH / 2) * 0.28;
  const ballPullY = (ballY - GRID_HEIGHT / 2) * 0.24;

  baseX = clamp(baseX + dir * (postureShift + possShift) + ballPullX, 1.5, GRID_WIDTH - 2.5);
  baseY = clamp(baseY + ballPullY, 0.8, GRID_HEIGHT - 1.8);
  return { x: baseX, y: baseY };
}

function pushTicker(
  state: RealTimeMatchState,
  text: string,
  tone: RtTickerItem['tone'] = 'info'
) {
  state.tickerSeq += 1;
  state.ticker = [
    {
      id: state.tickerSeq,
      clockLabel: formatMatchClock(state.elapsedSec),
      text,
      tone,
    },
    ...state.ticker.slice(0, 14),
  ];
}

function addMorale(state: RealTimeMatchState, side: TeamSide, delta: number, reason?: string) {
  const team = state.teams[side];
  if (team.awakeningRemainingSec > 0 && delta > 0) return; // Já está despertado

  const mult = delta > 0 ? team.bondMods.moraleGainMult : 1;
  team.morale = clamp(Math.round(team.morale + delta * mult), 0, 100);

  if (team.morale >= 100 && team.awakeningRemainingSec <= 0) {
    team.morale = 100;
    team.awakeningRemainingSec = RT_AWAKENING_DURATION_SEC;
    team.stats.awakenings += 1;
    // Bônus instantâneo de carga de Hissatsu ao despertar
    for (const u of Object.values(state.units)) {
      if (u.unit.side === side && !u.unit.onBench) {
        u.charge = clamp(u.charge + 25, 0, 100);
      }
    }
    state.vfxNonce += 1;
    state.lastVfxEvent = {
      nonce: state.vfxNonce,
      kind: 'AWAKENING',
      from: { x: state.ball.x, y: state.ball.y },
      to: { x: state.ball.x, y: state.ball.y },
      accent: '#facc15',
    };
    pushTicker(
      state,
      `🔥 MODO DESPERTAR! ${team.name} atinge 100% de Moral (+20% atributos e 2x Crítico por 15s)!${reason ? ` (${reason})` : ''}`,
      'awakening'
    );
  }
}

function getStarters(state: RealTimeMatchState, side: TeamSide): RtUnitState[] {
  return Object.values(state.units).filter((u) => u.unit.side === side && !u.unit.onBench);
}

function pickSmartTarget(
  state: RealTimeMatchState,
  side: TeamSide,
  roles: Array<'GK' | 'DF' | 'MF' | 'FW'>,
  purpose: 'BUILDUP' | 'INFILTRATION' | 'DECISIVE_PASS' | 'SHOT',
  excludeId?: string | null
): RtUnitState {
  const starters = getStarters(state, side);
  const matching = starters.filter(
    (u) => roles.includes(u.unit.role) && u.unit.id !== excludeId
  );
  const pool = matching.length > 0 ? matching : starters.filter((u) => u.unit.id !== excludeId);
  if (pool.length === 0) return starters[0]!;
  if (pool.length === 1) return pool[0]!;

  const enemySide: TeamSide = side === 'home' ? 'away' : 'home';
  const team = state.teams[side];
  const carrier = excludeId ? state.units[excludeId] : null;
  const carrierName = carrier?.unit.name.toLowerCase() ?? '';

  const scored = pool.map((u) => {
    const s = u.unit.stats;
    let score = 0;

    // 1. Atributo principal para a fase
    if (purpose === 'SHOT') score += s.chu * 1.35 + s.dri * 0.25;
    else if (purpose === 'DECISIVE_PASS') score += s.pas * 1.25 + s.dri * 0.35;
    else if (purpose === 'INFILTRATION') score += s.dri * 1.15 + s.mov * 6 + s.chu * 0.25;
    else score += s.pas * 0.9 + s.def * 0.45 + s.dri * 0.35;

    // 2. Espaço livre (distância do marcador mais próximo)
    const nearestDef = findNearestDefender(state, enemySide, u.x, u.y, ['DF', 'MF']);
    const sep = Math.hypot(u.x - nearestDef.x, u.y - nearestDef.y);
    score += Math.min(sep, 5) * 9;

    // 3. Vantagem de arquétipo sobre o marcador
    const archMult = getArchetypeMultiplier(u.archetype, nearestDef.archetype);
    if (archMult > 1.05) score += 22;
    else if (archMult < 0.95) score -= 12;

    // 4. Fôlego e carga de Hissatsu pronta (alimenta craques carregados!)
    if (u.staminaPct < RT_FATIGUE_THRESHOLD_PCT) score -= 35;
    else if (u.staminaPct > 70) score += 10;
    if (u.charge >= 95 && u.primaryHissatsu) score += 28;

    // 5. Sinergia de Vínculos Canônicos (combos reais!)
    const nm = u.unit.name.toLowerCase();
    if (team.bondMods.gouenjiKidouShotBonus > 0 && carrierName.includes('kidou') && nm.includes('gouenji')) {
      score += 48;
    }
    if (team.bondMods.gouenjiFubukiShotBonus > 0 && purpose === 'SHOT' && (nm.includes('gouenji') || nm.includes('fubuki'))) {
      score += 30;
    }
    if (team.bondMods.nagumoSuzunoStreakBonus > 0 && team.consecutiveAttacks >= 1 && (nm.includes('nagumo') || nm.includes('suzuno'))) {
      score += 24;
    }

    // Leve aleatoriedade tática para não ficar robótico
    score += nextRand(state) * 18;
    return { u, score };
  });

  scored.sort((a, b) => b.score - a.score);
  // 78% escolhe a melhor opção tática, 22% escolhe a 2ª melhor para variar a jogada
  if (scored.length >= 2 && nextRand(state) < 0.22) {
    return scored[1]!.u;
  }
  return scored[0]!.u;
}

function findNearestDefender(
  state: RealTimeMatchState,
  defendingSide: TeamSide,
  x: number,
  y: number,
  roles: Array<'GK' | 'DF' | 'MF' | 'FW'>
): RtUnitState {
  const starters = getStarters(state, defendingSide).filter((u) => roles.includes(u.unit.role));
  const pool = starters.length > 0 ? starters : getStarters(state, defendingSide);
  let best = pool[0]!;
  let bestDist = Infinity;
  for (const u of pool) {
    const d = Math.hypot(u.x - x, u.y - y);
    if (d < bestDist) {
      bestDist = d;
      best = u;
    }
  }
  return best;
}

function computeUnitPower(
  state: RealTimeMatchState,
  rtUnit: RtUnitState,
  kind: ClashKind,
  isAttacker: boolean,
  opponent: RtUnitState,
  hissatsu: PlayerHissatsu | null
): {
  power: number;
  archetypeAdv: boolean;
  elementAdv: boolean;
  bondBonusPct: number;
} {
  const team = state.teams[rtUnit.unit.side];
  const enemyTeam = state.teams[opponent.unit.side];
  const s = rtUnit.unit.stats;

  // Base numérica estilo Fly High (escala ~700..1900)
  let rawStat = 65;
  if (kind === 'SHOT') {
    rawStat = isAttacker ? s.chu * 1.15 + s.dri * 0.18 : rtUnit.unit.role === 'GK' ? s.gol * 1.17 + s.def * 0.16 : s.def * 1.12 + s.gol * 0.15;
  } else if (kind === 'DRIBBLE') {
    rawStat = isAttacker ? s.dri * 1.05 + s.mov * 4 : s.def * 1.02 + s.pas * 0.2;
  } else {
    // PASS
    rawStat = isAttacker ? s.pas * 1.08 + s.dri * 0.15 : s.def * 0.96 + s.pas * 0.25;
  }

  let power = rawStat * 10.5;

  // 1. Fôlego (<35% perde -20% de eficiência)
  if (rtUnit.staminaPct < RT_FATIGUE_THRESHOLD_PCT) {
    power *= 0.8;
  }

  // 2. Arquétipo (+20% se contra-joga o oponente)
  const archMult = getArchetypeMultiplier(rtUnit.archetype, opponent.archetype);
  power *= archMult;

  // 3. Elemento (+15% vantagem elemental Super Onze)
  const elementAdv = ELEMENT_BEATS[rtUnit.unit.element] === opponent.unit.element;
  if (elementAdv) {
    power *= 1.15;
  }

  // 4. Modo Despertar (TMA: +20% em todos os atributos)
  if (team.awakeningRemainingSec > 0) {
    power *= 1.2;
  }

  // 5. Postura ao Vivo
  if (team.posture === 'high_press') {
    power *= isAttacker ? 1.12 : kind === 'PASS' ? 1.1 : 0.94;
  } else if (team.posture === 'counter') {
    power *= isAttacker ? (kind === 'DRIBBLE' ? 1.1 : 1.04) : 1.12;
  }

  // 6. Buff de carta ativada ao vivo
  if (rtUnit.primedBoostSec > 0) {
    power *= 1.16;
  }

  // 7. Vínculos de Equipe (Team Bonds)
  let bondBonusPct = 0;
  const bm = team.bondMods;
  if (kind === 'PASS' && isAttacker && bm.passTacticBonus > 0) {
    bondBonusPct += bm.passTacticBonus;
  }
  if (state.half === 1 && isAttacker && (kind === 'SHOT' || kind === 'DRIBBLE') && bm.firstHalfOffenseBonus > 0) {
    bondBonusPct += bm.firstHalfOffenseBonus;
  }
  if (!isAttacker && (team.posture === 'counter' || kind === 'PASS') && bm.interceptCounterBonus > 0) {
    bondBonusPct += bm.interceptCounterBonus;
  }
  if (team.score <= enemyTeam.score && bm.underdogDuelBonus > 0) {
    bondBonusPct += bm.underdogDuelBonus;
  }
  if (kind === 'SHOT' && isAttacker) {
    const nm = rtUnit.unit.name.toLowerCase();
    const passer = state.lastPasserId ? state.units[state.lastPasserId] : null;
    if (bm.gouenjiKidouShotBonus > 0 && nm.includes('gouenji') && passer?.unit.name.toLowerCase().includes('kidou')) {
      bondBonusPct += bm.gouenjiKidouShotBonus;
    }
    if (bm.gouenjiFubukiShotBonus > 0 && (nm.includes('gouenji') || nm.includes('fubuki'))) {
      bondBonusPct += bm.gouenjiFubukiShotBonus;
    }
  }
  if (kind === 'SHOT' && !isAttacker && opponent.archetype === 'power' && bm.endouKabeyamaDefenseBonus > 0) {
    bondBonusPct += bm.endouKabeyamaDefenseBonus;
  }
  if (isAttacker && team.consecutiveAttacks >= 2 && bm.nagumoSuzunoStreakBonus > 0) {
    bondBonusPct += bm.nagumoSuzunoStreakBonus;
  }

  if (bondBonusPct > 0) {
    power *= 1 + bondBonusPct;
  }

  // 8. Hissatsu ativado! (+340..+560 poder explosivo)
  if (hissatsu) {
    const tierMult = hissatsu.tier === 'ultimate' ? 1.45 : hissatsu.tier === 'advanced' ? 1.25 : 1.05;
    power += (260 + hissatsu.powerBonus * 14) * tierMult;
  }

  // Leve variância natural (±6%)
  const jitter = 0.94 + nextRand(state) * 0.12;
  power *= jitter;

  return {
    power: Math.round(power),
    archetypeAdv: archMult > 1.05,
    elementAdv,
    bondBonusPct,
  };
}

function drainStamina(state: RealTimeMatchState, rtUnit: RtUnitState, amount: number) {
  const team = state.teams[rtUnit.unit.side];
  const postureMult = team.posture === 'high_press' ? 1.2 : team.posture === 'counter' ? 0.88 : 1.0;
  const total = amount * postureMult * team.bondMods.staminaDrainMult;
  rtUnit.staminaPct = clamp(rtUnit.staminaPct - total, 5, 100);
}

function resetPositionsToKickoff(state: RealTimeMatchState, kickoffSide: TeamSide) {
  state.possessionSide = kickoffSide;
  state.phase = 'KICKOFF';
  state.phaseTimerSec = 0;
  state.phaseDurationSec = 1.2;
  state.lastPasserId = null;

  const starters = getStarters(state, kickoffSide);
  const center =
    starters.find((u) => u.unit.role === 'FW') ??
    starters.find((u) => u.unit.role === 'MF') ??
    starters[0]!;

  for (const u of Object.values(state.units)) {
    if (u.unit.onBench) continue;
    const tgt = getFormationTarget(
      u.unit,
      state.teams[u.unit.side].formation,
      state.teams[u.unit.side].posture,
      u.unit.side === kickoffSide,
      GRID_WIDTH / 2,
      GRID_HEIGHT / 2
    );
    // Manter cada time em seu campo no kickoff
    const clampedX =
      u.unit.side === 'home'
        ? Math.min(tgt.x, GRID_WIDTH / 2 - 1.2)
        : Math.max(tgt.x, GRID_WIDTH / 2 + 1.2);
    u.x = clampedX;
    u.y = tgt.y;
    u.targetX = clampedX;
    u.targetY = tgt.y;
  }

  center.x = GRID_WIDTH / 2 - (kickoffSide === 'home' ? 0.4 : -0.4);
  center.y = GRID_HEIGHT / 2 - 0.5;
  center.targetX = center.x;
  center.targetY = center.y;

  state.ball = {
    x: center.x,
    y: center.y,
    z: 0,
    carrierId: center.unit.id,
    fromX: center.x,
    fromY: center.y,
    toX: center.x,
    toY: center.y,
    flightProgress: 1,
    inFlight: false,
    isLob: false,
  };
}

export function createRealTimeMatch(
  baseMatch: MatchState,
  options?: {
    localSide?: TeamSide;
    aiVsAi?: boolean;
    controlMode?: ControlMode;
    speed?: PlaybackSpeed;
  }
): RealTimeMatchState {
  const localSide = options?.localSide ?? 'home';
  const aiVsAi = options?.aiVsAi ?? false;
  const controlMode: ControlMode = aiVsAi ? 'auto' : options?.controlMode ?? 'manual';
  const speed: PlaybackSpeed = options?.speed ?? 1;

  const draftLookup = new Map(DRAFT_CHARACTERS.map((c) => [c.id, c]));
  const units: Record<string, RtUnitState> = {};

  for (const u of Object.values(baseMatch.units)) {
    const archetype = getArchetypeFromProfile({
      templateId: u.templateId,
      id: u.id,
      role: u.role,
      stats: u.stats,
    });
    const startX = u.coord?.x ?? (u.side === 'home' ? 4 : GRID_WIDTH - 5);
    const startY = u.coord?.y ?? 5;
    units[u.id] = {
      unit: { ...u, hissatsus: u.hissatsus.map((h) => ({ ...h })) },
      x: startX,
      y: startY,
      targetX: startX,
      targetY: startY,
      facing: u.side === 'home' ? 1 : -1,
      isMoving: false,
      actionPose: 'idle',
      actionPoseTimerSec: 0,
      staminaPct: 100,
      charge: u.onBench ? 60 : u.isCaptain ? 55 : 35,
      archetype,
      isStarCard: false,
      primedBoostSec: 0,
      primaryHissatsu: pickPrimaryHissatsu(u),
    };
  }

  const allUnitsArr = Object.values(units);
  const buildTeam = (side: TeamSide): RtTeamState => {
    const baseTeam = baseMatch.teams[side];
    const sideAllUnits = allUnitsArr.filter((u) => u.unit.side === side).map((u) => u.unit);
    const sideStarters = allUnitsArr.filter((u) => u.unit.side === side && !u.unit.onBench);
    const bondSummary = computeMatchUnitBonds(sideAllUnits, draftLookup);
    const starCardIds = pickStarCardIds(allUnitsArr, side);
    for (const id of starCardIds) {
      if (units[id]) units[id]!.isStarCard = true;
    }
    return {
      side,
      name: baseTeam.displayName,
      primaryColor: baseTeam.primaryColor,
      secondaryColor: baseTeam.secondaryColor,
      formation: baseTeam.formation,
      posture: 'balanced',
      score: 0,
      morale: 15,
      awakeningRemainingSec: 0,
      archetype: getTeamArchetype(sideStarters.map((u) => u.unit)),
      bonds: bondSummary.bonds,
      bondMods: bondSummary.modifiers,
      starCardIds,
      consecutiveAttacks: 0,
      subsUsed: 0,
      lastTacticAdjustSec: -30,
      stats: {
        shots: 0,
        shotsOnTarget: 0,
        saves: 0,
        dribblesWon: 0,
        passesCompleted: 0,
        hissatsusUsed: 0,
        awakenings: 0,
      },
    };
  };

  let seedNum = 20260416;
  const idStr = baseMatch.matchId || 'flyhigh';
  for (let i = 0; i < idStr.length; i++) {
    seedNum = (Math.imul(seedNum, 31) + idStr.charCodeAt(i)) | 0;
  }

  const state: RealTimeMatchState = {
    seed: Math.abs(seedNum) || 20260416,
    rngStep: 0,
    arenaId: baseMatch.arenaId,
    localSide,
    aiVsAi,
    controlMode,
    speed,
    isPaused: false,
    half: 1,
    elapsedSec: 0,
    phase: 'KICKOFF',
    phaseTimerSec: 0,
    phaseDurationSec: 1.2,
    possessionSide: 'home',
    lastPasserId: null,
    ball: {
      x: GRID_WIDTH / 2,
      y: GRID_HEIGHT / 2 - 0.5,
      z: 0,
      carrierId: null,
      fromX: GRID_WIDTH / 2,
      fromY: GRID_HEIGHT / 2 - 0.5,
      toX: GRID_WIDTH / 2,
      toY: GRID_HEIGHT / 2 - 0.5,
      flightProgress: 1,
      inFlight: false,
      isLob: false,
    },
    teams: {
      home: buildTeam('home'),
      away: buildTeam('away'),
    },
    units,
    slowMoPrompt: null,
    activeClash: null,
    lastVfxEvent: null,
    vfxNonce: 0,
    ticker: [],
    tickerSeq: 0,
    halftimeAutoTimerSec: 0,
  };

  resetPositionsToKickoff(state, 'home');
  pushTicker(
    state,
    `⚽ Apita o árbitro! ${state.teams.home.name} (${FLY_ARCHETYPE_META[state.teams.home.archetype].shortName}) × ${state.teams.away.name} (${FLY_ARCHETYPE_META[state.teams.away.archetype].shortName})!`,
    'info'
  );
  return state;
}

function shouldAiUseHissatsu(
  state: RealTimeMatchState,
  unit: RtUnitState,
  opponent: RtUnitState,
  kind: ClashKind,
  isAttacker: boolean
): boolean {
  if (unit.charge < 100 || !unit.primaryHissatsu) return false;

  const team = state.teams[unit.unit.side];
  const enemyTeam = state.teams[opponent.unit.side];
  const timeLeft = RT_TOTAL_DURATION_SEC - state.elapsedSec;
  const scoreDiff = team.score - enemyTeam.score;

  const estSelf = computeUnitPower(state, unit, kind, isAttacker, opponent, null).power;
  const estOpp = computeUnitPower(state, opponent, kind, !isAttacker, unit, null).power;
  const tierMult =
    unit.primaryHissatsu.tier === 'ultimate'
      ? 1.45
      : unit.primaryHissatsu.tier === 'advanced'
      ? 1.25
      : 1.05;
  const estBoost = (260 + unit.primaryHissatsu.powerBonus * 14) * tierMult;
  const gap = estSelf - estOpp;

  // Se usar Hissatsu vai estourar o Modo Despertar (>= 85% Moral), prioridade altíssima!
  if (team.awakeningRemainingSec <= 0 && team.morale >= 85) {
    return true;
  }

  if (kind === 'SHOT') {
    if (isAttacker) {
      // Economiza carga se já vence o goleiro com muita folga (+280), dispara em chutes decisivos
      if (gap > 280 && timeLeft > 30) return false;
      return true;
    }
    // Goleiro / Bloqueio: dispara contra chutes perigosos; guarda se o chute for muito fraco
    if (gap > 280) return false;
    return true;
  }

  // Drible ou Passe Decisivo: só dispara se o Hissatsu realmente fizer diferença no duelo!
  if (gap > 190) return false; // Já ganha sem gastar carga
  if (gap + estBoost < -120) return false; // Perderia mesmo gastando — economiza!
  // Em momento decisivo (perdendo no fim), é mais agressivo
  const clutchBias = scoreDiff <= 0 && timeLeft < 50 ? 0.85 : 0.68;
  return nextRand(state) < clutchBias;
}

function evaluateAiTactics(state: RealTimeMatchState, side: TeamSide) {
  const team = state.teams[side];
  if (state.elapsedSec - team.lastTacticAdjustSec < 18) return;

  const enemySide: TeamSide = side === 'home' ? 'away' : 'home';
  const enemyTeam = state.teams[enemySide];
  const scoreDiff = team.score - enemyTeam.score;
  const timeLeft = RT_TOTAL_DURATION_SEC - state.elapsedSec;
  const starters = getStarters(state, side).filter((u) => u.unit.role !== 'GK');
  const avgStamina =
    starters.length > 0
      ? starters.reduce((acc, u) => acc + u.staminaPct, 0) / starters.length
      : 100;

  let desiredPosture: LivePosture = 'balanced';
  let desiredFormation: FormationType = team.formation;
  let reason = '';

  if (team.awakeningRemainingSec > 2) {
    desiredPosture = 'high_press';
    desiredFormation = '4-3-3';
    reason = 'aproveitando Modo Despertar';
  } else if (scoreDiff < 0 && timeLeft <= 60) {
    desiredPosture = 'high_press';
    desiredFormation = scoreDiff <= -2 ? '3-5-2' : '4-3-3';
    reason = 'buscando a virada';
  } else if (enemyTeam.awakeningRemainingSec > 2) {
    desiredPosture = 'counter';
    desiredFormation = '4-2-3-1';
    reason = 'segurando Despertar rival';
  } else if (scoreDiff > 0 && timeLeft <= 48) {
    desiredPosture = 'counter';
    desiredFormation = '4-2-3-1';
    reason = 'protegendo a vantagem';
  } else if (avgStamina < 52) {
    desiredPosture = 'counter';
    desiredFormation = '4-4-2';
    reason = 'poupando fôlego';
  } else {
    const archMult = getArchetypeMultiplier(team.archetype, enemyTeam.archetype);
    if (archMult > 1.05) {
      desiredPosture = 'high_press';
      desiredFormation = '4-3-3';
      reason = 'explorando vantagem de arquétipo';
    } else if (archMult < 0.95) {
      desiredPosture = 'counter';
      desiredFormation = '4-2-3-1';
      reason = 'fechando espaços contra arquétipo rival';
    }
  }

  if (desiredPosture !== team.posture || desiredFormation !== team.formation) {
    team.posture = desiredPosture;
    team.formation = desiredFormation;
    team.lastTacticAdjustSec = state.elapsedSec;
    const pLabel =
      desiredPosture === 'high_press'
        ? 'Pressão Total'
        : desiredPosture === 'counter'
        ? 'Contra-Ataque'
        : 'Equilibrado';
    pushTicker(
      state,
      `🧠 Tática (${team.name}): ${pLabel} · ${desiredFormation} (${reason}).`,
      'info'
    );
  }
}

function executeClash(
  state: RealTimeMatchState,
  kind: ClashKind,
  attacker: RtUnitState,
  defender: RtUnitState,
  attackerHissatsu: PlayerHissatsu | null,
  defenderHissatsu: PlayerHissatsu | null
) {
  const atkTeam = state.teams[attacker.unit.side];
  const defTeam = state.teams[defender.unit.side];

  if (attackerHissatsu) {
    attacker.charge = 0;
    drainStamina(state, attacker, 13);
    atkTeam.stats.hissatsusUsed += 1;
    addMorale(state, attacker.unit.side, 15, attackerHissatsu.name);
  } else {
    drainStamina(state, attacker, 5);
  }

  if (defenderHissatsu) {
    defender.charge = 0;
    drainStamina(state, defender, 12);
    defTeam.stats.hissatsusUsed += 1;
    addMorale(state, defender.unit.side, 15, defenderHissatsu.name);
  } else {
    drainStamina(state, defender, 4.5);
  }

  const atkEval = computeUnitPower(state, attacker, kind, true, defender, attackerHissatsu);
  const defEval = computeUnitPower(state, defender, kind, false, attacker, defenderHissatsu);

  // Taxa de Crítico (base 12%, dobrada no Despertar, +15% com Pinguim Imperial)
  let critChance = 0.12 + atkTeam.bondMods.kidouSakumaCritBonus;
  if (atkTeam.awakeningRemainingSec > 0) critChance *= 2;
  const isCritical = nextRand(state) < critChance;
  const finalAtkPower = isCritical ? Math.round(atkEval.power * 1.24) : atkEval.power;
  const finalDefPower = defEval.power;

  const archetypeAdvantage: 'attacker' | 'defender' | 'neutral' = atkEval.archetypeAdv
    ? 'attacker'
    : defEval.archetypeAdv
    ? 'defender'
    : 'neutral';

  let outcome: ClashOutcome;
  let headline = '';
  let subline = '';
  const diff = finalAtkPower - finalDefPower;

  if (kind === 'SHOT') {
    attacker.actionPose = 'kick';
    attacker.actionPoseTimerSec = 0.9;
    defender.actionPose = 'save';
    defender.actionPoseTimerSec = 1.0;
    atkTeam.stats.shots += 1;
    atkTeam.stats.shotsOnTarget += 1;
    if (diff >= 0) {
      outcome = isCritical ? 'CRITICAL_GOAL' : 'GOAL';
      atkTeam.score += 1;
      atkTeam.consecutiveAttacks = 0;
      addMorale(state, attacker.unit.side, 18, 'Gol!');
      addMorale(state, defender.unit.side, -15);
      headline = isCritical ? '⚡ GOL CRÍTICO!' : '⚽ GOOOOOL!';
      subline = `${attacker.unit.shortName}${attackerHissatsu ? ` (${attackerHissatsu.name})` : ''} venceu ${defender.unit.shortName}!`;
      state.phase = 'GOAL_CELEBRATION';
      state.phaseTimerSec = 0;
      state.phaseDurationSec = state.aiVsAi ? 1.8 : 2.2;
      // Bola entra fundo dentro da rede do gol 3D!
      const goalX = attacker.unit.side === 'home' ? GRID_WIDTH + 0.35 : -1.12;
      const goalY = GRID_HEIGHT / 2 - 0.5 + (nextRand(state) - 0.5) * 1.4;
      state.ball = {
        x: attacker.x,
        y: attacker.y,
        z: 0.45,
        carrierId: null,
        fromX: attacker.x,
        fromY: attacker.y,
        toX: goalX,
        toY: goalY,
        flightProgress: 0,
        inFlight: true,
        isLob: false,
      };
      pushTicker(
        state,
        `${headline} ${attacker.unit.shortName} (${finalAtkPower} vs ${finalDefPower}) — ${atkTeam.name} ${atkTeam.score}×${defTeam.score} ${defTeam.name}`,
        'goal'
      );
    } else if (Math.abs(diff) <= 130) {
      // Toque Parcial (Rebote!) — mantém pressão ofensiva
      outcome = 'PARTIAL_TOUCH_REBOUND';
      defTeam.stats.saves += 1;
      addMorale(state, defender.unit.side, 12, 'Toque Parcial');
      headline = '💥 TOQUE PARCIAL — REBOTE!';
      subline = `${defender.unit.shortName} desviou! Bola viva na entrada da área!`;
      const reboundWinner = pickSmartTarget(state, attacker.unit.side, ['FW', 'MF'], 'SHOT', attacker.unit.id);
      state.possessionSide = attacker.unit.side;
      state.phase = 'DECISIVE_PASS';
      state.phaseTimerSec = 0;
      state.phaseDurationSec = 1.15;
      state.ball = {
        x: defender.x,
        y: defender.y,
        z: 0.5,
        carrierId: reboundWinner.unit.id,
        fromX: defender.x,
        fromY: defender.y,
        toX: reboundWinner.x,
        toY: reboundWinner.y,
        flightProgress: 0,
        inFlight: true,
        isLob: true,
      };
      pushTicker(
        state,
        `💥 Rebote! ${defender.unit.shortName} desvia (${finalDefPower} vs ${finalAtkPower}) e ${reboundWinner.unit.shortName} pega a sobra!`,
        'clash'
      );
    } else {
      // Bloqueio Perfeito / Defesa Limpa!
      outcome = 'PERFECT_BLOCK';
      defTeam.stats.saves += 1;
      atkTeam.consecutiveAttacks = 0;
      addMorale(state, defender.unit.side, 20, 'Defesa Perfeita');
      headline = '🛡️ DEFESA PERFEITA!';
      subline = `${defender.unit.shortName}${defenderHissatsu ? ` (${defenderHissatsu.name})` : ''} segurou firme!`;
      state.possessionSide = defender.unit.side;
      state.phase = 'BUILDUP';
      state.phaseTimerSec = 0;
      state.phaseDurationSec = 1.3;
      const outlet = pickSmartTarget(state, defender.unit.side, ['DF', 'MF'], 'BUILDUP', defender.unit.id);
      state.ball = {
        x: defender.x,
        y: defender.y,
        z: 0.2,
        carrierId: outlet.unit.id,
        fromX: defender.x,
        fromY: defender.y,
        toX: outlet.x,
        toY: outlet.y,
        flightProgress: 0,
        inFlight: true,
        isLob: false,
      };
      pushTicker(
        state,
        `🛡️ Defesaça de ${defender.unit.shortName} (${finalDefPower} vs ${finalAtkPower})! +20% Moral!`,
        'clash'
      );
    }
  } else if (kind === 'DRIBBLE') {
    if (diff >= -40) {
      outcome = 'DRIBBLE_WIN';
      attacker.actionPose = 'kick';
      attacker.actionPoseTimerSec = 0.65;
      defender.actionPose = 'hit';
      defender.actionPoseTimerSec = 0.65;
      atkTeam.stats.dribblesWon += 1;
      atkTeam.consecutiveAttacks += 1;
      addMorale(state, attacker.unit.side, 12, 'Drible');
      headline = isCritical ? '⚡ DRIBLE CRÍTICO!' : '💨 INFILTRAÇÃO VENCIDA!';
      subline = `${attacker.unit.shortName} passou por ${defender.unit.shortName} e abriu espaço!`;
      state.lastPasserId = attacker.unit.id;
      state.phase = 'DECISIVE_PASS';
      state.phaseTimerSec = 0;
      state.phaseDurationSec = 1.25;
      const playmaker = pickSmartTarget(state, attacker.unit.side, ['MF', 'FW'], 'DECISIVE_PASS', attacker.unit.id);
      state.ball = {
        x: attacker.x,
        y: attacker.y,
        z: 0,
        carrierId: playmaker.unit.id,
        fromX: attacker.x,
        fromY: attacker.y,
        toX: playmaker.x,
        toY: playmaker.y,
        flightProgress: 0,
        inFlight: true,
        isLob: false,
      };
      pushTicker(
        state,
        `💨 ${attacker.unit.shortName} vence o 1v1 (${finalAtkPower} vs ${finalDefPower})! Armação aberta!`,
        'clash'
      );
    } else {
      outcome = 'INTERCEPTED';
      defender.actionPose = 'tackle';
      defender.actionPoseTimerSec = 0.85;
      attacker.actionPose = 'hit';
      attacker.actionPoseTimerSec = 0.65;
      atkTeam.consecutiveAttacks = 0;
      addMorale(state, defender.unit.side, 12, 'Desarme');
      headline = '🛡️ DESARME LIMPO!';
      subline = `${defender.unit.shortName} travou o avanço de ${attacker.unit.shortName}!`;
      state.possessionSide = defender.unit.side;
      state.phase = 'BUILDUP';
      state.phaseTimerSec = 0;
      state.phaseDurationSec = 1.25;
      state.ball = {
        x: attacker.x,
        y: attacker.y,
        z: 0,
        carrierId: defender.unit.id,
        fromX: attacker.x,
        fromY: attacker.y,
        toX: defender.x,
        toY: defender.y,
        flightProgress: 0,
        inFlight: true,
        isLob: false,
      };
      pushTicker(
        state,
        `🛡️ ${defender.unit.shortName} desarma ${attacker.unit.shortName} (${finalDefPower} vs ${finalAtkPower})!`,
        'clash'
      );
    }
  } else {
    // PASS (Passe Decisivo do Armador)
    attacker.actionPose = 'kick';
    attacker.actionPoseTimerSec = 0.65;
    if (diff >= -60) {
      outcome = 'PASS_COMPLETE';
      atkTeam.stats.passesCompleted += 1;
      addMorale(state, attacker.unit.side, 10, 'Passe Decisivo');
      headline = '🎯 PASSE DECISIVO!';
      subline = `${attacker.unit.shortName} enfiou na medida para o ataque!`;
      state.lastPasserId = attacker.unit.id;
      const striker = pickSmartTarget(state, attacker.unit.side, ['FW'], 'SHOT', attacker.unit.id);
      const dir = attacker.unit.side === 'home' ? 1 : -1;
      striker.targetX = clamp(
        attacker.unit.side === 'home' ? GRID_WIDTH - 4.2 : 3.2,
        2,
        GRID_WIDTH - 3
      );
      striker.targetY = clamp(GRID_HEIGHT / 2 - 0.5 + (nextRand(state) - 0.5) * 3.4, 2, GRID_HEIGHT - 3);
      state.phase = 'SHOT_CLASH';
      state.phaseTimerSec = 0;
      state.phaseDurationSec = 1.1;
      state.ball = {
        x: attacker.x,
        y: attacker.y,
        z: 0.3,
        carrierId: striker.unit.id,
        fromX: attacker.x,
        fromY: attacker.y,
        toX: striker.targetX - dir * 0.4,
        toY: striker.targetY,
        flightProgress: 0,
        inFlight: true,
        isLob: nextRand(state) < 0.35,
      };
      pushTicker(
        state,
        `🎯 ${attacker.unit.shortName} acha ${striker.unit.shortName} na área! Preparando chute!`,
        'info'
      );
    } else {
      outcome = 'PASS_INTERCEPTED';
      defender.actionPose = 'tackle';
      defender.actionPoseTimerSec = 0.8;
      atkTeam.consecutiveAttacks = 0;
      addMorale(state, defender.unit.side, 14, 'Interceptação');
      headline = '✂️ INTERCEPTADO!';
      subline = `${defender.unit.shortName} leu o passe de ${attacker.unit.shortName}!`;
      state.possessionSide = defender.unit.side;
      state.phase = 'BUILDUP';
      state.phaseTimerSec = 0;
      state.phaseDurationSec = 1.2;
      state.ball = {
        x: attacker.x,
        y: attacker.y,
        z: 0,
        carrierId: defender.unit.id,
        fromX: attacker.x,
        fromY: attacker.y,
        toX: defender.x,
        toY: defender.y,
        flightProgress: 0,
        inFlight: true,
        isLob: false,
      };
      pushTicker(
        state,
        `✂️ ${defender.unit.shortName} intercepta o passe decisivo (${finalDefPower} vs ${finalAtkPower})!`,
        'clash'
      );
    }
  }

  // Banner explosivo / Split-Screen de Choque de Poder (mais ágil no IA vs IA / 2x para não quebrar o ritmo)
  state.vfxNonce += 1;
  const hasAnyHissatsu = Boolean(attackerHissatsu || defenderHissatsu);
  const clashDuration =
    kind === 'SHOT'
      ? state.aiVsAi || state.speed === 2
        ? 1.55
        : 2.1
      : hasAnyHissatsu
      ? state.aiVsAi || state.speed === 2
        ? 1.25
        : 1.65
      : 1.05;
  state.activeClash = {
    id: state.vfxNonce,
    kind,
    attackerId: attacker.unit.id,
    defenderId: defender.unit.id,
    attackerName: attacker.unit.shortName,
    defenderName: defender.unit.shortName,
    attackerPos: attacker.unit.positionLabel,
    defenderPos: defender.unit.positionLabel,
    attackerElement: attacker.unit.element,
    defenderElement: defender.unit.element,
    attackerSide: attacker.unit.side,
    attackerArchetype: attacker.archetype,
    defenderArchetype: defender.archetype,
    archetypeAdvantage,
    attackerHissatsuId: attackerHissatsu?.hissatsuId,
    defenderHissatsuId: defenderHissatsu?.hissatsuId,
    attackerHissatsuName: attackerHissatsu?.name,
    defenderHissatsuName: defenderHissatsu?.name,
    attackPower: finalAtkPower,
    defensePower: finalDefPower,
    outcome,
    isCritical,
    headline,
    subline,
    remainingSec: clashDuration,
    totalSec: clashDuration,
  };

  // Disparar VFX PixiJS v8 real (se houver Hissatsu ou se for Chute/Gol)
  const chosenHissatsu = attackerHissatsu ?? defenderHissatsu;
  if (chosenHissatsu || kind === 'SHOT') {
    state.lastVfxEvent = {
      nonce: state.vfxNonce,
      kind: outcome === 'GOAL' || outcome === 'CRITICAL_GOAL' ? 'GOAL' : kind,
      hissatsuId: chosenHissatsu?.hissatsuId,
      sourceUnitId: attackerHissatsu ? attacker.unit.id : defenderHissatsu ? defender.unit.id : attacker.unit.id,
      targetUnitId: attackerHissatsu ? defender.unit.id : defenderHissatsu ? attacker.unit.id : defender.unit.id,
      from: { x: attacker.x, y: attacker.y },
      to: { x: defender.x, y: defender.y },
      outcome,
      isCritical,
      accent: FLY_ARCHETYPE_META[attacker.archetype].color,
    };
  }
}

function triggerConfrontation(
  state: RealTimeMatchState,
  kind: ClashKind,
  attacker: RtUnitState,
  defender: RtUnitState
) {
  const atkPreferred: HissatsuCategory[] =
    kind === 'SHOT' ? ['CH'] : kind === 'DRIBBLE' ? ['DR'] : ['UTIL', 'DR'];
  const defPreferred: HissatsuCategory[] =
    kind === 'SHOT' ? ['GK', 'BL'] : ['BL', 'UTIL'];

  const atkHiss = pickPrimaryHissatsu(attacker.unit, atkPreferred);
  const defHiss = pickPrimaryHissatsu(defender.unit, defPreferred);

  // Verificar se o jogador humano (modo Manual) tem direito à janela Slow-Motion de 2s
  if (state.controlMode === 'manual' && !state.aiVsAi) {
    const userIsAttacker = attacker.unit.side === state.localSide;
    const userUnit = userIsAttacker ? attacker : defender;
    const oppUnit = userIsAttacker ? defender : attacker;
    const userHiss = userIsAttacker ? atkHiss : defHiss;

    const isDecisiveMoment = kind === 'SHOT' || kind === 'DRIBBLE';
    if (isDecisiveMoment && userHiss && userUnit.charge >= 100) {
      const atkPreview = computeUnitPower(state, attacker, kind, true, defender, null);
      const defPreview = computeUnitPower(state, defender, kind, false, attacker, null);
      state.vfxNonce += 1;
      state.slowMoPrompt = {
        id: state.vfxNonce,
        kind,
        remainingSec: RT_SLOWMO_DURATION_SEC,
        totalSec: RT_SLOWMO_DURATION_SEC,
        userSide: state.localSide,
        userUnitId: userUnit.unit.id,
        userHissatsu: userHiss,
        opponentUnitId: oppUnit.unit.id,
        attackerId: attacker.unit.id,
        defenderId: defender.unit.id,
        attackerSide: attacker.unit.side,
        attackerArchetype: attacker.archetype,
        defenderArchetype: defender.archetype,
        baseAttackPower: atkPreview.power,
        baseDefensePower: defPreview.power,
        userIsAttacker,
        headline:
          kind === 'SHOT'
            ? userIsAttacker
              ? '⚡ CHANCE DE GOL! ATIVAR HISSATSU?'
              : '🛡️ PERIGO NO GOL! DEFENDER COM HISSATSU?'
            : userIsAttacker
            ? '💨 DUELO 1v1! ATIVAR HISSATSU DE DRIBLE?'
            : '🛡️ DUELO 1v1! ATIVAR BLOQUEIO?',
      };
      return;
    }
  }

  // Caso Auto ou sem carga pronta para o jogador: IA decide taticamente e resolve imediatamente
  const useAtk = shouldAiUseHissatsu(state, attacker, defender, kind, true) ? atkHiss : null;
  const useDef = shouldAiUseHissatsu(state, defender, attacker, kind, false) ? defHiss : null;
  executeClash(state, kind, attacker, defender, useAtk, useDef);
}

export function resolveSlowMoDecision(
  state: RealTimeMatchState,
  activateHissatsu: boolean
): RealTimeMatchState {
  const prompt = state.slowMoPrompt;
  if (!prompt) return state;

  const attacker = state.units[prompt.attackerId];
  const defender = state.units[prompt.defenderId];
  state.slowMoPrompt = null;
  if (!attacker || !defender) return state;

  const atkPreferred: HissatsuCategory[] =
    prompt.kind === 'SHOT' ? ['CH'] : prompt.kind === 'DRIBBLE' ? ['DR'] : ['UTIL', 'DR'];
  const defPreferred: HissatsuCategory[] =
    prompt.kind === 'SHOT' ? ['GK', 'BL'] : ['BL', 'UTIL'];

  let atkHiss: PlayerHissatsu | null = null;
  let defHiss: PlayerHissatsu | null = null;

  if (prompt.userIsAttacker) {
    atkHiss = activateHissatsu ? prompt.userHissatsu : null;
    defHiss = shouldAiUseHissatsu(state, defender, attacker, prompt.kind, false)
      ? pickPrimaryHissatsu(defender.unit, defPreferred)
      : null;
  } else {
    defHiss = activateHissatsu ? prompt.userHissatsu : null;
    atkHiss = shouldAiUseHissatsu(state, attacker, defender, prompt.kind, true)
      ? pickPrimaryHissatsu(attacker.unit, atkPreferred)
      : null;
  }

  executeClash(state, prompt.kind, attacker, defender, atkHiss, defHiss);
  return state;
}

export function canActivateHissatsuCardNow(
  state: RealTimeMatchState,
  unitId: string
): { ok: boolean; reason: string } {
  // 1. Durante Slow-Motion, apenas o atleta envolvido no confronto pode acionar
  if (state.slowMoPrompt) {
    if (state.slowMoPrompt.userUnitId === unitId) {
      return { ok: true, reason: 'ATIVAR!' };
    }
    return { ok: false, reason: 'Em duelo' };
  }

  const rtUnit = state.units[unitId];
  if (!rtUnit || rtUnit.unit.onBench || !rtUnit.primaryHissatsu) {
    return { ok: false, reason: 'Indisponível' };
  }
  if (rtUnit.charge < 100) {
    return { ok: false, reason: 'Carregando' };
  }
  if (
    state.phase === 'KICKOFF' ||
    state.phase === 'GOAL_CELEBRATION' ||
    state.phase === 'HALFTIME' ||
    state.phase === 'FINISHED'
  ) {
    return { ok: false, reason: 'Bola parada' };
  }

  const cat = rtUnit.primaryHissatsu.category;
  const teamHasBall = state.possessionSide === rtUnit.unit.side;
  const isCarrier = state.ball.carrierId === unitId && !state.ball.inFlight;

  // 2. Goleiro: só pode acionar quando o adversário está chutando ao gol
  if (rtUnit.unit.role === 'GK' || cat === 'GK') {
    if (!teamHasBall && state.phase === 'SHOT_CLASH') {
      return { ok: true, reason: 'DEFENDER!' };
    }
    return { ok: false, reason: 'Só no chute' };
  }

  // 3. Bloqueio/Defesa (BL): só quando o adversário tem a bola em ataque
  if (cat === 'BL') {
    if (
      !teamHasBall &&
      (state.phase === 'INFILTRATION' || state.phase === 'DECISIVE_PASS' || state.phase === 'SHOT_CLASH')
    ) {
      return { ok: true, reason: 'BLOQUEAR!' };
    }
    return { ok: false, reason: 'Só na defesa' };
  }

  // 4. Ataque (CH / DR / UTIL): só quando ESTE jogador estiver com a bola nos pés
  if (teamHasBall && isCarrier) {
    return { ok: true, reason: 'USAR AGORA!' };
  }
  return { ok: false, reason: 'Sem a bola' };
}

export function activateHissatsuCard(
  state: RealTimeMatchState,
  unitId: string
): RealTimeMatchState {
  const check = canActivateHissatsuCardNow(state, unitId);
  if (!check.ok) return state;

  // Se estamos no Slow-Mo e o jogador clicou na carta pulsante, resolve imediatamente!
  if (state.slowMoPrompt && state.slowMoPrompt.userUnitId === unitId) {
    return resolveSlowMoDecision(state, true);
  }

  const rtUnit = state.units[unitId];
  if (!rtUnit || !rtUnit.primaryHissatsu) {
    return state;
  }

  // Ativação ao vivo fora do slow-mo: consome carga, dá impulso + Moral e dispara VFX de aura!
  rtUnit.charge = 0;
  rtUnit.primedBoostSec = 10.0;
  drainStamina(state, rtUnit, 10);
  const team = state.teams[rtUnit.unit.side];
  team.stats.hissatsusUsed += 1;
  addMorale(state, rtUnit.unit.side, 15, rtUnit.primaryHissatsu.name);

  state.vfxNonce += 1;
  state.lastVfxEvent = {
    nonce: state.vfxNonce,
    kind: rtUnit.unit.role === 'FW' ? 'SHOT' : 'DRIBBLE',
    hissatsuId: rtUnit.primaryHissatsu.hissatsuId,
    sourceUnitId: rtUnit.unit.id,
    targetUnitId: rtUnit.unit.id,
    from: { x: rtUnit.x, y: rtUnit.y },
    to: { x: rtUnit.x + rtUnit.facing * 2.5, y: rtUnit.y },
    accent: FLY_ARCHETYPE_META[rtUnit.archetype].color,
  };

  pushTicker(
    state,
    `⚡ ${rtUnit.unit.shortName} ativou ${rtUnit.primaryHissatsu.name}! (+16% poder por 10s e +15% Moral!)`,
    'clash'
  );
  return state;
}

export function setLivePosture(
  state: RealTimeMatchState,
  side: TeamSide,
  posture: LivePosture
): RealTimeMatchState {
  state.teams[side].posture = posture;
  const label =
    posture === 'high_press'
      ? 'Pressão Total'
      : posture === 'counter'
      ? 'Contra-Ataque'
      : 'Equilibrado';
  pushTicker(state, `📋 ${state.teams[side].name} mudou postura para ${label}.`, 'info');
  return state;
}

export function setLiveFormation(
  state: RealTimeMatchState,
  side: TeamSide,
  formation: FormationType
): RealTimeMatchState {
  state.teams[side].formation = formation;
  pushTicker(state, `📐 ${state.teams[side].name} ajustou formação para ${formation}.`, 'info');
  return state;
}

export function performQuickSub(
  state: RealTimeMatchState,
  side: TeamSide,
  outUnitId: string,
  inUnitId: string
): RealTimeMatchState {
  const outU = state.units[outUnitId];
  const inU = state.units[inUnitId];
  if (!outU || !inU) return state;
  if (state.teams[side].subsUsed >= 3) return state;
  if (outU.unit.side !== side || inU.unit.side !== side) return state;
  if (outU.unit.onBench || !inU.unit.onBench) return state;

  // Troca de vaga instantânea
  const slot = outU.unit.formationSlotIndex;
  outU.unit.onBench = true;
  outU.unit.formationSlotIndex = -1;
  outU.isStarCard = false;

  inU.unit.onBench = false;
  inU.unit.formationSlotIndex = slot;
  inU.x = outU.x;
  inU.y = outU.y;
  inU.targetX = outU.targetX;
  inU.targetY = outU.targetY;
  inU.staminaPct = 100;
  inU.charge = Math.max(inU.charge, 65);

  if (state.ball.carrierId === outU.unit.id) {
    state.ball.carrierId = inU.unit.id;
  }

  const team = state.teams[side];
  team.subsUsed += 1;
  const starIdx = team.starCardIds.indexOf(outU.unit.id);
  if (starIdx >= 0) {
    team.starCardIds[starIdx] = inU.unit.id;
    inU.isStarCard = true;
  }

  pushTicker(
    state,
    `🔄 Substituição (${team.name}): sai ${outU.unit.shortName} (${Math.round(outU.staminaPct)}% FOL) → entra ${inU.unit.shortName} (100% FOL)!`,
    'sub'
  );
  return state;
}

export function resumeFromHalftime(state: RealTimeMatchState): RealTimeMatchState {
  if (state.phase !== 'HALFTIME') return state;
  state.half = 2;
  state.halftimeAutoTimerSec = 0;
  // Recupera +28% de fôlego no intervalo
  for (const u of Object.values(state.units)) {
    if (!u.unit.onBench) {
      u.staminaPct = clamp(u.staminaPct + 28, 0, 100);
    }
  }
  resetPositionsToKickoff(state, 'away');
  pushTicker(state, '⏱️ Começa o 2º Tempo! Jogadores recuperam +28% de fôlego!', 'info');
  return state;
}

function runAutoSubsForSide(state: RealTimeMatchState, side: TeamSide) {
  if (state.teams[side].subsUsed >= 3) return;
  const bench = Object.values(state.units).filter((u) => u.unit.side === side && u.unit.onBench);
  if (bench.length === 0) return;

  const threshold = state.half === 2 ? 42 : RT_FATIGUE_THRESHOLD_PCT;
  // Prioriza substituir titular cansado que NÃO esteja com carga de Hissatsu quase cheia
  const tiredStarter = Object.values(state.units)
    .filter(
      (u) =>
        u.unit.side === side &&
        !u.unit.onBench &&
        u.unit.role !== 'GK' &&
        u.staminaPct < threshold
    )
    .sort((a, b) => {
      const scoreA = a.staminaPct + (a.charge >= 80 ? 18 : 0);
      const scoreB = b.staminaPct + (b.charge >= 80 ? 18 : 0);
      return scoreA - scoreB;
    })[0];
  if (!tiredStarter) return;

  const enemySide: TeamSide = side === 'home' ? 'away' : 'home';
  const enemyArch = state.teams[enemySide].archetype;

  // Escolhe o reserva que melhor encaixa na posição e contra-joga o arquétipo rival
  const candidates = bench.filter((b) => b.unit.role !== 'GK');
  if (candidates.length === 0) return;
  candidates.sort((a, b) => {
    const roleA = a.unit.role === tiredStarter.unit.role ? 30 : 0;
    const roleB = b.unit.role === tiredStarter.unit.role ? 30 : 0;
    const archA = getArchetypeMultiplier(a.archetype, enemyArch) > 1.05 ? 25 : 0;
    const archB = getArchetypeMultiplier(b.archetype, enemyArch) > 1.05 ? 25 : 0;
    const statA = a.unit.stats.chu + a.unit.stats.dri + a.unit.stats.pas + a.unit.stats.def;
    const statB = b.unit.stats.chu + b.unit.stats.dri + b.unit.stats.pas + b.unit.stats.def;
    return roleB + archB + statB - (roleA + archA + statA);
  });

  performQuickSub(state, side, tiredStarter.unit.id, candidates[0]!.unit.id);
}

export function stepRealTimeMatch(
  state: RealTimeMatchState,
  rawDtSec: number
): RealTimeMatchState {
  if (state.isPaused || state.phase === 'FINISHED') return state;

  const safeRawDt = clamp(rawDtSec, 0, 0.12);

  // 1. Janela de Slow-Motion de 2s no modo Manual
  if (state.slowMoPrompt) {
    state.slowMoPrompt.remainingSec -= safeRawDt;
    // Campo move em câmera super lenta (15%) durante a decisão
    const slowDt = safeRawDt * 0.15;
    updateUnitPositionsAndBall(state, slowDt);
    if (state.slowMoPrompt.remainingSec <= 0) {
      resolveSlowMoDecision(state, false);
    }
    return state;
  }

  // 2. Intervalo (Halftime)
  if (state.phase === 'HALFTIME') {
    if (state.controlMode === 'auto' || state.aiVsAi) {
      state.halftimeAutoTimerSec -= safeRawDt;
      if (state.halftimeAutoTimerSec <= 0) {
        resumeFromHalftime(state);
      }
    }
    return state;
  }

  const dt = safeRawDt * state.speed;

  // 3. Banner de Choque ativo (diminui timer sem pausar a fluidez)
  if (state.activeClash) {
    state.activeClash.remainingSec -= safeRawDt;
    if (state.activeClash.remainingSec <= 0) {
      state.activeClash = null;
    }
  }

  // 4. Relógio da partida (só corre em jogo ativo)
  if (state.phase !== 'GOAL_CELEBRATION') {
    state.elapsedSec = Math.min(RT_TOTAL_DURATION_SEC, state.elapsedSec + dt);
  }

  // Checar fim do 1º tempo (90s)
  if (state.half === 1 && state.elapsedSec >= RT_HALF_DURATION_SEC) {
    state.elapsedSec = RT_HALF_DURATION_SEC;
    state.phase = 'HALFTIME';
    state.halftimeAutoTimerSec = state.aiVsAi ? 1.4 : 2.5;
    state.slowMoPrompt = null;
    pushTicker(
      state,
      `🔔 Fim do 1º Tempo! Placar: ${state.teams.home.name} ${state.teams.home.score}×${state.teams.away.score} ${state.teams.away.name}.`,
      'info'
    );
    return state;
  }

  // Checar fim de jogo (180s)
  if (state.elapsedSec >= RT_TOTAL_DURATION_SEC) {
    state.elapsedSec = RT_TOTAL_DURATION_SEC;
    state.phase = 'FINISHED';
    state.slowMoPrompt = null;
    pushTicker(
      state,
      `🏆 Fim de jogo! ${state.teams.home.name} ${state.teams.home.score}×${state.teams.away.score} ${state.teams.away.name}!`,
      'goal'
    );
    return state;
  }

  // 5. Timers de Despertar (TMA) + Carga de Hissatsu + Dreno leve de fôlego
  for (const side of ['home', 'away'] as TeamSide[]) {
    const team = state.teams[side];
    if (team.awakeningRemainingSec > 0) {
      team.awakeningRemainingSec = Math.max(0, team.awakeningRemainingSec - dt);
      if (team.awakeningRemainingSec === 0) {
        team.morale = 0;
        pushTicker(state, `✨ Modo Despertar de ${team.name} encerrado.`, 'info');
      }
    }
  }

  for (const u of Object.values(state.units)) {
    if (u.unit.onBench) continue;
    const team = state.teams[u.unit.side];
    if (u.primedBoostSec > 0) {
      u.primedBoostSec = Math.max(0, u.primedBoostSec - dt);
    }
    const chargeRate = (team.awakeningRemainingSec > 0 ? 6.8 : 3.8) * (u.unit.id === state.ball.carrierId ? 1.45 : 0.85);
    u.charge = clamp(u.charge + chargeRate * dt, 0, 100);
    // Dreno contínuo suave de fôlego durante corrida
    const runDrain = (u.unit.role === 'GK' ? 0.12 : 0.36) * dt;
    drainStamina(state, u, runDrain);
  }

  // Decisões táticas + Auto-substituições da IA (e para localSide se estiver em Auto/IA vs IA)
  const awaySide: TeamSide = state.localSide === 'home' ? 'away' : 'home';
  evaluateAiTactics(state, awaySide);
  if (state.controlMode === 'auto' || state.aiVsAi) {
    evaluateAiTactics(state, state.localSide);
  }

  if (Math.floor(state.elapsedSec) % 10 === 0 && state.phaseTimerSec < dt * 1.5) {
    runAutoSubsForSide(state, awaySide);
    if (state.controlMode === 'auto' || state.aiVsAi) {
      runAutoSubsForSide(state, state.localSide);
    }
  }

  // 6. Atualizar movimento suave dos 22 chibis e da bola
  updateUnitPositionsAndBall(state, dt);

  // 7. Cadeia de Posse em 4 Fases (Rally Flow)
  state.phaseTimerSec += dt;
  if (state.phaseTimerSec < state.phaseDurationSec) {
    return state;
  }

  const atkSide = state.possessionSide;
  const defSide: TeamSide = atkSide === 'home' ? 'away' : 'home';

  if (state.phase === 'GOAL_CELEBRATION') {
    resetPositionsToKickoff(state, defSide);
    return state;
  }

  if (state.phase === 'KICKOFF') {
    state.phase = 'BUILDUP';
    state.phaseTimerSec = 0;
    state.phaseDurationSec = 1.3;
    const builder = pickSmartTarget(state, atkSide, ['DF', 'MF'], 'BUILDUP', state.ball.carrierId);
    const prevX = state.ball.x;
    const prevY = state.ball.y;
    state.ball = {
      x: prevX,
      y: prevY,
      z: 0,
      carrierId: builder.unit.id,
      fromX: prevX,
      fromY: prevY,
      toX: builder.x,
      toY: builder.y,
      flightProgress: 0,
      inFlight: true,
      isLob: false,
    };
    return state;
  }

  if (state.phase === 'BUILDUP') {
    // Fase 1 -> Fase 2: Construção passa para o infiltrador (MEI/ATA)
    const carrier = state.ball.carrierId ? state.units[state.ball.carrierId] : null;
    const infiltrator = pickSmartTarget(state, atkSide, ['MF', 'FW'], 'INFILTRATION', carrier?.unit.id);
    const dir = atkSide === 'home' ? 1 : -1;
    infiltrator.targetX = clamp(infiltrator.x + dir * 2.4, 2.5, GRID_WIDTH - 3.5);
    state.lastPasserId = carrier?.unit.id ?? null;
    state.phase = 'INFILTRATION';
    state.phaseTimerSec = 0;
    state.phaseDurationSec = 1.45;
    state.ball = {
      x: state.ball.x,
      y: state.ball.y,
      z: 0,
      carrierId: infiltrator.unit.id,
      fromX: state.ball.x,
      fromY: state.ball.y,
      toX: infiltrator.targetX,
      toY: infiltrator.y,
      flightProgress: 0,
      inFlight: true,
      isLob: false,
    };
    return state;
  }

  if (state.phase === 'INFILTRATION') {
    // Fase 2: Confronto de Infiltração / Drible 1v1!
    const attacker =
      (state.ball.carrierId && state.units[state.ball.carrierId]) ||
      pickSmartTarget(state, atkSide, ['MF', 'FW'], 'INFILTRATION');
    const defender = findNearestDefender(state, defSide, attacker.x, attacker.y, ['DF', 'MF']);
    triggerConfrontation(state, 'DRIBBLE', attacker, defender);
    return state;
  }

  if (state.phase === 'DECISIVE_PASS') {
    // Fase 3: Passe Decisivo do Armador × Interceptação!
    const passer =
      (state.ball.carrierId && state.units[state.ball.carrierId]) ||
      pickSmartTarget(state, atkSide, ['MF'], 'DECISIVE_PASS');
    const interceptor = findNearestDefender(state, defSide, passer.x, passer.y, ['MF', 'DF']);
    triggerConfrontation(state, 'PASS', passer, interceptor);
    return state;
  }

  if (state.phase === 'SHOT_CLASH') {
    // Fase 4: Chute ao Gol × Goleiro / Bloqueio!
    const shooter =
      (state.ball.carrierId && state.units[state.ball.carrierId]) ||
      pickSmartTarget(state, atkSide, ['FW'], 'SHOT');
    const gk =
      getStarters(state, defSide).find((u) => u.unit.role === 'GK') ??
      findNearestDefender(state, defSide, shooter.x, shooter.y, ['DF']);
    triggerConfrontation(state, 'SHOT', shooter, gk);
    return state;
  }

  return state;
}

function updateUnitPositionsAndBall(state: RealTimeMatchState, dt: number) {
  const carrier = state.ball.carrierId ? state.units[state.ball.carrierId] : null;
  const defSide: TeamSide = state.possessionSide === 'home' ? 'away' : 'home';
  const chaser =
    carrier && (state.phase === 'INFILTRATION' || state.phase === 'DECISIVE_PASS')
      ? findNearestDefender(state, defSide, carrier.x, carrier.y, ['DF', 'MF'])
      : null;

  // Atualiza alvos táticos e interpola suavemente a 60fps
  for (const u of Object.values(state.units)) {
    if (u.unit.onBench) continue;
    if (u.actionPoseTimerSec > 0) {
      u.actionPoseTimerSec = Math.max(0, u.actionPoseTimerSec - dt);
      if (u.actionPoseTimerSec === 0) {
        u.actionPose = 'idle';
      }
    }

    const team = state.teams[u.unit.side];
    const hasPoss = state.possessionSide === u.unit.side;
    const anchorTarget = getFormationTarget(
      u.unit,
      team.formation,
      team.posture,
      hasPoss,
      state.ball.x,
      state.ball.y
    );

    if (u.unit.id === state.ball.carrierId && state.phase !== 'KICKOFF' && state.phase !== 'GOAL_CELEBRATION') {
      // Portador da bola conduz continuamente para frente em direção ao gol (zero pausa parada!)
      const dir = u.unit.side === 'home' ? 1 : -1;
      const phaseProgress = clamp(state.phaseTimerSec / Math.max(0.2, state.phaseDurationSec), 0, 1);
      const forwardBias =
        state.phase === 'SHOT_CLASH'
          ? 3.8 + phaseProgress * 2.2
          : state.phase === 'DECISIVE_PASS'
          ? 2.2 + phaseProgress * 1.8
          : state.phase === 'INFILTRATION'
          ? 1.5 + phaseProgress * 2.4
          : 0.8 + phaseProgress * 1.6;
      const weaveY = Math.sin(state.elapsedSec * 3.4 + u.unit.formationSlotIndex) * 0.65;
      u.targetX = clamp(anchorTarget.x + dir * forwardBias, 1.8, GRID_WIDTH - 2.6);
      u.targetY = clamp(anchorTarget.y + weaveY, 1.0, GRID_HEIGHT - 2.0);
    } else if (chaser && u.unit.id === chaser.unit.id && carrier) {
      // Marcador mais próximo corre para fechar o espaço e dar o bote/carrinho!
      const dir = carrier.unit.side === 'home' ? 1 : -1;
      u.targetX = clamp(carrier.x + dir * 0.85, 1.6, GRID_WIDTH - 2.6);
      u.targetY = carrier.y;
    } else if (u.unit.role !== 'GK' && state.phase !== 'KICKOFF') {
      const dir = u.unit.side === 'home' ? 1 : -1;
      const phaseShift = u.unit.formationSlotIndex * 1.37;
      if (hasPoss && (u.unit.role === 'FW' || u.unit.role === 'MF') && carrier) {
        // Infiltração diagonal nas costas da zaga + triângulo de apoio ao portador!
        const runForward = u.unit.role === 'FW' ? 2.1 : 1.1;
        const spreadY = u.y < carrier.y ? -0.9 : 0.9;
        const waveX = Math.sin(state.elapsedSec * 2.2 + phaseShift) * 0.6;
        u.targetX = clamp(anchorTarget.x + dir * runForward + waveX, 1.8, GRID_WIDTH - 2.2);
        u.targetY = clamp(anchorTarget.y + spreadY * 0.65 + Math.cos(state.elapsedSec * 1.7 + phaseShift) * 0.4, 0.8, GRID_HEIGHT - 1.8);
      } else if (!hasPoss && (u.unit.role === 'DF' || u.unit.role === 'MF')) {
        // Marcação individual ativa: acompanha o atacante rival mais próximo na sua zona!
        const rivalSide: TeamSide = u.unit.side === 'home' ? 'away' : 'home';
        const nearestOpp = findNearestDefender(state, rivalSide, anchorTarget.x, anchorTarget.y, ['FW', 'MF']);
        const goalGuardX = u.unit.side === 'home' ? -0.8 : 0.8;
        const blendX = anchorTarget.x * 0.45 + (nearestOpp.x + goalGuardX) * 0.55;
        const blendY = anchorTarget.y * 0.45 + nearestOpp.y * 0.55;
        u.targetX = clamp(blendX, 1.6, GRID_WIDTH - 2.6);
        u.targetY = clamp(blendY, 0.8, GRID_HEIGHT - 1.8);
      } else {
        const driftX = Math.sin(state.elapsedSec * 1.9 + phaseShift) * 0.55;
        const driftY = Math.cos(state.elapsedSec * 1.5 + phaseShift) * 0.48;
        u.targetX = clamp(anchorTarget.x + driftX, 1.5, GRID_WIDTH - 2.5);
        u.targetY = clamp(anchorTarget.y + driftY, 0.8, GRID_HEIGHT - 1.8);
      }
    } else {
      u.targetX = anchorTarget.x;
      u.targetY = anchorTarget.y;
    }

    const speedTilesPerSec =
      (2.7 + u.unit.stats.mov * 0.44) * (u.staminaPct < RT_FATIGUE_THRESHOLD_PCT ? 0.8 : 1.0);
    const dx = u.targetX - u.x;
    const dy = u.targetY - u.y;
    const dist = Math.hypot(dx, dy);
    if (dist > 0.05) {
      u.isMoving = true;
      const step = Math.min(dist, speedTilesPerSec * dt);
      u.x += (dx / dist) * step;
      u.y += (dy / dist) * step;
      if (Math.abs(dx) > 0.04) {
        u.facing = dx >= 0 ? 1 : -1;
      }
    } else {
      u.isMoving = false;
    }
  }

  // Bola
  if (state.ball.inFlight) {
    const flightSpeed = state.ball.isLob ? 1.5 : 2.6;
    state.ball.flightProgress = clamp(state.ball.flightProgress + dt * flightSpeed, 0, 1);
    const p = state.ball.flightProgress;
    // Se tem carrier destino, acompanhar posição atual dele
    if (state.ball.carrierId && state.units[state.ball.carrierId]) {
      const targetU = state.units[state.ball.carrierId]!;
      state.ball.toX = targetU.x;
      state.ball.toY = targetU.y;
    }
    state.ball.x = state.ball.fromX + (state.ball.toX - state.ball.fromX) * p;
    state.ball.y = state.ball.fromY + (state.ball.toY - state.ball.fromY) * p;
    state.ball.z = state.ball.isLob ? Math.sin(p * Math.PI) * 1.0 : Math.sin(p * Math.PI) * 0.25;
    if (p >= 1) {
      state.ball.inFlight = false;
      state.ball.z = 0;
    }
  } else if (state.ball.carrierId && state.units[state.ball.carrierId]) {
    const carrier = state.units[state.ball.carrierId]!;
    state.ball.x = carrier.x + carrier.facing * 0.35;
    state.ball.y = carrier.y + 0.12;
    state.ball.z = 0;
  }
}
