import { featuredCampus, isFeaturedSchool } from "../data/featured";
import { fallbackCampus } from "../gen/campus";
import type { CampusData, SchoolPick } from "../types";
import { campusBbox, isBuildingWay, originFromWays, parseOsmXml, parseOverpass, schoolFromNominatim } from "./parse";

const OVERPASS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
];

function overpassQuery(bbox: [number, number, number, number]): string {
  const [s, w, n, e] = bbox;
  return `[out:json][timeout:20];
(
  way["building"](${s},${w},${n},${e});
  relation["building"](${s},${w},${n},${e});
  way["amenity"="school"](${s},${w},${n},${e});
  way["amenity"="university"](${s},${w},${n},${e});
  way["highway"](${s},${w},${n},${e});
);
out geom;`;
}

async function fetchText(url: string, init?: RequestInit, ms = 12000): Promise<string> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  try {
    const res = await fetch(url, { ...init, signal: ctrl.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.text();
  } finally {
    clearTimeout(t);
  }
}

export async function searchSchools(query: string): Promise<SchoolPick[]> {
  const q = query.trim();
  if (!q) return [];
  const url =
    "https://nominatim.openstreetmap.org/search?" +
    new URLSearchParams({
      q,
      format: "json",
      addressdetails: "0",
      limit: "8",
      countrycodes: "kr",
    }).toString();
  const text = await fetchText(url, { headers: { Accept: "application/json" } }, 10000);
  const rows = JSON.parse(text) as Array<{
    osm_type?: string;
    osm_id?: number;
    lat: string;
    lon: string;
    name?: string;
    display_name?: string;
    boundingbox?: string[];
    type?: string;
    class?: string;
  }>;
  return rows
    .filter((r) => {
      const blob = `${r.name ?? ""} ${r.display_name ?? ""} ${r.type ?? ""} ${r.class ?? ""}`;
      return /학교|school|university|college|고등학교|중학교|초등학교|대학교/i.test(blob);
    })
    .map(schoolFromNominatim)
    .filter((s): s is SchoolPick => Boolean(s));
}

export async function loadCampus(school: SchoolPick): Promise<CampusData> {
  if (isFeaturedSchool(school)) return featuredCampus();
  const live = await loadLiveCampus(school, 12000);
  return live ?? fallbackCampus(school);
}

async function loadLiveCampus(school: SchoolPick, timeoutMs: number): Promise<CampusData | null> {
  const bbox = campusBbox(school);
  for (const endpoint of OVERPASS) {
    try {
      const text = await fetchText(
        endpoint,
        {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8" },
          body: "data=" + encodeURIComponent(overpassQuery(bbox)),
        },
        timeoutMs,
      );
      const campus = parseOverpass(JSON.parse(text), school);
      if (campus.ways.some((w) => isBuildingWay(w.tags))) {
        campus.origin = originFromWays(campus.ways, campus.origin);
        return campus;
      }
    } catch {
      // try the next public endpoint
    }
  }

  try {
    const [s, w, n, e] = bbox;
    const xml = await fetchText(
      `https://api.openstreetmap.org/api/0.6/map?bbox=${w},${s},${e},${n}`,
      undefined,
      timeoutMs,
    );
    const campus = parseOsmXml(xml, school);
    if (campus.ways.some((way) => isBuildingWay(way.tags))) {
      campus.origin = originFromWays(campus.ways, campus.origin);
      return campus;
    }
  } catch {
    // caller decides the fallback
  }
  return null;
}
