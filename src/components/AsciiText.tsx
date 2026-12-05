import { useEffect, useMemo, useRef, useState } from 'react';
import { animate, stagger } from 'animejs';

const SCRAMBLE_GLYPHS = '#@%*+=:-·';

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false,
  );

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const handler = (e: MediaQueryListEvent) => setReduced(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  return reduced;
}

export function HeroTitle({ text = 'It’s tiiime' }: { text?: string }) {
  const rootRef = useRef<HTMLHeadingElement | null>(null);
  const reduced = usePrefersReducedMotion();
  const chars = useMemo(() => Array.from(text), [text]);

  useEffect(() => {
    const el = rootRef.current;
    if (!el || reduced) return;
    const spans = el.querySelectorAll<HTMLElement>('[data-char]');
    const anim = animate(spans, {
      opacity: [0, 1],
      translateY: [10, 0],
      duration: 500,
      delay: stagger(36, { start: 60 }),
      ease: 'outCubic',
    });
    return () => {
      anim.pause();
    };
  }, [reduced, text]);

  return (
    <h1
      ref={rootRef}
      className="font-bold tracking-[-0.03em] text-[clamp(2.75rem,6vw,4.5rem)] leading-[1.02] text-[var(--text-primary)] select-none"
    >
      {chars.map((ch, idx) => (
        <span
          key={idx}
          data-char
          className="inline-block"
          style={{
            opacity: reduced ? 1 : 0,
          }}
        >
          {ch === ' ' ? '\u00A0' : ch}
        </span>
      ))}
    </h1>
  );
}

export function AsciiSubtitle({ text = 'Тайный Санта' }: { text?: string }) {
  const reduced = usePrefersReducedMotion();
  const [display, setDisplay] = useState(reduced ? text : '');

  useEffect(() => {
    if (reduced) {
      setDisplay(text);
      return;
    }

    const chars = Array.from(text);
    const state = { progress: 0 };
    const anim = animate(state, {
      progress: 1,
      duration: 850,
      delay: 220,
      ease: 'outQuad',
      onUpdate: () => {
        const locked = Math.floor(state.progress * chars.length);
        const out = chars
          .map((ch, i) => {
            if (ch === ' ') return ' ';
            if (i < locked) return ch;
            const gIdx = Math.floor(
              (state.progress * 27 + i * 3) % SCRAMBLE_GLYPHS.length,
            );
            return SCRAMBLE_GLYPHS[gIdx];
          })
          .join('');
        setDisplay(out);
      },
      onComplete: () => setDisplay(text),
    });

    return () => {
      anim.pause();
    };
  }, [text, reduced]);

  return (
    <p className="text-sm sm:text-base font-medium tracking-[-0.01em] text-[var(--text-secondary)] min-h-[1.35rem]">
      {display || '\u00A0'}
    </p>
  );
}

interface AsciiNameDecoderProps {
  name: string;
  masked: boolean;
  active: boolean;
}

export function AsciiNameDecoder({ name, masked, active }: AsciiNameDecoderProps) {
  const reduced = usePrefersReducedMotion();
  const [display, setDisplay] = useState<string>(name);

  useEffect(() => {
    if (masked) {
      const targetLen = Math.max(6, Math.min(14, Array.from(name).length));
      const updateMask = () => {
        let s = '';
        for (let i = 0; i < targetLen; i++) {
          s += SCRAMBLE_GLYPHS[Math.floor(Math.random() * (SCRAMBLE_GLYPHS.length - 1))];
        }
        setDisplay(s);
      };
      updateMask();
      if (reduced) return;
      const timer = window.setInterval(updateMask, 140);
      return () => window.clearInterval(timer);
    }

    if (!active || reduced) {
      setDisplay(name);
      return;
    }

    const chars = Array.from(name);
    const state = { progress: 0 };
    const anim = animate(state, {
      progress: 1,
      duration: Math.min(1500, Math.max(900, chars.length * 100)),
      ease: 'outCubic',
      onUpdate: () => {
        const lockedCount = Math.floor(state.progress * chars.length);
        const out = chars
          .map((ch, idx) => {
            if (ch === ' ') return ' ';
            if (idx < lockedCount) return ch;
            const gIdx = Math.floor((state.progress * 38 + idx * 5) % SCRAMBLE_GLYPHS.length);
            return SCRAMBLE_GLYPHS[gIdx];
          })
          .join('');
        setDisplay(out);
      },
      onComplete: () => setDisplay(name),
    });

    return () => {
      anim.pause();
    };
  }, [name, masked, active, reduced]);

  return (
    <span
      className={
        masked
          ? 'font-semibold tracking-[0.12em] tabular-nums text-[var(--accent-gold)] select-none'
          : 'font-bold tracking-[-0.025em] text-[var(--text-primary)] break-words'
      }
      style={{ overflowWrap: 'anywhere' }}
    >
      {display}
    </span>
  );
}
