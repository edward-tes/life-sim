import type {
  AssetTables,
  BirthClass,
  BirthTables,
  Career,
  CareerTables,
  District,
  EducationLevel,
  EducationUpgrade,
  EndingDef,
  EndingTables,
  EventTables,
  Family,
  GameEventDef,
  GameTables,
  Housing,
  LivingCosts,
  Talent,
} from './types';

type Rec = Record<string, unknown>;

const EDUCATION_LEVELS: EducationLevel[] = ['初中', '高中', '专科', '本科'];
const RATING_GRADES = ['S', 'A', 'B', 'C'] as const;
const REQUIRED_CATEGORIES = ['破财', '机会', '健康', '人际', '小确幸'];

function fail(path: string, message: string): never {
  throw new Error(`数据表校验失败（${path}）：${message}`);
}

function isRec(value: unknown): value is Rec {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function rec(value: unknown, path: string): Rec {
  if (!isRec(value)) fail(path, '应为对象');
  return value;
}

function list(value: unknown, path: string): unknown[] {
  if (!Array.isArray(value)) fail(path, '应为数组');
  return value;
}

function str(source: Rec, key: string, path: string): string {
  const value = source[key];
  if (typeof value !== 'string' || value.trim() === '') fail(`${path}.${key}`, '应为非空字符串');
  return value;
}

function num(source: Rec, key: string, path: string): number {
  const value = source[key];
  if (typeof value !== 'number' || !Number.isFinite(value)) fail(`${path}.${key}`, '应为有限数字');
  return value;
}

function optNum(source: Rec, key: string, path: string): number | undefined {
  if (source[key] === undefined) return undefined;
  return num(source, key, path);
}

function posInt(source: Rec, key: string, path: string): number {
  const value = num(source, key, path);
  if (value < 0) fail(`${path}.${key}`, '不能为负数');
  return value;
}

function education(source: Rec, key: string, path: string): EducationLevel {
  const value = str(source, key, path);
  if (!EDUCATION_LEVELS.includes(value as EducationLevel)) {
    fail(`${path}.${key}`, `未知学历 "${value}"，可选：${EDUCATION_LEVELS.join(' / ')}`);
  }
  return value as EducationLevel;
}

function range(value: unknown, path: string): { min: number; max: number } {
  const source = rec(value, path);
  const min = num(source, 'min', path);
  const max = num(source, 'max', path);
  if (min > max) fail(path, 'min 不能大于 max');
  return { min, max };
}

function assertUniqueIds<T extends { id: string }>(items: T[], path: string): void {
  const seen = new Set<string>();
  for (const item of items) {
    if (seen.has(item.id)) fail(path, `重复的 id "${item.id}"`);
    seen.add(item.id);
  }
}

function parseClasses(raw: unknown): BirthClass[] {
  const items = list(raw, 'birth.classes');
  if (items.length === 0) fail('birth.classes', '至少需要一个阶层');
  const classes = items.map((item, index) => {
    const path = `birth.classes[${index}]`;
    const source = rec(item, path);
    const weight = num(source, 'weight', path);
    if (weight <= 0) fail(`${path}.weight`, '应大于 0');
    return {
      id: str(source, 'id', path),
      name: str(source, 'name', path),
      weight,
      initialCash: range(source.initialCash, `${path}.initialCash`),
      initialDebt: range(source.initialDebt, `${path}.initialDebt`),
      education: education(source, 'education', path),
      initialSkill: posInt(source, 'initialSkill', path),
      desc: str(source, 'desc', path),
    };
  });
  assertUniqueIds(classes, 'birth.classes');
  if (!classes.some((item) => item.id === 'low')) fail('birth.classes', '缺少 id 为 "low" 的阶层（保底逻辑依赖它）');
  return classes;
}

function parseDistricts(raw: unknown): District[] {
  const items = list(raw, 'birth.districts');
  if (items.length === 0) fail('birth.districts', '至少需要一个区域');
  const districts = items.map((item, index) => {
    const path = `birth.districts[${index}]`;
    const source = rec(item, path);
    const rentMult = num(source, 'rentMult', path);
    if (rentMult < 0) fail(`${path}.rentMult`, '不能为负数');
    return {
      id: str(source, 'id', path),
      name: str(source, 'name', path),
      rentMult,
      commuteCost: posInt(source, 'commuteCost', path),
      eventChanceMult: posInt(source, 'eventChanceMult', path),
      moodBonus: num(source, 'moodBonus', path),
      desc: str(source, 'desc', path),
    };
  });
  assertUniqueIds(districts, 'birth.districts');
  return districts;
}

function parseTalents(raw: unknown): Talent[] {
  const items = list(raw, 'birth.talents');
  if (items.length === 0) fail('birth.talents', '至少需要一个天赋');
  const talents = items.map((item, index) => {
    const path = `birth.talents[${index}]`;
    const source = rec(item, path);
    const talent: Talent = {
      id: str(source, 'id', path),
      name: str(source, 'name', path),
      desc: str(source, 'desc', path),
    };
    const skillGainMult = optNum(source, 'skillGainMult', path);
    const moodGainMult = optNum(source, 'moodGainMult', path);
    const staminaCostMult = optNum(source, 'staminaCostMult', path);
    const incomeMult = optNum(source, 'incomeMult', path);
    if (skillGainMult !== undefined) talent.skillGainMult = skillGainMult;
    if (moodGainMult !== undefined) talent.moodGainMult = moodGainMult;
    if (staminaCostMult !== undefined) talent.staminaCostMult = staminaCostMult;
    if (incomeMult !== undefined) talent.incomeMult = incomeMult;
    return talent;
  });
  assertUniqueIds(talents, 'birth.talents');
  return talents;
}

function parseFamilies(raw: unknown): Family[] {
  const items = list(raw, 'birth.families');
  if (items.length === 0) fail('birth.families', '至少需要一种家庭状况');
  const families = items.map((item, index) => {
    const path = `birth.families[${index}]`;
    const source = rec(item, path);
    const family: Family = {
      id: str(source, 'id', path),
      name: str(source, 'name', path),
      dailyCost: posInt(source, 'dailyCost', path),
      moodModifier: num(source, 'moodModifier', path),
      desc: str(source, 'desc', path),
    };
    if (source.extraDebt !== undefined) {
      family.extraDebt = range(source.extraDebt, `${path}.extraDebt`);
    }
    return family;
  });
  assertUniqueIds(families, 'birth.families');
  return families;
}

export function parseBirthTables(raw: unknown): BirthTables {
  const source = rec(raw, 'birth');
  return {
    classes: parseClasses(source.classes),
    districts: parseDistricts(source.districts),
    talents: parseTalents(source.talents),
    families: parseFamilies(source.families),
  };
}

function parseCareer(item: unknown, index: number): Career {
  const path = `careers.careers[${index}]`;
  const source = rec(item, path);
  const levelsRaw = list(source.levels, `${path}.levels`);
  if (levelsRaw.length === 0) fail(`${path}.levels`, '至少需要一个职级');
  const levels = levelsRaw.map((levelItem, levelIndex) => {
    const levelPath = `${path}.levels[${levelIndex}]`;
    const level = rec(levelItem, levelPath);
    const requirementsRaw = level.requirements === undefined ? {} : rec(level.requirements, `${levelPath}.requirements`);
    const requirements: { skill?: number; daysInCareer?: number } = {};
    if (requirementsRaw.skill !== undefined) requirements.skill = posInt(requirementsRaw, 'skill', `${levelPath}.requirements`);
    if (requirementsRaw.daysInCareer !== undefined) {
      requirements.daysInCareer = posInt(requirementsRaw, 'daysInCareer', `${levelPath}.requirements`);
    }
    return {
      title: str(level, 'title', levelPath),
      wageMult: posInt(level, 'wageMult', levelPath),
      requirements,
    };
  });
  const requirementsRaw = rec(source.requirements, `${path}.requirements`);
  const exclusiveRaw = list(source.exclusiveEvents, `${path}.exclusiveEvents`);
  return {
    id: str(source, 'id', path),
    name: str(source, 'name', path),
    desc: str(source, 'desc', path),
    hourlyWage: posInt(source, 'hourlyWage', path),
    workHours: posInt(source, 'workHours', path),
    requirements: {
      skill: posInt(requirementsRaw, 'skill', `${path}.requirements`),
      education: education(requirementsRaw, 'education', `${path}.requirements`),
    },
    staminaCost: posInt(source, 'staminaCost', path),
    moodCost: posInt(source, 'moodCost', path),
    skillGain: posInt(source, 'skillGain', path),
    levels,
    exclusiveEvents: exclusiveRaw.map((eventId, eventIndex) => {
      if (typeof eventId !== 'string' || eventId.trim() === '') {
        fail(`${path}.exclusiveEvents[${eventIndex}]`, '应为事件 id 字符串');
      }
      return eventId;
    }),
  };
}

export function parseCareerTables(raw: unknown): CareerTables {
  const source = rec(raw, 'careers');
  const items = list(source.careers, 'careers.careers');
  if (items.length === 0) fail('careers.careers', '至少需要一个职业');
  const careers = items.map(parseCareer);
  assertUniqueIds(careers, 'careers.careers');
  return { careers };
}

function parseLivingCosts(raw: unknown): LivingCosts {
  const source = rec(raw, 'assets.livingCosts');
  const keys: (keyof LivingCosts)[] = [
    'foodPerDay',
    'negativeBalanceDailyRate',
    'socialCost',
    'studyCost',
    'restStaminaGain',
    'restMoodGain',
    'socialMoodGain',
    'studySkillGain',
    'studyStaminaCost',
    'socialStaminaCost',
  ];
  const costs = {} as LivingCosts;
  for (const key of keys) {
    costs[key] = posInt(source, key, 'assets.livingCosts');
  }
  return costs;
}

function parseEducationTable(raw: unknown): AssetTables['education'] {
  const source = rec(raw, 'assets.education');
  const levelsRaw = list(source.levels, 'assets.education.levels');
  const levels = levelsRaw.map((level, index) => {
    if (typeof level !== 'string' || !EDUCATION_LEVELS.includes(level as EducationLevel)) {
      fail(`assets.education.levels[${index}]`, '未知学历');
    }
    return level as EducationLevel;
  });
  const upgradesRaw = list(source.upgrades, 'assets.education.upgrades');
  const upgrades: EducationUpgrade[] = upgradesRaw.map((upgradeItem, index) => {
    const path = `assets.education.upgrades[${index}]`;
    const upgrade = rec(upgradeItem, path);
    return {
      from: education(upgrade, 'from', path),
      to: education(upgrade, 'to', path),
      cost: posInt(upgrade, 'cost', path),
    };
  });
  return { levels, upgrades };
}

function parseHousings(raw: unknown): Housing[] {
  const items = list(raw, 'assets.housings');
  if (items.length === 0) fail('assets.housings', '至少需要一种住房');
  const housings = items.map((item, index) => {
    const path = `assets.housings[${index}]`;
    const source = rec(item, path);
    const housing: Housing = {
      id: str(source, 'id', path),
      name: str(source, 'name', path),
      rentPerDay: posInt(source, 'rentPerDay', path),
      desc: str(source, 'desc', path),
    };
    const deposit = optNum(source, 'deposit', path);
    const price = optNum(source, 'price', path);
    const passiveIncomePerDay = optNum(source, 'passiveIncomePerDay', path);
    const propertyValue = optNum(source, 'propertyValue', path);
    const moodBonus = optNum(source, 'moodBonus', path);
    if (deposit !== undefined) housing.deposit = deposit;
    if (price !== undefined) housing.price = price;
    if (passiveIncomePerDay !== undefined) housing.passiveIncomePerDay = passiveIncomePerDay;
    if (propertyValue !== undefined) housing.propertyValue = propertyValue;
    if (moodBonus !== undefined) housing.moodBonus = moodBonus;
    return housing;
  });
  assertUniqueIds(housings, 'assets.housings');
  for (const required of ['shared', 'small_apartment']) {
    if (!housings.some((housing) => housing.id === required)) {
      fail('assets.housings', `缺少 id 为 "${required}" 的住房（游戏逻辑依赖它）`);
    }
  }
  return housings;
}

export function parseAssetTables(raw: unknown): AssetTables {
  const source = rec(raw, 'assets');
  return {
    livingCosts: parseLivingCosts(source.livingCosts),
    education: parseEducationTable(source.education),
    housings: parseHousings(source.housings),
  };
}

function parseEvent(item: unknown, index: number): GameEventDef {
  const path = `events.events[${index}]`;
  const source = rec(item, path);
  const effectsRaw = rec(source.effects, `${path}.effects`);
  const effects: GameEventDef['effects'] = {};
  for (const key of ['money', 'stamina', 'mood', 'skill'] as const) {
    if (effectsRaw[key] !== undefined) effects[key] = num(effectsRaw, key, `${path}.effects`);
  }
  if (Object.keys(effects).length === 0) fail(`${path}.effects`, '至少需要一个效果');
  const minDay = posInt(source, 'minDay', path);
  const event: GameEventDef = {
    id: str(source, 'id', path),
    category: str(source, 'category', path),
    title: str(source, 'title', path),
    text: str(source, 'text', path),
    weight: posInt(source, 'weight', path),
    minDay,
    effects,
  };
  if (source.careerId !== undefined) event.careerId = str(source, 'careerId', path);
  return event;
}

export function parseEventTables(raw: unknown): EventTables {
  const source = rec(raw, 'events');
  const chancePerDay = num(source, 'chancePerDay', 'events');
  if (chancePerDay < 0 || chancePerDay > 1) fail('events.chancePerDay', '应在 0 到 1 之间');
  const items = list(source.events, 'events.events');
  if (items.length === 0) fail('events.events', '至少需要一个事件');
  const events = items.map(parseEvent);
  assertUniqueIds(events, 'events.events');
  const categories = new Set(events.map((event) => event.category));
  for (const category of REQUIRED_CATEGORIES) {
    if (!categories.has(category)) fail('events.events', `缺少「${category}」类事件`);
  }
  return { chancePerDay, events };
}

function parseEnding(item: unknown, index: number): EndingDef {
  const path = `endings.endings[${index}]`;
  const source = rec(item, path);
  const conditionRaw = rec(source.condition, `${path}.condition`);
  const condition: EndingDef['condition'] = {};
  if (conditionRaw.ownsSmallApartment !== undefined) {
    if (typeof conditionRaw.ownsSmallApartment !== 'boolean') fail(`${path}.condition.ownsSmallApartment`, '应为布尔值');
    condition.ownsSmallApartment = conditionRaw.ownsSmallApartment;
  }
  if (conditionRaw.minDaysSincePurchase !== undefined) {
    condition.minDaysSincePurchase = posInt(conditionRaw, 'minDaysSincePurchase', `${path}.condition`);
  }
  if (conditionRaw.minDay !== undefined) condition.minDay = posInt(conditionRaw, 'minDay', `${path}.condition`);
  if (conditionRaw.minMoney !== undefined) condition.minMoney = num(conditionRaw, 'minMoney', `${path}.condition`);
  if (Object.keys(condition).length === 0) fail(`${path}.condition`, '至少需要一个条件');
  const ratingsRaw = list(source.ratings, `${path}.ratings`);
  if (ratingsRaw.length === 0) fail(`${path}.ratings`, '至少需要一个评级');
  const ratings = ratingsRaw.map((ratingItem, ratingIndex) => {
    const ratingPath = `${path}.ratings[${ratingIndex}]`;
    const rating = rec(ratingItem, ratingPath);
    const grade = str(rating, 'grade', ratingPath);
    if (!RATING_GRADES.includes(grade as (typeof RATING_GRADES)[number])) {
      fail(`${ratingPath}.grade`, '评级只能是 S/A/B/C');
    }
    return {
      grade: grade as (typeof RATING_GRADES)[number],
      minScore: num(rating, 'minScore', ratingPath),
    };
  });
  for (let i = 1; i < ratings.length; i += 1) {
    if (ratings[i].minScore > ratings[i - 1].minScore) {
      fail(`${path}.ratings`, '评级阈值必须从高到低排列');
    }
  }
  return {
    id: str(source, 'id', path),
    name: str(source, 'name', path),
    description: str(source, 'description', path),
    condition,
    ratings,
  };
}

export function parseEndingTables(raw: unknown): EndingTables {
  const source = rec(raw, 'endings');
  const items = list(source.endings, 'endings.endings');
  if (items.length === 0) fail('endings.endings', '至少需要一个结局');
  const endings = items.map(parseEnding);
  assertUniqueIds(endings, 'endings.endings');
  return { endings };
}

export function parseGameTables(raw: unknown): GameTables {
  const source = rec(raw, 'tables');
  const tables: GameTables = {
    birth: parseBirthTables(source.birth),
    careers: parseCareerTables(source.careers),
    assets: parseAssetTables(source.assets),
    events: parseEventTables(source.events),
    endings: parseEndingTables(source.endings),
  };

  const eventIds = new Set(tables.events.events.map((event) => event.id));
  for (const career of tables.careers.careers) {
    for (const eventId of career.exclusiveEvents) {
      if (!eventIds.has(eventId)) fail(`careers.${career.id}.exclusiveEvents`, `事件 "${eventId}" 不存在于 events.json`);
    }
  }
  for (const event of tables.events.events) {
    if (event.careerId && !tables.careers.careers.some((career) => career.id === event.careerId)) {
      fail(`events.${event.id}.careerId`, `职业 "${event.careerId}" 不存在于 careers.json`);
    }
  }
  const educationLevels = new Set(tables.assets.education.levels);
  for (const birthClass of tables.birth.classes) {
    if (!educationLevels.has(birthClass.education)) {
      fail(`birth.${birthClass.id}.education`, `学历 "${birthClass.education}" 未在 assets.education.levels 中定义`);
    }
  }
  for (const career of tables.careers.careers) {
    if (!educationLevels.has(career.requirements.education)) {
      fail(`careers.${career.id}.requirements.education`, '学历未在 assets.education.levels 中定义');
    }
  }
  return tables;
}
