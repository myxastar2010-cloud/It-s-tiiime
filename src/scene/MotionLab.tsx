import { useEffect, useRef } from 'react';
import type { ThemePreset } from '../../shared/types';
import { BACKDROP_META, type BackdropId } from './backdrops';
import { DEFAULT_LAB_CONFIG, type CharsetPresetKey, type MotionLabConfig } from './palettes';

interface MotionLabProps {
  open: boolean;
  config: MotionLabConfig;
  onChange: (next: MotionLabConfig) => void;
  onReplayGrowth: () => void;
  onTestReveal: () => void;
  onClose: () => void;
}

export function MotionLab({
  open,
  config,
  onChange,
  onReplayGrowth,
  onTestReveal,
  onClose,
}: MotionLabProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const stateRef = useRef<MotionLabConfig>({ ...config });
  const callbacksRef = useRef({ onChange, onReplayGrowth, onTestReveal, onClose });
  callbacksRef.current = { onChange, onReplayGrowth, onTestReveal, onClose };

  useEffect(() => {
    stateRef.current = { ...config };
  }, [config]);

  useEffect(() => {
    if (!open || !hostRef.current) return;

    let disposed = false;
    let paneInstance: { dispose: () => void } | null = null;

    interface TweakpaneBinding {
      on(event: 'change', cb: () => void): void;
    }
    interface TweakpaneButton {
      on(event: 'click', cb: () => void): void;
    }
    interface TweakpaneRoot {
      addBinding(obj: object, key: string, opts?: Record<string, unknown>): TweakpaneBinding;
      addBlade(opts: { view: string }): void;
      addButton(opts: { title: string }): TweakpaneButton;
      refresh(): void;
      dispose(): void;
    }

    import('tweakpane').then(({ Pane }) => {
      if (disposed || !hostRef.current) return;

      const params = { ...stateRef.current };
      const pane = new Pane({
        container: hostRef.current,
        title: 'Motion Lab (Shift + D)',
      }) as unknown as TweakpaneRoot;
      paneInstance = pane;

      const emit = () => callbacksRef.current.onChange({ ...params });

      pane
        .addBinding(params, 'backdrop', {
          label: 'Сцена / фон',
          options: {
            [BACKDROP_META['pine-tree'].label]: 'pine-tree' as BackdropId,
            [BACKDROP_META['aurora-peaks'].label]: 'aurora-peaks' as BackdropId,
            [BACKDROP_META['winter-globe'].label]: 'winter-globe' as BackdropId,
            [BACKDROP_META['fireplace-hearth'].label]: 'fireplace-hearth' as BackdropId,
            [BACKDROP_META['frost-constellation'].label]: 'frost-constellation' as BackdropId,
          },
        })
        .on('change', emit);

      pane
        .addBinding(params, 'cellSize', { label: 'Ячейка ASCII', min: 5, max: 16, step: 1 })
        .on('change', emit);

      pane
        .addBinding(params, 'charset', {
          label: 'Символы',
          options: {
            'Классика .:-=+*#%@': 'classic' as CharsetPresetKey,
            'Кристалл .·:+*#%@': 'crystal' as CharsetPresetKey,
            'Искры .°+*#%@$': 'sparkle' as CharsetPresetKey,
          },
        })
        .on('change', emit);

      pane
        .addBinding(params, 'theme', {
          label: 'Палитра',
          options: {
            'Midnight Pine': 'midnight' as ThemePreset,
            'Monochrome Frost': 'frost' as ThemePreset,
            'Amber Terminal': 'amber' as ThemePreset,
          },
        })
        .on('change', emit);

      pane
        .addBinding(params, 'rotationSpeed', { label: 'Вращение', min: 0, max: 2.0, step: 0.05 })
        .on('change', emit);

      pane
        .addBinding(params, 'bloomIntensity', { label: 'Bloom', min: 0, max: 1.8, step: 0.05 })
        .on('change', emit);

      pane
        .addBinding(params, 'ditherStrength', { label: 'Дизеринг', min: 0, max: 0.5, step: 0.02 })
        .on('change', emit);

      pane
        .addBinding(params, 'snowDensity', { label: 'Снег', min: 0, max: 2.0, step: 0.1 })
        .on('change', emit);

      pane
        .addBinding(params, 'quarksIntensity', { label: 'Частицы', min: 0, max: 2.0, step: 0.1 })
        .on('change', emit);

      pane.addBlade({ view: 'separator' });

      pane.addButton({ title: 'Перезапустить рост ёлки' }).on('click', () => {
        callbacksRef.current.onReplayGrowth();
      });

      pane.addButton({ title: 'Тест рассыпания и жеребьёвки' }).on('click', () => {
        callbacksRef.current.onTestReveal();
      });

      pane.addButton({ title: 'Скопировать пресет JSON' }).on('click', () => {
        navigator.clipboard?.writeText(JSON.stringify(params, null, 2)).catch(() => {});
      });

      pane.addButton({ title: 'Сбросить по умолчанию' }).on('click', () => {
        Object.assign(params, DEFAULT_LAB_CONFIG);
        pane.refresh();
        emit();
      });

      pane.addButton({ title: 'Закрыть панель' }).on('click', () => {
        callbacksRef.current.onClose();
      });
    });

    return () => {
      disposed = true;
      paneInstance?.dispose();
    };
  }, [open]);

  if (!open) return null;

  return (
    <aside
      aria-label="Панель настройки моушена"
      className="fixed bottom-4 right-4 z-50 w-[290px] max-w-[calc(100vw-2rem)] shadow-2xl rounded-xl overflow-hidden"
    >
      <div ref={hostRef} />
    </aside>
  );
}
