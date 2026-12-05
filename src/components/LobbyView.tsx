import { useEffect, useRef, useState } from 'react';
import { animate, stagger } from 'animejs';
import { AnimatePresence, motion } from 'motion/react';
import {
  Check,
  Copy,
  Crown,
  Gift,
  Link2,
  LogOut,
  QrCode,
  Share2,
  Sliders,
  Users,
  X,
} from 'lucide-react';
import type { ExclusionPair, RoomPublicState, ThemePreset } from '../../shared/types';
import { formatRussianDate } from '../lib/cardExport';
import { soundEngine } from '../lib/sound';
import { ExclusionsModal } from './ExclusionsModal';
import { QrModal } from './QrModal';

interface LobbyViewProps {
  room: RoomPublicState;
  currentPlayerId: string;
  onCopyToast: (msg: string) => void;
  onLeaveRoom: () => void;
  onKickPlayer: (playerId: string) => Promise<{ ok: boolean; error?: string }>;
  onSaveExclusions: (exclusions: ExclusionPair[]) => Promise<{ ok: boolean; error?: string }>;
  onChangeTheme: (theme: ThemePreset) => Promise<{ ok: boolean; error?: string }>;
  onStartGame: () => Promise<{ ok: boolean; error?: string }>;
}

const THEME_PILLS: Array<{ id: ThemePreset; label: string; dot: string }> = [
  { id: 'midnight', label: 'Midnight', dot: '#34C769' },
  { id: 'frost', label: 'Frost', dot: '#BFE4FF' },
  { id: 'amber', label: 'Amber', dot: '#FFB84D' },
];

export function LobbyView({
  room,
  currentPlayerId,
  onCopyToast,
  onLeaveRoom,
  onKickPlayer,
  onSaveExclusions,
  onChangeTheme,
  onStartGame,
}: LobbyViewProps) {
  const codeRef = useRef<HTMLDivElement | null>(null);
  const [qrOpen, setQrOpen] = useState(false);
  const [exclusionsOpen, setExclusionsOpen] = useState(false);
  const [confirmEarlyStart, setConfirmEarlyStart] = useState(false);
  const [starting, setStarting] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  const me = room.players.find((p) => p.id === currentPlayerId);
  const isHost = Boolean(me?.isHost);
  const participating = room.players.filter((p) => p.isParticipating);
  const participatingCount = participating.length;
  const canStart = participatingCount >= 3;
  const inviteUrl =
    typeof window !== 'undefined' ? `${window.location.origin}/join/${room.code}` : `/join/${room.code}`;

  useEffect(() => {
    const el = codeRef.current;
    if (!el) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const digits = el.querySelectorAll<HTMLElement>('[data-code-digit]');
    const anim = animate(digits, {
      opacity: [0, 1],
      translateY: [8, 0],
      duration: 400,
      delay: stagger(50),
      ease: 'outCubic',
    });
    return () => {
      anim.pause();
    };
  }, [room.code]);

  const copyText = async (value: string, feedback: string, isCode = false) => {
    try {
      await navigator.clipboard.writeText(value);
      soundEngine.playClick();
      if (isCode) {
        setCopiedCode(true);
        window.setTimeout(() => setCopiedCode(false), 1600);
      }
      onCopyToast(feedback);
    } catch {
      onCopyToast('Скопируйте вручную из адресной строки.');
    }
  };

  const handleNativeShare = async () => {
    if (!navigator.share) {
      await copyText(inviteUrl, 'Ссылка для друзей скопирована.');
      return;
    }
    try {
      soundEngine.playClick();
      await navigator.share({
        title: `It’s tiiime — ${room.title}`,
        text: `Заходи в Тайного Санту! Код комнаты: ${room.code}`,
        url: inviteUrl,
      });
    } catch {
      // User dismissed share sheet
    }
  };

  const handleStartClick = async () => {
    if (!canStart || starting) return;
    soundEngine.playClick();
    if (participatingCount < room.maxPlayers && !confirmEarlyStart) {
      setConfirmEarlyStart(true);
      return;
    }
    setStarting(true);
    const res = await onStartGame();
    if (!res.ok) {
      setStarting(false);
      setConfirmEarlyStart(false);
      onCopyToast(res.error ?? 'Не удалось запустить жеребьёвку.');
    }
  };

  return (
    <main className="relative z-10 min-h-[100dvh] flex flex-col lg:flex-row lg:items-center lg:justify-end px-4 sm:px-6 lg:px-10 pt-20 pb-10 pointer-events-none">
      {/* Mobile viewing window keeps the 3D scene visible above the lobby sheet */}
      <div className="h-[30vh] sm:h-[34vh] lg:hidden shrink-0" aria-hidden="true" />

      <motion.section
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.38, ease: [0.22, 1, 0.36, 1] }}
        aria-label="Лобби комнаты"
        className="glass-panel-strong pointer-events-auto w-full max-w-[460px] mx-auto lg:mx-0 rounded-[28px] p-5 sm:p-6 space-y-5"
      >
        {/* Room Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[13px] font-medium text-[var(--text-secondary)]">
              Лобби комнаты
            </p>
            <h1 className="font-bold text-2xl sm:text-[26px] tracking-[-0.02em] leading-tight text-[var(--text-primary)] break-words mt-0.5">
              {room.title}
            </h1>
            {(room.budget || room.exchangeDate) && (
              <p className="mt-1 text-[13px] text-[var(--text-secondary)]">
                {[
                  room.budget ? `Бюджет: ${room.budget}` : '',
                  room.exchangeDate ? `Обмен: ${formatRussianDate(room.exchangeDate)}` : '',
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={onLeaveRoom}
            title="Выйти на главную"
            aria-label="Выйти на главную"
            className="min-h-[38px] min-w-[38px] rounded-full bg-white/[0.07] hover:bg-white/[0.14] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer shrink-0"
          >
            <LogOut className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Invite Block (flat, hairline-separated — no nested card box) */}
        <div className="border-t border-white/[0.08] pt-4 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <span className="block text-xs font-medium text-[var(--text-secondary)]">
                Код комнаты
              </span>
              <div ref={codeRef} className="mt-1.5 flex items-center gap-1.5">
                {Array.from(room.code).map((digit, i) => (
                  <span
                    key={i}
                    data-code-digit
                    className="inline-flex items-center justify-center w-9 h-10 rounded-xl bg-white/[0.07] border border-white/[0.10] tabular-nums text-lg font-bold text-[var(--text-primary)]"
                  >
                    {digit}
                  </span>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={() => copyText(room.code, `Код ${room.code} скопирован.`, true)}
              className="min-h-[40px] px-3.5 rounded-full bg-white/[0.08] hover:bg-white/[0.14] border border-white/[0.10] text-xs font-semibold text-[var(--text-primary)] flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              {copiedCode ? (
                <Check className="w-3.5 h-3.5 text-[#34C769]" aria-hidden="true" />
              ) : (
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>Скопировать код</span>
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => copyText(inviteUrl, 'Пригласительная ссылка скопирована.')}
              className="flex-1 min-w-[140px] min-h-[40px] px-3.5 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.09] text-xs font-medium text-[var(--text-primary)] flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
            >
              <Link2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Скопировать ссылку</span>
            </button>

            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                setQrOpen(true);
              }}
              className="min-h-[40px] px-3.5 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.09] text-xs font-medium text-[var(--text-primary)] flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
            >
              <QrCode className="w-3.5 h-3.5" aria-hidden="true" />
              <span>QR-код</span>
            </button>

            {typeof navigator !== 'undefined' && typeof navigator.share === 'function' && (
              <button
                type="button"
                onClick={handleNativeShare}
                aria-label="Поделиться приглашением"
                className="min-h-[40px] min-w-[40px] px-3 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.09] text-xs font-medium text-[var(--text-primary)] flex items-center justify-center cursor-pointer transition-colors"
              >
                <Share2 className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        {/* Real-time Players List */}
        <div className="border-t border-white/[0.08] pt-4">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
              <Users className="w-4 h-4 text-[var(--text-secondary)]" aria-hidden="true" />
              <span className="tabular-nums">
                {participatingCount} / {room.maxPlayers} участников
              </span>
            </div>
            <span className="text-xs text-[var(--text-secondary)]">
              +1 огонёк за игрока
            </span>
          </div>

          <div className="max-h-48 overflow-y-auto pr-1 flex flex-wrap gap-2">
            <AnimatePresence initial={false}>
              {room.players.map((p) => {
                const isSelf = p.id === currentPlayerId;
                return (
                  <motion.div
                    key={p.id}
                    layout="position"
                    layoutId={`player-${p.id}`}
                    initial={{ opacity: 0, scale: 0.92 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.88 }}
                    transition={{ type: 'spring', stiffness: 420, damping: 30 }}
                    className={`max-w-full min-h-[36px] pl-3 pr-2.5 py-1 rounded-full border text-[13px] flex items-center gap-2 ${
                      isSelf
                        ? 'bg-white/[0.12] border-white/30 text-[var(--text-primary)]'
                        : 'bg-white/[0.05] border-white/[0.09] text-[var(--text-primary)]'
                    }`}
                  >
                    <span
                      title={p.online ? 'В сети' : 'Не в сети'}
                      className={`w-2 h-2 rounded-full shrink-0 ${
                        p.online ? 'bg-[#34C769]' : 'bg-white/25'
                      }`}
                    />
                    <span className="break-words min-w-0 font-medium">{p.name}</span>
                    {p.isHost && (
                      <Crown
                        className="w-3.5 h-3.5 text-[var(--accent-gold)] shrink-0"
                        aria-label="Организатор"
                      />
                    )}
                    {!p.isParticipating && (
                      <span className="text-[11px] font-medium px-1.5 py-0.5 rounded-full bg-white/10 text-[var(--text-secondary)] shrink-0">
                        ведущий
                      </span>
                    )}
                    {p.hasWishlist && (
                      <Gift
                        className="w-3.5 h-3.5 text-[var(--text-secondary)] shrink-0"
                        aria-label="Есть пожелание"
                      />
                    )}
                    {isHost && !p.isHost && (
                      <button
                        type="button"
                        onClick={async () => {
                          soundEngine.playClick();
                          const res = await onKickPlayer(p.id);
                          if (!res.ok && res.error) onCopyToast(res.error);
                        }}
                        aria-label={`Удалить ${p.name}`}
                        className="ml-0.5 w-6 h-6 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[#FF5C66] hover:bg-white/10 cursor-pointer transition-colors shrink-0"
                      >
                        <X className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </motion.div>
                );
              })}
            </AnimatePresence>
          </div>
        </div>

        {/* Host Controls or Participant Waiting Notice */}
        {isHost ? (
          <div className="border-t border-white/[0.08] pt-4 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5" role="group" aria-label="Палитра">
                {THEME_PILLS.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={async () => {
                      soundEngine.playClick();
                      const res = await onChangeTheme(t.id);
                      if (!res.ok && res.error) onCopyToast(res.error);
                    }}
                    className={`min-h-[34px] px-2.5 rounded-full border text-xs font-medium flex items-center gap-1.5 cursor-pointer transition-colors ${
                      room.theme === t.id
                        ? 'border-white/40 bg-white/[0.12] text-[var(--text-primary)]'
                        : 'border-white/[0.09] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <span
                      className="w-2 h-2 rounded-full"
                      style={{ backgroundColor: t.dot }}
                      aria-hidden="true"
                    />
                    <span>{t.label}</span>
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  setExclusionsOpen(true);
                }}
                className="min-h-[34px] px-3 rounded-full border border-white/[0.09] hover:border-white/25 text-xs font-medium text-[var(--text-primary)] flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <Sliders className="w-3.5 h-3.5 text-[var(--text-secondary)]" aria-hidden="true" />
                <span>Исключения</span>
                {room.exclusions.length > 0 && (
                  <span className="tabular-nums text-[11px] text-[var(--accent-gold)]">
                    ({room.exclusions.length})
                  </span>
                )}
              </button>
            </div>

            {!canStart ? (
              <div className="space-y-2">
                <button
                  type="button"
                  disabled
                  className="w-full min-h-[48px] rounded-full font-semibold text-[15px] bg-white/[0.08] text-[var(--text-secondary)] cursor-not-allowed"
                >
                  Начать игру
                </button>
                <p className="text-center text-xs text-[var(--text-secondary)]">
                  Нужно минимум 3 участника
                </p>
              </div>
            ) : confirmEarlyStart ? (
              <div className="space-y-2.5 pt-1">
                <p className="text-sm text-[var(--text-primary)] text-center">
                  Начать с <strong>{participatingCount}</strong> участниками из{' '}
                  {room.maxPlayers}?
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmEarlyStart(false)}
                    className="min-h-[44px] rounded-full border border-white/[0.12] text-sm font-medium text-[var(--text-primary)] cursor-pointer hover:bg-white/[0.07]"
                  >
                    Подождать
                  </button>
                  <button
                    type="button"
                    disabled={starting}
                    onClick={handleStartClick}
                    className="min-h-[44px] rounded-full font-semibold text-sm flex items-center justify-center cursor-pointer"
                    style={{
                      backgroundColor: 'var(--btn-primary-bg)',
                      color: 'var(--btn-primary-text)',
                    }}
                  >
                    {starting ? 'Запуск…' : 'Да, начать'}
                  </button>
                </div>
              </div>
            ) : (
              <motion.button
                type="button"
                disabled={starting}
                whileHover={{ scale: 1.01 }}
                whileTap={{ scale: 0.985 }}
                onClick={handleStartClick}
                className="w-full min-h-[48px] rounded-full font-semibold text-[15px] flex items-center justify-center cursor-pointer"
                style={{
                  backgroundColor: 'var(--btn-primary-bg)',
                  color: 'var(--btn-primary-text)',
                }}
              >
                {starting ? 'Запускаем жеребьёвку…' : 'Начать игру'}
              </motion.button>
            )}
          </div>
        ) : (
          <div className="border-t border-white/[0.08] pt-4 flex items-center justify-center gap-2 text-[13px] text-[var(--text-secondary)]">
            <span className="w-2 h-2 rounded-full bg-[#34C769] animate-pulse" />
            <span>Ждём, пока организатор начнёт игру…</span>
          </div>
        )}
      </motion.section>

      <QrModal
        open={qrOpen}
        code={room.code}
        inviteUrl={inviteUrl}
        onCopyLink={() => copyText(inviteUrl, 'Ссылка для друзей скопирована.')}
        onClose={() => setQrOpen(false)}
      />

      <ExclusionsModal
        open={exclusionsOpen}
        players={room.players}
        exclusions={room.exclusions}
        onSave={onSaveExclusions}
        onClose={() => setExclusionsOpen(false)}
      />
    </main>
  );
}
