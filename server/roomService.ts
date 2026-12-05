import crypto from 'node:crypto';
import { z } from 'zod';
import type {
  CreateRoomInput,
  CreateRoomResponse,
  ExclusionPair,
  JoinRoomInput,
  JoinRoomResponse,
  PlayerPublic,
  PrivateAssignment,
  RestoreSessionResponse,
  RoomPreview,
  RoomPublicState,
  ThemePreset,
} from '../shared/types';
import { computeDerangement, DerangementError } from './derangement';
import { ROOM_TTL_MS, type InternalPlayer, type InternalRoom, type RoomStore } from './store';

export class RoomServiceError extends Error {
  readonly statusCode: number;

  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = 'RoomServiceError';
    this.statusCode = statusCode;
  }
}

const themeSchema = z.enum(['midnight', 'frost', 'amber']);

const createRoomSchema = z.object({
  hostName: z
    .string()
    .trim()
    .min(2, 'Имя организатора должно быть от 2 до 30 символов.')
    .max(30, 'Имя организатора должно быть от 2 до 30 символов.'),
  maxPlayers: z.coerce
    .number()
    .int()
    .min(3, 'Минимум 3 участника.')
    .max(60, 'Максимум 60 участников.'),
  organizerParticipates: z.boolean().default(true),
  title: z.string().trim().max(60, 'Название комнаты не длиннее 60 символов.').optional(),
  budget: z.string().trim().max(40, 'Бюджет не длиннее 40 символов.').optional(),
  exchangeDate: z.string().trim().max(24).optional(),
  wishlistEnabled: z.boolean().default(true),
  theme: themeSchema.default('midnight'),
  hostWishlist: z.string().trim().max(200, 'Пожелание не длиннее 200 символов.').optional(),
});

const joinRoomSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Имя должно быть от 2 до 30 символов.')
    .max(30, 'Имя должно быть от 2 до 30 символов.'),
  wishlist: z.string().trim().max(200, 'Пожелание не длиннее 200 символов.').optional(),
});

function normalizeCode(code: string): string {
  return code.replace(/\D/g, '').slice(0, 4);
}

function toPublicPlayer(p: InternalPlayer): PlayerPublic {
  return {
    id: p.id,
    name: p.name,
    isHost: p.isHost,
    isParticipating: p.isParticipating,
    online: p.online,
    hasWishlist: p.wishlist.trim().length > 0,
    joinedAt: p.joinedAt,
  };
}

export function toPublicRoom(room: InternalRoom): RoomPublicState {
  return {
    code: room.code,
    title: room.title,
    maxPlayers: room.maxPlayers,
    budget: room.budget,
    exchangeDate: room.exchangeDate,
    wishlistEnabled: room.wishlistEnabled,
    theme: room.theme,
    status: room.status,
    revealTimestamp: room.revealTimestamp,
    players: room.players.map(toPublicPlayer),
    exclusions: room.exclusions,
    createdAt: room.createdAt,
  };
}

export function buildPrivateAssignment(
  room: InternalRoom,
  giverId: string,
): PrivateAssignment | null {
  if (room.status !== 'revealed') return null;
  const receiverId = room.assignments[giverId];
  if (!receiverId) return null;
  const receiver = room.players.find((p) => p.id === receiverId);
  if (!receiver) return null;

  return {
    receiverId: receiver.id,
    receiverName: receiver.name,
    receiverWishlist: room.wishlistEnabled ? receiver.wishlist : '',
    roomTitle: room.title,
    budget: room.budget,
    exchangeDate: room.exchangeDate,
    theme: room.theme,
  };
}

export class RoomService {
  constructor(private readonly store: RoomStore) {}

  private async generateUniqueCode(): Promise<string> {
    for (let i = 0; i < 64; i++) {
      const code = String(crypto.randomInt(1000, 10000));
      if (!(await this.store.hasCode(code))) {
        return code;
      }
    }
    throw new RoomServiceError('Не удалось выделить код комнаты. Попробуйте снова.', 503);
  }

  async createRoom(rawInput: CreateRoomInput): Promise<CreateRoomResponse> {
    const parsed = createRoomSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw new RoomServiceError(parsed.error.issues[0]?.message ?? 'Некорректные данные комнаты.', 400);
    }

    const input = parsed.data;
    const code = await this.generateUniqueCode();
    const now = Date.now();
    const hostId = crypto.randomUUID();
    const sessionToken = crypto.randomBytes(24).toString('hex');

    const hostPlayer: InternalPlayer = {
      id: hostId,
      name: input.hostName,
      sessionToken,
      isHost: true,
      isParticipating: input.organizerParticipates,
      wishlist: input.wishlistEnabled && input.organizerParticipates ? input.hostWishlist ?? '' : '',
      online: false,
      joinedAt: now,
    };

    const room: InternalRoom = {
      code,
      title: input.title && input.title.length > 0 ? input.title : 'Тайный Санта',
      maxPlayers: input.maxPlayers,
      budget: input.budget ?? '',
      exchangeDate: input.exchangeDate ?? '',
      wishlistEnabled: input.wishlistEnabled,
      theme: input.theme,
      status: 'lobby',
      revealTimestamp: null,
      players: [hostPlayer],
      exclusions: [],
      assignments: {},
      createdAt: now,
      expiresAt: now + ROOM_TTL_MS,
    };

    await this.store.save(room);
    return {
      room: toPublicRoom(room),
      sessionToken,
      playerId: hostId,
    };
  }

  async getRoomPreview(rawCode: string): Promise<RoomPreview> {
    const code = normalizeCode(rawCode);
    if (code.length !== 4) {
      throw new RoomServiceError('Введите 4-значный код комнаты.', 400);
    }
    const room = await this.store.get(code);
    if (!room) {
      throw new RoomServiceError('Комната с таким кодом не найдена.', 404);
    }
    const participatingCount = room.players.filter((p) => p.isParticipating).length;
    return {
      exists: true,
      code: room.code,
      title: room.title,
      status: room.status,
      maxPlayers: room.maxPlayers,
      participatingCount,
      wishlistEnabled: room.wishlistEnabled,
      theme: room.theme,
      isFull: participatingCount >= room.maxPlayers,
    };
  }

  async joinRoom(rawCode: string, rawInput: JoinRoomInput): Promise<JoinRoomResponse & { joinedPlayer: PlayerPublic }> {
    const code = normalizeCode(rawCode);
    if (code.length !== 4) {
      throw new RoomServiceError('Код комнаты должен состоять из 4 цифр.', 400);
    }

    const parsed = joinRoomSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw new RoomServiceError(parsed.error.issues[0]?.message ?? 'Проверьте введённые данные.', 400);
    }

    const room = await this.store.get(code);
    if (!room) {
      throw new RoomServiceError('Комната с таким кодом не найдена.', 404);
    }
    if (room.status !== 'lobby') {
      throw new RoomServiceError('Жеребьёвка в этой комнате уже прошла.', 409);
    }

    const participatingCount = room.players.filter((p) => p.isParticipating).length;
    if (participatingCount >= room.maxPlayers) {
      throw new RoomServiceError('В комнате уже достигнут лимит участников.', 409);
    }

    const normalizedName = parsed.data.name.toLocaleLowerCase('ru-RU');
    const duplicate = room.players.some(
      (p) => p.name.toLocaleLowerCase('ru-RU') === normalizedName,
    );
    if (duplicate) {
      throw new RoomServiceError('Участник с таким именем уже есть в комнате.', 409);
    }

    const playerId = crypto.randomUUID();
    const sessionToken = crypto.randomBytes(24).toString('hex');
    const newPlayer: InternalPlayer = {
      id: playerId,
      name: parsed.data.name,
      sessionToken,
      isHost: false,
      isParticipating: true,
      wishlist: room.wishlistEnabled ? parsed.data.wishlist ?? '' : '',
      online: false,
      joinedAt: Date.now(),
    };

    room.players.push(newPlayer);
    room.expiresAt = Date.now() + ROOM_TTL_MS;
    await this.store.save(room);

    return {
      room: toPublicRoom(room),
      sessionToken,
      playerId,
      joinedPlayer: toPublicPlayer(newPlayer),
    };
  }

  async restoreSession(rawCode: string, sessionToken: string): Promise<RestoreSessionResponse> {
    const code = normalizeCode(rawCode);
    if (code.length !== 4 || !sessionToken) {
      throw new RoomServiceError('Сессия не найдена.', 401);
    }
    const room = await this.store.get(code);
    if (!room) {
      throw new RoomServiceError('Комната не найдена или истёк срок её действия.', 404);
    }
    const player = room.players.find((p) => p.sessionToken === sessionToken);
    if (!player) {
      throw new RoomServiceError('Сессия не принадлежит этой комнате.', 401);
    }

    return {
      room: toPublicRoom(room),
      player: toPublicPlayer(player),
      assignment: player.isParticipating ? buildPrivateAssignment(room, player.id) : null,
    };
  }

  async setPlayerOnline(rawCode: string, sessionToken: string, online: boolean): Promise<{
    room: RoomPublicState;
    player: InternalPlayer;
  } | null> {
    const code = normalizeCode(rawCode);
    const room = await this.store.get(code);
    if (!room) return null;
    const player = room.players.find((p) => p.sessionToken === sessionToken);
    if (!player) return null;

    player.online = online;
    await this.store.save(room);
    return { room: toPublicRoom(room), player };
  }

  async kickPlayer(
    rawCode: string,
    hostToken: string,
    targetPlayerId: string,
  ): Promise<{ room: RoomPublicState; kickedToken: string }> {
    const code = normalizeCode(rawCode);
    const room = await this.store.get(code);
    if (!room) throw new RoomServiceError('Комната не найдена.', 404);

    const host = room.players.find((p) => p.sessionToken === hostToken && p.isHost);
    if (!host) throw new RoomServiceError('Только организатор может удалять участников.', 403);
    if (room.status !== 'lobby') {
      throw new RoomServiceError('Нельзя удалять участников после старта игры.', 409);
    }
    if (targetPlayerId === host.id) {
      throw new RoomServiceError('Организатор не может удалить сам себя.', 400);
    }

    const idx = room.players.findIndex((p) => p.id === targetPlayerId);
    if (idx === -1) throw new RoomServiceError('Участник не найден.', 404);

    const [removed] = room.players.splice(idx, 1);
    room.exclusions = room.exclusions.filter(
      (ex) => ex.giverId !== targetPlayerId && ex.excludedReceiverId !== targetPlayerId,
    );
    await this.store.save(room);

    return { room: toPublicRoom(room), kickedToken: removed.sessionToken };
  }

  async updateExclusions(
    rawCode: string,
    hostToken: string,
    exclusions: ExclusionPair[],
  ): Promise<RoomPublicState> {
    const code = normalizeCode(rawCode);
    const room = await this.store.get(code);
    if (!room) throw new RoomServiceError('Комната не найдена.', 404);

    const host = room.players.find((p) => p.sessionToken === hostToken && p.isHost);
    if (!host) throw new RoomServiceError('Только организатор может настраивать исключения.', 403);
    if (room.status !== 'lobby') {
      throw new RoomServiceError('Исключения можно менять только до старта игры.', 409);
    }

    const participantIds = new Set(room.players.filter((p) => p.isParticipating).map((p) => p.id));
    const dedup = new Map<string, ExclusionPair>();
    for (const pair of exclusions) {
      if (
        pair.giverId !== pair.excludedReceiverId &&
        participantIds.has(pair.giverId) &&
        participantIds.has(pair.excludedReceiverId)
      ) {
        dedup.set(`${pair.giverId}->${pair.excludedReceiverId}`, pair);
      }
    }

    const cleanExclusions = Array.from(dedup.values());
    // Validate feasibility immediately if >= 3 participants so host gets instant feedback
    if (participantIds.size >= 3) {
      try {
        computeDerangement(Array.from(participantIds), cleanExclusions);
      } catch (err) {
        if (err instanceof DerangementError) {
          throw new RoomServiceError(err.message, 400);
        }
        throw err;
      }
    }

    room.exclusions = cleanExclusions;
    await this.store.save(room);
    return toPublicRoom(room);
  }

  async updateTheme(
    rawCode: string,
    hostToken: string,
    theme: ThemePreset,
  ): Promise<RoomPublicState> {
    const parsedTheme = themeSchema.safeParse(theme);
    if (!parsedTheme.success) {
      throw new RoomServiceError('Неизвестная тема.', 400);
    }
    const code = normalizeCode(rawCode);
    const room = await this.store.get(code);
    if (!room) throw new RoomServiceError('Комната не найдена.', 404);

    const host = room.players.find((p) => p.sessionToken === hostToken && p.isHost);
    if (!host) throw new RoomServiceError('Только организатор может менять тему комнаты.', 403);

    room.theme = parsedTheme.data;
    await this.store.save(room);
    return toPublicRoom(room);
  }

  async startGame(rawCode: string, hostToken: string): Promise<{
    room: InternalRoom;
    publicRoom: RoomPublicState;
    revealTimestamp: number;
  }> {
    const code = normalizeCode(rawCode);
    const room = await this.store.get(code);
    if (!room) throw new RoomServiceError('Комната не найдена.', 404);

    const host = room.players.find((p) => p.sessionToken === hostToken && p.isHost);
    if (!host) throw new RoomServiceError('Только организатор может запустить жеребьёвку.', 403);
    if (room.status === 'revealed') {
      throw new RoomServiceError('Жеребьёвка уже запущена.', 409);
    }

    const participants = room.players.filter((p) => p.isParticipating);
    if (participants.length < 3) {
      throw new RoomServiceError('Для старта нужно минимум 3 участника.', 400);
    }

    let assignments: Record<string, string>;
    try {
      assignments = computeDerangement(
        participants.map((p) => p.id),
        room.exclusions,
      );
    } catch (err) {
      if (err instanceof DerangementError) {
        throw new RoomServiceError(err.message, 400);
      }
      throw err;
    }

    const revealTimestamp = Date.now() + 350;
    room.assignments = assignments;
    room.status = 'revealed';
    room.revealTimestamp = revealTimestamp;
    room.expiresAt = Date.now() + ROOM_TTL_MS;
    await this.store.save(room);

    return {
      room,
      publicRoom: toPublicRoom(room),
      revealTimestamp,
    };
  }
}
