import type { ActionResult, GameState, GameTables, Housing } from './types';
import { getHousing } from './lookups';
import { clamp, formatMoney } from './num';

export function smallApartment(tables: GameTables): Housing {
  return getHousing(tables, 'small_apartment');
}

export function rentPerDay(state: GameState, tables: GameTables, rentMult: number): number {
  if (state.ownsSmallApartment) return 0;
  const housing = getHousing(tables, state.housingId);
  return Math.round(housing.rentPerDay * rentMult);
}

export function dailyPassiveIncome(state: GameState, tables: GameTables): number {
  if (!state.ownsSmallApartment) return 0;
  return getHousing(tables, state.housingId).passiveIncomePerDay ?? 0;
}

export function buySmallApartment(state: GameState, tables: GameTables): ActionResult {
  if (state.phase !== 'playing') return { ok: false, message: '当前不在进行中的一局人生里。' };
  const housing = smallApartment(tables);
  if (state.ownsSmallApartment) return { ok: false, message: '你已经拥有小户型了。' };
  const price = housing.price ?? 0;
  if (state.money < price) {
    return {
      ok: false,
      message: `还差 ${formatMoney(price - state.money)}：小户型总价 ${formatMoney(price)}，你现在有 ${formatMoney(state.money)}。`,
    };
  }
  state.money -= price;
  state.housingId = housing.id;
  state.ownsSmallApartment = true;
  state.purchasedDay = state.day;
  state.mood = clamp(state.mood + (housing.moodBonus ?? 0), 0, 100);
  const passive = housing.passiveIncomePerDay ?? 0;
  return {
    ok: true,
    message: `买下小户型！支出 ${formatMoney(price)}。从此不用交房租，每天还有 ${formatMoney(passive)} 租金收入。`,
  };
}

export function upgradeToWholeRent(state: GameState, tables: GameTables): ActionResult {
  if (state.phase !== 'playing') return { ok: false, message: '当前不在进行中的一局人生里。' };
  if (state.ownsSmallApartment) return { ok: false, message: '已经买了房，不用再整租了。' };
  if (state.housingId === 'whole') return { ok: false, message: '你已经在整租了。' };
  const housing = getHousing(tables, 'whole');
  const deposit = housing.deposit ?? 0;
  if (state.money < deposit) {
    return {
      ok: false,
      message: `整租需要 ${formatMoney(deposit)} 押金，你现在只有 ${formatMoney(state.money)}。`,
    };
  }
  state.money -= deposit;
  state.housingId = housing.id;
  state.mood = clamp(state.mood + (housing.moodBonus ?? 0), 0, 100);
  return {
    ok: true,
    message: `搬进整租房，押金 ${formatMoney(deposit)}，每天房租 ${formatMoney(housing.rentPerDay)}。`,
  };
}
