/* ============================================================================
   NHA TRANG MARITIME STUDIO — REAL GIS WORKBENCH & MAP COORDINATE PICKER
   100% Offline-Ready (Local Leaflet + Custom Canvas Heatmap + Geodesic Math)
   ============================================================================ */
(function () {
  const NT_CENTER = [12.2405, 109.1925];

  // --------------------------------------------------------------------------
  // Geodesic, Coordinate (WGS84 / DMS / UTM 49N EPSG:32649), WKT & Ray-Casting
  // --------------------------------------------------------------------------
  function toRad(d) { return d * Math.PI / 180; }

  function havKm(a, b) {
    const dLat = toRad(b[0] - a[0]);
    const dLng = toRad(b[1] - a[1]);
    const x = Math.sin(dLat / 2) ** 2 +
      Math.cos(toRad(a[0])) * Math.cos(toRad(b[0])) * Math.sin(dLng / 2) ** 2;
    return 6371 * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(Math.max(1e-12, 1 - x)));
  }

  function toDms(deg, isLat) {
    const hemi = isLat ? (deg >= 0 ? "N" : "S") : (deg >= 0 ? "E" : "W");
    const abs = Math.abs(Number(deg) || 0);
    const d = Math.floor(abs);
    const mFloat = (abs - d) * 60;
    const m = Math.floor(mFloat);
    const s = ((mFloat - m) * 60).toFixed(1);
    return `${d}°${String(m).padStart(2, "0")}'${String(s).padStart(4, "0")}"${hemi}`;
  }

  // WGS84 -> UTM Zone 49N (EPSG:32649, Central Meridian 111°E)
  function toUtm49N(latDeg, lngDeg) {
    const a = 6378137.0;
    const f = 1 / 298.257223563;
    const e2 = 2 * f - f * f;
    const ep2 = e2 / (1 - e2);
    const k0 = 0.9996;
    const lat = toRad(latDeg);
    const lon = toRad(lngDeg);
    const lon0 = toRad(111.0); // Zone 49 central meridian

    const sinLat = Math.sin(lat);
    const cosLat = Math.cos(lat);
    const tanLat = Math.tan(lat);

    const N = a / Math.sqrt(1 - e2 * sinLat * sinLat);
    const T = tanLat * tanLat;
    const C = ep2 * cosLat * cosLat;
    const A = cosLat * (lon - lon0);

    const M = a * (
      (1 - e2 / 4 - 3 * e2 * e2 / 64 - 5 * e2 * e2 * e2 / 256) * lat
      - (3 * e2 / 8 + 3 * e2 * e2 / 32 + 45 * e2 * e2 * e2 / 1024) * Math.sin(2 * lat)
      + (15 * e2 * e2 / 256 + 45 * e2 * e2 * e2 / 1024) * Math.sin(4 * lat)
      - (35 * e2 * e2 * e2 / 3072) * Math.sin(6 * lat)
    );

    const easting = 500000 + k0 * N * (
      A + (1 - T + C) * Math.pow(A, 3) / 6
      + (5 - 18 * T + T * T + 72 * C - 58 * ep2) * Math.pow(A, 5) / 120
    );

    const northing = k0 * (
      M + N * tanLat * (
        A * A / 2
        + (5 - T + 9 * C + 4 * C * C) * Math.pow(A, 4) / 24
        + (61 - 58 * T + T * T + 600 * C - 330 * ep2) * Math.pow(A, 6) / 720
      )
    );

    return {
      zone: "49N",
      epsg: "EPSG:32649",
      easting: Math.round(easting),
      northing: Math.round(northing)
    };
  }

  function parseWktPolygon(wkt) {
    if (!wkt || typeof wkt !== "string") return [];
    const m = wkt.match(/POLYGON\s*\(\(([^)]+)\)\)/i);
    if (!m) return [];
    return m[1].split(",").map(pair => {
      const nums = pair.trim().split(/\s+/).map(Number);
      if (nums.length < 2 || Number.isNaN(nums[0]) || Number.isNaN(nums[1])) return null;
      // WKT stores "lng lat" -> Leaflet uses [lat, lng]
      return [nums[1], nums[0]];
    }).filter(Boolean);
  }

  function normalizeRing(raw) {
    if (!raw) return [];
    if (typeof raw === "string") return parseWktPolygon(raw);
    if (Array.isArray(raw)) {
      if (!raw.length) return [];
      // GeoJSON [lng, lat] vs Leaflet [lat, lng]
      if (Array.isArray(raw[0]) && typeof raw[0][0] === "number") {
        return raw.map(([a, b]) => (Math.abs(a) > 90 ? [b, a] : [a, b]));
      }
      if (Array.isArray(raw[0]) && Array.isArray(raw[0][0])) {
        return normalizeRing(raw[0]);
      }
    }
    return [];
  }

  function pointInRing(lat, lng, ring) {
    if (!Array.isArray(ring) || ring.length < 3) return false;
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const yi = ring[i][0], xi = ring[i][1];
      const yj = ring[j][0], xj = ring[j][1];
      const intersect = ((yi > lat) !== (yj > lat)) &&
        (lng < (xj - xi) * (lat - yi) / ((yj - yi) || 1e-12) + xi);
      if (intersect) inside = !inside;
    }
    return inside;
  }

  function findWardAt(lat, lng, wards) {
    for (const w of (wards || [])) {
      if (w.ring && w.ring.length >= 3 && pointInRing(lat, lng, w.ring)) {
        return w;
      }
    }
    return null;
  }

  function ringPerimeterKm(ring) {
    if (!Array.isArray(ring) || ring.length < 2) return 0;
    let sum = 0;
    for (let i = 1; i < ring.length; i++) sum += havKm(ring[i - 1], ring[i]);
    const first = ring[0], last = ring[ring.length - 1];
    if (first[0] !== last[0] || first[1] !== last[1]) sum += havKm(last, first);
    return sum;
  }

  function ringAreaKm2(ring) {
    if (!Array.isArray(ring) || ring.length < 3) return 0;
    const refLat = ring[0][0];
    const cosLat = Math.cos(toRad(refLat));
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
    return Math.abs(area) / 2;
  }

  function ringCentroid(ring) {
    if (!Array.isArray(ring) || !ring.length) return null;
    const isClosed = ring.length > 3 && ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1];
    const pts = isClosed ? ring.slice(0, -1) : ring;
    let sLat = 0, sLng = 0;
    for (const p of pts) { sLat += p[0]; sLng += p[1]; }
    return [sLat / pts.length, sLng / pts.length];
  }

  function resolvePointCoords(obj, shapeKey) {
    if (!obj) return { lat: NT_CENTER[0], lng: NT_CENTER[1] };
    const shapeRaw = obj[shapeKey] || obj[shapeKey[0].toLowerCase() + shapeKey.slice(1)] || "";
    const parsed = typeof window.parseWktPoint === "function" ? window.parseWktPoint(shapeRaw) : null;
    if (parsed) return { lat: parsed.lat, lng: parsed.lng };
    const lat = Number(obj.ViDo ?? obj.viDo ?? obj.lat);
    const lng = Number(obj.KinhDo ?? obj.kinhDo ?? obj.lng ?? obj.lon);
    if (Number.isFinite(lat) && Number.isFinite(lng) && (lat !== 0 || lng !== 0)) {
      return { lat, lng };
    }
    return { lat: NT_CENTER[0], lng: NT_CENTER[1] };
  }

  function polylineKm(pts) {
    let tot = 0;
    for (let i = 1; i < pts.length; i++) tot += havKm(pts[i - 1], pts[i]);
    return tot;
  }

  function polylineMidpoint(pts) {
    if (!Array.isArray(pts) || pts.length < 2) return null;
    const cosLat = Math.cos(pts[0][0] * Math.PI / 180);
    const segLens = [];
    let total = 0;
    for (let i = 1; i < pts.length; i++) {
      const dy = pts[i][0] - pts[i - 1][0];
      const dx = (pts[i][1] - pts[i - 1][1]) * cosLat;
      const len = Math.hypot(dx, dy);
      segLens.push(len);
      total += len;
    }
    if (total < 1e-4) return null;
    let target = total * 0.5;
    for (let i = 0; i < segLens.length; i++) {
      if (target <= segLens[i] || i === segLens.length - 1) {
        const ratio = segLens[i] > 0 ? Math.min(1, Math.max(0, target / segLens[i])) : 0.5;
        const pA = pts[i];
        const pB = pts[i + 1];
        const midLat = pA[0] + (pB[0] - pA[0]) * ratio;
        const midLng = pA[1] + (pB[1] - pA[1]) * ratio;
        const angleDeg = -Math.atan2(pB[0] - pA[0], (pB[1] - pA[1]) * cosLat) * 180 / Math.PI;
        return { pos: [midLat, midLng], angleDeg };
      }
      target -= segLens[i];
    }
    return null;
  }

  // --------------------------------------------------------------------------
  // Base Tile Layer Factory (100% Offline Auto-Fallback)
  // --------------------------------------------------------------------------
  function createBaseLayers() {
    return {
      google: L.tileLayer("https://mt{s}.google.com/vt/lyrs=m&hl=vi&x={x}&y={y}&z={z}", { subdomains: "0123", maxZoom: 20, attribution: "Google Maps" }),
      googleSat: L.tileLayer("https://mt{s}.google.com/vt/lyrs=y&hl=vi&x={x}&y={y}&z={z}", { subdomains: "0123", maxZoom: 20, attribution: "Google Satellite" }),
      esri: L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}", { maxZoom: 18, attribution: "&copy; Esri" }),
      osm: L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "&copy; OpenStreetMap" }),
      offline: L.tileLayer("/assets/tiles/{z}/{x}/{y}.png", { minZoom: 11, maxNativeZoom: 14, maxZoom: 18, bounds: [[12.13, 109.12], [12.36, 109.33]], attribution: "Dokkaebi Offline Nha Trang (214 tiles)" })
    };
  }

  // --------------------------------------------------------------------------
  // Custom Offline Canvas Heatmap Layer (Zero CDN)
  // --------------------------------------------------------------------------
  const OfflineHeatmapLayer = L.Layer.extend({
    initialize: function (points, options) {
      this._points = points || [];
      L.setOptions(this, Object.assign({ radius: 34, blur: 18, maxOpacity: 0.72 }, options));
    },
    setLatLngs: function (pts) {
      this._points = pts || [];
      this._redraw();
      return this;
    },
    onAdd: function (map) {
      this._map = map;
      if (!this._canvas) {
        this._canvas = L.DomUtil.create("canvas", "leaflet-heatmap-layer leaflet-layer");
        this._canvas.style.pointerEvents = "none";
      }
      map.getPanes().overlayPane.appendChild(this._canvas);
      map.on("moveend zoomend resize", this._redraw, this);
      this._redraw();
    },
    onRemove: function (map) {
      if (this._canvas && this._canvas.parentNode) {
        this._canvas.parentNode.removeChild(this._canvas);
      }
      map.off("moveend zoomend resize", this._redraw, this);
      this._map = null;
    },
    _redraw: function () {
      if (!this._map || !this._canvas) return;
      const size = this._map.getSize();
      const topLeft = this._map.containerPointToLayerPoint([0, 0]);
      L.DomUtil.setPosition(this._canvas, topLeft);
      this._canvas.width = size.x;
      this._canvas.height = size.y;

      const ctx = this._canvas.getContext("2d");
      ctx.clearRect(0, 0, size.x, size.y);
      if (!this._points.length) return;

      const r = this.options.radius;
      const off = document.createElement("canvas");
      off.width = size.x;
      off.height = size.y;
      const octx = off.getContext("2d");

      for (const p of this._points) {
        const pt = this._map.latLngToContainerPoint([p[0], p[1]]);
        if (pt.x < -r || pt.y < -r || pt.x > size.x + r || pt.y > size.y + r) continue;
        const g = octx.createRadialGradient(pt.x, pt.y, 2, pt.x, pt.y, r);
        g.addColorStop(0, "rgba(0,0,0,0.48)");
        g.addColorStop(0.55, "rgba(0,0,0,0.18)");
        g.addColorStop(1, "rgba(0,0,0,0)");
        octx.fillStyle = g;
        octx.beginPath();
        octx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
        octx.fill();
      }

      const img = octx.getImageData(0, 0, size.x, size.y);
      const d = img.data;
      for (let i = 0; i < d.length; i += 4) {
        const a = d[i + 3];
        if (!a) continue;
        const t = Math.min(1, a / 215);
        let R = 14, G = 165, B = 233;
        if (t < 0.35) {
          R = 14; G = 165; B = 233;
        } else if (t < 0.65) {
          R = 13; G = 148; B = 136;
        } else if (t < 0.85) {
          R = 245; G = 158; B = 11;
        } else {
          R = 225; G = 29; B = 72;
        }
        d[i] = R;
        d[i + 1] = G;
        d[i + 2] = B;
        d[i + 3] = Math.round(t * 255 * this.options.maxOpacity);
      }
      ctx.putImageData(img, 0, 0);
    }
  });

  // --------------------------------------------------------------------------
  // Cached GIS Layers Loader (/api/gis/layers + Resilient Fallback)
  // --------------------------------------------------------------------------
  async function loadGisLayers(forceRefresh = false) {
    const s = state.session || {};
    const roleKey = `${s.username || "guest"}|${s.role || ""}`;
    if (!forceRefresh && state.gisLayersCache && state.gisLayersCache.roleKey === roleKey) {
      return state.gisLayersCache.data;
    }

    let raw = null;
    try {
      raw = await api("GET", "/api/gis/layers");
    } catch {
      raw = null;
    }

    let wardsRaw = raw?.wards || raw?.xaPhuong || [];
    let destRaw = raw?.destinations || raw?.diemDen || raw?.points || [];
    let partRaw = raw?.partners || raw?.services || raw?.dvDiKem || [];
    const isAdmin = raw?.isAdmin !== undefined ? Boolean(raw.isAdmin) : (s.isAdmin === true);

    if (!wardsRaw.length) {
      try {
        wardsRaw = await api("GET", "/api/catalog/XaPhuong");
      } catch {
        wardsRaw = state.lookups?.xaPhuong || [];
      }
    }
    if (!destRaw.length) {
      destRaw = state.lookups?.diemDen || [];
    }
    if (isAdmin && !partRaw.length) {
      partRaw = state.lookups?.dvDiKem || [];
    }

    const wards = wardsRaw.map(w => {
      const maXP = w.MaXP || w.maXP || w.id || "";
      const tenXP = w.TenXP || w.tenXP || w.name || maXP;
      const ring = normalizeRing(w.ShapeXP || w.shapeXP || w.polygon || w.rings || w.geometry?.coordinates);
      let lat = Number(w.ViDo ?? w.viDo ?? w.lat);
      let lng = Number(w.KinhDo ?? w.kinhDo ?? w.lng);
      if (!Number.isFinite(lat) || !Number.isFinite(lng) || (lat === 0 && lng === 0)) {
        const cen = ringCentroid(ring);
        lat = cen ? cen[0] : NT_CENTER[0];
        lng = cen ? cen[1] : NT_CENTER[1];
      }
      return {
        ...w,
        MaXP: maXP,
        TenXP: tenXP,
        ShapeXP: w.ShapeXP || w.shapeXP || "",
        lat,
        lng,
        ring
      };
    });

    const destinations = destRaw.map(d => {
      const pt = resolvePointCoords(d, "ShapeDDDV");
      const shape = d.ShapeDDDV || d.shapeDDDV || formatWktPoint(pt.lng, pt.lat);
      const gioMo = (d.GioMo || d.gioMo || "07:30").slice(0, 5);
      const gioDong = (d.GioDong || d.gioDong || "17:30").slice(0, 5);
      return {
        ...d,
        MaDDDV: d.MaDDDV || d.maDDDV || d.id || "",
        TenDDDV: d.TenDDDV || d.tenDDDV || d.title || "",
        MaLoaiDDDV: d.MaLoaiDDDV || d.maLoaiDDDV || "",
        TenLoaiDDDV: d.TenLoaiDDDV || d.tenLoaiDDDV || "",
        ThoiLuongThamQuan: Number(d.ThoiLuongThamQuan ?? d.thoiLuongThamQuan ?? 60),
        MaXP: d.MaXP || d.maXP || "",
        TenXP: d.TenXP || d.tenXP || "",
        GiaVe: Number(d.GiaVe ?? d.giaVe ?? 0),
        SoGioMoCua: Number(d.SoGioMoCua ?? d.soGioMoCua ?? calcSoGioMoCua(gioMo, gioDong)),
        lat: pt.lat,
        lng: pt.lng,
        GioMo: gioMo,
        GioDong: gioDong,
        ShapeDDDV: shape
      };
    });

    const partners = isAdmin ? partRaw.map(p => {
      const pt = resolvePointCoords(p, "ShapeDVDK");
      const shape = p.ShapeDVDK || p.shapeDVDK || formatWktPoint(pt.lng, pt.lat);
      return {
        ...p,
        MaDVDK: p.MaDVDK || p.maDVDK || p.id || "",
        TenDVDK: p.TenDVDK || p.tenDVDK || p.title || "",
        MaLoaiDVDK: p.MaLoaiDVDK || p.maLoaiDVDK || "",
        TenLoaiDVDK: p.TenLoaiDVDK || p.tenLoaiDVDK || "",
        MaXP: p.MaXP || p.maXP || "",
        TenXP: p.TenXP || p.tenXP || "",
        lat: pt.lat,
        lng: pt.lng,
        ChiPhi: Number(p.ChiPhi ?? p.chiPhi ?? 0),
        ShapeDVDK: shape
      };
    }) : [];

    // Precompute counts per ward
    wards.forEach(w => {
      w.destCount = destinations.filter(d => d.MaXP === w.MaXP).length;
      w.partnerCount = partners.filter(p => p.MaXP === w.MaXP).length;
    });

    const normalized = { isAdmin, wards, destinations, partners };
    state.gisLayersCache = { roleKey, data: normalized };
    return normalized;
  }

  // --------------------------------------------------------------------------
  // Spatial API Queries (/api/gis/ward, /api/gis/buffer, /api/gis/locate)
  // --------------------------------------------------------------------------
  async function queryWardReport(maXP, layersData) {
    try {
      const res = await api("GET", `/api/gis/ward/${encodeURIComponent(maXP)}`);
      if (res) return res;
    } catch {}
    const w = layersData.wards.find(x => x.MaXP === maXP);
    if (!w) throw new Error("Không tìm thấy Xã/Phường " + maXP);
    const areaKm2 = w.ring.length >= 3 ? ringAreaKm2(w.ring) : 1.25;
    const perimeterKm = w.ring.length >= 2 ? ringPerimeterKm(w.ring) : 4.5;
    const dests = layersData.destinations.filter(d => d.MaXP === maXP);
    const parts = layersData.isAdmin ? layersData.partners.filter(p => p.MaXP === maXP) : [];
    const byCat = {};
    dests.forEach(d => {
      const k = d.TenLoaiDDDV || d.MaLoaiDDDV || "Khác";
      byCat[k] = (byCat[k] || 0) + 1;
    });
    return {
      maXP: w.MaXP,
      tenXP: w.TenXP,
      areaKm2: Number(areaKm2.toFixed(2)),
      perimeterKm: Number(perimeterKm.toFixed(2)),
      density: Number((dests.length / Math.max(0.05, areaKm2)).toFixed(2)),
      countsByCat: byCat,
      destinations: dests,
      partners: parts
    };
  }

  async function queryBufferScan(lat, lng, radiusKm, layersData) {
    try {
      const incDv = layersData.isAdmin ? "1" : "0";
      const res = await api("GET", `/api/gis/buffer?lat=${lat}&lng=${lng}&radiusKm=${radiusKm}&includeDv=${incDv}`);
      if (res && Array.isArray(res.items || res.destinations || res.results)) {
        if (!Array.isArray(res.items)) {
          const dItems = (res.destinations || []).map(d => ({
            ...d,
            kind: "DD",
            id: d.MaDDDV || d.id,
            title: d.TenDDDV || d.title,
            category: d.TenLoaiDDDV || d.MaLoaiDDDV || "",
            giaVe: Number(d.GiaVe ?? d.giaVe ?? 0)
          }));
          const sItems = (res.services || []).map(p => ({
            ...p,
            kind: "DV",
            id: p.MaDVDK || p.id,
            title: p.TenDVDK || p.title,
            category: `${p.TenLoaiDVDK || "DV đi kèm"}${p.ChiPhi ? ` • ${fmtMoney(p.ChiPhi)}` : ""}`
          }));
          res.items = [...dItems, ...sItems].sort((a, b) => Number(a.distKm || 0) - Number(b.distKm || 0));
        }
        return res;
      }
    } catch {}
    const items = [];
    layersData.destinations.forEach(d => {
      const distKm = havKm([lat, lng], [d.lat, d.lng]);
      if (distKm <= radiusKm) {
        const roadKm = Number((distKm * 1.24).toFixed(2));
        items.push({
          kind: "DD",
          id: d.MaDDDV,
          title: d.TenDDDV,
          category: d.TenLoaiDDDV || d.MaLoaiDDDV,
          ward: d.TenXP,
          giaVe: d.GiaVe,
          lat: d.lat,
          lng: d.lng,
          distKm: Number(distKm.toFixed(3)),
          distM: Math.round(distKm * 1000),
          roadKm,
          roadMins: Math.max(1, Math.round(roadKm / 26 * 60))
        });
      }
    });
    if (layersData.isAdmin) {
      layersData.partners.forEach(p => {
        const distKm = havKm([lat, lng], [p.lat, p.lng]);
        if (distKm <= radiusKm) {
          const roadKm = Number((distKm * 1.24).toFixed(2));
          items.push({
            kind: "DV",
            id: p.MaDVDK,
            title: p.TenDVDK,
            category: p.TenLoaiDVDK || "Đối tác DV",
            ward: p.TenXP,
            lat: p.lat,
            lng: p.lng,
            distKm: Number(distKm.toFixed(3)),
            distM: Math.round(distKm * 1000),
            roadKm,
            roadMins: Math.max(1, Math.round(roadKm / 26 * 60))
          });
        }
      });
    }
    items.sort((a, b) => a.distKm - b.distKm);
    return { center: { lat, lng }, radiusKm, items };
  }

  async function queryLocate(lat, lng, layersData) {
    try {
      const res = await api("GET", `/api/gis/locate?lat=${lat}&lng=${lng}`);
      if (res) {
        const utm = toUtm49N(lat, lng);
        return {
          lat,
          lng,
          maXP: res.maXP || res.MaXP || res.ward?.MaXP || "",
          tenXP: res.tenXP || res.TenXP || res.ward?.TenXP || "",
          utm
        };
      }
    } catch {}
    const w = findWardAt(lat, lng, layersData.wards);
    return {
      lat,
      lng,
      maXP: w ? w.MaXP : "",
      tenXP: w ? w.TenXP : "",
      utm: toUtm49N(lat, lng)
    };
  }

  // --------------------------------------------------------------------------
  // GIS Exporters (GeoJSON / KML / GPX -> POST /api/gis/save-export + Blob)
  // --------------------------------------------------------------------------
  function xmlEsc(s) {
    return String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  function buildGisExportContent(format, ctx) {
    const { wards, destinations, partners, pins, segItems, showWards, showDests, showPartners, showRoutes, title } = ctx;
    const features = [];

    if (showWards && wards.length) {
      wards.forEach(w => {
        if (w.ring.length < 3) return;
        const coords = w.ring.map(([la, ln]) => [Number(ln.toFixed(6)), Number(la.toFixed(6))]);
        if (coords[0][0] !== coords[coords.length - 1][0] || coords[0][1] !== coords[coords.length - 1][1]) {
          coords.push(coords[0]);
        }
        features.push({
          type: "Feature",
          properties: { layer: "XaPhuong", id: w.MaXP, name: w.TenXP, destCount: w.destCount || 0 },
          geometry: { type: "Polygon", coordinates: [coords] }
        });
      });
    }

    if (showDests) {
      const list = pins.some(p => p.kind === "DD") && ctx.mode !== "OVERVIEW"
        ? pins.filter(p => p.kind === "DD")
        : destinations.map(d => ({
            id: d.MaDDDV,
            title: d.TenDDDV,
            sub: `${d.TenLoaiDDDV || d.MaLoaiDDDV} • ${d.TenXP || d.MaXP} • ${d.GioMo}–${d.GioDong} (${d.SoGioMoCua}h) • ${fmtGiaVe(d.GiaVe)}`,
            lat: d.lat,
            lng: d.lng,
            category: d.MaLoaiDDDV,
            giaVe: d.GiaVe
          }));
      list.forEach(p => {
        features.push({
          type: "Feature",
          properties: { layer: "DiemDenDichVu", id: p.id, name: p.title, info: p.sub || "", category: p.category || "", giaVe: p.giaVe ?? 0 },
          geometry: { type: "Point", coordinates: [Number(p.lng.toFixed(6)), Number(p.lat.toFixed(6))] }
        });
      });
    }

    if (showPartners && partners.length) {
      partners.forEach(p => {
        features.push({
          type: "Feature",
          properties: { layer: "DVDiKem", id: p.MaDVDK, name: p.TenDVDK, info: `${p.TenLoaiDVDK || p.MaLoaiDVDK} • ${p.TenXP || p.MaXP} • ${fmtMoney(p.ChiPhi)}` },
          geometry: { type: "Point", coordinates: [Number(p.lng.toFixed(6)), Number(p.lat.toFixed(6))] }
        });
      });
    }

    if (showRoutes && segItems.length) {
      segItems.forEach((it, idx) => {
        if (!it || !it.pts || it.pts.length < 2) return;
        features.push({
          type: "Feature",
          properties: { layer: "RouteSegment", index: idx + 1, mode: it.kind, label: it.seg?.label || `Chặng ${idx + 1}` },
          geometry: { type: "LineString", coordinates: it.pts.map(([la, ln]) => [Number(ln.toFixed(6)), Number(la.toFixed(6))]) }
        });
      });
    }

    if (format === "geojson") {
      return JSON.stringify({ type: "FeatureCollection", name: title || "NhaTrang_GIS", features }, null, 2);
    }

    if (format === "kml") {
      const placemarks = features.map(f => {
        const g = f.geometry;
        let geomXml = "";
        if (g.type === "Point") {
          geomXml = `<Point><coordinates>${g.coordinates[0]},${g.coordinates[1]},0</coordinates></Point>`;
        } else if (g.type === "LineString") {
          geomXml = `<LineString><coordinates>${g.coordinates.map(c => `${c[0]},${c[1]},0`).join(" ")}</coordinates></LineString>`;
        } else if (g.type === "Polygon") {
          geomXml = `<Polygon><outerBoundaryIs><LinearRing><coordinates>${g.coordinates[0].map(c => `${c[0]},${c[1]},0`).join(" ")}</coordinates></LinearRing></outerBoundaryIs></Polygon>`;
        }
        return `<Placemark><name>${xmlEsc(f.properties.name || f.properties.label || f.properties.id)}</name><description>${xmlEsc(f.properties.info || f.properties.layer)}</description>${geomXml}</Placemark>`;
      }).join("\n    ");
      return `<?xml version="1.0" encoding="UTF-8"?>\n<kml xmlns="http://www.opengis.net/kml/2.2">\n  <Document>\n    <name>${xmlEsc(title || "Nha Trang GIS Export")}</name>\n    ${placemarks}\n  </Document>\n</kml>`;
    }

    // GPX
    const wpts = features.filter(f => f.geometry.type === "Point").map(f =>
      `<wpt lat="${f.geometry.coordinates[1]}" lon="${f.geometry.coordinates[0]}"><name>${xmlEsc(f.properties.name || f.properties.id)}</name><desc>${xmlEsc(f.properties.info)}</desc></wpt>`
    ).join("\n  ");
    const trks = features.filter(f => f.geometry.type === "LineString").map(f =>
      `<trk><name>${xmlEsc(f.properties.label)}</name><trkseg>${f.geometry.coordinates.map(c => `<trkpt lat="${c[1]}" lon="${c[0]}"></trkpt>`).join("")}</trkseg></trk>`
    ).join("\n  ");
    return `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="Dokkaebi Travel Nha Trang Maritime Studio" xmlns="http://www.topografix.com/GPX/1/1">\n  ${wpts}\n  ${trks}\n</gpx>`;
  }

  function triggerBlobDownload(filename, content, mime) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  // --------------------------------------------------------------------------
  // REAL GIS WORKBENCH VIEW
  // --------------------------------------------------------------------------
  window.renderGisWorkbenchView = async function renderGisWorkbenchView(root, arg = "DD_ALL") {
    await refreshLookups();
    const s = state.session || {};
    const isGuest = Boolean(s.isGuest);
    const isAdmin = s.isAdmin === true;

    const [layersData, lts] = await Promise.all([
      loadGisLayers(false),
      isGuest ? Promise.resolve([]) : api("GET", "/api/itineraries")
    ]);

    const allowedLts = isGuest
      ? []
      : (s.isKH && s.maKH ? lts.filter(x => !x.MaKH || x.MaKH === s.maKH) : lts);
    const hasDraft = Boolean(state.draftItinerary) && !isGuest;

    const modeOpts = [
      `<option value="OVERVIEW">1. Tổng quan Điểm đến dịch vụ</option>`,
      ...(!isGuest ? [
        `<option value="ITINERARY">2. Lộ trình theo Mã LT</option>`,
        `<option value="CUSTOMER">3. Tổng hợp ĐĐDV theo Khách hàng</option>`
      ] : []),
      ...(isAdmin ? [
        `<option value="PARTNERS">4. Đối tác dịch vụ đi kèm</option>`,
        `<option value="WARDS">5. Ranh giới 11 Xã/Phường</option>`
      ] : [])
    ];

    const ltOpts = [
      ...(hasDraft ? [`<option value="DRAFT_PREVIEW">Bản nháp chưa lưu</option>`] : []),
      ...allowedLts.map(x => {
        const custName = x.TenKhach || x.TenKH || x.MaKH || "";
        const datePart = x.NgayBD ? fmtDateVn(x.NgayBD) : "";
        const kmPart = x.QuangDuong ? `${Number(x.QuangDuong).toFixed(1)} km` : "";
        const meta = [datePart, kmPart].filter(Boolean).join(" • ");
        return `<option value="LT:${esc(x.MaLT)}">${esc(x.MaLT)} — ${esc(custName)}${meta ? ` • ${esc(meta)}` : ""}</option>`;
      })
    ];

    const khOpts = (s.isAdmin || s.isNV)
      ? (state.lookups?.khachHang || []).map(k => `<option value="KH:${esc(k.MaKH)}">${esc(k.MaKH)} — ${esc(k.HoTen)}</option>`)
      : (s.isKH && s.maKH
          ? [`<option value="KH:${esc(s.maKH)}">Lịch trình của tôi</option>`]
          : []);

    const catPills = [
      { code: "", label: "Tất cả" },
      { code: "DT", label: "DT" },
      { code: "BD", label: "BD" },
      { code: "AT", label: "AT" },
      { code: "GT", label: "GT" },
      { code: "TB", label: "TB" },
      { code: "MS", label: "MS" }
    ];

    const workbenchHtml = `
      <div class="gis-workbench">
        <div class="gis-toolbar">
          <div class="gis-toolbar-group">
            <button class="btn btn-outline btn-sm" id="gisToggleLeft" title="Ẩn/Hiện bảng Lớp bản đồ & Công cụ GIS">
              ${ico("layers", 15)} Lớp &amp; Công cụ
            </button>
            ${hasDraft ? `<button class="btn btn-accent btn-sm" id="mapBackDraft">${ico("chevronLeft", 14)} Quay lại Bản nháp</button>` : ""}
            <select id="mapMode" title="Chế độ dữ liệu GIS">${modeOpts.join("")}</select>
            <span id="mapLtWrap" class="hidden">
              <select id="mapLtSel" title="Chọn Mã lịch trình">${ltOpts.length ? ltOpts.join("") : `<option value="">Chưa có lịch trình</option>`}</select>
            </span>
            <span id="mapKhWrap" class="hidden">
              <select id="mapKhSel" ${s.isKH ? "disabled" : ""} title="Chọn Khách hàng">${khOpts.length ? khOpts.join("") : `<option value="">Chưa có khách hàng</option>`}</select>
            </span>
          </div>

          <div class="gis-toolbar-group">
            <button class="btn btn-teal btn-sm" id="gisLiveGpsBtn" title="Bật/tắt định vị GPS cá nhân thời gian thực">${ico("target", 14)} Vị trí thực</button>
            <button class="btn btn-outline btn-sm" id="gisSimMoveBtn" title="Mô phỏng chuyển động trên bản đồ">${ico("route", 14)} Mô phỏng di chuyển</button>
            <select id="mapLayer" title="Chọn lớp nền bản đồ">
              <option value="google">Google Maps</option>
              <option value="googleSat">Google Vệ tinh</option>
              <option value="esri">Esri Street Map</option>
              <option value="osm">OpenStreetMap</option>
              <option value="offline">Bản đồ Ngoại tuyến</option>
            </select>
            <div class="gis-dropdown">
              <button class="btn btn-outline btn-sm" id="gisExportBtn">${ico("download", 14)} Xuất GIS ▾</button>
              <div class="gis-dropdown-menu hidden" id="gisExportMenu">
                <button class="gis-dropdown-item" data-fmt="geojson"><span>GeoJSON</span><span class="badge badge-blue">.geojson</span></button>
                <button class="gis-dropdown-item" data-fmt="kml"><span>Google Earth KML</span><span class="badge badge-teal">.kml</span></button>
                <button class="gis-dropdown-item" data-fmt="gpx"><span>GPS Exchange GPX</span><span class="badge badge-orange">.gpx</span></button>
              </div>
            </div>
            <button class="btn btn-blue btn-sm" id="mapReload" title="Tải lại dữ liệu GIS">${ico("refresh", 14)}</button>
            <button class="btn btn-outline btn-sm" id="gisToggleRight" title="Ẩn/Hiện bảng Chỉ dẫn & Phân tích">
              ${ico("sliders", 15)} Thanh tra
            </button>
          </div>
        </div>

        <div class="gis-workspace">
          <!-- Left GIS TOC & Spatial Tools Drawer -->
          <aside class="gis-drawer-left" id="gisLeftDrawer">
            <div class="mob-drawer-head">
              <strong>Lớp bản đồ &amp; Công cụ GIS</strong>
              <button type="button" class="btn btn-outline btn-xs" id="mobGisCloseLeft">${ico("x", 13)} Đóng</button>
            </div>
            <div class="gis-section">
              <div class="gis-section-title">
                <span>Lớp bản đồ</span>
                <span class="badge badge-blue">${layersData.wards.length} XP</span>
              </div>

              <div class="toc-item">
                <label class="toc-check">
                  <input type="checkbox" id="tocWards" checked />
                  <span>Ranh giới 11 Xã/Phường</span>
                </label>
                <div class="toc-sub-row">
                  <span>Độ mờ:</span>
                  <input type="range" id="tocWardOpacity" min="10" max="85" value="35" />
                  <span id="tocWardOpVal" class="tabular" style="min-width:30px;text-align:right">35%</span>
                </div>
                <div class="choropleth-legend" title="Mật độ điểm đến theo Xã/Phường">
                  <div class="choro-chip"><span class="choro-swatch" style="background:#E2E8F0"></span>0</div>
                  <div class="choro-chip"><span class="choro-swatch" style="background:#BAE6FD"></span>1–2</div>
                  <div class="choro-chip"><span class="choro-swatch" style="background:#38BDF8"></span>3–4</div>
                  <div class="choro-chip"><span class="choro-swatch" style="background:#0284C7"></span>5+</div>
                </div>
              </div>

              <div class="toc-item">
                <label class="toc-check">
                  <input type="checkbox" id="tocDests" checked />
                  <span>Điểm đến dịch vụ</span>
                </label>
                <div class="pill-filter-row" id="tocCatPills">
                  ${catPills.map((c, idx) => `<button type="button" class="cat-pill ${idx === 0 ? "active" : ""}" data-cat="${c.code}">${c.label}</button>`).join("")}
                </div>
              </div>

              ${layersData.isAdmin ? `
              <div class="toc-item" id="tocPartnersItem">
                <label class="toc-check">
                  <input type="checkbox" id="tocPartners" />
                  <span>Đối tác dịch vụ đi kèm</span>
                </label>
              </div>` : ""}

              <div class="toc-item">
                <label class="toc-check">
                  <input type="checkbox" id="tocRoutes" checked />
                  <span>Tuyến đường / Biển / Cáp treo</span>
                </label>
              </div>

              <div class="toc-item">
                <label class="toc-check">
                  <input type="checkbox" id="tocHeat" />
                  <span>Bản đồ nhiệt mật độ</span>
                </label>
              </div>
            </div>

            <div class="gis-section">
              <div class="gis-section-title">
                <span>Công cụ GIS</span>
                <button class="btn btn-ghost btn-xs" id="gisClearAnalysis" title="Xóa kết quả đo & vùng đệm">${ico("trash", 12)} Xóa</button>
              </div>
              <div class="spatial-tool-grid" id="gisToolGrid">
                <button type="button" class="tool-btn active" data-tool="identify">${ico("target", 14)} Tra cứu</button>
                <button type="button" class="tool-btn" data-tool="buffer">${ico("compass", 14)} Vùng đệm</button>
                <button type="button" class="tool-btn" data-tool="measureDist">${ico("ruler", 14)} Đo độ dài</button>
                <button type="button" class="tool-btn" data-tool="measureArea">${ico("polygon", 14)} Đo diện tích</button>
              </div>

              <div id="gisBufferOpts" class="hidden" style="margin-top:9px">
                <div style="font-size:11px;font-weight:700;color:var(--text-muted);margin-bottom:5px">Bán kính quét:</div>
                <div class="pill-filter-row" id="gisRadiusPills">
                  ${[0.5, 1, 2, 3, 5].map(km => `<button type="button" class="cat-pill ${km === 2 ? "active" : ""}" data-km="${km}">${km} km</button>`).join("")}
                </div>
                <div style="font-size:11px;color:var(--text-subtle);margin-top:6px">Bấm vào bản đồ hoặc nút trong popup để quét vùng đệm.</div>
              </div>
            </div>
          </aside>

          <!-- Central Leaflet Canvas -->
          <div class="gis-canvas-wrap">
            <div class="map-box" id="leafletMap"></div>
            <div class="gis-float-readout hidden" id="gisFloatReadout"></div>
            <div class="mob-gis-action-bar" id="mobGisActionBar">
              <button type="button" class="mob-gis-act-btn" id="mobGisBtnLayers">${ico("layers", 15)}<span>Lớp</span></button>
              <button type="button" class="mob-gis-act-btn" id="mobGisBtnBuffer">${ico("compass", 15)}<span>Vùng đệm</span></button>
              <button type="button" class="mob-gis-act-btn" id="mobGisBtnMeasure">${ico("ruler", 15)}<span>Đo đạc</span></button>
              <button type="button" class="mob-gis-act-btn primary" id="mobGisBtnSheet">${ico("sliders", 15)}<span>Chi tiết ▲</span></button>
            </div>
          </div>

          <!-- Right Spatial Inspector & Directions Drawer -->
          <aside class="gis-drawer-right" id="gisRightDrawer">
            <div class="gis-inspector-head">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px">
                <div style="font-size:12.5px;font-weight:800;color:var(--navy-900);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;flex:1" id="mapSummaryTitle">
                  Bản đồ GIS Nha Trang
                </div>
                <button type="button" class="btn btn-outline btn-xs mob-only-inline" id="mobGisCloseRight" title="Thu gọn bảng chi tiết">${ico("x", 13)} Thu gọn</button>
              </div>
              <div class="tab-bar" style="width:100%;display:grid;grid-template-columns:1fr 1fr;margin-bottom:8px">
                <button type="button" class="tab-btn active" id="gisTabBtnDir">Chỉ dẫn &amp; Điểm đến</button>
                <button type="button" class="tab-btn" id="gisTabBtnAna">Phân tích không gian</button>
              </div>
            </div>

            <div class="gis-inspector-body" id="gisTabDir">
              <div id="mapDirectionsWrap" class="map-directions-wrap hidden">
                <div class="map-dir-header">
                  <span>${ico("route", 14)} Hướng dẫn lối đi</span>
                  <button class="btn btn-outline btn-xs hidden" id="mapOsrmBtn" title="Tinh chỉnh đường bộ theo OSRM trực tuyến">OSRM</button>
                </div>
                <div id="mapDirectionsList" class="map-directions-list"></div>
              </div>

              <div class="table-wrap map-points-wrap">
                <table class="data-table">
                  <thead><tr><th>#</th><th>Tên địa điểm</th><th>Thông tin</th></tr></thead>
                  <tbody id="mapListTb"></tbody>
                </table>
              </div>

              <pre id="mapDetail" class="map-detail-box"></pre>
              <div class="action-row" style="margin-top:0">
                <button class="btn btn-blue btn-sm" id="mapGMapBtn">${ico("external", 13)} Google Maps</button>
                <button class="btn btn-accent btn-sm hidden" id="mapOpenObjBtn">${ico("edit", 13)} Mở quản lý</button>
              </div>
            </div>

            <div class="gis-inspector-body hidden" id="gisTabAna">
              <div id="gisSpatialEmpty" class="spatial-report-card" style="text-align:center;color:var(--text-subtle);padding:22px 14px">
                <div style="margin-bottom:6px;color:var(--azure-600)">${ico("compass", 24)}</div>
                <b style="color:var(--navy-900);display:block;margin-bottom:4px">Chưa có phân tích không gian</b>
                Chọn công cụ <b>Tra cứu</b> rồi bấm vào đa giác Xã/Phường, hoặc chọn <b>Vùng đệm (Buffer)</b> rồi bấm lên bản đồ để quét đối tượng lân cận.
              </div>
              <div id="gisSpatialReport" class="hidden"></div>
            </div>
          </aside>
        </div>

        <!-- Bottom GIS Coordinate Bar -->
        <div class="gis-statusbar" id="gisStatusBar">
          <span>WGS84: <b id="sbWgs">12.2405°N, 109.1925°E</b></span>
          <span>DMS: <b id="sbDms">12°14'25.8"N, 109°11'33.0"E</b></span>
          <span>UTM 49N (EPSG:32649): <b id="sbUtm">303455E, 1353762N</b></span>
          <span>Xã/Phường: <b id="sbWard">Đang xác định...</b></span>
          <span>Zoom: <b id="sbZoom">13</b></span>
        </div>
      </div>`;

    renderShell(
      {
        title: "GIS Workbench & Phân tích không gian TP. Nha Trang",
        sub: "Hệ tọa độ WGS84 / UTM Zone 49N • 11 Xã/Phường • Buffer • Đo đạc & Xuất GeoJSON/KML/GPX",
        fullBleed: true
      },
      workbenchHtml
    );

    // References
    const selMode = document.getElementById("mapMode");
    const ltWrap = document.getElementById("mapLtWrap");
    const selLt = document.getElementById("mapLtSel");
    const khWrap = document.getElementById("mapKhWrap");
    const selKh = document.getElementById("mapKhSel");
    const dirWrap = document.getElementById("mapDirectionsWrap");
    const dirList = document.getElementById("mapDirectionsList");
    const osrmBtn = document.getElementById("mapOsrmBtn");
    const leftDrawer = document.getElementById("gisLeftDrawer");
    const rightDrawer = document.getElementById("gisRightDrawer");
    const floatReadout = document.getElementById("gisFloatReadout");

    // Resolve initial mode from arg
    const rawArg = String(arg || "DD_ALL").trim();
    let initMode = "OVERVIEW";
    let initLt = "";
    let initKh = "";
    let focusDestId = "";

    if (rawArg.startsWith("DD:") && rawArg.length > 3) {
      initMode = "OVERVIEW";
      focusDestId = rawArg.slice(3);
    } else if (rawArg === "DRAFT_PREVIEW" && !isGuest) {
      initMode = "ITINERARY";
      initLt = hasDraft ? "DRAFT_PREVIEW" : "";
    } else if (rawArg.startsWith("LT:") && !isGuest) {
      initMode = "ITINERARY";
      initLt = rawArg;
    } else if (rawArg === "ITINERARY" && !isGuest) {
      initMode = "ITINERARY";
    } else if (rawArg.startsWith("KH:") && !isGuest) {
      initMode = "CUSTOMER";
      initKh = (s.isKH && s.maKH) ? ("KH:" + s.maKH) : rawArg;
    } else if (rawArg === "CUSTOMER" && !isGuest) {
      initMode = "CUSTOMER";
    } else if ((rawArg === "DV_ALL" || rawArg === "PARTNERS") && isAdmin) {
      initMode = "PARTNERS";
    } else if ((rawArg === "XP_ALL" || rawArg === "WARDS") && isAdmin) {
      initMode = "WARDS";
    }

    if ([...selMode.options].some(o => o.value === initMode)) selMode.value = initMode;
    if (initLt && [...selLt.options].some(o => o.value === initLt)) selLt.value = initLt;
    if (initKh && [...selKh.options].some(o => o.value === initKh)) selKh.value = initKh;

    const syncContextPickers = () => {
      const m = selMode.value;
      ltWrap.classList.toggle("hidden", m !== "ITINERARY");
      khWrap.classList.toggle("hidden", m !== "CUSTOMER");
      if (m === "ITINERARY" && !selLt.value && selLt.options.length > 0) selLt.selectedIndex = 0;
      if (m === "CUSTOMER" && !selKh.value && selKh.options.length > 0) selKh.selectedIndex = 0;
    };
    syncContextPickers();

    // Init Leaflet Map with smooth Canvas renderer (instant zoom prevents detached pane race)
    const map = L.map("leafletMap", { zoomControl: true, preferCanvas: true, zoomAnimation: false, fadeAnimation: false }).setView(NT_CENTER, 13);
    state.currentMap = map;

    const baseLayers = createBaseLayers();
    const selLayer = document.getElementById("mapLayer");
    let activeKey = navigator.onLine === false ? "offline" : "google";
    selLayer.value = activeKey;
    let curTileLayer = baseLayers[activeKey].addTo(map);
    let tileErrCount = 0;

    const switchTileLayer = (key, silent = false) => {
      const nextKey = baseLayers[key] ? key : "offline";
      if (curTileLayer) map.removeLayer(curTileLayer);
      activeKey = nextKey;
      selLayer.value = nextKey;
      tileErrCount = 0;
      curTileLayer = baseLayers[nextKey].addTo(map);
      if (nextKey === "offline" && map.getZoom() < 11) map.setZoom(12);
      if (osrmBtn) {
        const hasRoadSegs = segItems.some(it => it && it.kind === "road");
        osrmBtn.classList.toggle("hidden", !activeDirections.length || !hasRoadSegs || navigator.onLine === false || activeKey === "offline");
      }
      if (!silent && nextKey === "offline") showToast("Đang hiển thị Bản đồ Offline Nha Trang (214 tiles).", "ok");
    };

    Object.entries(baseLayers).forEach(([key, layer]) => {
      if (key === "offline") return;
      layer.on("tileerror", () => {
        if (activeKey !== key) return;
        tileErrCount++;
        if (tileErrCount >= 3) {
          switchTileLayer("offline", true);
          showToast("Không tải được lớp trực tuyến — đã tự chuyển sang Bản đồ Offline Nha Trang.", "ok");
        }
      });
    });
    selLayer.onchange = (e) => switchTileLayer(e.target.value, true);

    // Layer Groups
    const wardGroup = L.layerGroup().addTo(map);
    const routeGroup = L.layerGroup().addTo(map);
    const destGroup = L.layerGroup().addTo(map);
    const partnerGroup = L.layerGroup();
    const highlightGroup = L.layerGroup().addTo(map);
    const analysisGroup = L.layerGroup().addTo(map);
    const heatLayer = new OfflineHeatmapLayer([], { radius: 36 });

    // Workbench State
    let curPin = null;
    let markers = [];
    let currentPins = [];
    let segItems = [];
    let activeDirections = [];
    let activeTool = "identify";
    let bufferRadiusKm = 2;
    let activeCatFilter = "";
    let wardOpacity = 0.35;
    let measurePoints = [];
    let selectedWardPoly = null;

    // Inspector Tabs
    const switchInspectorTab = (tab) => {
      const isDir = tab === "dir";
      document.getElementById("gisTabBtnDir").classList.toggle("active", isDir);
      document.getElementById("gisTabBtnAna").classList.toggle("active", !isDir);
      document.getElementById("gisTabDir").classList.toggle("hidden", !isDir);
      document.getElementById("gisTabAna").classList.toggle("hidden", isDir);
    };
    document.getElementById("gisTabBtnDir").onclick = () => switchInspectorTab("dir");
    document.getElementById("gisTabBtnAna").onclick = () => switchInspectorTab("ana");

    // Drawer Toggles (Desktop + Mobile Sheet/Drawer)
    const isMobViewport = () => window.matchMedia && window.matchMedia("(max-width: 820px)").matches;
    const syncMobGisSheetBtn = () => {
      const btn = document.getElementById("mobGisBtnSheet");
      if (!btn) return;
      const open = rightDrawer.classList.contains("mob-sheet-open");
      btn.querySelector("span").textContent = open ? "Thu gọn ▼" : "Chi tiết ▲";
    };
    const openMobRightSheet = () => {
      if (!isMobViewport()) return;
      leftDrawer.classList.remove("mob-sheet-open");
      rightDrawer.classList.remove("collapsed");
      rightDrawer.classList.add("mob-sheet-open");
      syncMobGisSheetBtn();
    };
    document.getElementById("gisToggleLeft").onclick = () => {
      if (isMobViewport()) {
        rightDrawer.classList.remove("mob-sheet-open");
        leftDrawer.classList.toggle("mob-sheet-open");
        syncMobGisSheetBtn();
      } else {
        leftDrawer.classList.toggle("collapsed");
      }
      setTimeout(() => map.invalidateSize(), 200);
    };
    document.getElementById("gisToggleRight").onclick = () => {
      if (isMobViewport()) {
        leftDrawer.classList.remove("mob-sheet-open");
        rightDrawer.classList.toggle("mob-sheet-open");
        syncMobGisSheetBtn();
      } else {
        rightDrawer.classList.toggle("collapsed");
      }
      setTimeout(() => map.invalidateSize(), 200);
    };
    document.getElementById("mobGisCloseLeft")?.addEventListener("click", () => {
      leftDrawer.classList.remove("mob-sheet-open");
    });
    document.getElementById("mobGisCloseRight")?.addEventListener("click", () => {
      rightDrawer.classList.remove("mob-sheet-open");
      syncMobGisSheetBtn();
    });
    document.getElementById("mobGisBtnLayers")?.addEventListener("click", () => {
      rightDrawer.classList.remove("mob-sheet-open");
      leftDrawer.classList.toggle("mob-sheet-open");
      syncMobGisSheetBtn();
    });
    document.getElementById("mobGisBtnBuffer")?.addEventListener("click", () => {
      leftDrawer.classList.remove("mob-sheet-open");
      rightDrawer.classList.remove("mob-sheet-open");
      syncMobGisSheetBtn();
      const next = activeTool === "buffer" ? "identify" : "buffer";
      setActiveTool(next);
      document.getElementById("mobGisBtnBuffer").classList.toggle("active", next === "buffer");
      document.getElementById("mobGisBtnMeasure")?.classList.remove("active");
      showToast(next === "buffer" ? `Chạm vào bản đồ để quét vùng đệm ${bufferRadiusKm} km.` : "Đã trở về chế độ Tra cứu.", "ok");
    });
    document.getElementById("mobGisBtnMeasure")?.addEventListener("click", () => {
      leftDrawer.classList.remove("mob-sheet-open");
      rightDrawer.classList.remove("mob-sheet-open");
      syncMobGisSheetBtn();
      const next = activeTool === "measureDist" ? "measureArea" : (activeTool === "measureArea" ? "identify" : "measureDist");
      setActiveTool(next);
      document.getElementById("mobGisBtnMeasure").classList.toggle("active", next !== "identify");
      document.getElementById("mobGisBtnBuffer")?.classList.remove("active");
      const msg = next === "measureDist" ? "Chế độ Đo độ dài: chạm các điểm trên bản đồ." : (next === "measureArea" ? "Chế độ Đo diện tích (ha): chạm >= 3 điểm." : "Đã tắt đo đạc.");
      showToast(msg, "ok");
    });
    document.getElementById("mobGisBtnSheet")?.addEventListener("click", () => {
      leftDrawer.classList.remove("mob-sheet-open");
      rightDrawer.classList.toggle("mob-sheet-open");
      syncMobGisSheetBtn();
    });

    // Export Dropdown
    const exportBtn = document.getElementById("gisExportBtn");
    const exportMenu = document.getElementById("gisExportMenu");
    exportBtn.onclick = (e) => {
      e.stopPropagation();
      exportMenu.classList.toggle("hidden");
    };
    if (window.__gisDocClickHandler) {
      document.removeEventListener("click", window.__gisDocClickHandler);
    }
    window.__gisDocClickHandler = () => {
      const m = document.getElementById("gisExportMenu");
      if (m) m.classList.add("hidden");
    };
    document.addEventListener("click", window.__gisDocClickHandler);

    exportMenu.querySelectorAll("[data-fmt]").forEach(btn => {
      btn.onclick = async (e) => {
        e.stopPropagation();
        exportMenu.classList.add("hidden");
        const format = btn.dataset.fmt;
        const mode = selMode.value;
        const filename = `NhaTrang_GIS_${mode}_${new Date().toISOString().slice(0, 10)}.${format}`;
        const filteredDests = activeCatFilter
          ? layersData.destinations.filter(d => d.MaLoaiDDDV === activeCatFilter)
          : layersData.destinations;
        const content = buildGisExportContent(format, {
          wards: layersData.wards,
          destinations: filteredDests,
          partners: layersData.partners,
          pins: currentPins,
          segItems,
          showWards: document.getElementById("tocWards").checked,
          showDests: document.getElementById("tocDests").checked,
          showPartners: Boolean(document.getElementById("tocPartners")?.checked),
          showRoutes: document.getElementById("tocRoutes").checked,
          mode,
          title: document.getElementById("mapSummaryTitle").textContent
        });
        const mime = format === "geojson" ? "application/geo+json;charset=utf-8" : "application/xml;charset=utf-8";
        try {
          const res = await api("POST", "/api/gis/save-export", { format, filename, content });
          if (res && res.saved) {
            showToast(`Đã lưu tệp GIS: ${res.path || filename}`, "ok");
            return;
          }
        } catch {
          // Fallback to Blob download when native save is unavailable or returns saved: false
        }
        triggerBlobDownload(filename, content, mime);
        showToast(`Đã tải xuống tệp ${filename}`, "ok");
      };
    });

    // Bottom Status Bar live cursor tracking
    const updateStatusCoords = (lat, lng) => {
      document.getElementById("sbWgs").textContent = `${lat.toFixed(4)}°N, ${lng.toFixed(4)}°E`;
      document.getElementById("sbDms").textContent = `${toDms(lat, true)}, ${toDms(lng, false)}`;
      const utm = toUtm49N(lat, lng);
      document.getElementById("sbUtm").textContent = `${utm.easting}E, ${utm.northing}N`;
      const ward = findWardAt(lat, lng, layersData.wards);
      document.getElementById("sbWard").textContent = ward ? `${ward.TenXP} (${ward.MaXP})` : "Ngoài ranh giới";
      document.getElementById("sbZoom").textContent = String(map.getZoom());
    };
    map.on("mousemove", (ev) => updateStatusCoords(ev.latlng.lat, ev.latlng.lng));
    map.on("zoomend", () => { document.getElementById("sbZoom").textContent = String(map.getZoom()); });
    updateStatusCoords(NT_CENTER[0], NT_CENTER[1]);

    // ------------------------------------------------------------------------
    // Choropleth Ward Polygons Layer
    // ------------------------------------------------------------------------
    const wardColor = (cnt) => {
      if (cnt >= 5) return "#0284C7";
      if (cnt >= 3) return "#38BDF8";
      if (cnt >= 1) return "#BAE6FD";
      return "#E2E8F0";
    };

    const renderWardsLayer = () => {
      wardGroup.clearLayers();
      selectedWardPoly = null;
      if (!document.getElementById("tocWards").checked) return;

      layersData.wards.forEach(w => {
        if (!w.ring || w.ring.length < 3) return;
        const fillCol = wardColor(w.destCount || 0);
        const poly = L.polygon(w.ring, {
          color: "#0B2545",
          weight: 1.5,
          opacity: 0.75,
          fillColor: fillCol,
          fillOpacity: wardOpacity
        }).addTo(wardGroup);

        poly.bindTooltip(`<b>${esc(w.TenXP)}</b> (${esc(w.MaXP)})<br/>${w.destCount || 0} điểm đến`, { sticky: true });
        poly.on("click", async (ev) => {
          if (activeTool !== "identify") return;
          L.DomEvent.stopPropagation(ev);
          if (selectedWardPoly) {
            try { selectedWardPoly.setStyle({ weight: 1.5, color: "#0B2545" }); } catch {}
          }
          selectedWardPoly = poly;
          poly.setStyle({ weight: 3, color: "#F59E0B" });
          await showWardSpatialReport(w.MaXP);
        });
      });
    };

    const showWardSpatialReport = async (maXP) => {
      rightDrawer.classList.remove("collapsed");
      openMobRightSheet();
      switchInspectorTab("ana");
      const emptyEl = document.getElementById("gisSpatialEmpty");
      const repEl = document.getElementById("gisSpatialReport");
      emptyEl.classList.add("hidden");
      repEl.classList.remove("hidden");
      repEl.innerHTML = `<div style="padding:14px;color:var(--text-subtle)">Đang phân tích đa giác ${esc(maXP)}...</div>`;

      try {
        const rep = await queryWardReport(maXP, layersData);
        const repMaXP = rep.maXP || rep.MaXP || maXP;
        const repTenXP = rep.tenXP || rep.TenXP || repMaXP;
        const repArea = rep.areaKm2 ?? 0;
        const repPeri = rep.perimeterKm ?? 0;
        const repDens = rep.density ?? rep.densityPerKm2 ?? 0;
        const catEntries = Object.entries(rep.countsByCat || rep.categories || {});
        const maxCat = Math.max(1, ...catEntries.map(([, v]) => v));
        const dests = rep.destinations || rep.items || [];
        const parts = rep.partners || rep.services || [];

        repEl.innerHTML = `
          <div class="spatial-report-card">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px">
              <strong style="font-size:14px;color:var(--navy-900)">${esc(repTenXP)} (${esc(repMaXP)})</strong>
              <span class="badge badge-blue">Polygon</span>
            </div>
            <div class="spatial-kpi-grid">
              <div class="spatial-kpi"><strong>${repArea} km²</strong><span>Diện tích</span></div>
              <div class="spatial-kpi"><strong>${repPeri} km</strong><span>Chu vi</span></div>
              <div class="spatial-kpi"><strong>${repDens}</strong><span>ĐĐDV/km²</span></div>
            </div>
            ${catEntries.length ? `
              <div style="margin-top:8px">
                <div style="font-size:11px;font-weight:700;color:var(--text-muted);margin-bottom:5px">Cơ cấu loại hình trong phường:</div>
                ${catEntries.map(([cat, cnt]) => `
                  <div class="bar-row" style="margin-bottom:6px">
                    <div class="bar-row-head"><span>${esc(cat)}</span><span class="tabular">${cnt}</span></div>
                    <div class="bar-track" style="height:6px"><div class="bar-fill" style="width:${Math.round(cnt / maxCat * 100)}%;background:#0284C7"></div></div>
                  </div>`).join("")}
              </div>` : ""}
          </div>
          <div style="font-size:12px;font-weight:800;color:var(--navy-900);margin:8px 0 4px">Điểm đến trong ${esc(repTenXP)} (${dests.length})</div>
          <div class="table-wrap" style="max-height:220px">
            <table class="data-table">
              <thead><tr><th>Mã</th><th>Tên điểm đến</th><th>Giờ mở – đóng</th><th>Giá vé</th></tr></thead>
              <tbody>
                ${dests.length ? dests.map(d => {
                  const pt = resolvePointCoords(d, "ShapeDDDV");
                  const gio = `${(d.GioMo || d.gioMo || "").slice(0, 5)}–${(d.GioDong || d.gioDong || "").slice(0, 5)}`;
                  const soGio = d.SoGioMoCua ?? calcSoGioMoCua(d.GioMo || d.gioMo, d.GioDong || d.gioDong);
                  const loai = d.TenLoaiDDDV || d.tenLoaiDDDV || d.MaLoaiDDDV || "";
                  const tl = d.ThoiLuongThamQuan ?? d.thoiLuongThamQuan ?? 60;
                  const gv = Number(d.GiaVe ?? d.giaVe ?? 0);
                  return `<tr data-zoom-lat="${pt.lat}" data-zoom-lng="${pt.lng}"><td><b>${esc(d.MaDDDV || d.id || "")}</b></td><td>${esc(d.TenDDDV || d.title || "")}${loai ? `<div style="font-size:10.5px;color:var(--text-subtle)">${esc(loai)} • ${esc(tl)}p</div>` : ""}</td><td class="tabular">${esc(gio !== "–" ? gio : "—")}${soGio ? `<div style="font-size:10.5px;color:var(--text-subtle)">${soGio} giờ</div>` : ""}</td><td class="tabular"><b>${esc(fmtGiaVe(gv))}</b></td></tr>`;
                }).join("") : `<tr><td colspan="4" style="text-align:center;padding:12px;color:var(--text-subtle)">Không có điểm đến nào.</td></tr>`}
              </tbody>
            </table>
          </div>
          ${layersData.isAdmin && parts.length ? `
            <div style="font-size:12px;font-weight:800;color:var(--navy-900);margin:8px 0 4px">Dịch vụ đi kèm (${parts.length})</div>
            <div class="table-wrap" style="max-height:150px">
              <table class="data-table">
                <thead><tr><th>Mã</th><th>Dịch vụ đi kèm</th><th>Chi phí</th></tr></thead>
                <tbody>${parts.map(p => {
                  const pt = resolvePointCoords(p, "ShapeDVDK");
                  const loai = p.TenLoaiDVDK || p.tenLoaiDVDK || "";
                  const chiPhi = Number(p.ChiPhi ?? p.chiPhi ?? 0);
                  return `<tr data-zoom-lat="${pt.lat}" data-zoom-lng="${pt.lng}"><td><b>${esc(p.MaDVDK || p.id || "")}</b></td><td>${esc(p.TenDVDK || p.title || "")}${loai ? `<div style="font-size:10.5px;color:var(--text-subtle)">${esc(loai)}</div>` : ""}</td><td class="tabular">${fmtMoney(chiPhi)}</td></tr>`;
                }).join("")}</tbody>
              </table>
            </div>` : ""}`;

        repEl.querySelectorAll("tr[data-zoom-lat]").forEach(tr => {
          tr.onclick = () => map.setView([Number(tr.dataset.zoomLat), Number(tr.dataset.zoomLng)], 16);
        });
      } catch (e) {
        repEl.innerHTML = `<div class="spatial-report-card" style="color:var(--crimson-600)">${esc(e.message)}</div>`;
      }
    };

    // ------------------------------------------------------------------------
    // Buffer & Measurement Spatial Tools
    // ------------------------------------------------------------------------
    const clearAnalysis = () => {
      analysisGroup.clearLayers();
      measurePoints = [];
      floatReadout.classList.add("hidden");
      floatReadout.innerHTML = "";
    };

    const runBufferAt = async (lat, lng) => {
      clearAnalysis();
      rightDrawer.classList.remove("collapsed");
      openMobRightSheet();
      switchInspectorTab("ana");

      L.circle([lat, lng], {
        radius: bufferRadiusKm * 1000,
        color: "#0284C7",
        weight: 2.2,
        dashArray: "6,5",
        fillColor: "#0EA5E9",
        fillOpacity: 0.14
      }).addTo(analysisGroup);

      L.circleMarker([lat, lng], {
        radius: 6,
        color: "#fff",
        weight: 2,
        fillColor: "#E11D48",
        fillOpacity: 1
      }).addTo(analysisGroup);

      floatReadout.classList.remove("hidden");
      floatReadout.innerHTML = `<span>Vùng đệm <b>${bufferRadiusKm} km</b> quanh (${lat.toFixed(4)}, ${lng.toFixed(4)})</span>`;

      const emptyEl = document.getElementById("gisSpatialEmpty");
      const repEl = document.getElementById("gisSpatialReport");
      emptyEl.classList.add("hidden");
      repEl.classList.remove("hidden");
      repEl.innerHTML = `<div style="padding:14px;color:var(--text-subtle)">Đang quét vùng đệm ${bufferRadiusKm} km...</div>`;

      const res = await queryBufferScan(lat, lng, bufferRadiusKm, layersData);
      const items = res.items || res.destinations || res.results || [];
      items.forEach(it => {
        L.circleMarker([it.lat ?? it.ViDo, it.lng ?? it.KinhDo], {
          radius: 7,
          color: "#F59E0B",
          weight: 2.5,
          fillColor: "#0D9488",
          fillOpacity: 0.9
        }).addTo(analysisGroup);
      });

      repEl.innerHTML = `
        <div class="spatial-report-card">
          <div style="display:flex;justify-content:space-between;align-items:center">
            <strong style="color:var(--navy-900)">Kết quả Vùng đệm (${bufferRadiusKm} km)</strong>
            <span class="badge badge-teal tabular">${items.length} điểm</span>
          </div>
          <div style="font-size:11.5px;color:var(--text-subtle);margin-top:4px">
            Tâm quét: ${lat.toFixed(4)}°N, ${lng.toFixed(4)}°E
          </div>
        </div>
        <div class="table-wrap" style="max-height:330px">
          <table class="data-table">
            <thead><tr><th>Điểm</th><th>Đường chim bay</th><th>Đường bộ</th></tr></thead>
            <tbody>
              ${items.length ? items.map(it => {
                const distLabel = it.distM < 1000 ? `${it.distM} m` : `${Number(it.distKm).toFixed(2)} km`;
                const rMins = it.roadMinutes ?? it.roadMins;
                const roadLabel = it.roadKm ? `${Number(it.roadKm).toFixed(2)} km${rMins != null ? ` • ~${rMins}p` : ""}` : "—";
                const priceTag = it.kind === "DD"
                  ? ` • ${fmtGiaVe(it.giaVe ?? it.GiaVe ?? 0)}`
                  : (it.ChiPhi ? ` • ${fmtMoney(it.ChiPhi)}` : "");
                return `<tr data-zoom-lat="${it.lat ?? it.ViDo}" data-zoom-lng="${it.lng ?? it.KinhDo}">
                  <td><b>${esc(it.title || it.TenDDDV)}</b><div style="font-size:10.5px;color:var(--text-subtle)">${esc(it.category || it.TenLoaiDDDV || "")}${esc(priceTag)}</div></td>
                  <td class="tabular">${esc(distLabel)}</td>
                  <td class="tabular">${esc(roadLabel)}</td>
                </tr>`;
              }).join("") : `<tr><td colspan="3" style="text-align:center;padding:14px;color:var(--text-subtle)">Không có địa điểm nào trong bán kính ${bufferRadiusKm} km.</td></tr>`}
            </tbody>
          </table>
        </div>`;

      repEl.querySelectorAll("tr[data-zoom-lat]").forEach(tr => {
        tr.onclick = () => map.setView([Number(tr.dataset.zoomLat), Number(tr.dataset.zoomLng)], 16);
      });
    };

    window.__gisBufferScanHere = (lat, lng) => {
      setActiveTool("buffer");
      runBufferAt(lat, lng);
    };

    const redrawMeasure = () => {
      analysisGroup.clearLayers();
      if (!measurePoints.length) {
        floatReadout.classList.add("hidden");
        return;
      }
      measurePoints.forEach((p, idx) => {
        L.circleMarker(p, {
          radius: 5,
          color: "#fff",
          weight: 2,
          fillColor: idx === 0 ? "#0D9488" : "#F59E0B",
          fillOpacity: 1
        }).addTo(analysisGroup);
      });

      if (activeTool === "measureDist") {
        if (measurePoints.length >= 2) {
          L.polyline(measurePoints, { color: "#0284C7", weight: 3.5, dashArray: "6,5" }).addTo(analysisGroup);
        }
        const km = polylineKm(measurePoints);
        floatReadout.classList.remove("hidden");
        floatReadout.innerHTML = `<span>Đo độ dài (${measurePoints.length} điểm): <b>${km.toFixed(3)} km</b> (${Math.round(km * 1000)} m)</span>`;
      } else if (activeTool === "measureArea") {
        if (measurePoints.length >= 3) {
          L.polygon(measurePoints, { color: "#0D9488", weight: 2.5, fillColor: "#0D9488", fillOpacity: 0.2 }).addTo(analysisGroup);
          const km2 = ringAreaKm2(measurePoints);
          const ha = km2 * 100;
          floatReadout.classList.remove("hidden");
          floatReadout.innerHTML = `<span>Diện tích (${measurePoints.length} đỉnh): <b>${ha.toFixed(2)} ha</b> (${km2.toFixed(3)} km²)</span>`;
        } else {
          if (measurePoints.length === 2) {
            L.polyline(measurePoints, { color: "#0D9488", weight: 2.5, dashArray: "5,5" }).addTo(analysisGroup);
          }
          floatReadout.classList.remove("hidden");
          floatReadout.innerHTML = `<span>Chọn thêm ${3 - measurePoints.length} đỉnh để tính diện tích...</span>`;
        }
      }
    };

    const setActiveTool = (tool) => {
      activeTool = tool;
      document.querySelectorAll("#gisToolGrid .tool-btn").forEach(b => b.classList.toggle("active", b.dataset.tool === tool));
      document.getElementById("gisBufferOpts").classList.toggle("hidden", tool !== "buffer");
      clearAnalysis();
    };

    document.querySelectorAll("#gisToolGrid .tool-btn").forEach(btn => {
      btn.onclick = () => setActiveTool(btn.dataset.tool);
    });
    document.querySelectorAll("#gisRadiusPills .cat-pill").forEach(btn => {
      btn.onclick = () => {
        bufferRadiusKm = Number(btn.dataset.km);
        document.querySelectorAll("#gisRadiusPills .cat-pill").forEach(x => x.classList.toggle("active", x === btn));
      };
    });
    document.getElementById("gisClearAnalysis").onclick = clearAnalysis;

    map.on("click", (ev) => {
      if (activeTool === "buffer") {
        runBufferAt(ev.latlng.lat, ev.latlng.lng);
      } else if (activeTool === "measureDist" || activeTool === "measureArea") {
        measurePoints.push([ev.latlng.lat, ev.latlng.lng]);
        redrawMeasure();
      }
    });

    // ------------------------------------------------------------------------
    // Segment Styling, Popups, Directions & Pin Rendering
    // ------------------------------------------------------------------------
    const getSegmentKind = (seg) => {
      const m = String(seg.mode || "").toLowerCase();
      if (m === "sea") return "sea";
      if (m === "cable") return "cable";
      if (m === "return" || seg.kind === "return" || seg.isReturn || (seg.dashed && m !== "sea" && m !== "cable")) return "return";
      return "road";
    };

    const buildSegTooltip = (seg, kind, pts, idx) => {
      const distKm = (seg.distKm !== undefined && seg.distKm !== null) ? Number(seg.distKm) : polylineKm(pts);
      const speed = kind === "sea" ? 26 : (kind === "cable" ? 24 : 25);
      const mins = (seg.mins !== undefined && seg.mins !== null) ? Number(seg.mins) : Math.max(1, Math.round(distKm / speed * 60));
      const label = seg.label || (kind === "return" ? "Quay về nơi lưu trú" : `Chặng ${idx + 1}`);
      const street = seg.streetSummary || "";
      let transportLine = "";
      if (kind === "sea") transportLine = `Tàu thủy / Cano${street ? " — " + street : " Vịnh Nha Trang"}`;
      else if (kind === "cable") transportLine = `Cáp treo Vinpearl${street ? " — " + street : ""}`;
      else if (street) transportLine = street;
      return `<div><b>${esc(label)}</b>${transportLine ? `<br/>${esc(transportLine)}` : ""}<br/><span>${distKm.toFixed(2)} km • ~${mins} phút</span></div>`;
    };

    const createArrowMarker = (pts, color, tipHtml) => {
      const mid = polylineMidpoint(pts);
      if (!mid) return null;
      const icon = L.divIcon({
        className: "route-arrow-icon",
        html: `<div class="route-arrow" style="background:${esc(color)};transform:rotate(${mid.angleDeg.toFixed(1)}deg)">&gt;</div>`,
        iconSize: [18, 18],
        iconAnchor: [9, 9]
      });
      return L.marker(mid.pos, { icon, interactive: true })
        .bindTooltip(tipHtml, { direction: "top", opacity: 0.96 })
        .addTo(routeGroup);
    };

    const updateObjBtnVisibility = (pin) => {
      const btn = document.getElementById("mapOpenObjBtn");
      if (!btn || !pin) {
        if (btn) btn.classList.add("hidden");
        return;
      }
      const can = ((pin.kind === "HOME" || pin.kind === "DRAFT_HOME") && !isGuest)
        || (pin.kind === "DD" && (s.isAdmin || s.isNV || s.isKH))
        || ((pin.kind === "DV" || pin.kind === "XP") && isAdmin);
      btn.classList.toggle("hidden", !can);
      if (pin.kind === "HOME" || pin.kind === "DRAFT_HOME") btn.textContent = "Mở chi tiết lịch trình";
      else if (pin.kind === "DD" && s.isKH) btn.textContent = "Tra cứu điểm đến";
      else btn.textContent = "Mở quản lý đối tượng";
    };

    const focusPin = (pin, idx) => {
      if (!pin) return;
      curPin = pin;
      document.getElementById("mapDetail").textContent = pin.detail || "";
      document.querySelectorAll("#mapListTb tr[data-idx]").forEach((tr, i) => tr.classList.toggle("selected", i === idx));
      updateObjBtnVisibility(pin);
      map.panTo([pin.lat, pin.lng]);
      if (markers[idx]) markers[idx].openPopup();
    };

    const resolveDirectionPoints = (dir, dIdx) => {
      if (Array.isArray(dir.points) && dir.points.length >= 2) return dir.points;
      if (Array.isArray(dir.segIndices) && dir.segIndices.length) {
        const merged = [];
        dir.segIndices.forEach(si => { if (segItems[si]?.pts?.length) merged.push(...segItems[si].pts); });
        if (merged.length >= 2) return merged;
      }
      const sIdx = dir.segIndex ?? dir.segmentIndex;
      if (sIdx !== undefined && segItems[sIdx]?.pts?.length >= 2) return segItems[sIdx].pts;
      if (segItems[dIdx]?.pts?.length >= 2) return segItems[dIdx].pts;
      if (dir.from && dir.to) return [dir.from, dir.to];
      return [];
    };

    const focusDirectionLeg = (dIdx) => {
      const dir = activeDirections[dIdx];
      if (!dir) return;
      dirList.querySelectorAll(".dir-leg[data-didx]").forEach(el => {
        const isAct = Number(el.dataset.didx) === dIdx;
        el.classList.toggle("active", isAct);
        if (isAct) el.scrollIntoView({ block: "nearest", behavior: "smooth" });
      });
      highlightGroup.clearLayers();
      const pts = resolveDirectionPoints(dir, dIdx);
      if (pts.length >= 2) {
        const col = dir.color || "#0B2545";
        L.polyline(pts, { color: "#F59E0B", weight: 9, opacity: 0.48 }).addTo(highlightGroup);
        L.polyline(pts, { color: col, weight: 4.5, opacity: 0.98 }).addTo(highlightGroup);
        if (isMapAlive()) map.fitBounds(L.latLngBounds(pts), { animate: false, padding: [48, 48], maxZoom: 16 });
      }
    };

    const renderDirectionsPanel = (directions) => {
      activeDirections = Array.isArray(directions) ? directions : [];
      if (!activeDirections.length) {
        dirWrap.classList.add("hidden");
        dirList.innerHTML = "";
        osrmBtn.classList.add("hidden");
        return;
      }
      dirWrap.classList.remove("hidden");
      const hasRoadSegs = segItems.some(it => it && it.kind === "road");
      osrmBtn.classList.toggle("hidden", !hasRoadSegs || navigator.onLine === false || activeKey === "offline");

      dirList.innerHTML = activeDirections.map((dir, dIdx) => {
        const dMode = String(dir.mode || "").toLowerCase();
        const isRet = dMode === "return" || Boolean(dir.isReturn);
        const badgeIcon = dMode === "sea" ? ico("ship", 13) : (dMode === "cable" ? ico("route", 13) : (isRet ? ico("refresh", 13) : ico("car", 13)));
        const title = dir.label || dir.title || dir.legLabel || ((dir.fromTitle && dir.toTitle) ? `${dir.fromTitle} → ${dir.toTitle}` : `Chặng ${dIdx + 1}`);
        const distKm = Number(dir.distKm ?? dir.km ?? dir.distanceKm ?? 0);
        const mins = Number(dir.mins ?? dir.minutes ?? 0);
        const summary = dir.streetSummary || dir.summary || "";
        const color = dir.color || "#0B2545";
        const steps = Array.isArray(dir.steps) ? dir.steps : [];
        const stepsHtml = steps.length ? `<ul class="dir-steps">${steps.map(st => `<li>${esc(typeof st === "string" ? st : (st.text || st.instruction || ""))}</li>`).join("")}</ul>` : "";
        const moreHtml = steps.length > 3 ? `<div class="dir-more-hint">Bấm để xem đủ ${steps.length} bước &amp; phóng to...</div>` : "";
        return `
          <div class="dir-leg" data-didx="${dIdx}" style="border-left-color:${esc(color)}">
            <div class="dir-leg-head">
              <span class="dir-leg-title">${badgeIcon}<span>${esc(title)}</span></span>
              <span class="dir-leg-meta">${distKm.toFixed(2)} km${mins > 0 ? ` • ~${mins}p` : ""}</span>
            </div>
            ${summary ? `<div class="dir-leg-summary">${esc(summary)}</div>` : ""}
            ${stepsHtml}
            ${moreHtml}
          </div>`;
      }).join("");

      dirList.querySelectorAll(".dir-leg[data-didx]").forEach(el => {
        el.onclick = () => focusDirectionLeg(Number(el.dataset.didx));
      });
    };

    const resolveApiTarget = () => {
      const m = selMode.value;
      if (m === "OVERVIEW") return "DD_ALL";
      if (m === "PARTNERS") return isAdmin ? "DV_ALL" : "DD_ALL";
      if (m === "WARDS") return isAdmin ? "XP_ALL" : "DD_ALL";
      if (m === "ITINERARY") return selLt.value || "";
      if (m === "CUSTOMER") return selKh.value || "";
      return "DD_ALL";
    };

    // Sync Admin Partners overlay toggle
    const syncPartnerOverlay = () => {
      partnerGroup.clearLayers();
      const cb = document.getElementById("tocPartners");
      if (!cb || !cb.checked || !layersData.isAdmin) {
        if (map.hasLayer(partnerGroup)) map.removeLayer(partnerGroup);
        return;
      }
      layersData.partners.forEach(p => {
        const mk = L.circleMarker([p.lat, p.lng], {
          radius: 6,
          color: "#fff",
          weight: 1.5,
          fillColor: "#0D9488",
          fillOpacity: 0.9
        }).bindPopup(`
          <div style="min-width:170px">
            <b>${esc(p.TenDVDK)}</b> (${esc(p.MaDVDK)})<br/>
            <span style="font-size:11.5px;color:#475569">${esc(p.TenLoaiDVDK || p.MaLoaiDVDK)} • ${esc(p.TenXP || p.MaXP)}</span><br/>
            <span style="font-size:11.5px;color:#0B2545">Chi phí: <b>${fmtMoney(p.ChiPhi || 0)}</b></span><br/>
            <span style="font-size:10.5px;color:#64748B;font-family:monospace">${esc(p.ShapeDVDK || formatWktPoint(p.lng, p.lat))}</span><br/>
            <button type="button" class="btn btn-blue btn-xs" style="margin-top:6px" onclick="window.__gisBufferScanHere(${p.lat},${p.lng})">Quét vùng đệm quanh đây</button>
          </div>
        `);
        mk.addTo(partnerGroup);
      });
      if (!map.hasLayer(partnerGroup)) partnerGroup.addTo(map);
    };

    // Sync Heatmap overlay
    const syncHeatOverlay = () => {
      const on = document.getElementById("tocHeat").checked;
      if (!on) {
        if (map.hasLayer(heatLayer)) map.removeLayer(heatLayer);
        return;
      }
      const pts = (currentPins.length ? currentPins : layersData.destinations).map(p => [p.lat, p.lng]);
      heatLayer.setLatLngs(pts);
      if (!map.hasLayer(heatLayer)) heatLayer.addTo(map);
    };

    // Apply Destination visibility & category filter
    const syncDestinationOverlay = () => {
      const showDests = document.getElementById("tocDests").checked;
      if (!showDests) {
        if (map.hasLayer(destGroup)) map.removeLayer(destGroup);
      } else {
        if (!map.hasLayer(destGroup)) destGroup.addTo(map);
      }
    };

    const syncRouteOverlay = () => {
      const showRoutes = document.getElementById("tocRoutes").checked;
      if (!showRoutes) {
        if (map.hasLayer(routeGroup)) map.removeLayer(routeGroup);
      } else {
        if (!map.hasLayer(routeGroup)) routeGroup.addTo(map);
      }
    };

    let renderSeq = 0;
    const renderMapData = async () => {
      const seq = ++renderSeq;
      syncContextPickers();
      destGroup.clearLayers();
      routeGroup.clearLayers();
      highlightGroup.clearLayers();
      markers = [];
      currentPins = [];
      segItems = [];
      curPin = null;
      updateObjBtnVisibility(null);

      const apiTarget = resolveApiTarget();
      if (!apiTarget) {
        const msg = selMode.value === "ITINERARY"
          ? "Chưa có lịch trình nào để hiển thị trên bản đồ."
          : "Chưa chọn khách hàng để hiển thị trên bản đồ.";
        document.getElementById("mapSummaryTitle").textContent = "Bản đồ GIS Nha Trang (0 điểm)";
        document.getElementById("mapListTb").innerHTML = `<tr><td colspan="3" style="text-align:center;color:var(--text-subtle);padding:16px">${esc(msg)}</td></tr>`;
        document.getElementById("mapDetail").textContent = msg;
        renderDirectionsPanel([]);
        map.setView(NT_CENTER, 13);
        return;
      }

      const mData = (apiTarget === "DRAFT_PREVIEW" && state.draftItinerary)
        ? await api("POST", "/api/itineraries/preview/map", {
            itinerary: state.draftItinerary.header,
            stops: state.draftItinerary.stops.map(s => deriveStopV9(s))
          })
        : await api("GET", `/api/map/${encodeURIComponent(apiTarget)}`);
      if (seq !== renderSeq) return;

      // Normalize pin coords & fallback labels so removed fields never render as undefined
      const destById = new Map(layersData.destinations.map(d => [d.MaDDDV, d]));
      const partById = new Map(layersData.partners.map(p => [p.MaDVDK, p]));
      let pins = (mData.pins || []).map(p => {
        const dd = p.kind === "DD" ? destById.get(p.id) : null;
        const dv = p.kind === "DV" ? partById.get(p.id) : null;
        const lat = Number(p.lat ?? dd?.lat ?? dv?.lat ?? NT_CENTER[0]);
        const lng = Number(p.lng ?? dd?.lng ?? dv?.lng ?? NT_CENTER[1]);
        const giaVe = p.giaVe ?? p.GiaVe ?? dd?.GiaVe;
        let sub = p.sub || "";
        if (!sub) {
          if (dd) sub = `${dd.TenLoaiDDDV || dd.MaLoaiDDDV} • ${dd.TenXP || dd.MaXP} • ${fmtGiaVe(dd.GiaVe)}`;
          else if (dv) sub = `${dv.TenLoaiDVDK || dv.MaLoaiDVDK} • ${fmtMoney(dv.ChiPhi || 0)}`;
        } else if (dd && !sub.includes("Miễn phí") && !sub.includes(" đ")) {
          sub = `${sub} • ${fmtGiaVe(dd.GiaVe)}`;
        }
        let detail = p.detail || "";
        if (!detail && dd) {
          detail = `${dd.TenDDDV} (${dd.MaDDDV})\nLoại: ${dd.TenLoaiDDDV || dd.MaLoaiDDDV} (${dd.ThoiLuongThamQuan || 60} phút)\nXã/Phường: ${dd.TenXP || dd.MaXP}\nGiờ mở cửa: ${dd.GioMo} – ${dd.GioDong} (${dd.SoGioMoCua} giờ)\nGiá vé: ${fmtGiaVe(dd.GiaVe)}\nTọa độ: ${lat.toFixed(4)}°N, ${lng.toFixed(4)}°E\nHình học: ${dd.ShapeDDDV}`;
        } else if (!detail && dv) {
          detail = `${dv.TenDVDK} (${dv.MaDVDK})\nLoại DV: ${dv.TenLoaiDVDK || dv.MaLoaiDVDK}\nChi phí: ${fmtMoney(dv.ChiPhi || 0)}\nXã/Phường: ${dv.TenXP || dv.MaXP}\nTọa độ: ${lat.toFixed(4)}°N, ${lng.toFixed(4)}°E\nHình học: ${dv.ShapeDVDK}`;
        }
        if (p.SoLuongVeDDDV || p.MaDVDK) {
          const slv = p.SoLuongVeDDDV || 1;
          const ttv = p.ThanhTienVe ?? (slv * Number(giaVe || 0));
          const dvLine = p.MaDVDK ? `\nDV đi kèm: ${p.TenDVDK || p.MaDVDK} ×${p.SoLuongDVDK || 1} (${fmtMoney(p.ThanhTienDVDK || 0)})` : "";
          detail += `\nVé đặt: ×${slv} (${fmtMoney(ttv)})${dvLine}`;
        }
        return { ...p, lat, lng, giaVe, dd, dv, sub, detail, color: p.color || "#0B2545" };
      });
      if (activeCatFilter) {
        pins = pins.filter(p => {
          if (p.kind !== "DD") return true;
          const dd = destById.get(p.id);
          return dd ? dd.MaLoaiDDDV === activeCatFilter : true;
        });
      }
      currentPins = pins;

      document.getElementById("mapSummaryTitle").textContent = `${mData.title} (${pins.length} điểm)`;

      (mData.segments || []).forEach((seg, sIdx) => {
        const pts = (Array.isArray(seg.points) && seg.points.length >= 2)
          ? seg.points
          : ((seg.from && seg.to) ? [seg.from, seg.to] : []);
        if (pts.length < 2) {
          segItems.push(null);
          return;
        }
        const kind = getSegmentKind(seg);
        const isWater = kind === "sea" || kind === "cable";
        const isReturn = kind === "return";
        const baseColor = seg.color || (kind === "cable" ? "#8E44AD" : (kind === "sea" ? "#0D9488" : (isReturn ? "#64748B" : "#0B2545")));
        const styleOpts = isWater
          ? { color: baseColor, weight: 3.5, opacity: 0.9, dashArray: "7,6" }
          : (isReturn
              ? { color: baseColor, weight: 2.5, opacity: 0.6, dashArray: "4,6" }
              : { color: baseColor, weight: 4.5, opacity: 0.92 });

        const tipHtml = buildSegTooltip(seg, kind, pts, sIdx);
        const poly = L.polyline(pts, styleOpts)
          .bindTooltip(tipHtml, { sticky: true, direction: "top", opacity: 0.96 })
          .addTo(routeGroup);

        let arrowMk = null;
        if (kind === "road") {
          const distKmVal = (seg.distKm !== undefined && seg.distKm !== null) ? Number(seg.distKm) : polylineKm(pts);
          if (distKmVal >= 0.05) arrowMk = createArrowMarker(pts, baseColor, tipHtml);
        }

        poly.on("click", () => {
          if (!activeDirections.length) return;
          const dMatch = activeDirections.findIndex((d, i) =>
            (Array.isArray(d.segIndices) && d.segIndices.includes(sIdx)) ||
            ((d.segIndex ?? d.segmentIndex ?? i) === sIdx)
          );
          if (dMatch >= 0) focusDirectionLeg(dMatch);
        });
        segItems.push({ poly, pts, seg, kind, color: baseColor, arrowMk, idx: sIdx });
      });

      renderDirectionsPanel(mData.directions || []);

      const tb = document.getElementById("mapListTb");
      if (pins.length === 0) {
        const emptyMsg = apiTarget.startsWith("KH:")
          ? "Chưa có điểm đến dịch vụ nào trong lịch trình đang hoạt động của khách hàng này."
          : "Không có điểm đến nào khớp bộ lọc hiện tại.";
        tb.innerHTML = `<tr><td colspan="3" style="text-align:center;color:var(--text-subtle);padding:16px">${esc(emptyMsg)}</td></tr>`;
        document.getElementById("mapDetail").textContent = emptyMsg;
        map.setView(mData.center || NT_CENTER, 13);
        syncHeatOverlay();
        return;
      }

      tb.innerHTML = pins.map((p, i) => `
        <tr data-idx="${i}">
          <td><b>${esc(p.num)}</b></td>
          <td>${esc(p.title)}</td>
          <td style="font-size:11.5px;color:var(--text-subtle)">${esc(p.sub)}</td>
        </tr>`).join("");

      const bounds = [];
      pins.forEach((p, idx) => {
        bounds.push([p.lat, p.lng]);
        const icon = L.divIcon({
          className: "",
          html: `<div class="num-pin" style="background:${p.color}">${esc(p.num)}</div>`,
          iconSize: [26, 26],
          iconAnchor: [13, 13]
        });
        const dd = p.dd;
        const dv = p.dv;
        const extraLines = dd
          ? `<div style="font-size:11.5px;color:#334155;margin-top:3px">
               <div>${esc(dd.TenLoaiDDDV || dd.MaLoaiDDDV)} (${esc(dd.ThoiLuongThamQuan || 60)}p) • ${esc(dd.TenXP || dd.MaXP)}</div>
               <div>Mở cửa: <b>${esc(dd.GioMo)}–${esc(dd.GioDong)}</b> (${dd.SoGioMoCua} giờ)</div>
               <div>Giá vé: <b style="color:#0D9488">${esc(fmtGiaVe(dd.GiaVe))}</b></div>
               <div style="font-size:10.5px;color:#64748B;font-family:monospace">${p.lat.toFixed(4)}°N, ${p.lng.toFixed(4)}°E • ${esc(dd.ShapeDDDV)}</div>
             </div>`
          : (dv
            ? `<div style="font-size:11.5px;color:#334155;margin-top:3px">
                 <div>${esc(dv.TenLoaiDVDK || dv.MaLoaiDVDK)} • ${esc(dv.TenXP || dv.MaXP)}</div>
                 <div>Chi phí: <b style="color:#0284C7">${esc(fmtMoney(dv.ChiPhi || 0))}</b></div>
                 <div style="font-size:10.5px;color:#64748B;font-family:monospace">${esc(dv.ShapeDVDK)}</div>
               </div>`
            : `<span style="font-size:11.5px;color:#475569">${esc(p.sub)}</span>`);
        const popupHtml = `
          <div style="min-width:195px">
            <b>${esc(p.title)}</b>
            ${extraLines}
            <button type="button" class="btn btn-blue btn-xs" style="margin-top:6px" onclick="window.__gisBufferScanHere(${p.lat},${p.lng})">
              Quét vùng đệm quanh đây
            </button>
          </div>`;
        const mk = L.marker([p.lat, p.lng], { icon })
          .bindPopup(popupHtml)
          .addTo(destGroup);
        mk.on("click", () => focusPin(p, idx));
        markers.push(mk);
      });

      tb.querySelectorAll("tr[data-idx]").forEach(tr => tr.onclick = () => {
        const i = Number(tr.dataset.idx);
        focusPin(pins[i], i);
      });

      if (!isMapAlive()) return;
      if (bounds.length) map.fitBounds(bounds, { animate: false, padding: [36, 36], maxZoom: 15 });
      if (focusDestId && pins.length) {
        const fIdx = pins.findIndex(p => p.id === focusDestId);
        focusDestId = "";
        if (fIdx >= 0) {
          focusPin(pins[fIdx], fIdx);
          if (isMapAlive()) map.setView([pins[fIdx].lat, pins[fIdx].lng], 16, { animate: false });
        } else {
          focusPin(pins[0], 0);
        }
      } else if (pins.length) {
        focusPin(pins[0], 0);
      }
      syncDestinationOverlay();
      syncRouteOverlay();
      syncPartnerOverlay();
      syncHeatOverlay();
      setTimeout(() => { if (isMapAlive()) map.invalidateSize(); }, 60);
    };

    // Wire TOC Controls
    document.getElementById("tocWards").onchange = renderWardsLayer;
    document.getElementById("tocWardOpacity").oninput = (e) => {
      wardOpacity = Number(e.target.value) / 100;
      document.getElementById("tocWardOpVal").textContent = e.target.value + "%";
      renderWardsLayer();
    };
    document.getElementById("tocDests").onchange = syncDestinationOverlay;
    document.getElementById("tocRoutes").onchange = syncRouteOverlay;
    document.getElementById("tocHeat").onchange = syncHeatOverlay;
    const tocPartnersCb = document.getElementById("tocPartners");
    if (tocPartnersCb) tocPartnersCb.onchange = syncPartnerOverlay;

    document.querySelectorAll("#tocCatPills .cat-pill").forEach(btn => {
      btn.onclick = () => {
        activeCatFilter = btn.dataset.cat;
        document.querySelectorAll("#tocCatPills .cat-pill").forEach(x => x.classList.toggle("active", x === btn));
        renderMapData();
      };
    });

    // OSRM Refine
    osrmBtn.onclick = async () => {
      if (navigator.onLine === false || activeKey === "offline") {
        showToast("Đang ở chế độ Offline — dùng lộ trình đường bộ cục bộ.", "warn");
        return;
      }
      const roadItems = segItems.filter(it => it && it.kind === "road" && it.pts.length >= 2);
      if (!roadItems.length) return;
      const seqAtClick = renderSeq;
      osrmBtn.disabled = true;
      osrmBtn.textContent = "OSRM...";
      let refined = 0;
      try {
        for (const item of roadItems) {
          if (seqAtClick !== renderSeq) return;
          const pStart = item.pts[0];
          const pEnd = item.pts[item.pts.length - 1];
          if (havKm(pStart, pEnd) < 0.03) continue;
          const ctrl = new AbortController();
          const timer = setTimeout(() => ctrl.abort(), 3000);
          try {
            const url = `https://router.project-osrm.org/route/v1/driving/${pStart[1]},${pStart[0]};${pEnd[1]},${pEnd[0]}?overview=full&geometries=geojson&steps=true`;
            const resp = await fetch(url, { signal: ctrl.signal });
            if (!resp.ok) continue;
            const json = await resp.json();
            const route = json?.routes?.[0];
            const coords = route?.geometry?.coordinates;
            if (!Array.isArray(coords) || coords.length < 2) continue;

            const newPts = coords.map(([lng, lat]) => [lat, lng]);
            item.pts = newPts;
            item.poly.setLatLngs(newPts);
            const distKm = Number((route.distance / 1000).toFixed(2));
            const mins = Math.max(1, Math.round(route.duration / 60));
            const osrmSteps = [];
            (route.legs?.[0]?.steps || []).forEach(st => {
              if (st.distance < 15) return;
              const stName = st.name ? `theo ${st.name}` : "tiếp tục lộ trình";
              osrmSteps.push(`Đi ${stName} (${Math.round(st.distance)} m)`);
            });
            const updatedSeg = { ...item.seg, distKm, mins };
            const tipHtml = buildSegTooltip(updatedSeg, item.kind, newPts, item.idx);
            item.poly.setTooltipContent(tipHtml);
            if (item.arrowMk) routeGroup.removeLayer(item.arrowMk);
            item.arrowMk = createArrowMarker(newPts, item.color, tipHtml);

            const dirMatch = activeDirections.find(d => (d.segIndex ?? d.segmentIndex) === item.idx) || activeDirections[item.idx];
            if (dirMatch) {
              dirMatch.points = newPts;
              dirMatch.distKm = distKm;
              dirMatch.mins = mins;
              if (osrmSteps.length) dirMatch.steps = osrmSteps;
            }
            refined++;
          } catch {} finally { clearTimeout(timer); }
        }
        if (seqAtClick === renderSeq) {
          if (refined > 0) {
            renderDirectionsPanel(activeDirections);
            showToast(`Đã tinh chỉnh ${refined} chặng đường bộ từ OSRM.`, "ok");
          } else {
            showToast("Không kết nối được OSRM — giữ nguyên dữ liệu đường bộ nội bộ.", "warn");
          }
        }
      } finally {
        osrmBtn.disabled = false;
        osrmBtn.textContent = "OSRM";
      }
    };

    const backDraftBtn = document.getElementById("mapBackDraft");
    if (backDraftBtn) backDraftBtn.onclick = () => navigate("itineraries", "RESTORE_DRAFT");
    selMode.onchange = () => { syncContextPickers(); renderMapData(); };
    selLt.onchange = renderMapData;
    selKh.onchange = renderMapData;
    document.getElementById("mapReload").onclick = async () => {
      await loadGisLayers(true);
      renderWardsLayer();
      await renderMapData();
    };
    document.getElementById("mapGMapBtn").onclick = () => {
      if (!curPin) { showToast("Chưa có điểm nào được chọn!", "warn"); return; }
      api("POST", "/api/native/open-url", { url: `https://www.google.com/maps?q=${curPin.lat},${curPin.lng}` });
    };
    document.getElementById("mapOpenObjBtn").onclick = () => {
      if (!curPin) return;
      if (curPin.kind === "DD") {
        if (s.isAdmin || s.isNV) navigate("destinations", curPin.id);
        else if (s.isKH) navigate("lookup", curPin.id);
      } else if (curPin.kind === "DV" && isAdmin) navigate("catalog", "DVDiKem");
      else if (curPin.kind === "XP" && isAdmin) navigate("catalog", "XaPhuong");
      else if (curPin.kind === "DRAFT_HOME" && !isGuest) navigate("itineraries", "RESTORE_DRAFT");
      else if (curPin.kind === "HOME" && !isGuest) navigate("itineraries", curPin.id);
    };

    // ========================================================================
    // REAL-TIME PERSONAL LOCATION & MOVING TRACKER
    // ========================================================================
    const liveGroup = L.layerGroup().addTo(map);
    const livePeersGroup = L.layerGroup().addTo(map);
    let selfMarker = null;
    let selfAccCircle = null;
    let gpsWatchId = null;
    let capWatchId = null;
    let simTimer = null;
    let peersTimer = null;
    let followUser = true;
    let lastPushTs = 0;

    function getDeviceId() {
      try {
        let did = localStorage.getItem("dkt_device_id");
        if (!did) {
          did = "D" + Math.random().toString(36).slice(2, 10);
          localStorage.setItem("dkt_device_id", did);
        }
        return did;
      } catch { return "WEB"; }
    }

    function isMapAlive() {
      const el = document.getElementById("leafletMap");
      return Boolean(el && document.body.contains(el) && map && map._mapPane && map._loaded);
    }

    function updateSelfMarker(lat, lng, accuracy = 15, speedKmh = 0, heading = 0, pushCloud = true) {
      if (!isMapAlive()) {
        stopLiveTracking();
        stopSimulation();
        return;
      }
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
      if (!selfAccCircle) {
        selfAccCircle = L.circle([lat, lng], {
          radius: Math.max(8, accuracy),
          color: "#0284C7",
          weight: 1.5,
          opacity: 0.45,
          fillColor: "#38BDF8",
          fillOpacity: 0.16
        }).addTo(liveGroup);
      } else {
        selfAccCircle.setLatLng([lat, lng]);
        selfAccCircle.setRadius(Math.max(8, accuracy));
      }

      const tip = `<b>Vị trí của bạn</b><br/>${lat.toFixed(5)}, ${lng.toFixed(5)}<br/>Tốc độ: ${Number(speedKmh || 0).toFixed(1)} km/h • Sai số ~${Math.round(accuracy)}m`;
      if (!selfMarker) {
        const icon = L.divIcon({
          className: "live-gps-wrap",
          html: `<div class="live-gps-beacon"><span class="live-gps-pulse"></span><span class="live-gps-dot"></span></div>`,
          iconSize: [24, 24],
          iconAnchor: [12, 12]
        });
        selfMarker = L.marker([lat, lng], { icon, zIndexOffset: 1000 }).bindPopup(tip).addTo(liveGroup);
      } else {
        selfMarker.setLatLng([lat, lng]);
        selfMarker.setPopupContent(tip);
      }

      if (followUser && isMapAlive()) {
        try { map.panTo([lat, lng], { animate: false }); } catch {}
      }
      if (floatReadout) {
        floatReadout.classList.remove("hidden");
        floatReadout.textContent = `GPS thực: ${lat.toFixed(5)}°, ${lng.toFixed(5)}° • ${Number(speedKmh || 0).toFixed(1)} km/h`;
      }

      if (pushCloud && Date.now() - lastPushTs >= 3500) {
        lastPushTs = Date.now();
        const curLtVal = selMode.value === "ITINERARY" && String(selLt.value || "").startsWith("LT:")
          ? selLt.value.slice(3)
          : "";
        api("POST", "/api/gis/live-location", {
          lat,
          lng,
          accuracy,
          speed: speedKmh,
          heading,
          maLT: curLtVal || null,
          deviceId: getDeviceId()
        }).catch(() => {});
      }
    }

    async function refreshLivePeers() {
      if (isGuest || !isMapAlive()) return;
      try {
        const rows = await api("GET", "/api/gis/live-locations");
        if (!isMapAlive()) return;
        livePeersGroup.clearLayers();
        const myPrefix = s.isKH ? `KH:${s.maKH}` : (s.maNV ? `NV:${s.maNV}` : "");
        (rows || []).forEach(r => {
          if (!r || (myPrefix && r.MaPhien === myPrefix)) return;
          const la = Number(r.ViDo), ln = Number(r.KinhDo);
          if (!Number.isFinite(la) || !Number.isFinite(ln)) return;
          L.circleMarker([la, ln], {
            radius: 7,
            color: "#ffffff",
            weight: 2,
            fillColor: "#0D9488",
            fillOpacity: 0.95
          }).bindTooltip(`${esc(r.HoTen || r.TenDangNhap)} • ${Number(r.TocDoKmh || 0).toFixed(1)} km/h`).addTo(livePeersGroup);
        });
      } catch {}
    }

    async function stopLiveTracking() {
      const btnGps = document.getElementById("gisLiveGpsBtn");
      if (btnGps) btnGps.classList.remove("btn-accent");
      if (gpsWatchId !== null && navigator.geolocation) {
        try { navigator.geolocation.clearWatch(gpsWatchId); } catch {}
        gpsWatchId = null;
      }
      if (capWatchId !== null && window.Capacitor?.Plugins?.Geolocation) {
        try { await window.Capacitor.Plugins.Geolocation.clearWatch({ id: capWatchId }); } catch {}
        capWatchId = null;
      }
      if (peersTimer) {
        clearInterval(peersTimer);
        peersTimer = null;
      }
    }

    function stopSimulation() {
      const btnSim = document.getElementById("gisSimMoveBtn");
      if (btnSim) btnSim.classList.remove("btn-accent");
      if (simTimer) {
        clearInterval(simTimer);
        simTimer = null;
      }
    }

    async function startLiveTracking() {
      stopSimulation();
      followUser = true;
      const btnGps = document.getElementById("gisLiveGpsBtn");
      if (btnGps) btnGps.classList.add("btn-accent");

      if (!peersTimer) {
        refreshLivePeers();
        peersTimer = setInterval(refreshLivePeers, 5000);
      }

      const capGeo = window.Capacitor?.Plugins?.Geolocation;
      if (capGeo && typeof capGeo.watchPosition === "function") {
        try {
          await capGeo.requestPermissions();
          capWatchId = await capGeo.watchPosition({ enableHighAccuracy: true, timeout: 10000, maximumAge: 1000 }, (pos, err) => {
            if (err || !pos?.coords) return;
            const c = pos.coords;
            const spd = c.speed ? c.speed * 3.6 : 0;
            updateSelfMarker(c.latitude, c.longitude, c.accuracy || 12, spd, c.heading || 0, true);
          });
          showToast("Đã bật định vị GPS thời gian thực.", "ok");
          return;
        } catch {}
      }

      if (!navigator.geolocation) {
        showToast("Thiết bị chưa hỗ trợ GPS trình duyệt — hãy dùng nút Mô phỏng di chuyển.", "warn");
        return;
      }
      gpsWatchId = navigator.geolocation.watchPosition(
        (pos) => {
          const c = pos.coords;
          const spd = c.speed ? c.speed * 3.6 : 0;
          updateSelfMarker(c.latitude, c.longitude, c.accuracy || 15, spd, c.heading || 0, true);
        },
        (err) => {
          showToast("Không lấy được tín hiệu GPS (" + (err.message || err.code) + ") — hãy dùng Mô phỏng di chuyển.", "warn");
          stopLiveTracking();
        },
        { enableHighAccuracy: true, maximumAge: 1500, timeout: 10000 }
      );
      showToast("Đã bật theo dõi vị trí cá nhân thời gian thực.", "ok");
    }

    function startSimulation() {
      stopLiveTracking();
      followUser = true;
      const btnSim = document.getElementById("gisSimMoveBtn");
      if (btnSim) btnSim.classList.add("btn-accent");

      let pathPts = [];
      segItems.forEach(seg => {
        if (seg && Array.isArray(seg.pts) && seg.pts.length >= 2) {
          pathPts.push(...seg.pts);
        }
      });
      if (pathPts.length < 2 && currentPins.length >= 2) {
        pathPts = currentPins.map(p => [p.lat, p.lng]);
      }
      if (pathPts.length < 2) {
        pathPts = [
          [12.2451, 109.1943],
          [12.2423, 109.1968],
          [12.2523, 109.1921],
          [12.2655, 109.1953],
          [12.2723, 109.2050],
          [12.2451, 109.1943]
        ];
      }

      let segIdx = 0;
      let t = 0;
      const stepFraction = 0.08;
      updateSelfMarker(pathPts[0][0], pathPts[0][1], 8, 28, 0, true);
      simTimer = setInterval(() => {
        t += stepFraction;
        if (t >= 1) {
          t = 0;
          segIdx = (segIdx + 1) % (pathPts.length - 1);
        }
        const a = pathPts[segIdx];
        const b = pathPts[segIdx + 1];
        const lat = a[0] + (b[0] - a[0]) * t;
        const lng = a[1] + (b[1] - a[1]) * t;
        const hdg = Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI;
        updateSelfMarker(lat, lng, 8, 28.5, hdg, true);
      }, 450);
      showToast("Đang mô phỏng chuyển động thời gian thực trên bản đồ.", "ok");
    }

    document.getElementById("gisLiveGpsBtn").onclick = () => {
      if (gpsWatchId !== null || capWatchId !== null) stopLiveTracking();
      else startLiveTracking();
    };
    document.getElementById("gisSimMoveBtn").onclick = () => {
      if (simTimer) stopSimulation();
      else startSimulation();
    };
    map.on("dragstart", () => { followUser = false; });
    window._dktMapCleanup = () => {
      try { stopLiveTracking(); } catch {}
      try { stopSimulation(); } catch {}
      try { map.stop(); map.remove(); } catch {}
    };
    map.on("remove", () => {
      stopLiveTracking();
      stopSimulation();
    });

    renderWardsLayer();
    await renderMapData();
  };

  // --------------------------------------------------------------------------
  // INTERACTIVE MAP COORDINATE PICKER MODAL
  // --------------------------------------------------------------------------
  window.openMapPickerModal = async function openMapPickerModal({ lat, lng, wkt, title = "Chọn tọa độ trên Bản đồ GIS Nha Trang", onPick }) {
    const layersData = await loadGisLayers(false);
    const fromWkt = (wkt && typeof window.parseWktPoint === "function") ? window.parseWktPoint(wkt) : null;
    let curLat = Number(lat ?? fromWkt?.lat) || NT_CENTER[0];
    let curLng = Number(lng ?? fromWkt?.lng) || NT_CENTER[1];
    if (curLat < 11.5 || curLat > 12.6) curLat = NT_CENTER[0];
    if (curLng < 108.8 || curLng > 109.6) curLng = NT_CENTER[1];
    let detected = await queryLocate(curLat, curLng, layersData);
    const curWktStr = formatWktPoint(curLng, curLat);

    showModal({
      title,
      large: true,
      bodyHtml: `
        <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px">
          <div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;font-size:12px">
            <span class="badge badge-blue tabular" id="pickWgsBadge">${curLat.toFixed(4)}°N, ${curLng.toFixed(4)}°E</span>
            <span class="badge badge-teal tabular" id="pickWktBadge" style="font-family:monospace">${esc(curWktStr)}</span>
            <span class="badge badge-gray tabular" id="pickUtmBadge">UTM 49N: ${detected.utm.easting}E, ${detected.utm.northing}N</span>
            <span class="badge badge-orange" id="pickWardBadge">${detected.tenXP ? esc(detected.tenXP) + " (" + esc(detected.maXP) + ")" : "Chưa xác định phường"}</span>
          </div>
          <select id="pickBaseLayer" style="padding:5px 8px;border:1px solid var(--border-strong);border-radius:6px;font-size:12px">
            <option value="google">Google Maps (VN)</option>
            <option value="googleSat">Vệ tinh Hybrid</option>
            <option value="offline">Bản đồ Offline</option>
          </select>
        </div>
        <div id="pickerLeafletMap" style="width:100%;height:420px;border-radius:10px;border:1px solid var(--border-strong)"></div>
        <div style="font-size:11.5px;color:var(--text-subtle);margin-top:8px">
          Nhấn trực tiếp lên bản đồ hoặc kéo thả ghim để chọn tọa độ chính xác. Hệ thống tự tạo chuỗi <b>POINT(KinhDo ViDo)</b> và nhận diện Xã/Phường (MaXP).
        </div>`,
      footHtml: `
        <button class="btn btn-teal" id="pickConfirmBtn">${ico("check", 15)} Xác nhận tọa độ</button>
        <button class="btn btn-outline" onclick="closeModal()">Hủy</button>`
    });

    const pickerMap = L.map("pickerLeafletMap").setView([curLat, curLng], 14);
    state.modalMap = pickerMap;

    const baseLayers = createBaseLayers();
    let activeKey = navigator.onLine === false ? "offline" : "google";
    const selBase = document.getElementById("pickBaseLayer");
    selBase.value = activeKey;
    let curTile = baseLayers[activeKey].addTo(pickerMap);
    let errCnt = 0;

    const switchBase = (k) => {
      const next = baseLayers[k] ? k : "offline";
      if (curTile) pickerMap.removeLayer(curTile);
      activeKey = next;
      selBase.value = next;
      errCnt = 0;
      curTile = baseLayers[next].addTo(pickerMap);
    };
    Object.entries(baseLayers).forEach(([k, l]) => {
      if (k === "offline") return;
      l.on("tileerror", () => {
        if (activeKey === k && ++errCnt >= 3) switchBase("offline");
      });
    });
    selBase.onchange = (e) => switchBase(e.target.value);

    // Draw 11 ward polygons subtly
    layersData.wards.forEach(w => {
      if (w.ring.length < 3) return;
      L.polygon(w.ring, {
        color: "#0B2545",
        weight: 1.2,
        opacity: 0.55,
        fillColor: "#38BDF8",
        fillOpacity: 0.12
      }).bindTooltip(esc(w.TenXP)).addTo(pickerMap);
    });

    const marker = L.marker([curLat, curLng], { draggable: true }).addTo(pickerMap);

    const updatePickPosition = async (newLat, newLng) => {
      curLat = Number(newLat.toFixed(5));
      curLng = Number(newLng.toFixed(5));
      marker.setLatLng([curLat, curLng]);
      document.getElementById("pickWgsBadge").textContent = `${curLat.toFixed(4)}°N, ${curLng.toFixed(4)}°E`;
      const wktEl = document.getElementById("pickWktBadge");
      if (wktEl) wktEl.textContent = formatWktPoint(curLng, curLat);
      detected = await queryLocate(curLat, curLng, layersData);
      document.getElementById("pickUtmBadge").textContent = `UTM 49N: ${detected.utm.easting}E, ${detected.utm.northing}N`;
      document.getElementById("pickWardBadge").textContent = detected.tenXP ? `${detected.tenXP} (${detected.maXP})` : "Ngoài 11 Xã/Phường";
    };

    pickerMap.on("click", (ev) => updatePickPosition(ev.latlng.lat, ev.latlng.lng));
    marker.on("dragend", () => {
      const pos = marker.getLatLng();
      updatePickPosition(pos.lat, pos.lng);
    });

    setTimeout(() => pickerMap.invalidateSize(), 120);

    document.getElementById("pickConfirmBtn").onclick = () => {
      const latOut = Number(curLat.toFixed(4));
      const lngOut = Number(curLng.toFixed(4));
      const res = {
        lat: latOut,
        lng: lngOut,
        lon: lngOut,
        wkt: formatWktPoint(lngOut, latOut),
        maXP: detected?.maXP || "",
        tenXP: detected?.tenXP || ""
      };
      closeModal();
      if (typeof onPick === "function") onPick(res);
    };
  };
})();
