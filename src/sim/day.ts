import type {
  ActionId,
  Birth,
  DayReceipt,
  DayResult,
  DayStep,
  GameEventDef,
  GameState,
  GameTables,
  Weather,
} from './types';
import { clamp, formatDelta, roundMoney, safeNumber } from './num';
import { getCareer, getDistrict, getFamily, getHousing, getTalent } from './lookups';
import { pickWeighted } from './birth';
import { concludeRun, evaluateEnding } from './ending';

export const ACTIONS: { id: ActionId; name: string; hint: string }[] = [
  { id: 'work', name: '打工', hint: '按职业时薪赚一天的钱，消耗体力和心情' },
  { id: 'study', name: '学习', hint: '花点钱买书和网课，涨技能' },
  { id: 'social', name: '社交', hint: '约朋友坐坐，涨心情，花点钱' },
  { id: 'rest', name: '休息', hint: '什么都不干，恢复体力与心情' },
];

export const WEATHER_LABELS: Record<Weather, string> = {
  sunny: '晴',
  cloudy: '阴',
  rain: '小雨',
};

export function rollWeather(rng: () => number): Weather {
  const value = rng();
  if (value < 0.55) return 'sunny';
  if (value < 0.85) return 'cloudy';
  return 'rain';
}

function signed(value: number): string {
  return value > 0 ? `+${value}` : `${value}`;
}

export function applyEventEffects(state: GameState, event: GameEventDef): string[] {
  const effects = event.effects;
  const lines: string[] = [];
  if (effects.money) {
    state.money = roundMoney(safeNumber(state.money) + effects.money);
    lines.push(`金钱 ${formatDelta(effects.money)}`);
  }
  if (effects.stamina) {
    const before = state.stamina;
    state.stamina = clamp(safeNumber(before) + effects.stamina, 0, 100);
    const delta = Math.round(state.stamina - before);
    lines.push(delta === 0 ? '体力已到极限' : `体力 ${signed(delta)}`);
  }
  if (effects.mood) {
    const before = state.mood;
    state.mood = clamp(safeNumber(before) + effects.mood, 0, 100);
    const delta = Math.round(state.mood - before);
    lines.push(delta === 0 ? '心情没有变化' : `心情 ${signed(delta)}`);
  }
  if (effects.skill) {
    const before = state.skill;
    state.skill = Math.max(0, safeNumber(before) + effects.skill);
    lines.push(`技能 ${signed(Math.round(state.skill - before))}`);
  }
  return lines;
}

function makeStep(label: string): DayStep {
  return { label, lines: [] };
}

function eligibleEvents(state: GameState, tables: GameTables): GameEventDef[] {
  return tables.events.events.filter((event) => {
    if (state.day < event.minDay) return false;
    if (event.careerId && event.careerId !== state.careerId) return false;
    return true;
  });
}

export function resolveDay(
  state: GameState,
  tables: GameTables,
  action: ActionId,
  rng: () => number,
  forcedEventId?: string,
): DayResult {
  if (state.phase !== 'playing' || !state.birth) {
    throw new Error('当前不在进行中的一局人生里。');
  }
  const next: GameState = structuredClone(state);
  const birth = next.birth as Birth;
  const costs = tables.assets.livingCosts;
  const district = getDistrict(tables, birth.districtId);
  const talent = getTalent(tables, birth.talentId);
  const family = getFamily(tables, birth.familyId);
  const housing = getHousing(tables, next.housingId);

  const actionStep = makeStep('第 1 步 · 行动结算');
  switch (action) {
    case 'work': {
      if (!next.careerId) throw new Error('还没有工作，先去「职业」里入职。');
      const career = getCareer(tables, next.careerId);
      const level = career.levels[Math.min(next.careerTitleIndex, career.levels.length - 1)];
      const income = roundMoney(
        career.hourlyWage * career.workHours * level.wageMult * (talent.incomeMult ?? 1),
      );
      const staminaCost = Math.round(career.staminaCost * (talent.staminaCostMult ?? 1));
      const skillGain = Math.max(0, Math.round(career.skillGain * (talent.skillGainMult ?? 1)));
      next.money = roundMoney(safeNumber(next.money) + income);
      next.stamina = clamp(safeNumber(next.stamina) - staminaCost, 0, 100);
      next.mood = clamp(safeNumber(next.mood) - career.moodCost, 0, 100);
      next.skill = Math.max(0, safeNumber(next.skill) + skillGain);
      next.careerDays += 1;
      actionStep.lines.push(
        `在「${career.name}」打工（${level.title}）：收入 ${formatDelta(income)}，体力 -${staminaCost}，心情 -${career.moodCost}，技能 +${skillGain}`,
      );
      break;
    }
    case 'study': {
      const skillGain = Math.max(0, Math.round(costs.studySkillGain * (talent.skillGainMult ?? 1)));
      next.money = roundMoney(safeNumber(next.money) - costs.studyCost);
      next.stamina = clamp(safeNumber(next.stamina) - costs.studyStaminaCost, 0, 100);
      next.skill = Math.max(0, safeNumber(next.skill) + skillGain);
      next.mood = clamp(safeNumber(next.mood) + 2, 0, 100);
      actionStep.lines.push(
        `上夜校/自学：技能 +${skillGain}，体力 -${costs.studyStaminaCost}，支出 ${formatDelta(-costs.studyCost)}`,
      );
      break;
    }
    case 'social': {
      const moodGain = Math.max(0, Math.round(costs.socialMoodGain * (talent.moodGainMult ?? 1)));
      next.money = roundMoney(safeNumber(next.money) - costs.socialCost);
      next.stamina = clamp(safeNumber(next.stamina) - costs.socialStaminaCost, 0, 100);
      next.mood = clamp(safeNumber(next.mood) + moodGain, 0, 100);
      actionStep.lines.push(
        `和老乡朋友聚餐：心情 +${moodGain}，体力 -${costs.socialStaminaCost}，支出 ${formatDelta(-costs.socialCost)}`,
      );
      break;
    }
    case 'rest': {
      next.stamina = clamp(safeNumber(next.stamina) + costs.restStaminaGain, 0, 100);
      next.mood = clamp(safeNumber(next.mood) + costs.restMoodGain, 0, 100);
      actionStep.lines.push(`在家休息：体力 +${costs.restStaminaGain}，心情 +${costs.restMoodGain}`);
      break;
    }
  }

  const costStep = makeStep('第 2 步 · 固定支出');
  const rent = next.ownsSmallApartment ? 0 : Math.round(housing.rentPerDay * district.rentMult);
  const food = costs.foodPerDay;
  const commute = district.commuteCost;
  const familyCost = family.dailyCost;
  let interest = 0;
  if (next.money < 0) {
    interest = Math.ceil(Math.abs(next.money) * costs.negativeBalanceDailyRate);
  }
  const passive = next.ownsSmallApartment ? housing.passiveIncomePerDay ?? 0 : 0;
  next.money = roundMoney(next.money - rent - food - commute - familyCost - interest + passive);
  costStep.lines.push(next.ownsSmallApartment ? '房租 ¥0（已购房）' : `房租 ${formatDelta(-rent)}`);
  costStep.lines.push(`吃饭 ${formatDelta(-food)}`);
  costStep.lines.push(`通勤 ${formatDelta(-commute)}`);
  if (familyCost > 0) costStep.lines.push(`补贴家里 ${formatDelta(-familyCost)}`);
  if (interest > 0) costStep.lines.push(`负债利息 ${formatDelta(-interest)}`);
  if (passive > 0) costStep.lines.push(`房屋租金收入 ${formatDelta(passive)}`);
  costStep.lines.push(`当日净支出合计 ${formatDelta(-rent - food - commute - familyCost - interest + passive)}`);

  const dayStep = makeStep('第 3 步 · 日期推进');
  next.day += 1;
  next.weather = rollWeather(rng);
  dayStep.lines.push(`第 ${next.day} 天 · ${WEATHER_LABELS[next.weather]}`);

  const eventStep = makeStep('第 4 步 · 随机事件');
  let event: GameEventDef | null = null;
  if (forcedEventId) {
    const forced = tables.events.events.find((entry) => entry.id === forcedEventId);
    if (!forced) throw new Error(`没有这个事件：${forcedEventId}`);
    event = forced;
  } else {
    const chance = clamp(tables.events.chancePerDay * district.eventChanceMult, 0, 1);
    if (rng() < chance) {
      const pool = eligibleEvents(next, tables);
      if (pool.length > 0) event = pickWeighted(pool, rng);
    }
  }
  if (event) {
    eventStep.lines.push(`触发事件「${event.title}」（${event.category}）`);
    eventStep.lines.push(event.text);
    eventStep.lines.push(...applyEventEffects(next, event));
  } else {
    eventStep.lines.push('今天没有特别的事发生。');
  }

  const ending = evaluateEnding(next, tables);
  if (ending) {
    concludeRun(next, tables, ending);
    eventStep.lines.push(`达成结局「${ending.name}」，人生评级 ${next.rating}。`);
  }

  next.stamina = clamp(safeNumber(next.stamina), 0, 100);
  next.mood = clamp(safeNumber(next.mood), 0, 100);
  next.skill = Math.max(0, safeNumber(next.skill));
  next.money = roundMoney(next.money);

  const receipt: DayReceipt = {
    day: next.day,
    steps: [actionStep, costStep, dayStep, eventStep],
    event,
    ending,
  };

  return { state: next, receipt };
}
