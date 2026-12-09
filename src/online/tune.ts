// The live tuning on the client: the newest `tunes` row, fetched at start and kept in storage so offline runs
// play the last set seen. A run takes the set current when it starts (`newGame`); one fetched while the fresh
// map still waits behind the start screen joins it at once, since nothing has been played yet.
import { DEFAULT_TUNE, toTune, type Tune } from '../core/tune';
import { S } from '../core/state';
import { store } from '../core/storage';
import type { SupabaseClient } from '@supabase/supabase-js';
import { backend } from './backend';

// one cache per backend: set ids differ between the local stack and the online project
const KEY = `tune:${backend().url}`;

function cached(): Tune {
  try {
    return toTune(JSON.parse(store.getItem(KEY) || 'null')) ?? DEFAULT_TUNE;
  } catch {
    return DEFAULT_TUNE;
  }
}

let current: Tune = cached();

/** The set a run starting now plays under. */
export const currentTune = (): Tune => current;

/** Fetches the newest set; the waiting map picks it up if no step has been played. */
export async function fetchTune(sb: SupabaseClient): Promise<void> {
  const { data, error } = await sb.from('tunes').select('id,coins,hp,hit').is('retired_at', null).order('id', { ascending: false }).limit(1).maybeSingle();
  const fresh = error ? null : toTune(data);
  if (!fresh) return;
  current = fresh;
  try {
    store.setItem(KEY, JSON.stringify(fresh));
  } catch {}
  if (S.tick === 0 && !S.log.length) S.tune = { ...fresh };
}
