import { useEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useDragControls, type PanInfo } from 'motion/react';
import { X } from 'lucide-react';

interface GlassModalProps {
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  maxWidthClass?: string;
  children: ReactNode;
}

export function GlassModal({
  open,
  title,
  subtitle,
  onClose,
  maxWidthClass = 'max-w-[460px]',
  children,
}: GlassModalProps) {
  const dragControls = useDragControls();

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const handleDragEnd = (_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    if (info.offset.y > 110 || info.velocity.y > 420) {
      onClose();
    }
  };

  const modalContent = (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 pointer-events-auto flex items-end sm:items-center justify-center sm:p-5"
          role="dialog"
          aria-modal="true"
          aria-labelledby="glass-modal-title"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onClose}
            className="fixed inset-0 z-0 bg-black/60 backdrop-blur-sm"
          />

          <motion.div
            initial={{ opacity: 0, y: 32, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 24, scale: 0.98 }}
            transition={{ type: 'spring', stiffness: 400, damping: 34, mass: 0.85 }}
            drag="y"
            dragControls={dragControls}
            dragListener={false}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.35 }}
            onDragEnd={handleDragEnd}
            className={`glass-panel-strong relative z-10 pointer-events-auto w-full ${maxWidthClass} rounded-t-[28px] sm:rounded-[28px] max-h-[92dvh] overflow-y-auto px-5 pt-3 pb-7 sm:p-6`}
          >
            {/* Mobile pull handle */}
            <div
              onPointerDown={(e) => dragControls.start(e)}
              className="sm:hidden py-2 -mt-1 mb-1 flex justify-center cursor-grab active:cursor-grabbing touch-none"
            >
              <div className="h-1 w-9 rounded-full bg-white/25" />
            </div>

            <div className="relative z-20 flex items-start justify-between gap-4 mb-5">
              <div>
                <h2
                  id="glass-modal-title"
                  className="font-bold text-xl sm:text-2xl tracking-[-0.02em] leading-tight text-[var(--text-primary)]"
                >
                  {title}
                </h2>
                {subtitle && (
                  <p className="mt-1 text-[13px] leading-snug text-[var(--text-secondary)]">
                    {subtitle}
                  </p>
                )}
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Закрыть окно"
                className="relative z-30 min-h-[38px] min-w-[38px] rounded-full bg-white/[0.07] hover:bg-white/[0.14] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer shrink-0"
              >
                <X className="w-4 h-4 pointer-events-none" aria-hidden="true" />
              </button>
            </div>

            {children}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );

  if (typeof document === 'undefined') return null;
  return createPortal(modalContent, document.body);
}
