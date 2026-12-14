/* ============================================================================
   DOKKAEBI TRAVEL GIS — SERVICE WORKER (PWA OFFLINE + LIVE API)
   ============================================================================ */
const CACHE_NAME = "dokkaebi-gis-v10-1";
const CORE_ASSETS = [
  "/",
  "/index.html",
  "/app.css",
  "/mobile.css",
  "/app.js",
  "/mobile.js",
  "/views_admin.js",
  "/views_crm_cat.js",
  "/views_itin_map_stats.js",
  "/gis_workbench.js",
  "/manifest.webmanifest",
  "/assets/leaflet/leaflet.css",
  "/assets/leaflet/leaflet.js",
  "/assets/logo.png",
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

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (!req || req.method !== "GET") return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Network-first for live API calls (never return stale API cache)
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

  // Cache-first for static assets, CSS, JS, tiles, and app shell
  const isStatic =
    url.pathname.startsWith("/assets/") ||
    url.pathname.startsWith("/tiles/") ||
    /\.(css|js|png|jpg|jpeg|ico|svg|webmanifest|woff2?)$/i.test(url.pathname);

  if (isStatic || req.mode === "navigate") {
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
          .catch(() => {
            if (req.mode === "navigate") return caches.match("/index.html");
            return new Response("", { status: 504 });
          });
      })
    );
  }
});
