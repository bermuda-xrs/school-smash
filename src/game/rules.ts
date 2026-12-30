export const COMBO_WINDOW = 3;
export const FEVER_AT = 8;
export const FEVER_LEN = 10;
export const DETONATE_COOLDOWN = 4.5;
export const MAX_CHARGES = 16;

export type ScoreState = {
  combo: number;
  lastHitAt: number;
  feverUntil: number;
};

export function createScoreState(): ScoreState {
  return { combo: 0, lastHitAt: -999, feverUntil: 0 };
}

export function isFever(state: ScoreState, now: number): boolean {
  return now < state.feverUntil;
}

export function registerHit(state: ScoreState, now: number): ScoreState {
  const combo = now - state.lastHitAt <= COMBO_WINDOW ? state.combo + 1 : 1;
  let feverUntil = state.feverUntil;
  if (combo >= FEVER_AT && now >= feverUntil) {
    feverUntil = now + FEVER_LEN;
  }
  return { combo, lastHitAt: now, feverUntil };
}

export function comboMultiplier(combo: number): number {
  return Math.min(3, 1 + Math.max(0, combo - 1) * 0.2);
}

export function scoreFor(destroyed: number, state: ScoreState, now: number): number {
  const fever = isFever(state, now) ? 2 : 1;
  return Math.round(destroyed * 12 * comboMultiplier(state.combo) * fever);
}

export function destructionPercent(destroyed: number, total: number): number {
  if (total <= 0) return 0;
  return Math.min(100, Math.round((destroyed / total) * 1000) / 10);
}

export function canDetonate(now: number, readyAt: number, fever: boolean, charges: number): boolean {
  return charges > 0 && (fever || now >= readyAt);
}

export function nextReadyAt(now: number, fever: boolean): number {
  return fever ? now : now + DETONATE_COOLDOWN;
}

export function validNickname(nick: string): boolean {
  const t = nick.trim();
  return t.length >= 2 && t.length <= 10;
}
