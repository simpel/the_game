// localStorage, or an in-memory stand-in where sandboxed frames block it.

function openStorage(): Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> {
  try {
    localStorage.setItem('__t', '__t');
    localStorage.removeItem('__t');
    return localStorage;
  } catch {
    const memory: Record<string, string> = {};
    return {
      getItem: (k) => (k in memory ? memory[k] : null),
      setItem: (k, v) => void (memory[k] = String(v)),
      removeItem: (k) => void delete memory[k],
    };
  }
}

export const store = openStorage();

/** Best road length, kept across runs (and synced with the online profile). */
export const record = {
  best: Number(store.getItem('roadBest')) || 0,
  submit(length: number): void {
    if (length <= record.best) return;
    record.best = length;
    store.setItem('roadBest', String(length));
    // mirrored in a cookie, so the server renders the start screen with it
    if (typeof document !== 'undefined') document.cookie = `roadBest=${length}; path=/; max-age=31536000; samesite=lax`;
  },
};
