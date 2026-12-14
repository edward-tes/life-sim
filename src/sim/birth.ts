import type { Birth, BirthTables, RollBirthResult } from './types';
import { clamp } from './num';

export type Rng = () => number;

export function randInt(rng: Rng, min: number, max: number): number {
  const low = Math.ceil(Math.min(min, max));
  const high = Math.floor(Math.max(min, max));
  return low + Math.floor(rng() * (high - low + 1));
}

export function pickWeighted<T extends { weight: number }>(items: T[], rng: Rng): T {
  const total = items.reduce((sum, item) => sum + Math.max(0, item.weight), 0);
  if (total <= 0) return items[Math.floor(rng() * items.length)] ?? items[0];
  let ticket = rng() * total;
  for (const item of items) {
    ticket -= Math.max(0, item.weight);
    if (ticket < 0) return item;
  }
  return items[items.length - 1];
}

function pickUniform<T>(items: T[], rng: Rng): T {
  return items[Math.min(items.length - 1, Math.floor(rng() * items.length))];
}

export function rollBirth(tables: BirthTables, rng: Rng, lowStreak: number): RollBirthResult {
  const streak = Math.max(0, Math.floor(lowStreak));
  const pityActive = streak >= 3;
  const pool = pityActive ? tables.classes.filter((item) => item.id !== 'low') : tables.classes;
  const pickedClass = pickWeighted(pool.length > 0 ? pool : tables.classes, rng);
  const district = pickUniform(tables.districts, rng);
  const talent = pickUniform(tables.talents, rng);
  const family = pickUniform(tables.families, rng);

  const cash = randInt(rng, pickedClass.initialCash.min, pickedClass.initialCash.max);
  const baseDebt = randInt(rng, pickedClass.initialDebt.min, pickedClass.initialDebt.max);
  const extraDebt = family.extraDebt ? randInt(rng, family.extraDebt.min, family.extraDebt.max) : 0;
  const debt = baseDebt + extraDebt;
  const mood = clamp(70 + district.moodBonus + family.moodModifier, 30, 95);

  const birth: Birth = {
    classId: pickedClass.id,
    className: pickedClass.name,
    districtId: district.id,
    districtName: district.name,
    talentId: talent.id,
    talentName: talent.name,
    familyId: family.id,
    familyName: family.name,
    cash,
    debt,
    education: pickedClass.education,
    skill: pickedClass.initialSkill,
    mood,
  };

  return {
    birth,
    lowStreak: pickedClass.id === 'low' ? streak + 1 : 0,
  };
}
