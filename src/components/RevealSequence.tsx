import { useCallback, useEffect, useRef, useState } from 'react';
import { animate } from 'animejs';
import { AnimatePresence, motion } from 'motion/react';
import { Download, Eye, EyeOff, Gift, Home, RotateCw } from 'lucide-react';
import type { PrivateAssignment } from '../../shared/types';
import { downloadAssignmentCardPng, formatRussianDate } from '../lib/cardExport';
import { soundEngine } from '../lib/sound';
import type { SceneMode } from '../scene/SceneController';
import { AsciiNameDecoder } from './AsciiText';

interface RevealSequenceProps {
  assignment: PrivateAssignment | null;
  roomTitle: string;
  participatingCount: number;
  revealTimestamp: number | null;
  serverOffsetMs: number;
  onSceneModeChange: (mode: SceneMode) => void;
  onExitHome: () => void;
  onToast: (msg: string) => void;
}

type RevealAct = 'act1' | 'act2' | 'act3' | 'act4';

export function RevealSequence({
  assignment,
  roomTitle,
  participatingCount,
  revealTimestamp,
  serverOffsetMs,
  onSceneModeChange,
  onExitHome,
  onToast,
}: RevealSequenceProps) {
  const [act, setAct] = useState<RevealAct>('act1');
  const [countdown, setCountdown] = useState<3 | 2 | 1>(3);
  const [masked, setMasked] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [replayNonce, setReplayNonce] = useState(0);

  const countRef = useRef<HTMLDivElement | null>(null);
  const timersRef = useRef<number[]>([]);

  const clearTimers = useCallback(() => {
    for (const t of timersRef.current) {
      window.clearTimeout(t);
    }
    timersRef.current = [];
  }, []);

  useEffect(() => {
    clearTimers();
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      setAct('act4');
      onSceneModeChange('REVEAL_SETTLED');
      return;
    }

    const nowAligned = Date.now() + serverOffsetMs;
    const waitMs =
      replayNonce === 0 && revealTimestamp
        ? Math.max(0, Math.min(2000, revealTimestamp - nowAligned))
        : 0;

    const elapsedSinceReveal =
      replayNonce === 0 && revealTimestamp ? nowAligned - revealTimestamp : 0;
    if (elapsedSinceReveal > 8000) {
      setAct('act4');
      onSceneModeChange('REVEAL_SETTLED');
      return;
    }

    const schedule = (delay: number, fn: () => void) => {
      const id = window.setTimeout(fn, waitMs + delay);
      timersRef.current.push(id);
    };

    // Act 1: 0.0 - 1.8s
    setAct('act1');
    setCountdown(3);
    onSceneModeChange('ACT1_COUNTDOWN');
    schedule(0, () => soundEngine.playCountdownTick(3));
    schedule(600, () => {
      setCountdown(2);
      soundEngine.playCountdownTick(2);
    });
    schedule(1200, () => {
      setCountdown(1);
      soundEngine.playCountdownTick(1);
    });

    // Act 2: 1.8 - 3.4s
    schedule(1800, () => {
      setAct('act2');
      onSceneModeChange('ACT2_VORTEX');
      soundEngine.playVortexWhoosh();
    });

    // Act 3: 3.4 - 5.0s
    schedule(3400, () => {
      setAct('act3');
      onSceneModeChange('ACT3_CONVERGE');
      soundEngine.playRevealChord();
    });

    // Act 4: 5.0s+
    schedule(5000, () => {
      setAct('act4');
      onSceneModeChange('REVEAL_SETTLED');
    });

    return clearTimers;
  }, [clearTimers, onSceneModeChange, replayNonce, revealTimestamp, serverOffsetMs]);

  useEffect(() => {
    if (act !== 'act1' || !countRef.current) return;
    const anim = animate(countRef.current, {
      scale: [0.72, 1.04, 1],
      opacity: [0, 1],
      duration: 420,
      ease: 'outBack',
    });
    return () => {
      anim.pause();
    };
  }, [act, countdown]);

  const handleDownloadPng = async () => {
    if (!assignment || exporting) return;
    setExporting(true);
    try {
      soundEngine.playClick();
      await downloadAssignmentCardPng(assignment);
      onToast('Памятная карточка сохранена в PNG.');
    } catch {
      onToast('Не удалось сформировать PNG-карточку.');
    } finally {
      setExporting(false);
    }
  };

  return (
    <main className="relative z-20 min-h-[100dvh] flex items-center justify-center px-4 sm:px-6 py-20">
      <AnimatePresence mode="wait">
        {act === 'act1' && (
          <motion.div
            key="act1"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, scale: 1.1 }}
            transition={{ duration: 0.25 }}
            className="text-center select-none pointer-events-none"
          >
            <p className="text-sm font-medium text-[var(--text-secondary)] mb-2">
              Готовим жеребьёвку
            </p>
            <div
              ref={countRef}
              className="font-bold text-[clamp(5.5rem,18vw,9rem)] leading-none tracking-[-0.04em] text-[var(--text-primary)] tabular-nums"
            >
              {countdown}
            </div>
          </motion.div>
        )}

        {act === 'act2' && (
          <motion.div
            key="act2"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.35 }}
            className="text-center select-none pointer-events-none"
          >
            <p className="text-sm sm:text-base font-medium text-[var(--text-secondary)]">
              Перемешиваем имена…
            </p>
          </motion.div>
        )}

        {(act === 'act3' || act === 'act4') && (
          <motion.section
            key="reveal-card"
            initial={{ opacity: 0, y: 24, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ type: 'spring', stiffness: 340, damping: 30 }}
            aria-label="Результат жеребьёвки"
            className="glass-panel-strong relative w-full max-w-[460px] rounded-[28px] p-6 sm:p-8 text-center overflow-hidden"
          >
            {/* Subtle Manim cyclic permutation graph watermark */}
            <img
              src="/assets/manim/derangement-cycle.svg"
              alt=""
              aria-hidden="true"
              className="pointer-events-none select-none absolute inset-0 m-auto w-[320px] h-[320px] opacity-[0.05]"
            />

            <div className="relative z-10 flex flex-col items-center">
              <div className="w-14 h-14 mb-3">
                <img
                  src="/assets/manim/fourier-star.svg"
                  alt=""
                  aria-hidden="true"
                  className="w-full h-full object-contain"
                />
              </div>

              <p className="text-xs font-medium text-[var(--text-secondary)]">
                {assignment ? assignment.roomTitle : roomTitle}
              </p>

              {assignment ? (
                <>
                  <p className="mt-3 text-sm font-medium text-[var(--accent-gold)]">
                    Ты даришь подарок
                  </p>

                  <h1 className="mt-1.5 text-[clamp(2rem,5.5vw,2.9rem)] leading-[1.1] max-w-full">
                    <AsciiNameDecoder
                      name={assignment.receiverName}
                      masked={masked}
                      active={act === 'act3' || act === 'act4'}
                    />
                  </h1>

                  {act === 'act4' && (
                    <motion.div
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.32 }}
                      className="w-full mt-6 space-y-5"
                    >
                      <div className="border-t border-white/[0.08] pt-4 text-left">
                        <div className="flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                          <Gift className="w-3.5 h-3.5 text-[var(--accent-gold)]" aria-hidden="true" />
                          <span>Пожелание к подарку</span>
                        </div>
                        <p className="text-[15px] text-[var(--text-primary)] leading-relaxed break-words">
                          {masked
                            ? '••••••••••••••••••••••••'
                            : assignment.receiverWishlist.trim() ||
                              'Пожелания не указаны — можно выбрать сюрприз от души.'}
                        </p>
                      </div>

                      {(assignment.budget || assignment.exchangeDate) && (
                        <div className="flex flex-wrap items-center justify-center gap-2 text-xs font-medium text-[var(--text-secondary)]">
                          {assignment.budget && (
                            <span className="px-3 py-1 rounded-full bg-white/[0.06] border border-white/[0.09]">
                              Бюджет: {assignment.budget}
                            </span>
                          )}
                          {assignment.exchangeDate && (
                            <span className="px-3 py-1 rounded-full bg-white/[0.06] border border-white/[0.09]">
                              Обмен: {formatRussianDate(assignment.exchangeDate)}
                            </span>
                          )}
                        </div>
                      )}

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            soundEngine.playClick();
                            setMasked((v) => !v);
                          }}
                          className="min-h-[46px] px-4 rounded-full bg-white/[0.08] hover:bg-white/[0.14] border border-white/[0.10] text-sm font-semibold text-[var(--text-primary)] flex items-center justify-center gap-2 cursor-pointer transition-colors"
                        >
                          {masked ? (
                            <Eye className="w-4 h-4" aria-hidden="true" />
                          ) : (
                            <EyeOff className="w-4 h-4" aria-hidden="true" />
                          )}
                          <span>{masked ? 'Показать имя' : 'Скрыть имя'}</span>
                        </button>

                        <button
                          type="button"
                          disabled={exporting}
                          onClick={handleDownloadPng}
                          className="min-h-[46px] px-4 rounded-full font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                          style={{
                            backgroundColor: 'var(--btn-primary-bg)',
                            color: 'var(--btn-primary-text)',
                          }}
                        >
                          <Download className="w-4 h-4" aria-hidden="true" />
                          <span>{exporting ? 'Сохраняем…' : 'Сохранить PNG'}</span>
                        </button>
                      </div>

                      <div className="flex items-center justify-center gap-4 pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            soundEngine.playClick();
                            setMasked(false);
                            setReplayNonce((n) => n + 1);
                          }}
                          className="min-h-[40px] px-3 text-[13px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center gap-1.5 cursor-pointer transition-colors"
                        >
                          <RotateCw className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Повторить</span>
                        </button>

                        <button
                          type="button"
                          onClick={onExitHome}
                          className="min-h-[40px] px-3 text-[13px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center gap-1.5 cursor-pointer transition-colors"
                        >
                          <Home className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>На главную</span>
                        </button>
                      </div>
                    </motion.div>
                  )}
                </>
              ) : (
                <div className="mt-4 space-y-5 w-full">
                  <h1 className="font-bold text-2xl sm:text-3xl tracking-[-0.02em] text-[var(--text-primary)]">
                    Жеребьёвка состоялась
                  </h1>
                  <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                    Все <strong>{participatingCount}</strong> участников получили имя своего
                    получателя в приватном канале. Вы выступаете ведущим.
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() => setReplayNonce((n) => n + 1)}
                      className="min-h-[44px] px-4 rounded-full bg-white/[0.08] border border-white/[0.10] text-sm font-medium text-[var(--text-primary)] flex items-center gap-2 cursor-pointer"
                    >
                      <RotateCw className="w-4 h-4" aria-hidden="true" />
                      <span>Повторить</span>
                    </button>
                    <button
                      type="button"
                      onClick={onExitHome}
                      className="min-h-[44px] px-4 rounded-full bg-white/[0.08] border border-white/[0.10] text-sm font-medium text-[var(--text-primary)] flex items-center gap-2 cursor-pointer"
                    >
                      <Home className="w-4 h-4" aria-hidden="true" />
                      <span>На главную</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </motion.section>
        )}
      </AnimatePresence>
    </main>
  );
}
