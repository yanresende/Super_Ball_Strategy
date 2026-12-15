import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { fileURLToPath } from 'node:url';
import type { CatalogCharacterRecord, CatalogSkillRecord } from '@raio-tatico/shared-engine';
import type { CatalogStore } from './db/store';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DEFAULT_DEV_TOKEN = 'superonze-admin';

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.txt': 'text/plain; charset=utf-8',
};

function getExpectedAdminToken(): { token: string; isDefault: boolean } {
  const configured = process.env.ADMIN_TOKEN?.trim();
  if (configured) return { token: configured, isDefault: false };
  return { token: DEFAULT_DEV_TOKEN, isDefault: true };
}

function extractRequestToken(req: IncomingMessage): string {
  const headerToken = req.headers['x-admin-token'];
  if (typeof headerToken === 'string' && headerToken.trim()) {
    return headerToken.trim();
  }
  const auth = req.headers.authorization;
  if (typeof auth === 'string' && auth.toLowerCase().startsWith('bearer ')) {
    return auth.slice(7).trim();
  }
  return '';
}

function verifyAdminToken(req: IncomingMessage): boolean {
  const provided = extractRequestToken(req);
  if (!provided) return false;
  const { token } = getExpectedAdminToken();
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(token, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function setCorsHeaders(res: ServerResponse) {
  res.setHeader('Access-Control-Allow-Origin', process.env.CORS_ORIGIN || '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Admin-Token');
}

function sendJson(res: ServerResponse, statusCode: number, data: unknown) {
  setCorsHeaders(res);
  res.writeHead(statusCode, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(data));
}

async function readJsonBody<T = Record<string, unknown>>(req: IncomingMessage, maxBytes = 2 * 1024 * 1024): Promise<T> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let total = 0;
    req.on('data', (chunk: Buffer) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error('Payload excede o limite permitido (2MB).'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) {
        resolve({} as T);
        return;
      }
      try {
        resolve(JSON.parse(raw) as T);
      } catch {
        reject(new Error('JSON inválido no corpo da requisição.'));
      }
    });
    req.on('error', reject);
  });
}

function resolveWebDistDir(): string | null {
  const candidates = [
    path.resolve(__dirname, '../../../web/dist'),
    path.resolve(process.cwd(), 'apps/web/dist'),
    path.resolve(process.cwd(), '../web/dist'),
  ];
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, 'index.html'))) {
      return dir;
    }
  }
  return null;
}

function serveStaticFile(res: ServerResponse, filePath: string): boolean {
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) return false;
  const ext = path.extname(filePath).toLowerCase();
  const mime = MIME_TYPES[ext] || 'application/octet-stream';
  res.writeHead(200, {
    'Content-Type': mime,
    'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=31536000, immutable',
  });
  fs.createReadStream(filePath).pipe(res);
  return true;
}

export function createHttpRequestHandler(opts: {
  store: CatalogStore;
  getRoomCount: () => number;
}) {
  const { store, getRoomCount } = opts;
  const webDistDir = resolveWebDistDir();

  return async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
    setCorsHeaders(res);

    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }

    const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    const pathname = url.pathname.replace(/\/+$/, '') || '/';
    const method = (req.method || 'GET').toUpperCase();

    try {
      // ------------------------------------------------------------------
      // HEALTH CHECK (Railway Healthcheck)
      // ------------------------------------------------------------------
      if (method === 'GET' && (pathname === '/health' || pathname === '/api/health')) {
        const db = await store.getHealth();
        const { isDefault } = getExpectedAdminToken();
        sendJson(res, 200, {
          ok: true,
          service: 'raio-tatico-server',
          rooms: getRoomCount(),
          db,
          adminAuth: {
            usingDefaultDevToken: isDefault,
          },
          timestamp: new Date().toISOString(),
        });
        return;
      }

      // ------------------------------------------------------------------
      // PUBLIC CATALOG API
      // ------------------------------------------------------------------
      if (method === 'GET' && pathname === '/api/catalog') {
        const [characters, skills, db] = await Promise.all([
          store.listCharacters({ includeInactive: false }),
          store.listSkills(),
          store.getHealth(),
        ]);
        sendJson(res, 200, {
          characters,
          skills,
          meta: {
            driver: db.driver,
            charactersCount: characters.length,
            skillsCount: skills.length,
            tierCounts: db.tierCounts,
          },
        });
        return;
      }

      if (method === 'GET' && pathname === '/api/characters') {
        const includeInactive = url.searchParams.get('includeInactive') === 'true';
        const characters = await store.listCharacters({ includeInactive });
        sendJson(res, 200, { characters });
        return;
      }

      if (method === 'GET' && pathname.startsWith('/api/characters/')) {
        const id = decodeURIComponent(pathname.slice('/api/characters/'.length));
        const character = await store.getCharacter(id);
        if (!character) {
          sendJson(res, 404, { error: 'Personagem não encontrado.' });
          return;
        }
        sendJson(res, 200, { character });
        return;
      }

      if (method === 'GET' && pathname === '/api/skills') {
        const skills = await store.listSkills();
        sendJson(res, 200, { skills });
        return;
      }

      if (method === 'GET' && pathname.startsWith('/api/skills/')) {
        const id = decodeURIComponent(pathname.slice('/api/skills/'.length));
        const skill = await store.getSkill(id);
        if (!skill) {
          sendJson(res, 404, { error: 'Habilidade não encontrada.' });
          return;
        }
        sendJson(res, 200, { skill });
        return;
      }

      // ------------------------------------------------------------------
      // ADMIN API (PROTEGIDA POR ADMIN_TOKEN)
      // ------------------------------------------------------------------
      if (pathname.startsWith('/api/admin')) {
        if (!verifyAdminToken(req)) {
          sendJson(res, 401, {
            error: 'Token de administrador inválido ou ausente.',
            hint: getExpectedAdminToken().isDefault
              ? 'Em desenvolvimento local, o token padrão é "superonze-admin". Em produção (Railway), configure ADMIN_TOKEN.'
              : undefined,
          });
          return;
        }

        if (method === 'POST' && pathname === '/api/admin/auth/verify') {
          const db = await store.getHealth();
          sendJson(res, 200, {
            ok: true,
            db,
            usingDefaultDevToken: getExpectedAdminToken().isDefault,
          });
          return;
        }

        if (method === 'GET' && pathname === '/api/admin/characters') {
          const characters = await store.listCharacters({ includeInactive: true });
          sendJson(res, 200, { characters });
          return;
        }

        if (method === 'POST' && pathname === '/api/admin/characters') {
          const body = await readJsonBody<Partial<CatalogCharacterRecord>>(req);
          if (!body.name || !String(body.name).trim()) {
            sendJson(res, 400, { error: 'O campo "name" é obrigatório.' });
            return;
          }
          const character = await store.upsertCharacter({ ...body, name: String(body.name) });
          sendJson(res, 201, { character });
          return;
        }

        if (method === 'PUT' && pathname.startsWith('/api/admin/characters/')) {
          const id = decodeURIComponent(pathname.slice('/api/admin/characters/'.length));
          const body = await readJsonBody<Partial<CatalogCharacterRecord>>(req);
          const existing = await store.getCharacter(id);
          const name = String(body.name ?? existing?.name ?? '').trim();
          if (!name) {
            sendJson(res, 400, { error: 'O campo "name" é obrigatório.' });
            return;
          }
          const character = await store.upsertCharacter({ ...body, id, name });
          sendJson(res, 200, { character });
          return;
        }

        if (method === 'DELETE' && pathname.startsWith('/api/admin/characters/')) {
          const id = decodeURIComponent(pathname.slice('/api/admin/characters/'.length));
          const deleted = await store.deleteCharacter(id);
          if (!deleted) {
            sendJson(res, 404, { error: 'Personagem não encontrado.' });
            return;
          }
          sendJson(res, 200, { ok: true, id });
          return;
        }

        if (method === 'GET' && pathname === '/api/admin/skills') {
          const skills = await store.listSkills();
          sendJson(res, 200, { skills });
          return;
        }

        if (method === 'POST' && pathname === '/api/admin/skills') {
          const body = await readJsonBody<Partial<CatalogSkillRecord>>(req);
          if (!body.name || !String(body.name).trim()) {
            sendJson(res, 400, { error: 'O campo "name" é obrigatório.' });
            return;
          }
          const skill = await store.upsertSkill({ ...body, name: String(body.name) });
          sendJson(res, 201, { skill });
          return;
        }

        if (method === 'PUT' && pathname.startsWith('/api/admin/skills/')) {
          const id = decodeURIComponent(pathname.slice('/api/admin/skills/'.length));
          const body = await readJsonBody<Partial<CatalogSkillRecord>>(req);
          const existing = await store.getSkill(id);
          const name = String(body.name ?? existing?.name ?? '').trim();
          if (!name) {
            sendJson(res, 400, { error: 'O campo "name" é obrigatório.' });
            return;
          }
          const skill = await store.upsertSkill({ ...body, id, name });
          sendJson(res, 200, { skill });
          return;
        }

        if (method === 'DELETE' && pathname.startsWith('/api/admin/skills/')) {
          const id = decodeURIComponent(pathname.slice('/api/admin/skills/'.length));
          const deleted = await store.deleteSkill(id);
          if (!deleted) {
            sendJson(res, 404, { error: 'Habilidade não encontrada.' });
            return;
          }
          sendJson(res, 200, { ok: true, id });
          return;
        }

        if (method === 'POST' && pathname === '/api/admin/import-markdown') {
          const body = await readJsonBody<{ markdown?: string; replaceAll?: boolean }>(req);
          const result = await store.importFromMarkdown(
            typeof body.markdown === 'string' && body.markdown.trim() ? body.markdown : undefined,
            { replaceAll: Boolean(body.replaceAll) }
          );
          const db = await store.getHealth();
          sendJson(res, 200, { ok: true, result, db });
          return;
        }

        if (method === 'GET' && pathname === '/api/admin/audit') {
          const limit = Number(url.searchParams.get('limit') ?? 50);
          const logs = await store.listAuditLogs(Number.isFinite(limit) ? limit : 50);
          sendJson(res, 200, { logs });
          return;
        }

        sendJson(res, 404, { error: 'Rota administrativa não encontrada.' });
        return;
      }

      // ------------------------------------------------------------------
      // STATIC FRONTEND (RAILWAY SINGLE-SERVICE DEPLOY)
      // ------------------------------------------------------------------
      if (webDistDir && method === 'GET' && !pathname.startsWith('/api')) {
        const safeRel = path.normalize(pathname).replace(/^(\.\.[/\\])+/, '');
        const candidate = path.join(webDistDir, safeRel === '/' ? 'index.html' : safeRel);
        if (candidate.startsWith(webDistDir) && serveStaticFile(res, candidate)) {
          return;
        }
        if (serveStaticFile(res, path.join(webDistDir, 'index.html'))) {
          return;
        }
      }

      if (pathname === '/') {
        const db = await store.getHealth();
        sendJson(res, 200, {
          service: 'raio-tatico-pvp-and-admin',
          rooms: getRoomCount(),
          db,
          endpoints: ['/api/health', '/api/catalog', '/api/admin/characters', '/api/admin/skills'],
        });
        return;
      }

      sendJson(res, 404, { error: 'Recurso não encontrado.' });
    } catch (err) {
      console.error('[HTTP API Error]', err);
      sendJson(res, 500, {
        error: err instanceof Error ? err.message : 'Erro interno do servidor.',
      });
    }
  };
}
