import { getNewsData, refreshNewsData } from "./news-service.mjs";
import { createKvCacheStore } from "./cache/kv-cache-store.mjs";

const FOUR_HOURS_IN_SECONDS = 4 * 60 * 60;

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/api/news") {
      return handleNewsRequest(url, env);
    }

    return env.ASSETS.fetch(request);
  },

  async scheduled(_controller, env, ctx) {
    const cacheStore = createKvCacheStore(env.NEWS_CACHE);
    ctx.waitUntil(refreshNewsData({ cacheStore }));
  },
};

async function handleNewsRequest(url, env) {
  const forceRefresh = url.searchParams.get("force") === "1";
  const cacheStore = createKvCacheStore(env.NEWS_CACHE);

  try {
    const payload = await getNewsData({
      forceRefresh,
      cacheStore,
    });

    const headers = new Headers({
      "content-type": "application/json; charset=utf-8",
    });

    if (forceRefresh) {
      headers.set("Cache-Control", "no-store");
    } else {
      headers.set(
        "Cache-Control",
        `public, max-age=0, s-maxage=${FOUR_HOURS_IN_SECONDS}, stale-while-revalidate=300`,
      );
    }

    return new Response(`${JSON.stringify(payload, null, 2)}\n`, {
      status: 200,
      headers,
    });
  } catch (error) {
    return Response.json(
      {
        error: "Unable to load news",
        detail: error.message,
      },
      {
        status: 500,
        headers: {
          "Cache-Control": "no-store",
        },
      },
    );
  }
}
