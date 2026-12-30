import type { CampusData, LatLon, OsmTags, OsmWay, SchoolPick } from "../types";
import snapshot from "./minjok-campus.json";

type SnapshotWay = {
  id: number;
  tags: OsmTags;
  ring: [number, number][];
};

export const FEATURED_SCHOOL: SchoolPick = {
  id: "osm-way-474008944",
  name: "민족사관고등학교",
  region: "강원 횡성군 안흥면",
  lat: 37.4593851,
  lon: 128.143444,
  bbox: [37.4558594, 128.1390236, 37.4626321, 128.1481181],
  featured: true,
};

function toLatLon(pair: [number, number]): LatLon {
  return { lat: pair[0], lon: pair[1] };
}

export function featuredCampus(): CampusData {
  const ways: OsmWay[] = (snapshot.ways as unknown as SnapshotWay[]).map((way) => ({
    id: way.id,
    tags: way.tags,
    ring: way.ring.map(toLatLon),
  }));
  return {
    schoolName: FEATURED_SCHOOL.name,
    origin: { lat: FEATURED_SCHOOL.lat, lon: FEATURED_SCHOOL.lon },
    ways,
    source: "osm-snapshot",
  };
}

export function isFeaturedSchool(school: SchoolPick): boolean {
  return (
    school.id === FEATURED_SCHOOL.id ||
    school.name.includes("민족사관") ||
    (Math.abs(school.lat - FEATURED_SCHOOL.lat) < 0.01 &&
      Math.abs(school.lon - FEATURED_SCHOOL.lon) < 0.01)
  );
}
