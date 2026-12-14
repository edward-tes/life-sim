import { describe, expect, it } from 'vitest';
import { startedState } from './fixtures';
import {
  educationRank,
  joinCareer,
  nextEducationUpgrade,
  promoteCareer,
  upgradeEducation,
} from '../careers';

describe('职业入职与晋升', () => {
  it('3 个职业都能入职并升到最高职级，最高职级不可再晋升', () => {
    const careers = startedState(31).tables.careers.careers;
    for (const career of careers) {
      const { tables, state } = startedState(31);
      state.birth!.education = '本科';
      state.skill = 200;
      state.money = 100_000;
      const join = joinCareer(state, tables, career.id);
      expect(join.ok).toBe(true);
      expect(state.careerId).toBe(career.id);
      expect(state.careerTitleIndex).toBe(0);

      for (let level = 1; level < career.levels.length; level += 1) {
        state.skill = 200;
        state.careerDays = 999;
        const promote = promoteCareer(state, tables);
        expect(promote.ok).toBe(true);
        expect(state.careerTitleIndex).toBe(level);
      }
      const max = promoteCareer(state, tables);
      expect(max.ok).toBe(false);
      expect(max.message).toContain('最高职级');
    }
  });

  it('门槛不足时明确说明差什么（技能 / 学历）', () => {
    const { tables, state } = startedState(32);
    state.birth!.education = '初中';
    state.skill = 0;
    const join = joinCareer(state, tables, 'programmer');
    expect(join.ok).toBe(false);
    expect(join.message).toContain('学历需要「本科」');
    expect(join.message).toContain('技能需要 25');
    expect(state.careerId).toBeNull();
  });

  it('晋升要求不满足时说明技能与在岗天数', () => {
    const { tables, state } = startedState(33);
    state.birth!.education = '本科';
    state.skill = 200;
    expect(joinCareer(state, tables, 'programmer').ok).toBe(true);
    state.skill = 0;
    state.careerDays = 0;
    const promote = promoteCareer(state, tables);
    expect(promote.ok).toBe(false);
    expect(promote.message).toContain('技能需要 50');
    expect(promote.message).toContain('在岗需要 6 天');
  });

  it('学历进修逐级提升并扣费，最高学历不可再进修', () => {
    const { tables, state } = startedState(34);
    state.birth!.education = '初中';
    state.money = 5000;
    const first = upgradeEducation(state, tables);
    expect(first.ok).toBe(true);
    expect(state.birth!.education).toBe('高中');
    expect(state.money).toBe(4400);
    expect(nextEducationUpgrade(state, tables)?.to).toBe('专科');

    state.money = 5000;
    expect(upgradeEducation(state, tables).ok).toBe(true);
    expect(state.birth!.education).toBe('专科');
    state.money = 5000;
    expect(upgradeEducation(state, tables).ok).toBe(true);
    expect(state.birth!.education).toBe('本科');

    const max = upgradeEducation(state, tables);
    expect(max.ok).toBe(false);
    expect(max.message).toContain('最高学历');
    expect(educationRank(tables, '本科')).toBe(3);
  });
});
