import { describe, expect, it } from 'vitest';
import { startedState } from './fixtures';
import { computeScore, concludeRun, conditionMet, evaluateEnding, ratingFor } from '../ending';
import { getHousing } from '../lookups';

describe('结局与人生评级', () => {
  it('达成条件前无结局，购房当天不结算，过完业主日后触发「锦城安家」', () => {
    const { tables, state } = startedState(8);
    expect(evaluateEnding(state, tables)).toBeNull();

    state.ownsSmallApartment = true;
    state.purchasedDay = state.day;
    expect(evaluateEnding(state, tables)).toBeNull();

    state.day += 1;
    const ending = evaluateEnding(state, tables);
    expect(ending).not.toBeNull();
    expect(ending!.id).toBe('ending_homeowner');
    expect(conditionMet(state, ending!)).toBe(true);
  });

  it('结局条件来自 endings.json，可改条件即时生效', () => {
    const { tables, state } = startedState(9);
    const ending = tables.endings.endings[0];
    expect(conditionMet(state, ending)).toBe(false);
    expect(conditionMet(state, { ...ending, condition: { minDay: 1 } })).toBe(true);
    expect(conditionMet(state, { ...ending, condition: { minMoney: state.money + 1 } })).toBe(false);
  });

  it('minDaysSincePurchase 来自 endings.json：购房当天不结算，满天数才结算', () => {
    const { tables, state } = startedState(12);
    state.ownsSmallApartment = true;
    state.purchasedDay = state.day;
    const ending = tables.endings.endings[0];
    expect(conditionMet(state, ending)).toBe(false);

    state.day += 1;
    expect(conditionMet(state, ending)).toBe(true);
    expect(conditionMet(state, { ...ending, condition: { ownsSmallApartment: true, minDaysSincePurchase: 2 } })).toBe(
      false,
    );

    state.day += 1;
    expect(conditionMet(state, { ...ending, condition: { ownsSmallApartment: true, minDaysSincePurchase: 2 } })).toBe(
      true,
    );
  });

  it('评级按评分阈值命中 S/A/B/C，结算写入结局、评分与评级', () => {
    const { tables, state } = startedState(10);
    state.ownsSmallApartment = true;
    const ending = tables.endings.endings[0];
    for (const threshold of ending.ratings) {
      expect(ratingFor(ending, threshold.minScore)).toBe(threshold.grade);
    }
    expect(ratingFor(ending, 0)).toBe('C');

    const score = computeScore(state, tables);
    expect(Number.isFinite(score)).toBe(true);
    const propertyValue = getHousing(tables, 'small_apartment').propertyValue ?? 0;
    expect(score).toBeGreaterThanOrEqual(propertyValue);

    concludeRun(state, tables, ending);
    expect(state.phase).toBe('ended');
    expect(state.endingId).toBe(ending.id);
    expect(state.finalScore).toBe(score);
    expect(state.rating).toBe(ratingFor(ending, score));
  });

  it('钱更多时评分不会更低', () => {
    const { tables, state } = startedState(11);
    state.ownsSmallApartment = true;
    state.money = 0;
    const low = computeScore(state, tables);
    state.money = 20000;
    const high = computeScore(state, tables);
    expect(high).toBeGreaterThan(low);
  });
});
