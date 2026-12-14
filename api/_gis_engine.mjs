import { ApiError } from "./_db.mjs";

const PI = Math.PI;

export function toNum(v, fallback = 0) {
  if (v === null || v === undefined || v === "") return fallback;
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

export function roundN(v, digits = 2) {
  const f = Math.pow(10, digits);
  return Math.round((toNum(v, 0) + Number.EPSILON) * f) / f;
}

export function haversineKm(lat1, lng1, lat2, lng2) {
  const R = 6371.0;
  const dLat = ((lat2 - lat1) * PI) / 180.0;
  const dLon = ((lng2 - lng1) * PI) / 180.0;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * PI) / 180.0) * Math.cos((lat2 * PI) / 180.0) * Math.sin(dLon / 2) ** 2;
  return R * 2.0 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));
}

export function tryParsePointWkt(wkt) {
  if (!wkt) return null;
  const m = String(wkt)
    .trim()
    .match(/^POINT\s*\(\s*([-+]?\d+(?:\.\d+)?)\s+([-+]?\d+(?:\.\d+)?)\s*\)$/i);
  if (!m) return null;
  const lng = Number(m[1]);
  const lat = Number(m[2]);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  return { lat, lng };
}

export function formatPointWkt(lat, lng) {
  return `POINT(${roundN(lng, 6)} ${roundN(lat, 6)})`;
}

export function isValidNhaTrangCoord(lat, lng) {
  return lat >= 11.5 && lat <= 12.6 && lng >= 108.8 && lng <= 109.6;
}

export function parsePolygonRing(wkt) {
  if (!wkt) return [];
  const s = String(wkt).trim();
  const up = s.toUpperCase();
  if (!up.startsWith("POLYGON")) return [];
  const p1 = s.indexOf("((");
  const p2 = s.lastIndexOf("))");
  if (p1 < 0 || p2 <= p1 + 2) return [];
  const body = s.slice(p1 + 2, p2);
  const ringPart = body.split("),")[0];
  const ring = [];
  for (const raw of ringPart.split(",")) {
    const parts = raw.trim().split(/\s+/);
    if (parts.length >= 2) {
      const lng = Number(parts[0]);
      const lat = Number(parts[1]);
      if (Number.isFinite(lat) && Number.isFinite(lng)) ring.push([lat, lng]);
    }
  }
  if (ring.length >= 3) {
    const first = ring[0];
    const last = ring[ring.length - 1];
    if (Math.abs(first[0] - last[0]) > 1e-7 || Math.abs(first[1] - last[1]) > 1e-7) {
      ring.push([first[0], first[1]]);
    }
  }
  return ring;
}

export function parseWktLineString(wkt) {
  if (!wkt) return [];
  const s = String(wkt).trim();
  const p1 = s.indexOf("(");
  const p2 = s.lastIndexOf(")");
  if (p1 < 0 || p2 <= p1 + 1) return [];
  const out = [];
  for (const tok of s.slice(p1 + 1, p2).split(",")) {
    const parts = tok.trim().split(/\s+/);
    if (parts.length >= 2) {
      const lng = Number(parts[0]);
      const lat = Number(parts[1]);
      if (Number.isFinite(lat) && Number.isFinite(lng)) out.push([lat, lng]);
    }
  }
  return out;
}

export function computePolygonCentroid(wkt, fbLat = 12.2451, fbLng = 109.1943) {
  const ring = parsePolygonRing(wkt);
  if (ring.length < 3) return { lat: fbLat, lng: fbLng };
  let n = ring.length;
  if (n > 1 && Math.abs(ring[0][0] - ring[n - 1][0]) < 1e-7 && Math.abs(ring[0][1] - ring[n - 1][1]) < 1e-7) {
    n -= 1;
  }
  let sLat = 0;
  let sLng = 0;
  for (let i = 0; i < n; i++) {
    sLat += ring[i][0];
    sLng += ring[i][1];
  }
  return n > 0 ? { lat: roundN(sLat / n, 6), lng: roundN(sLng / n, 6) } : { lat: fbLat, lng: fbLng };
}

export function pointInPolygon(lat, lng, ring) {
  if (!ring || ring.length < 3) return false;
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const yi = ring[i][0];
    const xi = ring[i][1];
    const yj = ring[j][0];
    const xj = ring[j][1];
    if ((yi > lat) !== (yj > lat) && lng < ((xj - xi) * (lat - yi)) / (yj - yi + 1e-18) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

export function computePolygonAreaKm2(ring) {
  if (!ring || ring.length < 4) return 0;
  const lat0 = ring.reduce((s, p) => s + p[0], 0) / ring.length;
  const kmLat = 111.132;
  const kmLng = 111.32 * Math.cos((lat0 * PI) / 180.0);
  let area = 0;
  for (let i = 0; i < ring.length - 1; i++) {
    const x1 = ring[i][1] * kmLng;
    const y1 = ring[i][0] * kmLat;
    const x2 = ring[i + 1][1] * kmLng;
    const y2 = ring[i + 1][0] * kmLat;
    area += x1 * y2 - x2 * y1;
  }
  return roundN(Math.abs(area) * 0.5, 4);
}

export function computePolygonPerimeterKm(ring) {
  if (!ring || ring.length < 2) return 0;
  let total = 0;
  for (let i = 0; i < ring.length - 1; i++) {
    total += haversineKm(ring[i][0], ring[i][1], ring[i + 1][0], ring[i + 1][1]);
  }
  return roundN(total, 3);
}

export function toUtm49N(lat, lng) {
  const a = 6378137.0;
  const f = 1 / 298.257223563;
  const e2 = 2 * f - f * f;
  const ep2 = e2 / (1 - e2);
  const k0 = 0.9996;
  const lon0 = (111.0 * PI) / 180.0;
  const phi = (lat * PI) / 180.0;
  const lam = (lng * PI) / 180.0;
  const N = a / Math.sqrt(1 - e2 * Math.sin(phi) ** 2);
  const T = Math.tan(phi) ** 2;
  const C = ep2 * Math.cos(phi) ** 2;
  const A = Math.cos(phi) * (lam - lon0);
  const M =
    a *
    ((1 - e2 / 4 - (3 * e2 ** 2) / 64 - (5 * e2 ** 3) / 256) * phi -
      ((3 * e2) / 8 + (3 * e2 ** 2) / 32 + (45 * e2 ** 3) / 1024) * Math.sin(2 * phi) +
      ((15 * e2 ** 2) / 256 + (45 * e2 ** 3) / 1024) * Math.sin(4 * phi) -
      ((35 * e2 ** 3) / 3072) * Math.sin(6 * phi));
  const easting =
    500000.0 +
    k0 * N * (A + ((1 - T + C) * A ** 3) / 6 + ((5 - 18 * T + T ** 2 + 72 * C - 58 * ep2) * A ** 5) / 120);
  const northing =
    k0 *
    (M +
      N *
        Math.tan(phi) *
        (A ** 2 / 2 +
          ((5 - T + 9 * C + 4 * C ** 2) * A ** 4) / 24 +
          ((61 - 58 * T + T ** 2 + 600 * C - 330 * ep2) * A ** 6) / 720));
  return {
    zone: "49N",
    epsg: "EPSG:32649",
    easting: Math.round(easting),
    northing: Math.round(northing),
    display: `${Math.round(easting)}E, ${Math.round(northing)}N (UTM 49N)`,
  };
}

export function calcSoGioMoCua(gioMo, gioDong) {
  if (!gioMo || !gioDong) return 0;
  const p = (t) => {
    const [hh, mm] = String(t).split(":").map((x) => parseInt(x, 10) || 0);
    return hh * 60 + mm;
  };
  return roundN(Math.max(0, (p(gioDong) - p(gioMo)) / 60.0), 2);
}

function xmlEsc(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export async function loadGisDataset(db) {
  const [wardsRaw, dddvRaw, loaiDdRaw, dvdkRaw, loaiDvRaw] = await Promise.all([
    db.selectAll("XaPhuong", "MaXP"),
    db.selectAll("DiemDenDichVu", "MaDDDV"),
    db.selectAll("LoaiDDDV", "MaLoaiDDDV"),
    db.selectAll("DVDiKem", "MaDVDK"),
    db.selectAll("LoaiDVDK", "MaLoaiDVDK"),
  ]);
  const loaiDdMap = Object.fromEntries(loaiDdRaw.map((x) => [x.MaLoaiDDDV, x]));
  const loaiDvMap = Object.fromEntries(loaiDvRaw.map((x) => [x.MaLoaiDVDK, x]));
  const xpMap = Object.fromEntries(wardsRaw.map((x) => [x.MaXP, x]));

  const destinations = dddvRaw.map((d) => {
    const pt = tryParsePointWkt(d.ShapeDDDV) || { lat: 12.2451, lng: 109.1943 };
    const loai = loaiDdMap[d.MaLoaiDDDV] || {};
    const xp = xpMap[d.MaXP] || {};
    return {
      ...d,
      GioMo: d.GioMo ? String(d.GioMo).trim().slice(0, 5) : d.GioMo,
      GioDong: d.GioDong ? String(d.GioDong).trim().slice(0, 5) : d.GioDong,
      ViDo: pt.lat,
      KinhDo: pt.lng,
      TenLoaiDDDV: loai.TenLoaiDDDV || d.MaLoaiDDDV,
      ThoiLuongThamQuan: toNum(loai.ThoiLuongThamQuan, 60),
      TenXP: xp.TenXP || d.MaXP,
      GiaVe: toNum(d.GiaVe, 0),
      SoGioMoCua: calcSoGioMoCua(d.GioMo, d.GioDong),
    };
  });

  const partners = dvdkRaw.map((p) => {
    const pt = tryParsePointWkt(p.ShapeDVDK) || { lat: 12.2451, lng: 109.1943 };
    const loai = loaiDvMap[p.MaLoaiDVDK] || {};
    const xp = xpMap[p.MaXP] || {};
    return {
      ...p,
      ViDo: pt.lat,
      KinhDo: pt.lng,
      TenLoaiDVDK: loai.TenLoaiDVDK || p.MaLoaiDVDK,
      ChiPhi: toNum(loai.ChiPhi, 0),
      TenXP: xp.TenXP || p.MaXP,
    };
  });

  const wards = wardsRaw.map((w) => {
    const ring = parsePolygonRing(w.ShapeXP);
    const cent = computePolygonCentroid(w.ShapeXP);
    const areaKm2 = computePolygonAreaKm2(ring);
    const perimeterKm = computePolygonPerimeterKm(ring);
    const soDDDV = destinations.filter((d) => d.MaXP === w.MaXP).length;
    const soDVDK = partners.filter((p) => p.MaXP === w.MaXP).length;
    return {
      MaXP: w.MaXP,
      TenXP: w.TenXP,
      ShapeXP: w.ShapeXP,
      ViDo: cent.lat,
      KinhDo: cent.lng,
      TamViDo: cent.lat,
      TamKinhDo: cent.lng,
      SoDDDV: soDDDV,
      SoDVDK: soDVDK,
      ring,
      areaKm2,
      perimeterKm,
      densityPerKm2: areaKm2 > 0 ? roundN(soDDDV / areaKm2, 2) : 0,
      vertexCount: Math.max(0, ring.length - 1),
    };
  });

  return { wards, destinations, partners };
}

export async function gisLocate(db, lat, lng) {
  if (!isValidNhaTrangCoord(lat, lng)) {
    throw new ApiError("R9: Tọa độ cần định vị phải nằm trong khu vực Nha Trang (Vĩ độ 11.5–12.6, Kinh độ 108.8–109.6)!", 400);
  }
  const { wards, destinations } = await loadGisDataset(db);
  let matched = wards.find((w) => pointInPolygon(lat, lng, w.ring));
  let method = "point_in_polygon";
  let distanceToCentroidKm = matched ? roundN(haversineKm(lat, lng, matched.ViDo, matched.KinhDo), 3) : 0;
  if (!matched && wards.length) {
    method = "nearest_centroid";
    matched = [...wards].sort((a, b) => haversineKm(lat, lng, a.ViDo, a.KinhDo) - haversineKm(lat, lng, b.ViDo, b.KinhDo))[0];
    distanceToCentroidKm = roundN(haversineKm(lat, lng, matched.ViDo, matched.KinhDo), 3);
  }
  const nearest = destinations
    .map((d) => ({
      MaDDDV: d.MaDDDV,
      TenDDDV: d.TenDDDV,
      MaXP: d.MaXP,
      GiaVe: d.GiaVe,
      distanceKm: roundN(haversineKm(lat, lng, d.ViDo, d.KinhDo), 3),
    }))
    .sort((a, b) => a.distanceKm - b.distanceKm)
    .slice(0, 5);
  return {
    lat: roundN(lat, 6),
    lng: roundN(lng, 6),
    utm: toUtm49N(lat, lng),
    MaXP: matched ? matched.MaXP : "",
    TenXP: matched ? matched.TenXP : "",
    method,
    distanceToCentroidKm,
    nearestDestinations: nearest,
  };
}

export async function gisWard(db, maXP) {
  const { wards, destinations, partners } = await loadGisDataset(db);
  const w = wards.find((x) => x.MaXP.toUpperCase() === String(maXP || "").trim().toUpperCase());
  if (!w) throw new ApiError(`Không tìm thấy Xã/Phường [${maXP}].`, 404);
  const dList = destinations.filter((d) => d.MaXP === w.MaXP);
  const pList = partners.filter((p) => p.MaXP === w.MaXP);
  const catMap = {};
  for (const d of dList) catMap[d.TenLoaiDDDV] = (catMap[d.TenLoaiDDDV] || 0) + 1;
  return {
    ward: w,
    areaKm2: w.areaKm2,
    perimeterKm: w.perimeterKm,
    densityPerKm2: w.densityPerKm2,
    vertexCount: w.vertexCount,
    destinationCount: dList.length,
    partnerCount: pList.length,
    categories: Object.entries(catMap).map(([name, count]) => ({ name, count })),
    destinations: dList,
  };
}

export async function gisBuffer(db, lat, lng, radiusKm, includeDv, role) {
  if (!isValidNhaTrangCoord(lat, lng)) {
    throw new ApiError("R9: Tọa độ tâm vùng đệm phải nằm trong khu vực Nha Trang!", 400);
  }
  if (includeDv && role !== "Quản trị viên") {
    throw new ApiError("Chỉ Quản trị viên mới được truy vấn lớp Đối tác dịch vụ đi kèm.", 403);
  }
  const rKm = Math.max(0.1, Math.min(25.0, toNum(radiusKm, 2.0)));
  const { destinations, partners } = await loadGisDataset(db);
  const hitsDest = destinations
    .map((d) => {
      const straightKm = haversineKm(lat, lng, d.ViDo, d.KinhDo);
      return {
        ...d,
        kind: "destination",
        straightKm: roundN(straightKm, 3),
        straightM: Math.round(straightKm * 1000),
        roadKm: roundN(straightKm * 1.24, 2),
        travelMinutes: Math.max(1, Math.round((straightKm * 1.24 / 28) * 60)),
      };
    })
    .filter((d) => d.straightKm <= rKm)
    .sort((a, b) => a.straightKm - b.straightKm);

  const hitsDv = includeDv
    ? partners
        .map((p) => {
          const straightKm = haversineKm(lat, lng, p.ViDo, p.KinhDo);
          return {
            ...p,
            kind: "partner",
            straightKm: roundN(straightKm, 3),
            straightM: Math.round(straightKm * 1000),
            roadKm: roundN(straightKm * 1.24, 2),
            travelMinutes: Math.max(1, Math.round((straightKm * 1.24 / 28) * 60)),
          };
        })
        .filter((p) => p.straightKm <= rKm)
        .sort((a, b) => a.straightKm - b.straightKm)
    : [];

  return {
    center: { lat: roundN(lat, 6), lng: roundN(lng, 6), utm: toUtm49N(lat, lng) },
    radiusKm: rKm,
    destinationCount: hitsDest.length,
    partnerCount: hitsDv.length,
    totalCount: hitsDest.length + hitsDv.length,
    destinations: hitsDest,
    partners: hitsDv,
  };
}

export function gisMeasure(points) {
  if (!Array.isArray(points) || points.length < 2) {
    throw new ApiError("Cần tối thiểu 2 điểm tọa độ để đo khoảng cách hoặc diện tích.", 400);
  }
  const segs = [];
  let totalKm = 0;
  for (let i = 0; i < points.length - 1; i++) {
    const [la1, lo1] = points[i];
    const [la2, lo2] = points[i + 1];
    const dKm = haversineKm(la1, lo1, la2, lo2);
    totalKm += dKm;
    segs.push({ from: [la1, lo1], to: [la2, lo2], km: roundN(dKm, 3), meters: Math.round(dKm * 1000) });
  }
  let areaKm2 = 0;
  let areaHa = 0;
  if (points.length >= 3) {
    const ring = [...points, points[0]];
    areaKm2 = computePolygonAreaKm2(ring);
    areaHa = roundN(areaKm2 * 100, 2);
  }
  return {
    pointCount: points.length,
    totalKm: roundN(totalKm, 3),
    totalMeters: Math.round(totalKm * 1000),
    areaKm2,
    areaHa,
    segments: segs,
  };
}

export function buildGisExport(format, mode, featuresData) {
  const fmt = String(format || "geojson").toLowerCase();
  const baseName = `DokkaebiTravel_${String(mode || "DD_ALL").replace(/[^a-zA-Z0-9_-]/g, "_")}`;

  if (fmt === "geojson") {
    const gj = {
      type: "FeatureCollection",
      name: baseName,
      features: featuresData.features,
    };
    return {
      filename: `${baseName}.geojson`,
      mime: "application/geo+json; charset=utf-8",
      content: JSON.stringify(gj, null, 2),
    };
  }
  if (fmt === "kml") {
    const pms = featuresData.features
      .map((f) => {
        const g = f.geometry;
        const props = f.properties || {};
        const name = xmlEsc(props.name || props.TenDDDV || props.TenXP || "Feature");
        const desc = xmlEsc(props.description || "");
        if (g.type === "Point") {
          return `<Placemark><name>${name}</name><description>${desc}</description><Point><coordinates>${g.coordinates[0]},${g.coordinates[1]},0</coordinates></Point></Placemark>`;
        }
        if (g.type === "LineString") {
          const coords = g.coordinates.map((c) => `${c[0]},${c[1]},0`).join(" ");
          return `<Placemark><name>${name}</name><description>${desc}</description><LineString><coordinates>${coords}</coordinates></LineString></Placemark>`;
        }
        if (g.type === "Polygon") {
          const coords = g.coordinates[0].map((c) => `${c[0]},${c[1]},0`).join(" ");
          return `<Placemark><name>${name}</name><description>${desc}</description><Polygon><outerBoundaryIs><LinearRing><coordinates>${coords}</coordinates></LinearRing></outerBoundaryIs></Polygon></Placemark>`;
        }
        return "";
      })
      .join("\n");
    const kml = `<?xml version="1.0" encoding="UTF-8"?>\n<kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>${xmlEsc(baseName)}</name>${pms}</Document></kml>`;
    return { filename: `${baseName}.kml`, mime: "application/vnd.google-earth.kml+xml; charset=utf-8", content: kml };
  }
  if (fmt === "gpx") {
    const wpts = featuresData.features
      .filter((f) => f.geometry.type === "Point")
      .map((f) => `<wpt lat="${f.geometry.coordinates[1]}" lon="${f.geometry.coordinates[0]}"><name>${xmlEsc(f.properties.name || "")}</name></wpt>`)
      .join("\n");
    const trkpts = featuresData.features
      .filter((f) => f.geometry.type === "LineString")
      .flatMap((f) => f.geometry.coordinates.map((c) => `<trkpt lat="${c[1]}" lon="${c[0]}"></trkpt>`))
      .join("\n");
    const gpx = `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="DokkaebiTravel GIS">\n${wpts}\n${trkpts ? `<trk><name>${xmlEsc(baseName)}</name><trkseg>${trkpts}</trkseg></trk>` : ""}\n</gpx>`;
    return { filename: `${baseName}.gpx`, mime: "application/gpx+xml; charset=utf-8", content: gpx };
  }
  throw new ApiError("Định dạng xuất GIS chỉ hỗ trợ: geojson, kml, gpx.", 400);
}
