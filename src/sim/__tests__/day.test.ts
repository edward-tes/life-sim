import { describe, expect, it } from 'vitest';
import { startedState } from './fixtures';
import { resolveDay } from '../day';
import { joinCareer } from '../careers';
import { getCareer, getDistrict, getFamily, getHousing, getTalent } from '../lookups';
import { mulberry32 } from '../../core/rng';
import type { ActionId } from '../types';

describe('日循环与数值', () => {
  it('「结束今天」按顺序产出四步结算，并正确扣款、推进日期', () => {
    const { tables, state } = startedState(11);
    expect(joinCareer(state, tables, 'delivery_rider').ok).toBe(true);
    state.money = 5000;
    const startDay = state.day;
    const startMoney = state.money;
    const birth = state.birth!;
    const district = getDistrict(tables, birth.districtId);
    const talent = getTalent(tables, birth.talentId);
    const family = getFamily(tables, birth.familyId);
    const career = getCareer(tables, 'delivery_rider');
    const costs = tables.assets.livingCosts;
    const rent = Math.round(getHousing(tables, 'shared').rentPerDay * district.rentMult);
    const income = Math.round(
      career.hourlyWage * career.workHours * (talent.incomeMult ?? 1),
    );
    const expected = startMoney + income - rent - costs.foodPerDay - district.commuteCost - family.dailyCost;

    tables.events.chancePerDay = 0;
    const result = resolveDay(state, tables, 'work', mulberry32(999));
    expect(result.receipt.steps).toHaveLength(4);
    expect(result.receipt.steps[0].label).toContain('行动');
    expect(result.receipt.steps[1].label).toContain('固定支出');
    expect(result.receipt.steps[2].label).toContain('日期');
    expect(result.receipt.steps[3].label).toContain('事件');
    expect(result.state.day).toBe(startDay + 1);
    expect(result.state.money).toBe(expected);
    expect(result.state.careerDays).toBe(1);
  });

  it('钱可以为负并触发负债利息；体力/心情始终 clamp 在 0–100', () => {
    const { tables, state } = startedState(12);
    expect(joinCareer(state, tables, 'delivery_rider').ok).toBe(true);
    state.money = -500;
    state.stamina = 3;
    state.mood = 98;

    const result = resolveDay(state, tables, 'social', mulberry32(4));
    expect(result.state.money).toBeLessThan(0);
    expect(result.receipt.steps[1].lines.some((line) => line.includes('负债利息'))).toBe(true);
    expect(result.state.stamina).toBeGreaterThanOrEqual(0);
    expect(result.state.mood).toBeLessThanOrEqual(100);
    expect(Number.isFinite(result.state.money)).toBe(true);
  });

  it('任意操作序列后不出现 NaN / Infinity', () => {
    const { tables, state } = startedState(13);
    expect(joinCareer(state, tables, 'delivery_rider').ok).toBe(true);
    state.money = -1_000_000;
    state.stamina = 0;
    state.mood = 0;
    state.skill = 0;

    const rng = mulberry32(2026);
    const actions: ActionId[] = ['work', 'study', 'social', 'rest'];
    let current = state;
    for (let i = 0; i < 40; i += 1) {
      const result = resolveDay(current, tables, actions[i % actions.length], rng);
      current = result.state;
      expect(Number.isFinite(current.money)).toBe(true);
      expect(Number.isFinite(current.stamina)).toBe(true);
      expect(Number.isFinite(current.mood)).toBe(true);
      expect(Number.isFinite(current.skill)).toBe(true);
      expect(current.stamina).toBeGreaterThanOrEqual(0);
      expect(current.stamina).toBeLessThanOrEqual(100);
      expect(current.mood).toBeGreaterThanOrEqual(0);
      expect(current.mood).toBeLessThanOrEqual(100);
      expect(current.skill).toBeGreaterThanOrEqual(0);
    }
    expect(current.day).toBe(state.day + 40);
  });

  it('所有事件都能被触发，效果真的落到数值上', () => {
    const tableSet = startedState(21).tables;
    for (const event of tableSet.events.events) {
      const { tables: t, state } = startedState(21);
      expect(joinCareer(state, t, 'delivery_rider').ok).toBe(true);
      state.money = 5000;
      state.stamina = 80;
      state.mood = 80;
      const district = getDistrict(t, state.birth!.districtId);
      const family = getFamily(t, state.birth!.familyId);
      const costs = t.assets.livingCosts;
      const rent = Math.round(getHousing(t, 'shared').rentPerDay * district.rentMult);
      const expectedMoney =
        5000 +
        (event.effects.money ?? 0) -
        rent -
        costs.foodPerDay -
        district.commuteCost -
        family.dailyCost;
      const result = resolveDay(state, t, 'rest', mulberry32(8), event.id);
      expect(result.receipt.event?.id).toBe(event.id);
      expect(result.receipt.steps[3].lines.join(' ')).toContain(event.title);
      expect(result.state.money).toBe(expectedMoney);
    }
  });
});
