import Dexie, { type Table } from 'dexie';
import type { JournalEntry, Habit, HabitCompletion, DailyStatus, Progress, Settings, Profile } from '../types';

export interface SyncQueueItem {
  id?: number;
  table: string;
  operation: 'insert' | 'update' | 'delete';
  data: Record<string, unknown>;
  timestamp: number;
}

export class WobbleDB extends Dexie {
  profiles!: Table<Profile & { synced: boolean }>;
  journalEntries!: Table<JournalEntry & { synced: boolean; pending: boolean }>;
  habits!: Table<Habit & { synced: boolean }>;
  habitCompletions!: Table<HabitCompletion & { synced: boolean }>;
  dailyStatus!: Table<DailyStatus & { synced: boolean }>;
  progress!: Table<Progress & { synced: boolean }>;
  settings!: Table<Settings & { synced: boolean }>;
  syncQueue!: Table<SyncQueueItem>;

  constructor() {
    super('WobbleDB');
    this.version(1).stores({
      profiles: 'id, synced',
      journalEntries: 'id, user_id, date, synced, pending',
      habits: 'id, user_id, active, archived_at, synced',
      habitCompletions: 'id, habit_id, user_id, date, synced',
      dailyStatus: 'id, user_id, date, synced',
      progress: 'id, user_id, synced',
      settings: 'id, user_id, synced',
      syncQueue: '++id, table, timestamp',
    });
  }
}

export const db = new WobbleDB();

export async function queueSync(table: string, operation: 'insert' | 'update' | 'delete', data: Record<string, unknown>) {
  await db.syncQueue.add({
    table,
    operation,
    data,
    timestamp: Date.now(),
  });
}

export async function processSyncQueue() {
  if (!navigator.onLine) return;

  const { supabase } = await import('./supabase');
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return;

  const queue = await db.syncQueue.orderBy('timestamp').toArray();

  for (const item of queue) {
    try {
      const table = item.table as string;
      const operation = item.operation;
      const data = item.data as Record<string, unknown>;

      let opError: unknown = null;
      if (operation === 'insert' || operation === 'update') {
        const { error } = await (supabase as any).from(table).upsert(data);
        opError = error;
      } else if (operation === 'delete') {
        const id = data.id as string;
        const { error } = await supabase.from(table).delete().eq('id', id);
        opError = error;
      }

      // Only remove the item once the server actually accepted it. On a DB-level
      // error (returned, not thrown) we keep the item so it isn't silently lost,
      // and move on to the next item instead of blocking the whole queue.
      if (opError) {
        console.error('Sync rejected for item:', item, opError);
        continue;
      }

      if (item.id !== undefined) {
        await db.syncQueue.delete(item.id);
      }
    } catch (err) {
      // Network/transport failure — skip this item and try the rest; it stays queued.
      console.error('Sync failed for item:', item, err);
      continue;
    }
  }
}

export async function syncTable(
  tableName: 'profiles' | 'journalEntries' | 'habits' | 'habitCompletions' | 'dailyStatus' | 'progress' | 'settings',
  supabaseTable: string,
  userId: string
) {
  if (!navigator.onLine) return;

  const { supabase } = await import('./supabase');

  let query = supabase
    .from(supabaseTable)
    .select('*');

  if (tableName !== 'profiles') {
    query = query.eq('user_id', userId);
  } else {
    query = query.eq('id', userId);
  }

  const { data: serverData, error } = await query;

  if (error || !serverData) return;

  const localData = await db[tableName].toArray();

  for (const item of serverData as Array<Record<string, unknown> & { id: string }>) {
    const local = localData.find(l => l.id === item.id);
    if (!local || !('synced' in local) || !local.synced) {
      await (db[tableName] as any).put({ ...item, synced: true });
    }
  }

  const pendingLocal = localData.filter(l => 'synced' in l && !l.synced);
  for (const item of pendingLocal) {
    // Keep id — upsert needs the primary key to avoid creating duplicates
    const { synced, pending, ...cleanData } = item as unknown as Record<string, unknown>;
    await (supabase as any).from(supabaseTable).upsert(cleanData);
    await (db[tableName] as any).update(item.id, { synced: true });
  }
}

window.addEventListener('online', () => {
  processSyncQueue();
});
