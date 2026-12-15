import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import {
  computeCharacterOvr,
  slugifySkillName,
  slugifySuperOnze,
  type CatalogCharacterRecord,
  type CatalogSkillRecord,
  type DraftTier,
  type ElementType,
  type HissatsuCategory,
  type HissatsuDefinition,
} from '@raio-tatico/shared-engine';
import { buildCatalogFromMarkdown, loadDefaultSeedCatalog } from './seedBuilder';

const { Pool } = pg;
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export interface AuditLogRecord {
  id: number;
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
  createdAt: string;
}

export interface StoreHealthInfo {
  driver: 'postgres' | 'local-json';
  connected: boolean;
  charactersCount: number;
  activeCharactersCount: number;
  skillsCount: number;
  tierCounts: Record<DraftTier, number>;
}

export interface ImportResult {
  charactersUpserted: number;
  skillsUpserted: number;
  source: string;
}

export interface CatalogStore {
  readonly driver: 'postgres' | 'local-json';
  init(): Promise<void>;
  getHealth(): Promise<StoreHealthInfo>;
  listCharacters(opts?: { includeInactive?: boolean }): Promise<CatalogCharacterRecord[]>;
  getCharacter(id: string): Promise<CatalogCharacterRecord | null>;
  upsertCharacter(input: Partial<CatalogCharacterRecord> & { name: string }): Promise<CatalogCharacterRecord>;
  deleteCharacter(id: string): Promise<boolean>;
  listSkills(): Promise<CatalogSkillRecord[]>;
  getSkill(id: string): Promise<CatalogSkillRecord | null>;
  upsertSkill(input: Partial<CatalogSkillRecord> & { name: string }): Promise<CatalogSkillRecord>;
  deleteSkill(id: string): Promise<boolean>;
  importFromMarkdown(markdown?: string, opts?: { replaceAll?: boolean }): Promise<ImportResult>;
  listAuditLogs(limit?: number): Promise<AuditLogRecord[]>;
  close(): Promise<void>;
}

function clampStat(val: unknown, fallback = 70): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(1, Math.min(100, Math.round(n)));
}

function normalizeTier(val: unknown): DraftTier {
  const s = String(val ?? 'B').toUpperCase();
  if (s === 'S' || s === 'A' || s === 'B' || s === 'C') return s;
  return 'B';
}

function normalizeElement(val: unknown): ElementType {
  const s = String(val ?? 'fire').toLowerCase();
  if (s === 'fire' || s === 'wind' || s === 'wood' || s === 'earth') return s;
  return 'fire';
}

function normalizeCategory(val: unknown): HissatsuCategory {
  const s = String(val ?? 'CH').toUpperCase();
  if (s === 'CH' || s === 'DR' || s === 'BL' || s === 'GK' || s === 'UTIL') return s;
  return 'CH';
}

function normalizeSkillTier(val: unknown): HissatsuDefinition['tier'] {
  const s = String(val ?? 'quick').toLowerCase();
  if (s === 'quick' || s === 'advanced' || s === 'ultimate') return s;
  return 'quick';
}

function normalizeStringArray(val: unknown): string[] {
  if (Array.isArray(val)) {
    return val.map((v) => String(v).trim()).filter(Boolean);
  }
  if (typeof val === 'string') {
    return val
      .split(',')
      .map((v) => v.trim())
      .filter(Boolean);
  }
  return [];
}

function makeShortName(name: string, provided?: string): string {
  if (provided && provided.trim()) return provided.trim().slice(0, 16);
  const clean = name.replace(/\s*\([^)]*\)/g, '').trim();
  const parts = clean.split(/\s+/);
  if (parts.length <= 1) return clean.slice(0, 12);
  return parts[parts.length - 1]!.slice(0, 12);
}

function normalizeCharacterInput(
  input: Partial<CatalogCharacterRecord> & { name: string },
  existing?: CatalogCharacterRecord | null
): CatalogCharacterRecord {
  const now = new Date().toISOString();
  const name = input.name.trim();
  const id = (input.id?.trim() || existing?.id || slugifySuperOnze(name))!;
  const positions = normalizeStringArray(input.positions ?? existing?.positions ?? ['Meio-campo']);
  if (positions.length === 0) positions.push('Meio-campo');

  const chu = clampStat(input.chu ?? existing?.chu, 70);
  const dri = clampStat(input.dri ?? existing?.dri, 70);
  const def = clampStat(input.def ?? existing?.def, 70);
  const pas = clampStat(input.pas ?? existing?.pas, 70);
  const vel = clampStat(input.vel ?? existing?.vel, 70);
  const fol = clampStat(input.fol ?? existing?.fol, 75);
  const ovr = computeCharacterOvr(positions, { chu, dri, def, pas, vel, fol });

  return {
    id,
    name,
    shortName: makeShortName(name, input.shortName ?? existing?.shortName),
    tier: normalizeTier(input.tier ?? existing?.tier),
    positions,
    teams: normalizeStringArray(input.teams ?? existing?.teams ?? []),
    groups: normalizeStringArray(input.groups ?? existing?.groups ?? ['Liga Estelar']),
    element: normalizeElement(input.element ?? existing?.element),
    chu,
    dri,
    def,
    pas,
    vel,
    fol,
    ovr,
    skills: normalizeStringArray(input.skills ?? existing?.skills ?? []),
    imageUrl: input.imageUrl !== undefined ? (input.imageUrl || null) : (existing?.imageUrl ?? null),
    isActive: input.isActive !== undefined ? Boolean(input.isActive) : (existing?.isActive ?? true),
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };
}

function normalizeSkillInput(
  input: Partial<CatalogSkillRecord> & { name: string },
  existing?: CatalogSkillRecord | null
): CatalogSkillRecord {
  const now = new Date().toISOString();
  const name = input.name.trim();
  const id = (input.id?.trim() || existing?.id || slugifySkillName(name))!;
  const types = normalizeStringArray(input.types ?? existing?.types ?? ['Ofensiva']);
  if (types.length === 0) types.push('Ofensiva');
  const category = normalizeCategory(input.category ?? existing?.category);
  const tier = normalizeSkillTier(input.tier ?? existing?.tier);
  const spiritCost = Math.max(0, Math.min(40, Math.round(Number(input.spiritCost ?? existing?.spiritCost ?? 8))));
  const staminaCost = Math.max(0, Math.min(10, Math.round(Number(input.staminaCost ?? existing?.staminaCost ?? 1))));
  const powerBonus = Math.max(0, Math.min(120, Math.round(Number(input.powerBonus ?? existing?.powerBonus ?? 24))));
  const cooldownTurns = Math.max(0, Math.min(5, Math.round(Number(input.cooldownTurns ?? existing?.cooldownTurns ?? 1))));
  const element = String(input.element ?? existing?.element ?? 'Neutro').trim() || 'Neutro';
  const phase = String(input.phase ?? existing?.phase ?? (category === 'CH' ? 'finalizacao' : category === 'DR' ? 'drible' : category === 'UTIL' ? 'passe' : 'defesa'));
  const description =
    String(input.description ?? existing?.description ?? '').trim() ||
    `${types.join(' / ')} · Elemento ${element} · Poder +${powerBonus} (Espírito ${spiritCost}).`;

  return {
    id,
    name,
    types,
    element,
    category,
    tier,
    spiritCost,
    staminaCost,
    powerBonus,
    cooldownTurns,
    phase,
    effect: input.effect ?? existing?.effect ?? {},
    description,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };
}

function computeTierCounts(chars: CatalogCharacterRecord[]): Record<DraftTier, number> {
  const counts: Record<DraftTier, number> = { S: 0, A: 0, B: 0, C: 0 };
  for (const c of chars) {
    counts[c.tier] = (counts[c.tier] ?? 0) + 1;
  }
  return counts;
}

// ============================================================================
// 1. POSTGRESQL STORE (RAILWAY PRODUCTION)
// ============================================================================
class PostgresCatalogStore implements CatalogStore {
  readonly driver = 'postgres' as const;
  private pool: pg.Pool;

  constructor(databaseUrl: string) {
    const isLocalOrInternal =
      /localhost|127\.0\.0\.1|\.railway\.internal/i.test(databaseUrl) ||
      process.env.DATABASE_SSL === 'false';
    const ssl = isLocalOrInternal && process.env.DATABASE_SSL !== 'true' ? false : { rejectUnauthorized: false };
    this.pool = new Pool({
      connectionString: databaseUrl,
      ssl,
      max: 10,
      idleTimeoutMillis: 30_000,
    });
  }

  async init(): Promise<void> {
    const schemaPath = path.resolve(__dirname, 'schema.sql');
    const sql = fs.readFileSync(schemaPath, 'utf8');
    await this.pool.query(sql);

    const { rows } = await this.pool.query<{ count: string }>('SELECT COUNT(*)::text AS count FROM characters');
    const count = Number(rows[0]?.count ?? 0);
    if (count === 0) {
      const res = await this.importFromMarkdown();
      console.log(
        `[BD PostgreSQL] Seed inicial automático concluído: ${res.charactersUpserted} personagens, ${res.skillsUpserted} habilidades (${res.source}).`
      );
    }
  }

  private async addAudit(action: string, entityType: string, entityId: string, summary: string): Promise<void> {
    await this.pool.query(
      'INSERT INTO admin_audit_logs (action, entity_type, entity_id, summary) VALUES ($1, $2, $3, $4)',
      [action, entityType, entityId, summary]
    );
  }

  private mapCharRow(row: Record<string, unknown>): CatalogCharacterRecord {
    return {
      id: String(row.id),
      name: String(row.name),
      shortName: String(row.short_name),
      tier: normalizeTier(row.tier),
      positions: normalizeStringArray(row.positions),
      teams: normalizeStringArray(row.teams),
      groups: normalizeStringArray(row.groups),
      element: normalizeElement(row.element),
      chu: Number(row.chu),
      dri: Number(row.dri),
      def: Number(row.def),
      pas: Number(row.pas),
      vel: Number(row.vel),
      fol: Number(row.fol),
      ovr: Number(row.ovr),
      skills: normalizeStringArray(row.skills),
      imageUrl: row.image_url ? String(row.image_url) : null,
      isActive: Boolean(row.is_active),
      createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at ?? ''),
      updatedAt: row.updated_at instanceof Date ? row.updated_at.toISOString() : String(row.updated_at ?? ''),
    };
  }

  private mapSkillRow(row: Record<string, unknown>): CatalogSkillRecord {
    return {
      id: String(row.id),
      name: String(row.name),
      types: normalizeStringArray(row.types),
      element: String(row.element),
      category: normalizeCategory(row.category),
      tier: normalizeSkillTier(row.tier),
      spiritCost: Number(row.spirit_cost),
      staminaCost: Number(row.stamina_cost),
      powerBonus: Number(row.power_bonus),
      cooldownTurns: Number(row.cooldown_turns),
      phase: String(row.phase),
      effect: (row.effect as Record<string, unknown>) ?? {},
      description: String(row.description ?? ''),
      createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at ?? ''),
      updatedAt: row.updated_at instanceof Date ? row.updated_at.toISOString() : String(row.updated_at ?? ''),
    };
  }

  async getHealth(): Promise<StoreHealthInfo> {
    const [chars, skillsRes] = await Promise.all([
      this.listCharacters({ includeInactive: true }),
      this.pool.query<{ count: string }>('SELECT COUNT(*)::text AS count FROM skills'),
    ]);
    return {
      driver: 'postgres',
      connected: true,
      charactersCount: chars.length,
      activeCharactersCount: chars.filter((c) => c.isActive).length,
      skillsCount: Number(skillsRes.rows[0]?.count ?? 0),
      tierCounts: computeTierCounts(chars),
    };
  }

  async listCharacters(opts?: { includeInactive?: boolean }): Promise<CatalogCharacterRecord[]> {
    const where = opts?.includeInactive ? '' : 'WHERE is_active = TRUE';
    const { rows } = await this.pool.query(
      `SELECT * FROM characters ${where} ORDER BY CASE tier WHEN 'S' THEN 0 WHEN 'A' THEN 1 WHEN 'B' THEN 2 ELSE 3 END, ovr DESC, name ASC`
    );
    return rows.map((r) => this.mapCharRow(r));
  }

  async getCharacter(id: string): Promise<CatalogCharacterRecord | null> {
    const { rows } = await this.pool.query('SELECT * FROM characters WHERE id = $1', [id]);
    return rows[0] ? this.mapCharRow(rows[0]) : null;
  }

  async upsertCharacter(input: Partial<CatalogCharacterRecord> & { name: string }): Promise<CatalogCharacterRecord> {
    const existing = input.id ? await this.getCharacter(input.id) : null;
    const rec = normalizeCharacterInput(input, existing);
    const { rows } = await this.pool.query(
      `INSERT INTO characters (
        id, name, short_name, tier, positions, teams, groups, element,
        chu, dri, def, pas, vel, fol, ovr, skills, image_url, is_active, updated_at
      ) VALUES (
        $1, $2, $3, $4, $5::jsonb, $6::jsonb, $7::jsonb, $8,
        $9, $10, $11, $12, $13, $14, $15, $16::jsonb, $17, $18, NOW()
      )
      ON CONFLICT (id) DO UPDATE SET
        name = EXCLUDED.name,
        short_name = EXCLUDED.short_name,
        tier = EXCLUDED.tier,
        positions = EXCLUDED.positions,
        teams = EXCLUDED.teams,
        groups = EXCLUDED.groups,
        element = EXCLUDED.element,
        chu = EXCLUDED.chu,
        dri = EXCLUDED.dri,
        def = EXCLUDED.def,
        pas = EXCLUDED.pas,
        vel = EXCLUDED.vel,
        fol = EXCLUDED.fol,
        ovr = EXCLUDED.ovr,
        skills = EXCLUDED.skills,
        image_url = EXCLUDED.image_url,
        is_active = EXCLUDED.is_active,
        updated_at = NOW()
      RETURNING *`,
      [
        rec.id,
        rec.name,
        rec.shortName,
        rec.tier,
        JSON.stringify(rec.positions),
        JSON.stringify(rec.teams),
        JSON.stringify(rec.groups),
        rec.element,
        rec.chu,
        rec.dri,
        rec.def,
        rec.pas,
        rec.vel,
        rec.fol,
        rec.ovr,
        JSON.stringify(rec.skills),
        rec.imageUrl ?? null,
        rec.isActive,
      ]
    );
    const saved = this.mapCharRow(rows[0]);
    await this.addAudit(
      existing ? 'UPDATE' : 'CREATE',
      'character',
      saved.id,
      `${existing ? 'Atualizou' : 'Criou'} ${saved.name} (Tier ${saved.tier}, OVR ${saved.ovr})`
    );
    return saved;
  }

  async deleteCharacter(id: string): Promise<boolean> {
    const existing = await this.getCharacter(id);
    if (!existing) return false;
    await this.pool.query('DELETE FROM characters WHERE id = $1', [id]);
    await this.addAudit('DELETE', 'character', id, `Removeu personagem ${existing.name}`);
    return true;
  }

  async listSkills(): Promise<CatalogSkillRecord[]> {
    const { rows } = await this.pool.query('SELECT * FROM skills ORDER BY name ASC');
    return rows.map((r) => this.mapSkillRow(r));
  }

  async getSkill(id: string): Promise<CatalogSkillRecord | null> {
    const { rows } = await this.pool.query('SELECT * FROM skills WHERE id = $1', [id]);
    return rows[0] ? this.mapSkillRow(rows[0]) : null;
  }

  async upsertSkill(input: Partial<CatalogSkillRecord> & { name: string }): Promise<CatalogSkillRecord> {
    const existing = input.id ? await this.getSkill(input.id) : null;
    const rec = normalizeSkillInput(input, existing);
    const { rows } = await this.pool.query(
      `INSERT INTO skills (
        id, name, types, element, category, tier, spirit_cost, stamina_cost,
        power_bonus, cooldown_turns, phase, effect, description, updated_at
      ) VALUES (
        $1, $2, $3::jsonb, $4, $5, $6, $7, $8,
        $9, $10, $11, $12::jsonb, $13, NOW()
      )
      ON CONFLICT (id) DO UPDATE SET
        name = EXCLUDED.name,
        types = EXCLUDED.types,
        element = EXCLUDED.element,
        category = EXCLUDED.category,
        tier = EXCLUDED.tier,
        spirit_cost = EXCLUDED.spirit_cost,
        stamina_cost = EXCLUDED.stamina_cost,
        power_bonus = EXCLUDED.power_bonus,
        cooldown_turns = EXCLUDED.cooldown_turns,
        phase = EXCLUDED.phase,
        effect = EXCLUDED.effect,
        description = EXCLUDED.description,
        updated_at = NOW()
      RETURNING *`,
      [
        rec.id,
        rec.name,
        JSON.stringify(rec.types),
        rec.element,
        rec.category,
        rec.tier,
        rec.spiritCost,
        rec.staminaCost,
        rec.powerBonus,
        rec.cooldownTurns,
        rec.phase,
        JSON.stringify(rec.effect ?? {}),
        rec.description,
      ]
    );
    const saved = this.mapSkillRow(rows[0]);
    await this.addAudit(
      existing ? 'UPDATE' : 'CREATE',
      'skill',
      saved.id,
      `${existing ? 'Atualizou' : 'Criou'} habilidade ${saved.name} (${saved.category}, +${saved.powerBonus})`
    );
    return saved;
  }

  async deleteSkill(id: string): Promise<boolean> {
    const existing = await this.getSkill(id);
    if (!existing) return false;
    await this.pool.query('DELETE FROM skills WHERE id = $1', [id]);
    await this.addAudit('DELETE', 'skill', id, `Removeu habilidade ${existing.name}`);
    return true;
  }

  async importFromMarkdown(markdown?: string, opts?: { replaceAll?: boolean }): Promise<ImportResult> {
    const built = markdown
      ? { ...buildCatalogFromMarkdown(markdown), source: 'markdown-upload' }
      : (() => {
          const def = loadDefaultSeedCatalog();
          return {
            characters: def.characters,
            skills: def.skills,
            source: def.sourcePath ? path.basename(def.sourcePath) : 'shared-engine-fallback',
          };
        })();

    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      if (opts?.replaceAll) {
        await client.query('DELETE FROM characters');
        await client.query('DELETE FROM skills');
      }

      for (const sk of built.skills) {
        await client.query(
          `INSERT INTO skills (
            id, name, types, element, category, tier, spirit_cost, stamina_cost,
            power_bonus, cooldown_turns, phase, effect, description, updated_at
          ) VALUES (
            $1, $2, $3::jsonb, $4, $5, $6, $7, $8,
            $9, $10, $11, $12::jsonb, $13, NOW()
          )
          ON CONFLICT (id) DO UPDATE SET
            name = EXCLUDED.name,
            types = EXCLUDED.types,
            element = EXCLUDED.element,
            category = EXCLUDED.category,
            tier = EXCLUDED.tier,
            spirit_cost = EXCLUDED.spirit_cost,
            stamina_cost = EXCLUDED.stamina_cost,
            power_bonus = EXCLUDED.power_bonus,
            cooldown_turns = EXCLUDED.cooldown_turns,
            phase = EXCLUDED.phase,
            description = EXCLUDED.description,
            updated_at = NOW()`,
          [
            sk.id,
            sk.name,
            JSON.stringify(sk.types),
            sk.element,
            sk.category,
            sk.tier,
            sk.spiritCost,
            sk.staminaCost,
            sk.powerBonus,
            sk.cooldownTurns,
            sk.phase,
            JSON.stringify(sk.effect ?? {}),
            sk.description,
          ]
        );
      }

      for (const ch of built.characters) {
        await client.query(
          `INSERT INTO characters (
            id, name, short_name, tier, positions, teams, groups, element,
            chu, dri, def, pas, vel, fol, ovr, skills, image_url, is_active, updated_at
          ) VALUES (
            $1, $2, $3, $4, $5::jsonb, $6::jsonb, $7::jsonb, $8,
            $9, $10, $11, $12, $13, $14, $15, $16::jsonb, $17, $18, NOW()
          )
          ON CONFLICT (id) DO UPDATE SET
            name = EXCLUDED.name,
            short_name = EXCLUDED.short_name,
            tier = EXCLUDED.tier,
            positions = EXCLUDED.positions,
            teams = EXCLUDED.teams,
            groups = EXCLUDED.groups,
            element = EXCLUDED.element,
            chu = EXCLUDED.chu,
            dri = EXCLUDED.dri,
            def = EXCLUDED.def,
            pas = EXCLUDED.pas,
            vel = EXCLUDED.vel,
            fol = EXCLUDED.fol,
            ovr = EXCLUDED.ovr,
            skills = EXCLUDED.skills,
            is_active = EXCLUDED.is_active,
            updated_at = NOW()`,
          [
            ch.id,
            ch.name,
            ch.shortName,
            ch.tier,
            JSON.stringify(ch.positions),
            JSON.stringify(ch.teams),
            JSON.stringify(ch.groups),
            ch.element,
            ch.chu,
            ch.dri,
            ch.def,
            ch.pas,
            ch.vel,
            ch.fol,
            ch.ovr,
            JSON.stringify(ch.skills),
            ch.imageUrl ?? null,
            ch.isActive,
          ]
        );
      }

      await client.query(
        'INSERT INTO admin_audit_logs (action, entity_type, entity_id, summary) VALUES ($1, $2, $3, $4)',
        [
          'IMPORT',
          'catalog',
          built.source,
          `Importou ${built.characters.length} personagens e ${built.skills.length} habilidades (${opts?.replaceAll ? 'substituição total' : 'upsert'})`,
        ]
      );

      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }

    return {
      charactersUpserted: built.characters.length,
      skillsUpserted: built.skills.length,
      source: built.source,
    };
  }

  async listAuditLogs(limit = 50): Promise<AuditLogRecord[]> {
    const safeLimit = Math.max(1, Math.min(200, Math.round(limit)));
    const { rows } = await this.pool.query(
      'SELECT id, action, entity_type, entity_id, summary, created_at FROM admin_audit_logs ORDER BY id DESC LIMIT $1',
      [safeLimit]
    );
    return rows.map((r) => ({
      id: Number(r.id),
      action: String(r.action),
      entityType: String(r.entity_type),
      entityId: String(r.entity_id),
      summary: String(r.summary),
      createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at ?? ''),
    }));
  }

  async close(): Promise<void> {
    await this.pool.end();
  }
}

// ============================================================================
// 2. LOCAL JSON STORE (DESENVOLVIMENTO LOCAL SEM POSTGRES)
// ============================================================================
interface LocalDbFile {
  characters: CatalogCharacterRecord[];
  skills: CatalogSkillRecord[];
  auditLogs: AuditLogRecord[];
  nextAuditId: number;
}

class LocalJsonCatalogStore implements CatalogStore {
  readonly driver = 'local-json' as const;
  private filePath: string;
  private state: LocalDbFile = {
    characters: [],
    skills: [],
    auditLogs: [],
    nextAuditId: 1,
  };

  constructor(filePath?: string) {
    this.filePath = filePath || path.resolve(__dirname, '../../data/catalog.local.json');
  }

  private persist(): void {
    fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
    fs.writeFileSync(this.filePath, JSON.stringify(this.state, null, 2), 'utf8');
  }

  private pushAudit(action: string, entityType: string, entityId: string, summary: string): void {
    this.state.auditLogs.unshift({
      id: this.state.nextAuditId++,
      action,
      entityType,
      entityId,
      summary,
      createdAt: new Date().toISOString(),
    });
    if (this.state.auditLogs.length > 250) {
      this.state.auditLogs.length = 250;
    }
  }

  async init(): Promise<void> {
    if (fs.existsSync(this.filePath)) {
      try {
        const raw = JSON.parse(fs.readFileSync(this.filePath, 'utf8')) as LocalDbFile;
        if (Array.isArray(raw.characters) && raw.characters.length > 0) {
          this.state = {
            characters: raw.characters,
            skills: Array.isArray(raw.skills) ? raw.skills : [],
            auditLogs: Array.isArray(raw.auditLogs) ? raw.auditLogs : [],
            nextAuditId: Number(raw.nextAuditId) || (raw.auditLogs?.length ?? 0) + 1,
          };
          return;
        }
      } catch {
        // Re-seeda caso o arquivo esteja corrompido
      }
    }
    const res = await this.importFromMarkdown();
    console.log(
      `[BD Local JSON] Seed inicial concluído em ${this.filePath}: ${res.charactersUpserted} personagens, ${res.skillsUpserted} habilidades.`
    );
  }

  async getHealth(): Promise<StoreHealthInfo> {
    return {
      driver: 'local-json',
      connected: true,
      charactersCount: this.state.characters.length,
      activeCharactersCount: this.state.characters.filter((c) => c.isActive).length,
      skillsCount: this.state.skills.length,
      tierCounts: computeTierCounts(this.state.characters),
    };
  }

  async listCharacters(opts?: { includeInactive?: boolean }): Promise<CatalogCharacterRecord[]> {
    const rank: Record<DraftTier, number> = { S: 0, A: 1, B: 2, C: 3 };
    const filtered = opts?.includeInactive
      ? [...this.state.characters]
      : this.state.characters.filter((c) => c.isActive);
    return filtered.sort((a, b) => rank[a.tier] - rank[b.tier] || b.ovr - a.ovr || a.name.localeCompare(b.name));
  }

  async getCharacter(id: string): Promise<CatalogCharacterRecord | null> {
    return this.state.characters.find((c) => c.id === id) ?? null;
  }

  async upsertCharacter(input: Partial<CatalogCharacterRecord> & { name: string }): Promise<CatalogCharacterRecord> {
    const existingIdx = input.id ? this.state.characters.findIndex((c) => c.id === input.id) : -1;
    const existing = existingIdx >= 0 ? this.state.characters[existingIdx]! : null;
    const rec = normalizeCharacterInput(input, existing);
    const finalIdx = this.state.characters.findIndex((c) => c.id === rec.id);
    if (finalIdx >= 0) {
      this.state.characters[finalIdx] = rec;
    } else {
      this.state.characters.push(rec);
    }
    this.pushAudit(
      existing ? 'UPDATE' : 'CREATE',
      'character',
      rec.id,
      `${existing ? 'Atualizou' : 'Criou'} ${rec.name} (Tier ${rec.tier}, OVR ${rec.ovr})`
    );
    this.persist();
    return rec;
  }

  async deleteCharacter(id: string): Promise<boolean> {
    const idx = this.state.characters.findIndex((c) => c.id === id);
    if (idx < 0) return false;
    const [removed] = this.state.characters.splice(idx, 1);
    this.pushAudit('DELETE', 'character', id, `Removeu personagem ${removed?.name ?? id}`);
    this.persist();
    return true;
  }

  async listSkills(): Promise<CatalogSkillRecord[]> {
    return [...this.state.skills].sort((a, b) => a.name.localeCompare(b.name));
  }

  async getSkill(id: string): Promise<CatalogSkillRecord | null> {
    return this.state.skills.find((s) => s.id === id) ?? null;
  }

  async upsertSkill(input: Partial<CatalogSkillRecord> & { name: string }): Promise<CatalogSkillRecord> {
    const existingIdx = input.id ? this.state.skills.findIndex((s) => s.id === input.id) : -1;
    const existing = existingIdx >= 0 ? this.state.skills[existingIdx]! : null;
    const rec = normalizeSkillInput(input, existing);
    const finalIdx = this.state.skills.findIndex((s) => s.id === rec.id);
    if (finalIdx >= 0) {
      this.state.skills[finalIdx] = rec;
    } else {
      this.state.skills.push(rec);
    }
    this.pushAudit(
      existing ? 'UPDATE' : 'CREATE',
      'skill',
      rec.id,
      `${existing ? 'Atualizou' : 'Criou'} habilidade ${rec.name} (${rec.category}, +${rec.powerBonus})`
    );
    this.persist();
    return rec;
  }

  async deleteSkill(id: string): Promise<boolean> {
    const idx = this.state.skills.findIndex((s) => s.id === id);
    if (idx < 0) return false;
    const [removed] = this.state.skills.splice(idx, 1);
    this.pushAudit('DELETE', 'skill', id, `Removeu habilidade ${removed?.name ?? id}`);
    this.persist();
    return true;
  }

  async importFromMarkdown(markdown?: string, opts?: { replaceAll?: boolean }): Promise<ImportResult> {
    const built = markdown
      ? { ...buildCatalogFromMarkdown(markdown), source: 'markdown-upload' }
      : (() => {
          const def = loadDefaultSeedCatalog();
          return {
            characters: def.characters,
            skills: def.skills,
            source: def.sourcePath ? path.basename(def.sourcePath) : 'shared-engine-fallback',
          };
        })();

    if (opts?.replaceAll) {
      this.state.characters = [];
      this.state.skills = [];
    }

    const skillMap = new Map(this.state.skills.map((s) => [s.id, s]));
    for (const sk of built.skills) {
      skillMap.set(sk.id, sk);
    }
    this.state.skills = Array.from(skillMap.values());

    const charMap = new Map(this.state.characters.map((c) => [c.id, c]));
    for (const ch of built.characters) {
      const prev = charMap.get(ch.id);
      charMap.set(ch.id, {
        ...ch,
        imageUrl: prev?.imageUrl ?? ch.imageUrl ?? null,
      });
    }
    this.state.characters = Array.from(charMap.values());

    this.pushAudit(
      'IMPORT',
      'catalog',
      built.source,
      `Importou ${built.characters.length} personagens e ${built.skills.length} habilidades (${opts?.replaceAll ? 'substituição total' : 'upsert'})`
    );
    this.persist();

    return {
      charactersUpserted: built.characters.length,
      skillsUpserted: built.skills.length,
      source: built.source,
    };
  }

  async listAuditLogs(limit = 50): Promise<AuditLogRecord[]> {
    return this.state.auditLogs.slice(0, Math.max(1, Math.min(200, limit)));
  }

  async close(): Promise<void> {
    // Sem conexões abertas
  }
}

export function createCatalogStore(): CatalogStore {
  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (databaseUrl) {
    console.log('[BD] DATABASE_URL detectada — conectando ao PostgreSQL (Railway)...');
    return new PostgresCatalogStore(databaseUrl);
  }
  console.log('[BD] DATABASE_URL não definida — usando armazenamento JSON local em apps/server/data/catalog.local.json.');
  return new LocalJsonCatalogStore();
}
