import crypto from 'node:crypto';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import { WebSocketServer, WebSocket } from 'ws';
import {
  addChatMessage,
  addProductDrop,
  claimProductDrop,
  createEmptyRoomState,
  createInitialRoomState,
  generateClaimCode,
  relistProductDrop,
  sanitizeDisplayName,
  type RoomState,
} from './src/shared/dropEngine.ts';
import type { ClientEvent, ServerEvent } from './src/shared/protocol.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface ConnectedClient {
  ws: WebSocket;
  clientId: string;
  isAdmin: boolean;
  displayName: string;
}

// Purely volatile in-memory state for live relay — nothing is written to disk or any database.
let roomState: RoomState = createInitialRoomState();
const clients = new Map<WebSocket, ConnectedClient>();

function sendTo(ws: WebSocket, event: ServerEvent): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(event));
  }
}

function broadcast(event: ServerEvent): void {
  const payload = JSON.stringify(event);
  for (const ws of clients.keys()) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(payload);
    }
  }
}

function broadcastPresence(): void {
  broadcast({
    type: 'presence:update',
    onlineCount: Math.max(1, clients.size),
  });
}

function handleClientEvent(ws: WebSocket, rawEvent: ClientEvent): void {
  const client = clients.get(ws);
  if (!client) return;

  switch (rawEvent.type) {
    case 'hello': {
      client.clientId =
        typeof rawEvent.clientId === 'string' && rawEvent.clientId.trim().length > 0
          ? rawEvent.clientId.slice(0, 64)
          : client.clientId;
      client.isAdmin = rawEvent.requestedRole === 'admin';
      client.displayName = sanitizeDisplayName(
        rawEvent.displayName ?? '',
        client.isAdmin ? 'Host' : 'Guest'
      );

      sendTo(ws, {
        type: 'room:init',
        state: roomState,
        isAdmin: client.isAdmin,
        onlineCount: Math.max(1, clients.size),
      });
      broadcastPresence();
      return;
    }

    case 'chat:send': {
      const effectiveRole =
        client.isAdmin && rawEvent.asRole === 'admin' ? 'admin' : 'buyer';
      const displayName = sanitizeDisplayName(
        rawEvent.displayName ?? client.displayName,
        effectiveRole === 'admin' ? 'Host' : 'Guest'
      );
      client.displayName = displayName;

      const msgId =
        typeof rawEvent.clientMessageId === 'string' && rawEvent.clientMessageId.trim()
          ? rawEvent.clientMessageId.slice(0, 64)
          : `msg_${crypto.randomUUID()}`;

      const result = addChatMessage(roomState, {
        id: msgId,
        authorName: displayName,
        authorRole: effectiveRole,
        authorId: client.clientId,
        text: typeof rawEvent.text === 'string' ? rawEvent.text : '',
        createdAt: Date.now(),
      });

      if (!result.ok) {
        sendTo(ws, { type: 'error', message: result.error });
        return;
      }

      roomState = result.state;
      broadcast({ type: 'feed:item', item: result.item });
      return;
    }

    case 'product:drop': {
      if (!client.isAdmin) {
        sendTo(ws, {
          type: 'error',
          message: 'Only the room admin can post live product drops.',
        });
        return;
      }

      const dropId =
        typeof rawEvent.clientDropId === 'string' && rawEvent.clientDropId.trim()
          ? rawEvent.clientDropId.slice(0, 64)
          : `drop_${crypto.randomUUID()}`;

      const imageUrl =
        typeof rawEvent.imageUrl === 'string' && rawEvent.imageUrl.length <= 1_200_000
          ? rawEvent.imageUrl
          : undefined;

      const result = addProductDrop(roomState, {
        id: dropId,
        title: typeof rawEvent.title === 'string' ? rawEvent.title : '',
        price: rawEvent.price,
        note: typeof rawEvent.note === 'string' ? rawEvent.note : '',
        imageUrl,
        postedBy: sanitizeDisplayName(rawEvent.displayName ?? client.displayName, 'Host'),
        createdAt: Date.now(),
      });

      if (!result.ok) {
        sendTo(ws, { type: 'error', message: result.error });
        return;
      }

      roomState = result.state;
      broadcast({ type: 'feed:item', item: result.item });
      return;
    }

    case 'product:claim': {
      if (typeof rawEvent.dropId !== 'string' || !rawEvent.dropId.trim()) {
        sendTo(ws, { type: 'error', message: 'Invalid product selection.' });
        return;
      }

      const buyerName = typeof rawEvent.buyerName === 'string' ? rawEvent.buyerName : '';
      const result = claimProductDrop(roomState, {
        dropId: rawEvent.dropId,
        buyerId: client.clientId,
        buyerName,
        claimedAt: Date.now(),
        claimCode: generateClaimCode(),
        noticeId: `notice_${crypto.randomUUID()}`,
      });

      if (!result.ok) {
        sendTo(ws, {
          type: 'claim:rejected',
          dropId: rawEvent.dropId,
          reason: result.message,
          existingDrop: result.existingDrop,
        });
        return;
      }

      client.displayName = result.drop.claimedBy ?? client.displayName;
      roomState = result.state;
      broadcast({
        type: 'product:claimed',
        drop: result.drop,
        notice: result.notice,
      });
      return;
    }

    case 'product:relist': {
      if (!client.isAdmin) {
        sendTo(ws, { type: 'error', message: 'Only the room admin can relist a drop.' });
        return;
      }

      const result = relistProductDrop(roomState, {
        dropId: typeof rawEvent.dropId === 'string' ? rawEvent.dropId : '',
        relistedAt: Date.now(),
        noticeId: `notice_${crypto.randomUUID()}`,
      });

      if (!result.ok) {
        sendTo(ws, { type: 'error', message: result.message });
        return;
      }

      roomState = result.state;
      broadcast({
        type: 'product:relisted',
        drop: result.drop,
        notice: result.notice,
      });
      return;
    }

    case 'room:clear': {
      if (!client.isAdmin) {
        sendTo(ws, { type: 'error', message: 'Only the room admin can clear the live room.' });
        return;
      }
      roomState = createEmptyRoomState(`sess_${Date.now()}`);
      broadcast({ type: 'room:reset', state: roomState });
      return;
    }

    case 'room:seed': {
      if (!client.isAdmin) {
        sendTo(ws, { type: 'error', message: 'Only the room admin can load sample drops.' });
        return;
      }
      roomState = createInitialRoomState(`sess_${Date.now()}`, Date.now());
      broadcast({ type: 'room:reset', state: roomState });
      return;
    }
  }
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, storage: 'ephemeral-memory-only' });
  });

  if (process.env.NODE_ENV === 'production') {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const httpServer = http.createServer(app);
  const wss = new WebSocketServer({
    server: httpServer,
    path: '/ws',
    maxPayload: 2 * 1024 * 1024,
  });

  wss.on('connection', (ws) => {
    clients.set(ws, {
      ws,
      clientId: `usr_${crypto.randomUUID()}`,
      isAdmin: false,
      displayName: 'Guest',
    });

    ws.on('message', (data) => {
      try {
        const text = typeof data === 'string' ? data : data.toString('utf8');
        const parsed = JSON.parse(text) as ClientEvent;
        if (!parsed || typeof parsed.type !== 'string') return;
        handleClientEvent(ws, parsed);
      } catch {
        sendTo(ws, { type: 'error', message: 'Could not read message payload.' });
      }
    });

    ws.on('close', () => {
      clients.delete(ws);
      broadcastPresence();
    });

    ws.on('error', () => {
      clients.delete(ws);
      broadcastPresence();
    });
  });

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Aire ephemeral live drop server listening on http://localhost:${PORT}`);
  });
}

startServer();
