export const WEAPON_IDS = [
  "ball",
  "shoe",
  "cannon",
  "mochi",
  "hamster",
  "cat",
  "rabbit",
  "tray",
  "dowazo",
  "missile",
  "dyna",
  "fw",
  "meteor",
] as const;

export type Weapon = (typeof WEAPON_IDS)[number];

export type WeaponSpec = {
  id: Weapon;
  name: string;
  cooldown: number;
  radius: number;
  power: number;
  plants?: boolean;
  bounceRadius?: number;
  bursts?: number;
};

export const WEAPONS: WeaponSpec[] = [
  { id: "ball", name: "축구공", cooldown: 0, radius: 6, power: 1 },
  { id: "shoe", name: "운동화", cooldown: 0, radius: 5, power: 0.8 },
  { id: "cannon", name: "대포", cooldown: 0, radius: 8, power: 1.2 },
  { id: "mochi", name: "한정선", cooldown: 0, radius: 11, power: 1.15, bounceRadius: 7 },
  { id: "hamster", name: "햄찌", cooldown: 3, radius: 15, power: 1.4 },
  { id: "cat", name: "냥이", cooldown: 3, radius: 17, power: 1.5 },
  { id: "rabbit", name: "토순이", cooldown: 3, radius: 19, power: 1.55 },
  { id: "tray", name: "급식판", cooldown: 2, radius: 7, power: 1.1 },
  { id: "dowazo", name: "도와조", cooldown: 3, radius: 22, power: 1.8 },
  { id: "missile", name: "미사일", cooldown: 1, radius: 16, power: 1.45 },
  { id: "dyna", name: "다이너마이트", cooldown: 0, radius: 12.5, power: 1.2, plants: true },
  { id: "fw", name: "불꽃놀이", cooldown: 2, radius: 10, power: 1.3, bursts: 6 },
  { id: "meteor", name: "운석", cooldown: 3, radius: 25, power: 1.8 },
];

export function weaponById(id: string): WeaponSpec | undefined {
  return WEAPONS.find((weapon) => weapon.id === id);
}

export function isWeapon(id: string): id is Weapon {
  return WEAPON_IDS.includes(id as Weapon);
}
