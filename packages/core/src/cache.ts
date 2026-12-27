/**
 * Cache class. Recently used entries are kept, and the oldest unused entries are removed first.
 */
export class Cache<T> {
  /**
   * Maximum number of values in cache, defaults to `100`.
   */
  max = 100;

  // Maps keep insertion order, so the first key is always the oldest, values are `[value, used]`
  _cache = new Map<string, [T, boolean]>();

  /**
   * Get cached value, or `undefined` if there is none.
   */
  get(key: string): T | undefined {
    const entry = this._cache.get(key);
    if (entry === undefined) return undefined;
    entry[1] = true;
    return entry[0];
  }

  /**
   * Add value to the cache, and remove old ones if there is not enough space.
   */
  set(key: string, value: T): void {
    const {max} = this;
    if (max <= 0) return;

    const existing = this._cache.get(key);
    if (existing !== undefined) {
      existing[0] = value;
      return;
    }

    // Entries used since the last eviction get a second chance (CLOCK), so popular ones survive many distinct keys
    // without the cost of reordering the map on every get (LRU)
    const cache = this._cache;
    while (cache.size >= max) {
      const [oldKey, oldEntry] = cache.entries().next().value as [string, [T, boolean]];
      cache.delete(oldKey);
      if (oldEntry[1] === true) {
        oldEntry[1] = false;
        cache.set(oldKey, oldEntry);
      }
    }
    cache.set(key, [value, false]);
  }

  /**
   * Current number of values in the cache.
   */
  get size(): number {
    return this._cache.size;
  }
}
