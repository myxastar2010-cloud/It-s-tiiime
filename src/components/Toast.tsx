import { AnimatePresence, motion } from 'motion/react';
import { Check, Info, AlertCircle } from 'lucide-react';

export interface ToastItem {
  id: string;
  message: string;
  variant?: 'info' | 'success' | 'error';
}

export function ToastStack({ items }: { items: ToastItem[] }) {
  return (
    <div
      aria-live="polite"
      className="fixed bottom-5 left-1/2 -translate-x-1/2 z-[70] flex flex-col items-center gap-2 pointer-events-none px-4 w-full max-w-sm"
    >
      <AnimatePresence mode="popLayout">
        {items.map((item) => {
          const Icon =
            item.variant === 'error'
              ? AlertCircle
              : item.variant === 'success'
                ? Check
                : Info;
          const toneClass =
            item.variant === 'error'
              ? 'text-[#FF5C66]'
              : item.variant === 'success'
                ? 'text-[#34C769]'
                : 'text-white';

          return (
            <motion.div
              key={item.id}
              layout
              initial={{ opacity: 0, y: 12, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.96 }}
              transition={{ type: 'spring', stiffness: 440, damping: 32 }}
              role="status"
              className="glass-panel-strong pointer-events-auto rounded-full px-4 py-2.5 flex items-center gap-2 text-[13px] font-medium text-[var(--text-primary)]"
            >
              <Icon className={`w-4 h-4 shrink-0 ${toneClass}`} aria-hidden="true" />
              <span className="leading-snug">{item.message}</span>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
