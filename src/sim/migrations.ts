import type { EducationLevel, GameState } from './types';
import { clamp } from './num';

export const SAVE_VERSION = 3;

const EDUCATION_LEVELS: EducationLevel[] = ['初中', '高中', '专科', '本科'];
const WEATHERS = ['sunny', 'cloudy', 'rain'];
const PHASES = ['birth', 'playing', 'ended'];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function fail(message: string): never {
  throw new Error(`存档无法读取：${message}`);
}

export function migrateSave(raw: unknown): GameState {
  if (!isRecord(raw)) fail('存档格式无效（不是对象）');
  const data = structuredClone(raw) as Record<string, unknown>;
  const from = typeof data.schemaVersion === 'number' ? data.schemaVersion : 1;
  if (!Number.isInteger(from) || from < 1) fail(`未知的存档版本 ${String(data.schemaVersion)}`);
  if (from > SAVE_VERSION) {
    fail(`存档版本 v${from} 高于当前游戏 v${SAVE_VERSION}，请先用新版本打开或保留原档。`);
  }

  if (from < 2) {
    data.weather ??= 'sunny';
    data.dayAction ??= null;
    data.careerDays ??= 0;
    data.careerTitleIndex ??= 0;
    data.pendingBirth ??= null;
    data.endingId ??= null;
    data.rating ??= null;
    data.finalScore ??= null;
    data.lowStreak ??= 0;
    data.log ??= [];
    data.schemaVersion = 2;
  }

  if (from < 3) {
    const dayValue = typeof data.day === 'number' && Number.isFinite(data.day) ? data.day : 1;
    data.purchasedDay = data.ownsSmallApartment === true ? dayValue : null;
    data.schemaVersion = 3;
  }

  const required = ['phase', 'day', 'money', 'stamina', 'mood', 'skill', 'birth', 'housingId', 'log'];
  for (const key of required) {
    if (!(key in data)) fail(`缺少字段 "${key}"`);
  }
  if (typeof data.phase !== 'string' || !PHASES.includes(data.phase)) fail(`phase 无效：${String(data.phase)}`);
  for (const key of ['day', 'money', 'stamina', 'mood', 'skill']) {
    if (typeof data[key] !== 'number' || !Number.isFinite(data[key] as number)) {
      fail(`字段 "${key}" 不是有效数字`);
    }
  }
  if ((data.day as number) < 1) fail('day 小于 1');
  if (data.birth !== null) {
    if (!isRecord(data.birth)) fail('birth 字段无效');
    const birth = data.birth;
    for (const key of ['classId', 'districtId', 'talentId', 'familyId', 'education']) {
      if (typeof birth[key] !== 'string') fail(`birth.${key} 缺失`);
    }
    if (!EDUCATION_LEVELS.includes(birth.education as EducationLevel)) fail('birth.education 无效');
  }
  if (data.phase === 'playing' && data.birth === null) fail('进行中的存档缺少出生信息');
  if (typeof data.housingId !== 'string') fail('housingId 无效');
  if (data.purchasedDay === undefined) {
    data.purchasedDay = data.ownsSmallApartment === true ? (data.day as number) : null;
  }
  if (data.purchasedDay !== null) {
    if (typeof data.purchasedDay !== 'number' || !Number.isFinite(data.purchasedDay)) {
      fail('purchasedDay 不是有效数字');
    }
    data.purchasedDay = Math.min(Math.max(Math.round(data.purchasedDay as number), 1), data.day as number);
  } else if (data.ownsSmallApartment === true) {
    data.purchasedDay = data.day;
  }
  if (typeof data.weather !== 'string' || !WEATHERS.includes(data.weather as string)) {
    data.weather = 'sunny';
  }
  if (!Array.isArray(data.log)) data.log = [];
  data.stamina = clamp(data.stamina as number, 0, 100);
  data.mood = clamp(data.mood as number, 0, 100);
  data.skill = Math.max(0, data.skill as number);
  data.money = Math.round(data.money as number);
  data.schemaVersion = SAVE_VERSION;
  return data as unknown as GameState;
}
