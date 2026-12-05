import fs from 'node:fs/promises';
import path from 'node:path';
import { Pool } from 'pg';
import type { ExclusionPair, RoomStatus, ThemePreset } from '../shared/types';

export const ROOM_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

export interface InternalPlayer {
  id: string;
  name: string;
  sessionToken: string;
  isHost: boolean;
  isParticipating: boolean;
  wishlist: string;
  online: boolean;
  joinedAt: number;
}

export interface InternalRoom {
  code: string;
  title: string;
  maxPlayers: number;
  budget: string;
  exchangeDate: string;
  wishlistEnabled: boolean;
  theme: ThemePreset;
  status: RoomStatus;
  revealTimestamp: number | null;
  players: InternalPlayer[];
  exclusions: ExclusionPair[];
  assignments: Record<string, string>;
  createdAt: number;
  expiresAt: number;
}

export interface RoomStore {
  readonly kind: 'postgres' | 'local';
  init(): Promise<void>;
  get(code: string): Promise<InternalRoom | null>;
  save(room: InternalRoom): Promise<void>;
  delete(code: string): Promise<void>;
  hasCode(code: string): Promise<boolean>;
  purgeExpired(): Promise<number>;
  close(): Promise<void>;
}

export class PostgresRoomStore implements RoomStore {
  readonly kind = 'postgres' as const;
  private pool: Pool;

  constructor(databaseUrl: string) {
    this.pool = new Pool({
      connectionString: databaseUrl,
      ssl: databaseUrl.includes('localhost') || databaseUrl.includes('127.0.0.1')
        ? false
        : { rejectUnauthorized: false },
    });
  }

  async init(): Promise<void> {
    await this.pool.query(`
      CREATE TABLE IF NOT EXISTS santa_rooms (
        code VARCHAR(4) PRIMARY KEY,
        data JSONB NOT NULL,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        expires_at TIMESTAMPTZ NOT NULL
      );
    `);
    await this.pool.query(`
      CREATE INDEX IF NOT EXISTS idx_santa_rooms_expires ON santa_rooms (expires_at);
    `);
  }

  async get(code: string): Promise<InternalRoom | null> {
    const res = await this.pool.query<{ data: InternalRoom }>(
      'SELECT data FROM santa_rooms WHERE code = $1 AND expires_at > NOW()',
      [code],
    );
    return res.rows[0]?.data ?? null;
  }

  async save(room: InternalRoom): Promise<void> {
    const expiresAt = new Date(room.expiresAt || Date.now() + ROOM_TTL_MS);
    await this.pool.query(
      `
      INSERT INTO santa_rooms (code, data, updated_at, expires_at)
      VALUES ($1, $2::jsonb, NOW(), $3)
      ON CONFLICT (code)
      DO UPDATE SET data = EXCLUDED.data, updated_at = NOW(), expires_at = EXCLUDED.expires_at
      `,
      [room.code, JSON.stringify(room), expiresAt],
    );
  }

  async delete(code: string): Promise<void> {
    await this.pool.query('DELETE FROM santa_rooms WHERE code = $1', [code]);
  }

  async hasCode(code: string): Promise<boolean> {
    const res = await this.pool.query(
      'SELECT 1 FROM santa_rooms WHERE code = $1 AND expires_at > NOW() LIMIT 1',
      [code],
    );
    return (res.rowCount ?? 0) > 0;
  }

  async purgeExpired(): Promise<number> {
    const res = await this.pool.query('DELETE FROM santa_rooms WHERE expires_at <= NOW()');
    return res.rowCount ?? 0;
  }

  async close(): Promise<void> {
    await this.pool.end();
  }
}

export class LocalRoomStore implements RoomStore {
  readonly kind = 'local' as const;
  private rooms = new Map<string, InternalRoom>();
  private persistPath: string | null;
  private writeQueue: Promise<void> = Promise.resolve();

  constructor(persistPath: string | null = null) {
    this.persistPath = persistPath;
  }

  async init(): Promise<void> {
    if (!this.persistPath) return;
    try {
      const raw = await fs.readFile(this.persistPath, 'utf8');
      const parsed = JSON.parse(raw) as InternalRoom[];
      const now = Date.now();
      for (const room of parsed) {
        if (room && room.code && room.expiresAt > now) {
          // Reset ephemeral socket online flags on server boot
          for (const p of room.players) p.online = false;
          this.rooms.set(room.code, room);
        }
      }
    } catch {
      // No snapshot yet — clean start
    }
  }

  private schedulePersist(): void {
    if (!this.persistPath) return;
    const filePath = this.persistPath;
    const snapshot = JSON.stringify(Array.from(this.rooms.values()));
    this.writeQueue = this.writeQueue
      .then(async () => {
        await fs.mkdir(path.dirname(filePath), { recursive: true });
        const tmpPath = `${filePath}.tmp`;
        await fs.writeFile(tmpPath, snapshot, 'utf8');
        await fs.rename(tmpPath, filePath);
      })
      .catch(() => {
        // Ignore non-fatal local snapshot write issues
      });
  }

  async get(code: string): Promise<InternalRoom | null> {
    const room = this.rooms.get(code);
    if (!room) return null;
    if (room.expiresAt <= Date.now()) {
      this.rooms.delete(code);
      this.schedulePersist();
      return null;
    }
    return structuredClone(room);
  }

  async save(room: InternalRoom): Promise<void> {
    this.rooms.set(room.code, structuredClone(room));
    this.schedulePersist();
  }

  async delete(code: string): Promise<void> {
    this.rooms.delete(code);
    this.schedulePersist();
  }

  async hasCode(code: string): Promise<boolean> {
    const room = this.rooms.get(code);
    if (!room) return false;
    if (room.expiresAt <= Date.now()) {
      this.rooms.delete(code);
      return false;
    }
    return true;
  }

  async purgeExpired(): Promise<number> {
    const now = Date.now();
    let count = 0;
    for (const [code, room] of this.rooms.entries()) {
      if (room.expiresAt <= now) {
        this.rooms.delete(code);
        count++;
      }
    }
    if (count > 0) this.schedulePersist();
    return count;
  }

  async close(): Promise<void> {
    await this.writeQueue;
  }
}

export async function createRoomStore(): Promise<RoomStore> {
  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (databaseUrl) {
    try {
      const pgStore = new PostgresRoomStore(databaseUrl);
      await pgStore.init();
      return pgStore;
    } catch (err) {
      console.warn('[store] PostgreSQL unavailable, falling back to local store:', err);
    }
  }
  const persistFile =
    process.env.NODE_ENV === 'test' ? null : path.resolve(process.cwd(), '.data', 'rooms.json');
  const local = new LocalRoomStore(persistFile);
  await local.init();
  return local;
}
