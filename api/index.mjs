import { ApiError, createRequestScopedDb, generateNextCode, getDb } from "./_db.mjs";
import {
  buildGisExport,
  computePolygonCentroid,
  formatPointWkt,
  gisBuffer,
  gisLocate,
  gisMeasure,
  gisWard,
  haversineKm,
  isValidNhaTrangCoord,
  loadGisDataset,
  parsePolygonRing,
  parseWktLineString,
  roundN,
  toNum,
  tryParsePointWkt,
} from "./_gis_engine.mjs";
import {
  analyzeCongestionAndCombos,
  appendRoutedLeg,
  autoPickSmartStops,
  classifyDestDomain,
  diffDaysInclusive,
  enrichItineraryStops,
  formatMoney,
  kcDuong,
  minToTime,
  optimizeDraftItinerary,
  shortestPath,
  timeToMin,
} from "./_algorithms.mjs";
import * as svc from "./_service.mjs";
import { getGeminiStatus, runHybridGeminiAssist } from "./_gemini.mjs";
import {
  createDatabaseBackup,
  deleteDatabaseBackup,
  exportDatabaseBackup,
  listDatabaseBackups,
  restoreDatabaseBackup,
} from "./_backup.mjs";

const WEATHER_CACHE = new Map();
async function fetchNhaTrangWeather(fromIso, toIso) {
  const from = String(fromIso || new Date().toISOString().slice(0, 10)).slice(0, 10);
  const to = String(toIso || from).slice(0, 10);
  const cacheKey = `${from}..${to}`;
  const hit = WEATHER_CACHE.get(cacheKey);
  if (hit && Date.now() - hit.ts < 1800000) return hit.data;

  const daysMap = {};
  let source = "open-meteo";
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 3500);
    const url = "https://api.open-meteo.com/v1/forecast?latitude=12.2451&longitude=109.1943&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,wind_speed_10m_max&forecast_days=14&timezone=Asia%2FBangkok";
    const resp = await fetch(url, { signal: ctrl.signal });
    clearTimeout(t);
    if (resp.ok) {
      const j = await resp.json();
      const d = j.daily || {};
      (d.time || []).forEach((dt, i) => {
        const rainProb = toNum(d.precipitation_probability_max?.[i], 20);
        const wind = toNum(d.wind_speed_10m_max?.[i], 14);
        const wmo = parseInt(d.weather_code?.[i] ?? 2, 10);
        const rainRisk = Math.min(100, Math.round(Math.max(rainProb, wmo >= 61 ? 75 : wmo >= 51 ? 55 : 0, wind > 30 ? 68 : 0)));
        daysMap[dt] = {
          date: dt,
          wmo,
          tempMin: toNum(d.temperature_2m_min?.[i], 24),
          tempMax: toNum(d.temperature_2m_max?.[i], 31),
          rainProb,
          windKmh: wind,
          rainRisk,
          advisory: rainRisk >= 60 ? "Biển động / Mưa lớn: ưu tiên điểm trong nhà" : rainRisk >= 40 ? "Có thể có mưa nhẹ" : "Nắng đẹp, thuận lợi biển đảo",
        };
      });
    } else {
      source = "climatology";
    }
  } catch {
    source = "climatology";
  }

  // Fill any requested date range missing from live forecast with Nha Trang climatology model
  const nDays = Math.min(14, diffDaysInclusive(from, to));
  for (let i = 0; i < nDays; i++) {
    const dt = new Date(`${from}T00:00:00Z`);
    dt.setUTCDate(dt.getUTCDate() + i);
    const iso = dt.toISOString().slice(0, 10);
    if (daysMap[iso]) continue;
    const m = parseInt(iso.slice(5, 7), 10) || 6;
    const rainySeason = m >= 9 && m <= 12;
    const rainProb = rainySeason ? 42 : 15;
    const windKmh = rainySeason ? 21 : 13;
    daysMap[iso] = {
      date: iso,
      wmo: rainySeason ? 3 : 1,
      tempMin: rainySeason ? 23 : 26,
      tempMax: rainySeason ? 29 : 33,
      rainProb,
      windKmh,
      rainRisk: rainySeason ? 42 : 15,
      advisory: rainySeason ? "Mùa mưa nhẹ ven biển: kiểm tra trước khi đi đảo" : "Khí hậu ôn hòa, thuận lợi tham quan",
    };
  }
  const out = { source, days: daysMap };
  WEATHER_CACHE.set(cacheKey, { ts: Date.now(), data: out });
  return out;
}

function readJsonBody(req) {
  return new Promise((resolve) => {
    if (req.body && typeof req.body === "object") return resolve(req.body);
    let raw = "";
    req.on("data", (c) => {
      raw += c;
    });
    req.on("end", () => {
      if (!raw.trim()) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        resolve({});
      }
    });
    req.on("error", () => resolve({}));
  });
}

function corsHeaders(req) {
  const origin = req?.headers?.origin;
  return {
    "Access-Control-Allow-Origin": origin || "*",
    "Access-Control-Allow-Methods": "GET, POST, PATCH, PUT, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Dkt-Token",
    "Access-Control-Allow-Credentials": "true",
    Vary: "Origin",
  };
}

function sendJson(res, status, obj, extraHeaders = {}) {
  const payload = JSON.stringify(obj);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    ...(res._corsHeaders || {}),
    ...extraHeaders,
  });
  res.end(payload);
}

function cookieHeader(token, maxAge = 86400 * 7) {
  const sec = process.env.VERCEL ? "; SameSite=None; Secure" : "; SameSite=Lax";
  return `dkt_session=${encodeURIComponent(token)}; Path=/; HttpOnly${sec}; Max-Age=${maxAge}`;
}

function qGet(q, k) {
  return q.get(k) || "";
}

function pick(obj, ...keys) {
  if (!obj) return undefined;
  const lm = {};
  for (const [k, v] of Object.entries(obj)) lm[k.toLowerCase()] = v;
  for (const k of keys) {
    if (obj[k] !== undefined) return obj[k];
    if (lm[k.toLowerCase()] !== undefined) return lm[k.toLowerCase()];
  }
  return undefined;
}

function sVal(obj, ...keys) {
  const v = pick(obj, ...keys);
  return v === null || v === undefined ? "" : String(v).trim();
}

function isCascadeReq(body, q) {
  const bv = pick(body, "cascade");
  const qv = q?.get("cascade");
  return (
    bv === true ||
    bv === 1 ||
    String(bv || "").toLowerCase() === "true" ||
    String(bv || "") === "1" ||
    qv === "1" ||
    String(qv || "").toLowerCase() === "true"
  );
}

function previewIdList(ids = [], max = 5) {
  const uniq = [...new Set(ids.filter(Boolean))];
  if (uniq.length <= max) return uniq.join(", ");
  return `${uniq.slice(0, max).join(", ")}, ... (+${uniq.length - max})`;
}

async function deleteEntitySafe(db, tbl, rawId, { cascade = false, sess = {} } = {}) {
  const id = String(rawId || "").trim();
  if (!id) throw new ApiError(`Vui lòng chọn mã ${tbl} cần xóa!`, 400);

  if (tbl === "KhachHang") {
    const trips = await db.selectWhere("LichTrinh", { MaKH: id }, "MaLT");
    if (trips.length > 0 && !cascade) {
      throw new ApiError(
        `FK_LINKED:KhachHang: Khách hàng [${id}] đang có ${trips.length} lịch trình (${previewIdList(trips.map((t) => t.MaLT))}). Nếu tiếp tục xóa, toàn bộ lịch trình và tài khoản đăng nhập của khách hàng này sẽ bị xóa vĩnh viễn.`,
        409
      );
    }
    for (const t of trips) {
      await db.deleteWhere("sys_ChiTietDVDK", { MaLT: t.MaLT });
      await db.deleteWhere("ChiTietLichTrinh", { MaLT: t.MaLT });
      try { await db.updateWhere("sys_ViTriLive", { MaLT: t.MaLT }, { MaLT: null }); } catch {}
    }
    if (trips.length > 0) await db.deleteWhere("LichTrinh", { MaKH: id });
    try { await db.deleteWhere("sys_TaiKhoan", { MaKH: id }); } catch {}
    await db.deleteWhere("KhachHang", { MaKH: id });
    return {
      message: trips.length > 0
        ? `Đã xóa khách hàng ${id} cùng ${trips.length} lịch trình và tài khoản liên quan.`
        : `Đã xóa khách hàng ${id}.`,
    };
  }

  if (tbl === "LichTrinh") {
    if (sess.role !== "Quản trị viên" && sess.role !== "Nhân viên" && sess.role !== "Khách hàng") {
      throw new ApiError("Không có quyền xóa lịch trình.", 403);
    }
    const ex = await db.selectOne("LichTrinh", { MaLT: id });
    if (!ex) throw new ApiError(`Không tìm thấy lịch trình ${id}.`, 404);
    if (sess.role === "Khách hàng" && ex.MaKH !== sess.maKH) {
      throw new ApiError("Không có quyền xóa lịch trình người khác.", 403);
    }
    await db.deleteWhere("sys_ChiTietDVDK", { MaLT: id });
    await db.deleteWhere("ChiTietLichTrinh", { MaLT: id });
    try { await db.updateWhere("sys_ViTriLive", { MaLT: id }, { MaLT: null }); } catch {}
    await db.deleteWhere("LichTrinh", { MaLT: id });
    return { message: `Đã xóa lịch trình ${id}.` };
  }

  if (tbl === "DiemDenDichVu") {
    const refs = await db.selectWhere("ChiTietLichTrinh", { MaDDDV: id }, "MaLT");
    const ltIds = [...new Set(refs.map((r) => r.MaLT).filter(Boolean))];
    if (ltIds.length > 0 && !cascade) {
      throw new ApiError(
        `FK_LINKED:DiemDenDichVu: Điểm đến [${id}] đang nằm trong ${ltIds.length} lịch trình (${previewIdList(ltIds)}). Nếu tiếp tục xóa, điểm dừng này (cùng dịch vụ đi kèm tại điểm đó) sẽ bị gỡ khỏi các lịch trình liên quan.`,
        409
      );
    }
    if (refs.length > 0) {
      await db.deleteWhere("sys_ChiTietDVDK", { MaDDDV: id });
      await db.deleteWhere("ChiTietLichTrinh", { MaDDDV: id });
    }
    await db.deleteWhere("DiemDenDichVu", { MaDDDV: id });
    return {
      message: ltIds.length > 0
        ? `Đã xóa điểm đến ${id} và gỡ khỏi ${ltIds.length} lịch trình liên quan.`
        : `Đã xóa điểm đến ${id}.`,
    };
  }

  if (tbl === "DVDiKem") {
    const refs = await db.selectWhere("sys_ChiTietDVDK", { MaDVDK: id }, "MaLT");
    const ltIds = [...new Set(refs.map((r) => r.MaLT).filter(Boolean))];
    if (refs.length > 0 && !cascade) {
      throw new ApiError(
        `FK_LINKED:DVDiKem: Dịch vụ đi kèm [${id}] đang được thuê ${refs.length} lượt trong ${ltIds.length} lịch trình (${previewIdList(ltIds)}). Nếu tiếp tục xóa, các lượt thuê dịch vụ này sẽ bị gỡ bỏ.`,
        409
      );
    }
    if (refs.length > 0) await db.deleteWhere("sys_ChiTietDVDK", { MaDVDK: id });
    await db.deleteWhere("DVDiKem", { MaDVDK: id });
    return {
      message: refs.length > 0
        ? `Đã xóa đối tác ${id} và gỡ ${refs.length} lượt thuê liên quan.`
        : `Đã xóa đối tác ${id}.`,
    };
  }

  if (tbl === "NhanVien") {
    if (id === sess.maNV) throw new ApiError("Không thể xóa tài khoản đang đăng nhập.", 400);
    const allNVs = await db.selectAll("NhanVien", "MaNV");
    const targetNV = allNVs.find((n) => n.MaNV === id);
    if (targetNV && targetNV.MaLoaiNV === "LNV01") {
      const admins = allNVs.filter((n) => n.MaLoaiNV === "LNV01");
      if (admins.length <= 1) throw new ApiError("Không thể xóa Quản trị viên cuối cùng của hệ thống!", 400);
    }
    const trips = await db.selectWhere("LichTrinh", { MaNV: id }, "MaLT");
    const fallbackNV = allNVs.find((n) => n.MaNV === sess.maNV && n.MaNV !== id) || allNVs.find((n) => n.MaNV !== id);
    const reassignTo = fallbackNV ? fallbackNV.MaNV : "";
    if (trips.length > 0 && !cascade) {
      throw new ApiError(
        `FK_LINKED:NhanVien: Nhân viên [${id}] đang phụ trách ${trips.length} lịch trình (${previewIdList(trips.map((t) => t.MaLT))}). Nếu tiếp tục xóa, các lịch trình này sẽ được bàn giao cho [${reassignTo || "QTV"}] và xóa tài khoản đăng nhập của ${id}.`,
        409
      );
    }
    if (trips.length > 0) {
      if (!reassignTo) throw new ApiError("Không còn nhân viên khác để bàn giao lịch trình trước khi xóa.", 409);
      await db.updateWhere("LichTrinh", { MaNV: id }, { MaNV: reassignTo });
    }
    try { await db.deleteWhere("sys_TaiKhoan", { MaNV: id }); } catch {}
    await db.deleteWhere("NhanVien", { MaNV: id });
    return {
      message: trips.length > 0
        ? `Đã xóa nhân viên ${id} và bàn giao ${trips.length} lịch trình cho [${reassignTo}].`
        : `Đã xóa nhân viên ${id}.`,
    };
  }

  if (tbl === "XaPhuong") {
    const [dd, dv] = await Promise.all([
      db.selectWhere("DiemDenDichVu", { MaXP: id }),
      db.selectWhere("DVDiKem", { MaXP: id }),
    ]);
    if (dd.length > 0 || dv.length > 0) {
      throw new ApiError(`Không thể xóa Xã/Phường [${id}] vì đang có ${dd.length} điểm đến và ${dv.length} dịch vụ đi kèm thuộc khu vực này.`, 409);
    }
  } else if (tbl === "LoaiDDDV") {
    const dd = await db.selectWhere("DiemDenDichVu", { MaLoaiDDDV: id });
    if (dd.length > 0) throw new ApiError(`Không thể xóa Loại điểm đến [${id}] vì đang có ${dd.length} điểm đến sử dụng.`, 409);
  } else if (tbl === "LoaiDVDK") {
    const dv = await db.selectWhere("DVDiKem", { MaLoaiDVDK: id });
    if (dv.length > 0) throw new ApiError(`Không thể xóa Loại dịch vụ [${id}] vì đang có ${dv.length} dịch vụ đi kèm sử dụng.`, 409);
  } else if (tbl === "LoaiNV") {
    const nv = await db.selectWhere("NhanVien", { MaLoaiNV: id });
    if (nv.length > 0) throw new ApiError(`Không thể xóa Loại nhân viên [${id}] vì đang có ${nv.length} nhân viên sử dụng.`, 409);
  } else if (tbl === "LoaiKH") {
    const kh = await db.selectWhere("KhachHang", { MaLoaiKH: id });
    if (kh.length > 0) throw new ApiError(`Không thể xóa Hạng khách hàng [${id}] vì đang có ${kh.length} khách hàng thuộc hạng này.`, 409);
  }

  const pkMap = {
    XaPhuong: "MaXP", LoaiDDDV: "MaLoaiDDDV", DVDiKem: "MaDVDK", LoaiDVDK: "MaLoaiDVDK",
    NhanVien: "MaNV", LoaiNV: "MaLoaiNV", LoaiKH: "MaLoaiKH",
  };
  const pk = pkMap[tbl];
  if (!pk) throw new ApiError(`Bảng danh mục [${tbl}] không hợp lệ.`, 404);
  await db.deleteWhere(tbl, { [pk]: id });
  return { message: `Đã xóa ${id} khỏi ${tbl}.` };
}

export default async function handler(req, res) {
  res._corsHeaders = corsHeaders(req);
  const method = (req.method || "GET").toUpperCase();
  if (method === "OPTIONS") {
    res.writeHead(204, { ...res._corsHeaders, "Cache-Control": "no-store" });
    return res.end();
  }
  const db = createRequestScopedDb(getDb());
  let sess = svc.parseCookieSession(req);
  const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
  const path = url.pathname.replace(/\/+$/, "") || "/";
  const q = url.searchParams;
  const body = method === "GET" || method === "HEAD" ? {} : await readJsonBody(req);
  const reply = (status, obj, extraHeaders = {}) => sendJson(res, status, obj, extraHeaders);

  try {
    // 1. Auth & Session
    if ((path === "/api/me" || path === "/api/session") && method === "GET") {
      const user = svc.toPublicUser(sess);
      return reply(200, { ok: true, user, data: { ...user, user } });
    }
    if (path === "/api/login" && method === "POST") {
      const ident = sVal(body, "TenDangNhap", "tenDangNhap", "identifier", "username");
      const pwd = pick(body, "MatKhau", "matKhau", "password");
      const out = await svc.login(db, ident, pwd !== undefined ? String(pwd) : "");
      const token = svc.signSessionCookie(out._cookie);
      const userWithTok = { ...out.user, token };
      return reply(200, { ok: true, user: userWithTok, token, data: { ...userWithTok, user: userWithTok } }, { "Set-Cookie": cookieHeader(token) });
    }
    if (path === "/api/guest" && method === "POST") {
      const out = svc.guestLogin();
      const token = svc.signSessionCookie(out._cookie);
      const userWithTok = { ...out.user, token };
      return reply(200, { ok: true, user: userWithTok, token, data: { ...userWithTok, user: userWithTok } }, { "Set-Cookie": cookieHeader(token) });
    }
    if (path === "/api/logout" && method === "POST") {
      const empty = svc.toPublicUser(null);
      return reply(200, { ok: true, user: empty, data: { ...empty, user: empty } }, { "Set-Cookie": cookieHeader("", 0) });
    }
    if (path === "/api/register" && method === "POST") {
      const data = await svc.saveCustomer(db, sess, body, true);
      return reply(200, { ok: true, data });
    }
    if (path === "/api/auth/change-password" && method === "POST") {
      const data = await svc.changePassword(
        db,
        sess,
        pick(body, "oldPassword", "MatKhauCu", "matKhauCu"),
        pick(body, "newPassword", "MatKhauMoi", "matKhauMoi")
      );
      return reply(200, { ok: true, data });
    }

    // 2. Dashboard & Lookups & Help & Backups
    if (path === "/api/lookups" && method === "GET") {
      return reply(200, { ok: true, data: await svc.getLookups(db, sess) });
    }
    if (path === "/api/backups" && method === "GET") {
      if (sess.role !== "Quản trị viên") throw new ApiError("Chỉ Quản trị viên mới được xem danh sách sao lưu.", 403);
      return reply(200, { ok: true, data: await listDatabaseBackups(db) });
    }
    if (path === "/api/backups/export" && method === "GET") {
      if (sess.role !== "Quản trị viên") throw new ApiError("Chỉ Quản trị viên mới được tải bản sao lưu.", 403);
      const id = qGet(q, "id") || qGet(q, "path");
      const exp = await exportDatabaseBackup(db, id);
      res.writeHead(200, {
        "Content-Type": exp.mime,
        "Content-Disposition": `attachment; filename="${exp.filename}"`,
        "Cache-Control": "no-store",
        ...(res._corsHeaders || {}),
      });
      return res.end(exp.content);
    }
    if (path.startsWith("/api/backups/") && method === "DELETE") {
      if (sess.role !== "Quản trị viên") throw new ApiError("Chỉ Quản trị viên mới được xóa bản sao lưu.", 403);
      const id = decodeURIComponent(path.slice("/api/backups/".length));
      return reply(200, { ok: true, data: await deleteDatabaseBackup(db, id) });
    }
    if (path === "/api/backup" && method === "POST") {
      if (sess.role !== "Quản trị viên") throw new ApiError("Chỉ Quản trị viên mới được thực hiện sao lưu.", 403);
      const src = sVal(body, "source") || ((req.headers["user-agent"] || "").includes("Android") ? "Android APK" : "Cloud Web / App");
      return reply(200, { ok: true, data: await createDatabaseBackup(db, sess, { source: src }) });
    }
    if (path === "/api/restore" && method === "POST") {
      if (sess.role !== "Quản trị viên") throw new ApiError("Chỉ Quản trị viên mới được phục hồi dữ liệu.", 403);
      return reply(200, { ok: true, data: await restoreDatabaseBackup(db, sess, body) });
    }
    if (path === "/api/dashboard" && method === "GET") {
      return reply(200, { ok: true, data: await svc.getDashboard(db, sess) });
    }
    if (path === "/api/help" && method === "GET") {
      return reply(200, {
        ok: true,
        data: {
          schema: "Hệ thống quản lý và tối ưu hóa lịch trình du lịch TP. Nha Trang",
        },
      });
    }

    // 3. Users / Staff Management (Admin only)
    if ((path === "/api/users" || path === "/api/accounts") && method === "GET") {
      if (sess.role !== "Quản trị viên") throw new ApiError("Chỉ Quản trị viên mới được xem quản lý tài khoản.", 403);
      const [nvs, lnv, khs, lkh, lts, tks] = await Promise.all([
        db.selectAll("NhanVien", "MaNV"),
        db.selectAll("LoaiNV", "MaLoaiNV"),
        db.selectAll("KhachHang", "MaKH"),
        db.selectAll("LoaiKH", "MaLoaiKH"),
        db.selectAll("LichTrinh"),
        db.selectAll("sys_TaiKhoan"),
      ]);
      const lnvMap = Object.fromEntries(lnv.map((l) => [l.MaLoaiNV, l.TenLoaiNV]));
      const lkhMap = Object.fromEntries(lkh.map((l) => [l.MaLoaiKH, l.TenLoaiKH]));
      const tkByNv = Object.fromEntries(tks.filter((t) => t.MaNV).map((t) => [t.MaNV, t]));
      const tkByKh = Object.fromEntries(tks.filter((t) => t.MaKH).map((t) => [t.MaKH, t]));
      return reply(200, {
        ok: true,
        data: {
          staff: nvs.map((n) => {
            const tk = tkByNv[n.MaNV] || {};
            return {
              ...n,
              HoTen: `${n.HoNV} ${n.TenNV}`.trim(),
              TenLoaiNV: lnvMap[n.MaLoaiNV] || n.MaLoaiNV,
              VaiTro: n.MaLoaiNV === "LNV01" || String(lnvMap[n.MaLoaiNV] || "").toLowerCase().includes("quản trị") ? "Quản trị viên" : "Nhân viên",
              TenDangNhap: tk.TenDangNhap || n.MaNV.toLowerCase(),
              TrangThai: tk.TrangThai || "Hoạt động",
              LanDangNhapCuoi: tk.LanDangNhapCuoi || null,
              SoLichTrinh: lts.filter((l) => l.MaNV === n.MaNV).length,
            };
          }),
          customers: khs.map((k) => {
            const tk = tkByKh[k.MaKH] || {};
            return {
              ...k,
              HoTen: `${k.HoKH} ${k.TenKH}`.trim(),
              TenLoaiKH: lkhMap[k.MaLoaiKH] || k.MaLoaiKH,
              TenDangNhap: tk.TenDangNhap || k.MaKH.toLowerCase(),
              TrangThai: tk.TrangThai || "Hoạt động",
              LanDangNhapCuoi: tk.LanDangNhapCuoi || null,
              SoLichTrinh: lts.filter((l) => l.MaKH === k.MaKH).length,
            };
          }),
        },
      });
    }
    if ((path === "/api/users" || path === "/api/users/save" || path === "/api/accounts/save") && method === "POST") {
      if (sess.role !== "Quản trị viên") throw new ApiError("Chỉ Quản trị viên mới được cập nhật nhân viên.", 403);
      const isNew = Boolean(pick(body, "isNew"));
      let maNV = sVal(body, "MaNV");
      if (!maNV && isNew) maNV = await generateNextCode(db, "NhanVien", "MaNV", "NV", 2);
      const maLoai = sVal(body, "MaLoaiNV");
      const ho = sVal(body, "HoNV");
      const ten = sVal(body, "TenNV");
      if (!maNV || !maLoai || !ho || !ten) throw new ApiError("Vui lòng nhập đủ Mã nhân viên, Loại nhân viên, Họ và Tên nhân viên.", 400);
      if (!(await db.selectOne("LoaiNV", { MaLoaiNV: maLoai }))) throw new ApiError(`Loại nhân viên [${maLoai}] không tồn tại!`, 400);
      const row = { MaNV: maNV, MaLoaiNV: maLoai, HoNV: ho, TenNV: ten };
      const ex = await db.selectOne("NhanVien", { MaNV: maNV });
      if (ex && !isNew) await db.updateWhere("NhanVien", { MaNV: maNV }, row);
      else await db.insert("NhanVien", row);

      const reqUser = svc.normalizeUsername(sVal(body, "TenDangNhap", "tenDangNhap", "username") || maNV);
      const reqPwd = sVal(body, "MatKhau", "matKhau", "password");
      const trangThai = sVal(body, "TrangThai") === "Tạm khóa" ? "Tạm khóa" : "Hoạt động";
      const existingTk = await db.selectOne("sys_TaiKhoan", { MaNV: maNV });
      if (!existingTk) {
        const pwToSet = reqPwd.length >= 6 ? reqPwd : "123456";
        await db.insert("sys_TaiKhoan", {
          TenDangNhap: reqUser,
          MatKhauHash: svc.hashPassword(pwToSet),
          LoaiTK: "NV",
          MaNV: maNV,
          MaKH: null,
          TrangThai: trangThai,
        });
      } else {
        const patch = { TrangThai: trangThai };
        if (reqPwd) {
          if (reqPwd.length < 6) throw new ApiError("Mật khẩu mới phải có tối thiểu 6 ký tự.", 400);
          patch.MatKhauHash = svc.hashPassword(reqPwd);
        }
        await db.updateWhere("sys_TaiKhoan", { MaNV: maNV }, patch);
      }
      return reply(200, { ok: true, data: { message: `Đã lưu nhân viên ${maNV}.`, MaNV: maNV, TenDangNhap: reqUser } });
    }
    if (path === "/api/users/reset-password" && method === "POST") {
      if (sess.role !== "Quản trị viên") throw new ApiError("Chỉ Quản trị viên mới được đặt lại mật khẩu.", 403);
      const tenDangNhap = svc.normalizeUsername(sVal(body, "TenDangNhap", "tenDangNhap", "username"));
      const newPw = sVal(body, "MatKhau", "matKhau", "newPassword", "password");
      if (!tenDangNhap || newPw.length < 6) throw new ApiError("Vui lòng nhập Tên đăng nhập và mật khẩu mới tối thiểu 6 ký tự.", 400);
      await db.updateWhere("sys_TaiKhoan", { TenDangNhap: tenDangNhap }, { MatKhauHash: svc.hashPassword(newPw) });
      return reply(200, { ok: true, data: { message: `Đã đặt lại mật khẩu cho tài khoản ${tenDangNhap}.` } });
    }
    if (path === "/api/users/toggle-status" && method === "POST") {
      if (sess.role !== "Quản trị viên") throw new ApiError("Chỉ Quản trị viên mới được khóa/mở khóa tài khoản.", 403);
      const tenDangNhap = svc.normalizeUsername(sVal(body, "TenDangNhap", "tenDangNhap", "username"));
      if (!tenDangNhap) throw new ApiError("Thiếu tên đăng nhập.", 400);
      if (tenDangNhap === svc.normalizeUsername(sess.username)) throw new ApiError("Không thể khóa tài khoản đang đăng nhập.", 400);
      const tk = await db.selectOne("sys_TaiKhoan", { TenDangNhap: tenDangNhap });
      if (!tk) throw new ApiError("Không tìm thấy tài khoản.", 404);
      const nextSt = tk.TrangThai === "Tạm khóa" ? "Hoạt động" : "Tạm khóa";
      await db.updateWhere("sys_TaiKhoan", { TenDangNhap: tenDangNhap }, { TrangThai: nextSt });
      return reply(200, { ok: true, data: { message: `Đã chuyển trạng thái tài khoản ${tenDangNhap} sang ${nextSt}.`, TrangThai: nextSt } });
    }
    if ((path === "/api/users/delete" && method === "POST") || (path.startsWith("/api/users/") && method === "DELETE")) {
      if (sess.role !== "Quản trị viên") throw new ApiError("Chỉ Quản trị viên mới được xóa nhân viên.", 403);
      const id = path === "/api/users/delete" ? sVal(body, "MaNV", "id") : decodeURIComponent(path.slice("/api/users/".length));
      return reply(200, { ok: true, data: await deleteEntitySafe(db, "NhanVien", id, { cascade: isCascadeReq(body, q), sess }) });
    }

    // 4. Destinations, Partners, Wards
    if (path === "/api/destinations" && method === "GET") {
      return sendJson(res, 200, { ok: true, data: await svc.getDestinations(db, Object.fromEntries(q)) });
    }
    if ((path === "/api/destinations" || path === "/api/destinations/save") && method === "POST") {
      return sendJson(res, 200, { ok: true, data: await svc.saveDestination(db, sess, body) });
    }
    if (path.startsWith("/api/destinations/") && path.endsWith("/history") && method === "GET") {
      const id = decodeURIComponent(path.slice("/api/destinations/".length, -"/history".length));
      const [cts, lts] = await Promise.all([db.selectWhere("ChiTietLichTrinh", { MaDDDV: id }), db.selectAll("LichTrinh")]);
      const ltMap = Object.fromEntries(lts.map((l) => [l.MaLT, l]));
      return sendJson(res, 200, { ok: true, data: cts.map((c) => ({ ...c, ...(ltMap[c.MaLT] || {}) })) });
    }
    if ((path === "/api/destinations/delete" && method === "POST") || (path.startsWith("/api/destinations/") && method === "DELETE")) {
      if (sess.role !== "Quản trị viên" && sess.role !== "Nhân viên") throw new ApiError("Không có quyền xóa điểm đến.", 403);
      const id = path === "/api/destinations/delete" ? sVal(body, "MaDDDV", "id") : decodeURIComponent(path.slice("/api/destinations/".length));
      return sendJson(res, 200, { ok: true, data: await deleteEntitySafe(db, "DiemDenDichVu", id, { cascade: isCascadeReq(body, q), sess }) });
    }

    if (path === "/api/partners" && method === "GET") {
      const ds = await loadGisDataset(db);
      return sendJson(res, 200, { ok: true, data: ds.partners });
    }
    if ((path === "/api/partners" || path === "/api/partners/save") && method === "POST") {
      if (sess.role !== "Quản trị viên") throw new ApiError("Chỉ Quản trị viên mới được cập nhật đối tác dịch vụ.", 403);
      const isNew = Boolean(pick(body, "isNew"));
      let ma = sVal(body, "MaDVDK");
      if (!ma && isNew) ma = await generateNextCode(db, "DVDiKem", "MaDVDK", "DV", 2);
      const ten = sVal(body, "TenDVDK");
      const maXP = sVal(body, "MaXP");
      const maLoai = sVal(body, "MaLoaiDVDK");
      let shape = sVal(body, "ShapeDVDK");
      if (!shape && pick(body, "ViDo") !== undefined && pick(body, "KinhDo") !== undefined) {
        shape = formatPointWkt(toNum(pick(body, "ViDo")), toNum(pick(body, "KinhDo")));
      }
      const pt = tryParsePointWkt(shape);
      if (!pt || !isValidNhaTrangCoord(pt.lat, pt.lng)) throw new ApiError("R9: ShapeDVDK của dịch vụ đi kèm phải đúng WKT POINT trong TP. Nha Trang!", 400);
      const row = { MaDVDK: ma, MaXP: maXP, MaLoaiDVDK: maLoai, TenDVDK: ten, ShapeDVDK: formatPointWkt(pt.lat, pt.lng) };
      const ex = await db.selectOne("DVDiKem", { MaDVDK: ma });
      if (ex && !isNew) await db.updateWhere("DVDiKem", { MaDVDK: ma }, row);
      else await db.insert("DVDiKem", row);
      return sendJson(res, 200, { ok: true, data: { message: `Đã lưu đối tác ${ma}.`, MaDVDK: ma } });
    }
    if ((path === "/api/partners/delete" && method === "POST") || (path.startsWith("/api/partners/") && method === "DELETE")) {
      if (sess.role !== "Quản trị viên") throw new ApiError("Chỉ Quản trị viên mới được xóa đối tác.", 403);
      const id = path === "/api/partners/delete" ? sVal(body, "MaDVDK", "id") : decodeURIComponent(path.slice("/api/partners/".length));
      return sendJson(res, 200, { ok: true, data: await deleteEntitySafe(db, "DVDiKem", id, { cascade: isCascadeReq(body, q), sess }) });
    }

    if (path === "/api/wards" && method === "GET") {
      const ds = await loadGisDataset(db);
      return sendJson(res, 200, { ok: true, data: ds.wards.map(({ ring, ...r }) => r) });
    }
    if ((path === "/api/wards" || path === "/api/wards/save") && method === "POST") {
      if (sess.role !== "Quản trị viên") throw new ApiError("Chỉ Quản trị viên mới được cập nhật Xã/Phường.", 403);
      const ma = sVal(body, "MaXP");
      const ten = sVal(body, "TenXP");
      const shape = sVal(body, "ShapeXP");
      const ring = parsePolygonRing(shape);
      if (ring.length < 4) throw new ApiError("R10: Hình học POLYGON của Xã/Phường phải có tối thiểu 4 đỉnh tọa độ!", 400);
      const ex = await db.selectOne("XaPhuong", { MaXP: ma });
      if (ex) await db.updateWhere("XaPhuong", { MaXP: ma }, { MaXP: ma, TenXP: ten, ShapeXP: shape });
      else await db.insert("XaPhuong", { MaXP: ma, TenXP: ten, ShapeXP: shape });
      return sendJson(res, 200, { ok: true, data: { message: `Đã lưu Xã/Phường ${ma}.` } });
    }
    if ((path === "/api/wards/delete" && method === "POST") || (path.startsWith("/api/wards/") && method === "DELETE")) {
      if (sess.role !== "Quản trị viên") throw new ApiError("Chỉ Quản trị viên mới được xóa Xã/Phường.", 403);
      const id = path === "/api/wards/delete" ? sVal(body, "MaXP", "id") : decodeURIComponent(path.slice("/api/wards/".length));
      return sendJson(res, 200, { ok: true, data: await deleteEntitySafe(db, "XaPhuong", id, { cascade: isCascadeReq(body, q), sess }) });
    }

    // 5. Customers
    if (path === "/api/customers" && method === "GET") {
      return sendJson(res, 200, { ok: true, data: await svc.getCustomers(db, sess, Object.fromEntries(q)) });
    }
    if ((path === "/api/customers" || path === "/api/customers/save") && method === "POST") {
      return sendJson(res, 200, { ok: true, data: await svc.saveCustomer(db, sess, body, false) });
    }
    if ((path === "/api/customers/extend" || path === "/api/customers/extend-membership") && method === "POST") {
      return sendJson(res, 200, { ok: true, data: await svc.extendMembership(db, sess, body) });
    }
    if ((path === "/api/customers/delete" && method === "POST") || (path.startsWith("/api/customers/") && method === "DELETE")) {
      if (sess.role !== "Quản trị viên" && sess.role !== "Nhân viên") throw new ApiError("Không có quyền xóa khách hàng.", 403);
      const id = path === "/api/customers/delete" ? sVal(body, "MaKH", "id") : decodeURIComponent(path.slice("/api/customers/".length));
      return sendJson(res, 200, { ok: true, data: await deleteEntitySafe(db, "KhachHang", id, { cascade: isCascadeReq(body, q), sess }) });
    }
    if (path.startsWith("/api/customers/") && method === "GET") {
      const id = path.endsWith("/detail")
        ? decodeURIComponent(path.slice("/api/customers/".length, -"/detail".length))
        : decodeURIComponent(path.slice("/api/customers/".length));
      return sendJson(res, 200, { ok: true, data: await svc.getCustomerDetail(db, sess, id) });
    }

    // 6. Catalogs
    if (path.startsWith("/api/catalog/") && method === "GET") {
      const tbl = path.slice("/api/catalog/".length);
      if (tbl === "DVDiKem") return sendJson(res, 200, { ok: true, data: (await loadGisDataset(db)).partners });
      if (tbl === "XaPhuong") return sendJson(res, 200, { ok: true, data: (await loadGisDataset(db)).wards.map(({ ring, ...r }) => r) });
      if (tbl === "NhanVien") {
        const [nvs, lnv, lts] = await Promise.all([db.selectAll("NhanVien", "MaNV"), db.selectAll("LoaiNV"), db.selectAll("LichTrinh")]);
        const lm = Object.fromEntries(lnv.map((l) => [l.MaLoaiNV, l.TenLoaiNV]));
        return sendJson(res, 200, {
          ok: true,
          data: nvs.map((n) => ({
            ...n,
            HoTen: `${n.HoNV} ${n.TenNV}`.trim(),
            TenLoaiNV: lm[n.MaLoaiNV] || n.MaLoaiNV,
            VaiTro: n.MaLoaiNV === "LNV01" ? "Quản trị viên" : "Nhân viên",
            SoLichTrinh: lts.filter((l) => l.MaNV === n.MaNV).length,
          })),
        });
      }
      return sendJson(res, 200, { ok: true, data: await db.selectAll(tbl) });
    }
    if (path.startsWith("/api/catalog/") && method === "DELETE") {
      if (sess.role !== "Quản trị viên") throw new ApiError("Chỉ Quản trị viên mới được xóa danh mục nền tảng.", 403);
      const rest = path.slice("/api/catalog/".length);
      const slash = rest.indexOf("/");
      if (slash > 0) {
        const tbl = rest.slice(0, slash);
        const id = decodeURIComponent(rest.slice(slash + 1));
        return sendJson(res, 200, { ok: true, data: await deleteEntitySafe(db, tbl, id, { cascade: isCascadeReq(body, q), sess }) });
      }
    }
    if (path.startsWith("/api/catalog/") && method === "POST") {
      if (sess.role !== "Quản trị viên") throw new ApiError("Chỉ Quản trị viên mới được chỉnh sửa danh mục nền tảng.", 403);
      const isDel = path.endsWith("/delete");
      const isSave = path.endsWith("/save");
      const tbl = path.slice("/api/catalog/".length, isDel ? -"/delete".length : isSave ? -"/save".length : undefined);
      const pkMap = {
        XaPhuong: "MaXP", LoaiDDDV: "MaLoaiDDDV", DVDiKem: "MaDVDK", LoaiDVDK: "MaLoaiDVDK",
        NhanVien: "MaNV", LoaiNV: "MaLoaiNV", LoaiKH: "MaLoaiKH",
      };
      const pk = pkMap[tbl];
      if (!pk) throw new ApiError(`Bảng danh mục [${tbl}] không hợp lệ.`, 404);
      if (isDel) {
        const id = sVal(body, "id", pk);
        return sendJson(res, 200, { ok: true, data: await deleteEntitySafe(db, tbl, id, { cascade: isCascadeReq(body, q), sess }) });
      }
      if (tbl === "LoaiDDDV" && toNum(pick(body, "ThoiLuongThamQuan"), 0) <= 0) {
        throw new ApiError("R8: Thời lượng tham quan phải > 0 phút!", 400);
      }
      if (tbl === "LoaiDVDK" && toNum(pick(body, "ChiPhi"), -1) < 0) {
        throw new ApiError("R4: Chi phí dịch vụ đi kèm phải >= 0!", 400);
      }
      const id = sVal(body, pk);
      const clean = { ...body };
      delete clean.isNew;
      delete clean.HoTen;
      delete clean.TenLoaiNV;
      delete clean.VaiTro;
      delete clean.SoLichTrinh;
      delete clean.TenXP;
      delete clean.TenLoaiDVDK;
      delete clean.ChiPhi_display;
      delete clean.ViDo;
      delete clean.KinhDo;
      delete clean.TamViDo;
      delete clean.TamKinhDo;
      delete clean.SoDDDV;
      delete clean.SoDVDK;
      delete clean.areaKm2;
      delete clean.perimeterKm;
      delete clean.densityPerKm2;
      delete clean.vertexCount;
      if (tbl !== "LoaiDVDK") delete clean.ChiPhi;
      const ex = await db.selectOne(tbl, { [pk]: id });
      if (ex) await db.updateWhere(tbl, { [pk]: id }, clean);
      else await db.insert(tbl, clean);
      return sendJson(res, 200, { ok: true, data: { message: `Đã lưu ${tbl} (${id}).` } });
    }

    // 7. Itineraries & Optimization & Services & Incidents
    if (path === "/api/itineraries" && method === "GET") {
      return sendJson(res, 200, { ok: true, data: await svc.getItineraries(db, sess, Object.fromEntries(q)) });
    }
    if (path === "/api/itineraries/next-code" && method === "GET") {
      return sendJson(res, 200, { ok: true, data: { nextCode: await generateNextCode(db, "LichTrinh", "MaLT", "LT", 3) } });
    }
    if ((path === "/api/itineraries" || path === "/api/itineraries/save") && method === "POST") {
      return sendJson(res, 200, { ok: true, data: await svc.saveItinerary(db, sess, body) });
    }
    if (
      (path === "/api/itineraries/optimize" ||
        path === "/api/itineraries/preview/optimize" ||
        path === "/api/itineraries/preview/recalc" ||
        path === "/api/itineraries/preview/confirm" ||
        path === "/api/itineraries/preview/auto-pick") &&
      method === "POST"
    ) {
      const ds = await loadGisDataset(db);
      const ddMap = Object.fromEntries(ds.destinations.map((d) => [d.MaDDDV, d]));
      const dvMap = Object.fromEntries(ds.partners.map((p) => [p.MaDVDK, p]));
      const hdr = body.itinerary && typeof body.itinerary === "object" ? body.itinerary : body;
      const header = {
        NgayBD: sVal(hdr, "NgayBD") || new Date().toISOString().slice(0, 10),
        NgayKT: sVal(hdr, "NgayKT") || new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10),
      };
      const rawItems = Array.isArray(body.stops) ? body.stops : Array.isArray(body.items) ? body.items : [];

      const optOpts = {
        transportMode: sVal(body, "transportMode") || "car",
        pacing: sVal(body, "pacing") || "balanced",
        timeOfDay: sVal(body, "timeOfDay") || "morning",
        minBudget: toNum(body.minBudget ?? hdr.minBudget, 0),
        maxBudget: toNum(body.maxBudget ?? hdr.maxBudget, 0),
        preferMealsInWindow: body.preferMealsInWindow !== false,
        weatherByDate: body.weatherByDate && typeof body.weatherByDate === "object" ? body.weatherByDate : null,
      };
      let resData;
      if (path.endsWith("/auto-pick")) {
        resData = autoPickSmartStops(header, rawItems, ddMap, dvMap, ds.destinations, {
          ...optOpts,
          autoDays: body.autoDays === undefined ? true : Boolean(body.autoDays),
          tongSoDiem: pick(body, "tongSoDiem", "totalStops"),
          soDiemNgay: pick(body, "soDiemNgay", "limit") ?? 3,
          soLuongVe: pick(body, "soLuongVe", "SoLuongVeDDDV") ?? 1,
          MaLoaiDDDV: sVal(body, "MaLoaiDDDV", "loai"),
          categories: body.categories,
          excludedCategories: body.excludedCategories,
          pinnedIds: body.pinnedIds,
          excludedIds: body.excludedIds,
          noServices: Boolean(body.noServices),
          wantedServiceTypes: body.wantedServiceTypes,
          excludedServiceTypes: body.excludedServiceTypes,
          avoidOutdoor: Boolean(body.avoidOutdoor),
          persona: sVal(body, "persona") || "",
          preferenceText: sVal(body, "preferenceText", "prompt"),
        });
      } else if (path.endsWith("/recalc")) {
        const enriched = enrichItineraryStops(rawItems, ddMap, dvMap);
        let totalKm = 0;
        let pLat = 12.2451;
        let pLng = 109.1943;
        const linePts = [`${roundN(pLng, 4)} ${roundN(pLat, 4)}`];
        for (const st of enriched) {
          totalKm += kcDuong(pLat, pLng, st.ViDo, st.KinhDo);
          pLat = st.ViDo;
          pLng = st.KinhDo;
          linePts.push(`${roundN(st.KinhDo, 4)} ${roundN(st.ViDo, 4)}`);
        }
        const quangDuong = roundN(totalKm, 2);
        const shapeLt = linePts.length >= 2 ? `LINESTRING(${linePts.join(", ")})` : "";
        resData = { message: "Đã tính lại chi phí & quãng đường.", QuangDuong: quangDuong, ShapeLT: shapeLt, items: enriched };
      } else {
        resData = optimizeDraftItinerary(header, rawItems, ddMap, dvMap, optOpts);
      }

      const items = resData.items || [];
      const tongTienVe = items.reduce((s, x) => s + (x.ThanhTienVe || 0), 0);
      const tongTienDVDK = items.reduce((s, x) => s + (x.ThanhTienDVDK || 0), 0);
      const tongChiPhi = tongTienVe + tongTienDVDK;
      const tongTg = items.reduce((s, x) => s + (x.ThoiLuongThamQuan || 60), 0);
      return sendJson(res, 200, {
        ok: true,
        data: {
          ...resData,
          stops: items,
          quangDuong: resData.QuangDuong,
          shapeLT: resData.ShapeLT,
          TongTienVe: tongTienVe,
          tongTienVe,
          TongTienDVDK: tongTienDVDK,
          tongTienDVDK,
          TongChiPhi: tongChiPhi,
          tongChiPhi,
          TongThoiGianThamQuan: tongTg,
        },
      });
    }
    if (path === "/api/itineraries/preview/conflicts" && method === "POST") {
      const ds = await loadGisDataset(db);
      const ddMap = Object.fromEntries(ds.destinations.map((d) => [d.MaDDDV, d]));
      const hdr = body.itinerary && typeof body.itinerary === "object" ? body.itinerary : body;
      const ngayBD = sVal(hdr, "NgayBD");
      const ngayKT = sVal(hdr, "NgayKT");
      const items = Array.isArray(body.stops) ? body.stops : Array.isArray(body.items) ? body.items : [];
      const issues = [];
      for (const it of items) {
        const d = ddMap[it.MaDDDV];
        if (!d) continue;
        if (it.NgayThamQuan && ngayBD && ngayKT && (it.NgayThamQuan < ngayBD || it.NgayThamQuan > ngayKT)) {
          issues.push(`${d.TenDDDV}: Ngày ${it.NgayThamQuan} nằm ngoài [${ngayBD}, ${ngayKT}] (R12).`);
        }
        if (it.GioDen) {
          const den = timeToMin(it.GioDen);
          const tl = toNum(d.ThoiLuongThamQuan, 60);
          if (den < timeToMin(d.GioMo) || den > timeToMin(d.GioDong)) {
            issues.push(`${d.TenDDDV}: Giờ đến ${String(it.GioDen).slice(0, 5)} ngoài khung [${d.GioMo}–${d.GioDong}] (R12).`);
          } else if (den + tl > timeToMin(d.GioDong)) {
            issues.push(`${d.TenDDDV}: tham quan ${tl} phút sẽ kết thúc sau giờ đóng cửa ${d.GioDong}.`);
          }
        }
      }
      return sendJson(res, 200, {
        ok: true,
        data: {
          valid: issues.length === 0,
          hasConflict: issues.length > 0,
          warnings: issues,
          issues,
          message: issues.length ? issues.join("\n") : "Không phát hiện xung đột ngày hoặc khung giờ mở cửa (R12).",
        },
      });
    }
    if ((path === "/api/itineraries/preview/suggest-services" || path === "/api/itineraries/preview/service-suggestions") && method === "POST") {
      const ds = await loadGisDataset(db);
      const ddMap = Object.fromEntries(ds.destinations.map((d) => [d.MaDDDV, d]));
      const dvMap = Object.fromEntries(ds.partners.map((p) => [p.MaDVDK, p]));
      const rawItems = Array.isArray(body.stops) ? body.stops : Array.isArray(body.items) ? body.items : [];
      const stops = enrichItineraryStops(rawItems, ddMap, dvMap);
      const scope = sVal(body, "scope").toUpperCase() || "XP";
      const type = sVal(body, "type");
      const wardSet = new Set(stops.map((s) => s.MaXP).filter(Boolean));
      const wards = ds.wards.filter((w) => wardSet.has(w.MaXP)).map(({ ring, ...r }) => r);
      const suggestions = [];
      for (const p of ds.partners) {
        if (scope === "XP" && wardSet.size > 0 && !wardSet.has(p.MaXP)) continue;
        if (scope === "XP" && wardSet.size === 0) continue;
        if (type && p.MaLoaiDVDK !== type) continue;
        let bestStop = null;
        let bestKm = Infinity;
        for (const st of stops) {
          if (scope === "XP" && st.MaXP !== p.MaXP) continue;
          const km = haversineKm(st.ViDo, st.KinhDo, p.ViDo, p.KinhDo);
          if (km < bestKm) {
            bestKm = km;
            bestStop = st;
          }
        }
        suggestions.push({
          MaDDDV: bestStop?.MaDDDV || "",
          TenDDDV: bestStop?.TenDDDV || "Cùng khu vực",
          MaXP: p.MaXP,
          TenXP: p.TenXP,
          MaDVDK: p.MaDVDK,
          TenDVDK: p.TenDVDK,
          MaLoaiDVDK: p.MaLoaiDVDK,
          TenLoaiDVDK: p.TenLoaiDVDK,
          ChiPhi: p.ChiPhi,
          KhoangCachKm: Number.isFinite(bestKm) ? roundN(bestKm, 2) : 0,
        });
      }
      return sendJson(res, 200, { ok: true, data: { suggestions, items: suggestions, stops, wards } });
    }
    if (path === "/api/itineraries/preview/incident-candidates" && method === "POST") {
      const ds = await loadGisDataset(db);
      const maDD = sVal(body, "maDDDV", "MaDDDV");
      const cur = ds.destinations.find((d) => d.MaDDDV === maDD);
      const rawItems = Array.isArray(body.stops) ? body.stops : [];
      const existing = new Set(rawItems.map((x) => sVal(x, "MaDDDV")));
      const cands = ds.destinations
        .filter((d) => !existing.has(d.MaDDDV) && d.MaDDDV !== maDD)
        .map((d) => ({
          ...d,
          KhoangCach: cur ? roundN(haversineKm(cur.ViDo, cur.KinhDo, d.ViDo, d.KinhDo), 2) : 0,
        }))
        .sort((a, b) => {
          const sa = (cur && a.MaXP === cur.MaXP ? 0 : 1) + (cur && a.MaLoaiDDDV === cur.MaLoaiDDDV ? 0 : 1);
          const sb = (cur && b.MaXP === cur.MaXP ? 0 : 1) + (cur && b.MaLoaiDDDV === cur.MaLoaiDDDV ? 0 : 1);
          return sa - sb || a.KhoangCach - b.KhoangCach;
        })
        .slice(0, 12);
      return sendJson(res, 200, { ok: true, data: { candidates: cands, items: cands } });
    }
    if (path === "/api/itineraries/preview/incident" && method === "POST") {
      const ds = await loadGisDataset(db);
      const ddMap = Object.fromEntries(ds.destinations.map((d) => [d.MaDDDV, d]));
      const dvMap = Object.fromEntries(ds.partners.map((p) => [p.MaDVDK, p]));
      const hdr = body.itinerary && typeof body.itinerary === "object" ? body.itinerary : body;
      const header = {
        NgayBD: sVal(hdr, "NgayBD") || new Date().toISOString().slice(0, 10),
        NgayKT: sVal(hdr, "NgayKT") || new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10),
      };
      const maDD = sVal(body, "maDDDV", "MaDDDV");
      const action = sVal(body, "phuongAn").toUpperCase();
      const alt = sVal(body, "maDDDVThayThe", "MaDDDVThayThe");
      const rawItems = Array.isArray(body.stops) ? body.stops : [];
      const nextRaw = action === "THAY" && alt
        ? rawItems.map((x) => (sVal(x, "MaDDDV") === maDD ? { ...x, MaDDDV: alt, dvDiKems: [], MaDVDK: null, SoLuongDVDK: null } : x))
        : rawItems.filter((x) => sVal(x, "MaDDDV") !== maDD);
      const opt = optimizeDraftItinerary(header, nextRaw, ddMap, dvMap);
      return sendJson(res, 200, {
        ok: true,
        data: {
          ...opt,
          stops: opt.items,
          quangDuong: opt.QuangDuong,
          shapeLT: opt.ShapeLT,
          message: action === "THAY" ? `Đã hoán đổi [${maDD}] → [${alt}] & tái tối ưu trên bản nháp.` : `Đã hủy [${maDD}] & tái tối ưu bản nháp.`,
        },
      });
    }
    if (path === "/api/itineraries/preview/map" && method === "POST") {
      const ds = await loadGisDataset(db);
      const ddMap = Object.fromEntries(ds.destinations.map((d) => [d.MaDDDV, d]));
      const dvMap = Object.fromEntries(ds.partners.map((p) => [p.MaDVDK, p]));
      const hdr = body.itinerary && typeof body.itinerary === "object" ? body.itinerary : body;
      const maLT = sVal(hdr, "MaLT") || "Bản nháp";
      const rawItems = Array.isArray(body.stops) ? body.stops : Array.isArray(body.items) ? body.items : [];
      const items = enrichItineraryStops(rawItems, ddMap, dvMap);
      const cLat = 12.2451;
      const cLng = 109.1943;
      const noiO = "Trung tâm TP. Nha Trang — Dokkaebi Travel";
      const dayColors = ["#F28C28", "#2E75B6", "#2E8B57", "#8E44AD", "#C0392B"];
      const pins = [
        {
          num: "XP",
          kind: "DRAFT_HOME",
          id: maLT,
          title: noiO,
          sub: "Điểm xuất phát (08:00)",
          detail: `Bản nháp lịch trình [${maLT}]`,
          lat: cLat,
          lng: cLng,
          color: "#2E8B57",
        },
      ];
      const segments = [];
      const directions = [];
      let la = cLat;
      let ln = cLng;
      let prevName = noiO;
      let prevNg = null;
      let dayNo = 1;
      const ctx = { legNo: 0 };
      items.forEach((it, idx) => {
        const ng = it.NgayThamQuan || "";
        if (prevNg !== null && ng && prevNg !== ng) {
          const retCol = dayColors[(dayNo - 1) % dayColors.length];
          appendRoutedLeg(segments, directions, ctx, dayNo, retCol, true, false, prevName, noiO, la, ln, cLat, cLng);
          la = cLat;
          ln = cLng;
          prevName = noiO;
          dayNo += 1;
        }
        const col = dayColors[(dayNo - 1) % dayColors.length];
        appendRoutedLeg(segments, directions, ctx, dayNo, col, false, !ng, prevName, it.TenDDDV, la, ln, it.ViDo, it.KinhDo);
        pins.push({
          num: String(idx + 1),
          kind: "DD",
          id: it.MaDDDV,
          title: it.TenDDDV,
          sub: `Ngày ${dayNo} • ${it.GioDen || "--:--"}${it.GioDi ? "-" + it.GioDi : ""} • ${it.TenXP}`,
          detail: `Chặng #${idx + 1} (${it.MaDDDV})\nNgày: ${it.NgayThamQuan || "Chưa xếp"} (${it.GioDen || "--"}–${it.GioDi || "--"})\nVé ×${it.SoLuongVeDDDV}: ${formatMoney(it.ThanhTienVe)} đ`,
          lat: it.ViDo,
          lng: it.KinhDo,
          giaVe: it.GiaVe,
          color: col,
        });
        la = it.ViDo;
        ln = it.KinhDo;
        prevName = it.TenDDDV;
        if (ng) prevNg = ng;
      });
      if (items.length > 0) {
        appendRoutedLeg(segments, directions, ctx, dayNo, dayColors[(dayNo - 1) % dayColors.length], true, false, prevName, noiO, la, ln, cLat, cLng);
      }
      return sendJson(res, 200, {
        ok: true,
        data: {
          mode: "DRAFT_PREVIEW",
          title: `Xem trước lộ trình [${maLT}]`,
          center: [cLat, cLng],
          pins,
          segments,
          directions,
        },
      });
    }
    if ((path === "/api/itineraries/delete" && method === "POST") || (path.startsWith("/api/itineraries/") && method === "DELETE")) {
      const id = path === "/api/itineraries/delete" ? sVal(body, "MaLT", "id") : decodeURIComponent(path.slice("/api/itineraries/".length));
      return sendJson(res, 200, { ok: true, data: await deleteEntitySafe(db, "LichTrinh", id, { cascade: true, sess }) });
    }
    if (path === "/api/smart/weather" && method === "GET") {
      const w = await fetchNhaTrangWeather(qGet(q, "from"), qGet(q, "to"));
      return sendJson(res, 200, { ok: true, data: w });
    }
    if (path === "/api/smart/insights" && method === "GET") {
      const ds = await loadGisDataset(db);
      const allItins = await db.selectAll("LichTrinh", { order: "MaLT" });
      const allStops = await db.selectAll("ChiTietLichTrinh", { order: "ThuTu" });
      const reqKH = qGet(q, "maKH") || sess.maKH || "";
      let targetCustomer = null;
      if (reqKH) {
        const c = await db.selectOne("KhachHang", { MaKH: reqKH });
        if (c) {
          const lk = await db.selectOne("LoaiKH", { MaLoaiKH: c.MaLoaiKH });
          targetCustomer = { ...c, TenLoaiKH: lk?.TenLoaiKH || "" };
        }
      }
      const insights = analyzeCongestionAndCombos(allItins, allStops, ds, targetCustomer);
      return sendJson(res, 200, { ok: true, data: insights });
    }
    if (path.startsWith("/api/itineraries/") && method === "GET") {
      const rest = path.slice("/api/itineraries/".length);
      const slash = rest.indexOf("/");
      if (slash < 0) return sendJson(res, 200, { ok: true, data: await svc.getItineraryDetail(db, sess, decodeURIComponent(rest)) });
      const id = decodeURIComponent(rest.slice(0, slash));
      const sub = rest.slice(slash + 1);
      const detail = await svc.getItineraryDetail(db, sess, id);
      const ds = await loadGisDataset(db);
      if (sub === "service-suggestions" || sub === "suggest-services" || sub === "services/suggest") {
        const scope = (qGet(q, "scope") || "XP").toUpperCase();
        const type = qGet(q, "type");
        const wardSet = new Set(detail.items.map((s) => s.MaXP).filter(Boolean));
        const wards = ds.wards.filter((w) => wardSet.has(w.MaXP)).map(({ ring, ...r }) => r);
        const suggestions = [];
        for (const p of ds.partners) {
          if (scope === "XP" && !wardSet.has(p.MaXP)) continue;
          if (type && p.MaLoaiDVDK !== type) continue;
          let bestStop = null;
          let bestKm = Infinity;
          for (const stop of detail.items) {
            if (scope === "XP" && stop.MaXP !== p.MaXP) continue;
            const km = haversineKm(stop.ViDo, stop.KinhDo, p.ViDo, p.KinhDo);
            if (km < bestKm) {
              bestKm = km;
              bestStop = stop;
            }
          }
          suggestions.push({
            MaLT: id,
            MaDDDV: bestStop?.MaDDDV || "",
            TenDDDV: bestStop?.TenDDDV || "Cùng khu vực",
            MaXP: p.MaXP,
            TenXP: p.TenXP,
            MaDVDK: p.MaDVDK,
            TenDVDK: p.TenDVDK,
            MaLoaiDVDK: p.MaLoaiDVDK,
            TenLoaiDVDK: p.TenLoaiDVDK,
            ChiPhi: p.ChiPhi,
            KhoangCachKm: Number.isFinite(bestKm) ? roundN(bestKm, 2) : 0,
          });
        }
        return sendJson(res, 200, { ok: true, data: { MaLT: id, suggestions, items: suggestions, stops: detail.items, wards } });
      }
      if (sub === "incident-candidates") {
        const maDD = qGet(q, "maDDDV");
        const cur = ds.destinations.find((d) => d.MaDDDV === maDD);
        const existing = new Set(detail.items.map((x) => x.MaDDDV));
        const cands = ds.destinations
          .filter((d) => !existing.has(d.MaDDDV) && d.MaDDDV !== maDD)
          .map((d) => ({
            ...d,
            KhoangCach: cur ? roundN(haversineKm(cur.ViDo, cur.KinhDo, d.ViDo, d.KinhDo), 2) : 0,
          }))
          .sort((a, b) => {
            const sa = (cur && a.MaXP === cur.MaXP ? 0 : 1) + (cur && a.MaLoaiDDDV === cur.MaLoaiDDDV ? 0 : 1);
            const sb = (cur && b.MaXP === cur.MaXP ? 0 : 1) + (cur && b.MaLoaiDDDV === cur.MaLoaiDDDV ? 0 : 1);
            return sa - sb || a.KhoangCach - b.KhoangCach;
          })
          .slice(0, 10);
        return sendJson(res, 200, { ok: true, data: { candidates: cands, items: cands } });
      }
      if (sub === "conflicts") {
        const issues = [];
        for (const it of detail.items) {
          if (it.NgayThamQuan && (it.NgayThamQuan < detail.NgayBD || it.NgayThamQuan > detail.NgayKT)) {
            issues.push(`${it.TenDDDV}: ngoài kỳ [${detail.NgayBD} – ${detail.NgayKT}]`);
          }
          if (it.GioDen && (timeToMin(it.GioDen) < timeToMin(it.GioMo) || timeToMin(it.GioDen) > timeToMin(it.GioDong))) {
            issues.push(`${it.TenDDDV}: giờ ${it.GioDen} ngoài [${it.GioMo}–${it.GioDong}]`);
          }
        }
        return sendJson(res, 200, {
          ok: true,
          data: { hasConflict: issues.length > 0, issues, message: issues.length ? issues.join("\n") : "Lịch trình hợp lệ, không phát hiện xung đột (R12)." },
        });
      }
    }
    if (path.startsWith("/api/itineraries/") && method === "POST") {
      const rest = path.slice("/api/itineraries/".length);
      const slash = rest.indexOf("/");
      if (slash > 0) {
        const id = decodeURIComponent(rest.slice(0, slash));
        const sub = rest.slice(slash + 1);
        const detail = await svc.getItineraryDetail(db, sess, id);
        if (sub === "optimize") {
          const ds = await loadGisDataset(db);
          const ddMap = Object.fromEntries(ds.destinations.map((d) => [d.MaDDDV, d]));
          const dvMap = Object.fromEntries(ds.partners.map((p) => [p.MaDVDK, p]));
          const opt = optimizeDraftItinerary(detail, detail.items, ddMap, dvMap);
          return sendJson(res, 200, { ok: true, data: await svc.saveItinerary(db, sess, { ...detail, QuangDuong: opt.QuangDuong, ShapeLT: opt.ShapeLT, items: opt.items }) });
        }
        if (sub === "stops/add") {
          const maDD = sVal(body, "MaDDDV");
          const maxOrd = detail.items.reduce((m, x) => Math.max(m, x.ThuTu || 0), 0);
          const nextOrd = parseInt(pick(body, "ThuTu") ?? (maxOrd + 1), 10);
          const newItems = [...detail.items, { MaDDDV: maDD, ThuTu: nextOrd, NgayThamQuan: detail.NgayBD, GioDen: "08:00", SoLuongVeDDDV: parseInt(pick(body, "SoLuongVeDDDV") ?? 1, 10) }];
          return sendJson(res, 200, { ok: true, data: await svc.saveItinerary(db, sess, { ...detail, items: newItems }) });
        }
        if (sub === "stops/delete") {
          const maDD = sVal(body, "MaDDDV");
          const newItems = detail.items.filter((x) => x.MaDDDV !== maDD);
          return sendJson(res, 200, { ok: true, data: await svc.saveItinerary(db, sess, { ...detail, items: newItems }) });
        }
        if (sub === "services/book" || sub === "book-service") {
          return sendJson(res, 200, { ok: true, data: await svc.bookService(db, sess, id, body) });
        }
        if (sub === "incident") {
          const maDD = sVal(body, "MaDDDV");
          const action = sVal(body, "phuongAn").toUpperCase();
          const alt = sVal(body, "MaDDDVThayThe");
          if (action === "HUY" || !alt) {
            const newItems = detail.items.filter((x) => x.MaDDDV !== maDD);
            return sendJson(res, 200, { ok: true, data: await svc.saveItinerary(db, sess, { ...detail, items: newItems }) });
          }
          if (alt === maDD) throw new ApiError("Điểm đến thay thế phải khác điểm đến bị sự cố!", 400);
          if (!(await db.selectOne("DiemDenDichVu", { MaDDDV: alt }))) throw new ApiError(`Điểm đến thay thế [${alt}] không tồn tại!`, 400);
          const newItems = detail.items.map((x) => (x.MaDDDV === maDD ? { ...x, MaDDDV: alt } : x));
          return sendJson(res, 200, { ok: true, data: await svc.saveItinerary(db, sess, { ...detail, items: newItems }) });
        }
      }
    }

    // 8. Map & Real GIS
    if (path.startsWith("/api/map/") && method === "GET") {
      return sendJson(res, 200, { ok: true, data: await svc.getMapData(db, sess, decodeURIComponent(path.slice("/api/map/".length))) });
    }
    if (path === "/api/gis/layers" && method === "GET") {
      const ds = await loadGisDataset(db);
      return sendJson(res, 200, {
        ok: true,
        data: {
          isAdmin: sess.role === "Quản trị viên",
          wards: ds.wards.map(({ ring, ...r }) => r),
          destinations: ds.destinations,
          partners: sess.role === "Quản trị viên" ? ds.partners : [],
        },
      });
    }
    if (path === "/api/gis/wards" && method === "GET") {
      const ds = await loadGisDataset(db);
      return sendJson(res, 200, { ok: true, data: ds.wards.map(({ ring, ...r }) => r) });
    }
    if (path.startsWith("/api/gis/ward/") && method === "GET") {
      return sendJson(res, 200, { ok: true, data: await gisWard(db, decodeURIComponent(path.slice("/api/gis/ward/".length))) });
    }
    if (path === "/api/gis/locate" && method === "GET") {
      return sendJson(res, 200, { ok: true, data: await gisLocate(db, toNum(qGet(q, "lat"), NaN), toNum(qGet(q, "lng") || qGet(q, "lon"), NaN)) });
    }
    if (path === "/api/gis/buffer" && method === "GET") {
      const inc = qGet(q, "includeDv") === "1" || qGet(q, "includeDv").toLowerCase() === "true";
      return sendJson(res, 200, {
        ok: true,
        data: await gisBuffer(db, toNum(qGet(q, "lat"), NaN), toNum(qGet(q, "lng") || qGet(q, "lon"), NaN), toNum(qGet(q, "radiusKm") || qGet(q, "radius"), 2), inc, sess.role),
      });
    }
    if (path === "/api/gis/measure" && (method === "GET" || method === "POST")) {
      const pts = Array.isArray(body.points) ? body.points.map((p) => (Array.isArray(p) ? p : [toNum(p.lat), toNum(p.lng ?? p.lon)])) : [];
      return sendJson(res, 200, { ok: true, data: gisMeasure(pts) });
    }
    if (path === "/api/gis/route" && (method === "GET" || method === "POST")) {
      const fromLat = toNum(qGet(q, "fromLat") || pick(body, "fromLat"), NaN);
      const fromLng = toNum(qGet(q, "fromLng") || pick(body, "fromLng"), NaN);
      const toLat = toNum(qGet(q, "toLat") || pick(body, "toLat"), NaN);
      const toLng = toNum(qGet(q, "toLng") || pick(body, "toLng"), NaN);
      if (![fromLat, fromLng, toLat, toLng].every(Number.isFinite)) {
        throw new ApiError("Vui lòng chọn tọa độ điểm đi và điểm đến hợp lệ.", 400);
      }
      const sp = shortestPath(fromLat, fromLng, toLat, toLng);
      const speed = sp.kind === "cable" ? 18 : sp.kind === "sea" ? 22 : 28;
      const minutes = Math.max(2, Math.round((sp.km / speed) * 60));
      return sendJson(res, 200, { ok: true, data: { ...sp, minutes } });
    }
    if (path === "/api/gis/routes-batch" && method === "POST") {
      const fromLat = toNum(pick(body, "fromLat"), NaN);
      const fromLng = toNum(pick(body, "fromLng"), NaN);
      const targets = Array.isArray(body.targets) ? body.targets.slice(0, 40) : [];
      if (!Number.isFinite(fromLat) || !Number.isFinite(fromLng)) {
        throw new ApiError("Thiếu tọa độ điểm xuất phát hợp lệ.", 400);
      }
      const results = targets.map((t) => {
        const toLat = toNum(t?.lat, NaN);
        const toLng = toNum(t?.lng, NaN);
        if (!Number.isFinite(toLat) || !Number.isFinite(toLng)) {
          return { km: 0, minutes: 2, streets: ["Tuyến đường Nha Trang"], pts: [] };
        }
        const sp = shortestPath(fromLat, fromLng, toLat, toLng);
        const speed = sp.kind === "cable" ? 18 : sp.kind === "sea" ? 22 : 28;
        const minutes = Math.max(2, Math.round((sp.km / speed) * 60));
        return { ...sp, minutes };
      });
      return sendJson(res, 200, { ok: true, data: results });
    }
    if (path === "/api/gis/live-location" && method === "POST") {
      return sendJson(res, 200, { ok: true, data: await svc.upsertLiveLocation(db, sess, body) });
    }
    if (path === "/api/gis/live-locations" && method === "GET") {
      return sendJson(res, 200, { ok: true, data: await svc.getLiveLocations(db, sess) });
    }
    if (path === "/api/gis/export" && method === "GET") {
      const fmt = qGet(q, "format") || "geojson";
      const mode = qGet(q, "mode") || "DD_ALL";
      const md = await svc.getMapData(db, sess, mode);
      const features = [];
      for (const mk of md.pins || md.markers || []) {
        features.push({
          type: "Feature",
          geometry: { type: "Point", coordinates: [toNum(mk.lng ?? mk.KinhDo, 109.1943), toNum(mk.lat ?? mk.ViDo, 12.2451)] },
          properties: { name: mk.title || mk.TenDDDV || mk.TenDVDK || mk.TenXP || "", ...mk },
        });
      }
      if (md.lt && md.lt.ShapeLT) {
        const line = parseWktLineString(md.lt.ShapeLT).map(([la, lo]) => [lo, la]);
        if (line.length >= 2) features.push({ type: "Feature", geometry: { type: "LineString", coordinates: line }, properties: { name: md.lt.MaLT } });
      }
      const exp = buildGisExport(fmt, mode, { features });
      res.writeHead(200, {
        "Content-Type": exp.mime,
        "Content-Disposition": `attachment; filename="${exp.filename}"`,
        "Cache-Control": "no-store",
      });
      return res.end(exp.content);
    }

    // 9. Stats & Reports
    if (path === "/api/stats" && method === "GET") {
      return sendJson(res, 200, { ok: true, data: await svc.getStats(db, sess, qGet(q, "code"), qGet(q, "from"), qGet(q, "to"), qGet(q, "year")) });
    }
    if (path === "/api/stats/csv" && method === "GET") {
      const st = await svc.getStats(db, sess, qGet(q, "code"), qGet(q, "from"), qGet(q, "to"), qGet(q, "year"));
      const cols = st.columns && st.columns.length ? st.columns : st.rows.length ? Object.keys(st.rows[0]) : [];
      const csvLines = [cols.join(","), ...st.rows.map((r) => cols.map((c) => `"${String(r[c] ?? "").replace(/"/g, '""')}"`).join(","))];
      res.writeHead(200, {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="ThongKe_${st.code}.csv"`,
      });
      return res.end("\uFEFF" + csvLines.join("\r\n"));
    }
    if ((path === "/api/report" || path === "/api/reports") && method === "GET") {
      const type = qGet(q, "type") || "summary";
      const id = qGet(q, "id") || "LT001";
      if (type === "itinerary" || type === "cost_estimate" || type === "voucher") {
        const detail = await svc.getItineraryDetail(db, sess, id);
        let suggestions = [];
        if (type === "cost_estimate" || type === "voucher") {
          const ds = await loadGisDataset(db);
          const wardSet = new Set(detail.items.map((s) => s.MaXP).filter(Boolean));
          for (const p of ds.partners.filter((x) => wardSet.has(x.MaXP))) {
            let bestStop = null;
            let bestKm = Infinity;
            for (const s of detail.items) {
              if (s.MaXP !== p.MaXP) continue;
              const km = haversineKm(s.ViDo, s.KinhDo, p.ViDo, p.KinhDo);
              if (km < bestKm) {
                bestKm = km;
                bestStop = s;
              }
            }
            suggestions.push({
              MaDDDV: bestStop?.MaDDDV || "",
              TenDDDV: bestStop?.TenDDDV || "Cùng khu vực",
              MaXP: p.MaXP,
              TenXP: p.TenXP,
              MaDVDK: p.MaDVDK,
              TenDVDK: p.TenDVDK,
              TenLoaiDVDK: p.TenLoaiDVDK,
              ChiPhi: p.ChiPhi,
              KhoangCachKm: Number.isFinite(bestKm) ? roundN(bestKm, 2) : 0,
            });
          }
        }
        return sendJson(res, 200, {
          ok: true,
          data: {
            reportType: type,
            itinerary: detail.itinerary,
            stops: detail.items,
            items: detail.items,
            suggestions,
          },
        });
      }
      return sendJson(res, 200, {
        ok: true,
        data: {
          reportType: "summary",
          stats: await svc.getStats(db, sess, qGet(q, "code") || "TK01", qGet(q, "from"), qGet(q, "to"), qGet(q, "year")),
        },
      });
    }

    // Hybrid AI Assistant (Google Gemini Interactions + automatic NLU fallback)
    if (path === "/api/ai/status" && method === "GET") {
      return reply(200, { ok: true, data: getGeminiStatus() });
    }
    if (path === "/api/ai/assist" && method === "POST") {
      const data = await runHybridGeminiAssist(db, sess, body);
      return reply(200, { ok: true, data });
    }

    throw new ApiError(`Không tìm thấy endpoint: ${method} ${path}`, 404);
  } catch (err) {
    const status = err instanceof ApiError ? err.statusCode : 500;
    return sendJson(res, status, { ok: false, error: err.message || String(err) });
  }
}
