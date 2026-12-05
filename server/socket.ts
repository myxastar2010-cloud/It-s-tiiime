import type { Server as HttpServer } from 'node:http';
import { Server, type Socket } from 'socket.io';
import type {
  ClientToServerEvents,
  ServerToClientEvents,
} from '../shared/types';
import { buildPrivateAssignment, RoomService, RoomServiceError } from './roomService';
import type { RoomStore } from './store';

interface SocketAuthData {
  code: string;
  sessionToken: string;
  playerId: string;
}

export function attachSocketServer(
  httpServer: HttpServer,
  service: RoomService,
  store: RoomStore,
): Server<ClientToServerEvents, ServerToClientEvents, Record<string, never>, SocketAuthData> {
  const io = new Server<
    ClientToServerEvents,
    ServerToClientEvents,
    Record<string, never>,
    SocketAuthData
  >(httpServer, {
    pingInterval: 20000,
    pingTimeout: 15000,
    cors: {
      origin: true,
      credentials: true,
    },
  });

  io.use(async (socket, next) => {
    try {
      const code = String(socket.handshake.auth?.code ?? '').trim();
      const sessionToken = String(socket.handshake.auth?.sessionToken ?? '').trim();
      const session = await service.restoreSession(code, sessionToken);
      socket.data.code = session.room.code;
      socket.data.sessionToken = sessionToken;
      socket.data.playerId = session.player.id;
      next();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Ошибка авторизации сокета.';
      next(new Error(msg));
    }
  });

  io.on('connection', async (socket: Socket<ClientToServerEvents, ServerToClientEvents, Record<string, never>, SocketAuthData>) => {
    const { code, sessionToken } = socket.data;
    const roomChannel = `room:${code}`;
    await socket.join(roomChannel);

    const onlineResult = await service.setPlayerOnline(code, sessionToken, true);
    if (onlineResult) {
      io.to(roomChannel).emit('room:state', onlineResult.room);
    }

    socket.on('host:kickPlayer', async (payload, ack) => {
      try {
        const res = await service.kickPlayer(code, sessionToken, payload.targetPlayerId);
        io.to(roomChannel).emit('room:state', res.room);

        // Notify and disconnect kicked player's sockets
        const sockets = await io.in(roomChannel).fetchSockets();
        for (const s of sockets) {
          if (s.data.sessionToken === res.kickedToken) {
            s.emit('room:kicked', { reason: 'Организатор удалил вас из комнаты.' });
            s.leave(roomChannel);
            s.disconnect(true);
          }
        }
        ack?.({ ok: true });
      } catch (err) {
        const message = err instanceof RoomServiceError ? err.message : 'Не удалось удалить участника.';
        ack?.({ ok: false, error: message });
      }
    });

    socket.on('host:updateExclusions', async (payload, ack) => {
      try {
        const updatedRoom = await service.updateExclusions(code, sessionToken, payload.exclusions);
        io.to(roomChannel).emit('room:state', updatedRoom);
        ack?.({ ok: true });
      } catch (err) {
        const message = err instanceof RoomServiceError ? err.message : 'Не удалось обновить исключения.';
        ack?.({ ok: false, error: message });
      }
    });

    socket.on('host:updateTheme', async (payload, ack) => {
      try {
        const updatedRoom = await service.updateTheme(code, sessionToken, payload.theme);
        io.to(roomChannel).emit('room:state', updatedRoom);
        ack?.({ ok: true });
      } catch (err) {
        const message = err instanceof RoomServiceError ? err.message : 'Не удалось сменить тему.';
        ack?.({ ok: false, error: message });
      }
    });

    socket.on('host:startGame', async (ack) => {
      try {
        const { room, publicRoom, revealTimestamp } = await service.startGame(code, sessionToken);
        io.to(roomChannel).emit('room:state', publicRoom);

        // Deliver ONLY each participant's own private assignment individually
        const sockets = await io.in(roomChannel).fetchSockets();
        const serverNow = Date.now();
        for (const clientSocket of sockets) {
          const player = room.players.find((p) => p.sessionToken === clientSocket.data.sessionToken);
          const assignment =
            player && player.isParticipating ? buildPrivateAssignment(room, player.id) : null;
          clientSocket.emit('game:reveal', {
            revealTimestamp,
            serverNow,
            assignment,
          });
        }
        ack?.({ ok: true });
      } catch (err) {
        const message = err instanceof RoomServiceError ? err.message : 'Не удалось запустить игру.';
        ack?.({ ok: false, error: message });
      }
    });

    socket.on('disconnect', async () => {
      try {
        // Keep online if another tab for the same session is still connected
        const sockets = await io.in(roomChannel).fetchSockets();
        const stillConnected = sockets.some(
          (s) => s.id !== socket.id && s.data.sessionToken === sessionToken,
        );
        if (!stillConnected && (await store.hasCode(code))) {
          const res = await service.setPlayerOnline(code, sessionToken, false);
          if (res) {
            io.to(roomChannel).emit('room:state', res.room);
          }
        }
      } catch {
        // Ignore cleanup errors on shutdown
      }
    });
  });

  return io;
}
