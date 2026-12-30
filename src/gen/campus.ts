import type {
  BuildingSpec,
  CampusData,
  GeneratedCampus,
  OsmWay,
  SchoolPick,
  Voxel,
} from "../types";
import { closeRing, pointInRing, project, ringArea } from "../osm/geo";
import { isBuildingWay } from "../osm/parse";
import { buildingHeight } from "./height";

const MAX_VOXELS = 5200;
const MIN_CELL = 2.2;
const MAX_CELL = 5.5;

export function generateCampus(data: CampusData): GeneratedCampus {
  const origin = data.origin;
  const buildingWays = data.ways.filter((w) => isBuildingWay(w.tags) && w.ring.length >= 3);
  const buildings = buildingWays
    .map((way) => toBuilding(way, origin))
    .filter((b) => b.ring.length >= 3 && ringArea(b.ring) >= 12);

  const groundWay =
    data.ways.find((w) => w.tags.amenity === "school" && w.ring.length >= 3) ??
    data.ways.find((w) => w.tags.amenity === "university" && w.ring.length >= 3);
  const ground = groundWay
    ? closeRing(groundWay.ring.map((p) => project(p, origin)))
    : hullFromBuildings(buildings);

  const roads = data.ways
    .filter((w) => w.tags.highway && w.ring.length >= 2)
    .map((w) => w.ring.map((p) => project(p, origin)))
    .map((road) => road.filter((p) => Math.hypot(p.x, p.z) < 420))
    .filter((road) => road.length >= 2);

  const usable = buildings.length ? buildings : fallbackBuildings(data.schoolName, ground);
  const bounds = boundsOf(usable, []);
  const cell = chooseCell(usable);
  const voxels = voxelize(usable, cell);

  return {
    schoolName: data.schoolName,
    source: buildings.length ? data.source : "generated-fallback",
    cell,
    buildings: usable,
    voxels,
    ground,
    roads,
    bounds,
  };
}

function toBuilding(way: OsmWay, origin: CampusData["origin"]): BuildingSpec {
  return {
    id: way.id,
    name: way.tags.name || way.tags["name:ko"] || "",
    kind: way.tags.building || "yes",
    height: buildingHeight(way.tags),
    ring: closeRing(way.ring.map((p) => project(p, origin))),
  };
}

function boundsOf(buildings: BuildingSpec[], ground: { x: number; z: number }[]) {
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  const pts = [...ground, ...buildings.flatMap((b) => b.ring)];
  for (const p of pts) {
    minX = Math.min(minX, p.x);
    maxX = Math.max(maxX, p.x);
    minZ = Math.min(minZ, p.z);
    maxZ = Math.max(maxZ, p.z);
  }
  if (!Number.isFinite(minX)) {
    return { minX: -40, maxX: 40, minZ: -40, maxZ: 40 };
  }
  return { minX, maxX, minZ, maxZ };
}

function chooseCell(buildings: BuildingSpec[]): number {
  let cell = MIN_CELL;
  for (let i = 0; i < 8; i++) {
    if (estimateVoxels(buildings, cell) <= MAX_VOXELS) return cell;
    cell = Math.min(MAX_CELL, cell * 1.15);
  }
  return cell;
}

function estimateVoxels(buildings: BuildingSpec[], cell: number): number {
  let n = 0;
  for (const b of buildings) {
    const area = ringArea(b.ring);
    const floors = Math.max(1, Math.round(b.height / cell));
    n += Math.ceil(area / (cell * cell)) * floors;
  }
  return n;
}

export function voxelize(buildings: BuildingSpec[], cell: number): Voxel[] {
  const voxels: Voxel[] = [];
  for (const building of buildings) {
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (const p of building.ring) {
      minX = Math.min(minX, p.x);
      maxX = Math.max(maxX, p.x);
      minZ = Math.min(minZ, p.z);
      maxZ = Math.max(maxZ, p.z);
    }
    const floors = Math.max(1, Math.round(building.height / cell));
    const x0 = Math.floor(minX / cell);
    const x1 = Math.ceil(maxX / cell);
    const z0 = Math.floor(minZ / cell);
    const z1 = Math.ceil(maxZ / cell);
    for (let ix = x0; ix <= x1; ix++) {
      for (let iz = z0; iz <= z1; iz++) {
        const x = ix * cell + cell / 2;
        const z = iz * cell + cell / 2;
        if (!pointInRing(x, z, building.ring) && !pointInRing(x, z, inflate(building.ring, cell * 0.15))) {
          continue;
        }
        const wall = isWall(x, z, building.ring, cell);
        for (let iy = 0; iy < floors; iy++) {
          voxels.push({
            x,
            y: iy * cell + cell / 2,
            z,
            buildingId: building.id,
            wall,
            roof: iy === floors - 1,
          });
          if (voxels.length >= MAX_VOXELS) return voxels;
        }
      }
    }
  }
  return voxels;
}

function inflate(ring: { x: number; z: number }[], amount: number) {
  let cx = 0;
  let cz = 0;
  for (const p of ring) {
    cx += p.x;
    cz += p.z;
  }
  cx /= ring.length;
  cz /= ring.length;
  return ring.map((p) => {
    const dx = p.x - cx;
    const dz = p.z - cz;
    const len = Math.hypot(dx, dz) || 1;
    return { x: p.x + (dx / len) * amount, z: p.z + (dz / len) * amount };
  });
}

function isWall(x: number, z: number, ring: { x: number; z: number }[], cell: number): boolean {
  const step = cell * 0.55;
  return (
    !pointInRing(x + step, z, ring) ||
    !pointInRing(x - step, z, ring) ||
    !pointInRing(x, z + step, ring) ||
    !pointInRing(x, z - step, ring)
  );
}

function hullFromBuildings(buildings: BuildingSpec[]): { x: number; z: number }[] {
  if (!buildings.length) {
    return [
      { x: -36, z: -28 },
      { x: 36, z: -28 },
      { x: 36, z: 28 },
      { x: -36, z: 28 },
    ];
  }
  const b = boundsOf(buildings, []);
  const pad = 12;
  return [
    { x: b.minX - pad, z: b.minZ - pad },
    { x: b.maxX + pad, z: b.minZ - pad },
    { x: b.maxX + pad, z: b.maxZ + pad },
    { x: b.minX - pad, z: b.maxZ + pad },
  ];
}

export function fallbackCampus(school: SchoolPick): CampusData {
  return {
    schoolName: school.name,
    origin: { lat: school.lat, lon: school.lon },
    ways: [],
    source: "generated-fallback",
  };
}

function fallbackBuildings(name: string, ground: { x: number; z: number }[]): BuildingSpec[] {
  const seed = hash(name);
  const cx = ground.reduce((s, p) => s + p.x, 0) / Math.max(1, ground.length);
  const cz = ground.reduce((s, p) => s + p.z, 0) / Math.max(1, ground.length);
  const specs = [
    { dx: 0, dz: 0, w: 28, d: 14, h: 11, kind: "school" },
    { dx: -22, dz: 16, w: 16, d: 12, h: 9, kind: "school" },
    { dx: 22, dz: 14, w: 18, d: 12, h: 12, kind: "dormitory" },
    { dx: 4, dz: -20, w: 20, d: 16, h: 8, kind: "gymnasium" },
  ];
  return specs.map((s, i) => {
    const jitter = ((seed >> (i * 3)) & 7) - 3;
    return {
      id: -(i + 1),
      name: "",
      kind: s.kind,
      height: s.h,
      ring: rect(cx + s.dx + jitter, cz + s.dz - jitter, s.w, s.d),
    };
  });
}

function rect(cx: number, cz: number, w: number, d: number) {
  return [
    { x: cx - w / 2, z: cz - d / 2 },
    { x: cx + w / 2, z: cz - d / 2 },
    { x: cx + w / 2, z: cz + d / 2 },
    { x: cx - w / 2, z: cz + d / 2 },
  ];
}

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
