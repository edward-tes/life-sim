export type EducationLevel = '初中' | '高中' | '专科' | '本科';
export type Weather = 'sunny' | 'cloudy' | 'rain';
export type ActionId = 'work' | 'study' | 'social' | 'rest';
export type Phase = 'birth' | 'playing' | 'ended';
export type RatingGrade = 'S' | 'A' | 'B' | 'C';

export interface Range {
  min: number;
  max: number;
}

export interface BirthClass {
  id: string;
  name: string;
  weight: number;
  initialCash: Range;
  initialDebt: Range;
  education: EducationLevel;
  initialSkill: number;
  desc: string;
}

export interface District {
  id: string;
  name: string;
  rentMult: number;
  commuteCost: number;
  eventChanceMult: number;
  moodBonus: number;
  desc: string;
}

export interface Talent {
  id: string;
  name: string;
  skillGainMult?: number;
  moodGainMult?: number;
  staminaCostMult?: number;
  incomeMult?: number;
  desc: string;
}

export interface Family {
  id: string;
  name: string;
  dailyCost: number;
  moodModifier: number;
  extraDebt?: Range;
  desc: string;
}

export interface BirthTables {
  classes: BirthClass[];
  districts: District[];
  talents: Talent[];
  families: Family[];
}

export interface Birth {
  classId: string;
  className: string;
  districtId: string;
  districtName: string;
  talentId: string;
  talentName: string;
  familyId: string;
  familyName: string;
  cash: number;
  debt: number;
  education: EducationLevel;
  skill: number;
  mood: number;
}

export interface CareerRequirement {
  skill?: number;
  daysInCareer?: number;
}

export interface CareerLevel {
  title: string;
  wageMult: number;
  requirements: CareerRequirement;
}

export interface Career {
  id: string;
  name: string;
  desc: string;
  hourlyWage: number;
  workHours: number;
  requirements: { skill: number; education: EducationLevel };
  staminaCost: number;
  moodCost: number;
  skillGain: number;
  levels: CareerLevel[];
  exclusiveEvents: string[];
}

export interface CareerTables {
  careers: Career[];
}

export interface LivingCosts {
  foodPerDay: number;
  negativeBalanceDailyRate: number;
  socialCost: number;
  studyCost: number;
  restStaminaGain: number;
  restMoodGain: number;
  socialMoodGain: number;
  studySkillGain: number;
  studyStaminaCost: number;
  socialStaminaCost: number;
}

export interface EducationUpgrade {
  from: EducationLevel;
  to: EducationLevel;
  cost: number;
}

export interface Housing {
  id: string;
  name: string;
  rentPerDay: number;
  deposit?: number;
  price?: number;
  passiveIncomePerDay?: number;
  propertyValue?: number;
  moodBonus?: number;
  desc: string;
}

export interface AssetTables {
  livingCosts: LivingCosts;
  education: { levels: EducationLevel[]; upgrades: EducationUpgrade[] };
  housings: Housing[];
}

export interface EventEffects {
  money?: number;
  stamina?: number;
  mood?: number;
  skill?: number;
}

export interface GameEventDef {
  id: string;
  category: string;
  title: string;
  text: string;
  weight: number;
  minDay: number;
  careerId?: string;
  effects: EventEffects;
}

export interface EventTables {
  chancePerDay: number;
  events: GameEventDef[];
}

export interface EndingCondition {
  ownsSmallApartment?: boolean;
  minDaysSincePurchase?: number;
  minDay?: number;
  minMoney?: number;
}

export interface EndingRating {
  grade: RatingGrade;
  minScore: number;
}

export interface EndingDef {
  id: string;
  name: string;
  description: string;
  condition: EndingCondition;
  ratings: EndingRating[];
}

export interface EndingTables {
  endings: EndingDef[];
}

export interface GameTables {
  birth: BirthTables;
  careers: CareerTables;
  assets: AssetTables;
  events: EventTables;
  endings: EndingTables;
}

export interface TelemetryEntry {
  t: number;
  day: number;
  type: string;
  data?: Record<string, unknown>;
}

export interface GameState {
  schemaVersion: number;
  seed: number;
  createdAt: number;
  updatedAt: number;
  phase: Phase;
  day: number;
  money: number;
  stamina: number;
  mood: number;
  skill: number;
  birth: Birth | null;
  birthTickets: number;
  lowStreak: number;
  pendingBirth: Birth | null;
  careerId: string | null;
  careerTitleIndex: number;
  careerDays: number;
  housingId: string;
  ownsSmallApartment: boolean;
  purchasedDay: number | null;
  weather: Weather;
  dayAction: ActionId | null;
  endingId: string | null;
  rating: RatingGrade | null;
  finalScore: number | null;
  log: TelemetryEntry[];
}

export interface RollBirthResult {
  birth: Birth;
  lowStreak: number;
}

export interface DayStep {
  label: string;
  lines: string[];
}

export interface DayReceipt {
  day: number;
  steps: DayStep[];
  event: GameEventDef | null;
  ending: EndingDef | null;
}

export interface DayResult {
  state: GameState;
  receipt: DayReceipt;
}

export interface ActionResult {
  ok: boolean;
  message: string;
}
