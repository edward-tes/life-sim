import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseGameTables } from '../src/sim/schema';

const FILES = ['birth', 'careers', 'assets', 'events', 'endings'] as const;

const raw: Record<string, unknown> = {};
for (const name of FILES) {
  const path = resolve(process.cwd(), 'public', 'data', `${name}.json`);
  raw[name] = JSON.parse(readFileSync(path, 'utf8')) as unknown;
  console.log(`已读取 ${path}`);
}

const tables = parseGameTables(raw);
console.log('');
console.log('数据表校验通过：');
console.log(`- 阶层 ${tables.birth.classes.length} 个；区域 ${tables.birth.districts.length} 个；天赋 ${tables.birth.talents.length} 个；家庭 ${tables.birth.families.length} 种`);
console.log(`- 职业 ${tables.careers.careers.length} 个；住房 ${tables.assets.housings.length} 种；学历档 ${tables.assets.education.levels.length} 级`);
console.log(`- 事件 ${tables.events.events.length} 个（每日触发概率 ${tables.events.chancePerDay}）；结局 ${tables.endings.endings.length} 个`);
