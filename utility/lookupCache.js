import AsyncStorage from '@react-native-async-storage/async-storage';

const PREFIX = 'mr_lookup_cache:';
const memory = {};

const read = async key => {
  if (memory[key]) return memory[key];
  try {
    const raw = await AsyncStorage.getItem(PREFIX + key);
    if (raw) {
      memory[key] = JSON.parse(raw);
      return memory[key];
    }
  } catch (e) {
    // Missing/oversized/corrupt entry: treat as a cache miss.
  }
  return null;
};

/**
 * Stale-while-revalidate loader for rarely-changing lookup lists.
 * - Calls onData immediately with cached data (if any).
 * - Refetches only when the cache is missing or older than ttlMs.
 * - Resolves when done; rejects only if there was nothing to show and the
 *   fetch failed.
 */
export const loadCachedLookup = async (key, fetcher, onData, ttlMs) => {
  const entry = await read(key);
  if (entry) onData(entry.data);
  if (entry && Date.now() - entry.ts < ttlMs) return;

  try {
    const data = await fetcher();
    const fresh = { ts: Date.now(), data };
    memory[key] = fresh;
    onData(data);
    AsyncStorage.setItem(PREFIX + key, JSON.stringify(fresh)).catch(() => {});
  } catch (e) {
    if (!entry) throw e;
  }
};
