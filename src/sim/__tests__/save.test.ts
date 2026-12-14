import { describe, expect, it } from 'vitest';
import { migrateSave, SAVE_VERSION } from '../migrations';
import { resolveDay } from '../day';
import { mulberry32 } from '../../core/rng';
import { loadTestTables } from './fixtures';

function legacyV1Save(): Record<string, unknown> {
  return {
    schemaVersion: 1,
    seed: 123,
    createdAt: 1,
    updatedAt: 2,
    phase: 'playing',
    day: 5,
    money: 321,
    stamina: 130,
    mood: -20,
    skill: 7,
    birth: {
      classId: 'low',
      className: '低保家庭',
      districtId: 'old_alley',
      districtName: '老城巷',
      talentId: 'memory',
      talentName: '记忆力',
      familyId: 'harmony',
      familyName: '家庭和睦',
      cash: 100,
      debt: 0,
      education: '初中',
      skill: 0,
      mood: 70,
    },
    birthTickets: 0,
    pendingBirth: null,
    careerId: null,
    housingId: 'shared',
    ownsSmallApartment: false,
    log: [],
  };
}

function legacyV2Save(ownsSmallApartment: boolean): Record<string, unknown> {
  return {
    ...legacyV1Save(),
    schemaVersion: 2,
    day: 12,
    weather: 'rain',
    dayAction: 'rest',
    careerDays: 3,
    careerTitleIndex: 1,
    endingId: null,
    rating: null,
    finalScore: null,
    ownsSmallApartment,
    housingId: ownsSmallApartment ? 'small_apartment' : 'shared',
  };
}

describe('存档版本与迁移', () => {
  it('v1 旧存档迁移到当前版本：补字段、clamp 数值、不丢关键数据', () => {
    const state = migrateSave(legacyV1Save());
    expect(state.schemaVersion).toBe(SAVE_VERSION);
    expect(state.weather).toBe('sunny');
    expect(state.careerDays).toBe(0);
    expect(state.careerTitleIndex).toBe(0);
    expect(state.dayAction).toBeNull();
    expect(state.lowStreak).toBe(0);
    expect(state.purchasedDay).toBeNull();
    expect(state.phase).toBe('playing');
    expect(state.day).toBe(5);
    expect(state.money).toBe(321);
    expect(state.stamina).toBe(100);
    expect(state.mood).toBe(0);
    expect(state.birth?.classId).toBe('low');
    expect(Array.isArray(state.log)).toBe(true);
  });

  it('v2 未购房存档迁移到 v3：purchasedDay 为 null，不触发购房结局', () => {
    const state = migrateSave(legacyV2Save(false));
    expect(state.schemaVersion).toBe(SAVE_VERSION);
    expect(state.phase).toBe('playing');
    expect(state.purchasedDay).toBeNull();
    expect(state.housingId).toBe('shared');
  });

  it('v2 已购房存档迁移到 v3：purchasedDay 取当前天，下一次日结算正常结束', () => {
    const state = migrateSave(legacyV2Save(true));
    expect(state.schemaVersion).toBe(SAVE_VERSION);
    expect(state.purchasedDay).toBe(12);

    const tables = loadTestTables();
    tables.events.chancePerDay = 0;
    const result = resolveDay(state, tables, 'rest', mulberry32(6));
    expect(result.state.phase).toBe('ended');
    expect(result.state.endingId).toBe('ending_homeowner');
    expect(result.receipt.steps[1].lines.join(' ')).toContain('房屋租金收入');
  });

  it('未来版本的存档拒绝打开，并给出清晰错误', () => {
    const future = { ...legacyV1Save(), schemaVersion: SAVE_VERSION + 1 };
    expect(() => migrateSave(future)).toThrow(/高于当前游戏/);
  });

  it('坏存档抛出错误而不是静默清档', () => {
    expect(() => migrateSave({ schemaVersion: 1 })).toThrow(/存档无法读取/);
    expect(() => migrateSave('not-an-object')).toThrow(/存档无法读取/);
  });

  it('当前版本存档原样通过', () => {
    const current = {
      ...legacyV1Save(),
      schemaVersion: SAVE_VERSION,
      weather: 'rain',
      dayAction: 'rest',
      purchasedDay: null,
    };
    const state = migrateSave(current);
    expect(state.weather).toBe('rain');
    expect(state.dayAction).toBe('rest');
    expect(state.schemaVersion).toBe(SAVE_VERSION);
  });
});
