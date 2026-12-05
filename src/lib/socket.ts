import { io, type Socket } from 'socket.io-client';
import type { ClientToServerEvents, ServerToClientEvents } from '../../shared/types';

export type RoomSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

export function connectRoomSocket(code: string, sessionToken: string): RoomSocket {
  return io({
    auth: {
      code,
      sessionToken,
    },
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 800,
    reconnectionDelayMax: 4000,
  });
}
