import type { GameTables } from './types';
import { parseGameTables } from './schema';

const TABLE_FILES = ['birth', 'careers', 'assets', 'events', 'endings'] as const;

export async function loadGameTables(baseUrl?: string): Promise<GameTables> {
  const root = baseUrl ?? `${import.meta.env.BASE_URL}data/`;
  const payloads = await Promise.all(
    TABLE_FILES.map(async (name) => {
      const response = await fetch(`${root}${name}.json`, { cache: 'no-cache' });
      if (!response.ok) {
        throw new Error(`加载数据表 ${name}.json 失败：HTTP ${response.status}`);
      }
      return response.json() as Promise<unknown>;
    }),
  );
  const raw: Record<string, unknown> = {};
  TABLE_FILES.forEach((name, index) => {
    raw[name] = payloads[index];
  });
  return parseGameTables(raw);
}
