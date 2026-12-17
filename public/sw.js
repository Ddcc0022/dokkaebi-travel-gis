/* ============================================================================
   DOKKAEBI TRAVEL GIS — SERVICE WORKER (NETWORK-FIRST SHELL + CACHE-FIRST TILES)
   ============================================================================ */
const CACHE_NAME = "dokkaebi-gis-v12-1";
const CORE_ASSETS = [
  "/",
  "/index.html",
  "/app.css?v=121",
  "/mobile.css?v=121",
  "/pdf_export.js?v=121",
  "/smart_engine.js?v=121",
  "/app.js?v=121",
  "/mobile.js?v=121",
  "/chatbot_ai.js?v=121",
  "/views_admin.js?v=121",
  "/views_crm_cat.js?v=121",
  "/views_itin_map_stats.js?v=121",
  "/gis_workbench.js?v=121",
  "/manifest.webmanifest?v=121",
  "/assets/ol/ol.css",
  "/assets/ol/ol.js",
  "/assets/logo.png?v=120",
  "/assets/icon-192.png?v=120",
  "/assets/icon-512.png?v=120",
  "/assets/apple-touch-icon.png?v=120",
  "/assets/dokkaebi.ico?v=120"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then(async (cache) => {
        await Promise.allSettled(
          CORE_ASSETS.map((url) =>
            fetch(url, { cache: "reload" }).then((resp) => {
              if (resp && resp.ok) return cache.put(url, resp);
              return null;
            })
          )
        );
      })
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
      .then(async () => {
        const list = await self.clients.matchAll({ type: "window" });
        for (const c of list) {
          c.postMessage({ type: "DKT_SW_UPDATED", version: CACHE_NAME });
        }
      })
  );
});

self.addEventListener("message", (event) => {
  if (event?.data?.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

async function networkFirstWithTimeout(req, timeoutMs = 8000) {
  const cache = await caches.open(CACHE_NAME);
  try {
    const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
    const resp = await fetch(req, ctrl ? { signal: ctrl.signal, cache: "reload" } : { cache: "reload" });
    if (timer) clearTimeout(timer);
    if (resp && resp.ok) {
      cache.put(req, resp.clone()).catch(() => {});
      return resp;
    }
  } catch {}
  const cached = await cache.match(req) || await cache.match(new URL(req.url).pathname);
  if (cached) return cached;
  if (req.mode === "navigate") {
    const shell = await cache.match("/index.html") || await cache.match("/");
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

  // Heavy map vendor libs & offline map tiles: Cache-First (0 ms)
  if (url.pathname.startsWith("/assets/ol/") || url.pathname.startsWith("/assets/tiles") || url.pathname.startsWith("/tiles/")) {
    event.respondWith(
      caches.open(CACHE_NAME).then((cache) =>
        cache.match(req).then((cached) => {
          if (cached) return cached;
          return fetch(req)
            .then((resp) => {
              if (resp && resp.ok) cache.put(req, resp.clone()).catch(() => {});
              return resp;
            })
            .catch(() => new Response("", { status: 504 }));
        })
      )
    );
    return;
  }

  // App shell, HTML, JS, CSS, manifest, and brand icons: Network-First so updates apply immediately
  if (
    req.mode === "navigate" ||
    url.pathname === "/" ||
    /\.(html|js|css|webmanifest|png|jpg|jpeg|ico|svg)$/i.test(url.pathname)
  ) {
    event.respondWith(networkFirstWithTimeout(req, 8000));
  }
});
