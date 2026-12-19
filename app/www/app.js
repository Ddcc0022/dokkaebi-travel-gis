/* ============================================================================
   DOKKAEBI TRAVEL — CORE APP, SVG ICON SYSTEM, SHELL & MARITIME DASHBOARDS
   ============================================================================ */
const state = {
  session: null,
  lookups: null,
  view: "login",
  viewArg: null,
  currentMap: null,
  modalMap: null,
  draftItinerary: null,
  sidebarCollapsed: (() => {
    try { return localStorage.getItem("ntms_sidebar_collapsed") === "1"; } catch { return false; }
  })(),
  gisLayersCache: null,
  _swr: new Map(),
  _inflight: new Map()
};

const CLOUD_API_ORIGIN = "https://dokkaebi-travel-gis.vercel.app";

function isCapacitorShell() {
  try {
    if (window.Capacitor && typeof window.Capacitor.isNativePlatform === "function" && window.Capacitor.isNativePlatform()) return true;
    if (location.protocol === "capacitor:" || location.protocol === "file:") return true;
    if (location.hostname === "localhost" && !location.port) return true;
  } catch {}
  return false;
}

function getApiBase() {
  try {
    const custom = localStorage.getItem("dkt_api_base");
    if (custom) return custom.replace(/\/+$/, "");
  } catch {}
  return isCapacitorShell() ? CLOUD_API_ORIGIN : "";
}
window.getApiBase = getApiBase;

function getAuthToken() {
  try { return localStorage.getItem("dkt_auth_token") || ""; } catch { return ""; }
}

function setAuthToken(tok) {
  try {
    if (tok) localStorage.setItem("dkt_auth_token", tok);
    else localStorage.removeItem("dkt_auth_token");
  } catch {}
}

function resolveApiUrl(url) {
  if (/^https?:\/\//i.test(url)) return url;
  const base = getApiBase();
  return base ? `${base}${url}` : url;
}

function getSwrScopeKey() {
  const s = state.session || {};
  return `dkt_swr_v2:${s.role || "anon"}:${s.maNV || s.maKH || s.username || "guest"}`;
}

function loadSwrFromStorage() {
  try {
    const raw = localStorage.getItem(getSwrScopeKey());
    if (!raw) return;
    const obj = JSON.parse(raw);
    if (!obj || typeof obj !== "object") return;
    const now = Date.now();
    for (const [k, v] of Object.entries(obj)) {
      if (v && (now - Number(v.ts || 0) < 1800000)) {
        state._swr.set(k, v);
      }
    }
  } catch {}
}

let _swrSaveTimer = null;
function scheduleSaveSwrToStorage() {
  if (_swrSaveTimer) return;
  _swrSaveTimer = setTimeout(() => {
    _swrSaveTimer = null;
    try {
      const out = {};
      const now = Date.now();
      for (const [k, v] of state._swr.entries()) {
        if (v && (now - Number(v.ts || 0) < 1800000)) {
          out[k] = v;
        }
      }
      const json = JSON.stringify(out);
      if (json.length < 1_500_000) localStorage.setItem(getSwrScopeKey(), json);
    } catch {}
  }, 150);
}

function clearSwrCache() {
  state._swr.clear();
  state._inflight?.clear();
  try { sessionStorage.removeItem("dkt_lookups_swr"); } catch {}
  try { localStorage.removeItem("dkt_lookups_v11"); } catch {}
  try { localStorage.removeItem(getSwrScopeKey()); } catch {}
}

function invalidateSwrForWrite(url) {
  const u = String(url || "");
  if (u.includes("/gis/live-location") || u.includes("/gis/routes-batch") || u.includes("/gis/route") || u.includes("/gis/measure") || u.includes("/gis/buffer") || u.includes("/ai/chat")) return;
  if (u.startsWith("/api/login") || u.startsWith("/api/logout") || u.startsWith("/api/guest") || u.startsWith("/api/register")) {
    state.gisLayersCache = null;
    clearSwrCache();
    return;
  }
  const dropPrefixes = [];
  if (u.includes("/itinerar")) {
    dropPrefixes.push("/api/itineraries", "/api/dashboard", "/api/map/LT:", "/api/map/KH:", "/api/stats");
  } else if (u.includes("/customer")) {
    dropPrefixes.push("/api/customers", "/api/lookups", "/api/dashboard", "/api/stats", "/api/map/KH:");
  } else if (u.includes("/destination")) {
    state.gisLayersCache = null;
    dropPrefixes.push("/api/destinations", "/api/lookups", "/api/gis/layers", "/api/map/", "/api/dashboard", "/api/stats");
  } else if (u.includes("/catalog") || u.includes("/account") || u.includes("/backup")) {
    state.gisLayersCache = null;
    clearSwrCache();
    return;
  } else {
    state.gisLayersCache = null;
    clearSwrCache();
    return;
  }
  for (const k of Array.from(state._swr.keys())) {
    if (dropPrefixes.some(p => k.startsWith(p))) state._swr.delete(k);
  }
  scheduleSaveSwrToStorage();
}

function prewarmCoreCache() {
  const s = state.session || {};
  if (!(s.loggedIn || s.isLoggedIn || s.role)) return;
  setTimeout(() => {
    Promise.allSettled([
      api("GET", "/api/gis/layers"),
      api("GET", "/api/dashboard"),
      ...(s.isGuest ? [] : [api("GET", "/api/itineraries")])
    ]).catch(() => {});
  }, 60);
}
window.prewarmCoreCache = prewarmCoreCache;

const viewsRegistry = {};

function registerView(name, fn) {
  viewsRegistry[name] = fn;
}

function invalidateGisCache() {
  state.gisLayersCache = null;
  clearSwrCache();
}
window.invalidateGisCache = invalidateGisCache;

// ============================================================================
// CRISP INLINE 2PX-STROKE SVG ICON LIBRARY (100% OFFLINE)
// ============================================================================
const ICO_PATHS = {
  home: `<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V20h14V9.5"/><path d="M9 20v-6h6v6"/>`,
  map: `<polygon points="3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21"/><line x1="9" y1="3" x2="9" y2="18"/><line x1="15" y1="6" x2="15" y2="21"/>`,
  pin: `<path d="M12 21s-6-5.4-6-11a6 6 0 1 1 12 0c0 5.6-6 11-6 11z"/><circle cx="12" cy="10" r="2.2"/>`,
  compass: `<circle cx="12" cy="12" r="9"/><polygon points="15.5 8.5 13.5 13.5 8.5 15.5 10.5 10.5 15.5 8.5"/>`,
  route: `<circle cx="6" cy="19" r="2.5"/><circle cx="18" cy="5" r="2.5"/><path d="M8.5 19H14a4 4 0 0 0 0-8H10a4 4 0 0 1 0-8h5.5"/>`,
  users: `<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="3.5"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a3.5 3.5 0 0 1 0 6.75"/>`,
  user: `<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="3.5"/>`,
  briefcase: `<rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 7V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2"/><line x1="2" y1="13" x2="22" y2="13"/>`,
  layers: `<polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 12 12 17 22 12"/><polyline points="2 17 12 22 22 17"/>`,
  chart: `<line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/><line x1="2" y1="20" x2="22" y2="20"/>`,
  printer: `<polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/>`,
  shield: `<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/>`,
  database: `<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 1.66 3.58 3 8 3s8-1.34 8-3V5"/><path d="M4 12c0 1.66 3.58 3 8 3s8-1.34 8-3"/>`,
  help: `<circle cx="12" cy="12" r="9.5"/><path d="M9.5 9a2.5 2.5 0 0 1 4.8.8c0 1.7-2.3 2.2-2.3 3.7"/><line x1="12" y1="17.2" x2="12.01" y2="17.2"/>`,
  logout: `<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/>`,
  login: `<path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"/><polyline points="10 17 15 12 10 7"/><line x1="15" y1="12" x2="3" y2="12"/>`,
  key: `<circle cx="7.5" cy="15.5" r="4.5"/><path d="m21 2-9.6 9.6"/><path d="m15.5 7.5 3 3L22 7l-3-3"/>`,
  search: `<circle cx="11" cy="11" r="7.5"/><line x1="21" y1="21" x2="16.4" y2="16.4"/>`,
  plus: `<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>`,
  save: `<path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/>`,
  trash: `<polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>`,
  edit: `<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>`,
  check: `<polyline points="20 6 9 17 4 12"/>`,
  x: `<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>`,
  alert: `<path d="m10.3 3.9-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.7-3.1l-8-14a2 2 0 0 0-3.4 0Z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>`,
  download: `<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>`,
  upload: `<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/>`,
  sliders: `<line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="2" y1="14" x2="6" y2="14"/><line x1="10" y1="8" x2="14" y2="8"/><line x1="18" y1="16" x2="22" y2="16"/>`,
  ruler: `<path d="M21.3 8.7 8.7 21.3a2 2 0 0 1-2.8 0l-3.2-3.2a2 2 0 0 1 0-2.8L15.3 2.7a2 2 0 0 1 2.8 0l3.2 3.2a2 2 0 0 1 0 2.8z"/><line x1="7.5" y1="10.5" x2="10" y2="13"/><line x1="10.5" y1="7.5" x2="12.5" y2="9.5"/><line x1="13.5" y1="4.5" x2="16" y2="7"/>`,
  polygon: `<polygon points="12 3 21 8.5 18 19 6 19 3 8.5"/>`,
  target: `<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1"/>`,
  flame: `<path d="M12 22c4.4 0 7-3 7-7 0-3.3-2.2-6-4-8-.3 2-1.5 3-3 3 0-3.5-2-6-4-7.5C6.5 6.5 5 9.5 5 14c0 4.5 2.8 8 7 8z"/>`,
  eye: `<path d="M2 12s3.8-7 10-7 10 7 10 7-3.8 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>`,
  eyeOff: `<path d="M17.9 17.9A10.1 10.1 0 0 1 12 19c-6.2 0-10-7-10-7a18.5 18.5 0 0 1 5.1-5.9"/><path d="M9.9 4.2A9.1 9.1 0 0 1 12 4c6.2 0 10 7 10 7a18.5 18.5 0 0 1-2.2 3.2"/><line x1="2" y1="2" x2="22" y2="22"/>`,
  menu: `<line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/>`,
  chevronLeft: `<polyline points="15 18 9 12 15 6"/>`,
  chevronRight: `<polyline points="9 18 15 12 9 6"/>`,
  calendar: `<rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>`,
  clock: `<circle cx="12" cy="12" r="9.5"/><polyline points="12 6.5 12 12 15.5 14"/>`,
  wallet: `<path d="M21 12V7H5a2 2 0 0 1 0-4h14v4"/><path d="M3 5v14a2 2 0 0 0 2 2h16v-5"/><path d="M18 12a2 2 0 0 0 0 4h4v-4Z"/>`,
  sparkles: `<path d="m12 3 1.8 4.8L18.5 9l-4.7 1.2L12 15l-1.8-4.8L5.5 9l4.7-1.2Z"/><path d="m19 15 .9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9Z"/>`,
  refresh: `<polyline points="23 4 23 10 17 10"/><path d="M20.5 15a8.5 8.5 0 1 1-2.2-8.7L23 10"/>`,
  external: `<path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/>`,
  power: `<path d="M18.4 6.6a9 9 0 1 1-12.8 0"/><line x1="12" y1="2" x2="12" y2="12"/>`,
  tag: `<path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L2 12V2h10l8.6 8.6a2 2 0 0 1 0 2.8z"/><circle cx="7" cy="7" r="1.5"/>`,
  award: `<circle cx="12" cy="8.5" r="5.5"/><polyline points="8.5 13.5 7 22 12 19 17 22 15.5 13.5"/>`,
  ship: `<path d="M2 20c2 1 4 1 6 0s4-1 6 0 4 1 6 0"/><path d="M4 17l-1.5-5h19L20 17"/><path d="M6 12V6h12v6"/><path d="M12 6V3"/>`,
  car: `<path d="M5 17H3v-5l2-5h14l2 5v5h-2"/><circle cx="7.5" cy="17" r="2"/><circle cx="16.5" cy="17" r="2"/><line x1="9.5" y1="17" x2="14.5" y2="17"/>`
};

window.ico = function ico(name, size = 18) {
  const path = ICO_PATHS[name] || ICO_PATHS.pin;
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`;
};

// ============================================================================
// CORE HELPERS & API CLIENT
// ============================================================================
async function api(method, url, body) {
  const m = String(method || "GET").toUpperCase();
  const isRead = m === "GET";
  if (!isRead) invalidateSwrForWrite(url);

  const headers = {};
  const tok = getAuthToken();
  if (tok) headers["X-Dkt-Token"] = tok;

  const opts = { method: m, headers, credentials: "include" };
  if (body !== undefined) {
    headers["Content-Type"] = "application/json; charset=utf-8";
    opts.body = JSON.stringify(body);
  }

  const targetUrl = resolveApiUrl(url);
  const canCache = isRead && !url.startsWith("/api/session") && !url.startsWith("/api/me") && !url.includes("/gis/live") && !url.includes("/gis/route");
  const timeoutMs = (url.startsWith("/api/ai/") || url.startsWith("/api/backup") || url.startsWith("/api/restore")) ? 28000 : 12000;
  const fetchFresh = async () => {
    const maxAttempts = isRead ? 2 : 1;
    let lastErr = null;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
      const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
      try {
        const resp = await fetch(targetUrl, ctrl ? { ...opts, signal: ctrl.signal } : opts);
        if (isRead && attempt < maxAttempts && (resp.status === 502 || resp.status === 503 || resp.status === 504)) {
          await new Promise(r => setTimeout(r, 220));
          continue;
        }
        const data = await resp.json();
        if (!resp.ok || !data.ok) {
          if (resp.status === 401 && url !== "/api/login") setAuthToken("");
          throw new Error(data.error || ("Lỗi kết nối " + resp.status));
        }
        const resTok = data.token || data.user?.token || data.data?.token;
        if (resTok) setAuthToken(resTok);
        if (url === "/api/logout") setAuthToken("");
        if (canCache) {
          state._swr.set(url, { ts: Date.now(), data: data.data });
          if (url === "/api/lookups") {
            try { localStorage.setItem("dkt_lookups_v11", JSON.stringify({ ts: Date.now(), data: data.data })); } catch {}
          }
          scheduleSaveSwrToStorage();
        }
        return data.data;
      } catch (err) {
        lastErr = err;
        const isTransient = err?.name === "AbortError" || err instanceof TypeError;
        if (isRead && attempt < maxAttempts && isTransient) {
          await new Promise(r => setTimeout(r, 220));
          continue;
        }
        if (err?.name === "AbortError") {
          throw new Error("Kết nối máy chủ quá thời gian chờ, vui lòng thử lại.");
        }
        throw err;
      } finally {
        if (timer) clearTimeout(timer);
      }
    }
    throw lastErr || new Error("Lỗi kết nối máy chủ.");
  };

  if (canCache) {
    if (state._swr.size === 0) loadSwrFromStorage();
    const cached = state._swr.get(url);
    const age = cached ? (Date.now() - cached.ts) : Infinity;
    if (cached && age < 45000) return cached.data;
    if (cached && age < 1800000) {
      if (!state._inflight.has(url)) {
        const bg = fetchFresh().catch(() => {}).finally(() => state._inflight.delete(url));
        state._inflight.set(url, bg);
      }
      return cached.data;
    }
  }

  if (isRead) {
    if (state._inflight.has(url)) return await state._inflight.get(url);
    const p = fetchFresh().finally(() => state._inflight.delete(url));
    state._inflight.set(url, p);
    return await p;
  }

  return await fetchFresh();
}

window.debounceFn = function debounceFn(fn, waitMs = 180) {
  let t = null;
  return (...args) => {
    if (t) clearTimeout(t);
    t = setTimeout(() => { t = null; fn(...args); }, waitMs);
  };
};

function esc(s) {
  if (s === null || s === undefined) return "";
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function fmtMoney(v) {
  const n = Number(v || 0);
  return n.toLocaleString("vi-VN") + " đ";
}

function fmtGiaVe(v) {
  const n = Number(v || 0);
  if (!Number.isFinite(n) || n <= 0) return "Miễn phí";
  return n.toLocaleString("vi-VN") + " đ";
}
window.fmtGiaVe = fmtGiaVe;

function timeToMinutes(hhmm) {
  if (!hhmm || typeof hhmm !== "string") return null;
  const m = hhmm.trim().match(/^(\d{1,2}):(\d{2})/);
  if (!m) return null;
  return Number(m[1]) * 60 + Number(m[2]);
}

function calcSoGioMoCua(gioMo, gioDong) {
  const m1 = timeToMinutes(gioMo);
  const m2 = timeToMinutes(gioDong);
  if (m1 === null || m2 === null || m2 <= m1) return 0;
  const hrs = (m2 - m1) / 60;
  return Number.isInteger(hrs) ? hrs : Number(hrs.toFixed(1));
}
window.calcSoGioMoCua = calcSoGioMoCua;

function calcTuoi(ngaySinh) {
  if (!ngaySinh) return null;
  const m = String(ngaySinh).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return null;
  const birthYear = Number(m[1]);
  const birthMmdd = m[2] + m[3];
  const now = new Date();
  const nowMmdd = String(now.getMonth() + 1).padStart(2, "0") + String(now.getDate()).padStart(2, "0");
  return Math.max(0, now.getFullYear() - birthYear - (nowMmdd < birthMmdd ? 1 : 0));
}
window.calcTuoi = calcTuoi;

function calcSoNgay(ngayBD, ngayKT) {
  if (!ngayBD || !ngayKT) return 1;
  const d1 = new Date(String(ngayBD).slice(0, 10) + "T00:00:00");
  const d2 = new Date(String(ngayKT).slice(0, 10) + "T00:00:00");
  if (Number.isNaN(d1.getTime()) || Number.isNaN(d2.getTime())) return 1;
  return Math.max(1, Math.round((d2 - d1) / 86400000) + 1);
}
window.calcSoNgay = calcSoNgay;

function calcHaversineKm(lat1, lon1, lat2, lon2) {
  const a1 = Number(lat1), o1 = Number(lon1), a2 = Number(lat2), o2 = Number(lon2);
  if (![a1, o1, a2, o2].every(Number.isFinite)) return 0;
  const toR = x => x * Math.PI / 180;
  const dLat = toR(a2 - a1);
  const dLon = toR(o2 - o1);
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(toR(a1)) * Math.cos(toR(a2)) * Math.sin(dLon / 2) ** 2;
  return Number((6371 * 2 * Math.atan2(Math.sqrt(s), Math.sqrt(Math.max(1e-12, 1 - s)))).toFixed(2));
}
window.calcHaversineKm = calcHaversineKm;

function fmtDateVn(s) {
  if (!s) return "";
  const m = String(s).match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : String(s);
}

function fmtDateTimeVn(s) {
  if (!s) return "";
  const m = String(s).match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/);
  return m ? `${m[3]}/${m[2]}/${m[1]} ${m[4]}:${m[5]}` : fmtDateVn(s);
}

// ============================================================================
// WKT GEOMETRY & TIME HELPERS (11-TABLE ERD: ShapeDDDV / ShapeDVDK / ShapeXP)
// ============================================================================
function parseWktPoint(wkt) {
  if (!wkt || typeof wkt !== "string") return null;
  const m = wkt.trim().match(/POINT\s*\(\s*([-+]?\d+(?:\.\d+)?)\s+([-+]?\d+(?:\.\d+)?)\s*\)/i);
  if (!m) return null;
  const lon = Number(m[1]);
  const lat = Number(m[2]);
  if (!Number.isFinite(lon) || !Number.isFinite(lat)) return null;
  return { lat, lng: lon, lon };
}
window.parseWktPoint = parseWktPoint;

function formatWktPoint(lon, lat) {
  const x = Number(lon);
  const y = Number(lat);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return "";
  return `POINT(${x.toFixed(4)} ${y.toFixed(4)})`;
}
window.formatWktPoint = formatWktPoint;

function extractPointLatLng(obj, shapeKey = "ShapeDDDV") {
  if (!obj) return null;
  const rawShape = obj[shapeKey] || obj[shapeKey[0].toLowerCase() + shapeKey.slice(1)] || obj.ShapeDDDV || obj.ShapeDVDK || "";
  const fromWkt = parseWktPoint(rawShape);
  if (fromWkt) return fromWkt;
  const lat = Number(obj.ViDo ?? obj.viDo ?? obj.lat);
  const lng = Number(obj.KinhDo ?? obj.kinhDo ?? obj.lng ?? obj.lon);
  if (Number.isFinite(lat) && Number.isFinite(lng) && (lat !== 0 || lng !== 0)) {
    return { lat, lng, lon: lng };
  }
  return null;
}
window.extractPointLatLng = extractPointLatLng;

function parseWktPolygonRing(wkt) {
  if (!wkt || typeof wkt !== "string") return [];
  const m = wkt.match(/POLYGON\s*\(\(([^)]+)\)\)/i);
  if (!m) return [];
  return m[1].split(",").map(pair => {
    const nums = pair.trim().split(/\s+/).map(Number);
    if (nums.length < 2 || !Number.isFinite(nums[0]) || !Number.isFinite(nums[1])) return null;
    return [nums[1], nums[0]]; // [lat, lng]
  }).filter(Boolean);
}
window.parseWktPolygonRing = parseWktPolygonRing;

function computePolygonMetrics(wkt) {
  const ring = parseWktPolygonRing(wkt);
  if (ring.length < 3) return null;
  const isClosed = ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1];
  const pts = isClosed && ring.length > 3 ? ring.slice(0, -1) : ring;
  let sumLat = 0, sumLng = 0;
  for (const p of pts) { sumLat += p[0]; sumLng += p[1]; }
  const centroidLat = sumLat / pts.length;
  const centroidLng = sumLng / pts.length;

  const cosLat = Math.cos(centroidLat * Math.PI / 180);
  const kmPerDegLat = 111.132;
  const kmPerDegLng = 111.320 * cosLat;
  let area = 0;
  for (let i = 0; i < ring.length; i++) {
    const j = (i + 1) % ring.length;
    const x1 = ring[i][1] * kmPerDegLng;
    const y1 = ring[i][0] * kmPerDegLat;
    const x2 = ring[j][1] * kmPerDegLng;
    const y2 = ring[j][0] * kmPerDegLat;
    area += (x1 * y2 - x2 * y1);
  }
  return {
    areaKm2: Number((Math.abs(area) / 2).toFixed(2)),
    centroidLat: Number(centroidLat.toFixed(4)),
    centroidLng: Number(centroidLng.toFixed(4)),
    vertices: pts.length
  };
}
window.computePolygonMetrics = computePolygonMetrics;

function buildDefaultPolygonWkt(lon, lat, delta = 0.006) {
  const x = Number(lon), y = Number(lat);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return "";
  const pts = [
    [x - delta, y - delta],
    [x + delta, y - delta],
    [x + delta, y + delta],
    [x - delta, y + delta],
    [x - delta, y - delta]
  ];
  return `POLYGON((${pts.map(([px, py]) => `${px.toFixed(4)} ${py.toFixed(4)}`).join(", ")}))`;
}
window.buildDefaultPolygonWkt = buildDefaultPolygonWkt;

function addMinutesToTime(hhmm, mins) {
  if (!hhmm || typeof hhmm !== "string") return "";
  const m = hhmm.trim().match(/^(\d{1,2}):(\d{2})/);
  if (!m) return "";
  const total = Number(m[1]) * 60 + Number(m[2]) + Number(mins || 0);
  const h = Math.floor(((total % 1440) + 1440) % 1440 / 60);
  const mm = ((total % 60) + 60) % 60;
  return `${String(h).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
}
window.addMinutesToTime = addMinutesToTime;

function computeDynamicStopStatus(gioDen, ngayThamQuan) {
  if (!gioDen || !String(gioDen).trim()) return "Chờ tối ưu";
  if (ngayThamQuan) {
    const today = new Date().toISOString().slice(0, 10);
    if (String(ngayThamQuan).slice(0, 10) < today) return "Đã tham quan";
  }
  return "Chưa đi";
}
window.computeDynamicStopStatus = computeDynamicStopStatus;

function deriveStopV9(stop, ddLookupMap = null, dvLookupMap = null) {
  const s = stop || {};
  const dd = ddLookupMap ? (ddLookupMap.get(s.MaDDDV) || {}) : {};
  const pt = extractPointLatLng(s, "ShapeDDDV") || extractPointLatLng(dd, "ShapeDDDV");

  const thoiLuong = Number(s.ThoiLuongThamQuan ?? dd.ThoiLuongThamQuan ?? 60);
  const gioDen = s.GioDen ? String(s.GioDen).slice(0, 5) : "";
  const gioDi = s.GioDi ? String(s.GioDi).slice(0, 5) : (gioDen ? addMinutesToTime(gioDen, thoiLuong) : "");
  const giaVe = Number(s.GiaVe ?? dd.GiaVe ?? 0);
  const soLuongVe = Math.max(1, parseInt(s.SoLuongVeDDDV ?? 1, 10) || 1);
  const thanhTienVe = soLuongVe * giaVe;

  const dvMapMerged = new Map();
  const rawDvArr = Array.isArray(s.dvDiKems)
    ? s.dvDiKems
    : (s.MaDVDK ? [{ MaDVDK: s.MaDVDK, TenDVDK: s.TenDVDK, TenLoaiDVDK: s.TenLoaiDVDK, DonGiaDVDK: s.DonGiaDVDK, ChiPhi: s.ChiPhi, SoLuongDVDK: s.SoLuongDVDK ?? 1 }] : []);
  for (const rawDv of rawDvArr) {
    const id = rawDv && rawDv.MaDVDK ? String(rawDv.MaDVDK).trim() : "";
    if (!id) continue;
    const lk = dvLookupMap ? (dvLookupMap.get(id) || {}) : {};
    const qty = Math.max(1, parseInt(rawDv.SoLuongDVDK ?? 1, 10) || 1);
    const phi = Number(lk.ChiPhi ?? rawDv.DonGiaDVDK ?? rawDv.ChiPhi ?? 0);
    const ten = rawDv.TenDVDK || lk.TenDVDK || id;
    const tenLoai = rawDv.TenLoaiDVDK || lk.TenLoaiDVDK || "";
    dvMapMerged.set(id, {
      MaDVDK: id,
      TenDVDK: ten,
      TenLoaiDVDK: tenLoai,
      DonGiaDVDK: phi,
      ChiPhi: phi,
      SoLuongDVDK: qty,
      ThanhTienDVDK: Math.round(qty * phi)
    });
  }
  const dvDiKems = Array.from(dvMapMerged.values());
  const firstDv = dvDiKems[0] || null;
  const maDVDK = firstDv ? firstDv.MaDVDK : "";
  const totalDvQty = dvDiKems.reduce((sum, x) => sum + x.SoLuongDVDK, 0);
  const thanhTienDVDK = dvDiKems.reduce((sum, x) => sum + x.ThanhTienDVDK, 0);
  const tenDVDK = dvDiKems.map(x => `${x.TenDVDK} ×${x.SoLuongDVDK}`).join(", ");
  const donGiaDVDK = totalDvQty > 0 ? Math.round(thanhTienDVDK / totalDvQty) : 0;
  const soLuongDVDK = totalDvQty > 0 ? totalDvQty : null;
  const tongThanhTien = thanhTienVe + thanhTienDVDK;

  const ngayThamQuan = s.NgayThamQuan ? String(s.NgayThamQuan).slice(0, 10) : "";
  const trangThai = computeDynamicStopStatus(gioDen, ngayThamQuan);
  const ghiChu = `Vé: ${soLuongVe} (${Number(thanhTienVe || 0).toLocaleString("vi-VN")}đ)` +
    (dvDiKems.length ? ` | DV: ${dvDiKems.map(x => `${x.TenDVDK} x${x.SoLuongDVDK}`).join(", ")}` : "");

  return {
    MaDDDV: s.MaDDDV,
    ThuTu: Number(s.ThuTu || 0) || null,
    NgayThamQuan: ngayThamQuan,
    GioDen: gioDen,
    SoLuongVeDDDV: soLuongVe,
    dvDiKems,
    MaDVDK: maDVDK || null,
    SoLuongDVDK: soLuongDVDK,
    // Derived / lookup display properties (never persisted to ChiTietLichTrinh)
    TenDDDV: s.TenDDDV || dd.TenDDDV || s.MaDDDV || "",
    TenLoaiDDDV: s.TenLoaiDDDV || dd.TenLoaiDDDV || "",
    ThoiLuongThamQuan: thoiLuong,
    GiaVe: giaVe,
    ThanhTienVe: thanhTienVe,
    TenDVDK: tenDVDK,
    TenLoaiDVDK: firstDv ? firstDv.TenLoaiDVDK : "",
    DonGiaDVDK: donGiaDVDK,
    ThanhTienDVDK: thanhTienDVDK,
    TongThanhTien: tongThanhTien,
    MaXP: s.MaXP || dd.MaXP || "",
    TenXP: s.TenXP || dd.TenXP || "",
    GioMo: s.GioMo || dd.GioMo || "",
    GioDong: s.GioDong || dd.GioDong || "",
    ShapeDDDV: s.ShapeDDDV || dd.ShapeDDDV || (pt ? formatWktPoint(pt.lng, pt.lat) : ""),
    ViDo: s.ViDo ?? (pt ? pt.lat : undefined),
    KinhDo: s.KinhDo ?? (pt ? pt.lng : undefined),
    GioDi: gioDi,
    KhoangCach: Number(s.KhoangCach || 0),
    TrangThai: trangThai,
    GhiChu: ghiChu
  };
}
window.deriveStopV9 = deriveStopV9;

function statusBadge(st) {
  const s = st || "";
  if (["Hoàn thành", "Đã tham quan"].includes(s))
    return `<span class="badge badge-green">${esc(s)}</span>`;
  if (["Đã tối ưu", "Đổi điểm"].includes(s))
    return `<span class="badge badge-blue">${esc(s)}</span>`;
  if (["Chưa đi", "Trễ giờ"].includes(s))
    return `<span class="badge badge-orange">${esc(s)}</span>`;
  if (["Đã hủy"].includes(s))
    return `<span class="badge badge-red">${esc(s)}</span>`;
  return `<span class="badge badge-gray">${esc(s || "Chờ tối ưu")}</span>`;
}

function showToast(msg, type = "ok") {
  const root = document.getElementById("toastRoot");
  const el = document.createElement("div");
  el.className = "toast " + type;
  el.textContent = msg;
  root.appendChild(el);
  setTimeout(() => { el.remove(); }, 4200);
}

function showModal({ title, bodyHtml, footHtml = "", large = false }) {
  const root = document.getElementById("modalRoot");
  root.innerHTML = `
    <div class="modal-backdrop" id="activeBackdrop">
      <div class="modal-box ${large ? "modal-lg" : ""}" role="dialog" aria-modal="true">
        <div class="modal-head">
          <h3>${esc(title)}</h3>
          <button class="btn btn-red btn-sm" id="modalCloseBtn">${ico("x", 14)} Đóng</button>
        </div>
        <div class="modal-body" id="modalBody">${bodyHtml}</div>
        ${footHtml ? `<div class="modal-foot" id="modalFoot">${footHtml}</div>` : ""}
      </div>
    </div>`;
  document.getElementById("modalCloseBtn").onclick = closeModal;
  return document.getElementById("modalBody");
}

function closeModal() {
  if (state.modalMap) {
    try { state.modalMap.remove(); } catch {}
    state.modalMap = null;
  }
  document.getElementById("modalRoot").innerHTML = "";
}

function showInfoDialog(title, message) {
  showModal({
    title,
    bodyHtml: `<pre style="white-space:pre-wrap;font-family:inherit;margin:0;line-height:1.55;color:var(--text)">${esc(message)}</pre>`,
    footHtml: `<button class="btn btn-primary" onclick="closeModal()">${ico("check", 15)} Đã hiểu</button>`
  });
}

async function refreshLookups(force = false) {
  if (!force && !state.lookups) {
    try {
      const raw = localStorage.getItem("dkt_lookups_v11");
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.data && (Date.now() - Number(parsed.ts || 0) < 3600000)) {
          state.lookups = parsed.data;
          state._swr.set("/api/lookups", { ts: Number(parsed.ts || 0), data: parsed.data });
          api("GET", "/api/lookups").then(d => { if (d) state.lookups = d; }).catch(() => {});
          return state.lookups;
        }
      }
    } catch {}
  }
  state.lookups = await api("GET", "/api/lookups");
  return state.lookups;
}

async function navigate(view, arg = null) {
  const keepDraft =
    (view === "itineraries" && arg === "RESTORE_DRAFT") ||
    (view === "map" && (arg === "DRAFT_PREVIEW" || arg === "GPS_DRAFT"));
  if (!keepDraft) {
    state.draftItinerary = null;
  }
  try {
    const mr = document.getElementById("modalRoot");
    if (mr && mr.innerHTML) mr.innerHTML = "";
  } catch {}
  if (state.currentMap) {
    try { state.currentMap.remove ? state.currentMap.remove() : state.currentMap.setTarget?.(null); } catch {}
    state.currentMap = null;
  }
  state.view = view;
  state.viewArg = arg;
  if (view === "login") {
    renderLogin();
    return;
  }
  if (!state.lookups) await refreshLookups();
  const fn = viewsRegistry[view];
  if (fn) {
    await fn(arg);
  } else {
    await renderDashboard();
  }
}

function rolePillClass(s) {
  if (s.isAdmin) return "role-admin";
  if (s.isNV) return "role-nv";
  if (s.isKH) return "role-kh";
  return "role-guest";
}

function getInitials(name) {
  const parts = String(name || "U").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function buildSidebarNavGroups(s) {
  const groups = [
    {
      label: "Tổng quan",
      items: [
        { id: "dashboard", label: "Bàn làm việc", icon: "home", fn: "navigate('dashboard')" },
        { id: "map", label: "Bản đồ GIS Studio", icon: "map", fn: "navigate('map','DD_ALL')", match: () => state.view === "map" && !String(state.viewArg || "").startsWith("KH:") }
      ]
    }
  ];

  if (s.isAdmin || s.isNV) {
    groups.push({
      label: "Điểm đến & Tra cứu",
      items: [
        { id: "destinations", label: "Quản lý Điểm đến", icon: "pin", fn: "navigate('destinations')" },
        { id: "lookup", label: "Tra cứu Điểm đến", icon: "search", fn: "navigate('lookup')" }
      ]
    });
    groups.push({
      label: "Khách hàng & Lộ trình",
      items: [
        { id: "customers", label: "Hồ sơ Khách hàng", icon: "users", fn: "navigate('customers')" },
        { id: "itineraries", label: "Lập & Tối ưu LT", icon: "route", fn: "navigate('itineraries')" }
      ]
    });
  } else if (s.isKH) {
    groups.push({
      label: "Chuyến đi của tôi",
      items: [
        { id: "itineraries", label: "Lịch trình của tôi", icon: "route", fn: "navigate('itineraries')" },
        { id: "map_kh", label: "Bản đồ ĐĐDV của tôi", icon: "compass", fn: "navigate('map','KH:' + state.session.maKH)", match: () => state.view === "map" && String(state.viewArg || "").startsWith("KH:") },
        { id: "lookup", label: "Khám phá Điểm đến", icon: "search", fn: "navigate('lookup')" },
        { id: "customers", label: "Hồ sơ & Hạng thành viên", icon: "user", fn: "navigate('customers')" }
      ]
    });
  } else {
    groups.push({
      label: "Khám phá Nha Trang",
      items: [
        { id: "lookup", label: "Tra cứu Điểm đến", icon: "search", fn: "navigate('lookup')" }
      ]
    });
  }

  if (s.isAdmin) {
    groups.push({
      label: "7 Danh mục nền tảng",
      items: [
        { id: "cat_LoaiDDDV", label: "Loại điểm đến", icon: "tag", fn: "navigate('catalog','LoaiDDDV')", match: () => state.view === "catalog" && state.viewArg === "LoaiDDDV" },
        { id: "cat_XaPhuong", label: "11 Xã / Phường", icon: "polygon", fn: "navigate('catalog','XaPhuong')", match: () => state.view === "catalog" && state.viewArg === "XaPhuong" },
        { id: "cat_DVDiKem", label: "Dịch vụ đi kèm", icon: "briefcase", fn: "navigate('catalog','DVDiKem')", match: () => state.view === "catalog" && state.viewArg === "DVDiKem" },
        { id: "cat_LoaiDVDK", label: "Loại DV đi kèm", icon: "layers", fn: "navigate('catalog','LoaiDVDK')", match: () => state.view === "catalog" && state.viewArg === "LoaiDVDK" },
        { id: "cat_NhanVien", label: "Nhân viên", icon: "user", fn: "navigate('catalog','NhanVien')", match: () => state.view === "catalog" && state.viewArg === "NhanVien" },
        { id: "cat_LoaiNV", label: "Loại nhân viên", icon: "award", fn: "navigate('catalog','LoaiNV')", match: () => state.view === "catalog" && state.viewArg === "LoaiNV" },
        { id: "cat_LoaiKH", label: "Hạng khách hàng", icon: "wallet", fn: "navigate('catalog','LoaiKH')", match: () => state.view === "catalog" && state.viewArg === "LoaiKH" }
      ]
    });
    groups.push({
      label: "Quản trị hệ thống",
      items: [
        { id: "accounts", label: "Nhân viên & Phân quyền", icon: "shield", fn: "navigate('accounts')" },
        { id: "backup", label: "Sao lưu & Phục hồi", icon: "database", fn: "navigate('backup')" }
      ]
    });
  }

  groups.push({
    label: "Báo cáo & Hỗ trợ",
    items: [
      ...(s.isAdmin || s.isNV ? [{ id: "stats", label: "Trung tâm Thống kê", icon: "chart", fn: "navigate('stats')" }] : []),
      { id: "help", label: "Hướng dẫn sử dụng", icon: "help", fn: "navigate('help')" }
    ]
  });

  return groups;
}

// ============================================================================
// PERSISTENT APP SHELL (COLLAPSIBLE SIDEBAR + TOPBAR)
// ============================================================================
function renderShell({ title, sub = "", showBack = true, actionsHtml = "", fullBleed = false }, contentHtml) {
  const s = state.session || {};
  const shellKey = `${s.role || ""}:${s.username || ""}:${s.id || ""}`;
  const existingShell = document.getElementById("appShell");

  if (typeof window._dktMapCleanup === "function") {
    try { window._dktMapCleanup(); } catch {}
    window._dktMapCleanup = null;
  }

  const groups = buildSidebarNavGroups(s);
  const navHtml = groups.map(g => `
    <div class="nav-group">
      <div class="nav-group-label">${esc(g.label)}</div>
      ${g.items.map(it => {
        const active = it.match ? it.match() : (state.view === it.id);
        return `<button class="nav-item ${active ? "active" : ""}" data-nav-id="${esc(it.id)}" onclick="${it.fn}" title="${esc(it.label)}">
          ${ico(it.icon, 17)}
          <span class="nav-item-label">${esc(it.label)}</span>
        </button>`;
      }).join("")}
    </div>`).join("");

  const topbarRightHtml = `
    ${actionsHtml}
    ${state.view !== "map" ? `<button class="btn btn-teal btn-sm" onclick="navigate('map','DD_ALL')" title="Mở nhanh Bản đồ OpenLayers GIS">${ico("map", 15)} Bản đồ GIS</button>` : ""}
    <span class="role-pill ${rolePillClass(s)}">${esc(s.role)}</span>`;

  if (existingShell && existingShell.dataset.shellKey === shellKey) {
    const navEl = document.getElementById("sidebarNav");
    const savedScroll = navEl ? navEl.scrollTop : 0;
    if (navEl) {
      navEl.innerHTML = navHtml;
      if (savedScroll) navEl.scrollTop = savedScroll;
    }
    const titleEl = document.getElementById("topbarTitle");
    const subEl = document.getElementById("topbarSub");
    const rightEl = document.getElementById("topbarRight");
    const mainScroll = document.getElementById("mainScroll");
    if (titleEl) titleEl.textContent = title;
    if (subEl) subEl.textContent = sub ? sub : "Dokkaebi Travel • 37 Tô Hiến Thành, TP. Nha Trang";
    if (rightEl) rightEl.innerHTML = topbarRightHtml;
    if (mainScroll) {
      mainScroll.className = `main-content ${fullBleed ? "full-bleed" : ""}`;
      mainScroll.innerHTML = contentHtml;
      mainScroll.scrollTop = 0;
    }
  } else {
    const root = document.getElementById("root");
    root.innerHTML = `
      <div class="app-shell" id="appShell" data-shell-key="${esc(shellKey)}">
        <aside class="sidebar ${state.sidebarCollapsed ? "collapsed" : ""}" id="appSidebar">
          <div class="sidebar-brand">
            <img src="/assets/logo.png" alt="Dokkaebi Logo" />
            <div class="sidebar-brand-text">
              <div class="sidebar-brand-title">Dokkaebi Travel</div>
              <div class="sidebar-brand-sub">Nha Trang WebGIS Studio</div>
            </div>
          </div>
          <nav class="sidebar-nav" id="sidebarNav">${navHtml}</nav>
          <div class="sidebar-footer">
            <div class="sidebar-user-card" title="${esc(s.hoTen)}">
              <div class="user-avatar">${esc(getInitials(s.hoTen || s.maNV || s.maKH || s.username))}</div>
              <div class="sidebar-user-meta">
                <div class="sidebar-user-name">${esc(s.hoTen || "Khách tham quan")}</div>
                <div class="sidebar-user-sub">${esc(s.username || s.maNV || s.maKH || "guest")} • ${esc(s.role || "")}</div>
              </div>
            </div>
            <div class="sidebar-footer-actions">
              ${!s.isGuest ? `<button class="side-act-btn" onclick="openChangePasswordModal()" title="Đổi mật khẩu">${ico("key", 14)}<span class="sidebar-footer-labels">Đổi MK</span></button>` : ""}
              <button class="side-act-btn danger" onclick="doLogout()" title="${s.isGuest ? "Đăng nhập" : "Đăng xuất"}">${ico(s.isGuest ? "login" : "logout", 14)}<span class="sidebar-footer-labels">${s.isGuest ? "Đăng nhập" : "Đăng xuất"}</span></button>
            </div>
          </div>
        </aside>

        <div class="shell-main" id="appMain">
          <header class="topbar">
            <div class="topbar-left">
              <button class="btn btn-outline btn-icon" id="btnToggleSidebar" title="Thu gọn / Mở rộng thanh điều hướng" aria-label="Thu gọn thanh điều hướng">
                ${ico("menu", 17)}
              </button>
              <div class="topbar-title-wrap">
                <div class="topbar-title" id="topbarTitle">${esc(title)}</div>
                <div class="topbar-sub" id="topbarSub">${sub ? esc(sub) : "Dokkaebi Travel • 37 Tô Hiến Thành, TP. Nha Trang"}</div>
              </div>
            </div>
            <div class="topbar-right" id="topbarRight">${topbarRightHtml}</div>
          </header>
          <main class="main-content ${fullBleed ? "full-bleed" : ""}" id="mainScroll">${contentHtml}</main>
        </div>
      </div>`;

    const toggleBtn = document.getElementById("btnToggleSidebar");
    if (toggleBtn) {
      toggleBtn.onclick = () => {
        state.sidebarCollapsed = !state.sidebarCollapsed;
        try { localStorage.setItem("ntms_sidebar_collapsed", state.sidebarCollapsed ? "1" : "0"); } catch {}
        document.getElementById("appSidebar")?.classList.toggle("collapsed", state.sidebarCollapsed);
        if (state.currentMap) {
          setTimeout(() => { try { state.currentMap.updateSize ? state.currentMap.updateSize() : state.currentMap.invalidateSize?.(); } catch {} }, 220);
        }
      };
    }
  }
  if (typeof window.syncMobileShell === "function") {
    window.syncMobileShell({ title, sub, fullBleed });
  }
  if (typeof window.syncAiChatbot === "function") {
    window.syncAiChatbot();
  }
}

// ============================================================================
// SPLIT LOGIN & REGISTRATION
// ============================================================================
function renderLogin() {
  if (typeof window.closeAiChatbot === "function") window.closeAiChatbot();
  document.getElementById("root").innerHTML = `
    <div class="login-wrap" id="loginScreen">
      <div class="login-card">
        <div class="login-hero">
          <div class="login-hero-brand">
            <img src="/assets/logo.png" alt="Dokkaebi Travel" />
            <div>
              <div class="login-hero-kicker">Nha Trang Maritime Studio</div>
              <div class="login-hero-name">DOKKAEBI TRAVEL GIS</div>
            </div>
          </div>
          <div class="login-hero-copy">
            <h2>Tối ưu hóa lịch trình du lịch &amp; Phân tích không gian Vịnh Nha Trang</h2>
            <p>Nền tảng hoạch định lộ trình đa ngày kết hợp dữ liệu GIS thực 11 Xã/Phường, vùng đệm không gian, định tuyến đường bộ – biển đảo – cáp treo.</p>
          </div>

          <div class="login-bay-svg-wrap" aria-hidden="true">
            <svg viewBox="0 0 420 175" width="100%" height="165" style="display:block">
              <defs>
                <linearGradient id="baySea" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stop-color="#0284C7" stop-opacity="0.32"/>
                  <stop offset="100%" stop-color="#0D9488" stop-opacity="0.18"/>
                </linearGradient>
              </defs>
              <rect x="0" y="0" width="420" height="175" rx="10" fill="url(#baySea)"/>
              <!-- Coastal land silhouette -->
              <path d="M0 0 H175 C165 32, 145 55, 152 88 C158 118, 138 148, 168 175 H0 Z" fill="#0B2545" stroke="#38BDF8" stroke-opacity="0.35" stroke-width="1.5"/>
              <!-- Hon Tre Island -->
              <path d="M275 88 C302 68, 358 72, 372 104 C382 128, 345 144, 304 138 C275 133, 256 105, 275 88 Z" fill="#0E4166" stroke="#2DD4BF" stroke-width="1.5"/>
              <!-- Coastal Wave Lines -->
              <path d="M185 30 Q235 18 285 32 T395 28" fill="none" stroke="#38BDF8" stroke-opacity="0.3" stroke-width="1.5"/>
              <path d="M190 152 Q245 140 300 155 T405 148" fill="none" stroke="#2DD4BF" stroke-opacity="0.35" stroke-width="1.5"/>
              <!-- Optimized Road + Cable Route -->
              <path d="M98 34 L126 78 L112 122 L152 138" fill="none" stroke="#F59E0B" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
              <path d="M152 138 Q225 112 296 106" fill="none" stroke="#38BDF8" stroke-width="2.4" stroke-dasharray="6 5" stroke-linecap="round"/>
              <!-- Route Nodes -->
              <circle cx="98" cy="34" r="5" fill="#38BDF8" stroke="#fff" stroke-width="2"/>
              <circle cx="126" cy="78" r="5.5" fill="#F59E0B" stroke="#fff" stroke-width="2"/>
              <circle cx="112" cy="122" r="5" fill="#0D9488" stroke="#fff" stroke-width="2"/>
              <circle cx="152" cy="138" r="5" fill="#F59E0B" stroke="#fff" stroke-width="2"/>
              <circle cx="296" cy="106" r="6" fill="#E11D48" stroke="#fff" stroke-width="2"/>
              <text x="20" y="38" fill="#E0F2FE" font-size="10.5" font-weight="700">Tháp Bà Ponagar</text>
              <text x="16" y="82" fill="#FDE68A" font-size="10.5" font-weight="700">Trung tâm Trần Phú</text>
              <text x="22" y="145" fill="#99F6E4" font-size="10" font-weight="700">Cảng Cầu Đá</text>
              <text x="282" y="126" fill="#FECDD3" font-size="10.5" font-weight="700">Đảo Hòn Tre</text>
            </svg>
          </div>

          <div class="login-hero-stats">
            <div class="login-stat-pill"><strong>27+ Điểm</strong><span>DL &amp; Dịch vụ</span></div>
            <div class="login-stat-pill"><strong>11 Phường</strong><span>Bản đồ hành chính</span></div>
            <div class="login-stat-pill"><strong>Live GPS</strong><span>Định vị thời gian thực</span></div>
          </div>
        </div>

        <div class="login-form-box">
          <div>
            <h1 class="login-title">Đăng nhập hệ thống</h1>
            <div class="login-sub">Công ty TNHH Dokkaebi Travel • 37 Tô Hiến Thành, Nha Trang</div>

            <div class="field" style="margin-bottom:10px">
              <label for="inpUser">Tên đăng nhập / SĐT / Gmail</label>
              <input id="inpUser" value="" placeholder="Nhập tên đăng nhập, SĐT hoặc Gmail..." autocomplete="username" />
            </div>
            <div class="field" style="margin-bottom:8px">
              <label for="inpPass">Mật khẩu</label>
              <div style="position:relative;display:flex;align-items:center">
                <input id="inpPass" type="password" value="" placeholder="Nhập mật khẩu..." autocomplete="current-password" style="padding-right:42px;width:100%" />
                <button type="button" id="btnTogglePwd" class="btn btn-ghost btn-xs" aria-label="Hiện mật khẩu" style="position:absolute;right:6px;padding:4px 6px">
                  ${ico("eye", 16)}
                </button>
              </div>
            </div>
            <div class="login-err" id="loginErr"></div>
            <button class="btn btn-primary btn-lg btn-block" id="btnLogin" style="margin-top:8px">
              ${ico("login", 17)} Đăng nhập
            </button>

            <div class="login-divider">hoặc</div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:9px">
              <button class="btn btn-teal" id="btnOpenRegister">${ico("plus", 15)} Đăng ký tài khoản</button>
              <button class="btn btn-outline" id="btnGuestLogin">${ico("compass", 15)} Khách tham quan</button>
            </div>
          </div>

          <div class="login-footer-row">
            <span>MST: 0108646416 • Vận hành Trực tuyến</span>
            <button class="btn btn-ghost btn-sm" id="btnExitApp">${ico("power", 14)} Thoát</button>
          </div>
        </div>
      </div>
    </div>`;

  const inpUser = document.getElementById("inpUser");
  const inpPass = document.getElementById("inpPass");
  const errEl = document.getElementById("loginErr");
  const btnTogglePwd = document.getElementById("btnTogglePwd");

  if (btnTogglePwd && inpPass) {
    btnTogglePwd.onclick = () => {
      const hidden = inpPass.type === "password";
      inpPass.type = hidden ? "text" : "password";
      btnTogglePwd.innerHTML = ico(hidden ? "eyeOff" : "eye", 16);
    };
  }

  const submitLogin = async () => {
    errEl.textContent = "";
    const identifier = inpUser.value.trim();
    const password = inpPass ? inpPass.value : "";
    if (!identifier || !password) {
      errEl.textContent = "Vui lòng nhập đầy đủ Tên đăng nhập và Mật khẩu.";
      if (!identifier) inpUser.focus();
      else if (inpPass) inpPass.focus();
      return;
    }
    try {
      invalidateGisCache();
      state.session = await api("POST", "/api/login", {
        identifier,
        username: identifier,
        TenDangNhap: identifier,
        password,
        MatKhau: password
      });
      await refreshLookups();
      await navigate("dashboard");
      prewarmCoreCache();
    } catch (e) {
      errEl.textContent = e.message;
    }
  };

  document.getElementById("btnLogin").onclick = submitLogin;
  inpUser.onkeydown = (ev) => { if (ev.key === "Enter") inpPass ? inpPass.focus() : submitLogin(); };
  if (inpPass) inpPass.onkeydown = (ev) => { if (ev.key === "Enter") submitLogin(); };
  document.getElementById("btnGuestLogin").onclick = async () => {
    try {
      invalidateGisCache();
      state.session = await api("POST", "/api/guest");
      await refreshLookups();
      await navigate("dashboard");
      prewarmCoreCache();
    } catch (e) {
      errEl.textContent = e.message;
    }
  };
  document.getElementById("btnOpenRegister").onclick = openRegisterModal;
  document.getElementById("btnExitApp").onclick = () => {
    state.draftItinerary = null;
    api("POST", "/api/native/quit").catch(() => {});
  };
  if (typeof window.syncMobileLogin === "function") {
    window.syncMobileLogin();
  }
}

window.deleteWithCascadePrompt = async function deleteWithCascadePrompt(endpoint, payload, firstConfirmMsg) {
  if (firstConfirmMsg && !confirm(firstConfirmMsg)) return null;
  try {
    return await api("POST", endpoint, payload);
  } catch (e) {
    const msg = String(e?.message || "");
    if (!msg.includes("FK_LINKED:")) throw e;
    const cleanMsg = msg.replace(/^FK_LINKED:[A-Za-z0-9_]+:\s*/i, "");
    if (!confirm(`${cleanMsg}\n\nNhấn OK để xác nhận xóa KÈM toàn bộ dữ liệu liên quan (không thể hoàn tác).`)) {
      return null;
    }
    return await api("POST", endpoint, { ...(payload || {}), cascade: true });
  }
};

window.addEventListener("pagehide", () => { state.draftItinerary = null; });
window.addEventListener("beforeunload", () => { state.draftItinerary = null; });

async function doLogout() {
  invalidateGisCache();
  try {
    state.session = await api("POST", "/api/logout");
  } catch {
    state.session = { loggedIn: false };
    setAuthToken("");
  }
  state.lookups = null;
  state.draftItinerary = null;
  await navigate("login");
}

function openChangePasswordModal() {
  const body = showModal({
    title: "Đổi mật khẩu tài khoản",
    bodyHtml: `
      <div class="form-grid" style="grid-template-columns:1fr">
        <div class="field"><label>Mật khẩu hiện tại *</label><input id="chgOldPw" type="password" placeholder="Nhập mật khẩu đang sử dụng..." autocomplete="current-password" /></div>
        <div class="field"><label>Mật khẩu mới *</label><input id="chgNewPw" type="password" placeholder="Tối thiểu 6 ký tự..." autocomplete="new-password" /></div>
        <div class="field"><label>Xác nhận mật khẩu mới *</label><input id="chgNewPw2" type="password" placeholder="Nhập lại mật khẩu mới..." autocomplete="new-password" /></div>
      </div>`,
    footHtml: `
      <button class="btn btn-primary" id="btnChgPwSave">${ico("check", 15)} Cập nhật mật khẩu</button>
      <button class="btn btn-outline" onclick="closeModal()">Hủy bỏ</button>`
  });
  body.parentElement.querySelector("#btnChgPwSave").onclick = async () => {
    const oldPassword = document.getElementById("chgOldPw").value;
    const newPassword = document.getElementById("chgNewPw").value;
    const newPassword2 = document.getElementById("chgNewPw2").value;
    if (!oldPassword || !newPassword) {
      showToast("Vui lòng nhập đầy đủ mật khẩu hiện tại và mật khẩu mới!", "err");
      return;
    }
    if (newPassword.length < 6) {
      showToast("Mật khẩu mới phải có tối thiểu 6 ký tự!", "err");
      return;
    }
    if (newPassword !== newPassword2) {
      showToast("Mật khẩu xác nhận không khớp!", "err");
      return;
    }
    try {
      const res = await api("POST", "/api/auth/change-password", { oldPassword, newPassword });
      closeModal();
      showToast(res.message || "Đổi mật khẩu thành công!", "ok");
    } catch (e) {
      showToast(e.message, "err");
    }
  };
}
window.openChangePasswordModal = openChangePasswordModal;

function openRegisterModal() {
  const body = showModal({
    title: "Đăng ký tài khoản Khách hàng mới",
    bodyHtml: `
      <div class="form-grid">
        <div class="field"><label>Tên đăng nhập *</label><input id="regUser" placeholder="Chữ thường, số, ., _, -" autocomplete="username" /></div>
        <div class="field"><label>Họ &amp; đệm *</label><input id="regHo" placeholder="VD: Nguyễn Văn" /></div>
        <div class="field"><label>Tên *</label><input id="regTen" placeholder="VD: Minh" /></div>
        <div class="field"><label>Ngày sinh</label><input id="regNS" type="date" value="1996-05-15" /></div>
        <div class="field"><label>Giới tính *</label>
          <select id="regGT"><option value="Nam">Nam</option><option value="Nữ">Nữ</option><option value="Khác">Khác</option></select>
        </div>
        <div class="field"><label>Điện thoại *</label><input id="regSDT" placeholder="VD: 0905123456" /></div>
        <div class="field col-span-2"><label>Gmail *</label><input id="regGmail" type="email" placeholder="VD: khach@gmail.com" /></div>
        <div class="field"><label>Mật khẩu *</label><input id="regPass" type="password" placeholder="Tối thiểu 6 ký tự" autocomplete="new-password" /></div>
        <div class="field"><label>Xác nhận mật khẩu *</label><input id="regPass2" type="password" placeholder="Nhập lại mật khẩu" autocomplete="new-password" /></div>
        <div class="field col-span-2"><label>Địa chỉ</label><input id="regDC" placeholder="VD: 12 Trần Phú, TP. Nha Trang" /></div>
      </div>`,
    footHtml: `
      <button class="btn btn-teal" id="btnRegSave">${ico("check", 15)} Hoàn tất đăng ký</button>
      <button class="btn btn-outline" onclick="closeModal()">Hủy bỏ</button>`
  });
  body.parentElement.querySelector("#btnRegSave").onclick = async () => {
    try {
      const usernameVal = document.getElementById("regUser").value.trim().toLowerCase();
      const pw1 = document.getElementById("regPass").value;
      const pw2 = document.getElementById("regPass2").value;
      const sdtVal = document.getElementById("regSDT").value.trim();
      const gmailVal = document.getElementById("regGmail").value.trim();
      if (!usernameVal) {
        showToast("Vui lòng nhập Tên đăng nhập!", "err");
        return;
      }
      if (!pw1 || pw1.length < 6) {
        showToast("Mật khẩu phải có tối thiểu 6 ký tự!", "err");
        return;
      }
      if (pw1 !== pw2) {
        showToast("Mật khẩu xác nhận không khớp!", "err");
        return;
      }
      const res = await api("POST", "/api/register", {
        TenDangNhap: usernameVal,
        MatKhau: pw1,
        XacNhanMatKhau: pw2,
        HoKH: document.getElementById("regHo").value.trim(),
        TenKH: document.getElementById("regTen").value.trim(),
        NgaySinh: document.getElementById("regNS").value,
        DiaChi: document.getElementById("regDC").value.trim(),
        SDT: sdtVal,
        GioiTinh: document.getElementById("regGT").value,
        Gmail: gmailVal
      });
      closeModal();
      const u = document.getElementById("inpUser");
      if (u) u.value = res.TenDangNhap || usernameVal;
      const p = document.getElementById("inpPass");
      if (p) p.focus();
      if (state.session && state.session.loggedIn) {
        try { await refreshLookups(); } catch {}
      }
      showToast(res.message || `Đăng ký thành công tài khoản ${usernameVal}!`, "ok");
    } catch (e) {
      showToast(e.message, "err");
    }
  };
}

// ============================================================================
// PURE SVG VISUAL ANALYTICS HELPERS (100% OFFLINE)
// ============================================================================
const MARITIME_PALETTE = ["#0284C7", "#0D9488", "#F59E0B", "#133C68", "#E11D48", "#6366F1"];

function renderSvgDonutCard(title, items) {
  const total = items.reduce((s, x) => s + Number(x.value || 0), 0);
  const r = 52;
  const c = 2 * Math.PI * r;
  let offset = 0;

  const arcs = total > 0 ? items.map((it, idx) => {
    const val = Number(it.value || 0);
    const len = (val / total) * c;
    const col = MARITIME_PALETTE[idx % MARITIME_PALETTE.length];
    const el = `<circle cx="70" cy="70" r="${r}" fill="none" stroke="${col}" stroke-width="18"
      stroke-dasharray="${len.toFixed(2)} ${(c - len).toFixed(2)}"
      stroke-dashoffset="${(-offset).toFixed(2)}" transform="rotate(-90 70 70)">
      <title>${esc(it.label)}: ${val} (${Math.round(val / total * 100)}%)</title>
    </circle>`;
    offset += len;
    return el;
  }).join("") : "";

  const legend = items.length ? items.map((it, idx) => {
    const col = MARITIME_PALETTE[idx % MARITIME_PALETTE.length];
    const pct = total > 0 ? Math.round((Number(it.value || 0) / total) * 100) : 0;
    return `
      <div class="donut-legend-item">
        <span class="donut-legend-left">
          <span class="legend-dot" style="background:${col}"></span>
          <span style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(it.label)}</span>
        </span>
        <span class="tabular" style="font-weight:700;color:var(--navy-900)">${esc(it.value)} <span style="color:var(--text-subtle);font-weight:600">(${pct}%)</span></span>
      </div>`;
  }).join("") : `<div style="color:var(--text-subtle);font-size:12.5px">Chưa có dữ liệu danh mục.</div>`;

  return `
    <div class="card">
      <div class="card-title">
        <span class="card-title-left">${ico("chart", 16)} ${esc(title)}</span>
        <span class="badge badge-blue tabular">${total} điểm đến</span>
      </div>
      <div class="donut-wrap">
        <svg width="140" height="140" viewBox="0 0 140 140" style="flex-shrink:0">
          <circle cx="70" cy="70" r="${r}" fill="none" stroke="#E2E8F0" stroke-width="18"/>
          ${arcs}
          <text x="70" y="66" text-anchor="middle" font-size="22" font-weight="800" fill="#0B2545">${total}</text>
          <text x="70" y="83" text-anchor="middle" font-size="10.5" font-weight="700" fill="#64748B">ĐỊA ĐIỂM</text>
        </svg>
        <div class="donut-legend">${legend}</div>
      </div>
    </div>`;
}

function renderHorizontalBarsBlock(heading, rows, totalCount) {
  const maxVal = Math.max(1, totalCount || 0, ...rows.map(r => r.value));
  return `
    <div style="margin-bottom:14px">
      <div style="font-size:11.5px;font-weight:800;color:var(--navy-800);text-transform:uppercase;letter-spacing:0.4px;margin-bottom:7px">${esc(heading)}</div>
      ${rows.map(r => {
        const pct = Math.round((r.value / maxVal) * 100);
        return `
          <div class="bar-row">
            <div class="bar-row-head">
              <span>${esc(r.label)}</span>
              <span class="tabular">${r.value} (${totalCount > 0 ? Math.round(r.value / totalCount * 100) : 0}%)</span>
            </div>
            <div class="bar-track"><div class="bar-fill" style="width:${pct}%;background:${r.color}"></div></div>
          </div>`;
      }).join("")}
    </div>`;
}

// ============================================================================
// DASHBOARD (ROLE-TAILORED WORKSPACES)
// ============================================================================
function kpiCard(label, val, color, bgTint, iconName, onclickJs = "", subText = "") {
  const cls = onclickJs ? "kpi-card clickable" : "kpi-card";
  const attr = onclickJs ? `onclick="${onclickJs}"` : "";
  return `<div class="${cls}" ${attr}>
    <div style="min-width:0">
      <div class="kpi-label">${esc(label)}</div>
      <div class="kpi-val" style="color:${color}">${esc(val)}</div>
      ${subText ? `<div style="font-size:11px;color:var(--text-subtle);margin-top:2px" class="tabular">${esc(subText)}</div>` : ""}
    </div>
    <div class="kpi-icon-box" style="background:${bgTint};color:${color}">
      ${ico(iconName, 20)}
    </div>
  </div>`;
}

async function renderDashboard() {
  const dash = await api("GET", "/api/dashboard");
  state.session = dash.session;
  const k = dash.kpis;
  const s = state.session;
  const lu = state.lookups || {};
  let html = "";

  if (s.isAdmin || s.isNV) {
    // Load live itineraries & customers for SVG analytics row
    const [ltRes, khRes] = await Promise.allSettled([
      api("GET", "/api/itineraries"),
      api("GET", "/api/customers")
    ]);
    const ltList = ltRes.status === "fulfilled" ? ltRes.value : [];
    const khList = khRes.status === "fulfilled" ? khRes.value : [];

    const ddCounts = {};
    (lu.diemDen || []).forEach(d => {
      const name = d.TenLoaiDDDV || d.MaLoaiDDDV || "Khác";
      ddCounts[name] = (ddCounts[name] || 0) + 1;
    });
    const donutItems = Object.entries(ddCounts)
      .sort((a, b) => b[1] - a[1])
      .map(([label, value]) => ({ label, value }));

    const nvNameMap = new Map((lu.nhanVien || []).map(n => [n.MaNV, n.HoTen || `${n.HoNV || ""} ${n.TenNV || ""}`.trim() || n.MaNV]));
    const nvCounts = {};
    ltList.forEach(lt => {
      const nvLabel = lt.TenNV || nvNameMap.get(lt.MaNV) || lt.MaNV || "Chưa phân công";
      nvCounts[nvLabel] = (nvCounts[nvLabel] || 0) + 1;
    });
    const ltBars = Object.entries(nvCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([label, value], i) => ({
        label,
        value,
        color: MARITIME_PALETTE[i % MARITIME_PALETTE.length]
      }));

    const tierMap = {};
    khList.forEach(c => {
      const t = c.TenLoaiKH || c.MaLoaiKH || "Thành viên";
      tierMap[t] = (tierMap[t] || 0) + 1;
    });
    const tierBars = Object.entries(tierMap).map(([label, value], i) => ({
      label,
      value,
      color: MARITIME_PALETTE[(i + 1) % MARITIME_PALETTE.length]
    }));

    const analyticsHtml = `
      <div class="analytics-grid">
        ${renderSvgDonutCard("Phân bổ Điểm đến theo Loại hình", donutItems)}
        <div class="card">
          <div class="card-title">
            <span class="card-title-left">${ico("layers", 16)} Phân bổ Lịch trình theo Nhân viên &amp; Hạng Khách hàng</span>
            <span class="badge badge-teal tabular">${ltList.length} LT • ${khList.length} KH</span>
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:18px">
            <div>${renderHorizontalBarsBlock("Lịch trình theo Nhân viên", ltBars.length ? ltBars : [{ label: "Chưa có dữ liệu", value: 0, color: "#CBD5E1" }], ltList.length)}</div>
            <div>${renderHorizontalBarsBlock("Hạng thẻ Khách hàng", tierBars.length ? tierBars : [{ label: "Chưa có dữ liệu", value: 0, color: "#CBD5E1" }], khList.length)}</div>
          </div>
        </div>
      </div>`;

    const totalKmList = ltList.reduce((acc, t) => acc + Number(t.QuangDuong || 0), 0);
    const totalTicketRevList = ltList.reduce((acc, t) => acc + Number(t.TongTienVe ?? t.tongTienVe ?? 0), 0);
    const totalDvRevList = ltList.reduce((acc, t) => acc + Number(t.TongTienDVDK ?? t.tongTienDVDK ?? 0), 0);
    const ticketRev = Number(k.tongTienVe ?? k.doanhThuVe ?? k.giaVeDuKien ?? totalTicketRevList ?? 0);
    const dvRev = Number(k.tongTienDVDK ?? k.doanhThuDVDK ?? totalDvRevList ?? 0);
    const totalRev = Number(k.tongChiPhi ?? (ticketRev + dvRev));

    const bannerHtml = `
      <div class="hero-banner">
        <div>
          <h2>Xin chào ${esc(s.hoTen)} — Nha Trang Maritime Studio</h2>
          <p>${s.isAdmin
            ? "Bảng điều khiển Quản trị viên: vận hành hệ thống du lịch TP. Nha Trang, bản đồ GIS thời gian thực, tối ưu lộ trình và báo cáo thống kê."
            : "Bảng điều khiển Nhân viên tư vấn: quản lý hồ sơ du khách, tối ưu hóa lịch trình đa ngày, dịch vụ đi kèm và xử lý sự cố."}</p>
        </div>
        <div class="hero-actions">
          <button class="btn btn-accent" onclick="navigate('itineraries')">${ico("route", 15)} Lập &amp; Tối ưu Lịch trình</button>
          <button class="btn btn-teal" onclick="navigate('map','DD_ALL')">${ico("map", 15)} Mở GIS Workbench</button>
        </div>
      </div>`;

    const kpiHtml = `
      <div class="kpi-row">
        ${kpiCard("ĐIỂM ĐẾN DỊCH VỤ", k.diemDen ?? 0, "#0B2545", "#E0F2FE", "pin", "navigate('destinations')")}
        ${kpiCard("ĐỐI TÁC DV ĐI KÈM", k.dvDiKem ?? 0, "#0284C7", "#F0F9FF", "briefcase", s.isAdmin ? "navigate('catalog','DVDiKem')" : "navigate('itineraries')")}
        ${kpiCard("KHÁCH HÀNG", k.khachHang ?? 0, "#0D9488", "#F0FDFA", "users", "navigate('customers')")}
        ${kpiCard("LỊCH TRÌNH", k.lichTrinh ?? ltList.length ?? 0, "#D97706", "#FFFBEB", "route", "navigate('itineraries')")}
        ${kpiCard("TỔNG QUÃNG ĐƯỜNG", `${Number(k.tongQuangDuong ?? totalKmList ?? 0).toFixed(1)} km`, "#0369A1", "#E0F2FE", "compass", "navigate('itineraries')")}
        ${kpiCard("DOANH THU DỰ KIẾN", fmtMoney(totalRev), "#0D9488", "#F0FDFA", "wallet", "navigate('stats')", `Vé: ${fmtMoney(ticketRev)} • DV: ${fmtMoney(dvRev)}`)}
      </div>`;

    if (s.isAdmin) {
      html = `<div class="dash-container">
        ${bannerHtml}
        ${kpiHtml}
        ${analyticsHtml}
        <div id="smartInsightsDashCard"></div>
        <div class="menu-grid">
          <div class="menu-card" style="border-top-color:#0B2545">
            <h3 class="menu-card-title">${ico("shield", 16)} QUẢN TRỊ HỆ THỐNG</h3>
            <div class="menu-btn-stack">
              <button class="btn btn-primary" onclick="navigate('accounts')">${ico("users", 15)} Quản lý Nhân viên &amp; Phân quyền</button>
              <button class="btn btn-blue" onclick="navigate('backup')">${ico("database", 15)} Sao lưu &amp; Khôi phục dữ liệu</button>
              <button class="btn btn-outline" onclick="navigate('help')">${ico("help", 15)} Trợ giúp &amp; Hướng dẫn GIS</button>
            </div>
          </div>
          <div class="menu-card" style="border-top-color:#0284C7">
            <h3 class="menu-card-title">${ico("pin", 16)} QUẢN LÝ ĐIỂM ĐẾN &amp; GIS</h3>
            <div class="menu-btn-stack">
              <button class="btn btn-primary" onclick="navigate('destinations')">${ico("edit", 15)} Quản lý Điểm đến dịch vụ</button>
              <button class="btn btn-blue" onclick="navigate('lookup')">${ico("search", 15)} Tìm kiếm &amp; Tra cứu điểm đến</button>
              <button class="btn btn-teal" onclick="navigate('map','DD_ALL')">${ico("map", 15)} Bản đồ không gian GIS Workbench</button>
              <button class="btn btn-accent" onclick="openCustomerMapPicker()">${ico("compass", 15)} Bản đồ điểm đến theo khách hàng</button>
              <button class="btn btn-outline" onclick="navigate('map','DV_ALL')">${ico("briefcase", 15)} Bản đồ Dịch vụ đi kèm</button>
            </div>
          </div>
          <div class="menu-card" style="border-top-color:#0D9488">
            <h3 class="menu-card-title">${ico("users", 16)} QUẢN LÝ KHÁCH HÀNG</h3>
            <div class="menu-btn-stack">
              <button class="btn btn-teal" onclick="navigate('customers')">${ico("user", 15)} Hồ sơ, lịch sử &amp; Bản đồ ĐĐDV KH</button>
              <button class="btn btn-blue" onclick="openExtendMembershipModal()">${ico("award", 15)} Nâng hạng / Đổi gói thành viên</button>
              <button class="btn btn-accent" onclick="openRegisterModal()">${ico("plus", 15)} Đăng ký nhanh khách hàng mới</button>
            </div>
          </div>
          <div class="menu-card" style="border-top-color:#133C68">
            <h3 class="menu-card-title">${ico("layers", 16)} 7 DANH MỤC NỀN TẢNG</h3>
            <div class="menu-cat-grid">
              <button class="btn btn-primary" onclick="navigate('catalog','LoaiDDDV')">Loại điểm đến</button>
              <button class="btn btn-primary" onclick="navigate('catalog','XaPhuong')">11 Xã / Phường</button>
              <button class="btn btn-blue" onclick="navigate('catalog','DVDiKem')">DV đi kèm</button>
              <button class="btn btn-blue" onclick="navigate('catalog','NhanVien')">Nhân viên</button>
              <button class="btn btn-outline" onclick="navigate('catalog','LoaiDVDK')">Loại DV đi kèm</button>
              <button class="btn btn-outline" onclick="navigate('catalog','LoaiNV')">Loại nhân viên</button>
              <button class="btn btn-blue span-2" onclick="navigate('catalog','LoaiKH')">Danh mục Hạng thành viên</button>
              <button class="btn btn-teal span-2" onclick="navigate('map','XP_ALL')">${ico("polygon", 14)} Bản đồ 11 Xã / Phường Nha Trang</button>
            </div>
          </div>
          <div class="menu-card" style="border-top-color:#F59E0B">
            <h3 class="menu-card-title">${ico("route", 16)} LẬP &amp; TỐI ƯU LỊCH TRÌNH</h3>
            <div class="menu-btn-stack">
              <button class="btn btn-accent" onclick="navigate('itineraries')">${ico("sparkles", 15)} LẬP &amp; TỐI ƯU HÓA LỊCH TRÌNH</button>
              <button class="btn btn-primary" onclick="openServiceSuggestionLauncher()">${ico("briefcase", 15)} Gợi ý DV đi kèm cùng Xã/Phường</button>
              <button class="btn btn-red" onclick="openIncidentLauncher()">${ico("alert", 15)} Báo sự cố &amp; Tái tối ưu lộ trình</button>
            </div>
          </div>
          <div class="menu-card" style="border-top-color:#0284C7">
            <h3 class="menu-card-title">${ico("chart", 16)} BÁO CÁO – THỐNG KÊ &amp; IN</h3>
            <div class="menu-btn-stack">
              <button class="btn btn-primary" onclick="navigate('stats')">${ico("chart", 15)} Trung tâm Thống kê</button>
              <button class="btn btn-blue" onclick="openPrintTripPicker('itinerary')">${ico("printer", 15)} Xem / In phiếu Lịch trình chi tiết</button>
              <button class="btn btn-teal" onclick="openPrintTripPicker('cost_estimate')">${ico("printer", 15)} Phiếu dự toán chi phí vé &amp; gợi ý DV</button>
            </div>
          </div>
        </div>
      </div>`;
    } else {
      html = `<div class="dash-container">
        ${bannerHtml}
        ${kpiHtml}
        ${analyticsHtml}
        <div id="smartInsightsDashCard"></div>
        <div class="menu-grid-2">
          <div class="menu-card" style="border-top-color:#0284C7">
            <h3 class="menu-card-title">${ico("pin", 16)} ĐIỂM ĐẾN &amp; BẢN ĐỒ GIS</h3>
            <div class="menu-btn-stack">
              <button class="btn btn-primary" onclick="navigate('destinations')">${ico("edit", 15)} Quản lý Điểm đến dịch vụ</button>
              <button class="btn btn-blue" onclick="navigate('lookup')">${ico("search", 15)} Tìm kiếm &amp; Tra cứu điểm đến</button>
              <button class="btn btn-teal" onclick="navigate('map','DD_ALL')">${ico("map", 15)} Bản đồ không gian GIS Workbench</button>
              <button class="btn btn-accent" onclick="openCustomerMapPicker()">${ico("compass", 15)} Bản đồ ĐĐDV trong lịch trình khách hàng</button>
            </div>
          </div>
          <div class="menu-card" style="border-top-color:#0D9488">
            <h3 class="menu-card-title">${ico("users", 16)} KHÁCH HÀNG &amp; HẠNG THÀNH VIÊN</h3>
            <div class="menu-btn-stack">
              <button class="btn btn-teal" onclick="navigate('customers')">${ico("user", 15)} Hồ sơ, lịch sử &amp; Bản đồ ĐĐDV KH</button>
              <button class="btn btn-blue" onclick="openExtendMembershipModal()">${ico("award", 15)} Nâng hạng / Đổi gói thành viên</button>
              <button class="btn btn-accent" onclick="openRegisterModal()">${ico("plus", 15)} Đăng ký nhanh khách hàng mới</button>
            </div>
          </div>
          <div class="menu-card" style="border-top-color:#F59E0B">
            <h3 class="menu-card-title">${ico("route", 16)} ĐIỀU HÀNH &amp; TỐI ƯU LỊCH TRÌNH</h3>
            <div class="menu-btn-stack">
              <button class="btn btn-accent" onclick="navigate('itineraries')">${ico("sparkles", 15)} LẬP &amp; TỐI ƯU HÓA LỊCH TRÌNH</button>
              <button class="btn btn-primary" onclick="openServiceSuggestionLauncher()">${ico("briefcase", 15)} Gợi ý DV đi kèm cùng Xã/Phường</button>
              <button class="btn btn-red" onclick="openIncidentLauncher()">${ico("alert", 15)} Báo sự cố &amp; Tái tối ưu lộ trình</button>
            </div>
          </div>
          <div class="menu-card" style="border-top-color:#0B2545">
            <h3 class="menu-card-title">${ico("chart", 16)} BÁO CÁO – THỐNG KÊ &amp; IN</h3>
            <div class="menu-btn-stack">
              <button class="btn btn-primary" onclick="navigate('stats')">${ico("chart", 15)} Trung tâm Thống kê</button>
              <button class="btn btn-blue" onclick="openPrintTripPicker('itinerary')">${ico("printer", 15)} Xem / In phiếu Lịch trình chi tiết</button>
              <button class="btn btn-teal" onclick="openPrintTripPicker('cost_estimate')">${ico("printer", 15)} Phiếu dự toán chi phí vé &amp; gợi ý DV</button>
            </div>
          </div>
        </div>
      </div>`;
    }
  } else if (s.isKH) {
    let myTrips = [];
    try { myTrips = await api("GET", "/api/itineraries"); } catch {}
    const feat = myTrips[0] || null;
    const totalKm = myTrips.reduce((acc, t) => acc + Number(t.QuangDuong || 0), 0);
    const totalTicketRev = myTrips.reduce((acc, t) => acc + Number(t.TongTienVe ?? t.tongTienVe ?? 0), 0);
    const totalDvRev = myTrips.reduce((acc, t) => acc + Number(t.TongTienDVDK ?? t.tongTienDVDK ?? 0), 0);
    const khTicketRev = Number(k.tongTienVe ?? k.doanhThuVe ?? k.giaVeDuKien ?? totalTicketRev ?? 0);
    const khDvRev = Number(k.tongTienDVDK ?? k.doanhThuDVDK ?? totalDvRev ?? 0);
    const khTotalCost = Number(k.tongChiPhi ?? (khTicketRev + khDvRev));
    const nvNameMap = new Map((lu.nhanVien || []).map(n => [n.MaNV, n.HoTen || `${n.HoNV || ""} ${n.TenNV || ""}`.trim() || n.MaNV]));

    const featDays = feat ? (feat.SoNgay ?? calcSoNgay(feat.NgayBD, feat.NgayKT)) : 0;
    const featTicket = feat ? Number(feat.TongTienVe ?? feat.tongTienVe ?? 0) : 0;
    const featDv = feat ? Number(feat.TongTienDVDK ?? feat.tongTienDVDK ?? 0) : 0;
    const featCost = feat ? Number(feat.TongChiPhi ?? feat.tongChiPhi ?? (featTicket + featDv)) : 0;
    const featMins = feat ? Number(feat.TongThoiGianThamQuan ?? feat.tongThoiGianThamQuan ?? 0) : 0;

    const featuredCardHtml = feat ? `
      <div class="analytics-grid">
        <div class="card" style="border-left:4px solid #0284C7">
          <div class="card-title">
            <span class="card-title-left">${ico("compass", 16)} Chuyến đi gần nhất của bạn (${esc(feat.MaLT)})</span>
            <span class="badge ${feat.ShapeLT ? "badge-teal" : "badge-blue"}">${feat.ShapeLT ? "Đã có tuyến GIS" : "Chưa tối ưu tuyến"}</span>
          </div>
          <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px 14px;font-size:13px;margin-bottom:14px">
            <div><span style="color:var(--text-subtle)">Thời gian (${featDays} ngày):</span><br/><b>${fmtDateVn(feat.NgayBD)} → ${fmtDateVn(feat.NgayKT)}</b></div>
            <div><span style="color:var(--text-subtle)">Quãng đường tối ưu:</span><br/><b class="tabular">${Number(feat.QuangDuong || 0).toFixed(2)} km</b></div>
            <div><span style="color:var(--text-subtle)">Tổng chi phí dự kiến:</span><br/><b class="tabular" style="color:var(--teal-600)">${fmtMoney(featCost)}</b> <span style="font-size:11px;color:var(--text-subtle)">(Vé ${fmtMoney(featTicket)}${featDv > 0 ? ` + DV ${fmtMoney(featDv)}` : ""})</span></div>
            <div><span style="color:var(--text-subtle)">Nhân viên phụ trách:</span><br/><b>${esc(feat.TenNV || nvNameMap.get(feat.MaNV) || feat.MaNV || "Tự động phân công")}${featMins ? ` • ${featMins}p` : ""}</b></div>
          </div>
          <div class="action-row" style="margin-top:0">
            <button class="btn btn-teal" onclick="navigate('map','KH:' + state.session.maKH)">${ico("map", 15)} Xem bản đồ ĐĐDV của tôi</button>
            <button class="btn btn-primary" onclick="navigate('itineraries','${esc(feat.MaLT)}')">${ico("edit", 15)} Mở chi tiết chuyến đi</button>
            <button class="btn btn-accent" onclick="navigate('itineraries','NEW:' + state.session.maKH)">${ico("plus", 15)} Lập lịch trình mới</button>
          </div>
        </div>
        <div class="card">
          <div class="card-title">
            <span class="card-title-left">${ico("award", 16)} Tổng quan hành trình &amp; Hạng thành viên</span>
            <span class="badge badge-teal">${esc(k.hangTV || "Thành viên")}</span>
          </div>
          <div style="display:flex;flex-direction:column;gap:10px;font-size:13px">
            <div style="display:flex;justify-content:space-between;padding:8px 11px;background:var(--surface-2);border-radius:8px;border:1px solid var(--border)">
              <span>Tổng số lịch trình đã lập</span><b class="tabular">${myTrips.length} chuyến</b>
            </div>
            <div style="display:flex;justify-content:space-between;padding:8px 11px;background:var(--surface-2);border-radius:8px;border:1px solid var(--border)">
              <span>Tổng quãng đường tối ưu</span><b class="tabular" style="color:var(--teal-600)">${totalKm.toFixed(2)} km</b>
            </div>
            <div style="display:flex;justify-content:space-between;padding:8px 11px;background:var(--surface-2);border-radius:8px;border:1px solid var(--border)">
              <span>Tổng chi phí dự kiến</span><b class="tabular" style="color:var(--azure-700)">${fmtMoney(khTotalCost)}</b>
            </div>
          </div>
        </div>
      </div>` : `
      <div class="card" style="margin-bottom:18px;border-left:4px solid #F59E0B">
        <div class="card-title">
          <span class="card-title-left">${ico("sparkles", 16)} Sẵn sàng cho chuyến đi Nha Trang đầu tiên?</span>
        </div>
        <p style="margin:0 0 12px;color:var(--text-muted)">Bạn chưa có lịch trình nào. Hãy thiết kế lộ trình tối ưu thời gian và quãng đường chỉ trong vài giây!</p>
        <div class="action-row" style="margin-top:0">
          <button class="btn btn-accent" onclick="navigate('itineraries','NEW:' + state.session.maKH)">${ico("plus", 15)} Lập lịch trình mới</button>
          <button class="btn btn-teal" onclick="navigate('map','KH:' + state.session.maKH)">${ico("map", 15)} Xem bản đồ ĐĐDV của tôi</button>
        </div>
      </div>`;

    html = `<div class="dash-container">
      <div class="hero-banner">
        <div>
          <h2>Xin chào ${esc(s.hoTen)} — Cổng Du Lịch Cá Nhân</h2>
          <p>Hạng thẻ: <b>${esc(k.hangTV || "Thành viên")}</b> • Mã KH: <b>${esc(s.maKH)}</b> • Thiết kế lộ trình thông minh &amp; khám phá bản đồ GIS Nha Trang.</p>
        </div>
        <div class="hero-actions">
          <button class="btn btn-accent" onclick="navigate('itineraries','NEW:' + state.session.maKH)">${ico("plus", 15)} Lập lịch trình mới</button>
          <button class="btn btn-teal" onclick="navigate('map','KH:' + state.session.maKH)">${ico("map", 15)} Xem bản đồ ĐĐDV của tôi</button>
        </div>
      </div>
      <div class="kpi-row kpi-row-4">
        ${kpiCard("ĐIỂM ĐẾN NHA TRANG", k.diemDen ?? 0, "#0B2545", "#E0F2FE", "pin", "navigate('lookup')")}
        ${kpiCard("ĐỐI TÁC DV ĐI KÈM", k.dvDiKem ?? 0, "#0284C7", "#F0F9FF", "briefcase", "navigate('lookup')")}
        ${kpiCard("CHUYẾN ĐI CỦA TÔI", k.lichTrinh ?? myTrips.length, "#D97706", "#FFFBEB", "route", "navigate('itineraries')")}
        ${kpiCard("TỔNG CHI PHÍ DỰ KIẾN", fmtMoney(khTotalCost), "#0D9488", "#F0FDFA", "wallet", "navigate('itineraries')", khDvRev > 0 ? `Vé ${fmtMoney(khTicketRev)} • DV ${fmtMoney(khDvRev)}` : "")}
      </div>
      ${featuredCardHtml}
      <div class="menu-grid">
        <div class="menu-card" style="border-top-color:#F59E0B">
          <h3 class="menu-card-title">${ico("route", 16)} LỊCH TRÌNH CỦA TÔI</h3>
          <div class="menu-btn-stack">
            <button class="btn btn-accent" onclick="navigate('itineraries')">${ico("sparkles", 15)} Lập &amp; Tối ưu hóa lịch trình</button>
            <button class="btn btn-primary" onclick="openServiceSuggestionLauncher()">${ico("briefcase", 15)} Gợi ý DV đi kèm cùng Xã/Phường</button>
            <button class="btn btn-red" onclick="openIncidentLauncher()">${ico("alert", 15)} Báo sự cố &amp; Tái tối ưu tức thì</button>
          </div>
        </div>
        <div class="menu-card" style="border-top-color:#0284C7">
          <h3 class="menu-card-title">${ico("compass", 16)} KHÁM PHÁ ĐIỂM ĐẾN GIS</h3>
          <div class="menu-btn-stack">
            <button class="btn btn-blue" onclick="navigate('lookup')">${ico("search", 15)} Tra cứu điểm đến, giá vé &amp; bản đồ GIS</button>
            <button class="btn btn-teal" onclick="navigate('map','KH:' + state.session.maKH)">${ico("compass", 15)} Bản đồ ĐĐDV trong lịch trình của tôi</button>
            <button class="btn btn-primary" onclick="navigate('map','DD_ALL')">${ico("map", 15)} Bản đồ GIS TP. Nha Trang</button>
          </div>
        </div>
        <div class="menu-card" style="border-top-color:#0D9488">
          <h3 class="menu-card-title">${ico("user", 16)} HỒ SƠ &amp; PHIẾU IN</h3>
          <div class="menu-btn-stack">
            <button class="btn btn-teal" onclick="navigate('customers')">${ico("user", 15)} Hồ sơ cá nhân &amp; Hạng thành viên</button>
            <button class="btn btn-blue" onclick="openPrintTripPicker('itinerary')">${ico("printer", 15)} Xem / In phiếu Lịch trình</button>
            <button class="btn btn-primary" onclick="openPrintTripPicker('cost_estimate')">${ico("printer", 15)} Phiếu dự toán chi phí vé &amp; gợi ý DV</button>
            <button class="btn btn-outline" onclick="openExtendMembershipModal(state.session.maKH)">${ico("award", 15)} Nâng hạng / Đổi gói thành viên</button>
          </div>
        </div>
      </div>
    </div>`;
  } else {
    html = `<div class="dash-container">
      <div class="hero-banner">
        <div>
          <h2>Khám phá Du lịch Nha Trang cùng Dokkaebi Travel</h2>
          <p>Tra cứu trực quan ${k.diemDen || 27} điểm tham quan đặc sắc, ${k.xaPhuong || 11} Xã/Phường ven biển &amp; đảo, hoàn toàn sẵn sàng ngoại tuyến.</p>
        </div>
        <div class="hero-actions">
          <button class="btn btn-teal" onclick="navigate('map','DD_ALL')">${ico("map", 15)} Mở Bản đồ GIS</button>
          <button class="btn btn-accent" onclick="navigate('lookup')">${ico("search", 15)} Tra cứu Điểm đến</button>
          <button class="btn btn-outline" style="background:rgba(255,255,255,0.12);color:#fff;border-color:rgba(255,255,255,0.3)" onclick="openRegisterModal()">${ico("plus", 15)} Đăng ký thành viên</button>
        </div>
      </div>
      <div class="kpi-row kpi-row-3">
        ${kpiCard("ĐIỂM ĐẾN NHA TRANG", k.diemDen ?? 0, "#0B2545", "#E0F2FE", "pin", "navigate('lookup')")}
        ${kpiCard("DỊCH VỤ ĐI KÈM", k.dvDiKem ?? 0, "#0284C7", "#F0F9FF", "briefcase", "navigate('lookup')")}
        ${kpiCard("XÃ / PHƯỜNG PHỦ SÓNG", k.xaPhuong ?? 11, "#0D9488", "#F0FDFA", "polygon", "navigate('map','DD_ALL')")}
      </div>
      <div class="menu-grid-2">
        <div class="menu-card" style="border-top-color:#0284C7">
          <h3 class="menu-card-title">${ico("map", 16)} KHÁM PHÁ ĐIỂM ĐẾN &amp; BẢN ĐỒ GIS</h3>
          <div class="menu-btn-stack">
            <button class="btn btn-primary" onclick="navigate('lookup')">${ico("search", 15)} Tìm kiếm &amp; Tra cứu điểm đến Nha Trang</button>
            <button class="btn btn-teal" onclick="navigate('map','DD_ALL')">${ico("map", 15)} Bản đồ không gian GIS Nha Trang (Mode 1)</button>
          </div>
        </div>
        <div class="menu-card" style="border-top-color:#0D9488">
          <h3 class="menu-card-title">${ico("sparkles", 16)} TRẢI NGHIỆM THÀNH VIÊN</h3>
          <div class="menu-btn-stack">
            <button class="btn btn-accent" onclick="openRegisterModal()">${ico("plus", 15)} Đăng ký hồ sơ khách hàng mới</button>
            <button class="btn btn-teal" onclick="doLogout()">${ico("login", 15)} Đăng nhập để lập &amp; tối ưu lịch trình</button>
            <button class="btn btn-outline" onclick="navigate('help')">${ico("help", 15)} Trợ giúp &amp; Hướng dẫn sử dụng</button>
          </div>
        </div>
      </div>
    </div>`;
  }

  renderShell({ title: "Bàn làm việc trung tâm", sub: "Tổng quan vận hành & phân tích du lịch TP. Nha Trang", showBack: false }, html);
  if (s.isAdmin || s.isNV) {
    loadSmartDashboardInsights();
  }
}
registerView("dashboard", renderDashboard);

async function loadSmartDashboardInsights() {
  const host = document.getElementById("smartInsightsDashCard");
  if (!host) return;
  try {
    const [ins, w] = await Promise.all([
      api("GET", "/api/smart/insights").catch(() => null),
      typeof window.getWeatherAdvisory === "function" ? window.getWeatherAdvisory().catch(() => null) : null
    ]);
    if (!document.getElementById("smartInsightsDashCard") || (!ins && !w)) return;
    const hotspots = ins?.hotspots || [];
    const combos = ins?.combos || [];
    const todayIso = new Date().toISOString().slice(0, 10);
    const todayW = w?.days?.[todayIso] || Object.values(w?.days || {})[0] || null;
    host.innerHTML = `
      <div class="card" style="border-left:4px solid #0D9488;margin-bottom:14px">
        <div class="card-title">
          <span class="card-title-left">${ico("sparkles", 16)} PHÂN TÍCH THÔNG MINH (CẢNH BÁO GIỜ CAO ĐIỂM • THỜI TIẾT • COMBO)</span>
          ${todayW ? `<span class="badge ${todayW.rainRisk >= 55 ? "badge-orange" : "badge-teal"}">${esc(todayW.tempMin)}–${esc(todayW.tempMax)}°C • Mưa ${todayW.rainProb}% (${esc(todayW.advisory)})</span>` : ""}
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px">
          <div>
            <div style="font-size:11.5px;font-weight:800;color:var(--navy-800);margin-bottom:6px">ĐIỂM NGHẼN GIỜ CAO ĐIỂM (SLIDING WINDOW)</div>
            ${hotspots.length ? hotspots.slice(0, 4).map(h => `
              <div style="display:flex;justify-content:space-between;align-items:center;padding:5px 8px;border:1px solid #E2E8F0;border-radius:7px;margin-bottom:5px;font-size:12px">
                <div><b>${esc(h.TenDDDV)}</b> • <span style="color:#B45309;font-weight:700">${esc(h.hourWindow)}</span> (${h.tourCount} đoàn / ${h.tickets} vé)</div>
                <span class="badge badge-teal">Dời sang ${esc(h.suggestedShift)}</span>
              </div>`).join("") : `<div style="font-size:12px;color:var(--text-subtle)">Chưa phát hiện khung giờ nghẽn cục bộ.</div>`}
          </div>
          <div>
            <div style="font-size:11.5px;font-weight:800;color:var(--navy-800);margin-bottom:6px">GỢI Ý COMBO DV ĐI KÈM ƯU TIÊN</div>
            ${combos.slice(0, 4).map(c => `
              <div style="display:flex;justify-content:space-between;align-items:center;padding:5px 8px;border:1px solid #E2E8F0;border-radius:7px;margin-bottom:5px;font-size:12px">
                <div><b>${esc(c.TenDVDK)}</b> <span style="color:#64748B">(${esc(c.reason)})</span></div>
                <span class="tabular" style="font-weight:700;color:#0D9488">${fmtMoney(c.ChiPhi)}</span>
              </div>`).join("")}
          </div>
        </div>
      </div>`;
  } catch {}
}

async function bootApp() {
  const shareTok = typeof window.location?.search === "string" ? new URLSearchParams(window.location.search).get("share") : "";
  if (shareTok && typeof window.renderSharedTripLanding === "function" && window.renderSharedTripLanding(shareTok)) {
    return;
  }
  const s = await api("GET", "/api/session");
  state.session = s;
  if (s.loggedIn || s.isLoggedIn || s.role) {
    loadSwrFromStorage();
    let warmLk = false;
    try {
      const rawLk = localStorage.getItem("dkt_lookups_v11");
      if (rawLk) {
        const parsed = JSON.parse(rawLk);
        if (parsed?.data && Date.now() - Number(parsed.ts || 0) < 1800000) {
          state.lookups = parsed.data;
          warmLk = true;
        }
      }
    } catch {}
    if (warmLk) {
      await navigate("dashboard");
      refreshLookups().catch(() => {});
    } else {
      await refreshLookups();
      await navigate("dashboard");
    }
    prewarmCoreCache();
  } else {
    renderLogin();
  }
  if (typeof window.syncAiChatbot === "function") window.syncAiChatbot();
}
