import { describe, expect, it } from 'vitest';
import { loadTestTables } from './fixtures';
import { rollBirth } from '../birth';
import { createNewState, drawBirth, rerollBirth, startRun } from '../game';
import { mulberry32 } from '../../core/rng';

const tables = loadTestTables();

describe('出生彩票', () => {
  it('1000 局出生模拟：保底生效，四阶层全部出现', () => {
    const rng = mulberry32(20261126);
    const rolls = 1000;
    let lowStreak = 0;
    let pityRolls = 0;
    let violations = 0;
    const counts = new Map<string, number>();

    for (let i = 0; i < rolls; i += 1) {
      const priorStreak = lowStreak;
      const result = rollBirth(tables.birth, rng, lowStreak);
      if (priorStreak >= 3) {
        pityRolls += 1;
        if (result.birth.classId === 'low') violations += 1;
      }
      counts.set(result.birth.classId, (counts.get(result.birth.classId) ?? 0) + 1);
      lowStreak = result.lowStreak;
    }

    expect(violations).toBe(0);
    expect(pityRolls).toBeGreaterThan(0);
    expect(counts.size).toBe(tables.birth.classes.length);

    const lowShare = (counts.get('low') ?? 0) / rolls;
    expect(lowShare).toBeGreaterThan(0.12);
    expect(lowShare).toBeLessThan(0.35);
  });

  it('连续 3 次低保后，第 4 次一定不是低保', () => {
    const rng = mulberry32(7);
    for (let i = 0; i < 300; i += 1) {
      const result = rollBirth(tables.birth, rng, 3);
      expect(result.birth.classId).not.toBe('low');
      expect(result.lowStreak).toBe(0);
    }
  });

  it('出生结果覆盖全部区域、天赋与家庭状况，且资源来自表中区间', () => {
    const rng = mulberry32(99);
    const districts = new Set<string>();
    const talents = new Set<string>();
    const families = new Set<string>();
    for (let i = 0; i < 200; i += 1) {
      const result = rollBirth(tables.birth, rng, 0);
      districts.add(result.birth.districtId);
      talents.add(result.birth.talentId);
      families.add(result.birth.familyId);
      const birthClass = tables.birth.classes.find((item) => item.id === result.birth.classId);
      expect(birthClass).toBeDefined();
      expect(result.birth.cash).toBeGreaterThanOrEqual(birthClass!.initialCash.min);
      expect(result.birth.cash).toBeLessThanOrEqual(birthClass!.initialCash.max);
      expect(result.birth.debt).toBeGreaterThanOrEqual(0);
      expect(result.birth.education).toBe(birthClass!.education);
    }
    expect(districts.size).toBe(tables.birth.districts.length);
    expect(talents.size).toBe(tables.birth.talents.length);
    expect(families.size).toBe(tables.birth.families.length);
  });

  it('重摇券只有 1 张，用完后不能重摇', () => {
    const state = createNewState(42);
    const rng = mulberry32(1);
    const first = drawBirth(state, tables, rng);
    expect(state.birthTickets).toBe(1);
    expect(state.pendingBirth).toBe(first);

    const reroll = rerollBirth(state, tables, rng);
    expect(reroll.ok).toBe(true);
    expect(state.birthTickets).toBe(0);
    const afterReroll = state.pendingBirth;

    const blocked = rerollBirth(state, tables, rng);
    expect(blocked.ok).toBe(false);
    expect(state.pendingBirth).toBe(afterReroll);
    expect(state.birthTickets).toBe(0);
  });

  it('开始人生时初始资源来自出生结果', () => {
    const state = createNewState(7);
    const rng = mulberry32(7);
    const birth = drawBirth(state, tables, rng);
    const started = startRun(state);
    expect(started.ok).toBe(true);
    expect(state.phase).toBe('playing');
    expect(state.money).toBe(birth.cash - birth.debt);
    expect(state.stamina).toBe(100);
    expect(state.mood).toBe(birth.mood);
    expect(state.skill).toBe(birth.skill);
    expect(state.log.some((entry) => entry.type === 'birth')).toBe(true);
  });
});
