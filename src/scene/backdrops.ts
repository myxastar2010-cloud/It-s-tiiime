export type BackdropId =
  | 'pine-tree'
  | 'aurora-peaks'
  | 'winter-globe'
  | 'fireplace-hearth'
  | 'frost-constellation';

export interface BackdropMeta {
  id: BackdropId;
  label: string;
  voidHex: string;
  bloomBonus: number;
  treeOffsetDesktopY: number;
  treeOffsetMobileY: number;
  camDistDesktop: number;
  camDistMobile: number;
}

export const BACKDROP_ORDER: BackdropId[] = [
  'pine-tree',
  'aurora-peaks',
  'winter-globe',
  'fireplace-hearth',
  'frost-constellation',
];

export const BACKDROP_META: Record<BackdropId, BackdropMeta> = {
  'pine-tree': {
    id: 'pine-tree',
    label: 'Ночная ёлка',
    voidHex: '#05060A',
    bloomBonus: 0,
    treeOffsetDesktopY: -1.05,
    treeOffsetMobileY: -1.10,
    camDistDesktop: 11.2,
    camDistMobile: 13.8,
  },
  'aurora-peaks': {
    id: 'aurora-peaks',
    label: 'Северное сияние',
    voidHex: '#040911',
    bloomBonus: 0.14,
    treeOffsetDesktopY: -0.95,
    treeOffsetMobileY: -1.0,
    camDistDesktop: 10.6,
    camDistMobile: 13.2,
  },
  'winter-globe': {
    id: 'winter-globe',
    label: 'Снежный шар',
    voidHex: '#06070D',
    bloomBonus: 0.08,
    treeOffsetDesktopY: -0.95,
    treeOffsetMobileY: -1.05,
    camDistDesktop: 10.4,
    camDistMobile: 13.0,
  },
  'fireplace-hearth': {
    id: 'fireplace-hearth',
    label: 'Зимний камин',
    voidHex: '#090604',
    bloomBonus: 0.18,
    treeOffsetDesktopY: -1.0,
    treeOffsetMobileY: -1.05,
    camDistDesktop: 10.2,
    camDistMobile: 12.8,
  },
  'frost-constellation': {
    id: 'frost-constellation',
    label: 'Ледяная звезда',
    voidHex: '#050810',
    bloomBonus: 0.10,
    treeOffsetDesktopY: -0.9,
    treeOffsetMobileY: -0.95,
    camDistDesktop: 10.5,
    camDistMobile: 13.2,
  },
};

const STORAGE_KEY = 'its_tiiime_last_backdrop_v1';

/**
 * Picks a random 3D ASCII backdrop on page load, guaranteed to differ from
 * the previous page load's backdrop stored in localStorage.
 */
export function pickNextBackdropOnLoad(): BackdropId {
  let prev: string | null = null;
  try {
    prev = localStorage.getItem(STORAGE_KEY);
  } catch {
    prev = null;
  }

  const candidates = BACKDROP_ORDER.filter((id) => id !== prev);
  const chosen = candidates[Math.floor(Math.random() * candidates.length)] ?? 'pine-tree';

  try {
    localStorage.setItem(STORAGE_KEY, chosen);
  } catch {
    // ignore storage errors
  }
  return chosen;
}

export function getNextBackdrop(current: BackdropId): BackdropId {
  const idx = BACKDROP_ORDER.indexOf(current);
  const next = BACKDROP_ORDER[(idx + 1) % BACKDROP_ORDER.length];
  try {
    localStorage.setItem(STORAGE_KEY, next);
  } catch {
    // ignore
  }
  return next;
}
