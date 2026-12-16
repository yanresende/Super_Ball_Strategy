import http from 'node:http';
import crypto from 'node:crypto';
import type { Duplex } from 'node:stream';
import {
  applyCatalogOverrides,
  type ClientToServerMessage,
  type ServerToClientMessage,
} from '@raio-tatico/shared-engine';
import { MatchRoom } from './room';
import { createCatalogStore } from './db/store';
import { createHttpRequestHandler } from './api';

const PORT = Number(process.env.PORT ?? 8787);
const HOST = process.env.HOST ?? '0.0.0.0';
const rooms = new Map<string, MatchRoom>();
const sockets = new Map<string, Duplex>();
const clientRoom = new Map<string, string>();

function encodeWsTextFrame(text: string): Buffer {
  const payload = Buffer.from(text, 'utf8');
  const len = payload.length;
  if (len < 126) {
    const frame = Buffer.allocUnsafe(2 + len);
    frame[0] = 0x81;
    frame[1] = len;
    payload.copy(frame, 2);
    return frame;
  }
  if (len < 65536) {
    const frame = Buffer.allocUnsafe(4 + len);
    frame[0] = 0x81;
    frame[1] = 126;
    frame.writeUInt16BE(len, 2);
    payload.copy(frame, 4);
    return frame;
  }
  const frame = Buffer.allocUnsafe(10 + len);
  frame[0] = 0x81;
  frame[1] = 127;
  frame.writeBigUInt64BE(BigInt(len), 2);
  payload.copy(frame, 10);
  return frame;
}

function sendJson(clientId: string, message: ServerToClientMessage) {
  const sock = sockets.get(clientId);
  if (!sock || sock.destroyed) return;
  sock.write(encodeWsTextFrame(JSON.stringify(message)));
}

function getOrCreateRoom(roomCode: string): MatchRoom {
  const code = roomCode.toUpperCase();
  let room = rooms.get(code);
  if (!room) {
    room = new MatchRoom(code);
    rooms.set(code, room);
  }
  return room;
}

async function bootstrap() {
  const store = createCatalogStore();
  await store.init();
  const [chars, skills, health] = await Promise.all([
    store.listCharacters({ includeInactive: false }),
    store.listSkills(),
    store.getHealth(),
  ]);
  applyCatalogOverrides(chars, skills);

  const requestHandler = createHttpRequestHandler({
    store,
    getRoomCount: () => rooms.size,
  });

  const server = http.createServer((req, res) => {
    void requestHandler(req, res);
  });

  server.on('upgrade', (req, socket) => {
    const key = req.headers['sec-websocket-key'];
    if (!key) {
      socket.destroy();
      return;
    }

    const accept = crypto
      .createHash('sha1')
      .update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11')
      .digest('base64');

    socket.write(
      [
        'HTTP/1.1 101 Switching Protocols',
        'Upgrade: websocket',
        'Connection: Upgrade',
        `Sec-WebSocket-Accept: ${accept}`,
        '\r\n',
      ].join('\r\n')
    );

    const clientId = crypto.randomUUID();
    sockets.set(clientId, socket);
    let buffer: Buffer = Buffer.alloc(0);

    socket.on('data', (chunk: Buffer) => {
      buffer = Buffer.concat([buffer, chunk]);
      while (buffer.length >= 2) {
        const b0 = buffer[0]!;
        const b1 = buffer[1]!;
        const opcode = b0 & 0x0f;
        const masked = (b1 & 0x80) !== 0;
        let payloadLen = b1 & 0x7f;
        let offset = 2;

        if (payloadLen === 126) {
          if (buffer.length < 4) return;
          payloadLen = buffer.readUInt16BE(2);
          offset = 4;
        } else if (payloadLen === 127) {
          if (buffer.length < 10) return;
          payloadLen = Number(buffer.readBigUInt64BE(2));
          offset = 10;
        }

        const maskBytes = masked ? 4 : 0;
        if (buffer.length < offset + maskBytes + payloadLen) return;

        const mask = masked ? buffer.subarray(offset, offset + 4) : null;
        const dataStart = offset + maskBytes;
        const payload = Buffer.from(buffer.subarray(dataStart, dataStart + payloadLen));
        buffer = buffer.subarray(dataStart + payloadLen);

        if (opcode === 0x8) {
          socket.end();
          return;
        }
        if (opcode === 0x9) {
          socket.write(Buffer.from([0x8a, 0x00]));
          continue;
        }
        if (opcode !== 0x1) continue;

        if (mask) {
          for (let i = 0; i < payload.length; i++) {
            payload[i] = payload[i]! ^ mask[i & 3]!;
          }
        }

        try {
          const msg = JSON.parse(payload.toString('utf8')) as ClientToServerMessage;
          const code = msg.type === 'JOIN_ROOM' ? msg.roomCode.toUpperCase() : clientRoom.get(clientId);
          if (!code) continue;
          if (msg.type === 'JOIN_ROOM') clientRoom.set(clientId, code);

          const room = getOrCreateRoom(code);
          const outgoing = room.handleMessage(clientId, msg);
          for (const item of outgoing) {
            sendJson(item.clientId, item.message);
          }
        } catch (err) {
          sendJson(clientId, {
            type: 'ERROR',
            message: err instanceof Error ? err.message : 'Mensagem inválida.',
          });
        }
      }
    });

    socket.on('close', () => {
      sockets.delete(clientId);
      const code = clientRoom.get(clientId);
      clientRoom.delete(clientId);
      if (!code) return;
      const room = rooms.get(code);
      if (!room) return;
      const outgoing = room.removeClient(clientId);
      for (const item of outgoing) sendJson(item.clientId, item.message);
      if (!room.seats.home && !room.seats.away) rooms.delete(code);
    });
  });

  server.listen(PORT, HOST, () => {
    console.log(
      `[Raio Tático Server] HTTP + Admin API + PvP WebSocket em http://${HOST}:${PORT} | BD=${health.driver} (${health.charactersCount} personagens, ${health.skillsCount} habilidades)`
    );
  });

  const shutdown = async () => {
    console.log('[Raio Tático Server] Encerrando servidor...');
    server.close();
    await store.close();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

bootstrap().catch((err) => {
  console.error('[Raio Tático Server] Falha crítica ao iniciar:', err);
  process.exit(1);
});
