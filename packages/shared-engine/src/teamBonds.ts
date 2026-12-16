import type { DraftCharacter } from './draftCatalog';
import type { PlayerUnit, SchoolId } from './types';

export type FlyArchetype = 'power' | 'quick' | 'block' | 'receive';

export interface FlyArchetypeMeta {
  id: FlyArchetype;
  name: string;
  shortName: string;
  icon: string;
  color: string;
  strongAgainst: FlyArchetype;
  weakAgainst: FlyArchetype;
  summary: string;
}

export const FLY_ARCHETYPE_META: Record<FlyArchetype, FlyArchetypeMeta> = {
  power: {
    id: 'power',
    name: 'Chute Pesado',
    shortName: 'POWER',
    icon: '🔥',
    color: '#ff5c4d',
    strongAgainst: 'receive',
    weakAgainst: 'block',
    summary: 'Força bruta e finalização de longe. Esmaga Controle/Tática.',
  },
  quick: {
    id: 'quick',
    name: 'Ataque Veloz',
    shortName: 'QUICK',
    icon: '⚡',
    color: '#38bdf8',
    strongAgainst: 'block',
    weakAgainst: 'receive',
    summary: 'Drible, velocidade e tabela rápida. Fura Muralhas.',
  },
  block: {
    id: 'block',
    name: 'Muralha',
    shortName: 'BLOCK',
    icon: '🛡️',
    color: '#a78bfa',
    strongAgainst: 'power',
    weakAgainst: 'quick',
    summary: 'Defesa física e bloqueio de chutes. Neutraliza Chute Pesado.',
  },
  receive: {
    id: 'receive',
    name: 'Controle / Tática',
    shortName: 'RECEIVE',
    icon: '🎯',
    color: '#34d399',
    strongAgainst: 'quick',
    weakAgainst: 'power',
    summary: 'Passe, visão e interceptação. Trava Ataque Veloz.',
  },
};

export const ARCHETYPE_COUNTER_BONUS = 0.2;

const CANONICAL_ARCHETYPE_BY_ID: Record<string, FlyArchetype> = {
  // Power
  'shuuya-gouenji': 'power',
  'hiroto-kiyama': 'power',
  'edgar-partinus': 'power',
  'mac-roniejo': 'power',
  'roniejo': 'power',
  'ryuugo-someoka': 'power',
  'haruya-nagumo': 'power',
  'dylan-keith': 'power',
  'paolo-bianchi': 'power',
  'fideo-ardena': 'power',
  // Quick
  'shirou-fubuki': 'quick',
  'ichirouta-kazemaru': 'quick',
  'toramaru-utsunomiya': 'quick',
  'afuro-terumi': 'quick',
  'fuusuke-suzuno': 'quick',
  'ryuuji-midorikawa': 'quick',
  'jirou-sakuma': 'quick',
  // Block
  'mamoru-endou': 'block',
  'heigorou-kabeyama': 'block',
  'koujirou-genda': 'block',
  'roccoco-urupa': 'block',
  'hector-helio': 'block',
  'teres-tolue': 'block',
  'seiya-tobitaka': 'block',
  'yuuki-tachimukai': 'block',
  'jousuke-tsunami': 'block',
  // Receive
  'yuuto-kidou': 'receive',
  'akio-fudou': 'receive',
  'kazuya-ichinose': 'receive',
  'hidetoshi-nakata': 'receive',
  'mark-kruger': 'receive',
  'osamu-saginuma': 'receive',
};

function normalizeKey(value: string): string {
  return (value || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

export function getArchetypeFromProfile(input: {
  templateId?: string;
  id?: string;
  role: 'GK' | 'DF' | 'MF' | 'FW';
  stats: { chu: number; dri: number; pas: number; def: number; gol: number; mov?: number };
}): FlyArchetype {
  const key = normalizeKey(input.templateId || input.id || '');
  if (key && CANONICAL_ARCHETYPE_BY_ID[key]) {
    return CANONICAL_ARCHETYPE_BY_ID[key]!;
  }
  if (input.role === 'GK') return 'block';
  const { chu, dri, pas, def } = input.stats;
  if (input.role === 'FW') {
    return dri > chu + 6 ? 'quick' : 'power';
  }
  if (input.role === 'DF') {
    return pas > def + 8 ? 'receive' : 'block';
  }
  // MF
  if (pas >= dri && pas >= chu && pas >= def) return 'receive';
  if (dri >= chu && dri >= def) return 'quick';
  if (chu >= def) return 'power';
  return 'block';
}

export function getTeamArchetype(
  starters: Array<{
    templateId?: string;
    id?: string;
    role: 'GK' | 'DF' | 'MF' | 'FW';
    isCaptain?: boolean;
    stats: { chu: number; dri: number; pas: number; def: number; gol: number; mov?: number };
  }>
): FlyArchetype {
  const scores: Record<FlyArchetype, number> = {
    power: 0,
    quick: 0,
    block: 0,
    receive: 0,
  };
  for (const unit of starters) {
    const arch = getArchetypeFromProfile(unit);
    // Capitão / Armador (MEI) tem peso dobrado (equivalente ao Setter de Haikyu!!)
    const weight = unit.isCaptain ? 2.5 : unit.role === 'MF' ? 1.5 : 1;
    scores[arch] += weight;
  }
  let best: FlyArchetype = 'power';
  let bestVal = -1;
  for (const k of ['power', 'quick', 'block', 'receive'] as FlyArchetype[]) {
    if (scores[k] > bestVal) {
      bestVal = scores[k];
      best = k;
    }
  }
  return best;
}

export function getArchetypeMultiplier(attacker: FlyArchetype, defender: FlyArchetype): number {
  const meta = FLY_ARCHETYPE_META[attacker];
  if (meta.strongAgainst === defender) return 1 + ARCHETYPE_COUNTER_BONUS;
  if (meta.weakAgainst === defender) return 1 - 0.12;
  return 1;
}

export interface BondModifiers {
  staminaDrainMult: number;
  moraleGainMult: number;
  passTacticBonus: number;
  firstHalfOffenseBonus: number;
  interceptCounterBonus: number;
  underdogDuelBonus: number;
  gouenjiKidouShotBonus: number;
  gouenjiFubukiShotBonus: number;
  kidouSakumaCritBonus: number;
  endouKabeyamaDefenseBonus: number;
  nagumoSuzunoStreakBonus: number;
}

export interface ActiveTeamBond {
  id: string;
  kind: 'school' | 'duo';
  name: string;
  tag: string;
  icon: string;
  color: string;
  description: string;
  memberNames: string[];
}

export interface TeamBondSummary {
  bonds: ActiveTeamBond[];
  modifiers: BondModifiers;
}

export interface BondMemberInput {
  id: string;
  name: string;
  teams?: string[];
  groups?: string[];
  schoolId?: SchoolId;
}

export function defaultBondModifiers(): BondModifiers {
  return {
    staminaDrainMult: 1,
    moraleGainMult: 1,
    passTacticBonus: 0,
    firstHalfOffenseBonus: 0,
    interceptCounterBonus: 0,
    underdogDuelBonus: 0,
    gouenjiKidouShotBonus: 0,
    gouenjiFubukiShotBonus: 0,
    kidouSakumaCritBonus: 0,
    endouKabeyamaDefenseBonus: 0,
    nagumoSuzunoStreakBonus: 0,
  };
}

function matchesText(member: BondMemberInput, needles: string[]): boolean {
  const hay = normalizeKey(
    [member.id, member.name, ...(member.teams ?? []), ...(member.groups ?? [])].join(' ')
  );
  return needles.some((n) => hay.includes(n));
}

function hasMember(members: BondMemberInput[], needles: string[]): BondMemberInput | undefined {
  return members.find((m) => {
    const hay = normalizeKey(`${m.id} ${m.name}`);
    return needles.some((n) => hay.includes(n));
  });
}

export function computeTeamBonds(members: BondMemberInput[]): TeamBondSummary {
  const bonds: ActiveTeamBond[] = [];
  const mod = defaultBondModifiers();

  // 1. Vínculos de Escola (3+ atletas do mesmo time/arco)
  const schoolRules: Array<{
    id: string;
    name: string;
    tag: string;
    icon: string;
    color: string;
    description: string;
    needles: string[];
    schoolFallback?: SchoolId;
    apply: () => void;
  }> = [
    {
      id: 'school_raimon',
      name: 'Escola Raimon',
      tag: 'ESCOLA 3+',
      icon: '⚡',
      color: '#facc15',
      description: '-15% gasto de Fôlego e +15% geração de Moral.',
      needles: ['raimon', 'caravana relampago', 'inazuma japao', 'inazuma japan'],
      schoolFallback: 'estrela',
      apply: () => {
        mod.staminaDrainMult *= 0.85;
        mod.moraleGainMult *= 1.15;
      },
    },
    {
      id: 'school_imperial',
      name: 'Instituto Imperial',
      tag: 'ESCOLA 3+',
      icon: '🦅',
      color: '#38bdf8',
      description: '+12% poder em passes e habilidades táticas.',
      needles: ['instituto imperial', 'teikoku', 'imperial'],
      schoolFallback: 'cascata',
      apply: () => {
        mod.passTacticBonus += 0.12;
      },
    },
    {
      id: 'school_zeus',
      name: 'Colégio Zeus',
      tag: 'ESCOLA 3+',
      icon: '🏛️',
      color: '#f59e0b',
      description: '+15% poder em chutes e dribles no 1º tempo.',
      needles: ['zeus', 'olimp'],
      schoolFallback: 'trovao',
      apply: () => {
        mod.firstHalfOffenseBonus += 0.15;
      },
    },
    {
      id: 'school_orpheus',
      name: 'Orpheus',
      tag: 'ESCOLA 3+',
      icon: '🎻',
      color: '#34d399',
      description: '+15% bônus em interceptação e contra-ataque.',
      needles: ['orpheus', 'italia'],
      schoolFallback: 'pico_branco',
      apply: () => {
        mod.interceptCounterBonus += 0.15;
      },
    },
    {
      id: 'school_little_giants',
      name: 'Pequenos Gigantes',
      tag: 'ESCOLA 3+',
      icon: '🦁',
      color: '#fb7185',
      description: '+12% em todos os duelos quando perdendo ou empatado.',
      needles: ['pequenos gigantes', 'little gigant', 'costail', 'cotarl'],
      apply: () => {
        mod.underdogDuelBonus += 0.12;
      },
    },
  ];

  for (const rule of schoolRules) {
    const matched = members.filter(
      (m) =>
        matchesText(m, rule.needles) ||
        (rule.schoolFallback && m.schoolId === rule.schoolFallback && !m.teams?.length && !m.groups?.length)
    );
    if (matched.length >= 3) {
      rule.apply();
      bonds.push({
        id: rule.id,
        kind: 'school',
        name: `${rule.name} (${matched.length})`,
        tag: rule.tag,
        icon: rule.icon,
        color: rule.color,
        description: rule.description,
        memberNames: matched.slice(0, 5).map((m) => m.name),
      });
    }
  }

  // 2. Vínculos de Dupla Canônica
  const gouenji = hasMember(members, ['gouenji', 'axel']);
  const kidou = hasMember(members, ['kidou', 'jude']);
  const fubuki = hasMember(members, ['fubuki', 'shawn']);
  const sakuma = hasMember(members, ['sakuma', 'david samford']);
  const endou = hasMember(members, ['endou', 'satoru', 'mark evans']);
  const kabeyama = hasMember(members, ['kabeyama', 'jack wallside']);
  const nagumo = hasMember(members, ['nagumo', 'burn', 'torch']);
  const suzuno = hasMember(members, ['suzuno', 'gazel', 'bryce']);

  if (gouenji && kidou) {
    mod.gouenjiKidouShotBonus += 0.15;
    bonds.push({
      id: 'duo_trovao_relampago',
      kind: 'duo',
      name: 'Trovão Relâmpago',
      tag: 'DUPLA',
      icon: '⚡🔥',
      color: '#fbbf24',
      description: 'Gouenji + Kidou: +15% poder quando Kidou arma para Gouenji chutar.',
      memberNames: [gouenji.name, kidou.name],
    });
  }

  if (gouenji && fubuki) {
    mod.gouenjiFubukiShotBonus += 0.18;
    bonds.push({
      id: 'duo_fogo_cruzado',
      kind: 'duo',
      name: 'Fogo Cruzado',
      tag: 'DUPLA',
      icon: '🔥❄️',
      color: '#f97316',
      description: 'Gouenji + Fubuki: +18% poder de chute em dupla.',
      memberNames: [gouenji.name, fubuki.name],
    });
  }

  if (kidou && sakuma) {
    mod.kidouSakumaCritBonus += 0.15;
    bonds.push({
      id: 'duo_pinguim_imperial',
      kind: 'duo',
      name: 'Pinguim Imperial',
      tag: 'DUPLA',
      icon: '🐧',
      color: '#60a5fa',
      description: 'Kidou + Sakuma: +15% taxa de Crítico em jogadas ofensivas.',
      memberNames: [kidou.name, sakuma.name],
    });
  }

  if (endou && kabeyama) {
    mod.endouKabeyamaDefenseBonus += 0.15;
    bonds.push({
      id: 'duo_muralha_raimon',
      kind: 'duo',
      name: 'Muralha da Raimon',
      tag: 'DUPLA',
      icon: '🛡️',
      color: '#a78bfa',
      description: 'Endou + Kabeyama: +15% defesa contra chutes pesados.',
      memberNames: [endou.name, kabeyama.name],
    });
  }

  if (nagumo && suzuno) {
    mod.nagumoSuzunoStreakBonus += 0.16;
    bonds.push({
      id: 'duo_caos_fogo_gelo',
      kind: 'duo',
      name: 'Caos de Fogo e Gelo',
      tag: 'DUPLA',
      icon: '☄️❄️',
      color: '#ec4899',
      description: 'Nagumo + Suzuno: +16% poder em ataques consecutivos.',
      memberNames: [nagumo.name, suzuno.name],
    });
  }

  return { bonds, modifiers: mod };
}

export function computeDraftTeamBonds(chars: DraftCharacter[]): TeamBondSummary {
  return computeTeamBonds(
    chars.map((c) => ({
      id: c.id,
      name: c.name,
      teams: c.teams,
      groups: c.groups,
    }))
  );
}

export function computeMatchUnitBonds(
  units: PlayerUnit[],
  draftLookup?: Map<string, DraftCharacter>
): TeamBondSummary {
  return computeTeamBonds(
    units.map((u) => {
      const dc = draftLookup?.get(u.templateId);
      return {
        id: u.templateId || u.id,
        name: u.name,
        teams: dc?.teams,
        groups: dc?.groups,
        schoolId: u.schoolId,
      };
    })
  );
}
