import type { LatLon } from "../types";

const METERS_PER_DEG_LAT = 110540;

export function metersPerDegLon(lat: number): number {
  return 111320 * Math.cos((lat * Math.PI) / 180);
}

export function project(point: LatLon, origin: LatLon): { x: number; z: number } {
  return {
    x: (point.lon - origin.lon) * metersPerDegLon(origin.lat),
    z: -(point.lat - origin.lat) * METERS_PER_DEG_LAT,
  };
}

export function unproject(x: number, z: number, origin: LatLon): LatLon {
  return {
    lat: origin.lat - z / METERS_PER_DEG_LAT,
    lon: origin.lon + x / metersPerDegLon(origin.lat),
  };
}

export function centroid(points: LatLon[]): LatLon {
  if (points.length === 0) return { lat: 0, lon: 0 };
  let lat = 0;
  let lon = 0;
  for (const p of points) {
    lat += p.lat;
    lon += p.lon;
  }
  return { lat: lat / points.length, lon: lon / points.length };
}

export function bboxOf(points: LatLon[]): [number, number, number, number] {
  let south = Infinity;
  let west = Infinity;
  let north = -Infinity;
  let east = -Infinity;
  for (const p of points) {
    south = Math.min(south, p.lat);
    north = Math.max(north, p.lat);
    west = Math.min(west, p.lon);
    east = Math.max(east, p.lon);
  }
  return [south, west, north, east];
}

export function padBbox(
  bbox: [number, number, number, number],
  meters: number,
): [number, number, number, number] {
  const lat = (bbox[0] + bbox[2]) / 2;
  const dLat = meters / METERS_PER_DEG_LAT;
  const dLon = meters / metersPerDegLon(lat);
  return [bbox[0] - dLat, bbox[1] - dLon, bbox[2] + dLat, bbox[3] + dLon];
}

export function pointInRing(x: number, z: number, ring: { x: number; z: number }[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i].x;
    const zi = ring[i].z;
    const xj = ring[j].x;
    const zj = ring[j].z;
    const intersect = zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi + 0.0) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function ringArea(ring: { x: number; z: number }[]): number {
  let area = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    area += ring[j].x * ring[i].z - ring[i].x * ring[j].z;
  }
  return Math.abs(area) / 2;
}

export function closeRing<T extends { x: number; z: number }>(ring: T[]): T[] {
  if (ring.length < 2) return ring;
  const a = ring[0];
  const b = ring[ring.length - 1];
  if (a.x === b.x && a.z === b.z) return ring.slice(0, -1);
  return ring;
}
