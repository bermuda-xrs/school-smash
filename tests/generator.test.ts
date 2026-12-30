import { describe, expect, it } from "vitest";
import { featuredCampus, FEATURED_SCHOOL } from "../src/data/featured";
import { generateCampus, voxelize } from "../src/gen/campus";
import { buildingHeight, parseMeters } from "../src/gen/height";
import { pointInRing, project } from "../src/osm/geo";
import { parseOsmXml, parseOverpass } from "../src/osm/parse";
import { fallbackCampus } from "../src/gen/campus";

describe("height", () => {
  it("reads meters and feet", () => {
    expect(parseMeters("12")).toBe(12);
    expect(parseMeters("10 m")).toBe(10);
    expect(parseMeters("20 ft")).toBeCloseTo(6.096);
  });

  it("prefers height, then levels, then a default", () => {
    expect(buildingHeight({ building: "school", height: "15", "building:levels": "2" })).toBe(15);
    expect(buildingHeight({ building: "school", "building:levels": "3" })).toBeCloseTo(9.9);
    expect(buildingHeight({ building: "dormitory" })).toBe(12);
  });
});

describe("geometry", () => {
  it("projects nearby points into meters", () => {
    const origin = { lat: 37.4593851, lon: 128.143444 };
    const p = project({ lat: 37.4593851, lon: 128.144444 }, origin);
    expect(p.z).toBeCloseTo(0, 5);
    expect(p.x).toBeGreaterThan(70);
  });

  it("detects points inside a square", () => {
    const ring = [
      { x: 0, z: 0 },
      { x: 10, z: 0 },
      { x: 10, z: 10 },
      { x: 0, z: 10 },
    ];
    expect(pointInRing(5, 5, ring)).toBe(true);
    expect(pointInRing(15, 5, ring)).toBe(false);
  });
});

describe("campus generator", () => {
  it("builds 민족사관고등학교 from the same OSM snapshot pipeline", () => {
    const campus = generateCampus(featuredCampus());
    expect(campus.schoolName).toBe("민족사관고등학교");
    expect(campus.buildings.length).toBeGreaterThanOrEqual(10);
    expect(campus.voxels.length).toBeGreaterThan(200);
    expect(campus.voxels.length).toBeLessThanOrEqual(5200);
    expect(campus.source).toBe("osm-snapshot");
    const names = campus.buildings.map((b) => b.name);
    expect(names).toContain("충무관");
    expect(names).toContain("민족교육관");
  });

  it("uses one generator for a school with no footprints", () => {
    const campus = generateCampus(fallbackCampus(FEATURED_SCHOOL));
    expect(campus.source).toBe("generated-fallback");
    expect(campus.buildings.length).toBeGreaterThan(0);
    expect(campus.voxels.length).toBeGreaterThan(20);
  });

  it("voxelizes a rectangular hall into stacked pieces", () => {
    const voxels = voxelize(
      [
        {
          id: 1,
          name: "시험관",
          kind: "school",
          height: 9,
          ring: [
            { x: 0, z: 0 },
            { x: 12, z: 0 },
            { x: 12, z: 8 },
            { x: 0, z: 8 },
          ],
        },
      ],
      3,
    );
    expect(voxels.length).toBeGreaterThan(8);
    expect(Math.max(...voxels.map((v) => v.y))).toBeGreaterThan(3);
  });
});

describe("osm parse", () => {
  it("reads overpass building geometry", () => {
    const campus = parseOverpass(
      {
        elements: [
          {
            type: "way",
            id: 1,
            tags: { building: "school", name: "본관", "building:levels": "2" },
            geometry: [
              { lat: 37.45, lon: 128.14 },
              { lat: 37.45, lon: 128.141 },
              { lat: 37.451, lon: 128.141 },
              { lat: 37.451, lon: 128.14 },
              { lat: 37.45, lon: 128.14 },
            ],
          },
        ],
      },
      FEATURED_SCHOOL,
    );
    expect(campus.ways).toHaveLength(1);
    expect(generateCampus(campus).buildings[0].height).toBeCloseTo(6.6);
  });

  it("reads a tiny OSM XML extract", () => {
    const xml = `<?xml version="1.0"?>
      <osm>
        <node id="1" lat="37.4500" lon="128.1400"/>
        <node id="2" lat="37.4500" lon="128.1410"/>
        <node id="3" lat="37.4510" lon="128.1410"/>
        <node id="4" lat="37.4510" lon="128.1400"/>
        <way id="9">
          <nd ref="1"/><nd ref="2"/><nd ref="3"/><nd ref="4"/><nd ref="1"/>
          <tag k="building" v="yes"/>
          <tag k="height" v="8"/>
        </way>
      </osm>`;
    const campus = parseOsmXml(xml, FEATURED_SCHOOL);
    expect(campus.ways[0].tags.height).toBe("8");
    expect(generateCampus(campus).voxels.length).toBeGreaterThan(0);
  });
});
