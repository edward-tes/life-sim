import type {
  ActionResult,
  Career,
  CareerLevel,
  EducationLevel,
  EducationUpgrade,
  GameState,
  GameTables,
} from './types';
import { findCareer } from './lookups';
import { formatMoney } from './num';

export function educationRank(tables: GameTables, education: EducationLevel): number {
  const index = tables.assets.education.levels.indexOf(education);
  return index < 0 ? 0 : index;
}

export function currentCareer(state: GameState, tables: GameTables): Career | null {
  return findCareer(tables, state.careerId);
}

export function currentLevel(career: Career, state: GameState): CareerLevel {
  const index = Math.min(Math.max(0, state.careerTitleIndex), career.levels.length - 1);
  return career.levels[index];
}

export function joinCareer(state: GameState, tables: GameTables, careerId: string): ActionResult {
  if (state.phase !== 'playing' || !state.birth) {
    return { ok: false, message: '当前不在进行中的一局人生里。' };
  }
  const career = tables.careers.careers.find((entry) => entry.id === careerId);
  if (!career) return { ok: false, message: `没有这个职业：${careerId}` };
  if (state.careerId === career.id) {
    return { ok: false, message: `你已经在「${career.name}」工作了。` };
  }

  const missing: string[] = [];
  const requiredRank = educationRank(tables, career.requirements.education);
  const currentRank = educationRank(tables, state.birth.education);
  if (currentRank < requiredRank) {
    missing.push(`学历需要「${career.requirements.education}」，你现在是「${state.birth.education}」`);
  }
  if (state.skill < career.requirements.skill) {
    missing.push(`技能需要 ${career.requirements.skill}，你现在是 ${Math.floor(state.skill)}`);
  }
  if (missing.length > 0) {
    return { ok: false, message: `还不能入职「${career.name}」：${missing.join('；')}。` };
  }

  state.careerId = career.id;
  state.careerTitleIndex = 0;
  state.careerDays = 0;
  const level = career.levels[0];
  return {
    ok: true,
    message: `入职「${career.name}」：当前职级「${level.title}」，时薪 ${formatMoney(career.hourlyWage)}。`,
  };
}

export function promoteCareer(state: GameState, tables: GameTables): ActionResult {
  if (state.phase !== 'playing') return { ok: false, message: '当前不在进行中的一局人生里。' };
  const career = currentCareer(state, tables);
  if (!career) return { ok: false, message: '还没有工作，先在「职业」里入职。' };
  const nextIndex = state.careerTitleIndex + 1;
  if (nextIndex >= career.levels.length) {
    return { ok: false, message: `已经是「${career.name}」的最高职级「${currentLevel(career, state).title}」了。` };
  }
  const nextLevel = career.levels[nextIndex];
  const missing: string[] = [];
  const requiredSkill = nextLevel.requirements.skill ?? 0;
  const requiredDays = nextLevel.requirements.daysInCareer ?? 0;
  if (state.skill < requiredSkill) {
    missing.push(`技能需要 ${requiredSkill}，你现在是 ${Math.floor(state.skill)}`);
  }
  if (state.careerDays < requiredDays) {
    missing.push(`在岗需要 ${requiredDays} 天，你现在是 ${state.careerDays} 天`);
  }
  if (missing.length > 0) {
    return { ok: false, message: `晋升「${nextLevel.title}」还差：${missing.join('；')}。` };
  }
  state.careerTitleIndex = nextIndex;
  return {
    ok: true,
    message: `晋升为「${nextLevel.title}」！收入倍率 ×${nextLevel.wageMult}。`,
  };
}

export function nextEducationUpgrade(state: GameState, tables: GameTables): EducationUpgrade | null {
  if (!state.birth) return null;
  return tables.assets.education.upgrades.find((upgrade) => upgrade.from === state.birth?.education) ?? null;
}

export function upgradeEducation(state: GameState, tables: GameTables): ActionResult {
  if (state.phase !== 'playing' || !state.birth) {
    return { ok: false, message: '当前不在进行中的一局人生里。' };
  }
  const upgrade = nextEducationUpgrade(state, tables);
  if (!upgrade) return { ok: false, message: `已经是最高学历「${state.birth.education}」了。` };
  if (state.money < upgrade.cost) {
    return {
      ok: false,
      message: `进修到「${upgrade.to}」需要 ${formatMoney(upgrade.cost)}，你现在只有 ${formatMoney(state.money)}。`,
    };
  }
  state.money -= upgrade.cost;
  state.birth.education = upgrade.to;
  return {
    ok: true,
    message: `学历进修：${upgrade.from} → ${upgrade.to}，支出 ${formatMoney(upgrade.cost)}。`,
  };
}
