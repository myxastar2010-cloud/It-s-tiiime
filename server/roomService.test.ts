import { describe, expect, it } from 'vitest';
import { RoomService, RoomServiceError } from './roomService';
import { LocalRoomStore } from './store';

describe('RoomService', () => {
  function setup() {
    const store = new LocalRoomStore(null);
    const service = new RoomService(store);
    return { store, service };
  }

  it('creates a room with 4-digit code and strips private fields from public state', async () => {
    const { service } = setup();
    const created = await service.createRoom({
      hostName: 'Евгений',
      maxPlayers: 12,
      organizerParticipates: true,
      title: 'Новый год',
      budget: 'до 2000 ₽',
      wishlistEnabled: true,
      hostWishlist: 'Тёплый шарф',
    });

    expect(created.room.code).toMatch(/^\d{4}$/);
    expect(Number(created.room.code)).toBeGreaterThanOrEqual(1000);
    expect(Number(created.room.code)).toBeLessThanOrEqual(9999);
    expect(created.room.players).toHaveLength(1);
    expect(created.room.players[0].hasWishlist).toBe(true);
    // Public state must never include sessionToken, wishlist text, or assignments
    expect(JSON.stringify(created.room)).not.toContain(created.sessionToken);
    expect(JSON.stringify(created.room)).not.toContain('Тёплый шарф');
  });

  it('enforces duplicate name rejection, capacity limit, and non-participating host', async () => {
    const { service } = setup();
    const host = await service.createRoom({
      hostName: 'Ведущий',
      maxPlayers: 3,
      organizerParticipates: false,
      wishlistEnabled: true,
    });

    const p1 = await service.joinRoom(host.room.code, { name: 'Аня', wishlist: 'Книга' });
    await expect(
      service.joinRoom(host.room.code, { name: 'аня' }),
    ).rejects.toThrow(RoomServiceError);

    const p2 = await service.joinRoom(host.room.code, { name: 'Боря', wishlist: 'Кофе' });
    const p3 = await service.joinRoom(host.room.code, { name: 'Вика', wishlist: 'Свеча' });

    // Room capacity is 3 participating players; non-participating host does not occupy a slot
    expect(p3.room.players).toHaveLength(4);
    await expect(
      service.joinRoom(host.room.code, { name: 'Глеб' }),
    ).rejects.toThrow(/лимит/i);

    // Start game and verify strict privacy per token
    const started = await service.startGame(host.room.code, host.sessionToken);
    expect(started.publicRoom.status).toBe('revealed');
    expect(JSON.stringify(started.publicRoom)).not.toContain('assignments');

    const hostRestore = await service.restoreSession(host.room.code, host.sessionToken);
    expect(hostRestore.assignment).toBeNull();

    const aRestore = await service.restoreSession(host.room.code, p1.sessionToken);
    const bRestore = await service.restoreSession(host.room.code, p2.sessionToken);
    const cRestore = await service.restoreSession(host.room.code, p3.sessionToken);

    const assignedIds = [
      aRestore.assignment!.receiverId,
      bRestore.assignment!.receiverId,
      cRestore.assignment!.receiverId,
    ];
    expect(new Set(assignedIds).size).toBe(3);
    expect(aRestore.assignment!.receiverId).not.toBe(p1.playerId);
    expect(bRestore.assignment!.receiverId).not.toBe(p2.playerId);
    expect(cRestore.assignment!.receiverId).not.toBe(p3.playerId);
  });

  it('prevents starting with fewer than 3 participants and cleans exclusions on kick', async () => {
    const { service } = setup();
    const host = await service.createRoom({
      hostName: 'Макс',
      maxPlayers: 10,
      organizerParticipates: true,
    });
    const p2 = await service.joinRoom(host.room.code, { name: 'Оля' });

    await expect(service.startGame(host.room.code, host.sessionToken)).rejects.toThrow(
      /минимум 3/i,
    );

    const p3 = await service.joinRoom(host.room.code, { name: 'Дима' });
    await service.updateExclusions(host.room.code, host.sessionToken, [
      { giverId: host.playerId, excludedReceiverId: p2.playerId },
    ]);

    const kicked = await service.kickPlayer(host.room.code, host.sessionToken, p2.playerId);
    expect(kicked.room.players.map((p) => p.id)).toEqual([host.playerId, p3.playerId]);
    expect(kicked.room.exclusions).toEqual([]);
  });
});
