import type { CampusData, LatLon, OsmTags, OsmWay, SchoolPick } from "../types";
import { bboxOf, centroid, padBbox } from "./geo";

type OverpassNode = { lat: number; lon: number };
type OverpassEl = {
  type: string;
  id: number;
  tags?: OsmTags;
  geometry?: OverpassNode[];
  members?: { type: string; role: string; geometry?: OverpassNode[] }[];
};

export function isBuildingWay(tags: OsmTags): boolean {
  return Boolean(tags.building) && tags.building !== "no";
}

export function isCampusWay(tags: OsmTags): boolean {
  return (
    isBuildingWay(tags) ||
    tags.amenity === "school" ||
    tags.amenity === "university" ||
    tags.leisure === "pitch" ||
    tags.leisure === "track" ||
    tags.leisure === "stadium" ||
    Boolean(tags.highway)
  );
}

function ringFromGeometry(geometry: OverpassNode[] | undefined): LatLon[] {
  if (!geometry || geometry.length < 2) return [];
  return geometry.map((g) => ({ lat: g.lat, lon: g.lon }));
}

export function parseOverpass(json: unknown, school: SchoolPick): CampusData {
  const elements = (json as { elements?: OverpassEl[] }).elements ?? [];
  const ways: OsmWay[] = [];
  for (const el of elements) {
    const tags = el.tags ?? {};
    if (el.type === "way") {
      const ring = ringFromGeometry(el.geometry);
      if (ring.length >= 2 && isCampusWay(tags)) ways.push({ id: el.id, tags, ring });
    } else if (el.type === "relation" && (isBuildingWay(tags) || tags.amenity === "school")) {
      const outers = (el.members ?? []).filter((m) => m.role === "outer" || m.role === "");
      outers.forEach((member, i) => {
        const ring = ringFromGeometry(member.geometry);
        if (ring.length >= 3) ways.push({ id: el.id * 1000 + i, tags, ring });
      });
    }
  }
  return {
    schoolName: school.name,
    origin: { lat: school.lat, lon: school.lon },
    ways,
    source: "osm-live",
  };
}

function attr(tag: string, name: string): string | null {
  const m = tag.match(new RegExp(`${name}="([^"]*)"`));
  return m ? decodeXml(m[1]) : null;
}

function decodeXml(value: string): string {
  return value
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

export function parseOsmXml(xml: string, school: SchoolPick): CampusData {
  const nodes = new Map<string, LatLon>();
  for (const m of xml.matchAll(/<node\b([^>]*)\/?>/g)) {
    const id = attr(m[1], "id");
    const lat = Number(attr(m[1], "lat"));
    const lon = Number(attr(m[1], "lon"));
    if (id && Number.isFinite(lat) && Number.isFinite(lon)) nodes.set(id, { lat, lon });
  }
  const ways: OsmWay[] = [];
  for (const m of xml.matchAll(/<way\b([^>]*)>([\s\S]*?)<\/way>/g)) {
    const id = Number(attr(m[1], "id"));
    const body = m[2];
    const tags: OsmTags = {};
    for (const t of body.matchAll(/<tag\b([^>]*)\/?>/g)) {
      const k = attr(t[1], "k");
      const v = attr(t[1], "v");
      if (k && v) tags[k] = v;
    }
    if (!isCampusWay(tags) || !Number.isFinite(id)) continue;
    const ring: LatLon[] = [];
    for (const nd of body.matchAll(/<nd\b([^>]*)\/?>/g)) {
      const ref = attr(nd[1], "ref");
      const pt = ref ? nodes.get(ref) : undefined;
      if (pt) ring.push(pt);
    }
    if (ring.length >= 2) ways.push({ id, tags, ring });
  }
  return {
    schoolName: school.name,
    origin: { lat: school.lat, lon: school.lon },
    ways,
    source: "osm-live",
  };
}

export function campusBbox(school: SchoolPick): [number, number, number, number] {
  return padBbox(school.bbox, 40);
}

export function schoolFromNominatim(row: {
  osm_type?: string;
  osm_id?: number;
  lat: string;
  lon: string;
  name?: string;
  display_name?: string;
  boundingbox?: string[];
}): SchoolPick | null {
  const lat = Number(row.lat);
  const lon = Number(row.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  const bb = row.boundingbox;
  const bbox: [number, number, number, number] =
    bb && bb.length === 4
      ? [Number(bb[0]), Number(bb[2]), Number(bb[1]), Number(bb[3])]
      : [lat - 0.002, lon - 0.002, lat + 0.002, lon + 0.002];
  const display = row.display_name ?? row.name ?? "학교";
  const name = row.name || display.split(",")[0] || "학교";
  const region = display.split(",").slice(1, 4).join(",").trim();
  return {
    id: `${row.osm_type ?? "place"}-${row.osm_id ?? `${lat},${lon}`}`,
    name,
    region,
    lat,
    lon,
    bbox,
  };
}

export function originFromWays(ways: OsmWay[], fallback: LatLon): LatLon {
  const school = ways.find((w) => w.tags.amenity === "school" && w.ring.length >= 3);
  if (school) return centroid(school.ring);
  const buildings = ways.filter((w) => isBuildingWay(w.tags));
  if (buildings.length) return centroid(buildings.flatMap((w) => w.ring));
  return fallback;
}

export function bboxFromWays(ways: OsmWay[], fallback: [number, number, number, number]) {
  const pts = ways.flatMap((w) => w.ring);
  return pts.length ? bboxOf(pts) : fallback;
}
