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

export function shortestPath(lat1, lng1, lat2, lng2) {
  const straight = haversineKm(lat1, lng1, lat2, lng2);
  if (straight < 0.03) {
    return { km: roundN(straight, 2), pts: [[lat1, lng1], [lat2, lng2]], streets: ["Nội bộ khu vực"], kind: "road" };
  }
  const s = nearestNode(lat1, lng1);
  const e = nearestNode(lat2, lng2);
  if (!s || !e || s.snapKm > 25 || e.snapKm > 25) {
    return {
      km: roundN(straight * 1.25, 2),
      pts: [[lat1, lng1], [lat2, lng2]],
      streets: ["Tuyến đường Nha Trang"],
      kind: "road",
    };
  }
  if (s.id === e.id) {
    return {
      km: roundN(straight * 1.15, 2),
      pts: [[lat1, lng1], [lat2, lng2]],
      streets: [s.node.name],
      kind: s.node.kind === "island" ? "sea" : "road",
    };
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
    return { km: roundN(straight * 1.3, 2), pts: [[lat1, lng1], [lat2, lng2]], streets: ["Đường liên khu vực"], kind: "road" };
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
  return {
    km: roundN(km, 2),
    pts,
    streets: streets.length ? streets : ["Đường Nha Trang"],
    kind: hasCable ? "cable" : hasSea ? "sea" : "road",
  };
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
  const remaining = [...stops];
  const dayBuckets = Array.from({ length: nDays }, () => []);
  const targetPerDay = Math.max(1, Math.ceil(remaining.length / nDays));

  let curLat = startLat;
  let curLng = startLng;
  for (let d = 0; d < nDays && remaining.length; d++) {
    let clock = 8 * 60;
    const cap = d === nDays - 1 ? remaining.length : Math.min(targetPerDay, remaining.length);
    for (let k = 0; k < cap && remaining.length; k++) {
      let bestIdx = 0;
      let bestScore = Infinity;
      for (let i = 0; i < remaining.length; i++) {
        const dd = destById[remaining[i].MaDDDV];
        const dist = kcDuong(curLat, curLng, dd.ViDo, dd.KinhDo);
        const travelMin = Math.round((dist / 28.0) * 60);
        const mo = timeToMin(dd.GioMo, 360);
        const dong = timeToMin(dd.GioDong, 1320);
        const arr = Math.max(mo, clock + travelMin);
        const pen = arr + dd.ThoiLuongThamQuan > dong ? 100 : 0;
        if (dist + pen < bestScore) {
          bestScore = dist + pen;
          bestIdx = i;
        }
      }
      const chosen = remaining.splice(bestIdx, 1)[0];
      const dd = destById[chosen.MaDDDV];
      const travelMin = Math.max(5, Math.round((kcDuong(curLat, curLng, dd.ViDo, dd.KinhDo) / 28.0) * 60));
      const mo = timeToMin(dd.GioMo, 360);
      const dong = timeToMin(dd.GioDong, 1320);
      const arr = Math.min(dong - 15, Math.max(mo, clock + travelMin));
      chosen.NgayThamQuan = addDaysIso(header.NgayBD, d);
      chosen.GioDen = minToTime(Math.max(mo, arr));
      clock = timeToMin(chosen.GioDen) + dd.ThoiLuongThamQuan;
      curLat = dd.ViDo;
      curLng = dd.KinhDo;
      dayBuckets[d].push(chosen);
    }
  }

  // 2-opt refinement within each day
  for (let d = 0; d < nDays; d++) {
    const b = dayBuckets[d];
    if (b.length >= 3) {
      let improved = true;
      while (improved) {
        improved = false;
        for (let i = 0; i < b.length - 1; i++) {
          for (let j = i + 1; j < b.length; j++) {
            const pA = i === 0 ? [startLat, startLng] : [destById[b[i - 1].MaDDDV].ViDo, destById[b[i - 1].MaDDDV].KinhDo];
            const a = destById[b[i].MaDDDV];
            const c = destById[b[j].MaDDDV];
            const dAfter = j + 1 < b.length ? [destById[b[j + 1].MaDDDV].ViDo, destById[b[j + 1].MaDDDV].KinhDo] : null;
            const curCost = kcDuong(pA[0], pA[1], a.ViDo, a.KinhDo) + (dAfter ? kcDuong(c.ViDo, c.KinhDo, dAfter[0], dAfter[1]) : 0);
            const newCost = kcDuong(pA[0], pA[1], c.ViDo, c.KinhDo) + (dAfter ? kcDuong(a.ViDo, a.KinhDo, dAfter[0], dAfter[1]) : 0);
            if (newCost + 0.05 < curCost) {
              const rev = b.slice(i, j + 1).reverse();
              b.splice(i, j - i + 1, ...rev);
              improved = true;
            }
          }
        }
      }
    }
  }

  const ordered = dayBuckets.flat();
  let seq = 1;
  let totalKm = 0;
  let pLat = startLat;
  let pLng = startLng;
  const linePts = [`${roundN(startLng, 4)} ${roundN(startLat, 4)}`];
  let prevDay = "";
  let clock = 8 * 60;
  for (const st of ordered) {
    const dd = destById[st.MaDDDV];
    if (st.NgayThamQuan !== prevDay) {
      prevDay = st.NgayThamQuan;
      clock = 8 * 60;
    }
    const seg = kcDuong(pLat, pLng, dd.ViDo, dd.KinhDo);
    totalKm += seg;
    const travelMin = Math.max(5, Math.round((seg / 28.0) * 60));
    const mo = timeToMin(dd.GioMo, 360);
    const dong = timeToMin(dd.GioDong, 1320);
    const arr = Math.min(Math.max(mo, dong - 10), Math.max(mo, clock + travelMin));
    st.ThuTu = seq++;
    st.GioDen = minToTime(arr);
    clock = arr + dd.ThoiLuongThamQuan;
    pLat = dd.ViDo;
    pLng = dd.KinhDo;
    linePts.push(`${roundN(dd.KinhDo, 4)} ${roundN(dd.ViDo, 4)}`);
  }

  const enriched = enrichItineraryStops(ordered, destById, partnerById);
  const quangDuong = roundN(totalKm, 2);
  const shapeLt = `LINESTRING(${linePts.join(", ")})`;
  return {
    message: `Đã tối ưu hóa ${enriched.length} điểm đến (${nDays} ngày). Tổng quãng đường tối ưu: ${quangDuong} km.`,
    QuangDuong: quangDuong,
    ShapeLT: shapeLt,
    items: enriched,
  };
}
