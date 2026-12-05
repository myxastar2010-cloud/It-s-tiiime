import { ArrowRight, Layers, RotateCcw, SlidersHorizontal, Volume2, VolumeX } from 'lucide-react';
import { BACKDROP_META, type BackdropId } from '../scene/backdrops';
import type { TelemetrySnapshot } from '../scene/SceneController';

interface TelemetryHudProps {
  telemetry: TelemetrySnapshot | null;
  backdrop: BackdropId;
  muted: boolean;
  labOpen: boolean;
  savedRoomCode: string | null;
  showSavedRoomShortcut: boolean;
  onReturnToSavedRoom: (code: string) => void;
  onCycleBackdrop: () => void;
  onToggleMute: () => void;
  onReplayGrowth: () => void;
  onToggleLab: () => void;
}

export function TelemetryHud({
  telemetry,
  backdrop,
  muted,
  labOpen,
  savedRoomCode,
  showSavedRoomShortcut,
  onReturnToSavedRoom,
  onCycleBackdrop,
  onToggleMute,
  onReplayGrowth,
  onToggleLab,
}: TelemetryHudProps) {
  const backdropLabel = BACKDROP_META[backdrop].label;

  return (
    <>
      {/* Top-left optional saved room pill (clean, zero scene overlap) */}
      {showSavedRoomShortcut && savedRoomCode && (
        <div className="fixed top-4 left-4 sm:top-5 sm:left-6 z-30">
          <button
            type="button"
            onClick={() => onReturnToSavedRoom(savedRoomCode)}
            className="glass-panel min-h-[40px] px-3.5 rounded-full text-xs sm:text-[13px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <span>
              Комната{' '}
              <strong className="font-semibold tabular-nums text-[var(--text-primary)]">
                {savedRoomCode}
              </strong>
            </span>
            <ArrowRight className="w-3.5 h-3.5 text-[var(--text-secondary)]" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Top-right single cohesive frosted segmented pill */}
      <div className="fixed top-4 right-4 sm:top-5 sm:right-6 z-30 glass-panel rounded-full p-1 flex items-center gap-0.5">
        <button
          type="button"
          onClick={onCycleBackdrop}
          aria-label={`Сменить фон (${backdropLabel})`}
          title={`Фон: ${backdropLabel} — нажми для смены`}
          className="min-h-[38px] px-3 rounded-full flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-white/[0.08] transition-colors cursor-pointer"
        >
          <Layers className="w-3.5 h-3.5" aria-hidden="true" />
          <span className="hidden md:inline">{backdropLabel}</span>
        </button>

        <div className="w-px h-4 bg-white/[0.10]" aria-hidden="true" />

        <button
          type="button"
          onClick={onReplayGrowth}
          aria-label="Перезапустить сцену"
          title="Перезапустить сцену"
          className="min-h-[38px] min-w-[38px] rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-white/[0.08] transition-colors cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={onToggleMute}
          aria-label={muted ? 'Включить звук' : 'Выключить звук'}
          title={muted ? 'Включить звук' : 'Выключить звук'}
          className="min-h-[38px] min-w-[38px] rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-white/[0.08] transition-colors cursor-pointer"
        >
          {muted ? (
            <VolumeX className="w-3.5 h-3.5" aria-hidden="true" />
          ) : (
            <Volume2 className="w-3.5 h-3.5 text-[var(--text-primary)]" aria-hidden="true" />
          )}
        </button>

        <button
          type="button"
          onClick={onToggleLab}
          aria-label="Motion Lab (Shift + D)"
          title="Motion Lab (Shift + D)"
          className={`hidden sm:flex min-h-[38px] min-w-[38px] rounded-full items-center justify-center transition-colors cursor-pointer ${
            labOpen
              ? 'bg-white/[0.14] text-[var(--text-primary)]'
              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-white/[0.08]'
          }`}
        >
          <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>

      {/* Live telemetry shown cleanly only when Motion Lab is active */}
      {labOpen && telemetry && (
        <div
          aria-hidden="true"
          className="fixed bottom-4 left-4 sm:bottom-5 sm:left-6 z-20 pointer-events-none select-none text-[11px] font-medium leading-none text-[var(--text-secondary)] glass-panel px-3 py-2 rounded-full tabular-nums"
        >
          {BACKDROP_META[telemetry.backdrop].label} · {telemetry.rotationDeg.toFixed(0)}° ·{' '}
          {telemetry.glyphCount.toLocaleString('en-US')} глифов · {telemetry.fps} fps
        </div>
      )}
    </>
  );
}
