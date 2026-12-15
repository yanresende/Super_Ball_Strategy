import type { ClientToServerMessage } from '@raio-tatico/shared-engine';
import { MatchRoom } from './room';

interface CfWebSocket {
  accept(): void;
  send(data: string): void;
  addEventListener(type: 'message', fn: (ev: { data: string }) => void): void;
  addEventListener(type: 'close', fn: () => void): void;
}

interface CfDurableObjectNamespace {
  idFromName(name: string): unknown;
  get(id: unknown): { fetch(req: Request): Promise<Response> };
}

export interface Env {
  MATCH_ROOMS: CfDurableObjectNamespace;
}

/**
 * Cloudflare Durable Object (Free Tier R$ 0/mês) que envolve o MatchRoom autoritativo.
 * Cada código de sala (ex: RAIO-42) mapeia para uma instância isolada com Fog of War.
 */
export class MatchRoomDO {
  private room: MatchRoom | null = null;
  private clients = new Map<string, CfWebSocket>();

  async fetch(request: Request): Promise<Response> {
    if (request.headers.get('Upgrade') !== 'websocket') {
      return new Response(JSON.stringify({ ok: true, service: 'raio-tatico-do' }), {
        headers: { 'content-type': 'application/json' },
      });
    }

    const url = new URL(request.url);
    const roomCode = (url.searchParams.get('sala') || 'RAIO-42').toUpperCase();
    if (!this.room) {
      this.room = new MatchRoom(roomCode);
    }

    const pair = new (globalThis as unknown as {
      WebSocketPair: new () => [unknown, CfWebSocket];
    }).WebSocketPair();
    const [client, server] = pair;
    server.accept();

    const clientId = crypto.randomUUID();
    this.clients.set(clientId, server);

    server.addEventListener('message', (event) => {
      if (!this.room) return;
      try {
        const msg = JSON.parse(event.data) as ClientToServerMessage;
        const outgoing = this.room.handleMessage(clientId, msg);
        for (const item of outgoing) {
          this.clients.get(item.clientId)?.send(JSON.stringify(item.message));
        }
      } catch {
        server.send(JSON.stringify({ type: 'ERROR', message: 'Pacote inválido.' }));
      }
    });

    server.addEventListener('close', () => {
      this.clients.delete(clientId);
      if (!this.room) return;
      const outgoing = this.room.removeClient(clientId);
      for (const item of outgoing) {
        this.clients.get(item.clientId)?.send(JSON.stringify(item.message));
      }
    });

    return new Response(null, { status: 101, webSocket: client } as ResponseInit & {
      webSocket: unknown;
    });
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const roomCode = (url.searchParams.get('sala') || url.pathname.replace(/^\//, '') || 'RAIO-42').toUpperCase();
    const id = env.MATCH_ROOMS.idFromName(roomCode);
    const stub = env.MATCH_ROOMS.get(id);
    return stub.fetch(request);
  },
};
