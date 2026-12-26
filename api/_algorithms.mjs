import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { haversineKm, roundN, toNum } from "./_gis_engine.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const GRAPH = JSON.parse(fs.readFileSync(path.join(__dirname, "_road_graph.json"), "utf8"));

const ADJ = new Map();
for (const key of Object.keys(GRAPH.nodes)) ADJ.set(key, []);
for (const e of GRAPH.edges) {
  ADJ.get(e.u)?.push({ to: e.v, km: e.km, kind: e.kind, street: e.street, pts: e.pts });
  ADJ.get(e.v)?.push({ to: e.u, km: e.km, kind: e.kind, street: e.street, pts: [...e.pts].reverse() });
}

export function timeToMin(t, def = 480) {
  if (!t) return def;
  const m = String(t).trim().match(/^(\d{1,2}):(\d{1,2})/);
  if (!m) return def;
  return (parseInt(m[1], 10) || 0) * 60 + (parseInt(m[2], 10) || 0);
}

export function minToTime(mins) {
  const m = Math.max(0, Math.min(23 * 60 + 59, Math.round(mins)));
  const hh = String(Math.floor(m / 60)).padStart(2, "0");
  const mm = String(m % 60).padStart(2, "0");
  return `${hh}:${mm}`;
}

export function formatMoney(v) {
  return Math.round(toNum(v, 0)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

function nearestNode(lat, lng) {
  let best = null;
  let bestDist = Infinity;
  for (const [id, n] of Object.entries(GRAPH.nodes)) {
    const d = haversineKm(lat, lng, n.lat, n.lng);
    if (d < bestDist) {
      bestDist = d;
      best = { id, node: n, snapKm: d };
    }
  }
  return best;
}

const SHORTEST_PATH_CACHE = new Map();

export function shortestPath(lat1, lng1, lat2, lng2) {
  const cacheKey = `${roundN(lat1, 4)},${roundN(lng1, 4)}->${roundN(lat2, 4)},${roundN(lng2, 4)}`;
  const cached = SHORTEST_PATH_CACHE.get(cacheKey);
  if (cached) return cached;
  const finish = (val) => {
    if (SHORTEST_PATH_CACHE.size > 600) SHORTEST_PATH_CACHE.clear();
    SHORTEST_PATH_CACHE.set(cacheKey, val);
    return val;
  };
  const straight = haversineKm(lat1, lng1, lat2, lng2);
  if (straight < 0.03) {
    return finish({ km: roundN(straight, 2), pts: [[lat1, lng1], [lat2, lng2]], streets: ["Nội bộ khu vực"], kind: "road" });
  }
  const s = nearestNode(lat1, lng1);
  const e = nearestNode(lat2, lng2);
  if (!s || !e || s.snapKm > 25 || e.snapKm > 25) {
    return finish({
      km: roundN(straight * 1.25, 2),
      pts: [[lat1, lng1], [lat2, lng2]],
      streets: ["Tuyến đường Nha Trang"],
      kind: "road",
    });
  }
  if (s.id === e.id) {
    return finish({
      km: roundN(straight * 1.15, 2),
      pts: [[lat1, lng1], [lat2, lng2]],
      streets: [s.node.name],
      kind: s.node.kind === "island" ? "sea" : "road",
    });
  }

  const dist = new Map();
  const prev = new Map();
  const vis = new Set();
  for (const id of Object.keys(GRAPH.nodes)) dist.set(id, Infinity);
  dist.set(s.id, 0);

  while (true) {
    let u = null;
    let best = Infinity;
    for (const [id, d] of dist.entries()) {
      if (!vis.has(id) && d < best) {
        best = d;
        u = id;
      }
    }
    if (!u || u === e.id || !Number.isFinite(best)) break;
    vis.add(u);
    for (const edge of ADJ.get(u) || []) {
      if (vis.has(edge.to)) continue;
      const nd = best + edge.km;
      if (nd < dist.get(edge.to)) {
        dist.set(edge.to, nd);
        prev.set(edge.to, { from: u, edge });
      }
    }
  }

  if (!prev.has(e.id)) {
    return finish({ km: roundN(straight * 1.3, 2), pts: [[lat1, lng1], [lat2, lng2]], streets: ["Đường liên khu vực"], kind: "road" });
  }

  const edges = [];
  let cur = e.id;
  while (prev.has(cur)) {
    const step = prev.get(cur);
    edges.push(step.edge);
    cur = step.from;
  }
  edges.reverse();

  const pts = [[lat1, lng1]];
  const streets = [];
  let hasSea = false;
  let hasCable = false;
  let km = s.snapKm + e.snapKm;
  for (const edge of edges) {
    km += edge.km;
    if (edge.kind === "sea") hasSea = true;
    if (edge.kind === "cable") hasCable = true;
    if (edge.street && !streets.includes(edge.street)) streets.push(edge.street);
    for (const p of edge.pts) {
      const last = pts[pts.length - 1];
      if (!last || Math.abs(last[0] - p[0]) > 1e-6 || Math.abs(last[1] - p[1]) > 1e-6) pts.push(p);
    }
  }
  pts.push([lat2, lng2]);
  return finish({
    km: roundN(km, 2),
    pts,
    streets: streets.length ? streets : ["Đường Nha Trang"],
    kind: hasCable ? "cable" : hasSea ? "sea" : "road",
  });
}

export function kcDuong(lat1, lng1, lat2, lng2) {
  return shortestPath(lat1, lng1, lat2, lng2).km;
}

export function computeCalculatedStatusAndNote(stop) {
  const todayIso = new Date().toISOString().slice(0, 10);
  const gioDen = stop.GioDen ? String(stop.GioDen).trim() : "";
  const ngayTq = stop.NgayThamQuan ? String(stop.NgayThamQuan).slice(0, 10) : "";
  let trangThai = "Chưa đi";
  if (!gioDen) trangThai = "Chờ tối ưu";
  else if (ngayTq && ngayTq < todayIso) trangThai = "Đã tham quan";

  const soVe = Math.max(1, parseInt(stop.SoLuongVeDDDV, 10) || 1);
  const thanhTienVe = soVe * toNum(stop.GiaVe, 0);
  let ghiChu = `Vé: ${soVe} (${formatMoney(thanhTienVe)}đ)`;
  if (Array.isArray(stop.dvDiKems) && stop.dvDiKems.length > 0) {
    const dvText = stop.dvDiKems
      .map((x) => `${x.TenDVDK || x.MaDVDK} x${parseInt(x.SoLuongDVDK, 10) || 0}`)
      .join(", ");
    ghiChu += ` | DV: ${dvText}`;
  } else if (stop.MaDVDK) {
    const qtyDv = parseInt(stop.SoLuongDVDK, 10) || 0;
    ghiChu += ` | DV: ${stop.TenDVDK || stop.MaDVDK} x${qtyDv}`;
  }
  return { trangThai, ghiChu };
}

export function normalizeStopDvBookings(raw, partnerById, bookingRows = null) {
  const merged = new Map();
  const srcList = Array.isArray(bookingRows)
    ? bookingRows
    : Array.isArray(raw?.dvDiKems)
      ? raw.dvDiKems
      : raw?.MaDVDK
        ? [{ MaDVDK: raw.MaDVDK, SoLuongDVDK: raw.SoLuongDVDK ?? 1 }]
        : [];
  for (const item of srcList) {
    const ma = String(item?.MaDVDK ?? "").trim();
    if (!ma) continue;
    const p = partnerById?.[ma];
    const qty = Math.max(1, parseInt(item?.SoLuongDVDK, 10) || 1);
    const chiphi = p ? toNum(p.ChiPhi, 0) : toNum(item?.ChiPhi ?? item?.DonGiaDVDK, 0);
    merged.set(ma, {
      MaDVDK: ma,
      TenDVDK: p ? p.TenDVDK : (item?.TenDVDK || ma),
      TenLoaiDVDK: p ? p.TenLoaiDVDK : (item?.TenLoaiDVDK || ""),
      DonGiaDVDK: chiphi,
      ChiPhi: chiphi,
      SoLuongDVDK: qty,
      ThanhTienDVDK: roundN(qty * chiphi, 0),
    });
  }
  return Array.from(merged.values());
}

export function groupDvBookingsByStop(dvBookings = []) {
  const byStop = new Map();
  for (const b of dvBookings || []) {
    const key = `${b.MaLT || ""}::${b.MaDDDV || ""}`;
    if (!byStop.has(key)) byStop.set(key, []);
    byStop.get(key).push(b);
  }
  return byStop;
}

export function summarizeItineraryCosts(stops, destById, partnerById, dvBookings = null) {
  const byStop = dvBookings instanceof Map ? dvBookings : Array.isArray(dvBookings) ? groupDvBookingsByStop(dvBookings) : null;
  let tongVe = 0;
  let tongDv = 0;
  let tongTg = 0;
  for (const raw of stops) {
    const d = destById[raw.MaDDDV] || {};
    const soVe = Math.max(1, parseInt(raw.SoLuongVeDDDV, 10) || 1);
    const giaVe = toNum(d.GiaVe, 0);
    tongVe += roundN(soVe * giaVe, 0);
    const key = `${raw.MaLT || ""}::${raw.MaDDDV || ""}`;
    const bookingRows = byStop ? (byStop.get(key) || []) : null;
    const dvs = normalizeStopDvBookings(raw, partnerById, bookingRows);
    for (const dv of dvs) tongDv += dv.ThanhTienDVDK;
    tongTg += toNum(d.ThoiLuongThamQuan, 60);
  }
  return { tongVe, tongDv, tongTg, count: stops.length };
}

export function enrichItineraryStops(stops, destById, partnerById, dvBookings = null) {
  const byStop = dvBookings instanceof Map ? dvBookings : Array.isArray(dvBookings) ? groupDvBookingsByStop(dvBookings) : null;
  const sorted = [...stops].sort((a, b) => (toNum(a.ThuTu, 9999) - toNum(b.ThuTu, 9999)) || String(a.MaDDDV).localeCompare(String(b.MaDDDV)));
  let prevLat = 12.2451;
  let prevLng = 109.1943;
  return sorted.map((raw) => {
    const d = destById[raw.MaDDDV] || {};
    const key = `${raw.MaLT || ""}::${raw.MaDDDV || ""}`;
    const bookingRows = byStop ? (byStop.get(key) || []) : null;
    const dvDiKems = normalizeStopDvBookings(raw, partnerById, bookingRows);
    const lat = toNum(d.ViDo, 12.2451);
    const lng = toNum(d.KinhDo, 109.1943);
    const segKm = kcDuong(prevLat, prevLng, lat, lng);
    prevLat = lat;
    prevLng = lng;

    const tl = toNum(d.ThoiLuongThamQuan, 60);
    const gioDen = raw.GioDen ? String(raw.GioDen).slice(0, 5) : "";
    const gioDi = gioDen ? minToTime(timeToMin(gioDen) + tl) : "";
    const soVe = Math.max(1, parseInt(raw.SoLuongVeDDDV, 10) || 1);
    const giaVe = toNum(d.GiaVe, 0);
    const thanhTienVe = roundN(soVe * giaVe, 0);
    const thanhTienDv = dvDiKems.reduce((s, x) => s + x.ThanhTienDVDK, 0);
    const totalDvQty = dvDiKems.reduce((s, x) => s + x.SoLuongDVDK, 0);
    const firstDv = dvDiKems[0] || null;
    const soLuongDv = totalDvQty > 0 ? totalDvQty : null;
    const donGiaDv = totalDvQty > 0 ? roundN(thanhTienDv / totalDvQty, 0) : 0;
    const joinedDvNames = dvDiKems.map((x) => `${x.TenDVDK} ×${x.SoLuongDVDK}`).join(", ");
    const tongThanhTien = thanhTienVe + thanhTienDv;

    const calc = computeCalculatedStatusAndNote({
      GioDen: gioDen,
      NgayThamQuan: raw.NgayThamQuan,
      SoLuongVeDDDV: soVe,
      GiaVe: giaVe,
      dvDiKems,
      MaDVDK: firstDv ? firstDv.MaDVDK : null,
      TenDVDK: joinedDvNames,
      SoLuongDVDK: soLuongDv,
    });

    return {
      MaLT: raw.MaLT,
      MaDDDV: raw.MaDDDV,
      ThuTu: raw.ThuTu !== null && raw.ThuTu !== undefined ? parseInt(raw.ThuTu, 10) : null,
      NgayThamQuan: raw.NgayThamQuan || "",
      GioDen: gioDen,
      GioDi: gioDi,
      SoLuongVeDDDV: soVe,
      dvDiKems,
      MaDVDK: firstDv ? firstDv.MaDVDK : null,
      SoLuongDVDK: soLuongDv,
      TenDDDV: d.TenDDDV || raw.MaDDDV,
      MaLoaiDDDV: d.MaLoaiDDDV || "",
      TenLoaiDDDV: d.TenLoaiDDDV || "",
      MaXP: d.MaXP || "",
      TenXP: d.TenXP || "",
      GioMo: d.GioMo || "06:00",
      GioDong: d.GioDong || "22:00",
      ShapeDDDV: d.ShapeDDDV || "",
      ViDo: lat,
      KinhDo: lng,
      ThoiLuongThamQuan: tl,
      GiaVe: giaVe,
      KhoangCach: segKm,
      ThanhTienVe: thanhTienVe,
      TenDVDK: joinedDvNames,
      TenLoaiDVDK: firstDv ? firstDv.TenLoaiDVDK : "",
      DonGiaDVDK: donGiaDv,
      ThanhTienDVDK: thanhTienDv,
      TongThanhTien: tongThanhTien,
      TrangThai: calc.trangThai,
      GhiChu: calc.ghiChu,
    };
  });
}

function addDaysIso(isoDate, delta) {
  const dt = new Date(`${String(isoDate).slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(dt.getTime())) return String(isoDate).slice(0, 10);
  dt.setUTCDate(dt.getUTCDate() + delta);
  return dt.toISOString().slice(0, 10);
}

export function appendRoutedLeg(segments, directions, ctx, dayNo, dayColor, isReturn, isUnscheduled, fromName, toName, lat1, lng1, lat2, lng2) {
  ctx.legNo += 1;
  const sp = shortestPath(lat1, lng1, lat2, lng2);
  const mins = Math.max(2, Math.round((sp.km / (sp.kind === "cable" ? 18 : sp.kind === "sea" ? 22 : 28)) * 60));
  const segMode = isReturn ? "return" : sp.kind;
  const dashed = Boolean(isReturn || isUnscheduled || sp.kind === "sea" || sp.kind === "cable");
  const segColor = sp.kind === "sea" ? "#0284C7" : sp.kind === "cable" ? "#7C3AED" : dayColor;
  const streetSummary = (sp.streets || []).join(" → ") || "Đường nội đô Nha Trang";
  const label = `${fromName} → ${toName}`;
  const steps = sp.streets.map((st, idx) =>
    sp.kind === "sea"
      ? `Chặng biển ${idx + 1}: Di chuyển ca-nô qua ${st}`
      : sp.kind === "cable"
        ? `Cáp treo ${idx + 1}: Tuyến ${st}`
        : `Bước ${idx + 1}: Đi theo ${st}`
  );
  if (Array.isArray(sp.pts) && sp.pts.length >= 2) {
    segments.push({
      from: sp.pts[0],
      to: sp.pts[sp.pts.length - 1],
      points: sp.pts,
      mode: segMode,
      dashed,
      color: segColor,
      label,
      streetSummary,
      distKm: sp.km,
      mins,
      steps,
    });
  }
  directions.push({
    legNo: ctx.legNo,
    dayNo,
    isReturn,
    mode: segMode,
    color: segColor,
    fromTitle: fromName,
    toTitle: toName,
    distKm: sp.km,
    mins,
    streetSummary,
    steps,
    points: sp.pts || [],
  });
}

export function diffDaysInclusive(ngayBd, ngayKt) {
  const a = new Date(`${String(ngayBd).slice(0, 10)}T00:00:00Z`);
  const b = new Date(`${String(ngayKt).slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return 1;
  return Math.max(1, Math.round((b - a) / 86400000) + 1);
}

export function estimateAutoDays(selectedStops, destById, opts = {}) {
  const list = (selectedStops || []).filter((s) => destById && destById[s.MaDDDV]);
  if (!list.length) return 1;
  const pacing = opts.pacing || "balanced";
  const speed = getEffectiveSpeed(TRANSPORT_SPEEDS[opts.transportMode] || opts.speedKmh || 28);
  const bufferMin = toNum(PACING_BUFFERS[pacing] ?? opts.bufferMin, 10);
  const startLat = 12.2451;
  const startLng = 109.1943;
  const dayStartMin = getDayStartMin(opts);
  const dayEndMin = 1320; // 22:00
  const maxStopsPerDay = pacing === "relaxed" ? 3 : pacing === "intensive" ? 6 : 4;
  const maxActiveMinPerDay = pacing === "relaxed" ? 360 : pacing === "intensive" ? 600 : 480;
  const remaining = [...list];
  let days = 0;
  while (remaining.length && days < list.length + 2) {
    days++;
    let clock = dayStartMin;
    let curLat = startLat;
    let curLng = startLng;
    let placed = 0;
    let activeMin = 0;
    let progress = true;
    while (progress && remaining.length && placed < maxStopsPerDay) {
      progress = false;
      let bestIdx = -1;
      let bestScore = Infinity;
      for (let i = 0; i < remaining.length; i++) {
        const dd = destById[remaining[i].MaDDDV];
        const dist = kcDuong(curLat, curLng, dd.ViDo, dd.KinhDo);
        const travelMin = Math.max(4, Math.round((dist / speed) * 60));
        const mo = timeToMin(dd.GioMo, 360);
        let dong = timeToMin(dd.GioDong, 1320);
        if (dong <= mo) dong = 1439;
        const tl = Math.max(15, toNum(dd.ThoiLuongThamQuan, 60));
        const arr = Math.max(mo, clock + (placed === 0 ? travelMin : bufferMin + travelMin));
        const dep = arr + tl;
        if (dep <= dong && dep <= dayEndMin && activeMin + tl <= maxActiveMinPerDay) {
          const score = dist * 1.4 + Math.max(0, arr - (clock + travelMin)) * 0.6 + Math.max(0, dong - dep) * 0.05;
          if (score < bestScore) {
            bestScore = score;
            bestIdx = i;
          }
        }
      }
      if (bestIdx >= 0) {
        const st = remaining.splice(bestIdx, 1)[0];
        const dd = destById[st.MaDDDV];
        const dist = kcDuong(curLat, curLng, dd.ViDo, dd.KinhDo);
        const travelMin = Math.max(4, Math.round((dist / speed) * 60));
        const mo = timeToMin(dd.GioMo, 360);
        const tl = Math.max(15, toNum(dd.ThoiLuongThamQuan, 60));
        const arr = Math.max(mo, clock + (placed === 0 ? travelMin : bufferMin + travelMin));
        clock = arr + tl;
        curLat = dd.ViDo;
        curLng = dd.KinhDo;
        placed++;
        activeMin += tl;
        progress = true;
      }
    }
    if (placed === 0) {
      remaining.shift();
    }
  }
  return Math.max(1, Math.min(27, days));
}

export const TRANSPORT_SPEEDS = { car: 28, motorbike: 32, taxi: 34, walk: 5.2 };
export const PACING_BUFFERS = { relaxed: 20, balanced: 10, intensive: 4 };

export function classifyDestDomain(dd) {
  const txt = `${dd?.TenDDDV || ""} ${dd?.TenLoaiDDDV || ""} ${dd?.MaLoaiDDDV || ""}`
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .toLowerCase();
  const isMeal = /\b(nha hang|hai san|am thuc|nem|bun|com|banh|lau|nuong|an uong|cafe|quan)\b/.test(txt);
  const isOutdoorSea = /\b(hon |dao |vinh |bai |bien |tam |ghenh|thap ba|ponagar|thac |nui |cong vien|vinwonders|lan|san ho)\b/.test(txt);
  const isIndoorCapable = !isOutdoorSea || /\b(bao tang|vien|cho |nha tho|chua |spa|tam bun|thuy cung|nha hat|trung tam)\b/.test(txt);
  return { isMeal, isOutdoorSea, isIndoorCapable };
}

function getEffectiveSpeed(baseSpeed, dd) {
  const sp = Math.max(4.5, toNum(baseSpeed, 28));
  return sp;
}

function simulateDay(orderedStops, destById, startLat, startLng, startClock = 480, opts = {}) {
  if (!orderedStops.length) {
    return { totalKm: 0, violations: 0, overshootMin: 0, mealPenalty: 0, objective: 0, schedule: [] };
  }
  const speed = getEffectiveSpeed(TRANSPORT_SPEEDS[opts.transportMode] || opts.speedKmh || 28);
  const bufferMin = toNum(PACING_BUFFERS[opts.pacing] ?? opts.bufferMin, 10);
  const preferMeals = opts.preferMealsInWindow !== false;
  let clock = startClock;
  let curLat = startLat;
  let curLng = startLng;
  let totalKm = 0;
  let violations = 0;
  let overshootMin = 0;
  let mealPenalty = 0;
  let waitPenalty = 0;
  let prevWasMeal = false;
  const schedule = [];

  for (let idx = 0; idx < orderedStops.length; idx++) {
    const st = orderedStops[idx];
    const dd = destById[st.MaDDDV];
    if (!dd) continue;
    const dist = kcDuong(curLat, curLng, dd.ViDo, dd.KinhDo);
    totalKm += dist;
    const travelMin = Math.max(4, Math.round((dist / speed) * 60));
    const mo = timeToMin(dd.GioMo, 360);
    let dong = timeToMin(dd.GioDong, 1320);
    if (dong <= mo) dong = 1439;
    const tl = Math.max(15, toNum(dd.ThoiLuongThamQuan, 60));

    const readyClock = idx === 0 ? clock + travelMin : clock + bufferMin + travelMin;
    const arr = Math.max(mo, readyClock);
    const waitMin = Math.max(0, arr - readyClock);
    waitPenalty += waitMin;
    const dep = arr + tl;
    if (dep > dong || dep > 1320) {
      violations += 1;
      overshootMin += Math.max(0, dep - Math.min(dong, 1320));
    }

    const dom = classifyDestDomain(dd);
    if (preferMeals && dom.isMeal) {
      const inLunch = arr >= 670 && arr <= 825; // 11:10 - 13:45
      const inDinner = arr >= 1050 && arr <= 1230; // 17:30 - 20:30
      if (!inLunch && !inDinner) mealPenalty += 12;
      if (prevWasMeal) mealPenalty += 25;
      prevWasMeal = true;
    } else {
      prevWasMeal = false;
    }

    schedule.push({ st, dd, arr, dep, mo, dong, tl, segKm: dist });
    clock = dep;
    curLat = dd.ViDo;
    curLng = dd.KinhDo;
  }
  totalKm += kcDuong(curLat, curLng, startLat, startLng);
  const objective = roundN(
    totalKm * 1.0 + violations * 500 + overshootMin * 8 + mealPenalty * 1.5 + waitPenalty * 0.12,
    4
  );
  return { totalKm: roundN(totalKm, 2), violations, overshootMin, mealPenalty, objective, schedule };
}

function getDayStartMin(opts = {}) {
  if (opts.timeOfDay === "afternoon") return 810; // 13:30
  if (opts.timeOfDay === "evening") return 1050; // 17:30
  return 480; // 08:00
}

function evalSolution(dayBuckets, destById, startLat, startLng, header, opts) {
  const sims = [];
  let totalKm = 0;
  let violations = 0;
  let overshootMin = 0;
  let mealPenalty = 0;
  let weatherPenalty = 0;
  let balancePenalty = 0;
  const counts = [];
  const wMap = opts.weatherByDate || {};
  const dayStartMin = getDayStartMin(opts);

  for (let d = 0; d < dayBuckets.length; d++) {
    const b = dayBuckets[d];
    counts.push(b.length);
    const sim = simulateDay(b, destById, startLat, startLng, dayStartMin, opts);
    sims.push(sim);
    totalKm += sim.totalKm;
    violations += sim.violations;
    overshootMin += sim.overshootMin;
    mealPenalty += sim.mealPenalty;

    const dateIso = addDaysIso(header.NgayBD, d);
    const wInfo = wMap[dateIso];
    if (wInfo && wInfo.rainRisk >= 55) {
      for (const st of b) {
        const dom = classifyDestDomain(destById[st.MaDDDV]);
        if (dom.isOutdoorSea && !dom.isIndoorCapable) weatherPenalty += 18;
      }
    }
  }
  if (counts.length > 1) {
    const totalStops = counts.reduce((a, b) => a + b, 0);
    const avg = totalStops / counts.length;
    const minPerDay = Math.floor(totalStops / counts.length);
    const maxPerDay = Math.ceil(totalStops / counts.length);
    const targetActiveDays = Math.min(counts.length, totalStops);
    const nonEmptyDays = counts.filter((c) => c > 0).length;
    if (nonEmptyDays < targetActiveDays) {
      balancePenalty += (targetActiveDays - nonEmptyDays) * 200;
    }
    for (const c of counts) {
      const weight = (c < minPerDay || c > maxPerDay) ? 40 : 4;
      balancePenalty += Math.abs(c - avg) * weight;
    }
  }
  const obj = roundN(
    totalKm + violations * 500 + overshootMin * 8 + mealPenalty * 1.5 + weatherPenalty + balancePenalty,
    4
  );
  return { obj, totalKm: roundN(totalKm, 2), violations, overshootMin, mealPenalty, weatherPenalty, sims };
}

function cloneBuckets(buckets) {
  return buckets.map((b) => b.map((x) => ({ ...x })));
}

function seededRand(state) {
  state.s = (state.s * 1664525 + 1013904223) >>> 0;
  return state.s / 4294967296;
}

function alnsRefine(initBuckets, destById, startLat, startLng, header, opts) {
  const nDays = initBuckets.length;
  const totalStops = initBuckets.reduce((s, b) => s + b.length, 0);
  if (totalStops < 2) return initBuckets;

  let cur = cloneBuckets(initBuckets);
  let curEval = evalSolution(cur, destById, startLat, startLng, header, opts);
  let best = cloneBuckets(cur);
  let bestEval = curEval;

  // Operator weights updated adaptively (ALNS)
  const dWeights = [1.0, 1.0, 1.0]; // 0: Worst-Detour, 1: Random, 2: Shaw-Cluster
  const rWeights = [1.2, 1.0]; // 0: Regret-2, 1: Greedy-TW
  const rng = { s: 20261217 + totalStops * 31 };
  const iters = totalStops <= 15 ? 55 : 40;
  let temp = Math.max(4.0, curEval.obj * 0.14);

  const pickWeighted = (ws) => {
    const sum = ws.reduce((a, b) => a + b, 0);
    let r = seededRand(rng) * sum;
    for (let i = 0; i < ws.length; i++) {
      r -= ws[i];
      if (r <= 0) return i;
    }
    return ws.length - 1;
  };

  for (let it = 0; it < iters; it++) {
    const cand = cloneBuckets(cur);
    const flat = [];
    cand.forEach((b, dIdx) => b.forEach((st, pIdx) => flat.push({ dIdx, pIdx, st })));
    const q = Math.min(Math.max(1, Math.round(totalStops * 0.28)), Math.max(1, flat.length - 1));
    if (q < 1) break;

    const dOp = pickWeighted(dWeights);
    const rOp = pickWeighted(rWeights);
    const removed = [];

    if (dOp === 0) {
      // Worst-Detour / Worst-Constraint Removal
      const scored = [];
      for (let d = 0; d < nDays; d++) {
        for (let p = 0; p < cand[d].length; p++) {
          const item = cand[d][p];
          const dd = destById[item.MaDDDV];
          const prev = p > 0 ? destById[cand[d][p - 1].MaDDDV] : { ViDo: startLat, KinhDo: startLng };
          const next = p + 1 < cand[d].length ? destById[cand[d][p + 1].MaDDDV] : { ViDo: startLat, KinhDo: startLng };
          const detour = kcDuong(prev.ViDo, prev.KinhDo, dd.ViDo, dd.KinhDo) + kcDuong(dd.ViDo, dd.KinhDo, next.ViDo, next.KinhDo) - kcDuong(prev.ViDo, prev.KinhDo, next.ViDo, next.KinhDo);
          scored.push({ d, p, item, detour });
        }
      }
      scored.sort((a, b) => b.detour - a.detour);
      const targets = new Set(scored.slice(0, q).map((x) => x.item.MaDDDV));
      for (let d = 0; d < nDays; d++) {
        for (let p = cand[d].length - 1; p >= 0; p--) {
          if (targets.has(cand[d][p].MaDDDV) && removed.length < q) {
            removed.push(cand[d].splice(p, 1)[0]);
          }
        }
      }
    } else if (dOp === 2 && flat.length > 0) {
      // Shaw Spatial Cluster Removal
      const seed = flat[Math.floor(seededRand(rng) * flat.length)];
      const sDd = destById[seed.st.MaDDDV];
      const byProx = flat
        .map((x) => ({
          ...x,
          prox: haversineKm(sDd.ViDo, sDd.KinhDo, destById[x.st.MaDDDV].ViDo, destById[x.st.MaDDDV].KinhDo),
        }))
        .sort((a, b) => a.prox - b.prox)
        .slice(0, q);
      const targets = new Set(byProx.map((x) => x.st.MaDDDV));
      for (let d = 0; d < nDays; d++) {
        for (let p = cand[d].length - 1; p >= 0; p--) {
          if (targets.has(cand[d][p].MaDDDV) && removed.length < q) {
            removed.push(cand[d].splice(p, 1)[0]);
          }
        }
      }
    } else {
      // Random Removal
      while (removed.length < q) {
        const nonEmpty = cand.map((b, i) => (b.length ? i : -1)).filter((i) => i >= 0);
        if (!nonEmpty.length) break;
        const dPick = nonEmpty[Math.floor(seededRand(rng) * nonEmpty.length)];
        const pPick = Math.floor(seededRand(rng) * cand[dPick].length);
        removed.push(cand[dPick].splice(pPick, 1)[0]);
      }
    }

    // Repair phase (Regret-2 or Greedy Time-Window Insertion)
    const pool = [...removed];
    const baseEvalBeforeRepair = () => evalSolution(cand, destById, startLat, startLng, header, opts).obj;
    while (pool.length) {
      let curBase = baseEvalBeforeRepair();
      let chosenPoolIdx = 0;
      let chosenMove = { d: 0, pos: 0 };

      if (rOp === 0 && pool.length > 1) {
        // Regret-2 Insertion
        let maxRegret = -Infinity;
        for (let pi = 0; pi < pool.length; pi++) {
          const item = pool[pi];
          let b1 = { delta: Infinity, d: 0, pos: 0 };
          let b2Delta = Infinity;
          for (let d = 0; d < nDays; d++) {
            for (let pos = 0; pos <= cand[d].length; pos++) {
              cand[d].splice(pos, 0, item);
              const nObj = evalSolution(cand, destById, startLat, startLng, header, opts).obj;
              cand[d].splice(pos, 1);
              const delta = nObj - curBase;
              if (delta < b1.delta) {
                b2Delta = b1.delta;
                b1 = { delta, d, pos };
              } else if (delta < b2Delta) {
                b2Delta = delta;
              }
            }
          }
          const regret = (Number.isFinite(b2Delta) ? b2Delta : b1.delta + 50) - b1.delta;
          if (regret > maxRegret) {
            maxRegret = regret;
            chosenPoolIdx = pi;
            chosenMove = { d: b1.d, pos: b1.pos };
          }
        }
      } else {
        // Best Greedy insertion of pool[0]
        const item = pool[0];
        let bestDelta = Infinity;
        for (let d = 0; d < nDays; d++) {
          for (let pos = 0; pos <= cand[d].length; pos++) {
            cand[d].splice(pos, 0, item);
            const delta = evalSolution(cand, destById, startLat, startLng, header, opts).obj - curBase;
            cand[d].splice(pos, 1);
            if (delta < bestDelta) {
              bestDelta = delta;
              chosenMove = { d, pos };
            }
          }
        }
      }
      const ins = pool.splice(chosenPoolIdx, 1)[0];
      cand[chosenMove.d].splice(chosenMove.pos, 0, ins);
    }

    const candEval = evalSolution(cand, destById, startLat, startLng, header, opts);
    const diff = candEval.obj - curEval.obj;
    if (candEval.obj < bestEval.obj) {
      best = cloneBuckets(cand);
      bestEval = candEval;
      cur = cand;
      curEval = candEval;
      dWeights[dOp] = dWeights[dOp] * 0.8 + 3.0;
      rWeights[rOp] = rWeights[rOp] * 0.8 + 3.0;
    } else if (diff <= 0 || seededRand(rng) < Math.exp(-diff / Math.max(0.25, temp))) {
      cur = cand;
      curEval = candEval;
      dWeights[dOp] = dWeights[dOp] * 0.85 + 1.1;
      rWeights[rOp] = rWeights[rOp] * 0.85 + 1.1;
    } else {
      dWeights[dOp] = Math.max(0.3, dWeights[dOp] * 0.92);
      rWeights[rOp] = Math.max(0.3, rWeights[rOp] * 0.92);
    }
    temp *= 0.92;
  }

  // Final Intra-Day 2-opt + Or-Opt local polish
  const polishStart = getDayStartMin(opts);
  for (let d = 0; d < nDays; d++) {
    const b = best[d];
    if (b.length >= 3) {
      let curSim = simulateDay(b, destById, startLat, startLng, polishStart, opts);
      let improved = true;
      while (improved) {
        improved = false;
        for (let i = 0; i < b.length - 1; i++) {
          for (let j = i + 1; j < b.length; j++) {
            const candidate = [...b.slice(0, i), ...b.slice(i, j + 1).reverse(), ...b.slice(j + 1)];
            const simNew = simulateDay(candidate, destById, startLat, startLng, polishStart, opts);
            if (simNew.objective + 0.03 < curSim.objective) {
              b.splice(0, b.length, ...candidate);
              curSim = simNew;
              improved = true;
            }
          }
        }
      }
    }
  }
  return best;
}

export function optimizeDraftItinerary(header, rawStops, destById, partnerById, opts = {}) {
  const stops = rawStops.map((s) => ({ ...s })).filter((s) => destById[s.MaDDDV]);
  if (!stops.length) {
    return {
      message: "Chưa có điểm đến nào để tối ưu.",
      QuangDuong: 0,
      ShapeLT: "",
      items: [],
    };
  }

  const nDays = diffDaysInclusive(header.NgayBD, header.NgayKT);
  const startLat = 12.2451;
  const startLng = 109.1943;
  const speed = getEffectiveSpeed(TRANSPORT_SPEEDS[opts.transportMode] || opts.speedKmh || 28);
  const bufferMin = toNum(PACING_BUFFERS[opts.pacing] ?? opts.bufferMin, 10);
  const dayStartMin = getDayStartMin(opts);
  const dayEndMin = 1320; // 22:00
  const remaining = [...stops];
  let dayBuckets = Array.from({ length: nDays }, () => []);
  const warnings = [];

  // Phase 1: Time-window + Meal-aware constructive seed
  for (let d = 0; d < nDays && remaining.length; d++) {
    let clock = dayStartMin;
    let curLat = startLat;
    let curLng = startLng;
    const isLastDay = d === nDays - 1;
    const softCap = isLastDay ? remaining.length : Math.max(1, Math.ceil(remaining.length / (nDays - d)));

    while (remaining.length && (isLastDay || dayBuckets[d].length < softCap)) {
      let bestFeasibleIdx = -1;
      let bestFeasibleScore = Infinity;
      let fallbackIdx = -1;
      let fallbackScore = Infinity;

      for (let i = 0; i < remaining.length; i++) {
        const dd = destById[remaining[i].MaDDDV];
        const dist = kcDuong(curLat, curLng, dd.ViDo, dd.KinhDo);
        const travelMin = Math.max(4, Math.round((dist / speed) * 60));
        const mo = timeToMin(dd.GioMo, 360);
        let dong = timeToMin(dd.GioDong, 1320);
        if (dong <= mo) dong = 1439;
        const tl = Math.max(15, toNum(dd.ThoiLuongThamQuan, 60));
        const arr = Math.max(mo, clock + bufferMin + travelMin);
        const dep = arr + tl;

        const waitMin = Math.max(0, arr - (clock + travelMin));
        const slackToClose = Math.max(0, dong - dep);
        const dom = classifyDestDomain(dd);
        const mealBonus = dom.isMeal && ((arr >= 670 && arr <= 825) || (arr >= 1050 && arr <= 1230)) ? -6.5 : dom.isMeal ? 4.5 : 0;
        const score = dist * 1.4 + waitMin * 0.65 + slackToClose * 0.06 + mealBonus;

        if (dep <= dong && dep <= dayEndMin) {
          if (score < bestFeasibleScore) {
            bestFeasibleScore = score;
            bestFeasibleIdx = i;
          }
        } else {
          const over = Math.max(0, dep - Math.min(dong, dayEndMin));
          const fScore = over * 10 + dist;
          if (fScore < fallbackScore) {
            fallbackScore = fScore;
            fallbackIdx = i;
          }
        }
      }

      if (bestFeasibleIdx >= 0) {
        const chosen = remaining.splice(bestFeasibleIdx, 1)[0];
        const dd = destById[chosen.MaDDDV];
        const dist = kcDuong(curLat, curLng, dd.ViDo, dd.KinhDo);
        const travelMin = Math.max(4, Math.round((dist / speed) * 60));
        const mo = timeToMin(dd.GioMo, 360);
        const tl = Math.max(15, toNum(dd.ThoiLuongThamQuan, 60));
        const arr = Math.max(mo, clock + travelMin);
        chosen.NgayThamQuan = addDaysIso(header.NgayBD, d);
        chosen.GioDen = minToTime(arr);
        clock = arr + tl;
        curLat = dd.ViDo;
        curLng = dd.KinhDo;
        dayBuckets[d].push(chosen);
      } else if (!isLastDay) {
        break;
      } else {
        const chosen = remaining.splice(fallbackIdx, 1)[0];
        const dd = destById[chosen.MaDDDV];
        const dist = kcDuong(curLat, curLng, dd.ViDo, dd.KinhDo);
        const travelMin = Math.max(4, Math.round((dist / speed) * 60));
        const mo = timeToMin(dd.GioMo, 360);
        let dong = timeToMin(dd.GioDong, 1320);
        if (dong <= mo) dong = 1439;
        const tl = Math.max(15, toNum(dd.ThoiLuongThamQuan, 60));
        const arr = Math.min(Math.max(mo, dong - tl), Math.max(mo, clock + travelMin));
        chosen.NgayThamQuan = addDaysIso(header.NgayBD, d);
        chosen.GioDen = minToTime(arr);
        clock = Math.max(clock, arr + tl);
        curLat = dd.ViDo;
        curLng = dd.KinhDo;
        dayBuckets[d].push(chosen);
      }
    }
  }

  // Phase 2: ALNS + Regret-2 + Simulated Annealing + 2-opt multi-day refinement
  const baselineKm = evalSolution(dayBuckets, destById, startLat, startLng, header, opts).totalKm;
  dayBuckets = alnsRefine(dayBuckets, destById, startLat, startLng, header, opts);

  // Phase 3: Guarantee balanced day distribution & non-overlapping chronological schedule
  // Move overflow stops (violating closing time / curfew) to least-loaded feasible days
  const allFlat = dayBuckets.flat();
  if (allFlat.length >= nDays) {
    const targetMin = Math.floor(allFlat.length / nDays);
    const targetMax = Math.ceil(allFlat.length / nDays);
    for (let pass = 0; pass < 3; pass++) {
      let moved = false;
      for (let d = 0; d < nDays; d++) {
        const sim = simulateDay(dayBuckets[d], destById, startLat, startLng, dayStartMin, opts);
        if (sim.violations === 0 && dayBuckets[d].length <= targetMax) continue;
        for (let p = dayBuckets[d].length - 1; p >= 0; p--) {
          if (simulateDay(dayBuckets[d], destById, startLat, startLng, dayStartMin, opts).violations === 0 && dayBuckets[d].length <= targetMax) break;
          const item = dayBuckets[d].splice(p, 1)[0];
          let placed = false;
          // Prefer least-loaded day that accepts item with zero violations and stays balanced
          const dayOrder = dayBuckets.map((b, idx) => idx)
            .filter((idx) => idx !== d)
            .sort((a, b) => dayBuckets[a].length - dayBuckets[b].length);
          for (const td of dayOrder) {
            if (dayBuckets[td].length >= targetMax && dayBuckets[d].length < targetMin) continue;
            let bestPos = -1;
            let bestObj = Infinity;
            for (let pos = 0; pos <= dayBuckets[td].length; pos++) {
              const cand = [...dayBuckets[td].slice(0, pos), item, ...dayBuckets[td].slice(pos)];
              const s2 = simulateDay(cand, destById, startLat, startLng, dayStartMin, opts);
              if (s2.violations === 0 && s2.objective < bestObj) {
                bestObj = s2.objective;
                bestPos = pos;
              }
            }
            if (bestPos >= 0) {
              dayBuckets[td].splice(bestPos, 0, item);
              placed = true;
              moved = true;
              break;
            }
          }
          if (!placed) dayBuckets[d].splice(p, 0, item);
        }
      }
      // Balance stop counts across days when all days have spare capacity
      const counts = dayBuckets.map((b) => b.length);
      const hiDay = counts.indexOf(Math.max(...counts));
      const loDay = counts.indexOf(Math.min(...counts));
      if (hiDay >= 0 && loDay >= 0 && counts[hiDay] - counts[loDay] >= 2) {
        const src = dayBuckets[hiDay];
        const dst = dayBuckets[loDay];
        let bestMove = null;
        for (let p = 0; p < src.length; p++) {
          const item = src[p];
          for (let pos = 0; pos <= dst.length; pos++) {
            const candSrc = [...src.slice(0, p), ...src.slice(p + 1)];
            const candDst = [...dst.slice(0, pos), item, ...dst.slice(pos)];
            const sSrc = simulateDay(candSrc, destById, startLat, startLng, dayStartMin, opts);
            const sDst = simulateDay(candDst, destById, startLat, startLng, dayStartMin, opts);
            if (sSrc.violations === 0 && sDst.violations === 0) {
              const obj = sSrc.totalKm + sDst.totalKm;
              if (!bestMove || obj < bestMove.obj) bestMove = { p, pos, obj, candSrc, candDst };
            }
          }
        }
        if (bestMove) {
          dayBuckets[hiDay] = bestMove.candSrc;
          dayBuckets[loDay] = bestMove.candDst;
          moved = true;
        }
      }
      if (!moved) break;
    }
  }

  const ordered = [];
  let seq = 1;
  let totalKm = 0;
  const linePts = [`${roundN(startLng, 4)} ${roundN(startLat, 4)}`];
  const speedFinal = getEffectiveSpeed(TRANSPORT_SPEEDS[opts.transportMode] || opts.speedKmh || 28);
  const bufferFinal = toNum(PACING_BUFFERS[opts.pacing] ?? opts.bufferMin, 10);

  for (let d = 0; d < nDays; d++) {
    const b = dayBuckets[d];
    if (!b.length) continue;
    // Simulate per-day with strict chronological monotonic clock (never move arrival backward to overlap previous stop)
    let curClock = dayStartMin;
    let curLatF = startLat;
    let curLngF = startLng;
    for (let idx = 0; idx < b.length; idx++) {
      const st = b[idx];
      const dd = destById[st.MaDDDV];
      const distLeg = kcDuong(curLatF, curLngF, dd.ViDo, dd.KinhDo);
      const travelMin = Math.max(4, Math.round((distLeg / speedFinal) * 60));
      const mo = timeToMin(dd.GioMo, 360);
      let dong = timeToMin(dd.GioDong, 1320);
      if (dong <= mo) dong = 1439;
      const tl = Math.max(15, toNum(dd.ThoiLuongThamQuan, 60));
      const readyClock = idx === 0 ? curClock + travelMin : curClock + bufferFinal + travelMin;
      const arr = Math.max(mo, readyClock);
      const dep = arr + tl;
      if (dep > dong || dep > dayEndMin) {
        warnings.push(`${dd.TenDDDV}: sát/vượt giờ đóng cửa (${dd.GioDong}).`);
      }
      totalKm += distLeg;
      st.NgayThamQuan = addDaysIso(header.NgayBD, d);
      st.ThuTu = seq++;
      st.GioDen = minToTime(arr);
      ordered.push(st);
      linePts.push(`${roundN(dd.KinhDo, 4)} ${roundN(dd.ViDo, 4)}`);
      curClock = dep;
      curLatF = dd.ViDo;
      curLngF = dd.KinhDo;
    }
    totalKm += kcDuong(curLatF, curLngF, startLat, startLng);
    linePts.push(`${roundN(startLng, 4)} ${roundN(startLat, 4)}`);
  }

  const enriched = enrichItineraryStops(ordered, destById, partnerById);
  const quangDuong = roundN(totalKm, 2);
  const shapeLt = `LINESTRING(${linePts.join(", ")})`;
  const tongChiPhi = enriched.reduce((s, x) => s + (x.TongThanhTien || 0), 0);
  const maxBudget = toNum(opts.maxBudget, 0);
  if (maxBudget > 0 && tongChiPhi > maxBudget) {
    warnings.push(`Tổng chi phí (${formatMoney(tongChiPhi)}đ) vượt trần ngân sách (${formatMoney(maxBudget)}đ).`);
  }
  const savedKm = roundN(Math.max(0, baselineKm - quangDuong), 2);
  const warnMsg = warnings.length ? `\nLưu ý: ${warnings.join(" | ")}` : "";
  const modeLabel = opts.transportMode === "motorbike" ? "Xe máy" : opts.transportMode === "taxi" ? "Taxi" : opts.transportMode === "walk" ? "Đi bộ" : "Ô tô";
  return {
    message: `Đã tối ưu ALNS + Simulated Annealing (${enriched.length} điểm / ${nDays} ngày • ${modeLabel}). Tổng quãng đường: ${quangDuong} km${savedKm > 0 ? ` (giảm thêm ${savedKm} km so với sơ đồ gốc)` : ""}.${warnMsg}`,
    algorithm: "ALNS + Regret-2 + Simulated Annealing (VRPTW)",
    transportMode: opts.transportMode || "car",
    pacing: opts.pacing || "balanced",
    savedKm,
    QuangDuong: quangDuong,
    ShapeLT: shapeLt,
    warnings,
    items: enriched,
  };
}

export function autoPickSmartStops(header, rawStops, destById, partnerById, destinations, opts = {}) {
  const nDays = diffDaysInclusive(header.NgayBD, header.NgayKT);
  const rawTotal = opts.tongSoDiem !== undefined && opts.tongSoDiem !== null ? parseInt(opts.tongSoDiem, 10) : 0;
  let desired;
  if (Number.isFinite(rawTotal) && rawTotal > 0) {
    desired = Math.min(destinations.length, Math.max(1, rawTotal));
  } else {
    const soDiemNgay = Math.max(1, Math.min(6, parseInt(opts.soDiemNgay ?? 3, 10) || 3));
    desired = Math.min(destinations.length, Math.max(2, soDiemNgay * nDays));
  }
  const tickets = Math.max(1, parseInt(opts.soLuongVe ?? 1, 10) || 1);
  const minBudget = toNum(opts.minBudget, 0);
  const maxBudget = toNum(opts.maxBudget, 0);
  const excludedCats = new Set(Array.isArray(opts.excludedCategories) ? opts.excludedCategories.map(String) : []);
  const excludedIds = new Set(Array.isArray(opts.excludedIds) ? opts.excludedIds.map(String) : []);
  const pinnedIds = Array.isArray(opts.pinnedIds)
    ? opts.pinnedIds.map(String).filter((id) => destById[id] && !excludedIds.has(id))
    : [];
  const wantedCatList = Array.isArray(opts.categories) && opts.categories.length
    ? opts.categories.map((x) => String(x).trim()).filter((c) => c && !excludedCats.has(c))
    : opts.MaLoaiDDDV && !excludedCats.has(String(opts.MaLoaiDDDV).trim())
      ? [String(opts.MaLoaiDDDV).trim()]
      : [];
  const cats = wantedCatList.length ? new Set(wantedCatList) : null;
  const avoidOutdoor = Boolean(opts.avoidOutdoor);
  const noServices = Boolean(opts.noServices);
  const wantedServiceTypes = noServices ? [] : (Array.isArray(opts.wantedServiceTypes) ? opts.wantedServiceTypes.map(String) : []);
  const excludedServiceTypes = Array.isArray(opts.excludedServiceTypes) ? opts.excludedServiceTypes.map(String) : [];
  const kwText = String(opts.preferenceText || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .toLowerCase();

  const existing = rawStops.map((x) => ({ ...x })).filter((x) => destById[x.MaDDDV] && !excludedIds.has(x.MaDDDV));
  const usedIds = new Set(existing.map((x) => x.MaDDDV));
  let curSpend = existing.reduce((s, x) => {
    const tCost = toNum(destById[x.MaDDDV]?.GiaVe, 0) * Math.max(1, parseInt(x.SoLuongVeDDDV, 10) || tickets);
    const dCost = (Array.isArray(x.dvDiKems) ? x.dvDiKems : []).reduce((a, dv) => a + toNum(partnerById[dv.MaDVDK]?.ChiPhi, 0) * Math.max(1, parseInt(dv.SoLuongDVDK, 10) || 1), 0);
    return s + tCost + dCost;
  }, 0);
  const catCounts = new Map();
  existing.forEach((x) => {
    const c = destById[x.MaDDDV]?.MaLoaiDDDV || "";
    catCounts.set(c, (catCounts.get(c) || 0) + 1);
  });

  // 1. Honor pinned destinations explicitly named by the user first
  const extra = [];
  for (const pid of pinnedIds) {
    if (usedIds.has(pid)) continue;
    const d = destById[pid];
    const stopCost = toNum(d?.GiaVe, 0) * tickets;
    if (maxBudget > 0 && curSpend + stopCost > maxBudget && (existing.length + extra.length) >= 2) continue;
    usedIds.add(pid);
    curSpend += stopCost;
    catCounts.set(d.MaLoaiDDDV || "", (catCounts.get(d.MaLoaiDDDV || "") || 0) + 1);
    extra.push({ MaDDDV: pid, SoLuongVeDDDV: tickets, dvDiKems: [] });
  }

  // 2. Build exclusion-safe candidate pool (multi-category prioritized, then general fallback)
  const baseEligible = destinations.filter((d) => {
    if (usedIds.has(d.MaDDDV) || excludedIds.has(d.MaDDDV) || excludedCats.has(d.MaLoaiDDDV)) return false;
    if (avoidOutdoor) {
      const dom = classifyDestDomain(d);
      if (dom.isOutdoorSea && !dom.isIndoorCapable) return false;
    }
    return true;
  });
  const matchedPool = cats ? baseEligible.filter((d) => cats.has(d.MaLoaiDDDV)) : baseEligible;
  const fallbackPool = cats ? baseEligible.filter((d) => !cats.has(d.MaLoaiDDDV)) : [];
  // Always allow fallback pool to fill up to the requested total (10 points), while giving matched categories priority
  const remainingPool = cats ? [...matchedPool, ...fallbackPool] : [...matchedPool];

  while (existing.length + extra.length < desired && remainingPool.length) {
    const refPoints = [...existing, ...extra].map((x) => destById[x.MaDDDV]).filter(Boolean);
    const cenLat = refPoints.length ? refPoints.reduce((a, b) => a + toNum(b.ViDo, 12.2451), 0) / refPoints.length : 12.2451;
    const cenLng = refPoints.length ? refPoints.reduce((a, b) => a + toNum(b.KinhDo, 109.1943), 0) / refPoints.length : 109.1943;
    const remainingMatched = cats ? remainingPool.filter((d) => cats.has(d.MaLoaiDDDV)).length : 0;
    const mustPickMatched = cats && remainingMatched > 0;

    let bestIdx = -1;
    let bestUtil = -Infinity;
    for (let i = 0; i < remainingPool.length; i++) {
      const d = remainingPool[i];
      if (mustPickMatched && cats && !cats.has(d.MaLoaiDDDV)) continue;
      const stopCost = toNum(d.GiaVe, 0) * tickets;
      if (maxBudget > 0 && curSpend + stopCost > maxBudget && (existing.length + extra.length) >= Math.min(2, desired)) {
        continue;
      }
      const distCen = haversineKm(cenLat, cenLng, toNum(d.ViDo, 12.2451), toNum(d.KinhDo, 109.1943));
      const cCount = catCounts.get(d.MaLoaiDDDV || "") || 0;
      const missingWantedBonus = (cats && cats.has(d.MaLoaiDDDV) && cCount === 0) ? 6.0 : 0;
      const catPriority = (cats && cats.has(d.MaLoaiDDDV)) ? 8.0 : 0;
      const divBonus = (1 / (1 + cCount)) * (cats && cats.has(d.MaLoaiDDDV) ? 3.2 : 2.0);
      const normName = `${d.TenDDDV || ""} ${d.TenLoaiDDDV || ""}`.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").toLowerCase();
      const kwBonus = kwText && kwText.split(/\s+/).some((w) => w.length >= 3 && normName.includes(w)) ? 2.2 : 0;
      let budgetScore = 0.4;
      if (minBudget > 0 && curSpend < minBudget * 0.7 && stopCost > 0) {
        budgetScore = 1.3;
      } else if (maxBudget > 0) {
        budgetScore = Math.max(0, 1.5 - stopCost / Math.max(100000, maxBudget));
      }
      const util = catPriority + missingWantedBonus + divBonus + kwBonus + budgetScore + 1.4 / (1 + distCen * 0.25);
      if (util > bestUtil) {
        bestUtil = util;
        bestIdx = i;
      }
    }
    if (bestIdx < 0) {
      // Budget blocked matched items: allow budget-feasible fallback or cheapest remaining
      if (mustPickMatched) {
        for (let i = 0; i < remainingPool.length; i++) {
          const d = remainingPool[i];
          const stopCost = toNum(d.GiaVe, 0) * tickets;
          if (cats && cats.has(d.MaLoaiDDDV) && (maxBudget <= 0 || curSpend + stopCost <= maxBudget)) {
            bestIdx = i;
            break;
          }
        }
      }
      if (bestIdx < 0) break;
    }
    const picked = remainingPool.splice(bestIdx, 1)[0];
    curSpend += toNum(picked.GiaVe, 0) * tickets;
    catCounts.set(picked.MaLoaiDDDV || "", (catCounts.get(picked.MaLoaiDDDV || "") || 0) + 1);
    extra.push({ MaDDDV: picked.MaDDDV, SoLuongVeDDDV: tickets, dvDiKems: [] });
  }

  // 3. Smart Accompanying Services (DVDiKem) Knapsack — skipped completely when noServices ("không dịch vụ đi kèm")
  const combined = [...existing, ...extra];
  const partnersList = Object.values(partnerById || {});
  if (!noServices && combined.length && partnersList.length) {
    const usedDvIds = new Set();
    for (const st of combined) {
      if (Array.isArray(st.dvDiKems)) st.dvDiKems.forEach((x) => usedDvIds.add(x.MaDVDK));
    }
    const normStr = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").toLowerCase();
    const exclSvNorm = excludedServiceTypes.map((x) => normStr(x)).filter(Boolean);

    // Score (stop, partner) pairs
    const tryAttachService = (matchFn) => {
      let bestPair = null;
      let bestSc = -Infinity;
      for (const st of combined) {
        const dd = destById[st.MaDDDV];
        if (!dd) continue;
        const stDv = Array.isArray(st.dvDiKems) ? st.dvDiKems : (st.dvDiKems = []);
        if (stDv.length >= 2) continue;
        for (const p of partnersList) {
          if (usedDvIds.has(p.MaDVDK)) continue;
          const ptAll = normStr(`${p.TenLoaiDVDK || ""} ${p.TenDVDK || ""}`);
          if (exclSvNorm.some((ex) => ptAll.includes(ex))) continue;
          const cost = toNum(p.ChiPhi, 0);
          if (cost <= 0) continue;
          if (maxBudget > 0 && curSpend + cost > maxBudget) continue;
          const sc = matchFn(st, dd, p, cost);
          if (sc > bestSc) {
            bestSc = sc;
            bestPair = { st, p, cost };
          }
        }
      }
      if (bestPair && bestSc > 0) {
        const stDv = bestPair.st.dvDiKems || (bestPair.st.dvDiKems = []);
        stDv.push({ MaDVDK: bestPair.p.MaDVDK, SoLuongDVDK: 1 });
        usedDvIds.add(bestPair.p.MaDVDK);
        curSpend += bestPair.cost;
        return true;
      }
      return false;
    };

    // Pass 3a: Explicitly requested services ("thuê xe", "cano", "đặt bàn", "spa", "hdv")
    for (const wType of wantedServiceTypes) {
      const wn = normStr(wType);
      tryAttachService((st, dd, p) => {
        const pt = normStr(`${p.TenLoaiDVDK || ""} ${p.TenDVDK || ""}`);
        if (!pt.includes(wn) && !wn.split(/\s+/).every((k) => pt.includes(k))) return -1;
        return (p.MaXP && p.MaXP === dd.MaXP ? 10 : 5) - toNum(p.ChiPhi, 0) / 1000000;
      });
    }

    // Pass 3b: Fill up toward minBudget (without exceeding maxBudget!) when user gave a budget range ("từ 1,5tr đến 2tr")
    if (minBudget > 0) {
      let guard = 0;
      while (curSpend < minBudget && guard < 8) {
        guard++;
        const gap = (maxBudget > 0 ? maxBudget : minBudget) - curSpend;
        const added = tryAttachService((st, dd, p, cost) => {
          if (maxBudget > 0 && curSpend + cost > maxBudget) return -1;
          const sameWard = p.MaXP && p.MaXP === dd.MaXP ? 4 : 0;
          const lt = normStr(p.TenLoaiDVDK || "");
          let catFit = 1;
          if (dd.MaLoaiDDDV === "AT" && lt.includes("nha hang")) catFit = 5;
          else if (dd.MaLoaiDDDV === "BD" && (lt.includes("tour") || lt.includes("cano"))) catFit = 5;
          else if (dd.MaLoaiDDDV === "TB" && lt.includes("spa")) catFit = 5;
          else if (lt.includes("xe") || lt.includes("huong dan")) catFit = 3;
          const closeness = cost <= gap ? 4 - Math.abs((minBudget - curSpend) - cost) / Math.max(200000, minBudget) : 0.1;
          return sameWard + catFit + Math.max(0.2, closeness);
        });
        if (!added) break;
      }
    }
  }

  let effectiveHeader = { ...header };
  let autoComputedDays = null;
  if (opts.autoDays && combined.length) {
    autoComputedDays = estimateAutoDays(combined, destById, opts);
    effectiveHeader.NgayKT = addDaysIso(effectiveHeader.NgayBD, autoComputedDays - 1);
  }
  const res = optimizeDraftItinerary(effectiveHeader, combined, destById, partnerById, opts);
  const finalDays = autoComputedDays || diffDaysInclusive(effectiveHeader.NgayBD, effectiveHeader.NgayKT);
  res.added = extra.length;
  res.NgayBD = effectiveHeader.NgayBD;
  res.NgayKT = effectiveHeader.NgayKT;
  res.SoNgay = finalDays;
  res.soNgay = finalDays;
  res.autoDays = Boolean(opts.autoDays);
  const dayMap = {};
  for (const it of (res.items || [])) {
    const dKey = it.NgayThamQuan || "unscheduled";
    dayMap[dKey] = (dayMap[dKey] || 0) + 1;
  }
  res.dayDistribution = dayMap;
  const daySummary = Object.entries(dayMap).sort(([a],[b]) => a.localeCompare(b)).map(([k, v]) => `${k}: ${v} điểm`).join(" • ");
  if (extra.length > 0) {
    res.message = `Đã gợi ý thêm ${extra.length} điểm đến (tổng ${combined.length} điểm, phân bổ cho ${finalDays} ngày${daySummary ? `: ${daySummary}` : ""}). ${res.message}`;
  } else if (combined.length > 0) {
    res.message = `Lịch trình đã có đủ ${combined.length} điểm đến và đã phân bổ cho ${finalDays} ngày${daySummary ? ` (${daySummary})` : ""}. ${res.message}`;
  }
  return res;
}

export function analyzeCongestionAndCombos(allItins = [], allStops = [], ds = {}, targetCustomer = null) {
  const ddMap = Object.fromEntries((ds.destinations || []).map((d) => [d.MaDDDV, d]));
  const slotHist = new Map(); // key: MaDDDV::HH -> { maDDDV, tenDDDV, hour, tours: Set, tickets: num }

  for (const st of allStops) {
    const d = ddMap[st.MaDDDV];
    if (!d || !st.GioDen) continue;
    const hour = Math.floor(timeToMin(st.GioDen, 480) / 60);
    const key = `${st.MaDDDV}::${hour}`;
    if (!slotHist.has(key)) {
      slotHist.set(key, {
        MaDDDV: st.MaDDDV,
        TenDDDV: d.TenDDDV,
        GioMo: d.GioMo || "06:00",
        GioDong: d.GioDong || "22:00",
        hour,
        hourWindow: `${String(hour).padStart(2, "0")}:00–${String(hour + 1).padStart(2, "0")}:00`,
        tours: new Set(),
        tickets: 0,
      });
    }
    const bucket = slotHist.get(key);
    if (st.MaLT) bucket.tours.add(st.MaLT);
    bucket.tickets += Math.max(1, parseInt(st.SoLuongVeDDDV, 10) || 1);
  }

  const hotspots = [];
  for (const b of slotHist.values()) {
    const tourCount = b.tours.size;
    if (tourCount >= 2 || b.tickets >= 4) {
      const moH = Math.floor(timeToMin(b.GioMo, 360) / 60);
      const dongH = Math.max(moH + 1, Math.floor(timeToMin(b.GioDong, 1320) / 60) - 1);
      let altHour = b.hour;
      let minLoad = Infinity;
      for (let h = moH; h <= dongH; h++) {
        if (h === b.hour) continue;
        const load = slotHist.get(`${b.MaDDDV}::${h}`)?.tickets || 0;
        if (load < minLoad) {
          minLoad = load;
          altHour = h;
        }
      }
      hotspots.push({
        MaDDDV: b.MaDDDV,
        TenDDDV: b.TenDDDV,
        hourWindow: b.hourWindow,
        tourCount,
        tickets: b.tickets,
        severity: tourCount >= 3 || b.tickets >= 6 ? "Cao" : "Trung bình",
        suggestedShift: `${String(altHour).padStart(2, "0")}:00–${String(altHour + 1).padStart(2, "0")}:00`,
      });
    }
  }
  hotspots.sort((a, b) => (b.tickets + b.tourCount * 2) - (a.tickets + a.tourCount * 2));

  // Personalized Customer Tier Combo Ranking
  const maLoaiKH = targetCustomer?.MaLoaiKH || "";
  const isVipOrIntl = /VIP|VANG|BAC|HQ|HAN|LKH0[2-4]/i.test(`${maLoaiKH} ${targetCustomer?.TenLoaiKH || ""} ${targetCustomer?.DiaChi || ""}`);
  const combos = (ds.partners || []).map((p) => {
    const txt = `${p.TenDVDK || ""} ${p.TenLoaiDVDK || ""}`.toLowerCase();
    let score = 50;
    let reason = "Phổ biến tại Nha Trang";
    if (isVipOrIntl && /(xe|rieng|huong dan|tam bun|spa|du thuyen|tau)/.test(txt)) {
      score += 32;
      reason = `Phù hợp hạng ${targetCustomer?.TenLoaiKH || "Thành viên ưu tiên"}`;
    } else if (!isVipOrIntl && toNum(p.ChiPhi, 0) <= 350000) {
      score += 24;
      reason = "Combo tiết kiệm chi phí tốt nhất";
    }
    return {
      MaDVDK: p.MaDVDK,
      TenDVDK: p.TenDVDK,
      TenLoaiDVDK: p.TenLoaiDVDK,
      TenXP: p.TenXP,
      ChiPhi: toNum(p.ChiPhi, 0),
      affinityScore: score,
      reason,
    };
  }).sort((a, b) => b.affinityScore - a.affinityScore).slice(0, 6);

  return { hotspots: hotspots.slice(0, 8), combos, totalAnalyzedItins: allItins.length };
}
