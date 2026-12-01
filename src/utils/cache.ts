/**
 * Tiny in-memory TTL cache for expensive, read-heavy aggregations
 * (the dashboard). Any write to doctors/patients clears it, so the
 * dashboard is never stale after a change made through the API.
 */
type Entry<T> = { value: T; expires: number };

class TTLCache {
  private store = new Map<string, Entry<unknown>>();

  constructor(private ttlMs: number) {}

  async wrap<T>(key: string, fn: () => Promise<T>): Promise<T> {
    const hit = this.store.get(key);
    if (hit && hit.expires > Date.now()) return hit.value as T;
    const value = await fn();
    this.store.set(key, { value, expires: Date.now() + this.ttlMs });
    return value;
  }

  clear() {
    this.store.clear();
  }
}

export const dashboardCache = new TTLCache(60_000);
