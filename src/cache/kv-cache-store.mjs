const CACHE_KEY = "signal-deck:news-cache";

export function createKvCacheStore(namespace) {
  if (!namespace) {
    return createMemoryCacheStore();
  }

  return {
    async read() {
      const value = await namespace.get(CACHE_KEY, "json");
      return value ?? null;
    },
    async write(payload) {
      await namespace.put(CACHE_KEY, JSON.stringify(payload));
    },
  };
}

function createMemoryCacheStore() {
  let payload = null;

  return {
    async read() {
      return payload;
    },
    async write(nextPayload) {
      payload = nextPayload;
    },
  };
}
