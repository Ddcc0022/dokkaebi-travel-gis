/* ============================================================================
   DOKKAEBI TRAVEL GIS — SERVICE WORKER (NETWORK-FIRST SHELL + CACHE-FIRST TILES)
   ============================================================================ */
const CACHE_NAME = "dokkaebi-gis-v11-9";
const CORE_ASSETS = [
  "/",
  "/index.html",
  "/app.css",
  "/mobile.css",
  "/pdf_export.js",
  "/smart_engine.js",
  "/app.js",
  "/mobile.js",
  "/chatbot_ai.js",
  "/views_admin.js",
  "/views_crm_cat.js",
  "/views_itin_map_stats.js",
  "/gis_workbench.js",
  "/manifest.webmanifest",
  "/assets/ol/ol.css",
  "/assets/ol/ol.js",
  "/assets/logo.png",
  "/assets/icon-192.png",
  "/assets/icon-512.png",
  "/assets/apple-touch-icon.png",
  "/assets/dokkaebi.ico"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      await Promise.allSettled(
        CORE_ASSETS.map((url) =>
          fetch(url, { cache: "no-cache" }).then((resp) => {
            if (resp && resp.ok) return cache.put(url, resp);
            return null;
          })
        )
      );
    }).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

async function networkFirstWithTimeout(req, timeoutMs = 2500) {
  const cache = await caches.open(CACHE_NAME);
  try {
    const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
    const resp = await fetch(req, ctrl ? { signal: ctrl.signal, cache: "no-cache" } : { cache: "no-cache" });
    if (timer) clearTimeout(timer);
    if (resp && resp.ok) {
      cache.put(req, resp.clone()).catch(() => {});
      return resp;
    }
  } catch {}
  const cached = await cache.match(req);
  if (cached) return cached;
  if (req.mode === "navigate") {
    const shell = await cache.match("/index.html");
    if (shell) return shell;
  }
  return new Response("", { status: 504 });
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (!req || req.method !== "GET") return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Live API: always hit network directly
  if (url.pathname.startsWith("/api/")) {
    event.respondWith(
      fetch(req).catch(() =>
        new Response(
          JSON.stringify({ ok: false, error: "Đang ngoại tuyến hoặc không thể kết nối máy chủ." }),
          { status: 503, headers: { "Content-Type": "application/json; charset=utf-8" } }
        )
      )
    );
    return;
  }

  // Heavy immutable assets (map tiles, OL vendor libs, icons): Cache-First (0 ms)
  if (
    url.pathname.startsWith("/assets/") ||
    url.pathname.startsWith("/tiles/") ||
    /\.(png|jpg|jpeg|ico|svg|woff2?)$/i.test(url.pathname)
  ) {
    event.respondWith(
      caches.match(req).then((cached) => {
        if (cached) return cached;
        return fetch(req)
          .then((resp) => {
            if (resp && resp.ok) {
              const copy = resp.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
            }
            return resp;
          })
          .catch(() => new Response("", { status: 504 }));
      })
    );
    return;
  }

  // HTML / JS / CSS app shell: Network-First so bugfixes apply immediately on reload
  if (req.mode === "navigate" || /\.(html|js|css|webmanifest)$/i.test(url.pathname) || url.pathname === "/") {
    event.respondWith(networkFirstWithTimeout(req, 2500));
  }
});
