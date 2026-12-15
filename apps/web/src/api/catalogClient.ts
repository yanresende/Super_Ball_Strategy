import {
  applyCatalogOverrides,
  type CatalogCharacterRecord,
  type CatalogSkillRecord,
  type DraftTier,
} from '@raio-tatico/shared-engine';

const API_BASE_STORAGE_KEY = 'raio_tatico_admin_api_base';
const ADMIN_TOKEN_STORAGE_KEY = 'raio_tatico_admin_token';

const ENV_API_URL =
  (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_API_URL?.replace(/\/+$/, '') || '';

export interface ServerHealthResponse {
  ok: boolean;
  service: string;
  rooms: number;
  db: {
    driver: 'postgres' | 'local-json';
    connected: boolean;
    charactersCount: number;
    activeCharactersCount: number;
    skillsCount: number;
    tierCounts: Record<DraftTier, number>;
  };
  adminAuth?: {
    usingDefaultDevToken: boolean;
  };
  timestamp: string;
}

export interface AuditLogEntry {
  id: number;
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
  createdAt: string;
}

export function getSavedApiBase(): string {
  if (typeof window === 'undefined') return ENV_API_URL;
  try {
    return window.localStorage.getItem(API_BASE_STORAGE_KEY) ?? ENV_API_URL;
  } catch {
    return ENV_API_URL;
  }
}

export function setSavedApiBase(url: string): void {
  if (typeof window === 'undefined') return;
  const clean = url.trim().replace(/\/+$/, '');
  try {
    if (clean) window.localStorage.setItem(API_BASE_STORAGE_KEY, clean);
    else window.localStorage.removeItem(API_BASE_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export function getSavedAdminToken(): string {
  if (typeof window === 'undefined') return '';
  try {
    return window.sessionStorage.getItem(ADMIN_TOKEN_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

export function setSavedAdminToken(token: string): void {
  if (typeof window === 'undefined') return;
  try {
    if (token.trim()) window.sessionStorage.setItem(ADMIN_TOKEN_STORAGE_KEY, token.trim());
    else window.sessionStorage.removeItem(ADMIN_TOKEN_STORAGE_KEY);
  } catch {
    // ignore
  }
}

function buildUrl(path: string, apiBaseOverride?: string): string {
  const base = (apiBaseOverride ?? getSavedApiBase()).replace(/\/+$/, '');
  return `${base}${path}`;
}

async function requestJson<T>(
  path: string,
  opts: {
    method?: string;
    token?: string;
    body?: unknown;
    apiBase?: string;
  } = {}
): Promise<T> {
  const headers: Record<string, string> = {};
  if (opts.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  const token = opts.token ?? getSavedAdminToken();
  if (token) {
    headers['X-Admin-Token'] = token;
  }

  const res = await fetch(buildUrl(path, opts.apiBase), {
    method: opts.method ?? 'GET',
    headers,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });

  const text = await res.text();
  let data: Record<string, unknown> = {};
  try {
    data = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch {
    data = { error: text || `HTTP ${res.status}` };
  }

  if (!res.ok) {
    const errMsg = typeof data.error === 'string' ? data.error : `Erro HTTP ${res.status}`;
    const hint = typeof data.hint === 'string' ? ` (${data.hint})` : '';
    throw new Error(`${errMsg}${hint}`);
  }

  return data as T;
}

export async function fetchServerHealth(apiBase?: string): Promise<ServerHealthResponse> {
  return requestJson<ServerHealthResponse>('/api/health', { apiBase });
}

export async function syncCatalogFromServer(apiBase?: string): Promise<{
  synced: boolean;
  charactersCount: number;
  skillsCount: number;
  driver?: string;
}> {
  try {
    const data = await requestJson<{
      characters: CatalogCharacterRecord[];
      skills: CatalogSkillRecord[];
      meta?: { driver?: string };
    }>('/api/catalog', { apiBase });
    if (Array.isArray(data.characters) && data.characters.length > 0) {
      applyCatalogOverrides(data.characters, data.skills);
      return {
        synced: true,
        charactersCount: data.characters.length,
        skillsCount: data.skills?.length ?? 0,
        driver: data.meta?.driver,
      };
    }
    return { synced: false, charactersCount: 0, skillsCount: 0 };
  } catch {
    // Em modo offline/sem servidor, mantém catálogo embutido no bundle
    return { synced: false, charactersCount: 0, skillsCount: 0 };
  }
}

export async function verifyAdminAccess(token: string, apiBase?: string): Promise<{
  ok: boolean;
  db: ServerHealthResponse['db'];
  usingDefaultDevToken: boolean;
}> {
  return requestJson('/api/admin/auth/verify', { method: 'POST', token, apiBase });
}

export async function fetchAdminCharacters(token: string, apiBase?: string): Promise<CatalogCharacterRecord[]> {
  const data = await requestJson<{ characters: CatalogCharacterRecord[] }>('/api/admin/characters', {
    token,
    apiBase,
  });
  return data.characters;
}

export async function saveAdminCharacter(
  token: string,
  payload: Partial<CatalogCharacterRecord> & { name: string },
  isEdit: boolean,
  apiBase?: string
): Promise<CatalogCharacterRecord> {
  const path = isEdit && payload.id ? `/api/admin/characters/${encodeURIComponent(payload.id)}` : '/api/admin/characters';
  const data = await requestJson<{ character: CatalogCharacterRecord }>(path, {
    method: isEdit && payload.id ? 'PUT' : 'POST',
    token,
    body: payload,
    apiBase,
  });
  return data.character;
}

export async function deleteAdminCharacter(token: string, id: string, apiBase?: string): Promise<void> {
  await requestJson(`/api/admin/characters/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    token,
    apiBase,
  });
}

export async function fetchAdminSkills(token: string, apiBase?: string): Promise<CatalogSkillRecord[]> {
  const data = await requestJson<{ skills: CatalogSkillRecord[] }>('/api/admin/skills', {
    token,
    apiBase,
  });
  return data.skills;
}

export async function saveAdminSkill(
  token: string,
  payload: Partial<CatalogSkillRecord> & { name: string },
  isEdit: boolean,
  apiBase?: string
): Promise<CatalogSkillRecord> {
  const path = isEdit && payload.id ? `/api/admin/skills/${encodeURIComponent(payload.id)}` : '/api/admin/skills';
  const data = await requestJson<{ skill: CatalogSkillRecord }>(path, {
    method: isEdit && payload.id ? 'PUT' : 'POST',
    token,
    body: payload,
    apiBase,
  });
  return data.skill;
}

export async function deleteAdminSkill(token: string, id: string, apiBase?: string): Promise<void> {
  await requestJson(`/api/admin/skills/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    token,
    apiBase,
  });
}

export async function importMarkdownToServer(
  token: string,
  opts: { markdown?: string; replaceAll?: boolean },
  apiBase?: string
): Promise<{
  ok: boolean;
  result: { charactersUpserted: number; skillsUpserted: number; source: string };
  db: ServerHealthResponse['db'];
}> {
  return requestJson('/api/admin/import-markdown', {
    method: 'POST',
    token,
    body: opts,
    apiBase,
  });
}

export async function fetchAdminAuditLogs(token: string, apiBase?: string): Promise<AuditLogEntry[]> {
  const data = await requestJson<{ logs: AuditLogEntry[] }>('/api/admin/audit?limit=80', {
    token,
    apiBase,
  });
  return data.logs;
}
