import 'dotenv/config';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import { RoomService, RoomServiceError } from './roomService';
import { attachSocketServer } from './socket';
import { createRoomStore } from './store';

const PORT = Number(process.env.PORT || 3000);

// Simple sliding-window in-memory rate limiter for room creation/joins
function createRateLimiter(maxRequests: number, windowMs: number) {
  const hits = new Map<string, number[]>();
  return (req: Request, res: Response, next: NextFunction) => {
    const key = req.ip || 'unknown';
    const now = Date.now();
    const recent = (hits.get(key) ?? []).filter((ts) => now - ts < windowMs);
    if (recent.length >= maxRequests) {
      res.status(429).json({ error: 'Слишком много запросов. Подождите несколько секунд.' });
      return;
    }
    recent.push(now);
    hits.set(key, recent);
    next();
  };
}

export async function bootstrap() {
  const store = await createRoomStore();
  const service = new RoomService(store);

  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '32kb' }));

  const httpServer = http.createServer(app);
  const io = attachSocketServer(httpServer, service, store);

  const writeLimiter = createRateLimiter(30, 60_000);

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'its-tiiime',
      storage: store.kind,
      timestamp: new Date().toISOString(),
    });
  });

  app.post('/api/rooms', writeLimiter, async (req, res, next) => {
    try {
      const result = await service.createRoom(req.body);
      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/rooms/:code/preview', async (req, res, next) => {
    try {
      const preview = await service.getRoomPreview(String(req.params.code));
      res.json(preview);
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/rooms/:code/join', writeLimiter, async (req, res, next) => {
    try {
      const result = await service.joinRoom(String(req.params.code), req.body);
      const participatingCount = result.room.players.filter((p) => p.isParticipating).length;
      io.to(`room:${result.room.code}`).emit('room:state', result.room);
      io.to(`room:${result.room.code}`).emit('room:playerJoined', {
        player: result.joinedPlayer,
        participatingCount,
      });
      res.status(201).json({
        room: result.room,
        sessionToken: result.sessionToken,
        playerId: result.playerId,
      });
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/rooms/:code/session', async (req, res, next) => {
    try {
      const token =
        String(req.header('x-session-token') || req.query.token || '').trim();
      const session = await service.restoreSession(String(req.params.code), token);
      res.json(session);
    } catch (err) {
      next(err);
    }
  });

  // Error handler for API routes
  app.use('/api', (err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof RoomServiceError) {
      res.status(err.statusCode).json({ error: err.message });
      return;
    }
    console.error('[api] unexpected error:', err);
    res.status(500).json({ error: 'Внутренняя ошибка сервера.' });
  });

  // Production static serving from Vite dist/
  const distPath = path.resolve(process.cwd(), 'dist');
  if (fs.existsSync(distPath)) {
    app.use(express.static(distPath));
    app.use((req, res, next) => {
      if (req.method !== 'GET' || req.path.startsWith('/api') || req.path.startsWith('/socket.io')) {
        next();
        return;
      }
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  // Hourly expired-room purge (30-day TTL)
  const purgeTimer = setInterval(() => {
    store.purgeExpired().catch(() => {});
  }, 60 * 60 * 1000);
  purgeTimer.unref();

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`[its-tiiime] listening on http://0.0.0.0:${PORT} (storage=${store.kind})`);
  });

  const shutdown = async () => {
    clearInterval(purgeTimer);
    io.close();
    httpServer.close();
    await store.close();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

bootstrap().catch((err) => {
  console.error('[its-tiiime] failed to start:', err);
  process.exit(1);
});
