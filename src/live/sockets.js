import { WebSocketServer } from 'ws';
import { z } from 'zod';
import { getStoreState } from '../db/stores.js';
import { redis } from '../redis.js';
import { CHANGES } from './changes.js';

const PATH = /^\/api\/stores\/([^/]+)\/live$/;
const PING_MS = 30_000;

// Browsers connect to /api/stores/:id/live and get the store's state right away
// and again after every change.
export async function startSockets(server) {
  const sockets = new WebSocketServer({ noServer: true, maxPayload: 1024 });
  const watchers = new Map(); // store id -> set of connected browsers
  const sending = new Map(); // store id -> 'busy' or 'again'

  // One send at a time per store, so an old state can never arrive last.
  async function send(storeId) {
    if (sending.has(storeId)) return sending.set(storeId, 'again');
    try {
      do {
        sending.set(storeId, 'busy');
        const message = JSON.stringify(await getStoreState(storeId));
        for (const socket of watchers.get(storeId) ?? []) socket.send(message);
      } while (sending.get(storeId) === 'again');
    } catch (error) {
      console.error('Live update:', error.message);
    } finally {
      sending.delete(storeId);
    }
  }

  server.on('upgrade', (request, connection, head) => {
    const id = PATH.exec(request.url)?.[1];
    if (!z.uuid().safeParse(id).success) return connection.destroy();
    sockets.handleUpgrade(request, connection, head, (socket) => {
      if (!watchers.has(id)) watchers.set(id, new Set());
      watchers.get(id).add(socket);
      socket.isAlive = true;
      socket.on('pong', () => { socket.isAlive = true; });
      socket.on('error', () => socket.terminate());
      socket.on('close', () => {
        watchers.get(id)?.delete(socket);
        if (watchers.get(id)?.size === 0) watchers.delete(id);
      });
      send(id);
    });
  });

  // A connection that is subscribed can't do anything else, so it needs its own.
  const subscriber = redis.duplicate();
  subscriber.on('error', (error) => console.error('Live updates:', error.message));
  subscriber.on('message', (_, storeId) => {
    if (watchers.has(storeId)) send(storeId);
  });
  await subscriber.subscribe(CHANGES);

  // Drop browsers that disappeared without closing the connection.
  const pinger = setInterval(() => {
    for (const socket of sockets.clients) {
      if (!socket.isAlive) socket.terminate();
      socket.isAlive = false;
      socket.ping();
    }
  }, PING_MS);

  return () => {
    clearInterval(pinger);
    subscriber.disconnect();
    for (const socket of sockets.clients) socket.terminate();
  };
}
