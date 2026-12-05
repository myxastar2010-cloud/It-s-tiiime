import { motion } from 'motion/react';
import { AsciiSubtitle, HeroTitle } from './AsciiText';

interface HomeViewProps {
  onOpenCreate: () => void;
  onOpenJoin: () => void;
}

export function HomeView({ onOpenCreate, onOpenJoin }: HomeViewProps) {
  return (
    <main className="relative z-10 min-h-[100dvh] flex flex-col justify-start pointer-events-none">
      {/* Seamless full-width top fade scrim — zero visible card box or borders */}
      <header className="top-scrim w-full px-5 sm:px-8 pt-20 sm:pt-14 pb-10 flex flex-col items-center text-center pointer-events-auto">
        <HeroTitle text="It’s tiiime" />

        <div className="mt-1.5">
          <AsciiSubtitle text="Тайный Санта" />
        </div>

        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.42, delay: 0.28, ease: [0.22, 1, 0.36, 1] }}
          className="mt-6 flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3 w-full max-w-[360px] sm:max-w-md"
        >
          <motion.button
            type="button"
            whileHover={{ scale: 1.015 }}
            whileTap={{ scale: 0.985 }}
            transition={{ type: 'spring', stiffness: 460, damping: 30 }}
            onClick={onOpenCreate}
            className="min-h-[48px] px-7 py-3 rounded-full font-semibold text-[15px] tracking-[-0.01em] flex items-center justify-center cursor-pointer shadow-[0_8px_24px_rgba(0,0,0,0.35)] transition-colors"
            style={{
              backgroundColor: 'var(--btn-primary-bg)',
              color: 'var(--btn-primary-text)',
            }}
          >
            Создать игру
          </motion.button>

          <motion.button
            type="button"
            whileHover={{ scale: 1.015 }}
            whileTap={{ scale: 0.985 }}
            transition={{ type: 'spring', stiffness: 460, damping: 30 }}
            onClick={onOpenJoin}
            className="glass-panel min-h-[48px] px-7 py-3 rounded-full font-semibold text-[15px] tracking-[-0.01em] text-[var(--text-primary)] hover:border-[var(--border-strong)] flex items-center justify-center cursor-pointer transition-colors"
          >
            Присоединиться
          </motion.button>
        </motion.div>
      </header>
    </main>
  );
}
