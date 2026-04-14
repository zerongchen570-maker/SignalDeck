import configuredNews from "../config/news-config.json" with { type: "json" };

export const CACHE_TTL_MS = 4 * 60 * 60 * 1000;

const DEFAULT_CONFIG = {
  companies: [
    "Google",
    "Tesla",
    "NVIDIA",
    "Meta",
    "Apple",
    "Microsoft",
    "Amazon",
    "Anthropic",
    "OpenAI",
  ],
  limits: {
    dailyImportant: 8,
    aiGeneral: 5,
    civilEngineeringAi: 5,
    companyPerCompany: 3,
  },
};

const COMPANY_QUERY_ALIASES = {
  Google: ["Alphabet", "Google Cloud", "Gemini AI"],
  Tesla: ["Tesla", "Elon Musk Tesla"],
  NVIDIA: ["Nvidia", "NVIDIA AI"],
  Meta: ["Meta Platforms", "Meta AI"],
  Apple: ["Apple", "Apple iPhone"],
  Microsoft: ["Microsoft", "Microsoft Copilot"],
  Amazon: ["Amazon", "Amazon AWS"],
  Anthropic: ["Anthropic", "Anthropic Claude"],
  OpenAI: ["OpenAI", "OpenAI ChatGPT"],
};

const SOURCE_WEIGHTS = {
  Reuters: 14,
  "Associated Press": 13,
  AP: 13,
  Bloomberg: 12,
  "Financial Times": 12,
  "The Wall Street Journal": 12,
  BBC: 11,
  CNBC: 10,
  NPR: 10,
  "The New York Times": 10,
  "The Washington Post": 10,
  CNN: 9,
  Politico: 9,
  Axios: 9,
  "The Verge": 8,
  TechCrunch: 8,
  Wired: 8,
  Fortune: 8,
  "MIT Technology Review": 8,
};

const DAILY_FEEDS = [
  {
    name: "Global Affairs",
    url: buildSearchFeedUrl("geopolitics"),
    feedBoost: 28,
  },
  {
    name: "Politics",
    url: buildSearchFeedUrl("US politics"),
    feedBoost: 24,
  },
  {
    name: "Economy",
    url: buildSearchFeedUrl("global economy"),
    feedBoost: 24,
  },
  {
    name: "Markets",
    url: buildSearchFeedUrl("economy markets"),
    feedBoost: 20,
  },
];

const GENERAL_AI_FEEDS = [
  {
    name: "OpenAI",
    url: buildSearchFeedUrl("OpenAI"),
    feedBoost: 18,
  },
  {
    name: "Anthropic",
    url: buildSearchFeedUrl("Anthropic"),
    feedBoost: 22,
  },
  {
    name: "Gemini AI",
    url: buildSearchFeedUrl("Gemini AI"),
    feedBoost: 12,
  },
  {
    name: "AI Models",
    url: buildSearchFeedUrl("AI model release"),
    feedBoost: 8,
  },
];

const CIVIL_AI_FEEDS = [
  {
    name: "Civil AI",
    url: buildSearchFeedUrl("civil engineering AI"),
    feedBoost: 22,
  },
  {
    name: "Construction Tech",
    url: buildSearchFeedUrl("construction AI"),
    feedBoost: 18,
  },
  {
    name: "Infrastructure AI",
    url: buildSearchFeedUrl("infrastructure AI"),
    feedBoost: 16,
  },
];

let refreshPromise = null;

export async function getNewsData(options = {}) {
  const { forceRefresh = false, cacheStore } = options;
  const cached = cacheStore ? await cacheStore.read() : null;
  const cacheIsFresh =
    cached?.cacheExpiresAt &&
    new Date(cached.cacheExpiresAt).getTime() > Date.now();

  if (!forceRefresh && cacheIsFresh) {
    return {
      ...cached,
      stale: false,
      fromCache: true,
    };
  }

  if (refreshPromise) {
    try {
      return await refreshPromise;
    } catch (error) {
      if (cached) {
        return {
          ...cached,
          stale: true,
          fromCache: true,
          error: error.message,
        };
      }

      throw error;
    }
  }

  refreshPromise = refreshNewsData({ cacheStore });

  try {
    return await refreshPromise;
  } catch (error) {
    if (cached) {
      return {
        ...cached,
        stale: true,
        fromCache: true,
        error: error.message,
      };
    }

    throw error;
  } finally {
    refreshPromise = null;
  }
}

export async function refreshNewsData(options = {}) {
  const { cacheStore } = options;
  const config = loadConfig();

  const [dailyImportant, aiGeneral, civilEngineeringAi, companies] =
    await Promise.all([
      buildDailyImportantSection(config),
      buildAiGeneralSection(config),
      buildCivilEngineeringSection(config),
      buildCompanySection(config),
    ]);

  const fetchedAt = new Date().toISOString();
  const payload = {
    fetchedAt,
    cacheExpiresAt: new Date(Date.now() + CACHE_TTL_MS).toISOString(),
    stale: false,
    fromCache: false,
    refreshIntervalHours: 4,
    config: {
      companies: config.companies,
    },
    sections: {
      dailyImportant,
      aiGeneral,
      civilEngineeringAi,
      companies,
    },
  };

  if (cacheStore) {
    await cacheStore.write(payload);
  }

  return payload;
}

async function buildDailyImportantSection(config) {
  const items = await collectRankedItems(DAILY_FEEDS, {
    limit: config.limits.dailyImportant,
    weightSource: true,
    maxAgeHours: 36,
  });

  return {
    id: "daily-important",
    title: "Daily Essential Briefing",
    description:
      "The top global stories spanning geopolitics, public affairs, and market-moving developments.",
    items,
  };
}

async function buildAiGeneralSection(config) {
  const items = await collectRankedItems(GENERAL_AI_FEEDS, {
    limit: config.limits.aiGeneral,
    weightSource: true,
    maxAgeHours: 168,
    keywordBoosts: [
      "model",
      "launch",
      "release",
      "product",
      "agent",
      "funding",
      "CEO",
      "founder",
    ],
  });

  return {
    id: "ai-general",
    title: "General AI Watch",
    description:
      "The biggest model launches, product rollouts, and signal-setting moves from the wider AI market.",
    items,
  };
}

async function buildCivilEngineeringSection(config) {
  const items = await collectRankedItems(CIVIL_AI_FEEDS, {
    limit: config.limits.civilEngineeringAi,
    weightSource: true,
    maxAgeHours: 720,
    keywordBoosts: ["civil", "construction", "infrastructure", "AEC", "BIM"],
  });

  return {
    id: "civil-engineering-ai",
    title: "AI for Civil Engineering",
    description:
      "A focused stream covering AI use in design, construction, infrastructure, AEC workflows, and project delivery.",
    items,
  };
}

async function buildCompanySection(config) {
  const companies = config.companies.map((name) => ({
    name,
    queries: buildCompanyQueries(name),
  }));

  const companiesWithItems = await Promise.all(
    companies.map(async ({ name, queries }) => {
      const items = await collectRankedItems(
        queries.map((query, index) => ({
          name,
          url: buildSearchFeedUrl(query),
          feedBoost: index === 0 ? 20 : 14,
        })),
        {
          limit: config.limits.companyPerCompany,
          weightSource: true,
          maxAgeHours: 336,
          keywordBoosts: [
            "earnings",
            "revenue",
            "guidance",
            "acquisition",
            "partnership",
            "outlook",
            "quarter",
          ],
        },
      );

      return { name, items };
    }),
  );

  return {
    id: "tracked-companies",
    title: "Tracked Companies",
    description:
      "Company-specific headlines for your configured watchlist, including earnings, deals, launches, and outlook changes.",
    companies: companiesWithItems,
  };
}

async function collectRankedItems(feeds, options) {
  const settled = await Promise.allSettled(
    feeds.map(async (feed) => {
      const xml = await fetchFeed(feed.url);
      const items = parseRssItems(xml, feed);
      return items.map((item, index) => ({
        ...item,
        score: scoreItem(item, {
          rank: index,
          feedBoost: feed.feedBoost ?? 0,
          weightSource: options.weightSource,
          keywordBoosts: options.keywordBoosts ?? [],
        }),
      }));
    }),
  );

  const merged = settled
    .flatMap((result) => (result.status === "fulfilled" ? result.value : []))
    .filter((item) => isFreshEnough(item, options.maxAgeHours));

  return dedupeItems(merged)
    .sort((left, right) => right.score - left.score)
    .slice(0, options.limit);
}

function scoreItem(item, options) {
  const publishedAt = item.publishedAt ? new Date(item.publishedAt).getTime() : 0;
  const ageHours = publishedAt
    ? (Date.now() - publishedAt) / (60 * 60 * 1000)
    : 72;
  const recencyBoost = Math.max(0, 120 - ageHours);
  const rankBoost = Math.max(0, 12 - options.rank) * 4;
  const sourceBoost = options.weightSource
    ? findSourceWeight(item.source) * 3
    : 0;
  const keywordBoost = computeKeywordBoost(item, options.keywordBoosts);

  return (
    (options.feedBoost ?? 0) * 10 +
    recencyBoost +
    rankBoost +
    sourceBoost +
    keywordBoost
  );
}

function computeKeywordBoost(item, keywords) {
  if (!keywords.length) {
    return 0;
  }

  const text = `${item.title} ${item.source}`.toLowerCase();

  return keywords.reduce((total, keyword) => {
    return total + (text.includes(keyword.toLowerCase()) ? 8 : 0);
  }, 0);
}

function findSourceWeight(source = "") {
  if (!source) {
    return 0;
  }

  const direct = SOURCE_WEIGHTS[source];
  if (direct) {
    return direct;
  }

  const partialMatch = Object.entries(SOURCE_WEIGHTS).find(([name]) =>
    source.toLowerCase().includes(name.toLowerCase()),
  );

  return partialMatch ? partialMatch[1] : 0;
}

function isFreshEnough(item, maxAgeHours) {
  if (!item.publishedAt) {
    return true;
  }

  const ageHours =
    (Date.now() - new Date(item.publishedAt).getTime()) / (60 * 60 * 1000);

  return ageHours <= maxAgeHours;
}

function dedupeItems(items) {
  const seen = new Set();

  return items.filter((item) => {
    const key = normalizeText(`${item.title}|${item.source}`);

    if (seen.has(key)) {
      return false;
    }

    seen.add(key);
    return true;
  });
}

async function fetchFeed(url) {
  const response = await fetch(url, {
    headers: {
      "user-agent": "SignalDeckBot/1.0",
    },
    signal: AbortSignal.timeout(15000),
  });

  if (!response.ok) {
    throw new Error(`Feed request failed with ${response.status}`);
  }

  return response.text();
}

function parseRssItems(xml, feed) {
  const items = xml.match(/<item\b[\s\S]*?<\/item>/gi) ?? [];

  return items
    .map((itemXml) => {
      const title = decodeHtmlEntities(readTag(itemXml, "title"));
      const source = decodeHtmlEntities(
        readTag(itemXml, "source") || readTag(itemXml, "News:Source"),
      );
      const link = decodeHtmlEntities(readTag(itemXml, "link"));
      const rawDate = decodeHtmlEntities(readTag(itemXml, "pubDate"));
      const publishedAt = toIsoDate(rawDate);
      const cleanedTitle = cleanupTitle(title, source);

      if (!cleanedTitle || !link) {
        return null;
      }

      return {
        title: cleanedTitle,
        source,
        link,
        feed: feed.name,
        publishedAt,
      };
    })
    .filter(Boolean);
}

function cleanupTitle(title, source) {
  if (!source) {
    return title.trim();
  }

  const suffix = ` - ${source}`;
  if (title.endsWith(suffix)) {
    return title.slice(0, -suffix.length).trim();
  }

  return title.trim();
}

function readTag(xml, tagName) {
  const match = xml.match(
    new RegExp(`<${tagName}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tagName}>`, "i"),
  );

  return match?.[1]?.trim() ?? "";
}

function decodeHtmlEntities(value = "") {
  const decoded = value
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code) =>
      String.fromCodePoint(Number.parseInt(code, 16)),
    )
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");

  return repairMojibake(decoded);
}

function toIsoDate(value) {
  if (!value) {
    return null;
  }

  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function buildSearchFeedUrl(query) {
  const url = new URL("https://www.bing.com/news/search");
  url.searchParams.set("q", query);
  url.searchParams.set("format", "rss");
  return url.toString();
}

function buildCompanyQueries(companyName) {
  return COMPANY_QUERY_ALIASES[companyName] ?? [companyName];
}

function loadConfig() {
  return {
    companies: dedupeCompanies(
      Array.isArray(configuredNews.companies) && configuredNews.companies.length
        ? configuredNews.companies
        : DEFAULT_CONFIG.companies,
    ),
    limits: {
      ...DEFAULT_CONFIG.limits,
      ...(configuredNews.limits ?? {}),
    },
  };
}

function normalizeText(value) {
  return value.toLowerCase().replace(/\s+/g, " ").trim();
}

function dedupeCompanies(companies) {
  const seen = new Set();

  return companies.filter((company) => {
    const key = normalizeText(company);

    if (seen.has(key)) {
      return false;
    }

    seen.add(key);
    return true;
  });
}

function repairMojibake(value) {
  return value
    .replaceAll("\u00e2\u20ac\u2122", "\u2019")
    .replaceAll("\u00e2\u20ac\u02dc", "\u2018")
    .replaceAll("\u00e2\u20ac\u0153", "\u201c")
    .replaceAll("\u00e2\u20ac\u009d", "\u201d")
    .replaceAll("\u00e2\u20ac\u201c", "\u2013")
    .replaceAll("\u00e2\u20ac\u201d", "\u2014")
    .replaceAll("\u00e2\u20ac\u00a6", "\u2026");
}
