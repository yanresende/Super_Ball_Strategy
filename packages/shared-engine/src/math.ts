import type {
  ActionPreview,
  DuelOutcome,
  ElementType,
  GridCoord,
  MatchState,
  PlayerHissatsu,
  PlayerUnit,
} from './types';
import {
  CLIMAX_START_ROUND,
  GRID_WIDTH,
  clampProbability,
  getElementMultiplier,
  getGoalCenter,
  getOppositeSide,
  getTileAt,
  manhattanDistance,
} from './constants';
import { HISSATSU_LIBRARY } from './catalog';

export interface RngSource {
  next(): number; // [0, 1)
  roll100(): number; // 1..100 integer
}

export function createSeededRng(seed: number | string): RngSource {
  let h = 2166136261 >>> 0;
  const str = String(seed);
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  let state = h || 0x6d2b79f5;

  const next = (): number => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  return {
    next,
    roll100: () => Math.floor(next() * 100) + 1,
  };
}

export function getStaminaMultiplier(unit: PlayerUnit, ignoreExhaustion = false): number {
  if (ignoreExhaustion) return 1.0;
  return unit.stamina <= 1 ? 0.85 : 1.0;
}

export function getCritChancePct(
  roundNumber: number,
  hissatsu?: PlayerHissatsu | null,
  unitElement?: ElementType
): number {
  let crit = 8;
  if (hissatsu && unitElement && hissatsu.element === unitElement) {
    crit = 12; // STAB Hissatsu
  }
  if (roundNumber >= CLIMAX_START_ROUND) {
    crit += 3; // Clímax Rodadas 10..12
  }
  return crit;
}

export function isStabHissatsu(unit: PlayerUnit, hissatsu?: PlayerHissatsu | null): boolean {
  return Boolean(hissatsu && hissatsu.element === unit.element);
}

export function computeShotPreview(
  state: MatchState,
  shooter: PlayerUnit,
  fromCoord: GridCoord,
  hissatsu?: PlayerHissatsu | null,
  gkHissatsu?: PlayerHissatsu | null,
  options?: {
    hasRunSync?: boolean;
    chainBonusRatio?: number; // 0.35 or 0.50
    chainElement?: ElementType;
    blockerReductionFactor?: number; // e.g., 0.7 for -30%
  }
): ActionPreview {
  const defSide = getOppositeSide(shooter.side);
  const gk = state.units.find((u) => u.side === defSide && u.role === 'GK' && !u.onBench);
  const goalCenter = getGoalCenter(defSide);
  const gkCoord = gk?.coord ?? goalCenter;
  const dist = manhattanDistance(fromCoord, goalCenter);
  const notes: string[] = [];

  const atkElement: ElementType = options?.chainElement ?? hissatsu?.element ?? shooter.element;
  const defElement: ElementType = gkHissatsu?.element ?? gk?.element ?? 'earth';
  const elemMult = getElementMultiplier(atkElement, defElement);
  const stab = isStabHissatsu(shooter, hissatsu);
  const affinityMult = stab ? 1.1 : 1.0;

  const hissatsuDef = hissatsu ? HISSATSU_LIBRARY[hissatsu.hissatsuId] : undefined;
  const gkHissatsuDef = gkHissatsu ? HISSATSU_LIBRARY[gkHissatsu.hissatsuId] : undefined;

  let peBaseAtk = shooter.stats.chu + (hissatsu ? hissatsu.powerBonus + 10 : 6);
  if (options?.chainBonusRatio) {
    peBaseAtk = peBaseAtk * (1 + options.chainBonusRatio);
    notes.push(`Chain Shot +${Math.round(options.chainBonusRatio * 100)}%`);
  }

  let terrainMultAtk = 1.0;
  const tile = getTileAt(state.tiles, fromCoord);
  if (tile?.terrain === 'puddle' && hissatsu && (atkElement === 'wood' || atkElement === 'wind')) {
    terrainMultAtk *= 1.1;
    notes.push('Poça +10%');
  }
  if (tile?.terrain === 'energy_core' && hissatsu && (atkElement === 'fire' || atkElement === 'wind')) {
    terrainMultAtk *= 1.15;
    notes.push('Núcleo +15%');
  }
  if (
    tile?.terrain === 'soft_sand' &&
    (state.ball.isAerial ||
      hissatsuDef?.hissatsuId === 'bicicleta_relampago' ||
      hissatsuDef?.isLobParabola)
  ) {
    terrainMultAtk *= 1.15;
    notes.push('Areia Fofa Aéreo +15%');
  }

  let posMultAtk = 1.0;
  if (options?.hasRunSync) {
    posMultAtk *= 1.08;
    notes.push('Sincronia +8%');
  }
  if (shooter.statusEffects.includes('isolated')) {
    posMultAtk *= 0.85;
    notes.push('Isolado -15%');
  }

  // Goleiro Adiantado (Sair do Gol) vs Chute longo / Parábola
  const gkOutOfGoal =
    defSide === 'home' ? gkCoord.x >= 2 : gkCoord.x <= 13;
  if (gkOutOfGoal && (dist >= 5 || hissatsuDef?.isLobParabola)) {
    posMultAtk *= 1.15;
    notes.push('Cobertura vs GK adiantado +15%');
  }

  let stanceMultAtk = 1.0;
  if (state.teams[shooter.side].stance === 'possession' && dist > 6) {
    stanceMultAtk *= 0.9;
    notes.push('Posse chute longo -10%');
  }

  let distPenalty = Math.max(0, dist - 4) * 2;
  if (hissatsuDef?.hissatsuId === 'furacao_carmesim') {
    distPenalty = Math.round(distPenalty * 0.5);
  }
  const pressurePenalty = !hissatsu && shooter.statusEffects.includes('under_pressure') ? 8 : 0;

  let peAtk =
    peBaseAtk *
      elemMult *
      affinityMult *
      getStaminaMultiplier(shooter) *
      terrainMultAtk *
      stanceMultAtk *
      posMultAtk -
    distPenalty -
    pressurePenalty;

  if (options?.blockerReductionFactor && options.blockerReductionFactor < 1) {
    peAtk *= options.blockerReductionFactor;
    notes.push(`Bloqueio -${Math.round((1 - options.blockerReductionFactor) * 100)}%`);
  }

  // --- Defesa do GK ---
  const gkBase = (gk?.stats.gol ?? 75) + (gkHissatsu?.powerBonus ?? 0);
  const gkStab = gk && gkHissatsu ? gkHissatsu.element === gk.element : false;
  const gkAffinity = gkStab ? 1.1 : 1.0;
  const gkIgnoreExhaust = gkHissatsuDef?.hissatsuId === 'mao_vulcanica';
  const gkStaminaMult = gk ? getStaminaMultiplier(gk, gkIgnoreExhaust) : 1.0;

  let gkStanceMult = 1.0;
  if (state.teams[defSide].stance === 'low_block') {
    gkStanceMult *= 1.1;
    notes.push('Retranca GK +10%');
  }

  // Posicionamento do GK na Grande Área 3x5 (Bloco 5)
  let gkPosMult = 1.0;
  if (gkOutOfGoal && dist <= 3) {
    gkPosMult *= 1.15;
    notes.push('GK Líbero curto +15%');
  } else {
    const dy = Math.abs(fromCoord.y - gkCoord.y);
    if (dy <= 1) {
      gkPosMult *= 1.04;
      notes.push('Cobertura de canto +4%');
    } else if (dy >= 2) {
      gkPosMult *= 0.9;
      notes.push('Fora do ângulo GK -10%');
    }
  }

  const peDef = gkBase * gkAffinity * gkStaminaMult * gkStanceMult * gkPosMult;
  const diff = peAtk - peDef;
  const chancePercent = clampProbability(diff);
  const critChancePct = getCritChancePct(state.roundNumber, hissatsu, shooter.element);

  if (elemMult > 1) notes.push('Vantagem Elemental x1.2');
  if (elemMult < 1) notes.push('Desvantagem Elemental x0.8');
  if (stab) notes.push('STAB x1.1');

  return {
    chancePercent,
    critChancePct,
    effectivePowerAtk: Math.round(peAtk),
    effectivePowerDef: Math.round(peDef),
    elementMultiplier: elemMult,
    isStab: stab,
    notes,
  };
}

export function resolveShotDuel(
  state: MatchState,
  shooter: PlayerUnit,
  fromCoord: GridCoord,
  rng: RngSource,
  hissatsu?: PlayerHissatsu | null,
  gkHissatsu?: PlayerHissatsu | null,
  options?: Parameters<typeof computeShotPreview>[5]
): DuelOutcome {
  const preview = computeShotPreview(state, shooter, fromCoord, hissatsu, gkHissatsu, options);
  const defSide = getOppositeSide(shooter.side);
  const gk = state.units.find((u) => u.side === defSide && u.role === 'GK' && !u.onBench);

  const critRoll = rng.roll100();
  const isCritical = critRoll <= preview.critChancePct;
  const finalAtk = isCritical ? Math.round(preview.effectivePowerAtk * 1.3) : preview.effectivePowerAtk;
  let finalDef = preview.effectivePowerDef;

  // Crítico defensivo do GK (10% quando tem >= 2 Fôlego e chance do atacante >= 75%)
  const chanceBeforeMiracle = clampProbability(finalAtk - finalDef);
  let gkDefCrit = false;
  if (gk && gk.stamina >= 2 && chanceBeforeMiracle >= 75) {
    if (rng.roll100() <= 10) {
      gkDefCrit = true;
      finalDef = Math.round(finalDef * 1.25);
    }
  }

  const finalChance = clampProbability(finalAtk - finalDef);
  const rolledValue = rng.roll100();
  const succeeded = rolledValue <= finalChance;
  const isMiracleSave = !succeeded && (chanceBeforeMiracle >= 75 || gkDefCrit);

  return {
    chancePercent: finalChance,
    critChancePct: preview.critChancePct,
    rolledValue,
    succeeded,
    isCritical,
    isMiracleSave,
    effectivePowerAtk: finalAtk,
    effectivePowerDef: finalDef,
  };
}

export function computeFieldDuelPreview(
  state: MatchState,
  attacker: PlayerUnit,
  defender: PlayerUnit,
  mode: 'dribble' | 'tackle' | 'loose_ball',
  atkHissatsu?: PlayerHissatsu | null,
  defHissatsu?: PlayerHissatsu | null,
  options?: {
    defenderHolding?: boolean;
    tacticBonusDef?: boolean;
  }
): ActionPreview {
  const notes: string[] = [];
  const atkElement = atkHissatsu?.element ?? attacker.element;
  const defElement = defHissatsu?.element ?? defender.element;
  const elemMult = getElementMultiplier(atkElement, defElement);
  const stab = isStabHissatsu(attacker, atkHissatsu);
  const defStab = isStabHissatsu(defender, defHissatsu);

  let baseAtk: number;
  let baseDef: number;

  if (mode === 'loose_ball') {
    baseAtk = Math.max(attacker.stats.dri, attacker.stats.def) + attacker.stats.mov * 5;
    baseDef = Math.max(defender.stats.dri, defender.stats.def) + defender.stats.mov * 5;
  } else if (mode === 'tackle') {
    baseAtk = attacker.stats.def;
    baseDef = defender.stats.dri;
  } else {
    baseAtk = attacker.stats.dri;
    baseDef = defender.stats.def;
  }

  baseAtk += atkHissatsu?.powerBonus ?? 0;
  baseDef += defHissatsu?.powerBonus ?? 0;

  let stanceAtk = 1.0;
  let stanceDef = 1.0;

  // Pressão Alta: +15% Desarme no campo de ataque
  const halfX = Math.floor(GRID_WIDTH / 2);
  if (mode === 'tackle' && state.teams[attacker.side].stance === 'high_press') {
    const inAtkHalf = attacker.coord
      ? attacker.side === 'home'
        ? attacker.coord.x >= halfX
        : attacker.coord.x < halfX
      : false;
    if (inAtkHalf) {
      stanceAtk *= 1.15;
      notes.push('Pressão Alta +15%');
    }
  }
  if (mode === 'dribble' && state.teams[defender.side].stance === 'low_block') {
    const inOwnHalf = defender.coord
      ? defender.side === 'home'
        ? defender.coord.x < halfX
        : defender.coord.x >= halfX
      : false;
    if (inOwnHalf) {
      stanceDef *= 1.15;
      notes.push('Retranca +15%');
    }
  }
  if (options?.defenderHolding) {
    stanceDef *= 1.15;
    notes.push('HOLD +15%');
  }
  if (options?.tacticBonusDef) {
    stanceDef *= 1.25;
    notes.push('Tempestade +25%');
  }

  // Gelo: Desarmes sofrem -10%; Núcleo de Energia: Hissatsu Fogo/Vento +15%
  const atkTile = attacker.coord ? getTileAt(state.tiles, attacker.coord) : undefined;
  if (mode === 'tackle' && atkTile?.terrain === 'ice') {
    stanceAtk *= 0.9;
    notes.push('Gelo Desarme -10%');
  }
  if (
    atkTile?.terrain === 'energy_core' &&
    atkHissatsu &&
    (atkElement === 'fire' || atkElement === 'wind')
  ) {
    stanceAtk *= 1.15;
    notes.push('Núcleo +15%');
  }

  const peAtk = baseAtk * elemMult * (stab ? 1.1 : 1.0) * getStaminaMultiplier(attacker) * stanceAtk;
  const peDef = baseDef * (defStab ? 1.1 : 1.0) * getStaminaMultiplier(defender) * stanceDef;

  return {
    chancePercent: clampProbability(peAtk - peDef),
    critChancePct: getCritChancePct(state.roundNumber, atkHissatsu, attacker.element),
    effectivePowerAtk: Math.round(peAtk),
    effectivePowerDef: Math.round(peDef),
    elementMultiplier: elemMult,
    isStab: stab,
    notes,
  };
}

export function resolveFieldDuel(
  state: MatchState,
  attacker: PlayerUnit,
  defender: PlayerUnit,
  mode: 'dribble' | 'tackle' | 'loose_ball',
  rng: RngSource,
  atkHissatsu?: PlayerHissatsu | null,
  defHissatsu?: PlayerHissatsu | null,
  options?: Parameters<typeof computeFieldDuelPreview>[6]
): DuelOutcome {
  const preview = computeFieldDuelPreview(
    state,
    attacker,
    defender,
    mode,
    atkHissatsu,
    defHissatsu,
    options
  );
  const isCritical = rng.roll100() <= preview.critChancePct;
  const finalAtk = isCritical ? Math.round(preview.effectivePowerAtk * 1.3) : preview.effectivePowerAtk;
  const finalChance = clampProbability(finalAtk - preview.effectivePowerDef);
  const rolledValue = rng.roll100();

  return {
    chancePercent: finalChance,
    critChancePct: preview.critChancePct,
    rolledValue,
    succeeded: rolledValue <= finalChance,
    isCritical,
    isMiracleSave: false,
    effectivePowerAtk: finalAtk,
    effectivePowerDef: preview.effectivePowerDef,
  };
}

export function computePassSuccessPct(
  state: MatchState,
  passer: PlayerUnit,
  from: GridCoord,
  to: GridCoord,
  isLob: boolean,
  options?: {
    receiverMarked?: boolean;
    receiverIsolated?: boolean;
    hasRunSync?: boolean;
    hissatsuId?: string;
  }
): number {
  let pct = isLob ? 75 : 90;
  const dist = manhattanDistance(from, to);
  const startTile = getTileAt(state.tiles, from);
  const destTile = getTileAt(state.tiles, to);
  const iceBonusRange = !isLob && (startTile?.terrain === 'ice' || destTile?.terrain === 'ice') ? 2 : 0;
  const maxRange =
    options?.hissatsuId === 'lancamento_torrente' ? 12 : isLob ? 11 : 8 + iceBonusRange;
  if (dist > maxRange) {
    pct -= (dist - maxRange) * 12;
  }

  // Atributo PAS melhora suavemente a precisão
  pct += Math.round((passer.stats.pas - 60) * 0.25);

  if (passer.statusEffects.includes('under_pressure')) pct -= 12;
  if (state.teams[passer.side].stance === 'possession' && !isLob) pct += 10;
  if (options?.hasRunSync) pct += 8;
  if (options?.receiverIsolated) pct -= 15;

  if (isLob && options?.receiverMarked && options.hissatsuId !== 'lancamento_torrente') {
    pct -= 15;
  }
  if (options?.hissatsuId === 'lancamento_torrente') {
    pct += 25;
  }

  // Poças penalizam passes rasteiros (-25%); Areia Firme (Maré) dá +10%
  if (!isLob) {
    if (destTile?.terrain === 'puddle' || startTile?.terrain === 'puddle') {
      pct -= 25;
    }
    if (destTile?.terrain === 'firm_sand' || startTile?.terrain === 'firm_sand') {
      pct += 10;
    }
  }

  return Math.max(5, Math.min(95, Math.round(pct)));
}
