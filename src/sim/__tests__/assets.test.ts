import { describe, expect, it } from 'vitest';
import { startedState } from './fixtures';
import { buySmallApartment, dailyPassiveIncome, rentPerDay, smallApartment, upgradeToWholeRent } from '../assets';
import { joinCareer } from '../careers';
import { resolveDay } from '../day';
import { conditionMet, evaluateEnding } from '../ending';
import { getDistrict, getFamily, getHousing } from '../lookups';
import { mulberry32 } from '../../core/rng';

describe('置业与固定支出', () => {
  it('钱不够时不能买小户型，余额与住房不变', () => {
    const { tables, state } = startedState(3);
    const housing = smallApartment(tables);
    state.money = (housing.price ?? 0) - 1;
    const before = state.money;
    const result = buySmallApartment(state, tables);
    expect(result.ok).toBe(false);
    expect(result.message).toContain('还差');
    expect(state.money).toBe(before);
    expect(state.ownsSmallApartment).toBe(false);
    expect(state.housingId).toBe('shared');
  });

  it('购房后房租归零、被动收入开始计入，日结算数字一致', () => {
    const { tables, state } = startedState(4);
    expect(joinCareer(state, tables, 'delivery_rider').ok).toBe(true);
    const housing = smallApartment(tables);
    const price = housing.price ?? 0;
    state.money = price + 500;

    const purchase = buySmallApartment(state, tables);
    expect(purchase.ok).toBe(true);
    expect(state.money).toBe(500);
    expect(state.ownsSmallApartment).toBe(true);
    expect(state.housingId).toBe('small_apartment');
    expect(state.purchasedDay).toBe(state.day);
    expect(state.phase).toBe('playing');
    expect(evaluateEnding(state, tables)).toBeNull();
    expect(rentPerDay(state, tables, 0.8)).toBe(0);
    expect(dailyPassiveIncome(state, tables)).toBe(housing.passiveIncomePerDay ?? 0);

    const district = getDistrict(tables, state.birth!.districtId);
    const family = getFamily(tables, state.birth!.familyId);
    const costs = tables.assets.livingCosts;
    const expectedDelta =
      -costs.foodPerDay - district.commuteCost - family.dailyCost + (housing.passiveIncomePerDay ?? 0);

    tables.events.chancePerDay = 0;
    const before = state.money;
    const result = resolveDay(state, tables, 'rest', mulberry32(2));
    expect(result.state.money).toBe(before + expectedDelta);
    expect(result.receipt.steps[1].lines.join(' ')).toContain('房租 ¥0');
    expect(result.receipt.steps[1].lines.join(' ')).toContain('房屋租金收入');
    expect(result.state.phase).toBe('ended');
    expect(result.state.endingId).toBe('ending_homeowner');
    expect(result.receipt.ending?.id).toBe('ending_homeowner');
    expect(result.state.rating).not.toBeNull();
  });

  it('未购房时 minDaysSincePurchase 不参与结局判定，其它结局条件照旧', () => {
    const { tables, state } = startedState(7);
    expect(state.ownsSmallApartment).toBe(false);
    expect(evaluateEnding(state, tables)).toBeNull();

    const ending = tables.endings.endings[0];
    expect(conditionMet(state, { ...ending, condition: { minDaysSincePurchase: 1 } })).toBe(false);
    expect(conditionMet(state, { ...ending, condition: { minDay: 1 } })).toBe(true);
  });

  it('整租需要押金，搬入后按整租租金扣费', () => {
    const { tables, state } = startedState(5);
    state.money = 1000;
    const result = upgradeToWholeRent(state, tables);
    expect(result.ok).toBe(true);
    expect(state.housingId).toBe('whole');
    expect(state.money).toBe(800);
    const whole = getHousing(tables, 'whole');
    expect(whole.rentPerDay).toBeGreaterThan(getHousing(tables, 'shared').rentPerDay);
  });

  it('没房时整租不可重复、已购房后不可整租', () => {
    const { tables, state } = startedState(6);
    state.money = 1000;
    expect(upgradeToWholeRent(state, tables).ok).toBe(true);
    expect(upgradeToWholeRent(state, tables).ok).toBe(false);

    state.money = 100_000;
    expect(buySmallApartment(state, tables).ok).toBe(true);
    expect(buySmallApartment(state, tables).ok).toBe(false);
    expect(upgradeToWholeRent(state, tables).ok).toBe(false);
  });
});
