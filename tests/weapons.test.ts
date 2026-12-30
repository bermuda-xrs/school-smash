import { describe, expect, it } from "vitest";
import { canDetonate, MAX_CHARGES, SCORE_PER_VOXEL, scoreFor, createScoreState } from "../src/game/rules";
import { searchListedSchools, SCHOOL_LIST } from "../src/data/schools";
import { validPin } from "../src/rank/account";
import { WEAPONS, weaponById } from "../src/game/weapons";

describe("weapons", () => {
  it("has the 13 original weapons and no unlock cost", () => {
    expect(WEAPONS).toHaveLength(13);
    expect(WEAPONS.map((w) => w.name)).toEqual([
      "축구공",
      "운동화",
      "대포",
      "한정선",
      "햄찌",
      "냥이",
      "토순이",
      "급식판",
      "도와조",
      "미사일",
      "다이너마이트",
      "불꽃놀이",
      "운석",
    ]);
    expect(weaponById("meteor")?.cooldown).toBe(3);
    expect(weaponById("missile")?.cooldown).toBe(1);
    expect(weaponById("dyna")?.plants).toBe(true);
    expect(weaponById("mochi")?.bounceRadius).toBe(7);
  });

  it("scores 10 points per voxel before multipliers", () => {
    expect(SCORE_PER_VOXEL).toBe(10);
    expect(scoreFor(3, createScoreState(), 0)).toBe(30);
  });

  it("lets the detonator fire whenever charges are stuck, up to 30", () => {
    expect(MAX_CHARGES).toBe(30);
    expect(canDetonate(0)).toBe(false);
    expect(canDetonate(2)).toBe(true);
  });
});

describe("school list and pin", () => {
  it("keeps the fixed list and finds a school by short name", () => {
    expect(SCHOOL_LIST.length).toBe(816);
    expect(searchListedSchools("민사고").some((s) => s.name === "민족사관고등학교")).toBe(true);
    expect(searchListedSchools("민족사관").some((s) => s.name === "민족사관고등학교")).toBe(true);
  });

  it("accepts only a 4 digit pin", () => {
    expect(validPin("1234")).toBe(true);
    expect(validPin("123")).toBe(false);
    expect(validPin("12a4")).toBe(false);
  });
});
