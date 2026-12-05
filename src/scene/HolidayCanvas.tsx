import { useEffect, useRef, useState } from 'react';
import type { ThemePreset } from '../../shared/types';
import { BACKDROP_META, type BackdropId } from './backdrops';
import { SCENE_THEMES, type MotionLabConfig } from './palettes';
import { SceneController, type SceneMode, type TelemetrySnapshot } from './SceneController';

interface HolidayCanvasProps {
  theme: ThemePreset;
  backdrop: BackdropId;
  sceneMode: SceneMode;
  lobbyPlayerCount: number;
  lastJoinPulseIndex: number | null;
  labConfigOverride: Partial<MotionLabConfig> | null;
  onControllerReady?: (controller: SceneController | null) => void;
  onTelemetry?: (snap: TelemetrySnapshot) => void;
}

export function HolidayCanvas({
  theme,
  backdrop,
  sceneMode,
  lobbyPlayerCount,
  lastJoinPulseIndex,
  labConfigOverride,
  onControllerReady,
  onTelemetry,
}: HolidayCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const controllerRef = useRef<SceneController | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    let ctrl: SceneController | null = null;
    try {
      ctrl = new SceneController(el, {
        initialTheme: theme,
        initialBackdrop: backdrop,
        reducedMotion: mq.matches,
        onTelemetry,
      });
      controllerRef.current = ctrl;
      onControllerReady?.(ctrl);
    } catch (err) {
      console.warn('[HolidayCanvas] WebGL unavailable:', err);
      setWebglFailed(true);
      onControllerReady?.(null);
    }

    const onMqChange = (e: MediaQueryListEvent) => {
      ctrl?.setReducedMotion(e.matches);
    };
    mq.addEventListener('change', onMqChange);

    return () => {
      mq.removeEventListener('change', onMqChange);
      ctrl?.dispose();
      controllerRef.current = null;
      onControllerReady?.(null);
    };
    // Initialize WebGL context once on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    controllerRef.current?.applyConfig({ theme, backdrop });
  }, [theme, backdrop]);

  useEffect(() => {
    if (labConfigOverride) {
      controllerRef.current?.applyConfig(labConfigOverride);
    }
  }, [labConfigOverride]);

  useEffect(() => {
    controllerRef.current?.setMode(sceneMode);
  }, [sceneMode]);

  useEffect(() => {
    if (lobbyPlayerCount > 0 || lastJoinPulseIndex !== null) {
      controllerRef.current?.setLobbyPlayers(
        lobbyPlayerCount,
        lastJoinPulseIndex ?? undefined,
      );
    }
  }, [lobbyPlayerCount, lastJoinPulseIndex]);

  const bgColor =
    theme === 'midnight'
      ? BACKDROP_META[backdrop].voidHex
      : SCENE_THEMES[theme].backgroundHex;

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      data-backdrop={backdrop}
      className="fixed inset-0 z-0 pointer-events-none select-none overflow-hidden"
      style={{ backgroundColor: bgColor }}
    >
      {webglFailed && (
        <div className="w-full h-full flex items-center justify-center opacity-30 text-xs tracking-wide">
          3D-сцена недоступна
        </div>
      )}
    </div>
  );
}
