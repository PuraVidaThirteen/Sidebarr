/**
 * Storage for user-defined feed algorithms + which one is active.
 *
 * Follows the app-wide pattern: talk to Supabase when configured, otherwise
 * persist locally to AsyncStorage so the feature is fully usable with no
 * backend. Built-in algorithms (Latest / Popular / Close ties / Shuffle) live in code
 * (engine.ts) and are merged in on read — only user-authored ones are stored.
 *
 * The active-algorithm choice is a device preference kept in AsyncStorage even
 * when signed in: it's a per-device UI setting, so there's no reason to pay a
 * network round-trip for it on every feed load.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

import { supabase } from '@/services/supabase/client';

import { DEFAULT_ALGORITHM, STARTER_ALGORITHMS } from '@/services/algorithm/engine';
import type { FeedAlgorithm, FeedFilters, SignalKey } from '@/services/algorithm/types';

const CUSTOM_KEY = 'feed_algorithms.custom.v1';
const ACTIVE_KEY = 'feed_algorithms.active.v1';

/** Built-ins always come first and can't be edited or removed. */
export const BUILT_IN_ALGORITHMS: FeedAlgorithm[] = [DEFAULT_ALGORITHM, ...STARTER_ALGORITHMS];

function newId(): string {
  return `algo-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

async function uid(): Promise<string | null> {
  if (!supabase) return null;
  const {
    data: { session },
  } = await supabase.auth.getSession();
  return session?.user.id ?? null;
}

// ---- local (mock / device) store ------------------------------------------

async function readLocal(): Promise<FeedAlgorithm[]> {
  try {
    const raw = await AsyncStorage.getItem(CUSTOM_KEY);
    return raw ? (JSON.parse(raw) as FeedAlgorithm[]) : [];
  } catch {
    return [];
  }
}

async function writeLocal(list: FeedAlgorithm[]): Promise<void> {
  try {
    await AsyncStorage.setItem(CUSTOM_KEY, JSON.stringify(list));
  } catch {
    // best-effort; ignore write failures
  }
}

// ---- Supabase store --------------------------------------------------------

type AlgoRow = {
  id: string;
  name: string;
  description: string | null;
  icon: string | null;
  filters: FeedFilters | null;
  weights: Partial<Record<SignalKey, number>> | null;
};

function rowToAlgorithm(r: AlgoRow): FeedAlgorithm {
  return {
    id: r.id,
    name: r.name,
    description: r.description ?? undefined,
    icon: r.icon ?? undefined,
    builtIn: false,
    filters: r.filters ?? {},
    weights: r.weights ?? {},
  };
}

/** Custom (user-authored) algorithms only, without the built-ins. */
export async function getCustomAlgorithms(): Promise<FeedAlgorithm[]> {
  const me = await uid();
  if (!supabase || !me) return readLocal();

  const { data, error } = await supabase
    .from('feed_algorithms')
    .select('id,name,description,icon,filters,weights')
    .eq('user_id', me)
    .order('created_at', { ascending: true });
  if (error) return readLocal();
  return ((data as AlgoRow[]) ?? []).map(rowToAlgorithm);
}

/** Built-ins + the viewer's custom algorithms, ready for the selector. */
export async function getAlgorithms(): Promise<FeedAlgorithm[]> {
  return [...BUILT_IN_ALGORITHMS, ...(await getCustomAlgorithms())];
}

/** Create or update a custom algorithm. Returns the saved copy (with its id). */
export async function saveAlgorithm(algo: FeedAlgorithm): Promise<FeedAlgorithm> {
  const me = await uid();
  const id = algo.id && !algo.builtIn ? algo.id : newId();
  const saved: FeedAlgorithm = { ...algo, id, builtIn: false };

  if (!supabase || !me) {
    const list = await readLocal();
    const next = list.some((a) => a.id === id) ? list.map((a) => (a.id === id ? saved : a)) : [...list, saved];
    await writeLocal(next);
    return saved;
  }

  const payload = {
    user_id: me,
    name: saved.name,
    description: saved.description ?? null,
    icon: saved.icon ?? null,
    filters: saved.filters,
    weights: saved.weights,
    updated_at: new Date().toISOString(),
  };

  // Existing rows have a uuid id; freshly-created client ids are prefixed and
  // must be inserted (letting the DB assign the uuid).
  const isExistingRow = !!algo.id && !algo.id.startsWith('algo-') && !algo.builtIn;
  const { data, error } = isExistingRow
    ? await supabase.from('feed_algorithms').update(payload).eq('id', algo.id).select('id,name,description,icon,filters,weights').single()
    : await supabase.from('feed_algorithms').insert(payload).select('id,name,description,icon,filters,weights').single();
  if (error) throw error;
  return rowToAlgorithm(data as AlgoRow);
}

export async function deleteAlgorithm(id: string): Promise<void> {
  const me = await uid();
  if (!supabase || !me) {
    await writeLocal((await readLocal()).filter((a) => a.id !== id));
    return;
  }
  await supabase.from('feed_algorithms').delete().eq('id', id);
}

// ---- active selection (device preference) ---------------------------------

export async function getActiveAlgorithmId(): Promise<string> {
  try {
    return (await AsyncStorage.getItem(ACTIVE_KEY)) ?? DEFAULT_ALGORITHM.id;
  } catch {
    return DEFAULT_ALGORITHM.id;
  }
}

export async function setActiveAlgorithmId(id: string): Promise<void> {
  try {
    await AsyncStorage.setItem(ACTIVE_KEY, id);
  } catch {
    // ignore
  }
}
