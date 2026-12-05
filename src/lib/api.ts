import type {
  CreateRoomInput,
  CreateRoomResponse,
  JoinRoomInput,
  JoinRoomResponse,
  RestoreSessionResponse,
  RoomPreview,
} from '../../shared/types';

export class ApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });
  const data = (await res.json().catch(() => ({}))) as { error?: string } & T;
  if (!res.ok) {
    throw new ApiError(data.error || 'Ошибка запроса к серверу.', res.status);
  }
  return data;
}

export function createRoom(input: CreateRoomInput): Promise<CreateRoomResponse> {
  return requestJson<CreateRoomResponse>('/api/rooms', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function fetchRoomPreview(code: string): Promise<RoomPreview> {
  return requestJson<RoomPreview>(`/api/rooms/${encodeURIComponent(code)}/preview`);
}

export function joinRoom(code: string, input: JoinRoomInput): Promise<JoinRoomResponse> {
  return requestJson<JoinRoomResponse>(`/api/rooms/${encodeURIComponent(code)}/join`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function restoreSession(code: string, sessionToken: string): Promise<RestoreSessionResponse> {
  return requestJson<RestoreSessionResponse>(`/api/rooms/${encodeURIComponent(code)}/session`, {
    headers: {
      'x-session-token': sessionToken,
    },
  });
}
