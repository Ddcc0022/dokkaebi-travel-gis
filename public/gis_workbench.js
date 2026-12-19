/* ============================================================================
   DOKKAEBI TRAVEL — OPENLAYERS WEBGIS WORKBENCH (INSPIRED BY DAUQUANGLOC ARCHITECTURE)
   100% OpenLayers Canvas Rendering • Spatial/Attribute Search • Routing • Measure
   PNG/PDF Export • Live GPS Motion • Offline-Ready on Desktop & Capacitor APK
   ============================================================================ */
(function () {
  const NT_LONLAT = [109.1925, 12.2405];
  const NT_CENTER = [12.2405, 109.1925];

  const WARD_COLORS = [
    "#0284C7", "#0D9488", "#2563EB", "#7C3AED", "#D97706",
    "#059669", "#DB2777", "#EA580C", "#4F46E5", "#0891B2", "#65A30D"
  ];

  const CAT_COLORS = {
    DT: "#D97706",
    BD: "#0284C7",
    AT: "#E11D48",
    GT: "#7C3AED",
    TB: "#0D9488",
    MS: "#475569"
  };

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

  function toUtm49N(latDeg, lngDeg) {
    const a = 6378137.0;
    const f = 1 / 298.257223563;
    const e2 = 2 * f - f * f;
    const ep2 = e2 / (1 - e2);
    const k0 = 0.9996;
    const lat = toRad(latDeg);
    const lon = toRad(lngDeg);
    const lon0 = toRad(111.0);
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
    return { zone: "49N", epsg: "EPSG:32649", easting: Math.round(easting), northing: Math.round(northing) };
  }

  function parseWktPolygon(wkt) {
    if (!wkt || typeof wkt !== "string") return [];
    const m = wkt.match(/POLYGON\s*\(\(([^)]+)\)\)/i);
    if (!m) return [];
    return m[1].split(",").map(pair => {
      const nums = pair.trim().split(/\s+/).map(Number);
      if (nums.length < 2 || Number.isNaN(nums[0]) || Number.isNaN(nums[1])) return null;
      return [nums[1], nums[0]];
    }).filter(Boolean);
  }

  function normalizeRing(raw) {
    if (!raw) return [];
    if (typeof raw === "string") return parseWktPolygon(raw);
    if (Array.isArray(raw) && raw.length) {
      if (Array.isArray(raw[0]) && typeof raw[0][0] === "number") return raw.map(p => [Number(p[0]), Number(p[1])]);
      if (Array.isArray(raw[0]) && Array.isArray(raw[0][0])) return normalizeRing(raw[0]);
    }
    return [];
  }

  function pointInRing(lat, lng, ring) {
    if (!Array.isArray(ring) || ring.length < 3) return false;
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const yi = ring[i][0], xi = ring[i][1];
      const yj = ring[j][0], xj = ring[j][1];
      const intersect = ((yi > lat) !== (yj > lat)) && (lng < (xj - xi) * (lat - yi) / ((yj - yi) || 1e-12) + xi);
      if (intersect) inside = !inside;
    }
    return inside;
  }

  function findWardAt(lat, lng, wards) {
    for (const w of (wards || [])) {
      if (w.ring && w.ring.length >= 3 && pointInRing(lat, lng, w.ring)) return w;
    }
    return null;
  }

  function ringPerimeterKm(ring) {
    if (!Array.isArray(ring) || ring.length < 2) return 0;
    let sum = 0;
    for (let i = 1; i < ring.length; i++) sum += havKm(ring[i - 1], ring[i]);
    const f = ring[0], l = ring[ring.length - 1];
    if (f[0] !== l[0] || f[1] !== l[1]) sum += havKm(l, f);
    return sum;
  }

  function ringAreaKm2(ring) {
    if (!Array.isArray(ring) || ring.length < 3) return 0;
    const cosLat = Math.cos(toRad(ring[0][0]));
    const ky = 111.132, kx = 111.32 * cosLat;
    let area = 0;
    for (let i = 0; i < ring.length; i++) {
      const j = (i + 1) % ring.length;
      area += (ring[i][1] * kx) * (ring[j][0] * ky) - (ring[j][1] * kx) * (ring[i][0] * ky);
    }
    return Math.abs(area) / 2;
  }

  function ringCentroid(ring) {
    if (!Array.isArray(ring) || !ring.length) return null;
    const closed = ring.length > 3 && ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1];
    const pts = closed ? ring.slice(0, -1) : ring;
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
    if (Number.isFinite(lat) && Number.isFinite(lng) && (lat !== 0 || lng !== 0)) return { lat, lng };
    return { lat: NT_CENTER[0], lng: NT_CENTER[1] };
  }

  function createOlTileLayer(kind) {
    const ol = window.ol;
    const urls = {
      osm: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
      google: "https://mt1.google.com/vt/lyrs=m&hl=vi&x={x}&y={y}&z={z}",
      googleSat: "https://mt1.google.com/vt/lyrs=y&hl=vi&x={x}&y={y}&z={z}",
      esri: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}",
      offline: "/assets/tiles/{z}/{x}/{y}.png"
    };
    const isOffline = kind === "offline";
    return new ol.layer.Tile({
      source: new ol.source.XYZ({
        url: urls[kind] || urls.offline,
        crossOrigin: isOffline ? null : "anonymous",
        maxZoom: isOffline ? 14 : 19
      })
    });
  }

  function buildFeatureGeoJson(features, name = "Dokkaebi Nha Trang GIS") {
    return JSON.stringify({ type: "FeatureCollection", name, features }, null, 2);
  }

  function buildFeatureKml(features, name = "Dokkaebi Nha Trang GIS") {
    const pms = features.map((f, idx) => {
      const p = f.properties || {};
      const title = esc(p.title || p.name || p.id || `Feature ${idx + 1}`);
      const desc = esc(p.detail || p.sub || "");
      const g = f.geometry || {};
      let geomXml = "";
      if (g.type === "Point") {
        geomXml = `<Point><coordinates>${g.coordinates[0]},${g.coordinates[1]},0</coordinates></Point>`;
      } else if (g.type === "LineString") {
        geomXml = `<LineString><tessellate>1</tessellate><coordinates>${g.coordinates.map(c => `${c[0]},${c[1]},0`).join(" ")}</coordinates></LineString>`;
      } else if (g.type === "Polygon" && g.coordinates?.[0]) {
        geomXml = `<Polygon><outerBoundaryIs><LinearRing><coordinates>${g.coordinates[0].map(c => `${c[0]},${c[1]},0`).join(" ")}</coordinates></LinearRing></outerBoundaryIs></Polygon>`;
      }
      return `    <Placemark><name>${title}</name><description>${desc}</description>${geomXml}</Placemark>`;
    }).join("\n");
    return `<?xml version="1.0" encoding="UTF-8"?>\n<kml xmlns="http://www.opengis.net/kml/2.2">\n  <Document>\n    <name>${esc(name)}</name>\n${pms}\n  </Document>\n</kml>`;
  }

  function buildFeatureGpx(features, name = "Dokkaebi Nha Trang Track") {
    const wpts = [];
    const trks = [];
    features.forEach((f, idx) => {
      const p = f.properties || {};
      const title = esc(p.title || p.name || p.id || `Point ${idx + 1}`);
      const g = f.geometry || {};
      if (g.type === "Point") {
        wpts.push(`  <wpt lat="${g.coordinates[1]}" lon="${g.coordinates[0]}"><name>${title}</name><desc>${esc(p.sub || "")}</desc></wpt>`);
      } else if (g.type === "LineString") {
        const pts = g.coordinates.map(c => `      <trkpt lat="${c[1]}" lon="${c[0]}"></trkpt>`).join("\n");
        trks.push(`  <trk><name>${title}</name><trkseg>\n${pts}\n  </trkseg></trk>`);
      }
    });
    return `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="Dokkaebi OpenLayers WebGIS">\n  <metadata><name>${esc(name)}</name></metadata>\n${wpts.join("\n")}\n${trks.join("\n")}\n</gpx>`;
  }

  function triggerDownloadText(filename, mime, content) {
    const blob = new Blob(["\uFEFF" + content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function fallbackClientLayersFromLookups() {
    const lu = state.lookups || {};
    const xpMap = new Map((lu.xaPhuong || []).map(x => [x.MaXP, x]));
    const wards = (lu.xaPhuong || []).map(w => ({
      ...w,
      TenLoai: "Xã / Phường",
      ring: normalizeRing(w.ShapeXP || w.ring)
    }));
    const destinations = (lu.diemDen || []).map(d => {
      const pt = resolvePointCoords(d, "ShapeDDDV");
      return {
        ...d,
        ViDo: pt.lat,
        KinhDo: pt.lng,
        TenXP: d.TenXP || xpMap.get(d.MaXP)?.TenXP || d.MaXP || ""
      };
    });
    const partners = (lu.dvDiKem || []).map(p => {
      const pt = resolvePointCoords(p, "ShapeDVDK");
      return {
        ...p,
        ViDo: pt.lat,
        KinhDo: pt.lng,
        TenXP: p.TenXP || xpMap.get(p.MaXP)?.TenXP || p.MaXP || ""
      };
    });
    return { wards, destinations, partners };
  }

  async function loadGisLayers(force = false) {
    if (!force && state.gisLayersCache) return state.gisLayersCache;
    try {
      const data = await api("GET", "/api/gis/layers");
      const fallback = fallbackClientLayersFromLookups();
      const wards = (data.wards || fallback.wards || []).map(w => {
        const ring = normalizeRing(w.ring || w.ShapeXP);
        return {
          ...w,
          ring,
          areaKm2: w.areaKm2 ?? Number(ringAreaKm2(ring).toFixed(2)),
          perimeterKm: w.perimeterKm ?? Number(ringPerimeterKm(ring).toFixed(2))
        };
      });
      const destinations = (data.destinations || fallback.destinations || []).map(d => {
        const pt = resolvePointCoords(d, "ShapeDDDV");
        return { ...d, ViDo: pt.lat, KinhDo: pt.lng };
      });
      const partners = (data.partners || fallback.partners || []).map(p => {
        const pt = resolvePointCoords(p, "ShapeDVDK");
        return { ...p, ViDo: pt.lat, KinhDo: pt.lng };
      });
      state.gisLayersCache = { wards, destinations, partners };
    } catch {
      const fb = fallbackClientLayersFromLookups();
      fb.wards.forEach(w => {
        w.areaKm2 = Number(ringAreaKm2(w.ring).toFixed(2));
        w.perimeterKm = Number(ringPerimeterKm(w.ring).toFixed(2));
      });
      state.gisLayersCache = fb;
    }
    return state.gisLayersCache;
  }

  function buildOlMapCanvasSnapshot(olMap, cb) {
    olMap.once("rendercomplete", () => {
      const size = olMap.getSize() || [1000, 640];
      const mapCanvas = document.createElement("canvas");
      mapCanvas.width = size[0];
      mapCanvas.height = size[1];
      const mapCtx = mapCanvas.getContext("2d");
      mapCtx.fillStyle = "#DCE8F2";
      mapCtx.fillRect(0, 0, size[0], size[1]);

      const canvases = olMap.getViewport().querySelectorAll(".ol-layer canvas, canvas.ol-layer");
      Array.prototype.forEach.call(canvases, (canvas) => {
        if (canvas.width > 0) {
          const opacity = canvas.parentNode?.style?.opacity || canvas.style?.opacity || "1";
          mapCtx.globalAlpha = Number(opacity) || 1;
          const transform = canvas.style.transform;
          let matrix = [1, 0, 0, 1, 0, 0];
          if (transform) {
            const m = transform.match(/^matrix\(([^\(]*)\)$/);
            if (m) matrix = m[1].split(",").map(Number);
          }
          mapCtx.setTransform(matrix[0], matrix[1], matrix[2], matrix[3], matrix[4], matrix[5]);
          try {
            mapCtx.drawImage(canvas, 0, 0);
          } catch {}
        }
      });
      mapCtx.setTransform(1, 0, 0, 1, 0, 0);
      mapCtx.globalAlpha = 1;
      cb(mapCanvas);
    });
    olMap.renderSync();
  }

  // ==========================================================================
  // OPENLAYERS WEBGIS WORKBENCH (DauQuangLoc 3-Panel + Action Bar + 2-Col Dock)
  // ==========================================================================
  window.renderGisWorkbenchView = async function renderGisWorkbenchView(root, arg = "DD_ALL") {
    if (!state.lookups) await refreshLookups();
    else refreshLookups().catch(() => {});

    const s = state.session || {};
    const isGuest = Boolean(s.isGuest);
    const isAdmin = s.isAdmin === true;

    const [layersData, lts] = await Promise.all([
      loadGisLayers(false),
      isGuest ? Promise.resolve([]) : api("GET", "/api/itineraries")
    ]);
    // Helper for 0 ms instant local map mode data (DD_ALL / DV_ALL / XP_ALL) without waiting for network
    const buildLocalOverviewMapData = (m) => {
      if (m === "DD_ALL") {
        return {
          mode: "DD_ALL",
          pins: (layersData.destinations || []).map((d, i) => ({
            num: String(i + 1), kind: "DD", id: d.MaDDDV, title: d.TenDDDV,
            sub: `${d.TenLoaiDDDV || ""} • ${d.GioMo || ""}-${d.GioDong || ""} • ${Number(d.GiaVe || 0) > 0 ? Number(d.GiaVe).toLocaleString("vi-VN") + " đ" : "Miễn phí"}`,
            detail: `Mã: ${d.MaDDDV}\nLoại: ${d.TenLoaiDDDV || ""}\nKhu vực: ${d.TenXP || ""}\nGiờ mở cửa: ${d.GioMo || ""}–${d.GioDong || ""}\nGiá vé: ${Number(d.GiaVe || 0) > 0 ? Number(d.GiaVe).toLocaleString("vi-VN") + " đ" : "Miễn phí"}\nWKT: ${d.ShapeDDDV || ""}`,
            lat: d.ViDo, lng: d.KinhDo, MaLoaiDDDV: d.MaLoaiDDDV, color: "#1F4E79"
          })),
          segments: [], directions: []
        };
      }
      if (m === "DV_ALL") {
        return {
          mode: "DV_ALL",
          pins: (layersData.partners || []).map((p, i) => ({
            num: String(i + 1), kind: "DV", id: p.MaDVDK, title: p.TenDVDK,
            sub: `${p.TenLoaiDVDK || ""} • ${p.TenXP || ""}`,
            detail: `Mã DV: ${p.MaDVDK}\nLoại: ${p.TenLoaiDVDK || ""}\nKhu vực: ${p.TenXP || ""}\nChi phí: ${Number(p.ChiPhi || 0).toLocaleString("vi-VN")} đ\nWKT: ${p.ShapeDVDK || ""}`,
            lat: p.ViDo, lng: p.KinhDo, color: "#2E75B6"
          })),
          segments: [], directions: []
        };
      }
      if (m === "XP_ALL") {
        return {
          mode: "XP_ALL",
          pins: (layersData.wards || []).map((w, i) => ({
            num: String(i + 1), kind: "XP", id: w.MaXP, title: w.TenXP,
            sub: `${w.MaXP} • ${w.areaKm2 || 0} km²`,
            detail: `Mã Xã/Phường: ${w.MaXP}\nTên: ${w.TenXP}\nDiện tích: ${w.areaKm2 || 0} km²`,
            lat: w.ViDo || NT_CENTER[0], lng: w.KinhDo || NT_CENTER[1], color: "#2E8B57"
          })),
          segments: [], directions: []
        };
      }
      return null;
    };

    const allowedLts = isGuest
      ? []
      : (s.isKH && s.maKH ? lts.filter(x => !x.MaKH || x.MaKH === s.maKH) : lts);
    const hasDraft = Boolean(state.draftItinerary) && !isGuest;

    let initMode = "OVERVIEW";
    let initLtMode = hasDraft ? "DRAFT_PREVIEW" : (allowedLts[0] ? `LT:${allowedLts[0].MaLT}` : "");
    let initKhMode = (s.isKH && s.maKH)
      ? `KH:${s.maKH}`
      : (state.lookups?.khachHang?.[0] ? `KH:${state.lookups.khachHang[0].MaKH}` : "");

    const argStr = String(arg || "DD_ALL").trim();
    let initGpsGuide = false;
    if (argStr === "DRAFT_PREVIEW" && hasDraft) {
      initMode = "ITINERARY";
      initLtMode = "DRAFT_PREVIEW";
    } else if (argStr === "GPS_DRAFT" && !isGuest) {
      initMode = "ITINERARY";
      initLtMode = hasDraft ? "DRAFT_PREVIEW" : (allowedLts[0] ? `LT:${allowedLts[0].MaLT}` : "DD_ALL");
      initGpsGuide = true;
    } else if (argStr.startsWith("GPS_LT:") && !isGuest) {
      initMode = "ITINERARY";
      initLtMode = `LT:${argStr.slice(7)}`;
      initGpsGuide = true;
    } else if (argStr.startsWith("LT:") && !isGuest) {
      initMode = "ITINERARY";
      initLtMode = argStr;
    } else if (argStr.startsWith("KH:") && !isGuest) {
      initMode = "CUSTOMER";
      initKhMode = argStr;
    } else if (argStr === "DV_ALL" && isAdmin) {
      initMode = "PARTNERS";
    } else if (argStr === "XP_ALL" && isAdmin) {
      initMode = "WARDS";
    }

    const modeOpts = [
      `<option value="OVERVIEW">1. Tổng quan Điểm đến dịch vụ</option>`,
      ...(!isGuest ? [
        `<option value="ITINERARY">2. Lộ trình theo Mã LT</option>`,
        `<option value="CUSTOMER">3. Tổng hợp ĐĐDV theo KH</option>`
      ] : []),
      ...(isAdmin ? [
        `<option value="PARTNERS">4. Đối tác dịch vụ đi kèm</option>`,
        `<option value="WARDS">5. Ranh giới 11 Xã/Phường</option>`
      ] : [])
    ];

    const ltOpts = [
      ...(hasDraft ? [`<option value="DRAFT_PREVIEW">Bản nháp chưa lưu</option>`] : []),
      ...allowedLts.map(x => `<option value="LT:${esc(x.MaLT)}">${esc(x.MaLT)} — ${esc(x.TenKhach || x.MaKH)}</option>`)
    ];

    const khOpts = (s.isAdmin || s.isNV)
      ? (state.lookups?.khachHang || []).map(k => `<option value="KH:${esc(k.MaKH)}">${esc(k.MaKH)} — ${esc(k.HoTen)}</option>`)
      : (s.isKH && s.maKH ? [`<option value="KH:${esc(s.maKH)}">Lịch trình của tôi</option>`] : []);

    const wardsList = layersData.wards || [];
    const ddTypes = state.lookups?.loaiDDDV || [];
    const isMobInit = typeof window.matchMedia === "function" && window.matchMedia("(max-width: 820px)").matches;

    renderShell(
      {
        title: "Hệ thống WebGIS TP. Nha Trang (OpenLayers)",
        sub: "Không gian 3 vùng theo chuẩn WebGIS: Tìm kiếm • Bản đồ OpenLayers & Công cụ GIS • Lớp dữ liệu & Lộ trình",
        fullBleed: true,
        actionsHtml: `<button type="button" class="btn btn-amber btn-sm" id="olAdvSearchTopBtn">${ico("search", 14)} Tìm nâng cao</button>`
      },
      `<div class="gis-workbench ol-webgis-shell">
        <!-- Top Data & Mode Bar -->
        <div class="gis-toolbar">
          <div class="gis-toolbar-group">
            <button type="button" class="btn btn-outline btn-sm" id="gisToggleLeft" title="Ẩn/Hiện bảng Tìm kiếm">${ico("search", 14)} Tìm kiếm</button>
            <button type="button" class="btn btn-outline btn-sm" id="gisToggleRight" title="Ẩn/Hiện Lớp dữ liệu & Lộ trình">${ico("layers", 14)} Lớp &amp; Lộ trình</button>
            <select id="gisModeSelect" aria-label="Chế độ hiển thị GIS">${modeOpts.join("")}</select>
            <select id="gisLtSelect" class="hidden" aria-label="Chọn lịch trình">${ltOpts.join("")}</select>
            <select id="gisKhSelect" class="hidden" aria-label="Chọn khách hàng">${khOpts.join("")}</select>
          </div>
          <div class="gis-toolbar-group">
            <select id="gisBasemap" title="Bản đồ nền OpenLayers">
              <option value="offline" selected>Bản đồ nền Nha Trang (Tải tức thì)</option>
              <option value="osm">OpenStreetMap (Trực tuyến)</option>
              <option value="google">Google Đường phố</option>
              <option value="googleSat">Google Vệ tinh Hybrid</option>
              <option value="esri">Esri World Street</option>
            </select>
            <button type="button" class="btn btn-teal btn-sm" id="olBtnGps" title="Định vị GPS & Di chuyển thời gian thực">${ico("gps", 14)} Vị trí GPS</button>
            <button type="button" class="btn btn-amber btn-sm" id="olBtnGuideGps" title="Hướng dẫn lịch trình từ vị trí hiện tại của thiết bị đến từng ĐĐDV">${ico("route", 14)} Dẫn đường GPS</button>
            <button type="button" class="btn btn-outline btn-sm" id="olBtnHeat" title="Bật/Tắt bản đồ mật độ nhiệt">${ico("sparkles", 14)} Nhiệt</button>
            <div class="gis-dropdown">
              <button type="button" class="btn btn-outline btn-sm" id="gisExportDropBtn">${ico("download", 14)} Xuất GIS</button>
              <div class="gis-dropdown-menu hidden" id="gisExportDropMenu">
                <button type="button" class="gis-dropdown-item" data-export="geojson"><span>GeoJSON (.geojson)</span><b>RFC 7946</b></button>
                <button type="button" class="gis-dropdown-item" data-export="kml"><span>Google Earth (.kml)</span><b>OGC</b></button>
                <button type="button" class="gis-dropdown-item" data-export="gpx"><span>GPS Track (.gpx)</span><b>GPS</b></button>
              </div>
            </div>
          </div>
        </div>

        <!-- 3-Panel OpenLayers WebGIS Workspace -->
        <div class="gis-workspace ol-workspace">
          <!-- LEFT PANEL: TÌM KIẾM (DauQuangLoc Style) -->
          <aside class="gis-drawer-left ${isMobInit ? "collapsed" : ""}" id="gisDrawerLeft">
            <div class="mob-drawer-head">
              <strong>TÌM KIẾM KHÔNG GIAN</strong>
              <button type="button" class="btn btn-outline btn-xs" id="mobCloseLeftDrawer">${ico("x", 13)} Đóng</button>
            </div>
            <div class="ol-panel-header">
              <span>${ico("search", 14)} TÌM KIẾM</span>
              <button type="button" class="btn btn-outline btn-xs" id="olOpenAdvSearch">+ Nâng cao</button>
            </div>
            <div class="gis-section ol-search-box">
              <div class="ol-search-row">
                <label for="olSearchWhat">Tìm gì:</label>
                <input id="olSearchWhat" type="text" placeholder="Tên địa điểm, mã, dịch vụ..." />
              </div>
              <div class="ol-search-row">
                <label for="olSearchTarget">Đối tượng:</label>
                <select id="olSearchTarget">
                  <option value="DD">Điểm đến dịch vụ</option>
                  ${isAdmin ? `<option value="DV">Đối tác DV đi kèm</option>` : ""}
                  <option value="XP">Xã / Phường</option>
                </select>
              </div>
              <div class="ol-search-row">
                <label for="olSearchWhere">Ở đâu:</label>
                <select id="olSearchWhere">
                  <option value="">-- Toàn TP. Nha Trang (11 Xã/Phường) --</option>
                  ${wardsList.map(w => `<option value="${esc(w.MaXP)}">${esc(w.TenXP)} (${esc(w.MaXP)})</option>`).join("")}
                </select>
              </div>
              <div style="display:flex;gap:6px;margin-top:8px">
                <button type="button" class="btn btn-blue btn-sm" id="olBtnSearchRun" style="flex:1">${ico("search", 13)} Tìm kiếm</button>
                <button type="button" class="btn btn-outline btn-sm" id="olBtnSearchReset">Làm mới</button>
              </div>
              <div id="olSearchMeta" style="margin-top:7px;font-size:11.5px;color:var(--text-muted);font-weight:600">Đang hiển thị toàn bộ dữ liệu Nha Trang.</div>
            </div>
            <div class="ol-search-results-wrap" id="olSearchResults"></div>
          </aside>

          <!-- CENTER PANEL: OPENLAYERS MAP + ACTION BAR + 2-COL TOOL DOCK -->
          <section class="ol-center-col">
            <div class="gis-canvas-wrap ol-canvas-wrap">
              <div id="olMapCanvas" class="map-box"></div>

              <!-- OpenLayers Popup Overlay -->
              <div id="olPopup" class="ol-popup hidden">
                <button type="button" id="olPopupCloser" class="ol-popup-closer" title="Đóng popup">&times;</button>
                <div id="olPopupContent"></div>
              </div>

              <!-- Quick Floating OpenLayers Map Controls (E / O / F) -->
              <div class="ol-quick-controls" title="Điều khiển vùng nhìn OpenLayers">
                <button type="button" id="olCtrlExtent" title="Zoom Toàn TP. Nha Trang (Extent)">E</button>
                <button type="button" id="olCtrlFit" title="Khớp dữ liệu đang hiển thị (Overview)">O</button>
                <button type="button" id="olCtrlFull" title="Toàn màn hình (Fullscreen)">F</button>
              </div>

              <div class="gis-float-readout hidden" id="gisFloatReadout">
                <span id="gisReadoutText"></span>
                <button type="button" class="btn btn-red btn-xs" id="gisClearAnalysisBtn">${ico("x", 12)} Xóa</button>
              </div>
            </div>

            <!-- Action Bar (Xóa tất cả, PNG, Khổ giấy, DPI, PDF) -->
            <div class="ol-action-bar">
              <button type="button" class="btn btn-red btn-xs" id="olActClearAll">${ico("trash", 12)} Xóa tất cả</button>
              <button type="button" class="btn btn-outline btn-xs" id="olActPng">${ico("download", 12)} Tải PNG</button>
              <div class="ol-pdf-group">
                <label>Khổ giấy:</label>
                <select id="olPageSize">
                  <option value="a4_l">A4 Ngang</option>
                  <option value="a4_p">A4 Dọc</option>
                  <option value="a3_l">A3 Ngang</option>
                </select>
                <label>DPI:</label>
                <select id="olDpi">
                  <option value="72">72 dpi</option>
                  <option value="150" selected>150 dpi</option>
                  <option value="300">300 dpi</option>
                </select>
                <button type="button" class="btn btn-primary btn-xs" id="olActPdf">${ico("printer", 12)} Xuất PDF</button>
              </div>
              <div class="ol-coord-live" id="olCoordLive">EPSG:4326 • 12.2405°N, 109.1925°E • Scale ~1:35,000</div>
            </div>

            <!-- Bottom 2-Column GIS Tool Dock (DauQuangLoc Style) -->
            <div class="ol-tools-dock" id="olToolsDock">
              <div class="mob-drawer-head" style="grid-column:1/-1">
                <strong>CÔNG CỤ PHÂN TÍCH GIS</strong>
                <button type="button" class="btn btn-outline btn-xs" id="mobCloseToolsDock">${ico("x", 13)} Đóng</button>
              </div>
              <!-- Left Column: TÌM ĐƯỜNG + ĐI TỚI XÃ/PHƯỜNG -->
              <div class="ol-tool-col">
                <div class="ol-tool-card">
                  <div class="ol-tool-title">
                    <span>${ico("route", 13)} TÌM ĐƯỜNG</span>
                    <label class="ol-chk-inline"><input type="checkbox" id="olChkRoutePick" /> Chọn điểm trên bản đồ</label>
                  </div>
                  <div class="ol-route-grid">
                    <div>
                      <input id="olRouteStart" type="text" placeholder="Tọa độ điểm đi (Lat, Lng)" />
                      <input id="olRouteEnd" type="text" placeholder="Tọa độ điểm đến (Lat, Lng)" style="margin-top:5px" />
                    </div>
                    <div style="display:flex;flex-direction:column;gap:5px">
                      <button type="button" class="btn btn-blue btn-xs" id="olBtnFindRoute">Tìm đường</button>
                      <button type="button" class="btn btn-outline btn-xs" id="olBtnClearRoute">Xóa đường</button>
                    </div>
                  </div>
                  <div id="olRouteResult" class="ol-route-msg">Click bản đồ hoặc chọn nút "Chỉ đường" từ điểm bất kỳ.</div>
                </div>

                <div class="ol-tool-card">
                  <div class="ol-tool-title"><span>${ico("polygon", 13)} ĐI TỚI XÃ / PHƯỜNG</span></div>
                  <select id="olGoToWard" style="width:100%">
                    <option value="">-- Chọn Xã / Phường TP. Nha Trang --</option>
                    ${wardsList.map(w => `<option value="${esc(w.MaXP)}">${esc(w.TenXP)} (${esc(w.MaXP)} • ${Number(w.areaKm2 || 0).toFixed(1)} km²)</option>`).join("")}
                  </select>
                </div>
              </div>

              <!-- Right Column: ĐO LƯỜNG + LẤY THÔNG TIN / VÙNG ĐỆM -->
              <div class="ol-tool-col">
                <div class="ol-tool-card">
                  <div class="ol-tool-title">
                    <span>${ico("ruler", 13)} ĐO LƯỜNG</span>
                    <button type="button" class="btn btn-outline btn-xs" id="olBtnClearMeasure">Xóa đo đạc</button>
                  </div>
                  <div class="ol-radio-row">
                    <label><input type="radio" name="olMeasureMode" value="none" checked /> Không</label>
                    <label><input type="radio" name="olMeasureMode" value="length" /> Đo Chiều dài (m/km)</label>
                    <label><input type="radio" name="olMeasureMode" value="area" /> Đo Khu vực (ha/km²)</label>
                  </div>
                  <div id="olMeasureResult" class="ol-measure-msg">Chọn chế độ đo rồi click trực tiếp lên bản đồ (double-click để kết thúc).</div>
                </div>

                <div class="ol-tool-card">
                  <div class="ol-tool-title"><span>${ico("compass", 13)} LẤY THÔNG TIN &amp; VÙNG ĐỆM</span></div>
                  <div style="display:grid;grid-template-columns:1fr 90px;gap:6px">
                    <select id="olIdentifyMode">
                      <option value="feature">Identify đối tượng (Click bản đồ)</option>
                      <option value="ward">Truy vấn Xã/Phường tại điểm click</option>
                      <option value="buffer">Phân tích Vùng đệm quanh điểm click</option>
                    </select>
                    <input id="olBufferMeters" type="number" min="200" max="15000" step="100" value="1500" title="Bán kính vùng đệm (m)" />
                  </div>
                </div>
              </div>
            </div>

            <!-- Mobile GIS 4-Button Bottom Bar -->
            <div class="mob-gis-action-bar" id="mobGisActionBar">
              <button type="button" class="mob-gis-act-btn" id="mobBtnGisSearch">${ico("search", 16)}<span>Tìm kiếm</span></button>
              <button type="button" class="mob-gis-act-btn" id="mobBtnGisLayers">${ico("layers", 16)}<span>Lớp DL</span></button>
              <button type="button" class="mob-gis-act-btn" id="mobBtnGisTools">${ico("sliders", 16)}<span>Công cụ</span></button>
              <button type="button" class="mob-gis-act-btn primary" id="mobBtnGisDetails">${ico("route", 16)}<span>Lộ trình</span></button>
            </div>
          </section>

          <!-- RIGHT PANEL: LỚP DỮ LIỆU + LỘ TRÌNH & THUỘC TÍNH -->
          <aside class="gis-drawer-right ${isMobInit ? "collapsed" : ""}" id="gisDrawerRight">
            <div class="mob-drawer-head">
              <strong>LỚP DỮ LIỆU &amp; LỘ TRÌNH</strong>
              <button type="button" class="btn btn-outline btn-xs" id="mobCloseRightDrawer">${ico("x", 13)} Đóng</button>
            </div>
            <div class="gis-inspector-head">
              <div class="tab-bar" style="margin-bottom:0;border-bottom:none">
                <button type="button" class="tab-btn active" id="olRightTabLayers">Lớp dữ liệu</button>
                <button type="button" class="tab-btn" id="olRightTabStops">Điểm đến</button>
                <button type="button" class="tab-btn" id="olRightTabDirs">Chỉ dẫn</button>
              </div>
            </div>
            <div class="gis-inspector-body">
              <!-- Layer Tree & Symbology (DauQuangLoc Right Panel) -->
              <div id="olPaneLayers">
                <div class="ol-layer-tree">
                  <div class="ol-lt-root">
                    <span class="ol-lt-badge">NT</span> <b>Bản đồ Du lịch TP. Nha Trang</b>
                  </div>
                  <label class="ol-lt-item">
                    <input type="checkbox" id="chkLayerWards" checked />
                    <span class="ol-swatch-poly" style="background:rgba(14,165,233,0.22);border-color:#0284C7"></span>
                    <span>Ranh giới 11 Xã / Phường (${wardsList.length})</span>
                  </label>
                  <label class="ol-lt-item">
                    <input type="checkbox" id="chkLayerRoutes" checked />
                    <span class="ol-swatch-line" style="background:#0284C7"></span>
                    <span>Tuyến lộ trình đường bộ / biển</span>
                  </label>
                  <label class="ol-lt-item">
                    <input type="checkbox" id="chkLayerDest" checked />
                    <span class="ol-swatch-dot" style="background:#F28C28"></span>
                    <span>Điểm đến dịch vụ (${(layersData.destinations || []).length})</span>
                  </label>
                  ${isAdmin ? `
                  <label class="ol-lt-item">
                    <input type="checkbox" id="chkLayerPartners" />
                    <span class="ol-swatch-sq" style="background:#0D9488"></span>
                    <span>Đối tác dịch vụ đi kèm (${(layersData.partners || []).length})</span>
                  </label>` : ""}
                  <label class="ol-lt-item">
                    <input type="checkbox" id="chkLayerLive" checked />
                    <span class="ol-swatch-dot" style="background:#10B981"></span>
                    <span>Vị trí GPS thời gian thực</span>
                  </label>
                </div>

                <div class="ol-legend-box">
                  <div class="ol-legend-title">Chú giải ký hiệu điểm đến (Category)</div>
                  <div class="ol-legend-grid">
                    ${Object.entries(CAT_COLORS).map(([code, col]) => {
                      const t = ddTypes.find(x => x.MaLoaiDDDV === code)?.TenLoaiDDDV || code;
                      return `<div class="ol-lg-row"><span class="ol-lg-dot" style="background:${col}"></span><span><b>${esc(code)}</b> — ${esc(t)}</span></div>`;
                    }).join("")}
                  </div>
                </div>
                <div class="map-detail-box" id="gisDetailBox" style="margin-top:8px">Click vào đối tượng trên bản đồ hoặc bảng kết quả để xem thuộc tính không gian (WGS84 / DMS / UTM 49N / WKT).</div>
              </div>

              <!-- Stops Table -->
              <div id="olPaneStops" class="hidden">
                <div id="gisStopCards" style="display:flex;flex-direction:column;gap:6px"></div>
              </div>

              <!-- Directions -->
              <div id="olPaneDirs" class="hidden">
                <div id="gpsGuideBox" style="background:#F0F9FF;border:1px solid #BAE6FD;border-radius:10px;padding:10px;margin-bottom:10px">
                  <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;margin-bottom:6px">
                    <div style="font-weight:800;font-size:12px;color:#0B2545">DẪN ĐƯỜNG TỪ VỊ TRÍ THIẾT BỊ → ĐĐDV</div>
                    <span class="badge badge-blue" id="gpsGuideBadge">Chưa bật</span>
                  </div>
                  <div id="gpsGuideOrigin" style="font-size:11px;color:#334155;margin-bottom:7px">Bấm nút bên dưới để định vị GPS thiết bị và tính lộ trình tới từng điểm đến dịch vụ.</div>
                  <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:6px">
                    <button type="button" class="btn btn-teal btn-xs" id="btnStartDeviceGuide">${ico("gps", 12)} Cập nhật GPS &amp; Dẫn đường</button>
                    <button type="button" class="btn btn-primary btn-xs hidden" id="btnGuideExportPdf">${ico("download", 12)} Xuất PDF hướng dẫn</button>
                  </div>
                  <div id="gpsGuideList" style="display:flex;flex-direction:column;gap:6px"></div>
                </div>

                <div id="gisDirectionsWrap" class="hidden">
                  <div class="map-dir-header" style="margin-bottom:6px">
                    <span id="gisDirSummary">Lộ trình tuyến đường</span>
                    <button type="button" class="btn btn-outline btn-xs" id="gisClearHighlight">Hiện tất cả</button>
                  </div>
                  <div class="map-directions-list" id="gisDirectionsList"></div>
                </div>
                <div id="gisDirsEmpty" class="map-detail-box">Chọn Chế độ <b>2. Lộ trình theo Mã LT</b> hoặc dùng công cụ <b>TÌM ĐƯỜNG</b> để xem chỉ dẫn rẽ từng chặng.</div>
              </div>
            </div>
          </aside>
        </div>
      </div>`
    );

    // Initialize OpenLayers Map
    const ol = window.ol;
    const baseLayer = createOlTileLayer("offline");

    const wardSource = new ol.source.Vector();
    const heatSource = new ol.source.Vector();
    const routeSource = new ol.source.Vector();
    const customRouteSource = new ol.source.Vector();
    const poiSource = new ol.source.Vector();
    const analysisSource = new ol.source.Vector();
    const measureSource = new ol.source.Vector();
    const liveSource = new ol.source.Vector();

    const wardLayer = new ol.layer.Vector({
      source: wardSource,
      style: (feat) => {
        const idx = feat.get("colorIdx") || 0;
        const baseCol = WARD_COLORS[idx % WARD_COLORS.length];
        const highlighted = feat.get("highlighted") === true;
        return new ol.style.Style({
          fill: new ol.style.Fill({ color: highlighted ? "rgba(245, 158, 11, 0.28)" : (baseCol + "26") }),
          stroke: new ol.style.Stroke({ color: highlighted ? "#D97706" : baseCol, width: highlighted ? 3 : 1.7 }),
          text: new ol.style.Text({
            text: feat.get("name") || "",
            font: "700 11px 'Segoe UI', Arial, sans-serif",
            fill: new ol.style.Fill({ color: "#0F2942" }),
            stroke: new ol.style.Stroke({ color: "#ffffff", width: 3 })
          })
        });
      }
    });

    const heatLayer = new ol.layer.Heatmap ? new ol.layer.Heatmap({
      source: heatSource,
      blur: 24,
      radius: 20,
      opacity: 0.72,
      visible: false
    }) : new ol.layer.Vector({ source: heatSource, visible: false });

    const routeLayer = new ol.layer.Vector({
      source: routeSource,
      style: (feat) => {
        const col = feat.get("color") || "#0284C7";
        const isHi = feat.get("highlighted") === true;
        const dashed = feat.get("dashed") === true;
        return [
          ...(isHi ? [new ol.style.Style({ stroke: new ol.style.Stroke({ color: "rgba(245, 158, 11, 0.55)", width: 10 }) })] : []),
          new ol.style.Style({
            stroke: new ol.style.Stroke({
              color: col,
              width: isHi ? 5.5 : 3.8,
              lineDash: dashed ? [8, 6] : undefined
            })
          })
        ];
      }
    });

    const customRouteLayer = new ol.layer.Vector({
      source: customRouteSource,
      style: (feat) => {
        const kind = feat.get("kind");
        if (kind === "endpoint") {
          const isStart = feat.get("role") === "A";
          return new ol.style.Style({
            image: new ol.style.Circle({
              radius: 9,
              fill: new ol.style.Fill({ color: isStart ? "#10B981" : "#DC2626" }),
              stroke: new ol.style.Stroke({ color: "#ffffff", width: 2.5 })
            }),
            text: new ol.style.Text({
              text: isStart ? "A" : "B",
              font: "800 11px 'Segoe UI', sans-serif",
              fill: new ol.style.Fill({ color: "#ffffff" })
            })
          });
        }
        return [
          new ol.style.Style({ stroke: new ol.style.Stroke({ color: "rgba(37, 99, 235, 0.25)", width: 10 }) }),
          new ol.style.Style({ stroke: new ol.style.Stroke({ color: "#2563EB", width: 4.5 }) })
        ];
      }
    });

    const poiLayer = new ol.layer.Vector({
      source: poiSource,
      style: (feat) => {
        const kind = feat.get("kind");
        const isHi = feat.get("highlighted") === true;
        const col = isHi ? "#F59E0B" : (feat.get("color") || "#1F4E79");
        const num = String(feat.get("num") || "");
        if (kind === "DV") {
          return new ol.style.Style({
            image: new ol.style.RegularShape({
              points: 4,
              radius: isHi ? 12 : 9.5,
              angle: Math.PI / 4,
              fill: new ol.style.Fill({ color: col }),
              stroke: new ol.style.Stroke({ color: "#ffffff", width: 2 })
            }),
            text: num ? new ol.style.Text({
              text: num,
              font: "700 10px 'Segoe UI', sans-serif",
              fill: new ol.style.Fill({ color: "#ffffff" })
            }) : undefined
          });
        }
        return new ol.style.Style({
          image: new ol.style.Circle({
            radius: isHi ? 13 : 10,
            fill: new ol.style.Fill({ color: col }),
            stroke: new ol.style.Stroke({ color: "#ffffff", width: 2.2 })
          }),
          text: new ol.style.Text({
            text: num || feat.get("cat") || "•",
            font: "800 10.5px 'Segoe UI', sans-serif",
            fill: new ol.style.Fill({ color: "#ffffff" })
          })
        });
      }
    });

    const analysisLayer = new ol.layer.Vector({
      source: analysisSource,
      style: (feat) => new ol.style.Style({
        fill: new ol.style.Fill({ color: "rgba(13, 148, 136, 0.14)" }),
        stroke: new ol.style.Stroke({ color: "#0D9488", width: 2.4, lineDash: [6, 5] }),
        image: new ol.style.Circle({
          radius: 7,
          fill: new ol.style.Fill({ color: "#0D9488" }),
          stroke: new ol.style.Stroke({ color: "#ffffff", width: 2 })
        })
      })
    });

    const measureLayer = new ol.layer.Vector({
      source: measureSource,
      style: new ol.style.Style({
        fill: new ol.style.Fill({ color: "rgba(245, 158, 11, 0.22)" }),
        stroke: new ol.style.Stroke({ color: "#D97706", width: 3, lineDash: [8, 5] }),
        image: new ol.style.Circle({
          radius: 5.5,
          fill: new ol.style.Fill({ color: "#F59E0B" }),
          stroke: new ol.style.Stroke({ color: "#ffffff", width: 1.8 })
        })
      })
    });

    const liveSelfOuterStyle = new ol.style.Style({
      image: new ol.style.Circle({
        radius: 17,
        fill: new ol.style.Fill({ color: "rgba(16, 185, 129, 0.20)" })
      })
    });
    const livePeerOuterStyle = new ol.style.Style({
      image: new ol.style.Circle({
        radius: 13,
        fill: new ol.style.Fill({ color: "rgba(59, 130, 246, 0.18)" })
      })
    });
    const liveAccStyle = new ol.style.Style({
      fill: new ol.style.Fill({ color: "rgba(16, 185, 129, 0.10)" }),
      stroke: new ol.style.Stroke({ color: "rgba(16, 185, 129, 0.55)", width: 1.5, lineDash: [5, 5] })
    });
    const liveStyleCache = new Map();
    const liveLayer = new ol.layer.Vector({
      source: liveSource,
      style: (feat) => {
        if (feat.get("isAccuracy") === true) return liveAccStyle;
        const isSelf = feat.get("isSelf") === true;
        const label = feat.get("label") || "";
        const ck = `${isSelf ? "1" : "0"}:${label}`;
        let pair = liveStyleCache.get(ck);
        if (!pair) {
          pair = [
            isSelf ? liveSelfOuterStyle : livePeerOuterStyle,
            new ol.style.Style({
              image: new ol.style.Circle({
                radius: isSelf ? 7.5 : 6.5,
                fill: new ol.style.Fill({ color: isSelf ? "#10B981" : "#2563EB" }),
                stroke: new ol.style.Stroke({ color: "#ffffff", width: 2.2 })
              }),
              text: new ol.style.Text({
                text: label,
                offsetY: -16,
                font: "700 10.5px 'Segoe UI', sans-serif",
                fill: new ol.style.Fill({ color: "#0F2942" }),
                backgroundFill: new ol.style.Fill({ color: "rgba(255,255,255,0.92)" }),
                padding: [2, 5, 2, 5]
              })
            })
          ];
          if (liveStyleCache.size > 60) liveStyleCache.clear();
          liveStyleCache.set(ck, pair);
        }
        return pair;
      }
    });

    const popupEl = document.getElementById("olPopup");
    const popupContentEl = document.getElementById("olPopupContent");
    const popupOverlay = new ol.Overlay({
      element: popupEl,
      autoPan: isMobInit ? false : { animation: { duration: 180 } },
      positioning: "bottom-center",
      offset: [0, -14]
    });

    const olView = new ol.View({
      center: ol.proj.fromLonLat(NT_LONLAT),
      zoom: 12.6,
      minZoom: 10,
      maxZoom: 19,
      constrainResolution: false
    });

    const mapInteractions = ol.interaction.defaults.defaults({
      pinchZoom: false,
      pinchRotate: false,
      doubleClickZoom: true,
      dragPan: true
    }).extend([
      new ol.interaction.PinchZoom({ duration: 0 })
    ]);

    const map = new ol.Map({
      target: "olMapCanvas",
      layers: [baseLayer, wardLayer, heatLayer, analysisLayer, routeLayer, customRouteLayer, poiLayer, measureLayer, liveLayer],
      overlays: [popupOverlay],
      view: olView,
      interactions: mapInteractions,
      controls: ol.control.defaults.defaults({ zoom: true, attribution: true }).extend([
        new ol.control.ScaleLine({ bar: true, steps: 2, minWidth: 80 })
      ])
    });
    if (map.getViewport()) map.getViewport().style.touchAction = "none";
    state.currentMap = map;

    // Never override user's manual zoom/pan once they interact with the map!
    let userInteractedMap = false;
    map.on("pointerdrag", () => { userInteractedMap = true; });
    const vpEl = map.getViewport();
    if (vpEl) {
      vpEl.addEventListener("touchstart", (ev) => {
        if (ev.touches && ev.touches.length >= 2) userInteractedMap = true;
      }, { passive: true });
      vpEl.addEventListener("wheel", () => { userInteractedMap = true; }, { passive: true });
      vpEl.querySelectorAll(".ol-zoom button").forEach(b => b.addEventListener("click", () => { userInteractedMap = true; }));
    }

    const showPopup = (coord3857, html) => {
      popupContentEl.innerHTML = html;
      popupEl.classList.remove("hidden");
      popupOverlay.setPosition(coord3857);
    };
    const hidePopup = () => {
      popupOverlay.setPosition(undefined);
      popupEl.classList.add("hidden");
    };
    document.getElementById("olPopupCloser").onclick = hidePopup;

    // Live mouse coordinates readout (EPSG:4326 + approximate scale)
    const coordLiveEl = document.getElementById("olCoordLive");
    const updateCoordBar = (lon, lat) => {
      const res = olView.getResolution() || 10;
      const scale = Math.round((res * 96) / 0.0254);
      coordLiveEl.textContent = `WGS84: ${lat.toFixed(5)}°N, ${lon.toFixed(5)}°E • Tỷ lệ ~1:${scale.toLocaleString("en-US")}`;
    };
    map.on("pointermove", (evt) => {
      if (evt.dragging) return;
      const [lon, lat] = ol.proj.toLonLat(evt.coordinate);
      updateCoordBar(lon, lat);
    });
    olView.on("change:resolution", () => {
      const [lon, lat] = ol.proj.toLonLat(olView.getCenter() || ol.proj.fromLonLat(NT_LONLAT));
      updateCoordBar(lon, lat);
    });

    // Populate ward polygons & heatmap
    let currentPins = [];
    let currentSegments = [];
    let activeSearchItems = [];
    let highlightedWardCode = "";
    let activePoiItems = [];
    const measureTooltips = [];

    const drawWards = (visible = true) => {
      wardSource.clear();
      wardLayer.setVisible(visible);
      if (!visible) return;
      (layersData.wards || []).forEach((w, idx) => {
        if (!w.ring || w.ring.length < 3) return;
        const coords = w.ring.map(([la, lo]) => ol.proj.fromLonLat([lo, la]));
        if (coords.length && (coords[0][0] !== coords[coords.length - 1][0] || coords[0][1] !== coords[coords.length - 1][1])) {
          coords.push(coords[0]);
        }
        const f = new ol.Feature({ geometry: new ol.geom.Polygon([coords]) });
        f.setProperties({
          featType: "WARD",
          id: w.MaXP,
          name: w.TenXP || w.MaXP,
          areaKm2: w.areaKm2,
          perimeterKm: w.perimeterKm,
          colorIdx: idx,
          highlighted: highlightedWardCode === w.MaXP
        });
        wardSource.addFeature(f);
      });
    };
    drawWards(true);

    // State sync for toolbar selectors
    const modeSel = document.getElementById("gisModeSelect");
    const ltSel = document.getElementById("gisLtSelect");
    const khSel = document.getElementById("gisKhSelect");
    modeSel.value = initMode;
    if (initLtMode && ltSel.querySelector(`option[value="${CSS.escape(initLtMode)}"]`)) ltSel.value = initLtMode;
    if (initKhMode && khSel.querySelector(`option[value="${CSS.escape(initKhMode)}"]`)) khSel.value = initKhMode;

    const syncModePickers = () => {
      ltSel.classList.toggle("hidden", modeSel.value !== "ITINERARY");
      khSel.classList.toggle("hidden", modeSel.value !== "CUSTOMER");
    };
    syncModePickers();

    const getApiMode = () => {
      if (modeSel.value === "ITINERARY") return ltSel.value || (hasDraft ? "DRAFT_PREVIEW" : "DD_ALL");
      if (modeSel.value === "CUSTOMER") return khSel.value || "DD_ALL";
      if (modeSel.value === "PARTNERS") return "DV_ALL";
      if (modeSel.value === "WARDS") return "XP_ALL";
      return "DD_ALL";
    };

    const setRightTab = (tab) => {
      document.getElementById("olRightTabLayers").classList.toggle("active", tab === "layers");
      document.getElementById("olRightTabStops").classList.toggle("active", tab === "stops");
      document.getElementById("olRightTabDirs").classList.toggle("active", tab === "dirs");
      document.getElementById("olPaneLayers").classList.toggle("hidden", tab !== "layers");
      document.getElementById("olPaneStops").classList.toggle("hidden", tab !== "stops");
      document.getElementById("olPaneDirs").classList.toggle("hidden", tab !== "dirs");
    };
    document.getElementById("olRightTabLayers").onclick = () => setRightTab("layers");
    document.getElementById("olRightTabStops").onclick = () => setRightTab("stops");
    document.getElementById("olRightTabDirs").onclick = () => setRightTab("dirs");

    const openDrawerMobile = (which) => {
      const ld = document.getElementById("gisDrawerLeft");
      const rd = document.getElementById("gisDrawerRight");
      const dock = document.getElementById("olToolsDock");
      ld.classList.add("collapsed");
      rd.classList.add("collapsed");
      dock.classList.remove("mob-open");
      if (which === "left") ld.classList.remove("collapsed");
      if (which === "right") rd.classList.remove("collapsed");
      if (which === "tools") dock.classList.add("mob-open");
    };

    document.getElementById("gisToggleLeft").onclick = () => {
      document.getElementById("gisDrawerLeft").classList.toggle("collapsed");
      setTimeout(() => map.updateSize(), 200);
    };
    document.getElementById("gisToggleRight").onclick = () => {
      document.getElementById("gisDrawerRight").classList.toggle("collapsed");
      setTimeout(() => map.updateSize(), 200);
    };
    document.getElementById("mobCloseLeftDrawer").onclick = () => document.getElementById("gisDrawerLeft").classList.add("collapsed");
    document.getElementById("mobCloseRightDrawer").onclick = () => document.getElementById("gisDrawerRight").classList.add("collapsed");
    document.getElementById("mobCloseToolsDock").onclick = () => document.getElementById("olToolsDock").classList.remove("mob-open");
    document.getElementById("mobBtnGisSearch").onclick = () => openDrawerMobile("left");
    document.getElementById("mobBtnGisLayers").onclick = () => { setRightTab("layers"); openDrawerMobile("right"); };
    document.getElementById("mobBtnGisTools").onclick = () => openDrawerMobile("tools");
    document.getElementById("mobBtnGisDetails").onclick = () => { setRightTab("stops"); openDrawerMobile("right"); };

    // Basemap switching (clean instant swap)
    document.getElementById("gisBasemap").onchange = (e) => {
      const next = createOlTileLayer(e.target.value);
      map.getLayers().setAt(0, next);
    };

    // Layer tree toggles
    document.getElementById("chkLayerWards").onchange = (e) => drawWards(e.target.checked);
    document.getElementById("chkLayerRoutes").onchange = (e) => routeLayer.setVisible(e.target.checked);
    document.getElementById("chkLayerDest").onchange = (e) => { poiLayer.setVisible(e.target.checked); };
    const partnerChk = document.getElementById("chkLayerPartners");
    if (partnerChk) {
      partnerChk.onchange = (e) => {
        if (e.target.checked) {
          modeSel.value = "PARTNERS";
          syncModePickers();
          loadCurrentMode(true);
        } else if (modeSel.value === "PARTNERS") {
          modeSel.value = "OVERVIEW";
          syncModePickers();
          loadCurrentMode(true);
        }
      };
    }
    document.getElementById("chkLayerLive").onchange = (e) => liveLayer.setVisible(e.target.checked);

    let heatOn = false;
    document.getElementById("olBtnHeat").onclick = () => {
      heatOn = !heatOn;
      heatSource.clear();
      if (heatOn) {
        (layersData.destinations || []).forEach(d => {
          const f = new ol.Feature({ geometry: new ol.geom.Point(ol.proj.fromLonLat([d.KinhDo, d.ViDo])) });
          f.set("weight", d.GiaVe > 100000 ? 1.0 : 0.65);
          heatSource.addFeature(f);
        });
      }
      heatLayer.setVisible(heatOn);
      document.getElementById("olBtnHeat").classList.toggle("btn-amber", heatOn);
    };

    // Inspector & Feature Details
    const inspectFeature = (obj, lat, lng, shapeKey = "ShapeDDDV") => {
      const dmsLat = toDms(lat, true), dmsLng = toDms(lng, false);
      const utm = toUtm49N(lat, lng);
      const wkt = obj?.[shapeKey] || formatWktPoint(lng, lat);
      const ward = findWardAt(lat, lng, layersData.wards);
      const id = obj?.id || obj?.MaDDDV || obj?.MaDVDK || obj?.MaXP || "";
      const title = obj?.title || obj?.TenDDDV || obj?.TenDVDK || obj?.TenXP || "Điểm bản đồ";
      const box = document.getElementById("gisDetailBox");
      if (box) {
        box.innerHTML = `
          <div style="font-weight:800;color:var(--navy-900);margin-bottom:4px">${esc(title)} ${id ? `(${esc(id)})` : ""}</div>
          <div style="font-size:11.5px;line-height:1.55">
            ${obj?.detail ? esc(obj.detail).replace(/\n/g, "<br/>") + "<br/>" : ""}
            <b>WGS84:</b> ${lat.toFixed(6)}, ${lng.toFixed(6)}<br/>
            <b>DMS:</b> ${dmsLat}, ${dmsLng}<br/>
            <b>UTM (${utm.zone}):</b> E ${utm.easting}m • N ${utm.northing}m<br/>
            <b>Xã/Phường:</b> ${esc(ward ? ward.TenXP : (obj?.TenXP || "Vịnh Nha Trang"))}<br/>
            <b>WKT:</b> <code>${esc(wkt)}</code>
          </div>`;
      }
      return { dmsLat, dmsLng, utm, ward, wkt };
    };

    const zoomToCoords = (lat, lng, zoom = 15.2) => {
      olView.animate({ center: ol.proj.fromLonLat([lng, lat]), zoom, duration: 350 });
    };

    const showPoiPopup = (pin) => {
      const info = inspectFeature(pin, pin.lat, pin.lng, pin.kind === "DV" ? "ShapeDVDK" : "ShapeDDDV");
      const canEdit = (s.isAdmin || s.isNV) && pin.kind === "DD" && pin.id && String(pin.id).startsWith("DD");
      const html = `
        <div class="ol-pop-title">${esc(pin.title)} <span class="badge badge-blue">${esc(pin.id || pin.kind)}</span></div>
        <div class="ol-pop-sub">${esc(pin.sub || info.ward?.TenXP || "")}</div>
        <div class="ol-pop-meta">${esc(pin.detail || `Tọa độ: ${pin.lat.toFixed(5)}, ${pin.lng.toFixed(5)}`).replace(/\n/g, "<br/>")}</div>
        <div class="ol-pop-acts">
          <button type="button" class="btn btn-blue btn-xs" id="olPopRouteHere">Chỉ đường tới đây</button>
          <button type="button" class="btn btn-teal btn-xs" id="olPopBufferHere">Vùng đệm 1.5km</button>
          ${canEdit ? `<button type="button" class="btn btn-amber btn-xs" id="olPopEditCoord">Sửa tọa độ</button>` : ""}
        </div>`;
      showPopup(ol.proj.fromLonLat([pin.lng, pin.lat]), html);
      setTimeout(() => {
        const bRoute = document.getElementById("olPopRouteHere");
        if (bRoute) bRoute.onclick = async () => {
          const origin = await obtainDevicePosition(true);
          document.getElementById("olRouteStart").value = `${origin.lat.toFixed(6)}, ${origin.lng.toFixed(6)}`;
          document.getElementById("olRouteEnd").value = `${pin.lat.toFixed(6)}, ${pin.lng.toFixed(6)}`;
          await runCustomRoute();
        };
        const bBuf = document.getElementById("olPopBufferHere");
        if (bBuf) bBuf.onclick = () => runSpatialBufferAt(pin.lat, pin.lng, Number(document.getElementById("olBufferMeters").value || 1500));
        const bEd = document.getElementById("olPopEditCoord");
        if (bEd) bEd.onclick = () => {
          const ddObj = (layersData.destinations || []).find(d => d.MaDDDV === pin.id);
          if (!ddObj) return;
          openMapPickerModal({
            lat: pin.lat,
            lng: pin.lng,
            title: `Cập nhật tọa độ [${ddObj.TenDDDV}]`,
            onPick: async ({ lat: nLa, lng: nLn }) => {
              await api("POST", "/api/destinations/save", { ...ddObj, isNew: false, ViDo: nLa, KinhDo: nLn, ShapeDDDV: formatWktPoint(nLn, nLa) });
              invalidateGisCache();
              await refreshLookups(true);
              await loadGisLayers(true);
              await loadCurrentMode(true);
              showToast(`Đã cập nhật tọa độ [${ddObj.TenDDDV}].`, "ok");
            }
          });
        };
      }, 20);
    };

    // Fit Extent helper
    const fitToCurrentFeatures = () => {
      const ext = ol.extent.createEmpty();
      let has = false;
      [poiSource, routeSource, customRouteSource].forEach(src => {
        src.getFeatures().forEach(f => {
          ol.extent.extend(ext, f.getGeometry().getExtent());
          has = true;
        });
      });
      if (has && !ol.extent.isEmpty(ext)) {
        olView.fit(ext, { padding: [45, 45, 45, 45], maxZoom: 15, duration: 350 });
      } else {
        olView.animate({ center: ol.proj.fromLonLat(NT_LONLAT), zoom: 12.6, duration: 350 });
      }
    };

    document.getElementById("olCtrlExtent").onclick = () => {
      userInteractedMap = false;
      olView.animate({ center: ol.proj.fromLonLat(NT_LONLAT), zoom: 12.3, duration: 300 });
    };
    document.getElementById("olCtrlFit").onclick = () => {
      userInteractedMap = false;
      fitToCurrentFeatures();
    };
    document.getElementById("olCtrlFull").onclick = () => {
      const el = document.querySelector(".ol-webgis-shell");
      if (!document.fullscreenElement) el?.requestFullscreen?.().catch(() => {});
      else document.exitFullscreen?.().catch(() => {});
      setTimeout(() => map.updateSize(), 250);
    };

    // Highlight leg helper
    let activeHighlightSeg = -1;
    const renderSegments = (segs) => {
      routeSource.clear();
      (segs || []).forEach((seg, idx) => {
        const coords = (seg.pts || []).map(p => ol.proj.fromLonLat([p[1], p[0]]));
        if (coords.length < 2) return;
        const f = new ol.Feature({ geometry: new ol.geom.LineString(coords) });
        f.setProperties({
          featType: "ROUTE_LEG",
          segIndex: idx,
          color: seg.color || "#0284C7",
          dashed: Boolean(seg.dashed || seg.isReturn || seg.kind === "sea" || seg.kind === "cable"),
          highlighted: activeHighlightSeg === idx
        });
        routeSource.addFeature(f);
      });
    };

    // Load current Map Mode data
    const loadCurrentMode = async (shouldFit = true) => {
      hidePopup();
      activeHighlightSeg = -1;
      const mode = getApiMode();
      let mapData = null;

      try {
        if (mode === "DRAFT_PREVIEW" && state.draftItinerary) {
          const snap = state.draftItinerary;
          mapData = await api("POST", "/api/itineraries/preview/map", {
            maLT: snap.curMa || "BAN_NHAP",
            itinerary: snap.header || {},
            stops: snap.stops || []
          });
        } else {
          const localOv = buildLocalOverviewMapData(mode);
          if (localOv) {
            mapData = localOv;
          } else {
            mapData = await api("GET", `/api/map/${encodeURIComponent(mode)}`);
          }
        }
      } catch (err) {
        showToast(err.message || "Không tải được lớp dữ liệu bản đồ.", "err");
        return;
      }

      currentPins = (mapData.pins || mapData.markers || []).map(p => {
        const ddObj = p.kind === "DD" ? (layersData.destinations || []).find(d => d.MaDDDV === p.id) : null;
        return {
          ...p,
          lat: Number(p.lat ?? p.ViDo ?? 12.2405),
          lng: Number(p.lng ?? p.KinhDo ?? 109.1925),
          cat: ddObj?.MaLoaiDDDV || p.MaLoaiDDDV || "",
          MaXP: ddObj?.MaXP || "",
          color: p.color || (ddObj ? CAT_COLORS[ddObj.MaLoaiDDDV] : null) || (p.kind === "DV" ? "#0D9488" : "#1F4E79")
        };
      });
      currentSegments = mapData.segments || [];

      poiSource.clear();
      currentPins.forEach(p => {
        const f = new ol.Feature({ geometry: new ol.geom.Point(ol.proj.fromLonLat([p.lng, p.lat])) });
        f.setProperties({ featType: "POI", pin: p, kind: p.kind, num: p.num, cat: p.cat, color: p.color, id: p.id, highlighted: false });
        poiSource.addFeature(f);
      });
      renderSegments(currentSegments);

      // Update Right Stops List & Directions
      const stopWrap = document.getElementById("gisStopCards");
      stopWrap.innerHTML = currentPins.length
        ? currentPins.map(p => `
            <div class="map-dir-card" data-pin-id="${esc(p.id)}" data-lat="${p.lat}" data-lng="${p.lng}">
              <div class="map-dir-num" style="background:${esc(p.color)}">${esc(p.num || "•")}</div>
              <div style="min-width:0;flex:1">
                <div style="font-weight:700;font-size:12.5px;color:var(--navy-900)">${esc(p.title)}</div>
                <div style="font-size:11px;color:var(--text-subtle)">${esc(p.sub || "")}</div>
              </div>
              <button type="button" class="btn btn-teal btn-xs" data-guide-pin="${esc(p.id)}" title="Dẫn đường từ vị trí thiết bị tới điểm này">GPS →</button>
            </div>`).join("")
        : `<div class="map-detail-box">Chưa có điểm nào trong chế độ này.</div>`;

      stopWrap.querySelectorAll(".map-dir-card").forEach(el => {
        el.onclick = () => {
          const pin = currentPins.find(x => x.id === el.dataset.pinId);
          if (pin) {
            zoomToCoords(pin.lat, pin.lng, 15.5);
            showPoiPopup(pin);
          }
        };
      });
      stopWrap.querySelectorAll("[data-guide-pin]").forEach(btn => {
        btn.onclick = (ev) => {
          ev.stopPropagation();
          const idx = currentPins.findIndex(x => x.id === btn.dataset.guidePin);
          setRightTab("dirs");
          if (isMobInit) openDrawerMobile("right");
          runDeviceToStopsGuide(idx >= 0 ? idx : 0);
        };
      });

      const dirs = mapData.directions || [];
      const dirsWrap = document.getElementById("gisDirectionsWrap");
      const dirsEmpty = document.getElementById("gisDirsEmpty");
      const dirsList = document.getElementById("gisDirectionsList");
      if (dirs.length) {
        dirsWrap.classList.remove("hidden");
        dirsEmpty.classList.add("hidden");
        const totalKm = dirs.reduce((a, d) => a + Number(d.km || 0), 0);
        document.getElementById("gisDirSummary").textContent = `${dirs.length} chặng • ${totalKm.toFixed(2)} km`;
        dirsList.innerHTML = dirs.map((d, i) => `
          <div class="map-dir-card" data-seg="${i}">
            <div class="map-dir-num" style="background:${esc(d.color || "#0284C7")}">${d.legNo || i + 1}</div>
            <div style="min-width:0;flex:1">
              <div style="font-weight:700;font-size:12px">${esc(d.label || d.streetSummary)}</div>
              <div style="font-size:11px;color:var(--text-muted)">${Number(d.km || 0).toFixed(2)} km • ~${d.minutes || 5} phút • ${esc(d.streetSummary || "")}</div>
            </div>
          </div>`).join("");
        dirsList.querySelectorAll("[data-seg]").forEach(el => {
          el.onclick = () => {
            const idx = Number(el.dataset.seg);
            activeHighlightSeg = activeHighlightSeg === idx ? -1 : idx;
            renderSegments(currentSegments);
            if (currentSegments[idx]?.pts?.length >= 2) {
              const ex = ol.extent.boundingExtent(currentSegments[idx].pts.map(p => ol.proj.fromLonLat([p[1], p[0]])));
              olView.fit(ex, { padding: [55, 55, 55, 55], maxZoom: 15.5, duration: 350 });
            }
          };
        });
      } else {
        dirsWrap.classList.add("hidden");
        dirsEmpty.classList.remove("hidden");
      }

      document.getElementById("gisClearHighlight").onclick = () => {
        activeHighlightSeg = -1;
        renderSegments(currentSegments);
        fitToCurrentFeatures();
      };

      // Also populate Left Search table cleanly with current domain items
      runLeftSearch();
      if (shouldFit && !userInteractedMap) fitToCurrentFeatures();
    };

    modeSel.onchange = () => { userInteractedMap = false; syncModePickers(); loadCurrentMode(true); };
    ltSel.onchange = () => { userInteractedMap = false; loadCurrentMode(true); };
    khSel.onchange = () => { userInteractedMap = false; loadCurrentMode(true); };

    // ------------------------------------------------------------------------
    // LEFT PANEL: DAUQUANGLOC SEARCH & ADVANCED SPATIAL/ATTRIBUTE SEARCH
    // ------------------------------------------------------------------------
    const renderSearchResults = (rows, targetType) => {
      activeSearchItems = rows;
      const metaEl = document.getElementById("olSearchMeta");
      const wrap = document.getElementById("olSearchResults");
      metaEl.textContent = `Tìm thấy ${rows.length} đối tượng (${targetType === "DV" ? "Đối tác DV" : targetType === "XP" ? "Xã/Phường" : "Điểm đến"}).`;

      if (!rows.length) {
        wrap.innerHTML = `<div style="padding:14px;text-align:center;color:var(--text-subtle);font-size:12px">Không tìm thấy đối tượng phù hợp.</div>`;
        return;
      }

      wrap.innerHTML = `
        <table class="data-table ol-res-table">
          <thead><tr><th>Đối tượng</th><th>Khu vực / Loại</th><th>Thao tác</th></tr></thead>
          <tbody>
            ${rows.map((r, i) => `
              <tr>
                <td><b>${esc(r.TenDDDV || r.TenDVDK || r.TenXP)}</b><div style="font-size:10.5px;color:var(--text-subtle)">${esc(r.MaDDDV || r.MaDVDK || r.MaXP)}${r.distKm !== undefined ? ` • ${r.distKm.toFixed(2)} km` : ""}</div></td>
                <td style="font-size:11px">${esc(r.TenXP || `${Number(r.areaKm2 || 0).toFixed(1)} km²`)}<div style="color:var(--teal-600);font-weight:700">${r.GiaVe !== undefined ? fmtGiaVe(r.GiaVe) : (r.ChiPhi !== undefined ? fmtMoney(r.ChiPhi) : "")}</div></td>
                <td class="ol-res-actions">
                  <button type="button" class="btn btn-blue btn-xs" data-zoom-idx="${i}">Zoom</button>
                  <button type="button" class="btn btn-outline btn-xs" data-bbox-idx="${i}">Bbox</button>
                </td>
              </tr>`).join("")}
          </tbody>
        </table>`;

      wrap.querySelectorAll("[data-zoom-idx]").forEach(btn => {
        btn.onclick = () => {
          const item = rows[Number(btn.dataset.zoomIdx)];
          if (!item) return;
          const pt = item.ViDo && item.KinhDo ? { lat: item.ViDo, lng: item.KinhDo } : (item.ring ? { lat: ringCentroid(item.ring)[0], lng: ringCentroid(item.ring)[1] } : resolvePointCoords(item, "ShapeDDDV"));
          poiSource.getFeatures().forEach(f => f.set("highlighted", f.get("id") === (item.MaDDDV || item.MaDVDK)));
          zoomToCoords(pt.lat, pt.lng, 16);
          const matchPin = currentPins.find(p => p.id === (item.MaDDDV || item.MaDVDK));
          if (matchPin) showPoiPopup(matchPin);
          else {
            inspectFeature(item, pt.lat, pt.lng, targetType === "DV" ? "ShapeDVDK" : "ShapeDDDV");
            showPopup(ol.proj.fromLonLat([pt.lng, pt.lat]), `<div class="ol-pop-title">${esc(item.TenDDDV || item.TenDVDK || item.TenXP)}</div><div class="ol-pop-sub">${esc(item.TenXP || "")}</div>`);
          }
        };
      });

      wrap.querySelectorAll("[data-bbox-idx]").forEach(btn => {
        btn.onclick = () => {
          const item = rows[Number(btn.dataset.bboxIdx)];
          if (!item) return;
          if (item.ring && item.ring.length >= 3) {
            highlightedWardCode = item.MaXP;
            drawWards(true);
            const ex = ol.extent.boundingExtent(item.ring.map(([la, lo]) => ol.proj.fromLonLat([lo, la])));
            olView.fit(ex, { padding: [40, 40, 40, 40], duration: 350 });
          } else {
            const pt = item.ViDo && item.KinhDo ? { lat: item.ViDo, lng: item.KinhDo } : resolvePointCoords(item, "ShapeDDDV");
            const ward = (layersData.wards || []).find(w => w.MaXP === item.MaXP);
            if (ward && ward.ring?.length >= 3) {
              highlightedWardCode = ward.MaXP;
              drawWards(true);
              const ex = ol.extent.boundingExtent(ward.ring.map(([la, lo]) => ol.proj.fromLonLat([lo, la])));
              olView.fit(ex, { padding: [45, 45, 45, 45], duration: 350 });
            } else {
              zoomToCoords(pt.lat, pt.lng, 15.2);
            }
          }
        };
      });
    };

    const runLeftSearch = () => {
      const kw = (document.getElementById("olSearchWhat")?.value || "").trim().toLowerCase();
      const target = document.getElementById("olSearchTarget")?.value || "DD";
      const ward = document.getElementById("olSearchWhere")?.value || "";
      const list = target === "DV" ? (layersData.partners || []) : target === "XP" ? (layersData.wards || []) : (layersData.destinations || []);
      const filtered = list.filter(x => {
        if (ward && target !== "XP" && x.MaXP !== ward) return false;
        if (ward && target === "XP" && x.MaXP !== ward) return false;
        if (!kw) return true;
        return `${x.MaDDDV || ""} ${x.TenDDDV || ""} ${x.MaDVDK || ""} ${x.TenDVDK || ""} ${x.MaXP || ""} ${x.TenXP || ""} ${x.TenLoaiDDDV || ""}`.toLowerCase().includes(kw);
      });
      renderSearchResults(filtered, target);
    };

    document.getElementById("olBtnSearchRun").onclick = runLeftSearch;
    document.getElementById("olSearchWhat").addEventListener("keydown", (e) => { if (e.key === "Enter") runLeftSearch(); });
    document.getElementById("olBtnSearchReset").onclick = () => {
      document.getElementById("olSearchWhat").value = "";
      document.getElementById("olSearchWhere").value = "";
      highlightedWardCode = "";
      drawWards(document.getElementById("chkLayerWards").checked);
      poiSource.getFeatures().forEach(f => f.set("highlighted", false));
      runLeftSearch();
    };

    // Advanced Search Modal (Tìm kiếm thuộc tính / không gian / xung quanh)
    const openAdvancedSearchModal = () => {
      const catOpts = (state.lookups?.loaiDDDV || []).map(c => `<option value="${esc(c.MaLoaiDDDV)}">${esc(c.TenLoaiDDDV)}</option>`).join("");
      const wardOpts = wardsList.map(w => `<option value="${esc(w.MaXP)}">${esc(w.TenXP)}</option>`).join("");
      showModal({
        title: "Tìm kiếm nâng cao (Thuộc tính & Không gian GIS)",
        large: true,
        bodyHtml: `
          <div class="tab-bar" style="margin-bottom:12px">
            <button type="button" class="tab-btn active" id="advTabAttr">Tìm kiếm thuộc tính</button>
            <button type="button" class="tab-btn" id="advTabSpatial">Tìm kiếm không gian (Xã/Phường)</button>
            <button type="button" class="tab-btn" id="advTabRadius">Tìm kiếm xung quanh (Bán kính)</button>
          </div>
          <div id="advPaneAttr" class="form-grid">
            <div class="field"><label>Loại điểm đến</label><select id="advAttrCat"><option value="">-- Tất cả --</option>${catOpts}</select></div>
            <div class="field"><label>Giá vé tối đa (VNĐ)</label><input id="advAttrMaxPrice" type="number" min="0" placeholder="Ví dụ: 100000" /></div>
            <div class="field col-span-2"><label>Từ khóa tên / mô tả</label><input id="advAttrKw" placeholder="Nhập từ khóa thuộc tính..." /></div>
          </div>
          <div id="advPaneSpatial" class="form-grid hidden">
            <div class="field"><label>Xã / Phường ranh giới *</label><select id="advSpWard">${wardOpts}</select></div>
            <div class="field"><label>Lớp đối tượng</label><select id="advSpLayer"><option value="DD">Điểm đến dịch vụ</option>${isAdmin ? `<option value="DV">Đối tác DV đi kèm</option>` : ""}</select></div>
          </div>
          <div id="advPaneRadius" class="form-grid hidden">
            <div class="field"><label>Vĩ độ tâm (Lat)</label><input id="advRadLat" type="number" step="0.0001" value="${NT_CENTER[0]}" /></div>
            <div class="field"><label>Kinh độ tâm (Lng)</label><input id="advRadLng" type="number" step="0.0001" value="${NT_CENTER[1]}" /></div>
            <div class="field"><label>Bán kính (m)</label><input id="advRadMeters" type="number" min="100" max="20000" value="2000" /></div>
            <div class="field"><label>Đối tượng tìm</label><select id="advRadLayer"><option value="DD">Điểm đến dịch vụ</option>${isAdmin ? `<option value="DV">Đối tác DV đi kèm</option>` : ""}</select></div>
          </div>`,
        footHtml: `<button type="button" class="btn btn-primary" id="advExecBtn">${ico("search", 14)} Thực hiện truy vấn &amp; Hiển thị bản đồ</button><button type="button" class="btn btn-outline" onclick="closeModal()">Đóng</button>`
      });

      let advMode = "attr";
      const sw = (m) => {
        advMode = m;
        document.getElementById("advTabAttr").classList.toggle("active", m === "attr");
        document.getElementById("advTabSpatial").classList.toggle("active", m === "spatial");
        document.getElementById("advTabRadius").classList.toggle("active", m === "radius");
        document.getElementById("advPaneAttr").classList.toggle("hidden", m !== "attr");
        document.getElementById("advPaneSpatial").classList.toggle("hidden", m !== "spatial");
        document.getElementById("advPaneRadius").classList.toggle("hidden", m !== "radius");
      };
      document.getElementById("advTabAttr").onclick = () => sw("attr");
      document.getElementById("advTabSpatial").onclick = () => sw("spatial");
      document.getElementById("advTabRadius").onclick = () => sw("radius");

      document.getElementById("advExecBtn").onclick = () => {
        analysisSource.clear();
        if (advMode === "attr") {
          const cat = document.getElementById("advAttrCat").value;
          const maxP = Number(document.getElementById("advAttrMaxPrice").value || 0);
          const kw = (document.getElementById("advAttrKw").value || "").trim().toLowerCase();
          const matched = (layersData.destinations || []).filter(d => {
            if (cat && d.MaLoaiDDDV !== cat) return false;
            if (maxP > 0 && Number(d.GiaVe || 0) > maxP) return false;
            if (kw && !`${d.MaDDDV} ${d.TenDDDV} ${d.TenXP}`.toLowerCase().includes(kw)) return false;
            return true;
          });
          document.getElementById("olSearchTarget").value = "DD";
          renderSearchResults(matched, "DD");
          const setIds = new Set(matched.map(x => x.MaDDDV));
          poiSource.getFeatures().forEach(f => f.set("highlighted", setIds.has(f.get("id"))));
          showToast(`Truy vấn thuộc tính: ${matched.length} điểm đến phù hợp.`, "ok");
        } else if (advMode === "spatial") {
          const xp = document.getElementById("advSpWard").value;
          const lyr = document.getElementById("advSpLayer").value;
          const ward = wardsList.find(w => w.MaXP === xp);
          const srcList = lyr === "DV" ? (layersData.partners || []) : (layersData.destinations || []);
          const matched = srcList.filter(x => x.MaXP === xp || (ward?.ring?.length >= 3 && pointInRing(x.ViDo, x.KinhDo, ward.ring)));
          highlightedWardCode = xp;
          drawWards(true);
          if (ward?.ring?.length >= 3) {
            olView.fit(ol.extent.boundingExtent(ward.ring.map(([la, lo]) => ol.proj.fromLonLat([lo, la]))), { padding: [45, 45, 45, 45], duration: 350 });
          }
          renderSearchResults(matched, lyr);
          showToast(`Không gian [${ward?.TenXP || xp}]: ${matched.length} đối tượng.`, "ok");
        } else {
          const la = Number(document.getElementById("advRadLat").value || NT_CENTER[0]);
          const ln = Number(document.getElementById("advRadLng").value || NT_CENTER[1]);
          const rMeters = Math.max(100, Number(document.getElementById("advRadMeters").value || 2000));
          const lyr = document.getElementById("advRadLayer").value;
          runSpatialBufferAt(la, ln, rMeters, lyr);
        }
        closeModal();
      };
    };
    document.getElementById("olOpenAdvSearch").onclick = openAdvancedSearchModal;
    document.getElementById("olAdvSearchTopBtn").onclick = openAdvancedSearchModal;

    // ------------------------------------------------------------------------
    // BOTTOM TOOL DOCK: TÌM ĐƯỜNG A -> B, ĐI TỚI PHƯỜNG, ĐO LƯỜNG, VÙNG ĐỆM
    // ------------------------------------------------------------------------
    let pickStep = 0;
    const runCustomRoute = async () => {
      const parseCoord = (val) => {
        const parts = String(val || "").split(/[\s,;]+/).map(Number).filter(Number.isFinite);
        if (parts.length < 2) return null;
        return parts[0] > 50 ? [parts[1], parts[0]] : [parts[0], parts[1]];
      };
      const a = parseCoord(document.getElementById("olRouteStart").value);
      const b = parseCoord(document.getElementById("olRouteEnd").value);
      if (!a || !b) { showToast("Vui lòng nhập hoặc chọn đủ Tọa độ điểm đi (A) và điểm đến (B)!", "warn"); return; }

      customRouteSource.clear();
      const fA = new ol.Feature({ geometry: new ol.geom.Point(ol.proj.fromLonLat([a[1], a[0]])) });
      fA.setProperties({ kind: "endpoint", role: "A" });
      const fB = new ol.Feature({ geometry: new ol.geom.Point(ol.proj.fromLonLat([b[1], b[0]])) });
      fB.setProperties({ kind: "endpoint", role: "B" });
      customRouteSource.addFeatures([fA, fB]);

      let routeRes = null;
      try {
        routeRes = await api("GET", `/api/gis/route?fromLat=${a[0]}&fromLng=${a[1]}&toLat=${b[0]}&toLng=${b[1]}`);
      } catch {
        const km = Number((havKm(a, b) * 1.24).toFixed(2));
        routeRes = { km, minutes: Math.max(2, Math.round((km / 28) * 60)), streets: ["Đường Nha Trang"], pts: [a, b] };
      }

      const lineCoords = (routeRes.pts || [a, b]).map(p => ol.proj.fromLonLat([p[1], p[0]]));
      const fLine = new ol.Feature({ geometry: new ol.geom.LineString(lineCoords) });
      fLine.setProperties({ kind: "route" });
      customRouteSource.addFeature(fLine);
      olView.fit(fLine.getGeometry().getExtent(), { padding: [55, 55, 55, 55], maxZoom: 15.5, duration: 350 });
      document.getElementById("olRouteResult").innerHTML =
        `<b>${Number(routeRes.km || 0).toFixed(2)} km (~${routeRes.minutes || 5} phút)</b> • Qua: ${esc((routeRes.streets || []).join(" → "))}`;
    };

    document.getElementById("olBtnFindRoute").onclick = runCustomRoute;
    document.getElementById("olBtnClearRoute").onclick = () => {
      customRouteSource.clear();
      document.getElementById("olRouteStart").value = "";
      document.getElementById("olRouteEnd").value = "";
      document.getElementById("olRouteResult").textContent = "Đã xóa tuyến đường tìm kiếm.";
      pickStep = 0;
    };

    document.getElementById("olGoToWard").onchange = (e) => {
      const code = e.target.value;
      highlightedWardCode = code;
      drawWards(true);
      document.getElementById("chkLayerWards").checked = true;
      const ward = wardsList.find(w => w.MaXP === code);
      if (ward && ward.ring?.length >= 3) {
        const ex = ol.extent.boundingExtent(ward.ring.map(([la, lo]) => ol.proj.fromLonLat([lo, la])));
        olView.fit(ex, { padding: [45, 45, 45, 45], duration: 350 });
        const cntDD = (layersData.destinations || []).filter(d => d.MaXP === code).length;
        showToast(`${ward.TenXP}: Diện tích ${Number(ward.areaKm2 || 0).toFixed(2)} km² • ${cntDD} điểm đến.`, "ok");
      }
    };

    const runSpatialBufferAt = (lat, lng, radiusMeters = 1500, targetLayer = "DD") => {
      analysisSource.clear();
      const radiusKm = radiusMeters / 1000;
      const center3857 = ol.proj.fromLonLat([lng, lat]);
      const circleGeom = new ol.geom.Circle(center3857, radiusMeters / Math.cos(toRad(lat)));
      analysisSource.addFeature(new ol.Feature({ geometry: circleGeom }));
      analysisSource.addFeature(new ol.Feature({ geometry: new ol.geom.Point(center3857) }));

      const pool = targetLayer === "DV" ? (layersData.partners || []) : (layersData.destinations || []);
      const inside = pool
        .map(p => ({ ...p, distKm: havKm([lat, lng], [p.ViDo, p.KinhDo]) }))
        .filter(p => p.distKm <= radiusKm)
        .sort((a, b) => a.distKm - b.distKm);

      renderSearchResults(inside, targetLayer);
      document.getElementById("gisReadoutText").textContent =
        `Vùng đệm ${(radiusMeters / 1000).toFixed(2)} km tại (${lat.toFixed(4)}, ${lng.toFixed(4)}): tìm thấy ${inside.length} đối tượng.`;
      document.getElementById("gisFloatReadout").classList.remove("hidden");
      olView.fit(circleGeom.getExtent(), { padding: [45, 45, 45, 45], duration: 350 });
    };

    // OpenLayers Draw Interaction for Measure Length & Area (Yellow Badges like DauQuangLoc)
    let measureDraw = null;
    const clearMeasure = () => {
      if (measureDraw) { map.removeInteraction(measureDraw); measureDraw = null; }
      measureSource.clear();
      while (measureTooltips.length) map.removeOverlay(measureTooltips.pop());
      document.getElementById("olMeasureResult").textContent = "Đã xóa kết quả đo đạc.";
      document.getElementById("gisFloatReadout").classList.add("hidden");
    };
    document.getElementById("olBtnClearMeasure").onclick = () => {
      document.querySelector('input[name="olMeasureMode"][value="none"]').checked = true;
      clearMeasure();
    };

    const formatLengthLabel = (line) => {
      const len = ol.sphere.getLength(line);
      return len >= 1000 ? `${(len / 1000).toFixed(2)} km (${len.toFixed(0)} m)` : `${len.toFixed(2)} m`;
    };
    const formatAreaLabel = (poly) => {
      const area = ol.sphere.getArea(poly);
      return area >= 10000 ? `${(area / 10000).toFixed(2)} ha` : `${area.toFixed(1)} m²`;
    };

    document.querySelectorAll('input[name="olMeasureMode"]').forEach(radio => {
      radio.onchange = () => {
        if (measureDraw) { map.removeInteraction(measureDraw); measureDraw = null; }
        const val = radio.value;
        if (val === "none") return;

        const geomType = val === "area" ? "Polygon" : "LineString";
        measureDraw = new ol.interaction.Draw({ source: measureSource, type: geomType });
        map.addInteraction(measureDraw);

        let tipEl = null, tipOverlay = null, listener = null;
        measureDraw.on("drawstart", (evt) => {
          tipEl = document.createElement("div");
          tipEl.className = "ol-tooltip ol-tooltip-measure";
          tipOverlay = new ol.Overlay({ element: tipEl, offset: [0, -14], positioning: "bottom-center" });
          map.addOverlay(tipOverlay);
          measureTooltips.push(tipOverlay);
          listener = evt.feature.getGeometry().on("change", (gEvt) => {
            const g = gEvt.target;
            const out = geomType === "Polygon" ? formatAreaLabel(g) : formatLengthLabel(g);
            const coord = geomType === "Polygon" ? g.getInteriorPoint().getCoordinates() : g.getLastCoordinate();
            tipEl.textContent = out;
            tipOverlay.setPosition(coord);
            document.getElementById("olMeasureResult").innerHTML = `Kết quả đo: <b style="color:#B45309">${out}</b>`;
          });
        });
        measureDraw.on("drawend", () => {
          if (tipEl) tipEl.className = "ol-tooltip ol-tooltip-static";
          if (tipOverlay) tipOverlay.setOffset([0, -8]);
          if (listener && ol.Observable) ol.Observable.unByKey(listener);
        });
      };
    });

    // Clear all map overlays & tools
    document.getElementById("olActClearAll").onclick = () => {
      clearMeasure();
      analysisSource.clear();
      customRouteSource.clear();
      highlightedWardCode = "";
      drawWards(document.getElementById("chkLayerWards").checked);
      poiSource.getFeatures().forEach(f => f.set("highlighted", false));
      hidePopup();
      document.getElementById("olBtnClearRoute").click();
      document.querySelector('input[name="olMeasureMode"][value="none"]').checked = true;
      showToast("Đã xóa toàn bộ lớp phân tích, đo đạc và lộ trình tạm.", "ok");
    };
    document.getElementById("gisClearAnalysisBtn").onclick = () => {
      analysisSource.clear();
      document.getElementById("gisFloatReadout").classList.add("hidden");
    };

    // Map click handler (POI Identify / Route A->B Pick / Spatial Buffer / Ward Identify)
    map.on("singleclick", (evt) => {
      if (measureDraw) return; // Draw interaction handles clicks during measure
      const [lon, lat] = ol.proj.toLonLat(evt.coordinate);

      if (document.getElementById("olChkRoutePick").checked) {
        if (pickStep % 2 === 0) {
          document.getElementById("olRouteStart").value = `${lat.toFixed(6)}, ${lon.toFixed(6)}`;
          showToast("Đã chọn Điểm đi (A). Click tiếp điểm đến (B)!", "ok");
        } else {
          document.getElementById("olRouteEnd").value = `${lat.toFixed(6)}, ${lon.toFixed(6)}`;
          runCustomRoute();
        }
        pickStep++;
        return;
      }

      const idMode = document.getElementById("olIdentifyMode").value;
      if (idMode === "buffer") {
        runSpatialBufferAt(lat, lon, Number(document.getElementById("olBufferMeters").value || 1500));
        return;
      }

      const hit = map.forEachFeatureAtPixel(evt.pixel, (f) => f, {
        layerFilter: (l) => l === poiLayer || l === wardLayer
      });

      if (hit && hit.get("featType") === "POI" && idMode === "feature") {
        showPoiPopup(hit.get("pin"));
        return;
      }

      if (hit && hit.get("featType") === "WARD") {
        const wName = hit.get("name");
        const wId = hit.get("id");
        showPopup(evt.coordinate, `
          <div class="ol-pop-title">${esc(wName)} <span class="badge badge-teal">${esc(wId)}</span></div>
          <div class="ol-pop-meta">Diện tích: ${Number(hit.get("areaKm2") || 0).toFixed(2)} km² • Chu vi: ${Number(hit.get("perimeterKm") || 0).toFixed(2)} km<br/>Tọa độ click: ${lat.toFixed(5)}°N, ${lon.toFixed(5)}°E</div>`);
        inspectFeature({ title: wName, id: wId }, lat, lon);
        return;
      }

      const ward = findWardAt(lat, lon, layersData.wards);
      if (ward) {
        showPopup(evt.coordinate, `<div class="ol-pop-title">${esc(ward.TenXP)}</div><div class="ol-pop-meta">Tọa độ: ${lat.toFixed(5)}°N, ${lon.toFixed(5)}°E</div>`);
      } else {
        hidePopup();
      }
    });

    // Export PNG & PDF (OpenLayers Canvas Compositing — DauQuangLoc Feature)
    document.getElementById("olActPng").onclick = () => {
      buildOlMapCanvasSnapshot(map, (canvas) => {
        try {
          const url = canvas.toDataURL("image/png");
          const a = document.createElement("a");
          a.href = url;
          a.download = `Dokkaebi_WebGIS_${getApiMode().replace(/[:]/g, "_")}.png`;
          document.body.appendChild(a);
          a.click();
          a.remove();
          showToast("Đã xuất bản đồ PNG từ OpenLayers Canvas.", "ok");
        } catch {
          showToast("Nền tile ngoại tuyến: chuyển sang OpenStreetMap / Ngoại tuyến Nha Trang để xuất PNG!", "warn");
        }
      });
    };

    document.getElementById("olActPdf").onclick = () => {
      const page = document.getElementById("olPageSize").value;
      const dpi = document.getElementById("olDpi").value;
      buildOlMapCanvasSnapshot(map, async (canvas) => {
        if (typeof window.exportMapCanvasPdf === "function") {
          const modeTag = getApiMode().replace(/[^A-Za-z0-9_-]/g, "_");
          await window.exportMapCanvasPdf({
            mapCanvas: canvas,
            title: "BẢN ĐỒ WEBGIS DU LỊCH TP. NHA TRANG — DOKKAEBI TRAVEL",
            subtitle: `Khổ giấy: ${page.toUpperCase()} • Độ phân giải: ${dpi} DPI • Chế độ: ${getApiMode()} • Ngày xuất: ${new Date().toLocaleString("vi-VN")}`,
            pageSize: page,
            dpi,
            filename: `Dokkaebi_WebGIS_${modeTag}.pdf`
          });
          return;
        }
        let dataUrl = "";
        try { dataUrl = canvas.toDataURL("image/png"); } catch {}
        const pa = document.getElementById("printArea");
        pa.className = "";
        pa.innerHTML = `
          <div style="padding:18px;font-family:'Segoe UI',Arial,sans-serif">
            <h2 style="margin:0 0 4px;color:#0F2942">BẢN ĐỒ WEBGIS DU LỊCH TP. NHA TRANG — DOKKAEBI TRAVEL</h2>
            <p style="margin:0 0 12px;color:#475569;font-size:12px">Khổ giấy: ${esc(page.toUpperCase())} • Độ phân giải: ${esc(dpi)} DPI • Chế độ: ${esc(getApiMode())}</p>
            ${dataUrl ? `<img src="${dataUrl}" style="width:100%;max-height:700px;object-fit:contain;border:1px solid #cbd5e1;border-radius:8px" />` : `<p>Ảnh đang ở lớp nền bên ngoài; vui lòng chọn nền OpenStreetMap/Ngoại tuyến trước khi in PDF.</p>`}
          </div>`;
        setTimeout(() => { window.print(); pa.className = "hidden"; pa.innerHTML = ""; }, 200);
      });
    };

    // Export GeoJSON / KML / GPX
    const expBtn = document.getElementById("gisExportDropBtn");
    const expMenu = document.getElementById("gisExportDropMenu");
    expBtn.onclick = (e) => { e.stopPropagation(); expMenu.classList.toggle("hidden"); };
    document.addEventListener("click", () => expMenu.classList.add("hidden"), { once: false });
    expMenu.querySelectorAll("[data-export]").forEach(btn => {
      btn.onclick = () => {
        expMenu.classList.add("hidden");
        const fmt = btn.dataset.export;
        const feats = [
          ...currentPins.map(p => ({ type: "Feature", geometry: { type: "Point", coordinates: [p.lng, p.lat] }, properties: p })),
          ...currentSegments.map((seg, i) => ({ type: "Feature", geometry: { type: "LineString", coordinates: (seg.pts || []).map(pt => [pt[1], pt[0]]) }, properties: { title: `Segment ${i + 1}` } }))
        ];
        if (fmt === "geojson") triggerDownloadText("NhaTrang_GIS.geojson", "application/geo+json", buildFeatureGeoJson(feats));
        if (fmt === "kml") triggerDownloadText("NhaTrang_GIS.kml", "application/vnd.google-earth.kml+xml", buildFeatureKml(feats));
        if (fmt === "gpx") triggerDownloadText("NhaTrang_GIS.gpx", "application/gpx+xml", buildFeatureGpx(feats));
        showToast(`Đã xuất dữ liệu ${fmt.toUpperCase()} thành công.`, "ok");
      };
    });

    // Native Capacitor Geolocation (Android APK) + High-Accuracy Web Fallback
    const capGeo = (() => {
      try {
        if (window.Capacitor && typeof window.Capacitor.isNativePlatform === "function" && window.Capacitor.isNativePlatform()) {
          return window.Capacitor.Plugins?.Geolocation || null;
        }
      } catch {}
      return null;
    })();

    let gpsWatchId = null;
    let gpsWatchIsCap = false;
    let livePollTimer = null;
    let gpsActive = false;
    let lastPos = null; // Real GPS fix ONLY: { lat, lng, accuracy, ts, source }
    let lastUploadTs = 0;
    let lastUploadCoord = null;
    let selfMarkerFeat = null;
    let selfAccFeat = null;
    const animMap = new Map();

    const isValidGeoFix = (la, ln) =>
      Number.isFinite(la) && Number.isFinite(ln) &&
      la >= -90 && la <= 90 && ln >= -180 && ln <= 180 &&
      !(Math.abs(la) < 0.0001 && Math.abs(ln) < 0.0001);

    const updateSelfMarker = (lat, lng, acc = 15, labelSuffix = "") => {
      const target3857 = ol.proj.fromLonLat([lng, lat]);
      const baseLbl = s.hoTen || "Vị trí của bạn";
      const lbl = labelSuffix ? `${baseLbl} (${labelSuffix})` : baseLbl;
      if (selfMarkerFeat) {
        selfMarkerFeat.getGeometry().setCoordinates(target3857);
        selfMarkerFeat.set("label", lbl);
      } else {
        selfMarkerFeat = new ol.Feature({ geometry: new ol.geom.Point(target3857) });
        selfMarkerFeat.setProperties({ isSelf: true, label: lbl });
        liveSource.addFeature(selfMarkerFeat);
      }
      const visRadius = Math.min(2500, Math.max(12, Number(acc) || 15));
      // Convert ground meters to EPSG:3857 circle radius (account for latitude distortion)
      const metersTo3857 = visRadius / Math.max(0.2, Math.cos(toRad(lat)));
      if (selfAccFeat) {
        selfAccFeat.getGeometry().setCenterAndRadius(target3857, metersTo3857);
      } else {
        selfAccFeat = new ol.Feature({ geometry: new ol.geom.Circle(target3857, metersTo3857) });
        selfAccFeat.setProperties({ isAccuracy: true });
        liveSource.addFeature(selfAccFeat);
      }
    };

    const pushLiveCoord = (lat, lng, acc = 15, spd = 0, forceUpload = false) => {
      if (!isValidGeoFix(lat, lng)) return false;
      const safeAcc = Math.max(1, Math.round(Number(acc) || 15));
      const now = Date.now();
      // Reject wild low-accuracy cell-tower jumps if we already hold a fresh accurate fix
      if (
        lastPos &&
        now - lastPos.ts < 25000 &&
        lastPos.accuracy <= 60 &&
        safeAcc > Math.max(200, lastPos.accuracy * 4)
      ) {
        return false;
      }
      lastPos = { lat, lng, accuracy: safeAcc, ts: now, isFallback: false };
      updateSelfMarker(lat, lng, safeAcc, `±${safeAcc}m`);

      const movedM = lastUploadCoord ? havKm(lastUploadCoord, [lat, lng]) * 1000 : Infinity;
      if (forceUpload || now - lastUploadTs >= 5000 || movedM >= 8) {
        lastUploadTs = now;
        lastUploadCoord = [lat, lng];
        api("POST", "/api/gis/live-location", {
          lat, lng, accuracy: safeAcc, speed: Math.max(0, Number(spd) || 0),
          maLT: modeSel.value === "ITINERARY" && ltSel.value.startsWith("LT:") ? ltSel.value.slice(3) : ""
        }).catch(() => {});
      }
      return true;
    };

    const ensureNativeGpsPermission = async () => {
      if (!capGeo) return { granted: true };
      try {
        let perm = await capGeo.checkPermissions();
        if (perm?.location !== "granted" && perm?.coarseLocation !== "granted") {
          perm = await capGeo.requestPermissions({ permissions: ["location"] });
        }
        const ok = perm?.location === "granted" || perm?.coarseLocation === "granted";
        const fine = perm?.location === "granted";
        return { granted: ok, fine, denied: perm?.location === "denied" };
      } catch {
        return { granted: true, fine: false };
      }
    };

    const clearActiveGpsWatch = () => {
      if (gpsWatchId === null) return;
      const wid = gpsWatchId;
      gpsWatchId = null;
      if (gpsWatchIsCap && capGeo) {
        try { capGeo.clearWatch({ id: wid }); } catch {}
      } else if (navigator.geolocation) {
        try { navigator.geolocation.clearWatch(wid); } catch {}
      }
      gpsWatchIsCap = false;
    };

    const pollLiveLocations = async () => {
      if (isGuest || document.hidden) return;
      try {
        const rows = await api("GET", "/api/gis/live-locations");
        const selfId = s.isKH ? `KH:${s.maKH}` : (s.maNV ? `NV:${s.maNV}` : "");
        const seen = new Set();
        (rows || []).forEach(r => {
          if (r.MaPhien === selfId) return;
          const lat = Number(r.ViDo), lng = Number(r.KinhDo);
          if (!isValidGeoFix(lat, lng)) return;
          seen.add(r.MaPhien);
          let f = animMap.get(r.MaPhien);
          const dst = ol.proj.fromLonLat([lng, lat]);
          if (!f) {
            f = new ol.Feature({ geometry: new ol.geom.Point(dst) });
            f.setProperties({ isSelf: false, label: r.HoTen || r.MaPhien });
            animMap.set(r.MaPhien, f);
            liveSource.addFeature(f);
          } else {
            f.getGeometry().setCoordinates(dst);
          }
        });
        for (const [k, f] of animMap.entries()) {
          if (!seen.has(k)) { liveSource.removeFeature(f); animMap.delete(k); }
        }
      } catch {}
    };

    const handleLiveFix = (pos, srcLabel) => {
      const la = Number(pos?.coords?.latitude);
      const ln = Number(pos?.coords?.longitude);
      if (!isValidGeoFix(la, ln)) return;
      const acc = Math.round(Number(pos?.coords?.accuracy) || 15);
      const spdKmh = Math.max(0, Number(pos?.coords?.speed || 0) * 3.6);
      const accepted = pushLiveCoord(la, ln, acc, spdKmh);
      if (!accepted) return;
      if (lastGuideSteps.length) {
        evaluateLiveGeofenceAlerts({ lat: la, lng: ln, accuracy: acc, source: srcLabel });
      }
      if (!gpsCenteredOnce) {
        gpsCenteredOnce = true;
        zoomToCoords(la, ln, acc <= 80 ? 16 : 14.5);
        const distNT = havKm([la, ln], NT_CENTER);
        if (distNT > 25) {
          showToast(`Đã định vị GPS thật (±${acc}m) — bạn đang cách TP. Nha Trang ~${distNT.toFixed(0)} km.`, "info");
        } else {
          showToast(`Đã định vị ${srcLabel} (±${acc}m).`, "ok");
        }
      }
    };

    let gpsCenteredOnce = false;
    document.getElementById("olBtnGps").onclick = async () => {
      gpsActive = !gpsActive;
      document.getElementById("olBtnGps").classList.toggle("btn-amber", gpsActive);
      if (!gpsActive) {
        gpsCenteredOnce = false;
        clearActiveGpsWatch();
        return;
      }
      gpsCenteredOnce = false;
      clearActiveGpsWatch();
      showToast("Đang dò tín hiệu GPS chính xác...", "info");

      if (capGeo) {
        const perm = await ensureNativeGpsPermission();
        if (!perm.granted) {
          gpsActive = false;
          document.getElementById("olBtnGps").classList.remove("btn-amber");
          showToast("Chưa cấp quyền Vị trí (GPS). Vào Cài đặt → Ứng dụng → Dokkaebi Travel → Quyền → Vị trí (chính xác).", "err");
          return;
        }
        try {
          gpsWatchIsCap = true;
          gpsWatchId = await capGeo.watchPosition(
            { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
            (pos, err) => {
              if (err) return;
              if (pos?.coords) handleLiveFix(pos, perm.fine ? "GPS Android" : "Mạng/Wi-Fi Android");
            }
          );
          // Also fetch one immediate high-accuracy fix in parallel so user doesn't wait
          capGeo.getCurrentPosition({ enableHighAccuracy: true, timeout: 12000, maximumAge: 0 })
            .then((pos) => { if (pos?.coords) handleLiveFix(pos, perm.fine ? "GPS Android" : "Mạng/Wi-Fi Android"); })
            .catch(() => {});
          return;
        } catch {
          gpsWatchIsCap = false;
          gpsWatchId = null;
        }
      }

      if (navigator.geolocation) {
        gpsWatchId = navigator.geolocation.watchPosition(
          (pos) => handleLiveFix(pos, "GPS thiết bị"),
          (err) => {
            if (!gpsCenteredOnce) {
              gpsCenteredOnce = true;
              const msg = err?.code === 1
                ? "Bạn đã chặn quyền vị trí GPS trên trình duyệt/thiết bị."
                : "Không lấy được tín hiệu GPS lúc này. Vui lòng bật Định vị (Location) trên máy.";
              showToast(msg, "warn");
            }
          },
          { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 }
        );
      } else {
        showToast("Thiết bị này không hỗ trợ định vị GPS.", "warn");
      }
    };
    if (!isGuest) {
      pollLiveLocations();
      livePollTimer = setInterval(pollLiveLocations, 12000);
    }

    // ------------------------------------------------------------------------
    // DEVICE GPS -> EACH ITINERARY DESTINATION + GEOFENCING 200m + SLACK ALERT
    // ------------------------------------------------------------------------
    let lastGuideSteps = [];
    let completedStopKeys = new Set();
    let notifiedGeofenceKeys = new Set();
    let activeGuideStopIdx = 0;

    const toMinsClock = (hhmm, def = 1320) => {
      const m = String(hhmm || "").match(/^(\d{1,2}):(\d{1,2})/);
      return m ? parseInt(m[1], 10) * 60 + parseInt(m[2], 10) : def;
    };

    const evaluateLiveGeofenceAlerts = (origin) => {
      if (!origin || !lastGuideSteps.length) return;
      for (const st of lastGuideSteps) {
        const meters = Math.round(havKm([origin.lat, origin.lng], [st.pin.lat, st.pin.lng]) * 1000);
        st.metersAway = meters;
        if (meters <= 200 && !completedStopKeys.has(st.key) && !notifiedGeofenceKeys.has(st.key)) {
          notifiedGeofenceKeys.add(st.key);
          showToast(`Vùng đệm 200 m: Bạn đã tới gần [${st.pin.title}] (cách ${meters} m)!`, "ok");
        }
      }
      renderGuideCards(origin);
    };

    const getCompassDirection = (lat1, lon1, lat2, lon2) => {
      const dLon = toRad(lon2 - lon1);
      const y = Math.sin(dLon) * Math.cos(toRad(lat2));
      const x = Math.cos(toRad(lat1)) * Math.sin(toRad(lat2)) - Math.sin(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.cos(dLon);
      const brng = ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
      const dirs = ["Bắc", "Đông Bắc", "Đông", "Đông Nam", "Nam", "Tây Nam", "Tây", "Tây Bắc"];
      return dirs[Math.round(brng / 45) % 8];
    };

    const obtainDevicePosition = async (forceFresh = false) => {
      if (!forceFresh && lastPos && !lastPos.isFallback && Date.now() - lastPos.ts < 15000 && lastPos.accuracy <= 250) {
        return { lat: lastPos.lat, lng: lastPos.lng, accuracy: lastPos.accuracy, isFallback: false, source: `GPS trực tiếp (±${lastPos.accuracy} m)` };
      }

      const toResult = (pos, tag) => {
        const lat = Number(pos?.coords?.latitude);
        const lng = Number(pos?.coords?.longitude);
        if (!isValidGeoFix(lat, lng)) return null;
        const acc = Math.max(1, Math.round(Number(pos?.coords?.accuracy) || 15));
        return { lat, lng, accuracy: acc, speed: Math.max(0, Number(pos?.coords?.speed || 0) * 3.6), isFallback: false, source: `${tag} (±${acc} m)` };
      };

      let best = null;
      const keepBest = (cand) => {
        if (!cand) return;
        if (!best || cand.accuracy < best.accuracy) best = cand;
      };

      if (capGeo) {
        const perm = await ensureNativeGpsPermission();
        if (!perm.granted) {
          showToast("Chưa cấp quyền Vị trí (GPS) trên Android. Tạm dùng tâm Nha Trang để ước tính.", "warn");
          return { lat: NT_CENTER[0], lng: NT_CENTER[1], accuracy: null, isFallback: true, source: "Tạm dùng tâm TP. Nha Trang (chưa cấp quyền GPS)" };
        }
        try {
          const p1 = await capGeo.getCurrentPosition({ enableHighAccuracy: true, timeout: 14000, maximumAge: 0 });
          keepBest(toResult(p1, perm.fine ? "GPS vệ tinh Android" : "Mạng/Wi-Fi Android"));
        } catch {}
        if (!best || best.accuracy > 300) {
          try {
            const p2 = await capGeo.getCurrentPosition({ enableHighAccuracy: false, timeout: 6000, maximumAge: 30000 });
            keepBest(toResult(p2, "Wi-Fi/Mạng Android"));
          } catch {}
        }
        if (best) {
          pushLiveCoord(best.lat, best.lng, best.accuracy, best.speed, true);
          return best;
        }
      }

      if (navigator.geolocation) {
        const webGet = (opts) => new Promise((res) => {
          navigator.geolocation.getCurrentPosition(
            (pos) => res(pos),
            () => res(null),
            opts
          );
        });
        const p1 = await webGet({ enableHighAccuracy: true, maximumAge: 0, timeout: 12000 });
        keepBest(toResult(p1, "GPS thiết bị"));
        if (!best || best.accuracy > 300) {
          const p2 = await webGet({ enableHighAccuracy: false, maximumAge: 30000, timeout: 6000 });
          keepBest(toResult(p2, "Wi-Fi/Mạng"));
        }
        if (best) {
          pushLiveCoord(best.lat, best.lng, best.accuracy, best.speed, true);
          return best;
        }
      }

      // CRITICAL: Never overwrite lastPos or upload fake NT_CENTER to Supabase!
      return { lat: NT_CENTER[0], lng: NT_CENTER[1], accuracy: null, isFallback: true, source: "Chưa lấy được GPS thật — tạm dùng tâm TP. Nha Trang" };
    };

    const computeLegRoute = async (fromLat, fromLng, toLat, toLng) => {
      try {
        const r = await api("GET", `/api/gis/route?fromLat=${fromLat}&fromLng=${fromLng}&toLat=${toLat}&toLng=${toLng}`);
        return {
          km: Number(r.km || 0),
          minutes: Number(r.minutes || 4),
          streets: Array.isArray(r.streets) && r.streets.length ? r.streets : ["Tuyến đường Nha Trang"],
          pts: Array.isArray(r.pts) && r.pts.length >= 2 ? r.pts : [[fromLat, fromLng], [toLat, toLng]]
        };
      } catch {
        const km = Number((havKm([fromLat, fromLng], [toLat, toLng]) * 1.24).toFixed(2));
        return {
          km,
          minutes: Math.max(2, Math.round((km / 28) * 60)),
          streets: ["Tuyến đường nội đô Nha Trang"],
          pts: [[fromLat, fromLng], [toLat, toLng]]
        };
      }
    };

    const drawGuideRouteOnMap = async (origin, targetPin) => {
      if (!origin || !targetPin) return;
      document.getElementById("olRouteStart").value = `${origin.lat.toFixed(6)}, ${origin.lng.toFixed(6)}`;
      document.getElementById("olRouteEnd").value = `${targetPin.lat.toFixed(6)}, ${targetPin.lng.toFixed(6)}`;
      await runCustomRoute();
    };

    const renderGuideCards = (origin) => {
      const listEl = document.getElementById("gpsGuideList");
      const badgeEl = document.getElementById("gpsGuideBadge");
      const pdfBtn = document.getElementById("btnGuideExportPdf");
      if (!listEl) return;
      if (!lastGuideSteps.length) {
        badgeEl.textContent = "Chưa có điểm";
        pdfBtn?.classList.add("hidden");
        listEl.innerHTML = `<div class="map-detail-box">Hãy chọn một lịch trình (Chế độ 2) hoặc bật Chế độ 1 có ĐĐDV để hệ thống lập hướng dẫn từng bước từ vị trí thiết bị.</div>`;
        return;
      }
      const doneCnt = lastGuideSteps.filter(st => completedStopKeys.has(st.key)).length;
      badgeEl.textContent = `${doneCnt}/${lastGuideSteps.length} ĐĐDV`;
      pdfBtn?.classList.remove("hidden");

      listEl.innerHTML = lastGuideSteps.map((st, idx) => {
        const isDone = completedStopKeys.has(st.key);
        const isActive = idx === activeGuideStopIdx;
        const meters = st.metersAway !== undefined ? st.metersAway : Math.round(havKm([origin.lat, origin.lng], [st.pin.lat, st.pin.lng]) * 1000);
        const inGeofence = meters <= 200 && !isDone;
        const nearbyDvs = inGeofence
          ? (layersData.partners || [])
              .map(dv => ({ ...dv, dm: Math.round(havKm([st.pin.lat, st.pin.lng], [dv.ViDo, dv.KinhDo]) * 1000) }))
              .sort((a, b) => a.dm - b.dm)
              .slice(0, 2)
          : [];
        const slackAlert = !isDone && st.slackMins !== null && st.slackMins >= -90 && st.slackMins < 25;
        return `
          <div style="background:${inGeofence ? "#ECFDF5" : (isActive ? "#FFFBEB" : "#FFFFFF")};border:1.5px solid ${inGeofence ? "#10B981" : (isActive ? "#F59E0B" : (isDone ? "#A7F3D0" : "#CBD5E1"))};border-radius:8px;padding:8px">
            <div style="display:flex;align-items:flex-start;gap:7px">
              <span class="map-dir-num" style="background:${isDone ? "#0D9488" : (inGeofence ? "#059669" : (isActive ? "#D97706" : (st.pin.color || "#0284C7")))}">${esc(st.pin.num || idx + 1)}</span>
              <div style="min-width:0;flex:1">
                <div style="font-weight:700;font-size:12px;color:#0B2545">
                  ${esc(st.pin.title)}
                  ${isDone ? `<span class="badge badge-teal" style="font-size:10px">Đã tới</span>` : ""}
                  ${inGeofence ? `<span class="badge badge-teal" style="font-size:10px;background:#059669;color:#fff">Vùng 200 m (${meters} m)</span>` : ""}
                </div>
                <div style="font-size:11px;color:#0369A1;font-weight:600;margin-top:2px">Từ thiết bị: ${st.km.toFixed(2)} km (~${st.minutes} phút) • Hướng ${esc(st.compass)}</div>
                ${slackAlert ? `<div style="font-size:11px;color:#B91C1C;font-weight:700;margin-top:2px">${st.slackMins <= 0 ? `Cảnh báo: Sắp tới giờ đóng cửa (${esc(st.gioDong)}), cần xuất phát ngay!` : `Lưu ý: Còn ~${st.slackMins} phút trước giờ đóng cửa (${esc(st.gioDong)}).`}</div>` : ""}
                <div style="font-size:11px;color:#475569;margin-top:2px">Qua: ${esc(st.streets.join(" → "))}</div>
                ${nearbyDvs.length ? `<div style="font-size:10.5px;color:#065F46;margin-top:2px">Gần bạn: ${nearbyDvs.map(x => `${esc(x.TenDVDK)} (${x.dm} m)`).join(" • ")}</div>` : ""}
                ${st.subInfo ? `<div style="font-size:10.5px;color:#64748B;margin-top:1px">${esc(st.subInfo)}</div>` : ""}
              </div>
            </div>
            <div style="display:flex;gap:6px;margin-top:6px;flex-wrap:wrap">
              <button type="button" class="btn ${isActive ? "btn-amber" : "btn-blue"} btn-xs" data-guide-go="${idx}">${ico("route", 11)} Dẫn tới đây</button>
              <button type="button" class="btn ${isDone ? "btn-outline" : "btn-teal"} btn-xs" data-guide-done="${idx}">${ico("check", 11)} ${isDone ? "Hoàn tác" : (inGeofence ? "Check-in hoàn thành" : "Đã tới ĐĐDV này")}</button>
            </div>
          </div>`;
      }).join("");

      listEl.querySelectorAll("[data-guide-go]").forEach(b => {
        b.onclick = async () => {
          const idx = Number(b.dataset.guideGo);
          activeGuideStopIdx = idx;
          userInteractedMap = false;
          renderGuideCards(origin);
          await drawGuideRouteOnMap(origin, lastGuideSteps[idx]?.pin);
        };
      });

      listEl.querySelectorAll("[data-guide-done]").forEach(b => {
        b.onclick = async () => {
          const idx = Number(b.dataset.guideDone);
          const key = lastGuideSteps[idx]?.key;
          if (!key) return;
          if (completedStopKeys.has(key)) completedStopKeys.delete(key);
          else {
            completedStopKeys.add(key);
            const nextIdx = lastGuideSteps.findIndex((x, j) => j > idx && !completedStopKeys.has(x.key));
            if (nextIdx >= 0) {
              activeGuideStopIdx = nextIdx;
              await drawGuideRouteOnMap(origin, lastGuideSteps[nextIdx].pin);
              showToast(`Đã đánh dấu tới [${lastGuideSteps[idx].pin.title}]. Chuyển chỉ dẫn sang [${lastGuideSteps[nextIdx].pin.title}]!`, "ok");
            } else {
              showToast("Bạn đã hoàn tất toàn bộ ĐĐDV trong hướng dẫn!", "ok");
            }
          }
          renderGuideCards(origin);
        };
      });
    };

    const runDeviceToStopsGuide = async (focusIdx = null) => {
      const badgeEl = document.getElementById("gpsGuideBadge");
      const originEl = document.getElementById("gpsGuideOrigin");
      if (badgeEl) badgeEl.textContent = "Đang định vị...";
      const origin = await obtainDevicePosition(true);
      if (originEl) {
        if (origin.isFallback) {
          originEl.innerHTML = `<b>Vị trí tạm:</b> ${origin.lat.toFixed(5)}°N, ${origin.lng.toFixed(5)}°E <span style="color:#B45309;font-weight:700">(${esc(origin.source)})</span>`;
        } else {
          originEl.innerHTML = `<b>Vị trí hiện tại:</b> ${origin.lat.toFixed(5)}°N, ${origin.lng.toFixed(5)}°E <span style="color:#0D9488;font-weight:700">(${esc(origin.source)})</span>`;
        }
      }
      const stops = (currentPins || []).filter(p => p.kind === "DD" || !p.kind || currentPins.length <= 20).slice(0, 20);
      if (!stops.length) {
        lastGuideSteps = [];
        renderGuideCards(origin);
        return;
      }
      let routes = null;
      try {
        const batch = await api("POST", "/api/gis/routes-batch", {
          fromLat: origin.lat,
          fromLng: origin.lng,
          targets: stops.map(p => ({ lat: p.lat, lng: p.lng }))
        });
        if (Array.isArray(batch) && batch.length === stops.length) {
          routes = batch.map((r, i) => ({
            km: Number(r.km || 0),
            minutes: Number(r.minutes || 4),
            streets: Array.isArray(r.streets) && r.streets.length ? r.streets : ["Tuyến đường Nha Trang"],
            pts: Array.isArray(r.pts) && r.pts.length >= 2 ? r.pts : [[origin.lat, origin.lng], [stops[i].lat, stops[i].lng]]
          }));
        }
      } catch {}
      if (!routes) {
        routes = await Promise.all(stops.map(p => computeLegRoute(origin.lat, origin.lng, p.lat, p.lng)));
      }
      const nowDt = new Date();
      const nowMins = nowDt.getHours() * 60 + nowDt.getMinutes();
      lastGuideSteps = stops.map((p, idx) => {
        const ddObj = (layersData.destinations || []).find(d => d.MaDDDV === p.id);
        const gioDong = ddObj?.GioDong || "22:00";
        const minVisit = Math.min(45, Number(ddObj?.ThoiLuongThamQuan || 45));
        const slackMins = ddObj ? (toMinsClock(gioDong, 1320) - (nowMins + routes[idx].minutes + minVisit)) : null;
        const metersAway = Math.round(havKm([origin.lat, origin.lng], [p.lat, p.lng]) * 1000);
        const subInfo = ddObj ? `Giờ mở: ${ddObj.GioMo || "06:00"}–${gioDong} • Giá vé: ${fmtGiaVe(ddObj.GiaVe)}` : (p.sub || "");
        return {
          key: `${p.id || idx}:${p.num || idx}`,
          pin: p,
          km: routes[idx].km,
          minutes: routes[idx].minutes,
          streets: routes[idx].streets,
          compass: getCompassDirection(origin.lat, origin.lng, p.lat, p.lng),
          gioDong,
          slackMins,
          metersAway,
          subInfo
        };
      });
      if (focusIdx !== null && focusIdx >= 0 && focusIdx < lastGuideSteps.length) {
        activeGuideStopIdx = focusIdx;
      } else {
        const firstPending = lastGuideSteps.findIndex(x => !completedStopKeys.has(x.key));
        activeGuideStopIdx = firstPending >= 0 ? firstPending : 0;
      }
      userInteractedMap = false;
      renderGuideCards(origin);
      await drawGuideRouteOnMap(origin, lastGuideSteps[activeGuideStopIdx]?.pin);
    };

    document.getElementById("btnStartDeviceGuide").onclick = () => runDeviceToStopsGuide(null);
    document.getElementById("olBtnGuideGps").onclick = () => {
      setRightTab("dirs");
      if (isMobInit) openDrawerMobile("right");
      runDeviceToStopsGuide(null);
    };
    document.getElementById("btnGuideExportPdf").onclick = async () => {
      if (!lastGuideSteps.length || typeof window.exportStructuredReportPdf !== "function") return;
      const modeTag = getApiMode().replace(/[^A-Za-z0-9_-]/g, "_");
      const o = lastPos || { lat: NT_CENTER[0], lng: NT_CENTER[1] };
      await window.exportStructuredReportPdf({
        title: `HƯỚNG DẪN LỊCH TRÌNH TỪ VỊ TRÍ THIẾT BỊ — ${getApiMode()}`,
        metaPairs: [
          { label: "Vị trí xuất phát (GPS)", value: `${o.lat.toFixed(5)}°N, ${o.lng.toFixed(5)}°E` },
          { label: "Chế độ bản đồ", value: getApiMode() },
          { label: "Tổng số ĐĐDV", value: `${lastGuideSteps.length} điểm tham quan` },
          { label: "Người thực hiện", value: `${s.hoTen || s.role || "Du khách"} (${s.role || ""})`, accent: true }
        ],
        sections: [{
          type: "table",
          heading: "Chi tiết chỉ dẫn từ vị trí hiện tại tới từng Điểm đến dịch vụ",
          columns: ["#", "Điểm đến dịch vụ", "Khoảng cách & TG", "Hướng", "Tuyến đường chỉ dẫn", "Thông tin ĐĐDV"],
          weights: [0.4, 1.5, 1.05, 0.75, 1.75, 1.35],
          rows: lastGuideSteps.map((st, idx) => [
            String(st.pin.num || idx + 1),
            st.pin.title || st.pin.id,
            `${st.km.toFixed(2)} km (~${st.minutes} ph)`,
            st.compass,
            st.streets.join(" -> "),
            st.subInfo || ""
          ])
        }]
      }, `Dokkaebi_HuongDanGPS_${modeTag}.pdf`);
    };

    window._dktMapCleanup = () => {
      clearActiveGpsWatch();
      if (livePollTimer) { clearInterval(livePollTimer); livePollTimer = null; }
      try { map.setTarget(null); } catch {}
      state.currentMap = null;
    };

    await loadCurrentMode(true);
    if (initGpsGuide) {
      setRightTab("dirs");
      if (isMobInit) openDrawerMobile("right");
      await runDeviceToStopsGuide(0);
    }
  };

  // ==========================================================================
  // OPENLAYERS MAP COORDINATE PICKER MODAL
  // ==========================================================================
  window.openMapPickerModal = async function openMapPickerModal({ lat, lng, wkt, title = "Chọn tọa độ trên OpenLayers GIS Nha Trang", subtitle = "Click lên bản đồ hoặc kéo điểm để chọn đúng vị trí", onPick }) {
    const fromWkt = (wkt && typeof window.parseWktPoint === "function") ? window.parseWktPoint(wkt) : null;
    let curLat = Number.isFinite(Number(lat)) && Number(lat) !== 0 ? Number(lat) : (fromWkt ? fromWkt.lat : NT_CENTER[0]);
    let curLng = Number.isFinite(Number(lng)) && Number(lng) !== 0 ? Number(lng) : (fromWkt ? fromWkt.lng : NT_CENTER[1]);
    const layers = await loadGisLayers(false);

    showModal({
      title,
      large: true,
      bodyHtml: `
        <p style="margin:0 0 8px;color:var(--text-muted);font-size:12.5px">${esc(subtitle)}</p>
        <div id="pickerOlMap" style="height:370px;border-radius:10px;border:1px solid var(--border);overflow:hidden;margin-bottom:10px"></div>
        <div class="form-grid" style="grid-template-columns:1fr 1fr 1.6fr">
          <div class="field"><label>Vĩ độ (ViDo *)</label><input id="pickLat" type="number" step="0.000001" value="${curLat.toFixed(6)}" /></div>
          <div class="field"><label>Kinh độ (KinhDo *)</label><input id="pickLng" type="number" step="0.000001" value="${curLng.toFixed(6)}" /></div>
          <div class="field"><label>Chuẩn WKT &amp; Xã/Phường</label><input id="pickWktInfo" readonly /></div>
        </div>`,
      footHtml: `
        <button type="button" class="btn btn-primary" id="pickSaveBtn">${ico("check", 14)} Xác nhận tọa độ</button>
        <button type="button" class="btn btn-outline" onclick="closeModal()">Hủy</button>`
    });

    const ol = window.ol;
    const pinFeat = new ol.Feature({ geometry: new ol.geom.Point(ol.proj.fromLonLat([curLng, curLat])) });
    const pSource = new ol.source.Vector({ features: [pinFeat] });
    const pMap = new ol.Map({
      target: "pickerOlMap",
      layers: [
        createOlTileLayer("offline"),
        new ol.layer.Vector({
          source: pSource,
          style: new ol.style.Style({
            image: new ol.style.Circle({
              radius: 10,
              fill: new ol.style.Fill({ color: "#E11D48" }),
              stroke: new ol.style.Stroke({ color: "#ffffff", width: 2.5 })
            })
          })
        })
      ],
      view: new ol.View({ center: ol.proj.fromLonLat([curLng, curLat]), zoom: 14.2, minZoom: 10, maxZoom: 19, constrainResolution: false }),
      interactions: ol.interaction.defaults.defaults({
        pinchZoom: false,
        pinchRotate: false,
        doubleClickZoom: true,
        dragPan: true
      }).extend([
        new ol.interaction.PinchZoom({ duration: 0 })
      ])
    });
    if (pMap.getViewport()) pMap.getViewport().style.touchAction = "none";
    state.modalMap = { remove: () => { try { pMap.setTarget(null); } catch {} } };

    const updateReadout = (la, ln) => {
      curLat = la; curLng = ln;
      document.getElementById("pickLat").value = la.toFixed(6);
      document.getElementById("pickLng").value = ln.toFixed(6);
      const ward = findWardAt(la, ln, layers.wards);
      const wktOut = formatWktPoint(ln, la);
      document.getElementById("pickWktInfo").value = `${wktOut} • ${ward ? ward.TenXP : "Nha Trang"}`;
    };
    updateReadout(curLat, curLng);

    pMap.on("singleclick", (evt) => {
      const [ln, la] = ol.proj.toLonLat(evt.coordinate);
      pinFeat.getGeometry().setCoordinates(evt.coordinate);
      updateReadout(la, ln);
    });

    ["pickLat", "pickLng"].forEach(id => {
      document.getElementById(id).onchange = () => {
        const la = Number(document.getElementById("pickLat").value);
        const ln = Number(document.getElementById("pickLng").value);
        if (Number.isFinite(la) && Number.isFinite(ln)) {
          const coord = ol.proj.fromLonLat([ln, la]);
          pinFeat.getGeometry().setCoordinates(coord);
          pMap.getView().animate({ center: coord, duration: 250 });
          updateReadout(la, ln);
        }
      };
    });

    document.getElementById("pickSaveBtn").onclick = async () => {
      if (typeof onPick === "function") await onPick({ lat: curLat, lng: curLng, wkt: formatWktPoint(curLng, curLat) });
      closeModal();
    };
  };
})();
