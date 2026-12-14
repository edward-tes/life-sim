import type {
  BirthClass,
  Career,
  District,
  Family,
  GameTables,
  Housing,
  Talent,
} from './types';

function missing(kind: string, id: string): never {
  throw new Error(`数据表里找不到${kind}："${id}"`);
}

export function getClass(tables: GameTables, id: string): BirthClass {
  const item = tables.birth.classes.find((entry) => entry.id === id);
  if (!item) missing('阶层', id);
  return item;
}

export function getDistrict(tables: GameTables, id: string): District {
  const item = tables.birth.districts.find((entry) => entry.id === id);
  if (!item) missing('区域', id);
  return item;
}

export function getTalent(tables: GameTables, id: string): Talent {
  const item = tables.birth.talents.find((entry) => entry.id === id);
  if (!item) missing('天赋', id);
  return item;
}

export function getFamily(tables: GameTables, id: string): Family {
  const item = tables.birth.families.find((entry) => entry.id === id);
  if (!item) missing('家庭状况', id);
  return item;
}

export function getCareer(tables: GameTables, id: string): Career {
  const item = tables.careers.careers.find((entry) => entry.id === id);
  if (!item) missing('职业', id);
  return item;
}

export function findCareer(tables: GameTables, id: string | null): Career | null {
  if (!id) return null;
  return tables.careers.careers.find((entry) => entry.id === id) ?? null;
}

export function getHousing(tables: GameTables, id: string): Housing {
  const item = tables.assets.housings.find((entry) => entry.id === id);
  if (!item) missing('住房', id);
  return item;
}
