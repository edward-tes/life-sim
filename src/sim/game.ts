import type { ActionResult, Birth, GameState, GameTables } from './types';
import { rollBirth } from './birth';
import { randomSeed } from '../core/rng';
import { clamp, roundMoney } from './num';
import { SAVE_VERSION } from './migrations';

export function createNewState(seed: number = randomSeed(), lowStreak = 0): GameState {
  const now = Date.now();
  return {
    schemaVersion: SAVE_VERSION,
    seed,
    createdAt: now,
    updatedAt: now,
    phase: 'birth',
    day: 1,
    money: 0,
    stamina: 100,
    mood: 70,
    skill: 0,
    birth: null,
    birthTickets: 1,
    lowStreak,
    pendingBirth: null,
    careerId: null,
    careerTitleIndex: 0,
    careerDays: 0,
    housingId: 'shared',
    ownsSmallApartment: false,
    purchasedDay: null,
    weather: 'sunny',
    dayAction: null,
    endingId: null,
    rating: null,
    finalScore: null,
    log: [],
  };
}

export function logEvent(state: GameState, type: string, data?: Record<string, unknown>): void {
  state.updatedAt = Date.now();
  state.log.push({ t: state.updatedAt, day: state.day, type, ...(data ? { data } : {}) });
  if (state.log.length > 2000) state.log.splice(0, state.log.length - 2000);
}

export function drawBirth(state: GameState, tables: GameTables, rng: () => number): Birth {
  const result = rollBirth(tables.birth, rng, state.lowStreak);
  state.pendingBirth = result.birth;
  state.lowStreak = result.lowStreak;
  state.updatedAt = Date.now();
  return result.birth;
}

export function rerollBirth(state: GameState, tables: GameTables, rng: () => number): ActionResult {
  if (state.birthTickets <= 0) {
    return { ok: false, message: '重摇券已经用完了，这一局的出生就定下来了。' };
  }
  if (!state.pendingBirth) {
    return { ok: false, message: '先点「投胎」看看这一世的出身。' };
  }
  state.birthTickets -= 1;
  const birth = drawBirth(state, tables, rng);
  logEvent(state, 'reroll', { classId: birth.classId, districtId: birth.districtId });
  return { ok: true, message: `重摇完成，还剩 ${state.birthTickets} 张券。` };
}

export function startRun(state: GameState): ActionResult {
  if (state.phase !== 'birth') return { ok: false, message: '这一局已经开始了。' };
  if (!state.pendingBirth) return { ok: false, message: '先点「投胎」看看这一世的出身。' };
  const birth = state.pendingBirth;
  state.birth = birth;
  state.pendingBirth = null;
  state.phase = 'playing';
  state.day = 1;
  state.money = roundMoney(birth.cash - birth.debt);
  state.stamina = 100;
  state.mood = clamp(birth.mood, 0, 100);
  state.skill = birth.skill;
  state.careerId = null;
  state.careerTitleIndex = 0;
  state.careerDays = 0;
  state.housingId = 'shared';
  state.ownsSmallApartment = false;
  state.purchasedDay = null;
  state.weather = 'sunny';
  state.dayAction = null;
  state.endingId = null;
  state.rating = null;
  state.finalScore = null;
  logEvent(state, 'run_start', {
    classId: birth.classId,
    districtId: birth.districtId,
    talentId: birth.talentId,
    familyId: birth.familyId,
  });
  logEvent(state, 'birth', { cash: birth.cash, debt: birth.debt, education: birth.education });
  return { ok: true, message: '人生开始了。先找份工作，再琢磨怎么在锦城站住脚。' };
}

export function restartRun(previous: GameState, seed: number = randomSeed()): GameState {
  const next = createNewState(seed, previous.lowStreak);
  logEvent(next, 'restart', {
    fromEnding: previous.endingId,
    playedDays: previous.day,
    rating: previous.rating,
  });
  return next;
}

export function startSeed(state: GameState): number {
  return state.seed;
}
