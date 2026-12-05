import { useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronDown, Minus, Plus } from 'lucide-react';
import type { CreateRoomResponse, ThemePreset } from '../../shared/types';
import { ApiError, createRoom } from '../lib/api';
import { soundEngine } from '../lib/sound';
import { GlassModal } from './GlassModal';
import { ToggleSwitch } from './ToggleSwitch';

interface CreateRoomModalProps {
  open: boolean;
  currentTheme: ThemePreset;
  onThemePreview: (theme: ThemePreset) => void;
  onClose: () => void;
  onCreated: (res: CreateRoomResponse) => void;
}

const THEME_OPTIONS: Array<{ id: ThemePreset; label: string; dot: string }> = [
  { id: 'midnight', label: 'Midnight', dot: '#34C769' },
  { id: 'frost', label: 'Frost', dot: '#BFE4FF' },
  { id: 'amber', label: 'Amber', dot: '#FFB84D' },
];

export function CreateRoomModal({
  open,
  currentTheme,
  onThemePreview,
  onClose,
  onCreated,
}: CreateRoomModalProps) {
  const [maxPlayers, setMaxPlayers] = useState(8);
  const [hostName, setHostName] = useState('');
  const [organizerParticipates, setOrganizerParticipates] = useState(true);
  const [hostWishlist, setHostWishlist] = useState('');
  const [showAdvanced, setShowAdvanced] = useState(false);

  const [title, setTitle] = useState('');
  const [budget, setBudget] = useState('');
  const [exchangeDate, setExchangeDate] = useState('');
  const [wishlistEnabled, setWishlistEnabled] = useState(true);
  const [theme, setTheme] = useState<ThemePreset>(currentTheme);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const clampPlayers = (val: number) => Math.max(3, Math.min(60, Math.round(val || 3)));

  const handleSelectTheme = (next: ThemePreset) => {
    soundEngine.playClick();
    setTheme(next);
    onThemePreview(next);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedName = hostName.trim();
    if (trimmedName.length < 2 || trimmedName.length > 30) {
      setError('Имя организатора должно быть от 2 до 30 символов.');
      return;
    }

    setSubmitting(true);
    try {
      soundEngine.playClick();
      const res = await createRoom({
        hostName: trimmedName,
        maxPlayers: clampPlayers(maxPlayers),
        organizerParticipates,
        title: title.trim() || undefined,
        budget: budget.trim() || undefined,
        exchangeDate: exchangeDate || undefined,
        wishlistEnabled,
        theme,
        hostWishlist: organizerParticipates && wishlistEnabled ? hostWishlist.trim() : undefined,
      });
      onCreated(res);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Не удалось создать комнату.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <GlassModal
      open={open}
      title="Создать игру"
      subtitle="Код комнаты и пригласительная ссылка появятся сразу."
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Player count 3..60 */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-3">
            <label
              htmlFor="max-players-input"
              className="text-[14px] font-medium text-[var(--text-primary)]"
            >
              Участники
            </label>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                aria-label="Уменьшить число участников"
                onClick={() => {
                  soundEngine.playClick();
                  setMaxPlayers((v) => clampPlayers(v - 1));
                }}
                className="min-h-[38px] min-w-[38px] rounded-full bg-white/[0.07] hover:bg-white/[0.13] flex items-center justify-center text-[var(--text-primary)] cursor-pointer transition-colors"
              >
                <Minus className="w-4 h-4" aria-hidden="true" />
              </button>
              <input
                id="max-players-input"
                type="number"
                min={3}
                max={60}
                value={maxPlayers}
                onChange={(e) => setMaxPlayers(clampPlayers(Number(e.target.value)))}
                className="w-14 min-h-[38px] text-center tabular-nums font-bold text-base rounded-xl bg-white/[0.06] border border-[var(--border-subtle)] text-[var(--text-primary)]"
              />
              <button
                type="button"
                aria-label="Увеличить число участников"
                onClick={() => {
                  soundEngine.playClick();
                  setMaxPlayers((v) => clampPlayers(v + 1));
                }}
                className="min-h-[38px] min-w-[38px] rounded-full bg-white/[0.07] hover:bg-white/[0.13] flex items-center justify-center text-[var(--text-primary)] cursor-pointer transition-colors"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          <input
            aria-label="Слайдер количества участников"
            type="range"
            min={3}
            max={60}
            value={maxPlayers}
            onChange={(e) => setMaxPlayers(Number(e.target.value))}
            className="santa-range w-full cursor-pointer"
          />
          <div className="flex justify-between text-[11px] font-medium tabular-nums text-[var(--text-secondary)]">
            <span>от 3</span>
            <span>до 60</span>
          </div>
        </div>

        <div className="border-t border-white/[0.08] pt-4 space-y-3.5">
          {/* Host name */}
          <div>
            <label
              htmlFor="host-name-input"
              className="block text-[13px] font-medium text-[var(--text-secondary)] mb-1.5"
            >
              Твоё имя
            </label>
            <input
              id="host-name-input"
              type="text"
              required
              minLength={2}
              maxLength={30}
              placeholder="Например, Евгений"
              value={hostName}
              onChange={(e) => setHostName(e.target.value)}
              className="w-full min-h-[46px] px-4 rounded-2xl bg-white/[0.06] border border-[var(--border-subtle)] focus:border-white/40 text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/55 text-[15px] transition-colors"
            />
          </div>

          {/* Organizer participates switch */}
          <ToggleSwitch
            id="host-participates-switch"
            label="Я тоже участвую в обмене"
            checked={organizerParticipates}
            onChange={(checked) => {
              soundEngine.playClick();
              setOrganizerParticipates(checked);
            }}
          />

          {organizerParticipates && wishlistEnabled && (
            <div>
              <label
                htmlFor="host-wishlist-input"
                className="block text-[13px] font-medium text-[var(--text-secondary)] mb-1.5"
              >
                Пожелание к подарку (необязательно)
              </label>
              <input
                id="host-wishlist-input"
                type="text"
                maxLength={200}
                placeholder="Кофе в зёрнах, книга или тёплый шарф"
                value={hostWishlist}
                onChange={(e) => setHostWishlist(e.target.value)}
                className="w-full min-h-[44px] px-4 rounded-2xl bg-white/[0.06] border border-[var(--border-subtle)] focus:border-white/40 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/55"
              />
            </div>
          )}
        </div>

        {/* Collapsible advanced settings */}
        <div className="border-t border-white/[0.08] pt-2">
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              setShowAdvanced((v) => !v);
            }}
            aria-expanded={showAdvanced}
            className="w-full min-h-[44px] flex items-center justify-between text-[14px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer transition-colors"
          >
            <span>Дополнительные настройки</span>
            <ChevronDown
              className={`w-4 h-4 transition-transform duration-200 ${showAdvanced ? 'rotate-180' : ''}`}
              aria-hidden="true"
            />
          </button>

          <AnimatePresence initial={false}>
            {showAdvanced && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.22 }}
                className="overflow-hidden"
              >
                <div className="pt-2 pb-1 space-y-3.5">
                  <div>
                    <label
                      htmlFor="room-title-input"
                      className="block text-[13px] font-medium text-[var(--text-secondary)] mb-1.5"
                    >
                      Название комнаты
                    </label>
                    <input
                      id="room-title-input"
                      type="text"
                      maxLength={60}
                      placeholder="Новый год с друзьями"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      className="w-full min-h-[44px] px-4 rounded-2xl bg-white/[0.06] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/55"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="room-budget-input"
                        className="block text-[13px] font-medium text-[var(--text-secondary)] mb-1.5"
                      >
                        Бюджет
                      </label>
                      <input
                        id="room-budget-input"
                        type="text"
                        maxLength={40}
                        placeholder="до 2000 ₽"
                        value={budget}
                        onChange={(e) => setBudget(e.target.value)}
                        className="w-full min-h-[44px] px-4 rounded-2xl bg-white/[0.06] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/55"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="room-date-input"
                        className="block text-[13px] font-medium text-[var(--text-secondary)] mb-1.5"
                      >
                        Дата обмена
                      </label>
                      <input
                        id="room-date-input"
                        type="date"
                        value={exchangeDate}
                        onChange={(e) => setExchangeDate(e.target.value)}
                        className="w-full min-h-[44px] px-4 rounded-2xl bg-white/[0.06] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] [color-scheme:dark]"
                      />
                    </div>
                  </div>

                  <ToggleSwitch
                    id="wishlist-enabled-switch"
                    label="Пожелания к подарку"
                    checked={wishlistEnabled}
                    onChange={setWishlistEnabled}
                  />

                  <div>
                    <span className="block text-[13px] font-medium text-[var(--text-secondary)] mb-2">
                      Палитра сцены
                    </span>
                    <div className="grid grid-cols-3 gap-2">
                      {THEME_OPTIONS.map((opt) => {
                        const active = theme === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => handleSelectTheme(opt.id)}
                            className={`min-h-[42px] px-3 rounded-xl border text-[13px] font-medium flex items-center justify-center gap-2 cursor-pointer transition-colors ${
                              active
                                ? 'border-white/50 bg-white/[0.12] text-[var(--text-primary)]'
                                : 'border-[var(--border-subtle)] bg-white/[0.04] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                            }`}
                          >
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: opt.dot }}
                              aria-hidden="true"
                            />
                            <span>{opt.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {error && (
          <p role="alert" className="text-[13px] text-[#FF5C66] bg-[#FF5C66]/10 border border-[#FF5C66]/25 rounded-2xl px-4 py-2.5">
            {error}
          </p>
        )}

        <motion.button
          type="submit"
          disabled={submitting}
          whileTap={{ scale: 0.985 }}
          className="w-full min-h-[48px] rounded-full font-semibold text-[15px] flex items-center justify-center cursor-pointer disabled:opacity-60 transition-opacity"
          style={{
            backgroundColor: 'var(--btn-primary-bg)',
            color: 'var(--btn-primary-text)',
          }}
        >
          {submitting ? 'Создаём комнату…' : 'Создать комнату'}
        </motion.button>
      </form>
    </GlassModal>
  );
}
