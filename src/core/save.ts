import type { GameState } from '../sim/types';
import { migrateSave, SAVE_VERSION } from '../sim/migrations';

const DB_NAME = 'jincheng-fusheng';
const DB_VERSION = 1;
const STORE = 'saves';
const KEY = 'current';
const BROKEN_SAVE_KEY = 'jincheng.broken-save-backup';

interface SaveRecord {
  version: number;
  savedAt: number;
  state: unknown;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('无法打开本地存档数据库'));
  });
}

async function readRecord(): Promise<SaveRecord | null> {
  const db = await openDb();
  try {
    return await new Promise<SaveRecord | null>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readonly');
      const request = tx.objectStore(STORE).get(KEY);
      request.onsuccess = () => resolve((request.result as SaveRecord | undefined) ?? null);
      request.onerror = () => reject(request.error ?? new Error('读取存档失败'));
    });
  } finally {
    db.close();
  }
}

async function putRecord(record: SaveRecord): Promise<void> {
  const db = await openDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(record, KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('写入存档失败'));
    });
  } finally {
    db.close();
  }
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export interface LoadGameResult {
  state: GameState | null;
  warning: string | null;
  migratedFrom: number | null;
}

export async function loadGame(): Promise<LoadGameResult> {
  let record: SaveRecord | null;
  try {
    record = await readRecord();
  } catch (error) {
    return { state: null, warning: `本地存档读取失败：${messageOf(error)}`, migratedFrom: null };
  }
  if (!record) return { state: null, warning: null, migratedFrom: null };
  try {
    const state = migrateSave(record.state);
    return {
      state,
      warning:
        record.version !== state.schemaVersion
          ? `存档已从 v${record.version} 迁移到 v${state.schemaVersion}。`
          : null,
      migratedFrom: record.version !== state.schemaVersion ? record.version : null,
    };
  } catch (error) {
    try {
      window.localStorage.setItem(BROKEN_SAVE_KEY, JSON.stringify(record));
    } catch {
      // 备份失败也不能删档，原档仍在 IndexedDB 里。
    }
    return {
      state: null,
      warning: `存档无法读取，原档已保留（${messageOf(error)}）。可以开新的一局，旧档不会被静默清掉。`,
      migratedFrom: null,
    };
  }
}

export async function saveGame(state: GameState): Promise<void> {
  await putRecord({ version: SAVE_VERSION, savedAt: Date.now(), state });
}

export async function writeLegacyV1Save(state: GameState): Promise<void> {
  const legacy = structuredClone(state) as unknown as Record<string, unknown>;
  legacy.schemaVersion = 1;
  delete legacy.weather;
  delete legacy.dayAction;
  delete legacy.careerDays;
  delete legacy.careerTitleIndex;
  delete legacy.pendingBirth;
  delete legacy.endingId;
  delete legacy.rating;
  delete legacy.finalScore;
  delete legacy.lowStreak;
  delete legacy.purchasedDay;
  await putRecord({ version: 1, savedAt: Date.now(), state: legacy });
}
