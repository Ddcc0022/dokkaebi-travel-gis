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
  if (stop.MaDVDK) {
    const qtyDv = parseInt(stop.SoLuongDVDK, 10) || 0;
    ghiChu += ` | DV: ${stop.TenDVDK || stop.MaDVDK} x${qtyDv}`;
  }
  return { trangThai, ghiChu };
}

export function summarizeItineraryCosts(stops, destById, partnerById) {
  let tongVe = 0;
  let tongDv = 0;
  let tongTg = 0;
  for (const raw of stops) {
    const d = destById[raw.MaDDDV] || {};
    const dv = raw.MaDVDK ? partnerById[raw.MaDVDK] || null : null;
    const soVe = Math.max(1, parseInt(raw.SoLuongVeDDDV, 10) || 1);
    const giaVe = toNum(d.GiaVe, 0);
    tongVe += roundN(soVe * giaVe, 0);
    if (dv) {
      const qtyDv = Math.max(1, parseInt(raw.SoLuongDVDK, 10) || 1);
      tongDv += roundN(qtyDv * toNum(dv.ChiPhi, 0), 0);
    }
    tongTg += toNum(d.ThoiLuongThamQuan, 60);
  }
  return { tongVe, tongDv, tongTg, count: stops.length };
}

export function enrichItineraryStops(stops, destById, partnerById) {
  const sorted = [...stops].sort((a, b) => (toNum(a.ThuTu, 9999) - toNum(b.ThuTu, 9999)) || String(a.MaDDDV).localeCompare(String(b.MaDDDV)));
  let prevLat = 12.2451;
  let prevLng = 109.1943;
  return sorted.map((raw) => {
    const d = destById[raw.MaDDDV] || {};
    const dv = raw.MaDVDK ? partnerById[raw.MaDVDK] || {} : null;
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
    const donGiaDv = dv ? toNum(dv.ChiPhi, 0) : 0;
    const soLuongDv = raw.MaDVDK ? Math.max(1, parseInt(raw.SoLuongDVDK, 10) || 1) : null;
    const thanhTienDv = dv && soLuongDv ? roundN(soLuongDv * donGiaDv, 0) : 0;
    const tongThanhTien = thanhTienVe + thanhTienDv;

    const calc = computeCalculatedStatusAndNote({
      GioDen: gioDen,
      NgayThamQuan: raw.NgayThamQuan,
      SoLuongVeDDDV: soVe,
      GiaVe: giaVe,
      MaDVDK: raw.MaDVDK || null,
      TenDVDK: dv ? dv.TenDVDK : "",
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
      MaDVDK: raw.MaDVDK || null,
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
      TenDVDK: dv ? dv.TenDVDK : "",
      TenLoaiDVDK: dv ? dv.TenLoaiDVDK : "",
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

function simulateDay(orderedStops, destById, startLat, startLng, startClock = 480) {
  let clock = startClock;
  let curLat = startLat;
  let curLng = startLng;
  let totalKm = 0;
  let violations = 0;
  let overshootMin = 0;
  const schedule = [];

  for (const st of orderedStops) {
    const dd = destById[st.MaDDDV];
    const dist = kcDuong(curLat, curLng, dd.ViDo, dd.KinhDo);
    totalKm += dist;
    const travelMin = Math.max(5, Math.round((dist / 28.0) * 60));
    const mo = timeToMin(dd.GioMo, 360);
    let dong = timeToMin(dd.GioDong, 1320);
    if (dong <= mo) dong = 1439;
    const tl = Math.max(15, toNum(dd.ThoiLuongThamQuan, 60));

    let arr = Math.max(mo, clock + travelMin);
    const dep = arr + tl;
    if (dep > dong || dep > 1320) {
      violations += 1;
      overshootMin += Math.max(0, dep - Math.min(dong, 1320));
    }
    schedule.push({ st, dd, arr, dep, mo, dong, tl, segKm: dist });
    clock = dep;
    curLat = dd.ViDo;
    curLng = dd.KinhDo;
  }
  totalKm += kcDuong(curLat, curLng, startLat, startLng);
  return { totalKm: roundN(totalKm, 2), violations, overshootMin, schedule };
}

export function optimizeDraftItinerary(header, rawStops, destById, partnerById) {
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
  const dayStartMin = 480; // 08:00
  const dayEndMin = 1320; // 22:00
  const remaining = [...stops];
  const dayBuckets = Array.from({ length: nDays }, () => []);
  const warnings = [];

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
        const travelMin = Math.max(5, Math.round((dist / 28.0) * 60));
        const mo = timeToMin(dd.GioMo, 360);
        let dong = timeToMin(dd.GioDong, 1320);
        if (dong <= mo) dong = 1439;
        const tl = Math.max(15, toNum(dd.ThoiLuongThamQuan, 60));
        const arr = Math.max(mo, clock + travelMin);
        const dep = arr + tl;

        const waitMin = Math.max(0, arr - (clock + travelMin));
        const slackToClose = Math.max(0, dong - dep);
        const score = dist * 1.5 + waitMin * 0.8 + slackToClose * 0.08;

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
        const travelMin = Math.max(5, Math.round((dist / 28.0) * 60));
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
        // Advance to next day so closing times are strictly respected
        break;
      } else {
        // Last day overflow: place remaining stop and record clear warning
        const chosen = remaining.splice(fallbackIdx, 1)[0];
        const dd = destById[chosen.MaDDDV];
        const dist = kcDuong(curLat, curLng, dd.ViDo, dd.KinhDo);
        const travelMin = Math.max(5, Math.round((dist / 28.0) * 60));
        const mo = timeToMin(dd.GioMo, 360);
        let dong = timeToMin(dd.GioDong, 1320);
        if (dong <= mo) dong = 1439;
        const tl = Math.max(15, toNum(dd.ThoiLuongThamQuan, 60));
        const arr = Math.min(Math.max(mo, dong - tl), Math.max(mo, clock + travelMin));
        chosen.NgayThamQuan = addDaysIso(header.NgayBD, d);
        chosen.GioDen = minToTime(arr);
        warnings.push(`${dd.TenDDDV}: vượt sức chứa/giờ đóng cửa (${dd.GioDong}) trong ngày cuối.`);
        clock = Math.max(clock, arr + tl);
        curLat = dd.ViDo;
        curLng = dd.KinhDo;
        dayBuckets[d].push(chosen);
      }
    }
  }

  // Time-window-preserving 2-opt refinement within each day
  for (let d = 0; d < nDays; d++) {
    const b = dayBuckets[d];
    if (b.length >= 3) {
      let curSim = simulateDay(b, destById, startLat, startLng, dayStartMin);
      let improved = true;
      while (improved) {
        improved = false;
        for (let i = 0; i < b.length - 1; i++) {
          for (let j = i + 1; j < b.length; j++) {
            const candidate = [...b.slice(0, i), ...b.slice(i, j + 1).reverse(), ...b.slice(j + 1)];
            const simNew = simulateDay(candidate, destById, startLat, startLng, dayStartMin);
            const safer = simNew.violations < curSim.violations ||
              (simNew.violations === curSim.violations && simNew.overshootMin < curSim.overshootMin);
            const shorterSafe = simNew.violations <= curSim.violations &&
              simNew.overshootMin <= curSim.overshootMin &&
              simNew.totalKm + 0.05 < curSim.totalKm;
            if (safer || shorterSafe) {
              b.splice(0, b.length, ...candidate);
              curSim = simNew;
              improved = true;
            }
          }
        }
      }
    }
  }

  const ordered = [];
  let seq = 1;
  let totalKm = 0;
  const linePts = [`${roundN(startLng, 4)} ${roundN(startLat, 4)}`];

  for (let d = 0; d < nDays; d++) {
    const b = dayBuckets[d];
    if (!b.length) continue;
    const sim = simulateDay(b, destById, startLat, startLng, dayStartMin);
    totalKm += sim.totalKm;
    for (const item of sim.schedule) {
      const { st, dd, arr, mo, dong, tl } = item;
      const safeArr = arr + tl <= dong ? arr : Math.min(Math.max(mo, dong - tl), arr);
      st.NgayThamQuan = addDaysIso(header.NgayBD, d);
      st.ThuTu = seq++;
      st.GioDen = minToTime(safeArr);
      ordered.push(st);
      linePts.push(`${roundN(dd.KinhDo, 4)} ${roundN(dd.ViDo, 4)}`);
    }
    linePts.push(`${roundN(startLng, 4)} ${roundN(startLat, 4)}`);
  }

  const enriched = enrichItineraryStops(ordered, destById, partnerById);
  const quangDuong = roundN(totalKm, 2);
  const shapeLt = `LINESTRING(${linePts.join(", ")})`;
  const warnMsg = warnings.length ? `\nLưu ý: ${warnings.join(" | ")}` : "";
  return {
    message: `Đã tối ưu hóa ${enriched.length} điểm đến (${nDays} ngày), tính theo giờ mở/đóng cửa. Tổng quãng đường tối ưu: ${quangDuong} km.${warnMsg}`,
    QuangDuong: quangDuong,
    ShapeLT: shapeLt,
    warnings,
    items: enriched,
  };
}
