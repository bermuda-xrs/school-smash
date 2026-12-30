import type { RankEntry } from "../types";

const NICK_KEY = "school-smash.nick";
const RANK_KEY = "school-smash.ranks";
const MAX_RANKS = 30;

export function loadNickname(): string {
  try {
    return localStorage.getItem(NICK_KEY) ?? "";
  } catch {
    return "";
  }
}

export function saveNickname(nick: string): void {
  localStorage.setItem(NICK_KEY, nick.trim());
}

export function loadRanks(): RankEntry[] {
  try {
    const raw = localStorage.getItem(RANK_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as RankEntry[];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isRank).sort(byScore);
  } catch {
    return [];
  }
}

export function saveRank(entry: RankEntry): RankEntry[] {
  const next = [...loadRanks(), entry].sort(byScore).slice(0, MAX_RANKS);
  localStorage.setItem(RANK_KEY, JSON.stringify(next));
  return next;
}

export function byScore(a: RankEntry, b: RankEntry): number {
  if (b.score !== a.score) return b.score - a.score;
  return b.destruction - a.destruction;
}

function isRank(value: unknown): value is RankEntry {
  if (!value || typeof value !== "object") return false;
  const v = value as RankEntry;
  return (
    typeof v.nick === "string" &&
    typeof v.school === "string" &&
    typeof v.score === "number" &&
    typeof v.destruction === "number" &&
    typeof v.at === "number"
  );
}
