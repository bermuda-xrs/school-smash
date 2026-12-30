export type LatLon = { lat: number; lon: number };

export type OsmTags = Record<string, string>;

export type OsmWay = {
  id: number;
  tags: OsmTags;
  ring: LatLon[];
};

export type CampusSource = "osm-live" | "osm-snapshot" | "generated-fallback";

export type CampusData = {
  schoolName: string;
  origin: LatLon;
  ways: OsmWay[];
  source: CampusSource;
};

export type SchoolPick = {
  id: string;
  name: string;
  region: string;
  lat: number;
  lon: number;
  bbox: [number, number, number, number];
  featured?: boolean;
};

export type BuildingSpec = {
  id: number;
  name: string;
  kind: string;
  height: number;
  ring: { x: number; z: number }[];
};

export type Voxel = {
  x: number;
  y: number;
  z: number;
  buildingId: number;
  wall: boolean;
  roof: boolean;
};

export type GeneratedCampus = {
  schoolName: string;
  source: CampusSource;
  cell: number;
  buildings: BuildingSpec[];
  voxels: Voxel[];
  ground: { x: number; z: number }[];
  roads: { x: number; z: number }[][];
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
};

export type RankEntry = {
  nick: string;
  school: string;
  score: number;
  destruction: number;
  at: number;
};
