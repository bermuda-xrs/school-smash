import type { OsmTags } from "../types";

const LEVEL_METERS = 3.3;

export function parseMeters(raw: string | undefined): number | null {
  if (!raw) return null;
  const m = raw.trim().toLowerCase().replace(",", ".");
  const feet = m.match(/^([\d.]+)\s*(ft|feet|')$/);
  if (feet) {
    const n = Number(feet[1]);
    return Number.isFinite(n) ? n * 0.3048 : null;
  }
  const n = Number(m.replace(/m$/, "").trim());
  return Number.isFinite(n) && n > 0 ? n : null;
}

export function defaultHeight(tags: OsmTags): number {
  const kind = (tags.building || tags.amenity || "yes").toLowerCase();
  if (kind === "dormitory" || kind === "apartments" || kind === "residential") return 12;
  if (kind === "school" || kind === "university" || kind === "college") return 10;
  if (kind === "gymnasium" || kind === "sports_hall" || tags.leisure === "sports_centre") return 9;
  if (kind === "roof" || kind === "garage" || kind === "shed") return 3.5;
  if (kind === "house") return 6.5;
  return 8;
}

export function buildingHeight(tags: OsmTags): number {
  const tagged = parseMeters(tags.height);
  if (tagged) return clampHeight(tagged);
  const levels = Number(tags["building:levels"]);
  if (Number.isFinite(levels) && levels > 0) return clampHeight(levels * LEVEL_METERS);
  return clampHeight(defaultHeight(tags));
}

function clampHeight(h: number): number {
  return Math.min(48, Math.max(3, h));
}
