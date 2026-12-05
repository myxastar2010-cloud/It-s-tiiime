import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import type { ExclusionPair, PlayerPublic } from '../../shared/types';
import { GlassModal } from './GlassModal';
import { ToggleSwitch } from './ToggleSwitch';

interface ExclusionsModalProps {
  open: boolean;
  players: PlayerPublic[];
  exclusions: ExclusionPair[];
  onSave: (next: ExclusionPair[]) => Promise<{ ok: boolean; error?: string }>;
  onClose: () => void;
}

export function ExclusionsModal({
  open,
  players,
  exclusions,
  onSave,
  onClose,
}: ExclusionsModalProps) {
  const participating = players.filter((p) => p.isParticipating);
  const [giverId, setGiverId] = useState(participating[0]?.id ?? '');
  const [receiverId, setReceiverId] = useState(participating[1]?.id ?? '');
  const [mutual, setMutual] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const nameOf = (id: string) => participating.find((p) => p.id === id)?.name ?? 'Участник';

  const handleAdd = async () => {
    setError(null);
    const a = giverId || participating[0]?.id;
    const b = receiverId || participating[1]?.id;
    if (!a || !b || a === b) {
      setError('Выберите двух разных участников.');
      return;
    }

    const next = [...exclusions];
    const addUnique = (from: string, to: string) => {
      if (!next.some((ex) => ex.giverId === from && ex.excludedReceiverId === to)) {
        next.push({ giverId: from, excludedReceiverId: to });
      }
    };
    addUnique(a, b);
    if (mutual) addUnique(b, a);

    setBusy(true);
    const res = await onSave(next);
    setBusy(false);
    if (!res.ok) {
      setError(res.error ?? 'Не удалось сохранить исключение.');
    }
  };

  const handleRemove = async (pair: ExclusionPair) => {
    setError(null);
    setBusy(true);
    const next = exclusions.filter(
      (ex) => !(ex.giverId === pair.giverId && ex.excludedReceiverId === pair.excludedReceiverId),
    );
    const res = await onSave(next);
    setBusy(false);
    if (!res.ok) {
      setError(res.error ?? 'Не удалось удалить исключение.');
    }
  };

  return (
    <GlassModal
      open={open}
      title="Исключения пар"
      subtitle="Укажите, кто не должен выпасть друг другу."
      onClose={onClose}
    >
      {participating.length < 3 ? (
        <p className="text-sm text-[var(--text-secondary)]">
          Настройка станет доступна, когда в комнате будет минимум 3 участника.
        </p>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label
                htmlFor="excl-giver"
                className="block text-[13px] font-medium text-[var(--text-secondary)] mb-1.5"
              >
                Кто дарит
              </label>
              <select
                id="excl-giver"
                value={giverId || participating[0]?.id}
                onChange={(e) => setGiverId(e.target.value)}
                className="w-full min-h-[44px] px-3.5 rounded-2xl bg-white/[0.06] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)]"
              >
                {participating.map((p) => (
                  <option key={p.id} value={p.id} className="bg-[#12141A]">
                    {p.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="excl-receiver"
                className="block text-[13px] font-medium text-[var(--text-secondary)] mb-1.5"
              >
                Кому не дарит
              </label>
              <select
                id="excl-receiver"
                value={receiverId || participating[1]?.id}
                onChange={(e) => setReceiverId(e.target.value)}
                className="w-full min-h-[44px] px-3.5 rounded-2xl bg-white/[0.06] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)]"
              >
                {participating.map((p) => (
                  <option key={p.id} value={p.id} className="bg-[#12141A]">
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <ToggleSwitch
              id="excl-mutual-switch"
              label="Взаимно"
              checked={mutual}
              onChange={setMutual}
            />

            <button
              type="button"
              disabled={busy}
              onClick={handleAdd}
              className="min-h-[42px] px-5 rounded-full font-semibold text-sm flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              style={{
                backgroundColor: 'var(--btn-primary-bg)',
                color: 'var(--btn-primary-text)',
              }}
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Добавить</span>
            </button>
          </div>

          {error && (
            <p role="alert" className="text-[13px] text-[#FF5C66] bg-[#FF5C66]/10 border border-[#FF5C66]/25 rounded-2xl px-4 py-2.5">
              {error}
            </p>
          )}

          <div className="border-t border-white/[0.08] pt-3 max-h-56 overflow-y-auto space-y-2">
            {exclusions.length === 0 ? (
              <p className="text-[13px] text-[var(--text-secondary)]">
                Пока нет исключений — все могут выпасть всем.
              </p>
            ) : (
              exclusions.map((pair) => (
                <div
                  key={`${pair.giverId}->${pair.excludedReceiverId}`}
                  className="flex items-center justify-between gap-2 px-3.5 py-2 rounded-2xl bg-white/[0.04] border border-[var(--border-subtle)] text-sm"
                >
                  <span className="truncate text-[var(--text-primary)]">
                    <strong>{nameOf(pair.giverId)}</strong>{' '}
                    <span className="text-[var(--text-secondary)]">не дарит</span>{' '}
                    <strong>{nameOf(pair.excludedReceiverId)}</strong>
                  </span>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleRemove(pair)}
                    aria-label="Удалить исключение"
                    className="min-h-[36px] min-w-[36px] rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[#FF5C66] cursor-pointer transition-colors"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </GlassModal>
  );
}
