import type { EndingDef, GameState, GameTables, RatingGrade } from './types';
import { getCareer, getHousing } from './lookups';
import { safeNumber } from './num';

export function conditionMet(state: GameState, ending: EndingDef): boolean {
  const condition = ending.condition;
  if (state.phase !== 'playing' && state.phase !== 'ended') return false;
  if (condition.ownsSmallApartment !== undefined && state.ownsSmallApartment !== condition.ownsSmallApartment) {
    return false;
  }
  if (condition.minDaysSincePurchase !== undefined) {
    if (!state.ownsSmallApartment || state.purchasedDay === null) return false;
    if (state.day - state.purchasedDay < condition.minDaysSincePurchase) return false;
  }
  if (condition.minDay !== undefined && state.day < condition.minDay) return false;
  if (condition.minMoney !== undefined && state.money < condition.minMoney) return false;
  return true;
}

export function evaluateEnding(state: GameState, tables: GameTables): EndingDef | null {
  if (state.phase !== 'playing') return null;
  return tables.endings.endings.find((ending) => conditionMet(state, ending)) ?? null;
}

export function computeScore(state: GameState, tables: GameTables): number {
  const housing = getHousing(tables, state.housingId);
  const ownedValue = getHousing(tables, 'small_apartment').propertyValue ?? 0;
  const propertyValue = state.ownsSmallApartment ? Math.max(housing.propertyValue ?? 0, ownedValue) : 0;
  const career = state.careerId ? getCareer(tables, state.careerId) : null;
  const careerBonus = career ? Math.max(0, state.careerTitleIndex) * 1500 : 0;
  const money = safeNumber(state.money);
  const skill = Math.max(0, safeNumber(state.skill));
  const mood = Math.min(100, Math.max(0, safeNumber(state.mood)));
  return Math.round(money + propertyValue + skill * 20 + mood * 10 + careerBonus);
}

export function ratingFor(ending: EndingDef, score: number): RatingGrade {
  const rating = ending.ratings.find((entry) => score >= entry.minScore);
  return rating?.grade ?? 'C';
}

export function concludeRun(state: GameState, tables: GameTables, ending: EndingDef): void {
  const score = computeScore(state, tables);
  state.phase = 'ended';
  state.endingId = ending.id;
  state.finalScore = score;
  state.rating = ratingFor(ending, score);
}
