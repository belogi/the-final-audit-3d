export type ShotMode = 'title' | 'gameplay' | 'char' | 'env' | 'env_detail' | null;

const raw = new URLSearchParams(window.location.search).get('shot');
export const SHOT: ShotMode =
  raw === 'title' || raw === 'gameplay' || raw === 'char' || raw === 'env' || raw === 'env_detail'
    ? raw
    : null;

if (SHOT) {
  let state = 1234567 >>> 0;
  Math.random = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
