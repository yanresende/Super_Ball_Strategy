export type SuperOnzeTier = 'S' | 'A' | 'B' | 'C';

export interface SuperOnzeStats {
  chu: number;
  dri: number;
  def: number;
  pas: number;
  vel: number;
  fol: number;
}

export interface ParsedSkillRecord {
  id: string;
  nome: string;
  tipos: string[];
  usadaPor: string[];
}

export interface ParsedCharacterRecord {
  id: string;
  nome: string;
  tier: SuperOnzeTier;
  posicoes: string[];
  times: string[];
  grupos: string[];
  stats: SuperOnzeStats;
  ovr: number;
  habilidades: string[];
}

export interface ParsedSuperOnzeCatalog {
  characters: ParsedCharacterRecord[];
  skills: ParsedSkillRecord[];
}

export function slugifySuperOnze(text: string): string {
  return text
    .replace(/\s*\/\s*Aphrodi\b/gi, '')
    .replace(/\s*\([^)]*\)/g, '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/º/g, 'o')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function slugifySkillName(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/º/g, 'o')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function cleanCell(cell: string): string {
  return cell.replace(/\*\*/g, '').trim();
}

function normalizeCharacterName(raw: string): string {
  return cleanCell(raw)
    .replace(/\s*\(C\)\s*$/i, '')
    .replace(/\s*\/\s*Aphrodi\b/i, ' (Aphrodi)')
    .trim();
}

function normalizeTier(raw: string): SuperOnzeTier {
  const t = cleanCell(raw).toUpperCase();
  if (t === 'S' || t === 'A' || t === 'B' || t === 'C') return t;
  return 'B';
}

function parseStat(raw: string): number {
  const n = Number.parseInt(cleanCell(raw), 10);
  if (!Number.isFinite(n)) return 65;
  return Math.max(1, Math.min(100, n));
}

export function computeCharacterOvr(positions: string[], stats: SuperOnzeStats): number {
  const joined = positions.join(' ').toLowerCase();
  if (joined.includes('goleiro')) {
    return Math.round(stats.def * 0.58 + stats.fol * 0.16 + stats.pas * 0.14 + stats.vel * 0.12);
  }
  if (joined.includes('atacante') || joined.includes('ponta')) {
    return Math.round(stats.chu * 0.40 + stats.dri * 0.26 + stats.vel * 0.20 + stats.pas * 0.14);
  }
  if (joined.includes('zagueiro') || joined.includes('defensor') || joined.includes('lateral')) {
    return Math.round(stats.def * 0.44 + stats.vel * 0.20 + stats.fol * 0.18 + stats.pas * 0.18);
  }
  return Math.round(stats.pas * 0.34 + stats.dri * 0.28 + stats.vel * 0.16 + stats.def * 0.12 + stats.chu * 0.10);
}

function addUnique(list: string[], value: string) {
  const v = value.trim();
  if (v && !list.includes(v)) {
    list.push(v);
  }
}

function parseSkillsCell(cell: string): Array<{ id: string; nome: string; tipos: string[] }> {
  const parts = cleanCell(cell)
    .split('•')
    .map((s) => s.trim())
    .filter(Boolean);

  const out: Array<{ id: string; nome: string; tipos: string[] }> = [];
  for (const part of parts) {
    const match = part.match(/^(.+?)\s*\(([^)]+)\)\s*$/);
    const nome = (match ? match[1] : part)!.trim();
    const tiposRaw = match ? match[2]! : 'Ofensiva';
    const tipos = tiposRaw
      .split('/')
      .map((t) => t.trim())
      .filter(Boolean);
    const id = slugifySkillName(nome);
    if (!id) continue;
    out.push({ id, nome, tipos });
  }
  return out;
}

/**
 * Faz o parse completo do arquivo markdown `lista_completa_de_personagens_de_super_onze.md`,
 * preservando Tiers S/A/B/C, atributos CHU/DRI/DEF/PAS/VEL/FOL, times, grupos e habilidades.
 */
export function parseSuperOnzeMarkdown(markdown: string): ParsedSuperOnzeCatalog {
  const lines = markdown.split(/\r?\n/);
  let currentH2 = '';
  let currentH3 = '';
  let headerCols: string[] = [];

  const charMap = new Map<string, ParsedCharacterRecord>();
  const skillMap = new Map<string, ParsedSkillRecord>();

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (line.startsWith('## ')) {
      currentH2 = line.replace(/^##\s+\d+\.\s*/, '').replace(/^##\s+/, '').trim();
      currentH3 = '';
      headerCols = [];
      continue;
    }
    if (line.startsWith('### ')) {
      currentH3 = line.replace(/^###\s+[\d.]+\s*/, '').replace(/^###\s+/, '').trim();
      headerCols = [];
      continue;
    }

    if (!line.startsWith('|')) {
      continue;
    }

    const cells = line
      .split('|')
      .slice(1, -1)
      .map((c) => c.trim());

    if (cells.length < 9) continue;

    // Linha separadora | :--- | :---: | ...
    if (cells.every((c) => /^:?-+:?$/.test(c))) {
      continue;
    }

    // Linha de cabeçalho
    if (cleanCell(cells[0]!).toLowerCase() === 'personagem') {
      headerCols = cells.map((c) => cleanCell(c).toLowerCase());
      continue;
    }

    if (headerCols.length === 0) continue;

    const hasTeamCol = headerCols[1] === 'time' || headerCols[1] === 'seleção' || headerCols[1] === 'selecao';
    const idxOffset = hasTeamCol ? 1 : 0;

    if (cells.length < 10 + idxOffset) continue;

    const rawName = cells[0]!;
    const displayName = normalizeCharacterName(rawName);
    const id = slugifySuperOnze(displayName);
    if (!id) continue;

    const teamCell = hasTeamCol ? cleanCell(cells[1]!) : '';
    const positionCell = cleanCell(cells[1 + idxOffset]!);
    const tier = normalizeTier(cells[2 + idxOffset]!);
    const stats: SuperOnzeStats = {
      chu: parseStat(cells[3 + idxOffset]!),
      dri: parseStat(cells[4 + idxOffset]!),
      def: parseStat(cells[5 + idxOffset]!),
      pas: parseStat(cells[6 + idxOffset]!),
      vel: parseStat(cells[7 + idxOffset]!),
      fol: parseStat(cells[8 + idxOffset]!),
    };
    const skillsCell = cells[9 + idxOffset]!;
    const parsedSkills = parseSkillsCell(skillsCell);
    const groupName = currentH3 || currentH2 || 'Super Onze';

    let existing = charMap.get(id);
    if (!existing) {
      existing = {
        id,
        nome: displayName,
        tier,
        posicoes: [],
        times: [],
        grupos: [],
        stats,
        ovr: computeCharacterOvr([positionCell], stats),
        habilidades: [],
      };
      charMap.set(id, existing);
    }

    addUnique(existing.posicoes, positionCell);
    if (teamCell) {
      addUnique(existing.times, teamCell);
    }
    addUnique(existing.grupos, groupName);

    for (const sk of parsedSkills) {
      addUnique(existing.habilidades, sk.id);
      let skillRec = skillMap.get(sk.id);
      if (!skillRec) {
        skillRec = {
          id: sk.id,
          nome: sk.nome,
          tipos: [...sk.tipos],
          usadaPor: [],
        };
        skillMap.set(sk.id, skillRec);
      } else {
        for (const t of sk.tipos) addUnique(skillRec.tipos, t);
      }
      addUnique(skillRec.usadaPor, id);
    }
  }

  return {
    characters: Array.from(charMap.values()),
    skills: Array.from(skillMap.values()),
  };
}
