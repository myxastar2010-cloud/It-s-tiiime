export type ThemePreset = 'midnight' | 'frost' | 'amber';

export type RoomStatus = 'lobby' | 'revealed';

export interface ExclusionPair {
  giverId: string;
  excludedReceiverId: string;
}

export interface PlayerPublic {
  id: string;
  name: string;
  isHost: boolean;
  isParticipating: boolean;
  online: boolean;
  hasWishlist: boolean;
  joinedAt: number;
}

export interface RoomPublicState {
  code: string;
  title: string;
  maxPlayers: number;
  budget: string;
  exchangeDate: string;
  wishlistEnabled: boolean;
  theme: ThemePreset;
  status: RoomStatus;
  revealTimestamp: number | null;
  players: PlayerPublic[];
  exclusions: ExclusionPair[];
  createdAt: number;
}

export interface PrivateAssignment {
  receiverId: string;
  receiverName: string;
  receiverWishlist: string;
  roomTitle: string;
  budget: string;
  exchangeDate: string;
  theme: ThemePreset;
}

export interface RoomPreview {
  exists: boolean;
  code: string;
  title: string;
  status: RoomStatus;
  maxPlayers: number;
  participatingCount: number;
  wishlistEnabled: boolean;
  theme: ThemePreset;
  isFull: boolean;
}

export interface CreateRoomInput {
  hostName: string;
  maxPlayers: number;
  organizerParticipates: boolean;
  title?: string;
  budget?: string;
  exchangeDate?: string;
  wishlistEnabled?: boolean;
  theme?: ThemePreset;
  hostWishlist?: string;
}

export interface CreateRoomResponse {
  room: RoomPublicState;
  sessionToken: string;
  playerId: string;
}

export interface JoinRoomInput {
  name: string;
  wishlist?: string;
}

export interface JoinRoomResponse {
  room: RoomPublicState;
  sessionToken: string;
  playerId: string;
}

export interface RestoreSessionResponse {
  room: RoomPublicState;
  player: PlayerPublic;
  assignment: PrivateAssignment | null;
}

export interface GameRevealPayload {
  revealTimestamp: number;
  serverNow: number;
  assignment: PrivateAssignment | null;
}

export interface ServerToClientEvents {
  'room:state': (room: RoomPublicState) => void;
  'room:playerJoined': (payload: { player: PlayerPublic; participatingCount: number }) => void;
  'room:kicked': (payload: { reason: string }) => void;
  'game:reveal': (payload: GameRevealPayload) => void;
  'room:error': (payload: { message: string }) => void;
}

export interface ClientToServerEvents {
  'host:kickPlayer': (
    payload: { targetPlayerId: string },
    ack?: (res: { ok: boolean; error?: string }) => void,
  ) => void;
  'host:updateExclusions': (
    payload: { exclusions: ExclusionPair[] },
    ack?: (res: { ok: boolean; error?: string }) => void,
  ) => void;
  'host:updateTheme': (
    payload: { theme: ThemePreset },
    ack?: (res: { ok: boolean; error?: string }) => void,
  ) => void;
  'host:startGame': (ack?: (res: { ok: boolean; error?: string }) => void) => void;
}
