import type { SaveState } from './types';

const STORAGE_KEY = 'the_final_audit_3d_save_v1';

export const DEFAULT_SAVE: SaveState = {
  totalDocs: 1240,
  highScore: 28450,
  hoverboards: 3,
  magnetLevel: 1,
  jetpackLevel: 1,
  muted: false,
  char: {
    gender: 'male',
    outfitType: 'suit',
    outfitColor: 'navy',
    skin: 'fair',
    hairStyle: 'quiff',
    hairColor: 'blonde',
    facialHair: 'none',
  },
  leaderboard: [
    { name: 'Astrid K.', score: 42180, docs: 912 },
    { name: 'Lukas S.', score: 34900, docs: 745 },
    { name: 'You', score: 28450, docs: 612, isPlayer: true },
    { name: 'Freja L.', score: 19620, docs: 430 },
    { name: 'Oskar B.', score: 14820, docs: 386 },
  ],
};

export function loadSave(): SaveState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(DEFAULT_SAVE);
    const parsed = JSON.parse(raw) as Partial<SaveState>;
    return {
      ...structuredClone(DEFAULT_SAVE),
      ...parsed,
      char: { ...DEFAULT_SAVE.char, ...(parsed.char ?? {}) },
      leaderboard: Array.isArray(parsed.leaderboard) && parsed.leaderboard.length > 0
        ? parsed.leaderboard
        : structuredClone(DEFAULT_SAVE.leaderboard),
    };
  } catch {
    return structuredClone(DEFAULT_SAVE);
  }
}

export function persistSave(save: SaveState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(save));
  } catch {
    // Ignore storage quota errors in restricted sandboxes
  }
}
