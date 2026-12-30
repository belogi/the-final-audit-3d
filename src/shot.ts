export type ShotMode =
  | 'title'
  | 'gameplay'
  | 'char'
  | 'env'
  | 'env_detail'
  | 'runner_stand'
  | 'runner_stand_back'
  | 'officer_stand'
  | 'officer_stand_back'
  | null;

const VALID_SHOTS = new Set([
  'title',
  'gameplay',
  'char',
  'env',
  'env_detail',
  'runner_stand',
  'runner_stand_back',
  'officer_stand',
  'officer_stand_back',
]);
const raw = new URLSearchParams(window.location.search).get('shot');
export const SHOT: ShotMode = raw && VALID_SHOTS.has(raw) ? (raw as ShotMode) : null;

if (SHOT) {
  let state = 1234567 >>> 0;
  Math.random = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
