export type ScreenMode = 'title' | 'playing' | 'paused' | 'gameover';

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
  muted: boolean;
  shadows: boolean;
  leaderboard: LeaderboardEntry[];
}

export const LANE_WIDTH = 2.45;
export const ROAD_HALF_WIDTH = LANE_WIDTH * 1.62;
export const PLAYER_Z = 0;
export const CHUNK_LENGTH = 18;
export const NUM_CHUNKS = 10;
