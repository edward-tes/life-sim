import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseBirthTables } from '../src/sim/schema';
import { rollBirth } from '../src/sim/birth';
import { mulberry32 } from '../src/core/rng';

const ROLLS = 1000;
const path = resolve(process.cwd(), 'public', 'data', 'birth.json');
const tables = parseBirthTables(JSON.parse(readFileSync(path, 'utf8')) as unknown);

const rng = mulberry32(20261126);
const classCounts = new Map<string, number>();
let lowStreak = 0;
let pityRolls = 0;
let violations = 0;
let longestLowRun = 0;
let currentLowRun = 0;

for (let i = 0; i < ROLLS; i += 1) {
  const priorStreak = lowStreak;
  const result = rollBirth(tables, rng, lowStreak);
  const classId = result.birth.classId;

  if (priorStreak >= 3) {
    pityRolls += 1;
    if (classId === 'low') violations += 1;
  }
  if (classId === 'low') {
    currentLowRun += 1;
    longestLowRun = Math.max(longestLowRun, currentLowRun);
  } else {
    currentLowRun = 0;
  }
  classCounts.set(classId, (classCounts.get(classId) ?? 0) + 1);
  lowStreak = result.lowStreak;
}

console.log(`模拟 ${ROLLS} 局出生（种子 20261126）：`);
for (const item of tables.classes) {
  const count = classCounts.get(item.id) ?? 0;
  const share = ((count / ROLLS) * 100).toFixed(1);
  console.log(`- ${item.name}（${item.id}）：${count} 次 · ${share}%`);
}
console.log(`- 触发保底次数：${pityRolls}；保底违规：${violations}`);
console.log(`- 最长连续低保：${longestLowRun} 次`);

if (violations > 0) {
  console.error('保底失效：连续 3 次低保后仍然出现低保。');
  process.exit(1);
}
if (pityRolls === 0) {
  console.error('本次模拟没有触发保底，无法验证；换种子或增加次数。');
  process.exit(1);
}
console.log('保底验证通过。');
