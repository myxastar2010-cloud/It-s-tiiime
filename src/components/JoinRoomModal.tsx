import { useEffect, useRef, useState, type ClipboardEvent, type FormEvent, type KeyboardEvent } from 'react';
import { motion } from 'motion/react';
import { CheckCircle2 } from 'lucide-react';
import type { JoinRoomResponse, RoomPreview } from '../../shared/types';
import { ApiError, fetchRoomPreview, joinRoom } from '../lib/api';
import { soundEngine } from '../lib/sound';
import { GlassModal } from './GlassModal';

interface JoinRoomModalProps {
  open: boolean;
  initialCode?: string;
  onClose: () => void;
  onJoined: (res: JoinRoomResponse) => void;
}

export function JoinRoomModal({
  open,
  initialCode = '',
  onClose,
  onJoined,
}: JoinRoomModalProps) {
  const [digits, setDigits] = useState<string[]>(['', '', '', '']);
  const [name, setName] = useState('');
  const [wishlist, setWishlist] = useState('');
  const [preview, setPreview] = useState<RoomPreview | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const cellRefs = useRef<Array<HTMLInputElement | null>>([]);

  useEffect(() => {
    if (!open) return;
    const clean = initialCode.replace(/\D/g, '').slice(0, 4);
    if (clean.length > 0) {
      setDigits([clean[0] ?? '', clean[1] ?? '', clean[2] ?? '', clean[3] ?? '']);
    }
    setError(null);
  }, [open, initialCode]);

  const code = digits.join('');

  useEffect(() => {
    if (!open || code.length !== 4) {
      setPreview(null);
      setPreviewError(null);
      return;
    }

    let cancelled = false;
    fetchRoomPreview(code)
      .then((res) => {
        if (cancelled) return;
        setPreview(res);
        if (res.status !== 'lobby') {
          setPreviewError('Жеребьёвка в этой комнате уже завершилась.');
        } else if (res.isFull) {
          setPreviewError('В комнате уже достигнут лимит участников.');
        } else {
          setPreviewError(null);
        }
      })
      .catch((err) => {
        if (cancelled) return;
        setPreview(null);
        setPreviewError(err instanceof ApiError ? err.message : 'Комната не найдена.');
      });

    return () => {
      cancelled = true;
    };
  }, [open, code]);

  const handleDigitChange = (idx: number, raw: string) => {
    const clean = raw.replace(/\D/g, '');
    if (!clean) {
      setDigits((prev) => {
        const next = [...prev];
        next[idx] = '';
        return next;
      });
      return;
    }

    if (clean.length > 1) {
      const chars = clean.slice(0, 4).split('');
      setDigits([chars[0] ?? '', chars[1] ?? '', chars[2] ?? '', chars[3] ?? '']);
      cellRefs.current[Math.min(3, chars.length - 1)]?.focus();
      soundEngine.playClick();
      return;
    }

    soundEngine.playClick();
    setDigits((prev) => {
      const next = [...prev];
      next[idx] = clean;
      return next;
    });
    if (idx < 3) {
      cellRefs.current[idx + 1]?.focus();
    }
  };

  const handleDigitKeyDown = (idx: number, e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !digits[idx] && idx > 0) {
      cellRefs.current[idx - 1]?.focus();
    } else if (e.key === 'ArrowLeft' && idx > 0) {
      cellRefs.current[idx - 1]?.focus();
    } else if (e.key === 'ArrowRight' && idx < 3) {
      cellRefs.current[idx + 1]?.focus();
    }
  };

  const handlePaste = (e: ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 4);
    if (!pasted) return;
    e.preventDefault();
    setDigits([pasted[0] ?? '', pasted[1] ?? '', pasted[2] ?? '', pasted[3] ?? '']);
    cellRefs.current[Math.min(3, pasted.length - 1)]?.focus();
    soundEngine.playClick();
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (code.length !== 4) {
      setError('Введите 4-значный код комнаты.');
      return;
    }

    const trimmedName = name.trim();
    if (trimmedName.length < 2 || trimmedName.length > 30) {
      setError('Имя должно содержать от 2 до 30 символов.');
      return;
    }

    setSubmitting(true);
    try {
      soundEngine.playClick();
      const res = await joinRoom(code, {
        name: trimmedName,
        wishlist: wishlist.trim() || undefined,
      });
      onJoined(res);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Не удалось войти в комнату.');
    } finally {
      setSubmitting(false);
    }
  };

  const showWishlistField = preview ? preview.wishlistEnabled : true;

  return (
    <GlassModal
      open={open}
      title="Присоединиться"
      subtitle="Введи 4-значный код от организатора и своё имя."
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* 4-cell OTP code */}
        <div>
          <span className="block text-[13px] font-medium text-[var(--text-secondary)] mb-2">
            Код комнаты
          </span>
          <div className="grid grid-cols-4 gap-2.5 max-w-[272px]">
            {digits.map((digit, idx) => (
              <input
                key={idx}
                ref={(el) => {
                  cellRefs.current[idx] = el;
                }}
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={4}
                aria-label={`Цифра ${idx + 1} кода комнаты`}
                value={digit}
                onChange={(e) => handleDigitChange(idx, e.target.value)}
                onKeyDown={(e) => handleDigitKeyDown(idx, e)}
                onPaste={handlePaste}
                className="h-14 w-full text-center tabular-nums text-2xl font-bold rounded-2xl bg-white/[0.06] border border-[var(--border-subtle)] focus:border-white/45 text-[var(--text-primary)] transition-colors"
              />
            ))}
          </div>

          {preview && !previewError && (
            <div className="mt-3 flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl bg-[#34C769]/10 border border-[#34C769]/25 text-[13px]">
              <div className="flex items-center gap-2 min-w-0">
                <CheckCircle2 className="w-4 h-4 text-[#34C769] shrink-0" aria-hidden="true" />
                <span className="truncate font-medium text-[var(--text-primary)]">
                  {preview.title}
                </span>
              </div>
              <span className="tabular-nums text-xs font-medium text-[var(--text-secondary)] shrink-0">
                {preview.participatingCount} / {preview.maxPlayers}
              </span>
            </div>
          )}

          {previewError && (
            <p role="alert" className="mt-2.5 text-[13px] text-[#FF5C66]">
              {previewError}
            </p>
          )}
        </div>

        {/* Participant Name */}
        <div>
          <label
            htmlFor="join-name-input"
            className="block text-[13px] font-medium text-[var(--text-secondary)] mb-1.5"
          >
            Твоё имя
          </label>
          <input
            id="join-name-input"
            type="text"
            required
            minLength={2}
            maxLength={30}
            placeholder="От 2 до 30 символов"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full min-h-[46px] px-4 rounded-2xl bg-white/[0.06] border border-[var(--border-subtle)] focus:border-white/45 text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/55 text-[15px] transition-colors"
          />
        </div>

        {/* Wishlist */}
        {showWishlistField && (
          <div>
            <label
              htmlFor="join-wishlist-input"
              className="block text-[13px] font-medium text-[var(--text-secondary)] mb-1.5"
            >
              Пожелание к подарку (необязательно)
            </label>
            <textarea
              id="join-wishlist-input"
              rows={2}
              maxLength={200}
              placeholder="Что тебя порадует или что лучше не дарить"
              value={wishlist}
              onChange={(e) => setWishlist(e.target.value)}
              className="w-full px-4 py-3 rounded-2xl bg-white/[0.06] border border-[var(--border-subtle)] focus:border-white/45 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/55 resize-none"
            />
          </div>
        )}

        {error && (
          <p role="alert" className="text-[13px] text-[#FF5C66] bg-[#FF5C66]/10 border border-[#FF5C66]/25 rounded-2xl px-4 py-2.5">
            {error}
          </p>
        )}

        <motion.button
          type="submit"
          disabled={submitting || Boolean(previewError)}
          whileTap={{ scale: 0.985 }}
          className="w-full min-h-[48px] rounded-full font-semibold text-[15px] flex items-center justify-center cursor-pointer disabled:opacity-55 transition-opacity"
          style={{
            backgroundColor: 'var(--btn-primary-bg)',
            color: 'var(--btn-primary-text)',
          }}
        >
          {submitting ? 'Входим…' : 'Войти в комнату'}
        </motion.button>
      </form>
    </GlassModal>
  );
}
