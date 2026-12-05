import type { ThemePreset } from '../../shared/types';
import type { BackdropId } from './backdrops';

export interface SceneThemeConfig {
  id: ThemePreset;
  label: string;
  shaderMode: number;
  backgroundHex: string;
  pineDark: string;
  pineMid: string;
  pineBright: string;
  snowTip: string;
  garlandGold: string;
  starGold: string;
  baubleRed: string;
  baubleGold: string;
  baubleSilver: string;
  sparkPrimary: [number, number, number, number];
  sparkSecondary: [number, number, number, number];
}

export const SCENE_THEMES: Record<ThemePreset, SceneThemeConfig> = {
  midnight: {
    id: 'midnight',
    label: 'Midnight Pine',
    shaderMode: 0,
    backgroundHex: '#05060A',
    pineDark: '#0D3B26',
    pineMid: '#1C7847',
    pineBright: '#36D172',
    snowTip: '#E9F4FF',
    garlandGold: '#FFD166',
    starGold: '#FFE08A',
    baubleRed: '#F24B59',
    baubleGold: '#F5C869',
    baubleSilver: '#D9E8FF',
    sparkPrimary: [0.96, 0.78, 0.41, 1],
    sparkSecondary: [0.90, 0.28, 0.33, 1],
  },
  frost: {
    id: 'frost',
    label: 'Monochrome Frost',
    shaderMode: 1,
    backgroundHex: '#05080E',
    pineDark: '#16304D',
    pineMid: '#4C84B8',
    pineBright: '#A6D7FF',
    snowTip: '#F5FAFF',
    garlandGold: '#D8EEFF',
    starGold: '#FFFFFF',
    baubleRed: '#85C4FF',
    baubleGold: '#E8F5FF',
    baubleSilver: '#B7DEFF',
    sparkPrimary: [0.75, 0.90, 1.0, 1],
    sparkSecondary: [0.48, 0.72, 0.98, 1],
  },
  amber: {
    id: 'amber',
    label: 'Amber Terminal',
    shaderMode: 2,
    backgroundHex: '#080603',
    pineDark: '#4D2C0A',
    pineMid: '#A6631B',
    pineBright: '#F0A43C',
    snowTip: '#FFF1CF',
    garlandGold: '#FFD27A',
    starGold: '#FFE6A8',
    baubleRed: '#FF7D3B',
    baubleGold: '#FFB84D',
    baubleSilver: '#FFE2A8',
    sparkPrimary: [1.0, 0.72, 0.30, 1],
    sparkSecondary: [1.0, 0.48, 0.24, 1],
  },
};

export const CHARSET_PRESETS = {
  classic: ' .:-=+*#%@',
  crystal: ' .·:+*#%@',
  sparkle: ' .°+*#%@$',
} as const;

export type CharsetPresetKey = keyof typeof CHARSET_PRESETS;

export interface MotionLabConfig {
  backdrop: BackdropId;
  cellSize: number;
  charset: CharsetPresetKey;
  rotationSpeed: number;
  bloomIntensity: number;
  ditherStrength: number;
  snowDensity: number;
  quarksIntensity: number;
  theme: ThemePreset;
}

export const DEFAULT_LAB_CONFIG: MotionLabConfig = {
  backdrop: 'pine-tree',
  cellSize: 8,
  charset: 'classic',
  rotationSpeed: 0.42,
  bloomIntensity: 0.72,
  ditherStrength: 0.22,
  snowDensity: 1.0,
  quarksIntensity: 1.0,
  theme: 'midnight',
};
