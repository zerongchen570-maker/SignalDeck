import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, "../..");
const CACHE_PATH = path.join(PROJECT_ROOT, "data", "news-cache.json");

export function createFileCacheStore() {
  return {
    async read() {
      try {
        const raw = await readFile(CACHE_PATH, "utf8");
        return JSON.parse(raw);
      } catch {
        return null;
      }
    },
    async write(payload) {
      await mkdir(path.dirname(CACHE_PATH), { recursive: true });
      await writeFile(CACHE_PATH, `${JSON.stringify(payload, null, 2)}\n`, "utf8");
    },
  };
}
