import { describe, expect, it } from "vitest";
import {
  canDetonate,
  createScoreState,
  destructionPercent,
  isFever,
  nextReadyAt,
  registerHit,
  scoreFor,
  validNickname,
} from "../src/game/rules";
import { byScore } from "../src/rank/store";

describe("score rules", () => {
  it("starts fever after a combo and doubles score", () => {
    let state = createScoreState();
    for (let i = 0; i < 8; i++) state = registerHit(state, i * 0.4);
    expect(state.combo).toBe(8);
    expect(isFever(state, 3)).toBe(true);
    const feverScore = scoreFor(10, state, 3);
    const calm = scoreFor(10, { ...state, feverUntil: 0 }, 3);
    expect(feverScore).toBe(calm * 2);
  });

  it("resets combo after the window", () => {
    let state = registerHit(createScoreState(), 0);
    state = registerHit(state, 4);
    expect(state.combo).toBe(1);
  });

  it("blocks detonation during cooldown unless fever is on", () => {
    expect(canDetonate(1, 4, false, 2)).toBe(false);
    expect(canDetonate(1, 4, true, 2)).toBe(true);
    expect(canDetonate(1, 0, false, 0)).toBe(false);
    expect(nextReadyAt(10, false)).toBeGreaterThan(10);
    expect(nextReadyAt(10, true)).toBe(10);
  });

  it("reports destruction percent", () => {
    expect(destructionPercent(0, 100)).toBe(0);
    expect(destructionPercent(25, 100)).toBe(25);
    expect(destructionPercent(1, 3)).toBe(33.3);
  });

  it("accepts short nicknames only", () => {
    expect(validNickname("민")).toBe(false);
    expect(validNickname("민준")).toBe(true);
    expect(validNickname("abcdefghijk")).toBe(false);
  });
});

describe("ranking", () => {
  it("sorts higher scores first", () => {
    const rows = [
      { nick: "a", school: "가", score: 10, destruction: 10, at: 1 },
      { nick: "b", school: "나", score: 40, destruction: 20, at: 2 },
    ].sort(byScore);
    expect(rows[0].nick).toBe("b");
  });
});
