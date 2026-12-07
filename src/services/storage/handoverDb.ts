import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { StoredSessionRecord } from '../../types/handover';

const DB_NAME = 'handover-kit-db';
const DB_VERSION = 1;
const STORE_SESSIONS = 'sessions';
export const ACTIVE_SESSION_ID = 'active-handover-session';

interface HandoverDbSchema extends DBSchema {
  sessions: {
    key: string;
    value: StoredSessionRecord;
  };
}

let dbPromise: Promise<IDBPDatabase<HandoverDbSchema>> | null = null;

function getDb(): Promise<IDBPDatabase<HandoverDbSchema>> {
  if (!dbPromise) {
    dbPromise = openDB<HandoverDbSchema>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains(STORE_SESSIONS)) {
          db.createObjectStore(STORE_SESSIONS, { keyPath: 'id' });
        }
      },
    });
  }
  return dbPromise;
}

export async function saveSessionRecord(record: StoredSessionRecord): Promise<void> {
  try {
    const db = await getDb();
    await db.put(STORE_SESSIONS, {
      ...record,
      updatedAt: new Date().toISOString(),
    });
  } catch (error) {
    console.warn('[HandoverDB] 세션 저장 실패:', error);
  }
}

export async function loadActiveSession(): Promise<StoredSessionRecord | undefined> {
  try {
    const db = await getDb();
    return await db.get(STORE_SESSIONS, ACTIVE_SESSION_ID);
  } catch (error) {
    console.warn('[HandoverDB] 세션 불러오기 실패:', error);
    return undefined;
  }
}

export async function clearActiveSession(): Promise<void> {
  try {
    const db = await getDb();
    await db.delete(STORE_SESSIONS, ACTIVE_SESSION_ID);
  } catch (error) {
    console.warn('[HandoverDB] 세션 초기화 실패:', error);
  }
}
