import type { PrivateAssignment } from '../../shared/types';

export interface StoredSession {
  code: string;
  sessionToken: string;
  playerId: string;
  assignment?: PrivateAssignment | null;
}

const SESSION_PREFIX = 'its_tiiime_room_';
const LAST_ROOM_KEY = 'its_tiiime_last_room';

export function saveRoomSession(session: StoredSession): void {
  try {
    localStorage.setItem(`${SESSION_PREFIX}${session.code}`, JSON.stringify(session));
    localStorage.setItem(LAST_ROOM_KEY, session.code);
  } catch {
    // ignore storage quota errors
  }
}

export function loadRoomSession(code: string): StoredSession | null {
  try {
    const raw = localStorage.getItem(`${SESSION_PREFIX}${code}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredSession;
    if (!parsed?.sessionToken || parsed.code !== code) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function clearRoomSession(code: string): void {
  try {
    localStorage.removeItem(`${SESSION_PREFIX}${code}`);
    if (localStorage.getItem(LAST_ROOM_KEY) === code) {
      localStorage.removeItem(LAST_ROOM_KEY);
    }
  } catch {
    // ignore
  }
}

export function getLastRoomCode(): string | null {
  try {
    return localStorage.getItem(LAST_ROOM_KEY);
  } catch {
    return null;
  }
}
