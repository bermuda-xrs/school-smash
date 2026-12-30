import rows from "./schools.json";

export type ListedSchool = {
  name: string;
  region: string;
};

export const SCHOOL_LIST = rows as ListedSchool[];

const ALIASES: Record<string, string> = {
  민족사관고등학교: "민사고",
  한양대학교사범대학부속고등학교: "한대부고",
  포항제철고등학교: "포철고 포항제철고",
};

export function searchListedSchools(query: string, limit = 40): ListedSchool[] {
  const q = normalize(query);
  const hits = SCHOOL_LIST.filter((school) => {
    if (!q) return true;
    return (
      normalize(school.name).includes(q) ||
      normalize(school.region).includes(q) ||
      normalize(shortName(school.name)).includes(q) ||
      normalize(ALIASES[school.name] ?? "").includes(q)
    );
  });
  hits.sort((a, b) => a.name.localeCompare(b.name, "ko") || a.region.localeCompare(b.region, "ko"));
  return hits.slice(0, limit);
}

function normalize(value: string): string {
  return value.replace(/\s/g, "").replace(/고등학교$/, "고").toLowerCase();
}

function shortName(name: string): string {
  return name.replace(/여자고등학교$/, "여고").replace(/외국어고등학교$/, "외고").replace(/고등학교$/, "고");
}
