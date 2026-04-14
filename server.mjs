import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createFileCacheStore } from "./src/cache/file-cache-store.mjs";
import { getNewsData } from "./src/news-service.mjs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PUBLIC_DIR = path.join(__dirname, "public");
const PORT = Number.parseInt(process.env.PORT ?? "3000", 10);

const MIME_TYPES = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
};

const cacheStore = createFileCacheStore();

const server = createServer(async (request, response) => {
  try {
    const url = new URL(request.url, `http://${request.headers.host}`);

    if (url.pathname === "/api/news") {
      const payload = await getNewsData({
        forceRefresh: url.searchParams.get("force") === "1",
        cacheStore,
      });

      response.writeHead(200, {
        "content-type": "application/json; charset=utf-8",
        "cache-control": "no-store",
      });
      response.end(`${JSON.stringify(payload, null, 2)}\n`);
      return;
    }

    const filePath =
      url.pathname === "/"
        ? path.join(PUBLIC_DIR, "index.html")
        : path.join(PUBLIC_DIR, url.pathname.slice(1));

    const safePath = path.normalize(filePath);
    if (!safePath.startsWith(PUBLIC_DIR)) {
      sendNotFound(response);
      return;
    }

    const file = await readFile(safePath);
    const extension = path.extname(safePath);
    const contentType = MIME_TYPES[extension] ?? "application/octet-stream";

    response.writeHead(200, { "content-type": contentType });
    response.end(file);
  } catch (error) {
    if (error?.code === "ENOENT") {
      sendNotFound(response);
      return;
    }

    response.writeHead(500, {
      "content-type": "application/json; charset=utf-8",
    });
    response.end(
      `${JSON.stringify(
        { error: "Server error", detail: error.message },
        null,
        2,
      )}\n`,
    );
  }
});

server.listen(PORT, () => {
  console.log(`News board running at http://localhost:${PORT}`);
});

function sendNotFound(response) {
  response.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
  response.end("Not found");
}
