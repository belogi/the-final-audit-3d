export type GenderId = 'male' | 'female' | 'neutral';
export type OutfitTypeId = 'suit' | 'dress';
export type HairStyleId = 'quiff' | 'slicked' | 'buzz' | 'bob' | 'ponytail' | 'curly' | 'waves';
export type FacialHairId = 'none' | 'stubble' | 'mustache' | 'goatee' | 'beard';
export type ScreenMode = 'title' | 'character' | 'playing' | 'paused' | 'gameover';

export interface CharacterConfig {
  gender: GenderId;
  outfitType: OutfitTypeId;
  outfitColor: string;
  skin: string;
  hairStyle: HairStyleId;
  hairColor: string;
  facialHair: FacialHairId;
}

export interface LeaderboardEntry {
  name: string;
  score: number;
  docs: number;
  isPlayer?: boolean;
}

export interface SaveState {
  totalDocs: number;
  highScore: number;
  hoverboards: number;
  magnetLevel: number;
  jetpackLevel: number;
  muted: boolean;
  char: CharacterConfig;
  leaderboard: LeaderboardEntry[];
}

export interface OutfitColorDef {
  id: string;
  name: string;
  main: string;
  dark: string;
  accent: string;
}

export interface SkinDef {
  id: string;
  name: string;
  base: string;
  shade: string;
}

export interface HairColorDef {
  id: string;
  name: string;
  color: string;
  dark: string;
}

export const GENDERS: { id: GenderId; label: string }[] = [
  { id: 'male', label: 'Male' },
  { id: 'female', label: 'Female' },
  { id: 'neutral', label: 'Neutral' },
];

export const OUTFIT_TYPES: { id: OutfitTypeId; label: string }[] = [
  { id: 'suit', label: 'Suit' },
  { id: 'dress', label: 'Dress' },
];

export const OUTFIT_COLORS: OutfitColorDef[] = [
  { id: 'navy', name: 'Classic Navy', main: '#1e355e', dark: '#12223d', accent: '#d62839' },
  { id: 'charcoal', name: 'Charcoal', main: '#384150', dark: '#1f2630', accent: '#e11d48' },
  { id: 'burgundy', name: 'Burgundy', main: '#7f1d28', dark: '#4f0f17', accent: '#f59e0b' },
  { id: 'emerald', name: 'Emerald', main: '#0b6e52', dark: '#064734', accent: '#facc15' },
  { id: 'royal', name: 'Royal Blue', main: '#1d4ed8', dark: '#1e3a8a', accent: '#fde047' },
  { id: 'mustard', name: 'Mustard Gold', main: '#c27b0e', dark: '#804f07', accent: '#1e3a8a' },
  { id: 'rose', name: 'Dusty Rose', main: '#be3a68', dark: '#802143', accent: '#fef08a' },
  { id: 'plum', name: 'Deep Plum', main: '#642b8a', dark: '#3d1757', accent: '#67e8f9' },
  { id: 'teal', name: 'Slate Teal', main: '#0f766e', dark: '#115e59', accent: '#fb7185' },
  { id: 'ivory', name: 'Ivory Cream', main: '#ece5d6', dark: '#b8ae99', accent: '#1d4ed8' },
];

export const SKIN_COLORS: SkinDef[] = [
  { id: 'porcelain', name: 'Porcelain', base: '#fbdcc4', shade: '#e8b99a' },
  { id: 'fair', name: 'Fair', base: '#f2c4a1', shade: '#d49a72' },
  { id: 'olive', name: 'Light Olive', base: '#e0a97d', shade: '#bd8154' },
  { id: 'tan', name: 'Warm Tan', base: '#c48350', shade: '#9b5f31' },
  { id: 'brown', name: 'Rich Brown', base: '#8d5524', shade: '#663a15' },
  { id: 'deep', name: 'Deep Ebony', base: '#54331d', shade: '#361e0e' },
];

export const HAIR_STYLES: { id: HairStyleId; label: string }[] = [
  { id: 'quiff', label: 'Quiff' },
  { id: 'slicked', label: 'Slicked' },
  { id: 'buzz', label: 'Buzz' },
  { id: 'bob', label: 'Bob' },
  { id: 'ponytail', label: 'Ponytail' },
  { id: 'curly', label: 'Curly' },
  { id: 'waves', label: 'Long Waves' },
];

export const HAIR_COLORS: HairColorDef[] = [
  { id: 'blonde', name: 'Nordic Blonde', color: '#e6b84c', dark: '#b88b28' },
  { id: 'darkblonde', name: 'Dark Blonde', color: '#b88e4e', dark: '#805f2d' },
  { id: 'auburn', name: 'Auburn', color: '#9c3f24', dark: '#692512' },
  { id: 'chestnut', name: 'Chestnut', color: '#613c24', dark: '#3d2414' },
  { id: 'espresso', name: 'Espresso', color: '#33221a', dark: '#1a100b' },
  { id: 'black', name: 'Jet Black', color: '#1e2024', dark: '#0b0c0e' },
  { id: 'silver', name: 'Silver', color: '#a1a8b3', dark: '#69717d' },
];

export const FACIAL_HAIRS: { id: FacialHairId; label: string }[] = [
  { id: 'none', label: 'None' },
  { id: 'stubble', label: 'Stubble' },
  { id: 'mustache', label: 'Mustache' },
  { id: 'goatee', label: 'Goatee' },
  { id: 'beard', label: 'Full Beard' },
];

export const LANE_WIDTH = 2.45;
export const ROAD_HALF_WIDTH = LANE_WIDTH * 1.62;
export const PLAYER_Z = 0;
export const CHUNK_LENGTH = 18;
export const NUM_CHUNKS = 10;
