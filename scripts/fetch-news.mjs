import { createFileCacheStore } from "../src/cache/file-cache-store.mjs";
import { refreshNewsData } from "../src/news-service.mjs";

const data = await refreshNewsData({
  cacheStore: createFileCacheStore(),
});

const dailyCount = data.sections.dailyImportant.items.length;
const aiCount = data.sections.aiGeneral.items.length;
const civilCount = data.sections.civilEngineeringAi.items.length;
const companyCount = data.sections.companies.companies.reduce(
  (total, company) => total + company.items.length,
  0,
);

console.log(`News cache refreshed at ${data.fetchedAt}`);
console.log(`Daily essential: ${dailyCount}`);
console.log(`General AI: ${aiCount}`);
console.log(`Civil engineering AI: ${civilCount}`);
console.log(`Tracked company stories: ${companyCount}`);
