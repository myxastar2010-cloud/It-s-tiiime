import { useCallback, useEffect, useRef, useState } from 'react';
import { MotionConfig } from 'motion/react';
import type {
  CreateRoomResponse,
  ExclusionPair,
  JoinRoomResponse,
  PrivateAssignment,
  RoomPublicState,
  ThemePreset,
} from '../shared/types';
import { restoreSession } from './lib/api';
import { clearRoomSession, getLastRoomCode, loadRoomSession, saveRoomSession } from './lib/session';
import { connectRoomSocket, type RoomSocket } from './lib/socket';
import { soundEngine } from './lib/sound';
import {
  BACKDROP_META,
  getNextBackdrop,
  pickNextBackdropOnLoad,
  type BackdropId,
} from './scene/backdrops';
import { HolidayCanvas } from './scene/HolidayCanvas';
import { MotionLab } from './scene/MotionLab';
import { DEFAULT_LAB_CONFIG, type MotionLabConfig } from './scene/palettes';
import type { SceneController, SceneMode, TelemetrySnapshot } from './scene/SceneController';
import { CreateRoomModal } from './components/CreateRoomModal';
import { HomeView } from './components/HomeView';
import { JoinRoomModal } from './components/JoinRoomModal';
import { LobbyView } from './components/LobbyView';
import { RevealSequence } from './components/RevealSequence';
import { TelemetryHud } from './components/TelemetryHud';
import { ToastStack, type ToastItem } from './components/Toast';

type AppRoute =
  | { view: 'home'; joinCode?: string }
  | { view: 'room'; code: string };

function parseLocation(): AppRoute {
  const path = window.location.pathname;
  const search = new URLSearchParams(window.location.search);

  const joinMatch = path.match(/^\/join\/(\d{4})\/?$/);
  if (joinMatch) {
    return { view: 'home', joinCode: joinMatch[1] };
  }

  const roomMatch = path.match(/^\/room\/(\d{4})\/?$/);
  if (roomMatch) {
    return { view: 'room', code: roomMatch[1] };
  }

  const queryCode = search.get('code')?.replace(/\D/g, '').slice(0, 4);
  if (queryCode && queryCode.length === 4) {
    return { view: 'home', joinCode: queryCode };
  }

  return { view: 'home' };
}

export function App() {
  const [route, setRoute] = useState<AppRoute>(() => parseLocation());
  const [createOpen, setCreateOpen] = useState(false);
  const [joinOpen, setJoinOpen] = useState(() => {
    const r = parseLocation();
    return r.view === 'home' && Boolean(r.joinCode);
  });
  const [joinInitialCode, setJoinInitialCode] = useState(() => {
    const r = parseLocation();
    return r.view === 'home' ? r.joinCode ?? '' : '';
  });

  const [room, setRoom] = useState<RoomPublicState | null>(null);
  const [playerId, setPlayerId] = useState<string>('');
  const [sessionToken, setSessionToken] = useState<string>('');
  const [assignment, setAssignment] = useState<PrivateAssignment | null>(null);
  const [revealTimestamp, setRevealTimestamp] = useState<number | null>(null);
  const [serverOffsetMs, setServerOffsetMs] = useState(0);
  const [demoRevealActive, setDemoRevealActive] = useState(false);
  const [demoRevealTimestamp, setDemoRevealTimestamp] = useState<number | null>(null);

  const [backdrop, setBackdrop] = useState<BackdropId>(() => pickNextBackdropOnLoad());
  const [theme, setTheme] = useState<ThemePreset>('midnight');
  const [sceneMode, setSceneMode] = useState<SceneMode>('GROW_IDLE');
  const [lastJoinPulseIdx, setLastJoinPulseIdx] = useState<number | null>(null);
  const [telemetry, setTelemetry] = useState<TelemetrySnapshot | null>(null);
  const [muted, setMuted] = useState(() => soundEngine.isMuted());

  const [labOpen, setLabOpen] = useState(() => {
    const sp = new URLSearchParams(window.location.search);
    return sp.get('lab') === '1';
  });
  const [labConfig, setLabConfig] = useState<MotionLabConfig>(() => ({
    ...DEFAULT_LAB_CONFIG,
    backdrop,
  }));

  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [savedRoomCode, setSavedRoomCode] = useState<string | null>(() => getLastRoomCode());

  const controllerRef = useRef<SceneController | null>(null);
  const socketRef = useRef<RoomSocket | null>(null);
  const prevParticipatingCountRef = useRef<number>(0);

  const pushToast = useCallback((message: string, variant: ToastItem['variant'] = 'info') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-2), { id, message, variant }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3000);
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.shiftKey && (e.key === 'D' || e.key === 'd' || e.key === 'В' || e.key === 'в')) {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
        e.preventDefault();
        setLabOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    const onPopState = () => {
      const next = parseLocation();
      setRoute(next);
      if (next.view === 'home') {
        setRoom(null);
        setDemoRevealActive(false);
        setSceneMode('GROW_IDLE');
        if (next.joinCode) {
          setJoinInitialCode(next.joinCode);
          setJoinOpen(true);
        }
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback((path: string, nextRoute: AppRoute) => {
    if (window.location.pathname !== path) {
      window.history.pushState({}, '', path);
    }
    setRoute(nextRoute);
  }, []);

  useEffect(() => {
    if (route.view !== 'room') return;

    const stored = loadRoomSession(route.code);
    if (!stored) {
      setJoinInitialCode(route.code);
      setJoinOpen(true);
      navigate(`/join/${route.code}`, { view: 'home', joinCode: route.code });
      return;
    }

    if (room && room.code === route.code && sessionToken === stored.sessionToken) {
      return;
    }

    let cancelled = false;
    restoreSession(route.code, stored.sessionToken)
      .then((res) => {
        if (cancelled) return;
        setRoom(res.room);
        setPlayerId(res.player.id);
        setSessionToken(stored.sessionToken);
        setTheme(res.room.theme);
        setLabConfig((prev) => ({ ...prev, theme: res.room.theme }));
        prevParticipatingCountRef.current = res.room.players.filter((p) => p.isParticipating).length;

        if (res.room.status === 'revealed') {
          setAssignment(res.assignment);
          setRevealTimestamp(res.room.revealTimestamp);
          saveRoomSession({
            ...stored,
            assignment: res.assignment,
          });
        } else {
          setAssignment(null);
          setSceneMode('LOBBY_ALIVE');
        }
      })
      .catch(() => {
        if (cancelled) return;
        clearRoomSession(route.code);
        setSavedRoomCode(getLastRoomCode());
        pushToast('Сессия не найдена или комната устарела.', 'error');
        navigate('/', { view: 'home' });
      });

    return () => {
      cancelled = true;
    };
  }, [route, room, sessionToken, navigate, pushToast]);

  useEffect(() => {
    if (route.view !== 'room' || !room?.code || !sessionToken) {
      socketRef.current?.disconnect();
      socketRef.current = null;
      return;
    }

    const sock = connectRoomSocket(room.code, sessionToken);
    socketRef.current = sock;

    sock.on('room:state', (nextRoom) => {
      setRoom(nextRoom);
      setTheme(nextRoom.theme);
      setLabConfig((prev) => ({ ...prev, theme: nextRoom.theme }));

      const nextCount = nextRoom.players.filter((p) => p.isParticipating).length;
      if (nextCount > prevParticipatingCountRef.current) {
        setLastJoinPulseIdx(nextCount - 1);
        soundEngine.playJoinSpark();
      }
      prevParticipatingCountRef.current = nextCount;
    });

    sock.on('room:playerJoined', ({ player }) => {
      pushToast(`${player.name} присоединился к игре`, 'success');
    });

    sock.on('room:kicked', ({ reason }) => {
      clearRoomSession(room.code);
      setSavedRoomCode(getLastRoomCode());
      setRoom(null);
      setSessionToken('');
      pushToast(reason, 'error');
      navigate('/', { view: 'home' });
    });

    sock.on('game:reveal', (payload) => {
      const offset = payload.serverNow - Date.now();
      setServerOffsetMs(offset);
      setRevealTimestamp(payload.revealTimestamp);
      setAssignment(payload.assignment);
      saveRoomSession({
        code: room.code,
        sessionToken,
        playerId,
        assignment: payload.assignment,
      });
    });

    return () => {
      sock.disconnect();
      socketRef.current = null;
    };
  }, [route.view, room?.code, sessionToken, playerId, navigate, pushToast]);

  const handleRoomCreated = (res: CreateRoomResponse) => {
    saveRoomSession({
      code: res.room.code,
      sessionToken: res.sessionToken,
      playerId: res.playerId,
    });
    setSavedRoomCode(res.room.code);
    setRoom(res.room);
    setPlayerId(res.playerId);
    setSessionToken(res.sessionToken);
    setTheme(res.room.theme);
    setAssignment(null);
    setRevealTimestamp(null);
    prevParticipatingCountRef.current = res.room.players.filter((p) => p.isParticipating).length;
    setCreateOpen(false);
    setSceneMode('LOBBY_ALIVE');
    navigate(`/room/${res.room.code}`, { view: 'room', code: res.room.code });
  };

  const handleJoinedRoom = (res: JoinRoomResponse) => {
    saveRoomSession({
      code: res.room.code,
      sessionToken: res.sessionToken,
      playerId: res.playerId,
    });
    setSavedRoomCode(res.room.code);
    setRoom(res.room);
    setPlayerId(res.playerId);
    setSessionToken(res.sessionToken);
    setTheme(res.room.theme);
    setAssignment(null);
    setRevealTimestamp(null);
    prevParticipatingCountRef.current = res.room.players.filter((p) => p.isParticipating).length;
    setJoinOpen(false);
    setSceneMode('LOBBY_ALIVE');
    navigate(`/room/${res.room.code}`, { view: 'room', code: res.room.code });
  };

  const emitWithAck = <T,>(
    event: 'host:kickPlayer' | 'host:updateExclusions' | 'host:updateTheme' | 'host:startGame',
    payload?: T,
  ) => {
    return new Promise<{ ok: boolean; error?: string }>((resolve) => {
      const sock = socketRef.current;
      if (!sock || !sock.connected) {
        resolve({ ok: false, error: 'Нет соединения с сервером. Попробуйте через секунду.' });
        return;
      }
      if (event === 'host:startGame') {
        sock.emit('host:startGame', (res) => resolve(res));
      } else if (event === 'host:kickPlayer') {
        sock.emit('host:kickPlayer', payload as { targetPlayerId: string }, (res) => resolve(res));
      } else if (event === 'host:updateExclusions') {
        sock.emit('host:updateExclusions', payload as { exclusions: ExclusionPair[] }, (res) =>
          resolve(res),
        );
      } else if (event === 'host:updateTheme') {
        sock.emit('host:updateTheme', payload as { theme: ThemePreset }, (res) => resolve(res));
      }
    });
  };

  const participatingCount = room ? room.players.filter((p) => p.isParticipating).length : 0;
  const onHomeScreen = route.view === 'home' && !demoRevealActive;

  return (
    <MotionConfig reducedMotion="user">
      <div className="relative min-h-[100dvh] w-full overflow-x-hidden">
        <HolidayCanvas
          theme={theme}
          backdrop={backdrop}
          sceneMode={sceneMode}
          lobbyPlayerCount={room ? participatingCount : 0}
          lastJoinPulseIndex={lastJoinPulseIdx}
          labConfigOverride={labConfig}
          onControllerReady={(ctrl) => {
            controllerRef.current = ctrl;
          }}
          onTelemetry={setTelemetry}
        />

        <TelemetryHud
          telemetry={telemetry}
          backdrop={backdrop}
          muted={muted}
          labOpen={labOpen}
          savedRoomCode={savedRoomCode}
          showSavedRoomShortcut={onHomeScreen}
          onReturnToSavedRoom={(code) => {
            soundEngine.playClick();
            navigate(`/room/${code}`, { view: 'room', code });
          }}
          onCycleBackdrop={() => {
            soundEngine.playClick();
            const next = getNextBackdrop(backdrop);
            setBackdrop(next);
            setLabConfig((prev) => ({ ...prev, backdrop: next }));
            pushToast(`Фон: ${BACKDROP_META[next].label}`);
          }}
          onToggleMute={() => {
            const next = !muted;
            soundEngine.setMuted(next);
            setMuted(next);
            if (!next) soundEngine.playClick();
          }}
          onReplayGrowth={() => {
            soundEngine.playClick();
            controllerRef.current?.replayGrowth();
          }}
          onToggleLab={() => {
            soundEngine.playClick();
            setLabOpen((v) => !v);
          }}
        />

        {demoRevealActive ? (
          <RevealSequence
            assignment={{
              receiverId: 'demo',
              receiverName: 'Алиса Морозова',
              receiverWishlist: 'Керамическая кружка ручной работы и вкусный травяной чай.',
              roomTitle: 'Тест жеребьёвки',
              budget: 'до 2000 ₽',
              exchangeDate: '2026-12-31',
              theme,
            }}
            roomTitle="Тест жеребьёвки"
            participatingCount={8}
            revealTimestamp={demoRevealTimestamp}
            serverOffsetMs={0}
            onSceneModeChange={setSceneMode}
            onExitHome={() => {
              setDemoRevealActive(false);
              setSceneMode('GROW_IDLE');
              controllerRef.current?.replayGrowth();
            }}
            onToast={(m) => pushToast(m, 'success')}
          />
        ) : route.view === 'room' && room ? (
          room.status === 'revealed' ? (
            <RevealSequence
              assignment={assignment}
              roomTitle={room.title}
              participatingCount={participatingCount}
              revealTimestamp={revealTimestamp}
              serverOffsetMs={serverOffsetMs}
              onSceneModeChange={setSceneMode}
              onExitHome={() => {
                setRoom(null);
                setSceneMode('GROW_IDLE');
                navigate('/', { view: 'home' });
              }}
              onToast={(m) => pushToast(m, 'success')}
            />
          ) : (
            <LobbyView
              room={room}
              currentPlayerId={playerId}
              onCopyToast={(m) => pushToast(m, 'success')}
              onLeaveRoom={() => {
                soundEngine.playClick();
                setRoom(null);
                setSceneMode('GROW_IDLE');
                navigate('/', { view: 'home' });
              }}
              onKickPlayer={(targetPlayerId) =>
                emitWithAck('host:kickPlayer', { targetPlayerId })
              }
              onSaveExclusions={(exclusions) =>
                emitWithAck('host:updateExclusions', { exclusions })
              }
              onChangeTheme={(nextTheme) =>
                emitWithAck('host:updateTheme', { theme: nextTheme })
              }
              onStartGame={() => emitWithAck('host:startGame')}
            />
          )
        ) : (
          <HomeView
            onOpenCreate={() => {
              soundEngine.playClick();
              setCreateOpen(true);
            }}
            onOpenJoin={() => {
              soundEngine.playClick();
              setJoinInitialCode('');
              setJoinOpen(true);
            }}
          />
        )}

        <CreateRoomModal
          open={createOpen}
          currentTheme={theme}
          onThemePreview={(next) => {
            setTheme(next);
            setLabConfig((prev) => ({ ...prev, theme: next }));
          }}
          onClose={() => setCreateOpen(false)}
          onCreated={handleRoomCreated}
        />

        <JoinRoomModal
          open={joinOpen}
          initialCode={joinInitialCode}
          onClose={() => {
            setJoinOpen(false);
            if (window.location.pathname.startsWith('/join/')) {
              navigate('/', { view: 'home' });
            }
          }}
          onJoined={handleJoinedRoom}
        />

        <MotionLab
          open={labOpen}
          config={labConfig}
          onChange={(next) => {
            setLabConfig(next);
            setTheme(next.theme);
            setBackdrop(next.backdrop);
          }}
          onReplayGrowth={() => controllerRef.current?.replayGrowth()}
          onTestReveal={() => {
            setCreateOpen(false);
            setJoinOpen(false);
            setDemoRevealTimestamp(Date.now());
            setDemoRevealActive(true);
          }}
          onClose={() => setLabOpen(false)}
        />

        <ToastStack items={toasts} />
      </div>
    </MotionConfig>
  );
}

export default App;
