import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DRAFT_CHARACTER_BY_ID,
  DRAFT_HISSATSU_LIBRARY,
  computeCharacterOvr,
  parseSuperOnzeMarkdown,
  type CatalogCharacterRecord,
  type CatalogSkillRecord,
  type ElementType,
  type HissatsuCategory,
} from '@raio-tatico/shared-engine';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export function resolveBundledMarkdownPath(): string | null {
  const candidates = [
    process.env.SUPER_ONZE_MD_PATH,
    path.resolve(__dirname, '../../../../docs/lista_completa_de_personagens_de_super_onze.md'),
    path.resolve(process.cwd(), 'docs/lista_completa_de_personagens_de_super_onze.md'),
    path.resolve(process.cwd(), '../../docs/lista_completa_de_personagens_de_super_onze.md'),
  ].filter((p): p is string => Boolean(p));

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return null;
}

function makeShortName(fullName: string): string {
  const clean = fullName.replace(/\s*\([^)]*\)/g, '').trim();
  const parts = clean.split(/\s+/);
  if (parts.length <= 1) return clean.slice(0, 12);
  return parts[parts.length - 1]!.slice(0, 12);
}

function inferSkillCategory(tipos: string[], id: string): HissatsuCategory {
  const existing = DRAFT_HISSATSU_LIBRARY[id];
  if (existing) return existing.category;
  const joined = tipos.join(' ').toLowerCase();
  if (joined.includes('ofensiv')) return 'CH';
  if (joined.includes('drible')) return 'DR';
  if (joined.includes('passe') || joined.includes('tática') || joined.includes('tatica')) return 'UTIL';
  if (joined.includes('defensiv')) return 'BL';
  return 'CH';
}

function inferPhase(category: HissatsuCategory): string {
  if (category === 'CH') return 'finalizacao';
  if (category === 'DR') return 'drible';
  if (category === 'UTIL') return 'passe';
  return 'defesa';
}

function inferElementFromSkill(id: string): string {
  const existing = DRAFT_HISSATSU_LIBRARY[id];
  if (existing) {
    if (existing.element === 'fire') return 'Fogo';
    if (existing.element === 'wind') return 'Vento';
    if (existing.element === 'wood') return 'Bosque';
    if (existing.element === 'earth') return 'Terra';
  }
  return 'Neutro';
}

function inferCharacterElement(id: string): ElementType {
  const existing = DRAFT_CHARACTER_BY_ID[id];
  if (existing) return existing.element;
  return 'fire';
}

export function buildCatalogFromMarkdown(markdown: string): {
  characters: CatalogCharacterRecord[];
  skills: CatalogSkillRecord[];
} {
  const parsed = parseSuperOnzeMarkdown(markdown);
  const now = new Date().toISOString();

  const skills: CatalogSkillRecord[] = parsed.skills.map((sk) => {
    const existing = DRAFT_HISSATSU_LIBRARY[sk.id];
    const category = inferSkillCategory(sk.tipos, sk.id);
    const tier = existing?.tier ?? 'quick';
    const powerBonus = existing?.powerBonus ?? 24;
    const spiritCost = existing?.spiritCost ?? 8;
    const staminaCost = existing?.staminaCost ?? 1;
    const cooldownTurns = existing?.cooldownTurns ?? 1;
    const element = inferElementFromSkill(sk.id);

    return {
      id: sk.id,
      name: sk.nome,
      types: sk.tipos,
      element,
      category,
      tier,
      spiritCost,
      staminaCost,
      powerBonus,
      cooldownTurns,
      phase: inferPhase(category),
      effect: {},
      description:
        existing?.description ??
        `${sk.tipos.join(' / ')} · Elemento ${element} · Poder +${powerBonus} (Espírito ${spiritCost}).`,
      createdAt: now,
      updatedAt: now,
    };
  });

  const characters: CatalogCharacterRecord[] = parsed.characters.map((ch) => ({
    id: ch.id,
    name: ch.nome,
    shortName: makeShortName(ch.nome),
    tier: ch.tier,
    positions: ch.posicoes,
    teams: ch.times,
    groups: ch.grupos,
    element: inferCharacterElement(ch.id),
    chu: ch.stats.chu,
    dri: ch.stats.dri,
    def: ch.stats.def,
    pas: ch.stats.pas,
    vel: ch.stats.vel,
    fol: ch.stats.fol,
    ovr: computeCharacterOvr(ch.posicoes, ch.stats),
    skills: ch.habilidades,
    imageUrl: null,
    isActive: true,
    createdAt: now,
    updatedAt: now,
  }));

  return { characters, skills };
}

export function loadDefaultSeedCatalog(): {
  characters: CatalogCharacterRecord[];
  skills: CatalogSkillRecord[];
  sourcePath: string | null;
} {
  const mdPath = resolveBundledMarkdownPath();
  if (mdPath) {
    const markdown = fs.readFileSync(mdPath, 'utf8');
    const built = buildCatalogFromMarkdown(markdown);
    return { ...built, sourcePath: mdPath };
  }

  // Fallback seguro caso o .md não esteja presente no container
  const now = new Date().toISOString();
  const characters: CatalogCharacterRecord[] = Object.values(DRAFT_CHARACTER_BY_ID).map((c) => ({
    id: c.id,
    name: c.name,
    shortName: c.shortName,
    tier: c.tier,
    positions: [c.rawPosition],
    teams: c.teams,
    groups: c.groups.length > 0 ? c.groups : [c.groupLabel],
    element: c.element,
    chu: c.stats.chu,
    dri: c.stats.dri,
    def: c.stats.def,
    pas: c.stats.pas,
    vel: c.vel,
    fol: c.fol,
    ovr: c.ovr,
    skills: c.hissatsuIds,
    imageUrl: c.imageUrl ?? null,
    isActive: c.isActive ?? true,
    createdAt: now,
    updatedAt: now,
  }));

  const skills: CatalogSkillRecord[] = Object.values(DRAFT_HISSATSU_LIBRARY).map((s) => ({
    id: s.hissatsuId,
    name: s.name,
    types: [s.category === 'CH' ? 'Ofensiva' : s.category === 'DR' ? 'Drible' : s.category === 'UTIL' ? 'Passe' : 'Defensiva'],
    element: s.element,
    category: s.category,
    tier: s.tier,
    spiritCost: s.spiritCost,
    staminaCost: s.staminaCost,
    powerBonus: s.powerBonus,
    cooldownTurns: s.cooldownTurns,
    phase: inferPhase(s.category),
    effect: {},
    description: s.description,
    createdAt: now,
    updatedAt: now,
  }));

  return { characters, skills, sourcePath: null };
}
