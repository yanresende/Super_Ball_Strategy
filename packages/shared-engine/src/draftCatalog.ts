import type {
  ElementType,
  FormationType,
  HissatsuCategory,
  HissatsuDefinition,
  PlayerHissatsu,
  PlayerStats,
  PlayerUnit,
  PositionLabel,
  PositionRole,
  TeamSide,
} from './types';
import { ELEMENT_BEATS, FORMATION_ANCHORS } from './constants';
import { HISSATSU_LIBRARY } from './catalog';
import { computeCharacterOvr, type SuperOnzeStats } from './superOnzeParser';
import rawPersonagens from './data/personagens.json';
import rawHabilidades from './data/habilidades.json';

export type DraftTier = 'S' | 'A' | 'B' | 'C';

interface RawPersonagem {
  id: string;
  nome: string;
  tier?: DraftTier;
  posicoes: string[];
  times: string[];
  grupos: string[];
  habilidades: string[];
  stats?: SuperOnzeStats;
  ovr?: number;
  elemento?: ElementType;
  imageUrl?: string | null;
  isActive?: boolean;
}

interface RawHabilidade {
  id: string;
  nome: string;
  tipos: string[];
  usadaPor: string[];
  elemento: string;
  efeito: {
    arq: string;
    v?: string;
    pal?: string;
    n?: number;
    exec?: string;
  };
  fase: string;
}

export interface DraftCharacter {
  id: string;
  catalogIndex: number;
  name: string;
  shortName: string;
  tier: DraftTier;
  capCost: 2 | 3 | 4;
  ovr: number;
  role: PositionRole;
  positionLabel: PositionLabel;
  rawPosition: string;
  element: ElementType;
  groupLabel: string;
  teams: string[];
  groups: string[];
  stats: PlayerStats;
  vel: number;
  fol: number;
  hissatsuIds: string[];
  imageUrl?: string | null;
  isActive?: boolean;
}

export interface CatalogCharacterRecord {
  id: string;
  name: string;
  shortName: string;
  tier: DraftTier;
  positions: string[];
  teams: string[];
  groups: string[];
  element: ElementType;
  chu: number;
  dri: number;
  def: number;
  pas: number;
  vel: number;
  fol: number;
  ovr: number;
  skills: string[];
  imageUrl?: string | null;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface CatalogSkillRecord {
  id: string;
  name: string;
  types: string[];
  element: string;
  category: HissatsuCategory;
  tier: HissatsuDefinition['tier'];
  spiritCost: number;
  staminaCost: number;
  powerBonus: number;
  cooldownTurns: number;
  phase: string;
  effect?: Record<string, unknown>;
  description: string;
  createdAt?: string;
  updatedAt?: string;
}

// Protagonistas e chefões icônicos de Super Onze (Tier S)
const TIER_S_IDS = new Set<string>([
  'mamoru-endou',
  'shuuya-gouenji',
  'yuuto-kidou',
  'shirou-fubuki',
  'afuro-terumi',
  'hiroto-kiyama',
  'toramaru-utsunomiya',
  'akio-fudou',
  'kazuya-ichinose',
  'roccoco-urupa',
  'paolo-bianchi',
  'edgar-partinus',
  'teres-tolue',
  'mark-kruger',
  'dylan-keith',
  'osamu-saginuma',
  'haruya-nagumo',
  'fuusuke-suzuno',
  'koujirou-genda',
  'ichirouta-kazemaru',
  'heigorou-kabeyama',
  'jousuke-tsunami',
  'ryuuji-midorikawa',
  'seiya-tobitaka',
  'yuuki-tachimukai',
  'jirou-sakuma',
  'fideo-ardena',
  'hector-helio',
]);

function hashStr(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function mapRawElement(rawEl: string, seed: number): ElementType {
  const s = (rawEl || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  if (s.includes('fogo') || s.includes('calor') || s.includes('explos')) return 'fire';
  if (s.includes('vento') || s.includes('gelo') || s.includes('agua') || s.includes('ar') || s.includes('raio')) {
    return 'wind';
  }
  if (s.includes('madeira') || s.includes('bosque') || s.includes('sombra') || s.includes('morte') || s.includes('cosm')) {
    return 'wood';
  }
  if (s.includes('terra') || s.includes('pedra') || s.includes('luz') || s.includes('metal')) {
    return 'earth';
  }
  const all: ElementType[] = ['fire', 'wind', 'wood', 'earth'];
  return all[seed % 4]!;
}

function mapRawRole(posicoes: string[], skillIds: string[], rawSkillMap: Map<string, RawHabilidade>): {
  role: PositionRole;
  positionLabel: PositionLabel;
} {
  const joined = posicoes.join(' ').toLowerCase();
  if (joined.includes('goleiro')) return { role: 'GK', positionLabel: 'GK' };
  if (joined.includes('atacante') || joined.includes('ponta')) {
    return { role: 'FW', positionLabel: joined.includes('ponta') ? 'PE' : 'ATA' };
  }
  if (joined.includes('zagueiro') || joined.includes('defensor') || joined.includes('lateral')) {
    if (joined.includes('lateral')) return { role: 'DF', positionLabel: 'LE' };
    return { role: 'DF', positionLabel: 'ZAG' };
  }
  if (joined.includes('meio') || joined.includes('volante')) {
    if (joined.includes('volante')) return { role: 'MF', positionLabel: 'VOL' };
    return { role: 'MF', positionLabel: 'MEI' };
  }
  // Fallback pelas habilidades
  const skills = skillIds.map((id) => rawSkillMap.get(id)).filter(Boolean) as RawHabilidade[];
  if (skills.some((s) => s.efeito.arq === 'goleiro')) return { role: 'GK', positionLabel: 'GK' };
  if (skills.some((s) => s.tipos.includes('Ofensiva'))) return { role: 'FW', positionLabel: 'ATA' };
  if (skills.some((s) => s.tipos.includes('Defensiva'))) return { role: 'DF', positionLabel: 'ZAG' };
  return { role: 'MF', positionLabel: 'MC' };
}

function mapSkillCategory(raw: RawHabilidade): HissatsuCategory {
  if (raw.efeito.arq === 'goleiro') return 'GK';
  if (raw.tipos.includes('Ofensiva')) return 'CH';
  if (raw.tipos.includes('Defensiva')) return 'BL';
  if (raw.tipos.includes('Drible')) return 'DR';
  if (raw.tipos.includes('Passe') || raw.efeito.arq === 'passe' || raw.efeito.arq === 'tatica') return 'UTIL';
  return 'CH';
}

function buildSkillDefinition(raw: RawHabilidade): HissatsuDefinition {
  const seed = hashStr(raw.id);
  const category = mapSkillCategory(raw);
  const element = mapRawElement(raw.elemento, seed);
  const hasMix = Boolean((raw.efeito as { mix?: unknown[] }).mix?.length);
  const isUltimate =
    hasMix ||
    raw.efeito.arq === 'nova' ||
    raw.efeito.arq === 'meteoro' ||
    raw.efeito.arq === 'escuro' ||
    raw.efeito.arq === 'asas';
  const isAdvanced =
    !isUltimate &&
    (raw.efeito.arq === 'besta' ||
      raw.efeito.arq === 'relampago' ||
      raw.efeito.arq === 'vortice' ||
      raw.efeito.arq === 'goleiro' ||
      raw.efeito.arq === 'pilares');

  const tier: HissatsuDefinition['tier'] = isUltimate ? 'ultimate' : isAdvanced ? 'advanced' : 'quick';
  const spiritCost = tier === 'ultimate' ? 12 : tier === 'advanced' ? 8 : 5;
  const staminaCost = tier === 'ultimate' ? 2 : 1;
  const powerBonus =
    tier === 'ultimate'
      ? 42 + (seed % 9)
      : tier === 'advanced'
        ? 28 + (seed % 8)
        : 18 + (seed % 7);
  const cooldownTurns = tier === 'ultimate' ? 2 : tier === 'advanced' ? 1 : 0;

  return {
    hissatsuId: raw.id,
    name: raw.nome,
    category,
    element,
    tier,
    spiritCost,
    staminaCost,
    powerBonus,
    cooldownTurns,
    supportsChainShot: category === 'CH' && (tier === 'quick' || tier === 'advanced'),
    isLobParabola: category === 'UTIL' && raw.efeito.v === 'longo',
    description: `${raw.tipos.join(' / ')} · Elemento ${raw.elemento} · Poder +${powerBonus} (Espírito ${spiritCost}).`,
  };
}

const rawSkillsList = rawHabilidades as RawHabilidade[];
const rawSkillMap = new Map<string, RawHabilidade>(rawSkillsList.map((h) => [h.id, h]));

export const DRAFT_HISSATSU_LIBRARY: Record<string, HissatsuDefinition> = {};
for (const raw of rawSkillsList) {
  const def = buildSkillDefinition(raw);
  DRAFT_HISSATSU_LIBRARY[def.hissatsuId] = def;
  if (!HISSATSU_LIBRARY[def.hissatsuId]) {
    HISSATSU_LIBRARY[def.hissatsuId] = def;
  }
}

function buildPolarizedStats(role: PositionRole, tier: DraftTier, seed: number): {
  stats: PlayerStats;
  ovr: number;
} {
  // Base por Tier (cria diferença clara entre Craques S/A e Coadjuvantes B/C)
  const tierPeak = tier === 'S' ? 90 : tier === 'A' ? 80 : tier === 'B' ? 71 : 62;
  const tierSec = tier === 'S' ? 76 : tier === 'A' ? 68 : tier === 'B' ? 60 : 52;
  const tierLow = tier === 'S' ? 46 : tier === 'A' ? 40 : tier === 'B' ? 35 : 30;
  const v = (offset: number, span = 7) => ((seed >> offset) % span) - Math.floor(span / 2);
  const clamp = (n: number) => Math.max(20, Math.min(97, Math.round(n)));

  let stats: PlayerStats;
  if (role === 'GK') {
    stats = {
      chu: clamp(tierLow - 6 + v(1)),
      dri: clamp(tierLow - 2 + v(3)),
      pas: clamp(tierSec - 10 + v(5)),
      def: clamp(tierSec - 4 + v(7)),
      gol: clamp(tierPeak + 2 + v(9, 8)),
      mov: 2,
    };
  } else if (role === 'FW') {
    stats = {
      chu: clamp(tierPeak + 2 + v(1, 8)),
      dri: clamp(tierSec + 6 + v(3, 8)),
      pas: clamp(tierSec - 6 + v(5)),
      def: clamp(tierLow + v(7)),
      gol: clamp(24 + (seed % 10)),
      mov: tier === 'S' || (seed % 3 === 0) ? 4 : 3,
    };
  } else if (role === 'MF') {
    stats = {
      chu: clamp(tierSec - 2 + v(1)),
      dri: clamp(tierSec + 6 + v(3, 8)),
      pas: clamp(tierPeak + v(5, 8)),
      def: clamp(tierSec - 4 + v(7)),
      gol: clamp(24 + (seed % 10)),
      mov: tier === 'S' || tier === 'A' ? 4 : 3,
    };
  } else {
    // DF
    stats = {
      chu: clamp(tierLow + 4 + v(1)),
      dri: clamp(tierLow + 10 + v(3)),
      pas: clamp(tierSec - 2 + v(5)),
      def: clamp(tierPeak + 1 + v(7, 8)),
      gol: clamp(28 + (seed % 10)),
      mov: tier === 'S' && seed % 2 === 0 ? 4 : 3,
    };
  }

  const ovr =
    role === 'GK'
      ? Math.round(stats.gol * 0.72 + stats.def * 0.16 + stats.pas * 0.12)
      : role === 'FW'
        ? Math.round(stats.chu * 0.48 + stats.dri * 0.34 + stats.pas * 0.18)
        : role === 'MF'
          ? Math.round(stats.pas * 0.42 + stats.dri * 0.32 + stats.def * 0.14 + stats.chu * 0.12)
          : Math.round(stats.def * 0.56 + stats.pas * 0.24 + stats.dri * 0.2);

  return { stats, ovr };
}

function makeShortName(fullName: string): string {
  const clean = fullName.replace(/\s*\([^)]*\)/g, '').trim();
  const parts = clean.split(/\s+/);
  if (parts.length <= 1) return clean.slice(0, 12);
  // Em nomes japoneses (Nome Sobrenome), usa o sobrenome icônico (ex: Endou, Gouenji, Kidou, Fubuki)
  return parts[parts.length - 1]!.slice(0, 12);
}

const rawCharsList = rawPersonagens as RawPersonagem[];

function buildDraftCharacterFromRaw(raw: RawPersonagem, idx: number): DraftCharacter {
  const seed = hashStr(raw.id);
  const { role, positionLabel } = mapRawRole(raw.posicoes, raw.habilidades, rawSkillMap);

  const firstSkill = raw.habilidades
    .map((hid) => rawSkillMap.get(hid))
    .find((s): s is RawHabilidade => Boolean(s));
  const element = raw.elemento ?? (firstSkill ? mapRawElement(firstSkill.elemento, seed) : mapRawElement('', seed));

  let tier: DraftTier;
  if (raw.tier === 'S' || raw.tier === 'A' || raw.tier === 'B' || raw.tier === 'C') {
    tier = raw.tier;
  } else {
    const skillCount = raw.habilidades.length;
    const isMainGroup = raw.grupos.some((g) => /raimon|inazuma|imperial|zeus|alius/i.test(g));
    if (TIER_S_IDS.has(raw.id)) tier = 'S';
    else if (skillCount >= 5 || (skillCount >= 4 && isMainGroup)) tier = 'A';
    else if (skillCount >= 4 || (isMainGroup && seed % 3 !== 0) || seed % 4 === 0) tier = 'B';
    else tier = 'C';
  }

  const capCost: 2 | 3 | 4 = tier === 'S' ? 4 : tier === 'A' ? 3 : 2;
  let stats: PlayerStats;
  let ovr: number;
  let vel: number;
  let fol: number;

  if (raw.stats) {
    const s = raw.stats;
    vel = s.vel;
    fol = s.fol;
    // Movimento escalado pela VEL real no campo 20x11:
    // GK: 2..3 | Linha: <68 -> 3, 68..81 -> 4, 82..91 -> 5, >=92 -> 6 tiles!
    const scaledMov =
      role === 'GK'
        ? s.vel >= 85
          ? 3
          : 2
        : s.vel >= 92
          ? 6
          : s.vel >= 82
            ? 5
            : s.vel >= 68
              ? 4
              : 3;
    stats = {
      chu: s.chu,
      dri: s.dri,
      pas: s.pas,
      def: s.def,
      gol: role === 'GK' ? s.def : Math.max(20, Math.round(s.def * 0.45)),
      mov: scaledMov,
    };
    ovr = raw.ovr ?? computeCharacterOvr(raw.posicoes, s);
  } else {
    const built = buildPolarizedStats(role, tier, seed);
    stats = built.stats;
    ovr = built.ovr;
    vel = Math.min(98, 60 + stats.mov * 8);
    fol = Math.min(98, 65 + (tier === 'S' ? 22 : tier === 'A' ? 16 : tier === 'B' ? 10 : 4));
  }

  const validSkills = raw.habilidades.filter((hid) => Boolean(HISSATSU_LIBRARY[hid]));
  const fallbackSkill =
    role === 'GK'
      ? 'punho_guardiao'
      : role === 'FW'
        ? 'chute_faisca'
        : role === 'DF'
          ? 'muralha_basalto'
          : 'passe_relampago';
  const hissatsuIds = validSkills.length > 0 ? validSkills.slice(0, 4) : [fallbackSkill];

  return {
    id: raw.id,
    catalogIndex: idx,
    name: raw.nome,
    shortName: makeShortName(raw.nome),
    tier,
    capCost,
    ovr,
    role,
    positionLabel,
    rawPosition: raw.posicoes[0] ?? positionLabel,
    element,
    groupLabel: raw.grupos[0] ?? raw.times[0] ?? 'Liga Estelar',
    teams: raw.times ?? [],
    groups: raw.grupos ?? [],
    stats,
    vel,
    fol,
    hissatsuIds,
    imageUrl: raw.imageUrl ?? null,
    isActive: raw.isActive ?? true,
  };
}

export const DRAFT_CHARACTERS: DraftCharacter[] = rawCharsList.map((raw, idx) =>
  buildDraftCharacterFromRaw(raw, idx)
);

export const DRAFT_CHARACTER_BY_ID: Record<string, DraftCharacter> = Object.fromEntries(
  DRAFT_CHARACTERS.map((c) => [c.id, c])
);

/**
 * Sincroniza o catálogo em memória com registros vindos do banco de dados / Painel Admin.
 */
export function applyCatalogOverrides(
  characters: CatalogCharacterRecord[],
  skills?: CatalogSkillRecord[]
): void {
  if (skills && skills.length > 0) {
    for (const sk of skills) {
      const def: HissatsuDefinition = {
        hissatsuId: sk.id,
        name: sk.name,
        category: sk.category,
        element: mapRawElement(sk.element, hashStr(sk.id)),
        tier: sk.tier,
        spiritCost: sk.spiritCost,
        staminaCost: sk.staminaCost,
        powerBonus: sk.powerBonus,
        cooldownTurns: sk.cooldownTurns,
        supportsChainShot: sk.category === 'CH' && (sk.tier === 'quick' || sk.tier === 'advanced'),
        description: sk.description,
      };
      DRAFT_HISSATSU_LIBRARY[sk.id] = def;
      HISSATSU_LIBRARY[sk.id] = def;
    }
  }

  if (characters.length === 0) return;

  const active = characters.filter((c) => c.isActive !== false);
  const rebuilt = active.map((c, idx) =>
    buildDraftCharacterFromRaw(
      {
        id: c.id,
        nome: c.name,
        tier: c.tier,
        posicoes: c.positions,
        times: c.teams,
        grupos: c.groups,
        habilidades: c.skills,
        stats: {
          chu: c.chu,
          dri: c.dri,
          def: c.def,
          pas: c.pas,
          vel: c.vel,
          fol: c.fol,
        },
        ovr: c.ovr,
        elemento: c.element,
        imageUrl: c.imageUrl,
        isActive: c.isActive,
      },
      idx
    )
  );

  DRAFT_CHARACTERS.splice(0, DRAFT_CHARACTERS.length, ...rebuilt);
  for (const key of Object.keys(DRAFT_CHARACTER_BY_ID)) {
    delete DRAFT_CHARACTER_BY_ID[key];
  }
  for (const char of rebuilt) {
    DRAFT_CHARACTER_BY_ID[char.id] = char;
  }
}

export function getFormationRoleQuotas(formation: FormationType): Record<PositionRole, number> {
  const slots = FORMATION_ANCHORS[formation];
  const quotas: Record<PositionRole, number> = { GK: 0, DF: 0, MF: 0, FW: 0 };
  for (const s of slots) {
    quotas[s.role] += 1;
  }
  return quotas;
}

// Ordem de escolha em formato serpente para 11v11 (22 escolhas)
// Turno 1: Home (1), Turno 2: Away (2), Turno 3: Home (2), ..., Turno final: Away (1)
export function getSnakeDraftOrder(totalPerTeam = 11): TeamSide[] {
  const order: TeamSide[] = [];
  let homeCount = 0;
  let awayCount = 0;
  let round = 0;
  while (homeCount < totalPerTeam || awayCount < totalPerTeam) {
    const first: TeamSide = round % 2 === 0 ? 'home' : 'away';
    const second: TeamSide = first === 'home' ? 'away' : 'home';
    if (first === 'home' && homeCount < totalPerTeam) {
      order.push('home');
      homeCount += 1;
    } else if (first === 'away' && awayCount < totalPerTeam) {
      order.push('away');
      awayCount += 1;
    }
    if (second === 'home' && homeCount < totalPerTeam) {
      order.push('home');
      homeCount += 1;
    } else if (second === 'away' && awayCount < totalPerTeam) {
      order.push('away');
      awayCount += 1;
    }
    round += 1;
  }
  return order;
}

// IA inteligente de Draft: respeita cotas da formação, prioriza Tier S/A e faz counter-pick elemental
export function pickAiDraftCharacter(
  available: DraftCharacter[],
  aiPicked: DraftCharacter[],
  userPicked: DraftCharacter[],
  formation: FormationType
): DraftCharacter | null {
  if (available.length === 0) return null;

  const quotas = getFormationRoleQuotas(formation);
  const current: Record<PositionRole, number> = { GK: 0, DF: 0, MF: 0, FW: 0 };
  for (const c of aiPicked) current[c.role] += 1;

  const neededRoles = (['GK', 'DF', 'MF', 'FW'] as PositionRole[]).filter(
    (r) => current[r] < quotas[r]
  );

  // Filtra apenas funções ainda necessárias (ou todas se por algum motivo já fechou)
  let pool = available.filter((c) => neededRoles.includes(c.role));
  if (pool.length === 0) pool = available;

  // Se faltam <= 2 escolhas e ainda não tem GK, força pegar GK agora!
  const remainingSlots = 11 - aiPicked.length;
  if (current.GK === 0 && remainingSlots <= 2) {
    const gks = pool.filter((c) => c.role === 'GK');
    if (gks.length > 0) pool = gks;
  }

  // Analisa elementos do rival para counter-pick
  const userGk = userPicked.find((c) => c.role === 'GK');
  const userFws = userPicked.filter((c) => c.role === 'FW');

  let best = pool[0]!;
  let bestScore = -Infinity;

  for (const c of pool) {
    let score = c.ovr * 1.4;
    if (c.tier === 'S') score += 14;
    else if (c.tier === 'A') score += 7;

    // Counter-pick: FW com vantagem elemental sobre o GK do usuário
    if (c.role === 'FW' && userGk && ELEMENT_BEATS[c.element] === userGk.element) {
      score += 10;
    }
    // Counter-pick: GK/DF com vantagem sobre atacantes do usuário
    if ((c.role === 'GK' || c.role === 'DF') && userFws.some((fw) => ELEMENT_BEATS[c.element] === fw.element)) {
      score += 8;
    }
    // Leve prioridade para garantir 1 GK bom até o pick 6
    if (c.role === 'GK' && current.GK === 0 && aiPicked.length >= 3) {
      score += 12;
    }

    if (score > bestScore) {
      bestScore = score;
      best = c;
    }
  }

  return best;
}

function toPlayerHissatsu(hissatsuId: string): PlayerHissatsu | null {
  const def = HISSATSU_LIBRARY[hissatsuId];
  if (!def) return null;
  return {
    hissatsuId: def.hissatsuId,
    name: def.name,
    category: def.category,
    element: def.element,
    tier: def.tier,
    spiritCost: def.spiritCost,
    staminaCost: def.staminaCost,
    partnerStaminaCost: def.partnerStaminaCost,
    powerBonus: def.powerBonus,
    cooldownTurns: def.cooldownTurns,
    remainingCooldown: 0,
    maxUsesPerMatch: def.maxUsesPerMatch,
    usesSpent: 0,
    supportsChainShot: def.supportsChainShot,
    requiresCoopPartner: def.requiresCoopPartner,
    isLobParabola: def.isLobParabola,
  };
}

export function instantiateDraftRoster(
  draftIds: string[],
  side: TeamSide,
  formation: FormationType
): PlayerUnit[] {
  const anchors = FORMATION_ANCHORS[formation];
  const picked = draftIds
    .map((id) => DRAFT_CHARACTER_BY_ID[id])
    .filter((c): c is DraftCharacter => Boolean(c));

  // Aloca os 11 titulares nos 11 slots da formação respeitando GK -> DF -> MF -> FW
  const unassigned = [...picked];
  const slotAssignments: Array<{ slotIndex: number; char: DraftCharacter; label: PositionLabel; role: PositionRole }> = [];

  // 1ª passada: casamento exato de função
  const emptySlots: typeof anchors = [];
  for (const anchor of anchors) {
    const idx = unassigned.findIndex((c) => c.role === anchor.role);
    if (idx >= 0) {
      const char = unassigned.splice(idx, 1)[0]!;
      slotAssignments.push({
        slotIndex: anchor.slotIndex,
        char,
        label: anchor.label,
        role: anchor.role,
      });
    } else {
      emptySlots.push(anchor);
    }
  }

  // 2ª passada: preenche eventuais sobras (se o usuário draftou fora da cota exata)
  for (const anchor of emptySlots) {
    const char = unassigned.shift() ?? DRAFT_CHARACTERS[anchor.slotIndex]!;
    slotAssignments.push({
      slotIndex: anchor.slotIndex,
      char,
      label: anchor.label,
      role: anchor.role,
    });
  }

  slotAssignments.sort((a, b) => a.slotIndex - b.slotIndex);

  // Capitão: jogador de maior OVR
  let captainSlot = 0;
  let bestOvr = -1;
  for (const s of slotAssignments) {
    if (s.char.ovr > bestOvr) {
      bestOvr = s.char.ovr;
      captainSlot = s.slotIndex;
    }
  }

  const hairIds = ['spiky', 'wavy', 'pomp', 'long', 'pony', 'flat'];

  const makeUnit = (
    char: DraftCharacter,
    slotIndex: number,
    role: PositionRole,
    label: PositionLabel,
    onBench: boolean,
    isCaptain: boolean
  ): PlayerUnit => {
    const seed = hashStr(char.id);
    const hissatsus = char.hissatsuIds
      .map(toPlayerHissatsu)
      .filter((h): h is PlayerHissatsu => Boolean(h));

    return {
      id: `${side}_draft_${char.id}`,
      catalogIndex: char.catalogIndex,
      templateId: `draft_${char.id}`,
      schoolId: side === 'home' ? 'estrela' : 'cascata',
      name: char.shortName,
      shortName: char.shortName.slice(0, 6).toUpperCase(),
      isCaptain,
      side,
      role,
      positionLabel: label,
      formationSlotIndex: onBench ? -1 : slotIndex,
      element: char.element,
      capCost: char.capCost,
      coord: null,
      onBench,
      stamina: 8,
      maxStamina: 8,
      stats: { ...char.stats },
      passiveId: char.tier === 'S' ? 'protagonist_aura' : 'team_player',
      hissatsus,
      statusEffects: [],
      spentStaminaLastTurn: false,
      visualProfile: {
        bodyId: role === 'GK' ? 'robust_gk' : 'standard',
        hairId: hairIds[seed % hairIds.length]!,
        accessoryId: isCaptain ? 'headband' : undefined,
        portraitId: `draft_${char.id}`,
        paletteIndices: {
          skin: seed % 5,
          hair: (seed >> 3) % 12,
          accent: (seed >> 6) % 5,
        },
      },
    };
  };

  const starters = slotAssignments.map((s) =>
    makeUnit(s.char, s.slotIndex, s.role, s.label, false, s.slotIndex === captainSlot)
  );

  // 3 reservas automáticos do pool restante (1 DF, 1 MF, 1 FW)
  const usedIds = new Set(picked.map((c) => c.id));
  const benchRoles: PositionRole[] = ['DF', 'MF', 'FW'];
  const bench: PlayerUnit[] = [];
  for (const r of benchRoles) {
    const sub =
      DRAFT_CHARACTERS.find((c) => !usedIds.has(c.id) && c.role === r && c.tier === 'B') ??
      DRAFT_CHARACTERS.find((c) => !usedIds.has(c.id) && c.role === r);
    if (sub) {
      usedIds.add(sub.id);
      bench.push(makeUnit(sub, -1, sub.role, sub.positionLabel, true, false));
    }
  }

  return [...starters, ...bench];
}
