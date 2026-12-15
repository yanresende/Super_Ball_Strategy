import type {
  FormationType,
  PlayerUnit,
  TacticalStance,
  TeamSide,
  TeamTacticId,
} from './types';
import { MAX_STAMINA, TEAM_CAP_BUDGET } from './constants';
import {
  ALL_PLAYER_TEMPLATES,
  SCHOOL_PRESETS,
  instantiatePlayerHissatsu,
} from './catalog';
import { validateSquad } from './validation';

export interface CustomSquadConfig {
  displayName: string;
  formation: FormationType;
  stance: TacticalStance;
  teamTacticId: TeamTacticId;
  // 14 catalogIndex (0..55): índice 0 = GK titular, 1..10 = linha titulares, 11..13 = 3 SUB
  unitCatalogIndexes: number[];
}

const FORMATIONS_ORDER: FormationType[] = ['4-3-3', '4-2-3-1', '3-5-2', '4-4-2'];
const STANCES_ORDER: TacticalStance[] = ['possession', 'high_press', 'low_block', 'counter'];
const TACTICS_ORDER: TeamTacticId[] = [
  'formacao_relampago',
  'espiral_mare',
  'armadilha_polar',
  'tempestade_pressao',
];

const B64URL = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

function bytesToBase64Url(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i] ?? 0;
    const b1 = bytes[i + 1] ?? 0;
    const b2 = bytes[i + 2] ?? 0;
    out += B64URL[(b0 >> 2) & 63];
    out += B64URL[((b0 & 3) << 4) | ((b1 >> 4) & 15)];
    out += B64URL[((b1 & 15) << 2) | ((b2 >> 6) & 3)];
    out += B64URL[b2 & 63];
  }
  return out;
}

function base64UrlToBytes(str: string): Uint8Array | null {
  if (str.length !== 16) return null;
  const out = new Uint8Array(12);
  let bi = 0;
  for (let i = 0; i < 16; i += 4) {
    const c0 = B64URL.indexOf(str[i]!);
    const c1 = B64URL.indexOf(str[i + 1]!);
    const c2 = B64URL.indexOf(str[i + 2]!);
    const c3 = B64URL.indexOf(str[i + 3]!);
    if (c0 < 0 || c1 < 0 || c2 < 0 || c3 < 0) return null;
    out[bi++] = (c0 << 2) | (c1 >> 4);
    out[bi++] = ((c1 & 15) << 4) | (c2 >> 2);
    out[bi++] = ((c2 & 3) << 6) | c3;
  }
  return out;
}

/**
 * Compacta um elenco customizado de 14 atletas + Formação + Postura + Tática em 12 bytes
 * (16 caracteres Base64url com prefixo "RT1-" -> 20 caracteres compartilháveis).
 */
export function encodeSquadCode(config: CustomSquadConfig): string {
  if (config.unitCatalogIndexes.length !== 14) {
    throw new Error('Elenco deve conter exatamente 14 atletas.');
  }
  const bits: number[] = [];
  const pushBits = (val: number, count: number) => {
    for (let i = count - 1; i >= 0; i--) {
      bits.push((val >> i) & 1);
    }
  };

  for (const idx of config.unitCatalogIndexes) {
    pushBits(Math.max(0, Math.min(55, idx)), 6);
  }
  pushBits(Math.max(0, FORMATIONS_ORDER.indexOf(config.formation)), 2);
  pushBits(Math.max(0, STANCES_ORDER.indexOf(config.stance)), 2);
  pushBits(Math.max(0, TACTICS_ORDER.indexOf(config.teamTacticId)), 2);

  // Checksum simples de 6 bits
  let sum = 0;
  for (const idx of config.unitCatalogIndexes) sum = (sum + idx * 7 + 3) & 63;
  pushBits(sum, 6);

  const bytes = new Uint8Array(12);
  for (let i = 0; i < 96; i++) {
    if (bits[i]) {
      bytes[i >> 3] = (bytes[i >> 3] ?? 0) | (1 << (7 - (i & 7)));
    }
  }
  return `RT1-${bytesToBase64Url(bytes)}`;
}

export function decodeSquadCode(
  code: string,
  displayName = 'Seleção Estelar'
): { ok: true; config: CustomSquadConfig } | { ok: false; error: string } {
  const clean = code.trim();
  const payload = clean.startsWith('RT1-') ? clean.slice(4) : clean;
  const bytes = base64UrlToBytes(payload);
  if (!bytes) {
    return { ok: false, error: 'Código inválido (formato esperado: RT1-xxxxxxxxxxxxxxxx).' };
  }

  let bitPos = 0;
  const readBits = (count: number): number => {
    let v = 0;
    for (let i = 0; i < count; i++) {
      const byte = bytes[bitPos >> 3] ?? 0;
      const bit = (byte >> (7 - (bitPos & 7))) & 1;
      v = (v << 1) | bit;
      bitPos++;
    }
    return v;
  };

  const unitCatalogIndexes: number[] = [];
  for (let i = 0; i < 14; i++) {
    const idx = readBits(6);
    if (idx >= ALL_PLAYER_TEMPLATES.length) {
      return { ok: false, error: `Índice de atleta inválido no código (${idx}).` };
    }
    unitCatalogIndexes.push(idx);
  }

  const formation = FORMATIONS_ORDER[readBits(2)] ?? '4-3-3';
  const stance = STANCES_ORDER[readBits(2)] ?? 'possession';
  const teamTacticId = TACTICS_ORDER[readBits(2)] ?? 'formacao_relampago';
  const checksum = readBits(6);

  let expectedSum = 0;
  for (const idx of unitCatalogIndexes) expectedSum = (expectedSum + idx * 7 + 3) & 63;
  if (checksum !== expectedSum) {
    return { ok: false, error: 'Checksum do código não confere.' };
  }

  const unique = new Set(unitCatalogIndexes);
  if (unique.size !== 14) {
    return { ok: false, error: 'O código contém atletas duplicados.' };
  }

  const config: CustomSquadConfig = {
    displayName,
    formation,
    stance,
    teamTacticId,
    unitCatalogIndexes,
  };
  const units = instantiateCustomSquad(config, 'home');
  const check = validateSquad(units);
  if (!check.valid) {
    return { ok: false, error: check.errors[0] ?? 'Elenco inválido no Cap 38.' };
  }

  return { ok: true, config };
}

export function computeSquadCapCost(unitCatalogIndexes: number[]): number {
  return unitCatalogIndexes.reduce((sum, idx) => {
    const tpl = ALL_PLAYER_TEMPLATES.find((p) => p.catalogIndex === idx);
    return sum + (tpl?.capCost ?? 0);
  }, 0);
}

export function getDefaultCustomSquad(): CustomSquadConfig {
  const estrela = SCHOOL_PRESETS.estrela;
  const sortedStarters = estrela.roster
    .filter((p) => p.defaultSlotIndex >= 0)
    .sort((a, b) => a.defaultSlotIndex - b.defaultSlotIndex);
  const subs = estrela.roster.filter((p) => p.defaultSlotIndex < 0);
  return {
    displayName: 'Seleção Estelar',
    formation: estrela.defaultFormation,
    stance: estrela.defaultStance,
    teamTacticId: estrela.teamTacticId,
    unitCatalogIndexes: [...sortedStarters, ...subs].map((p) => p.catalogIndex),
  };
}

export function instantiateCustomSquad(
  config: CustomSquadConfig,
  side: TeamSide
): PlayerUnit[] {
  let hasCaptain = false;
  const units: PlayerUnit[] = config.unitCatalogIndexes.map((catalogIndex, posIdx) => {
    const tpl = ALL_PLAYER_TEMPLATES.find((p) => p.catalogIndex === catalogIndex);
    if (!tpl) {
      throw new Error(`Atleta catalogIndex=${catalogIndex} não encontrado.`);
    }
    const isBench = posIdx >= 11;
    const isCap = !isBench && Boolean(tpl.isCaptain) && !hasCaptain;
    if (isCap) hasCaptain = true;

    return {
      id: `${side}_custom_${tpl.templateId}`,
      catalogIndex: tpl.catalogIndex,
      templateId: tpl.templateId,
      schoolId: tpl.schoolId,
      name: tpl.name,
      shortName: tpl.shortName,
      isCaptain: isCap,
      side,
      role: tpl.role,
      positionLabel: tpl.positionLabel,
      formationSlotIndex: isBench ? -1 : posIdx,
      element: tpl.element,
      capCost: tpl.capCost,
      coord: null,
      onBench: isBench,
      stamina: MAX_STAMINA,
      maxStamina: MAX_STAMINA,
      stats: { ...tpl.stats },
      passiveId: `${tpl.schoolId}_spirit`,
      hissatsus: tpl.hissatsuIds.map(instantiatePlayerHissatsu),
      statusEffects: [],
      spentStaminaLastTurn: false,
      visualProfile: {
        ...tpl.visualProfile,
        paletteIndices: { ...tpl.visualProfile.paletteIndices },
      },
    };
  });

  // Se nenhum capitão oficial foi escalado entre titulares, promove o titular de maior custo/CHU
  if (!hasCaptain) {
    const fallbackCap = units
      .filter((u) => !u.onBench && u.role !== 'GK')
      .sort((a, b) => b.capCost - a.capCost || b.stats.chu - a.stats.chu)[0];
    if (fallbackCap) fallbackCap.isCaptain = true;
  }

  return units;
}

export function getCapBudgetRemaining(unitCatalogIndexes: number[]): number {
  return TEAM_CAP_BUDGET - computeSquadCapCost(unitCatalogIndexes);
}
