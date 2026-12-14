import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import handler from "./index.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const PUB_DIR = path.join(ROOT, "public");
const ASSETS_DIR = path.join(ROOT, "assets");

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".ico": "image/x-icon",
  ".svg": "image/svg+xml",
};

const port = parseInt(process.env.PORT || "3080", 10);
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://127.0.0.1:${port}`);
  const p = url.pathname;
  if (p.startsWith("/api/")) return handler(req, res);

  let target;
  if (p.startsWith("/assets/")) {
    target = path.join(ASSETS_DIR, decodeURIComponent(p.slice("/assets/".length)));
  } else {
    const rel = p === "/" ? "index.html" : decodeURIComponent(p.replace(/^\/+/, ""));
    target = path.join(PUB_DIR, rel);
    if (!fs.existsSync(target) || fs.statSync(target).isDirectory()) target = path.join(PUB_DIR, "index.html");
  }
  if (!fs.existsSync(target)) {
    res.writeHead(404);
    return res.end("Not found");
  }
  const ext = path.extname(target).toLowerCase();
  res.writeHead(200, { "Content-Type": MIME[ext] || "application/octet-stream", "Cache-Control": "no-store" });
  fs.createReadStream(target).pipe(res);
});

server.listen(port, "127.0.0.1", () => {
  console.log(`URL=http://127.0.0.1:${port}/`);
});
