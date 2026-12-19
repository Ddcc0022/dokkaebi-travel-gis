import crypto from "node:crypto";
import { ApiError, generateNextCode } from "./_db.mjs";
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
  appendRoutedLeg,
  diffDaysInclusive,
  enrichItineraryStops,
  formatMoney,
  minToTime,
  optimizeDraftItinerary,
  shortestPath,
  summarizeItineraryCosts,
  timeToMin,
} from "./_algorithms.mjs";

const SESSION_SECRET = process.env.SESSION_SECRET || "dokkaebi-travel-maritime-studio-v9-secret";

function b64u(str) {
  return Buffer.from(str, "utf8").toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function unb64u(str) {
  let s = str.replace(/-/g, "+").replace(/_/g, "/");
  while (s.length % 4) s += "=";
  return Buffer.from(s, "base64").toString("utf8");
}

export function signSessionCookie(sess) {
  const payload = b64u(JSON.stringify(sess));
  const sig = crypto.createHmac("sha256", SESSION_SECRET).update(payload).digest("base64url");
  return `${payload}.${sig}`;
}

export function verifySessionCookie(raw) {
  if (!raw || !raw.includes(".")) return null;
  const [payload, sig] = raw.split(".", 2);
  const expected = crypto.createHmac("sha256", SESSION_SECRET).update(payload).digest("base64url");
  if (sig !== expected) return null;
  try {
    return JSON.parse(unb64u(payload));
  } catch {
    return null;
  }
}

export function hashPassword(password, fixedSalt = null) {
  const pw = String(password || "");
  const salt = fixedSalt || crypto.randomBytes(8).toString("hex");
  const digest = crypto.createHash("sha256").update(`${salt}:${pw}`, "utf8").digest("hex");
  return `sha256:${salt}:${digest}`;
}

export function verifyPassword(password, storedHash) {
  const pw = String(password || "");
  const raw = String(storedHash || "").trim();
  if (!pw || !raw) return false;
  const parts = raw.split(":");
  if (parts.length !== 3 || parts[0] !== "sha256") return false;
  const [, salt, hex] = parts;
  const actual = crypto.createHash("sha256").update(`${salt}:${pw}`, "utf8").digest("hex");
  if (actual.length !== hex.length) return false;
  return crypto.timingSafeEqual(Buffer.from(actual, "utf8"), Buffer.from(hex, "utf8"));
}

export function normalizeUsername(u) {
  return String(u || "").trim().toLowerCase();
}

export function parseCookieSession(req) {
  const hdrToken = String(req.headers?.["x-dkt-token"] || "").trim();
  if (hdrToken) {
    const s = verifySessionCookie(hdrToken);
    if (s && s.role) return s;
  }
  const auth = String(req.headers?.authorization || "").trim();
  if (auth.toLowerCase().startsWith("bearer ")) {
    const s = verifySessionCookie(auth.slice(7).trim());
    if (s && s.role) return s;
  }
  const raw = req.headers?.cookie || "";
  for (const part of raw.split(";")) {
    const idx = part.indexOf("=");
    if (idx > 0 && part.slice(0, idx).trim() === "dkt_session") {
      const s = verifySessionCookie(decodeURIComponent(part.slice(idx + 1).trim()));
      if (s && s.role) return s;
    }
  }
  return { identifier: "", username: "", role: "", id: "", maNV: "", maKH: "", hoTen: "", title: "", maLoai: "" };
}

export function toPublicUser(s) {
  const isLoggedIn = Boolean(s && s.role);
  return {
    isLoggedIn,
    role: s?.role || "",
    name: s?.hoTen || "",
    hoTen: s?.hoTen || "",
    id: s?.id || "",
    identifier: s?.identifier || "",
    username: s?.username || s?.identifier || "",
    maNV: s?.maNV || "",
    maKH: s?.maKH || "",
    title: s?.title || "",
    maLoai: s?.maLoai || "",
    isAdmin: s?.role === "Quản trị viên",
    isNV: s?.role === "Nhân viên",
    isKH: s?.role === "Khách hàng",
    isGuest: s?.role === "Khách vãng lai",
  };
}

function requireLoggedIn(sess) {
  if (!sess || !sess.role) throw new ApiError("Vui lòng đăng nhập hoặc chọn Khách vãng lai để tiếp tục.", 401);
}

function requireAdmin(sess) {
  requireLoggedIn(sess);
  if (sess.role !== "Quản trị viên") throw new ApiError("Chức năng này chỉ dành cho Quản trị viên.", 403);
}

function requireStaffOrAdmin(sess) {
  requireLoggedIn(sess);
  if (sess.role !== "Quản trị viên" && sess.role !== "Nhân viên") {
    throw new ApiError("Chức năng này chỉ dành cho Quản trị viên hoặc Nhân viên.", 403);
  }
}

function pick(obj, ...keys) {
  if (!obj) return undefined;
  const lowerMap = {};
  for (const [k, v] of Object.entries(obj)) lowerMap[k.toLowerCase()] = v;
  for (const k of keys) {
    if (obj[k] !== undefined) return obj[k];
    if (lowerMap[k.toLowerCase()] !== undefined) return lowerMap[k.toLowerCase()];
  }
  return undefined;
}

function strVal(obj, ...keys) {
  const v = pick(obj, ...keys);
  return v === null || v === undefined ? "" : String(v).trim();
}

export async function login(db, identifier, password) {
  const id = String(identifier || "").trim();
  const pw = String(password || "");
  if (!id || !pw) throw new ApiError("Vui lòng nhập đầy đủ Tên đăng nhập và Mật khẩu!", 400);

  const [tks, nvs, loaiNvs, khs, loaiKhs] = await Promise.all([
    db.selectAll("sys_TaiKhoan"),
    db.selectAll("NhanVien"),
    db.selectAll("LoaiNV"),
    db.selectAll("KhachHang"),
    db.selectAll("LoaiKH"),
  ]);
  const lnvMap = Object.fromEntries(loaiNvs.map((l) => [l.MaLoaiNV, l.TenLoaiNV]));
  const lkhMap = Object.fromEntries(loaiKhs.map((l) => [l.MaLoaiKH, l.TenLoaiKH]));
  const idLow = id.toLowerCase();

  let tk = tks.find((t) => String(t.TenDangNhap || "").toLowerCase() === idLow);
  let nv = tk && tk.MaNV ? nvs.find((n) => n.MaNV === tk.MaNV) : null;
  let kh = tk && tk.MaKH ? khs.find((k) => k.MaKH === tk.MaKH) : null;

  if (!tk) {
    nv = nvs.find((n) => n.MaNV.toUpperCase() === id.toUpperCase());
    if (nv) tk = tks.find((t) => t.MaNV === nv.MaNV);
  }
  if (!tk && !nv) {
    kh = khs.find(
      (k) =>
        k.MaKH.toUpperCase() === id.toUpperCase() ||
        (k.SDT && k.SDT.trim() === id) ||
        (k.Gmail && k.Gmail.trim().toLowerCase() === idLow)
    );
    if (kh) tk = tks.find((t) => t.MaKH === kh.MaKH);
  }

  if (!tk || !verifyPassword(pw, tk.MatKhauHash)) {
    throw new ApiError("Tên đăng nhập hoặc mật khẩu không chính xác!", 401);
  }
  if (tk.TrangThai === "Tạm khóa") {
    throw new ApiError("Tài khoản của bạn hiện đang bị tạm khóa. Vui lòng liên hệ Quản trị viên!", 403);
  }

  try {
    await db.updateWhere("sys_TaiKhoan", { TenDangNhap: tk.TenDangNhap }, { LanDangNhapCuoi: new Date().toISOString() });
  } catch {
    // non-fatal timestamp update
  }

  if (nv) {
    const tenLoai = lnvMap[nv.MaLoaiNV] || nv.MaLoaiNV;
    const isAdm = nv.MaLoaiNV === "LNV01" || tenLoai.toLowerCase().includes("quản trị");
    const sess = {
      identifier: tk.TenDangNhap,
      username: tk.TenDangNhap,
      role: isAdm ? "Quản trị viên" : "Nhân viên",
      id: nv.MaNV,
      maNV: nv.MaNV,
      maKH: "",
      hoTen: `${nv.HoNV} ${nv.TenNV}`.trim(),
      title: tenLoai,
      maLoai: nv.MaLoaiNV,
    };
    return { user: toPublicUser(sess), _cookie: sess };
  }

  if (kh) {
    const sess = {
      identifier: tk.TenDangNhap,
      username: tk.TenDangNhap,
      role: "Khách hàng",
      id: kh.MaKH,
      maNV: "",
      maKH: kh.MaKH,
      hoTen: `${kh.HoKH} ${kh.TenKH}`.trim(),
      title: lkhMap[kh.MaLoaiKH] || "Thành viên",
      maLoai: kh.MaLoaiKH,
    };
    return { user: toPublicUser(sess), _cookie: sess };
  }

  throw new ApiError("Tài khoản chưa liên kết hồ sơ hợp lệ!", 401);
}

export async function changePassword(db, sess, oldPassword, newPassword) {
  requireLoggedIn(sess);
  if (sess.role === "Khách vãng lai") throw new ApiError("Khách vãng lai không có tài khoản đổi mật khẩu.", 403);
  const oldPw = String(oldPassword || "");
  const newPw = String(newPassword || "");
  if (!oldPw || !newPw) throw new ApiError("Vui lòng nhập đầy đủ mật khẩu hiện tại và mật khẩu mới.", 400);
  if (newPw.length < 6) throw new ApiError("Mật khẩu mới phải có tối thiểu 6 ký tự.", 400);

  const tks = await db.selectAll("sys_TaiKhoan");
  const tk =
    tks.find((t) => String(t.TenDangNhap || "").toLowerCase() === String(sess.username || "").toLowerCase()) ||
    tks.find((t) => (sess.maNV && t.MaNV === sess.maNV) || (sess.maKH && t.MaKH === sess.maKH));
  if (!tk || !verifyPassword(oldPw, tk.MatKhauHash)) {
    throw new ApiError("Mật khẩu hiện tại không chính xác!", 400);
  }
  await db.updateWhere("sys_TaiKhoan", { TenDangNhap: tk.TenDangNhap }, { MatKhauHash: hashPassword(newPw) });
  return { message: "Đổi mật khẩu thành công!" };
}

export async function upsertLiveLocation(db, sess, body) {
  requireLoggedIn(sess);
  const lat = toNum(pick(body, "lat", "ViDo"), NaN);
  const lng = toNum(pick(body, "lng", "lon", "KinhDo"), NaN);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    throw new ApiError("Tọa độ GPS không hợp lệ.", 400);
  }
  const acc = Math.max(1, toNum(pick(body, "accuracy", "DoChinhXac"), 15));
  const spd = Math.max(0, toNum(pick(body, "speed", "TocDoKmh"), 0));
  const hdg = toNum(pick(body, "heading", "HuongDi"), 0);
  const maLT = strVal(body, "maLT", "MaLT") || null;
  const deviceId = strVal(body, "deviceId", "MaPhien").replace(/[^a-zA-Z0-9_:-]/g, "").slice(0, 40);
  const maPhien =
    sess.role === "Khách hàng"
      ? `KH:${sess.maKH}`
      : sess.role === "Quản trị viên" || sess.role === "Nhân viên"
        ? `NV:${sess.maNV}`
        : `GUEST:${deviceId || "WEB"}`;

  const row = {
    MaPhien: maPhien,
    TenDangNhap: sess.username || "guest",
    HoTen: sess.hoTen || "Khách tham quan",
    VaiTro: sess.role,
    MaLT: maLT,
    ViDo: roundN(lat, 6),
    KinhDo: roundN(lng, 6),
    DoChinhXac: roundN(acc, 1),
    TocDoKmh: roundN(spd, 1),
    HuongDi: roundN(hdg, 1),
    CapNhatLuc: new Date().toISOString(),
  };
  await db.upsert("sys_ViTriLive", row, "MaPhien");
  return row;
}

export async function getLiveLocations(db, sess) {
  requireLoggedIn(sess);
  const rows = await db.selectAll("sys_ViTriLive");
  const cutoff = Date.now() - 30 * 60_000;
  const active = rows
    .filter((r) => {
      const ts = Date.parse(r.CapNhatLuc || "");
      return Number.isFinite(ts) ? ts >= cutoff : true;
    })
    .sort((a, b) => String(b.CapNhatLuc || "").localeCompare(String(a.CapNhatLuc || "")));

  if (sess.role === "Quản trị viên" || sess.role === "Nhân viên") {
    return active;
  }
  const ownPrefix = sess.role === "Khách hàng" ? `KH:${sess.maKH}` : "GUEST:";
  return active.filter((r) => (sess.role === "Khách hàng" ? r.MaPhien === ownPrefix : String(r.MaPhien || "").startsWith("GUEST:")));
}

export function guestLogin() {
  const sess = {
    identifier: "guest",
    username: "guest",
    role: "Khách vãng lai",
    id: "GUEST",
    maNV: "",
    maKH: "",
    hoTen: "Khách tham quan",
    title: "Khách vãng lai",
    maLoai: "",
  };
  return { user: toPublicUser(sess), _cookie: sess };
}

export async function getLookups(db, sess = null) {
  const role = sess?.role || "";
  const isStaffOrAdm = role === "Quản trị viên" || role === "Nhân viên";
  const isKH = role === "Khách hàng";

  const [ds, loaiDD, loaiDV, loaiKH, loaiNV, nvs, khs, lts] = await Promise.all([
    loadGisDataset(db),
    db.selectAll("LoaiDDDV", "MaLoaiDDDV"),
    db.selectAll("LoaiDVDK", "MaLoaiDVDK"),
    db.selectAll("LoaiKH", "MaLoaiKH"),
    db.selectAll("LoaiNV", "MaLoaiNV"),
    isStaffOrAdm || isKH ? db.selectAll("NhanVien", "MaNV") : Promise.resolve([]),
    isStaffOrAdm ? db.selectAll("KhachHang", "MaKH") : (isKH && sess?.maKH ? db.selectWhere("KhachHang", { MaKH: sess.maKH }) : Promise.resolve([])),
    isStaffOrAdm ? db.selectAll("LichTrinh", "MaLT") : (isKH && sess?.maKH ? db.selectWhere("LichTrinh", { MaKH: sess.maKH }, "MaLT") : Promise.resolve([])),
  ]);
  const lnvMap = Object.fromEntries(loaiNV.map((l) => [l.MaLoaiNV, l.TenLoaiNV]));
  const lkhMap = Object.fromEntries(loaiKH.map((l) => [l.MaLoaiKH, l.TenLoaiKH]));
  const scopedKhs = khs;
  const scopedNvs = nvs;

  return {
    xaPhuong: ds.wards.map(({ ring, ...w }) => w),
    loaiDDDV: loaiDD,
    loaiDVDK: loaiDV,
    loaiNV,
    loaiKH,
    nhanVien: scopedNvs.map((n) => ({
      ...n,
      HoTen: `${n.HoNV} ${n.TenNV}`.trim(),
      TenLoaiNV: lnvMap[n.MaLoaiNV] || n.MaLoaiNV,
      VaiTro: n.MaLoaiNV === "LNV01" || String(lnvMap[n.MaLoaiNV] || "").toLowerCase().includes("quản trị") ? "Quản trị viên" : "Nhân viên",
      SoLichTrinh: lts.filter((l) => l.MaNV === n.MaNV).length,
    })),
    khachHang: scopedKhs.map((k) => ({
      ...k,
      HoTen: `${k.HoKH} ${k.TenKH}`.trim(),
      TenLoaiKH: lkhMap[k.MaLoaiKH] || k.MaLoaiKH,
      SoLichTrinh: lts.filter((l) => l.MaKH === k.MaKH).length,
    })),
    diemDen: ds.destinations,
    dvDiKem: ds.partners,
  };
}

export async function getDashboard(db, sess) {
  requireLoggedIn(sess);
  const [ds, lts, cts, ctDvs, khs, nvs, loaiKhs] = await Promise.all([
    loadGisDataset(db),
    db.selectAll("LichTrinh", "MaLT"),
    db.selectAll("ChiTietLichTrinh"),
    db.selectAll("sys_ChiTietDVDK"),
    db.selectAll("KhachHang", "MaKH"),
    db.selectAll("NhanVien", "MaNV"),
    db.selectAll("LoaiKH", "MaLoaiKH"),
  ]);
  const ddMap = Object.fromEntries(ds.destinations.map((d) => [d.MaDDDV, d]));
  const dvMap = Object.fromEntries(ds.partners.map((p) => [p.MaDVDK, p]));
  const nvMap = Object.fromEntries(nvs.map((n) => [n.MaNV, `${n.HoNV} ${n.TenNV}`.trim()]));
  const khMap = Object.fromEntries(khs.map((k) => [k.MaKH, `${k.HoKH} ${k.TenKH}`.trim()]));
  const lkhMap = Object.fromEntries(loaiKhs.map((l) => [l.MaLoaiKH, l.TenLoaiKH]));
  const myKh = sess.role === "Khách hàng" ? khs.find((k) => k.MaKH === sess.maKH) : null;

  const scopedLts = sess.role === "Khách hàng" ? lts.filter((l) => l.MaKH === sess.maKH) : lts;
  const scopedLtSet = new Set(scopedLts.map((l) => l.MaLT));
  const scopedCts = cts.filter((c) => scopedLtSet.has(c.MaLT));
  const scopedCtDvs = ctDvs.filter((b) => scopedLtSet.has(b.MaLT));

  let ticketRev = 0;
  let dvRev = 0;
  for (const c of scopedCts) {
    const d = ddMap[c.MaDDDV];
    const soVe = Math.max(1, parseInt(c.SoLuongVeDDDV, 10) || 1);
    if (d) ticketRev += soVe * d.GiaVe;
  }
  for (const b of scopedCtDvs) {
    const dv = dvMap[b.MaDVDK];
    if (dv) dvRev += Math.max(1, parseInt(b.SoLuongDVDK, 10) || 1) * dv.ChiPhi;
  }
  const totalKm = roundN(scopedLts.reduce((s, l) => s + toNum(l.QuangDuong, 0), 0), 2);
  const ticketTotal = roundN(ticketRev, 0);
  const dvTotal = roundN(dvRev, 0);
  const grandTotal = roundN(ticketTotal + dvTotal, 0);

  // Category & Tier distributions
  const ddByCat = {};
  for (const d of ds.destinations) ddByCat[d.TenLoaiDDDV] = (ddByCat[d.TenLoaiDDDV] || 0) + 1;
  const ltByNv = {};
  for (const l of lts) {
    const k = nvMap[l.MaNV] || l.MaNV;
    ltByNv[k] = (ltByNv[k] || 0) + 1;
  }
  const khByTier = {};
  for (const k of khs) {
    const t = lkhMap[k.MaLoaiKH] || k.MaLoaiKH;
    khByTier[t] = (khByTier[t] || 0) + 1;
  }

  return {
    role: sess.role,
    session: toPublicUser(sess),
    kpis: {
      diemDen: ds.destinations.length,
      dvDiKem: ds.partners.length,
      xaPhuong: ds.wards.length,
      khachHang: khs.length,
      lichTrinh: scopedLts.length,
      tongQuangDuong: totalKm,
      tongTienVe: ticketTotal,
      doanhThuVe: ticketTotal,
      tongTienDVDK: dvTotal,
      doanhThuDVDK: dvTotal,
      tongChiPhi: grandTotal,
      tongDoanhThu: grandTotal,
      luotDatDV: scopedCtDvs.length,
      hangTV: myKh ? (lkhMap[myKh.MaLoaiKH] || myKh.MaLoaiKH) : (sess.title || "Thành viên"),
    },
    charts: {
      ddByCat: Object.entries(ddByCat).map(([label, value]) => ({ label, value })),
      ltByNv: Object.entries(ltByNv).map(([label, value]) => ({ label, value })),
      khByTier: Object.entries(khByTier).map(([label, value]) => ({ label, value })),
    },
    recentItineraries: scopedLts.slice(0, 5).map((l) => ({
      ...l,
      TenKhach: khMap[l.MaKH] || l.MaKH,
      HoTenKH: khMap[l.MaKH] || l.MaKH,
      TenNV: nvMap[l.MaNV] || l.MaNV,
    })),
  };
}

export async function getDestinations(db, q = {}) {
  const ds = await loadGisDataset(db);
  const kw = String(q.kw || "").trim().toLowerCase();
  const loai = String(q.loai || q.maLoaiDDDV || "").trim();
  const xp = String(q.xp || q.maXP || "").trim();
  return ds.destinations.filter((d) => {
    if (loai && d.MaLoaiDDDV !== loai) return false;
    if (xp && d.MaXP !== xp) return false;
    if (kw && !`${d.MaDDDV} ${d.TenDDDV} ${d.TenXP} ${d.TenLoaiDDDV}`.toLowerCase().includes(kw)) return false;
    return true;
  });
}

export async function saveDestination(db, sess, body) {
  requireStaffOrAdmin(sess);
  const isNew = Boolean(pick(body, "isNew"));
  let ma = strVal(body, "MaDDDV");
  if (!ma && isNew) ma = await generateNextCode(db, "DiemDenDichVu", "MaDDDV", "DD", 2);
  if (!ma) throw new ApiError("Vui lòng nhập Mã điểm đến (MaDDDV).", 400);

  const ten = strVal(body, "TenDDDV");
  const maLoai = strVal(body, "MaLoaiDDDV");
  const maXP = strVal(body, "MaXP");
  const gioMo = strVal(body, "GioMo") || "07:00";
  const gioDong = strVal(body, "GioDong") || "18:00";
  const giaVe = toNum(pick(body, "GiaVe"), 0);
  if (!ten || !maLoai || !maXP) throw new ApiError("Vui lòng nhập đủ Tên điểm đến, Loại điểm đến và Xã/Phường.", 400);
  if (gioDong <= gioMo) throw new ApiError("R3: Giờ đóng cửa phải lớn hơn giờ mở cửa!", 400);
  if (giaVe < 0) throw new ApiError("R14: Giá vé điểm đến (GiaVe) phải lớn hơn hoặc bằng 0!", 400);

  let shape = strVal(body, "ShapeDDDV");
  if (!shape && pick(body, "ViDo") !== undefined && pick(body, "KinhDo") !== undefined) {
    shape = formatPointWkt(toNum(pick(body, "ViDo")), toNum(pick(body, "KinhDo")));
  }
  const pt = tryParsePointWkt(shape);
  if (!pt || !isValidNhaTrangCoord(pt.lat, pt.lng)) {
    throw new ApiError("R9: Tọa độ điểm đến phải đúng WKT POINT(KinhDo ViDo) trong khu vực Nha Trang (11.5–12.6, 108.8–109.6)!", 400);
  }
  const loaiRow = await db.selectOne("LoaiDDDV", { MaLoaiDDDV: maLoai });
  if (!loaiRow) throw new ApiError(`Loại điểm đến [${maLoai}] không tồn tại!`, 400);
  const xpRow = await db.selectOne("XaPhuong", { MaXP: maXP });
  if (!xpRow) throw new ApiError(`Xã/Phường [${maXP}] không tồn tại!`, 400);

  const row = {
    MaDDDV: ma,
    MaLoaiDDDV: maLoai,
    MaXP: maXP,
    TenDDDV: ten,
    GioMo: gioMo.slice(0, 5),
    GioDong: gioDong.slice(0, 5),
    ShapeDDDV: formatPointWkt(pt.lat, pt.lng),
    GiaVe: giaVe,
  };
  const exists = await db.selectOne("DiemDenDichVu", { MaDDDV: ma });
  if (exists && !isNew) await db.updateWhere("DiemDenDichVu", { MaDDDV: ma }, row);
  else if (exists && isNew) throw new ApiError(`Mã điểm đến [${ma}] đã tồn tại.`, 400);
  else await db.insert("DiemDenDichVu", row);
  return { message: `Đã lưu điểm đến ${ma} — ${ten}.`, MaDDDV: ma };
}

export async function getCustomers(db, sess, q = {}) {
  requireStaffOrAdmin(sess);
  const [khs, loais, lts] = await Promise.all([
    db.selectAll("KhachHang", "MaKH"),
    db.selectAll("LoaiKH", "MaLoaiKH"),
    db.selectAll("LichTrinh", "MaLT"),
  ]);
  const lMap = Object.fromEntries(loais.map((l) => [l.MaLoaiKH, l.TenLoaiKH]));
  const kw = String(q.kw || "").trim().toLowerCase();
  const yr = new Date().getFullYear();
  return khs
    .map((k) => {
      const birthYr = k.NgaySinh ? parseInt(String(k.NgaySinh).slice(0, 4), 10) : yr;
      const soLt = lts.filter((l) => l.MaKH === k.MaKH).length;
      return {
        ...k,
        HoTen: `${k.HoKH} ${k.TenKH}`.trim(),
        Tuoi: Number.isFinite(birthYr) ? Math.max(0, yr - birthYr) : null,
        TenLoaiKH: lMap[k.MaLoaiKH] || k.MaLoaiKH,
        SoLichTrinh: soLt,
      };
    })
    .filter((k) => !kw || `${k.MaKH} ${k.HoTen} ${k.SDT || ""} ${k.Gmail || ""}`.toLowerCase().includes(kw));
}

export async function getCustomerDetail(db, sess, maKH) {
  requireLoggedIn(sess);
  if (sess.role === "Khách hàng" && sess.maKH !== maKH) {
    throw new ApiError("Bạn chỉ được xem hồ sơ của chính mình.", 403);
  }
  const kh = await db.selectOne("KhachHang", { MaKH: maKH });
  if (!kh) throw new ApiError(`Không tìm thấy khách hàng [${maKH}].`, 404);
  const [loais, lts, nvs, cts, ctDvs, ds] = await Promise.all([
    db.selectAll("LoaiKH"),
    db.selectWhere("LichTrinh", { MaKH: maKH }, "MaLT"),
    db.selectAll("NhanVien"),
    db.selectAll("ChiTietLichTrinh"),
    db.selectAll("sys_ChiTietDVDK"),
    loadGisDataset(db),
  ]);
  const lMap = Object.fromEntries(loais.map((l) => [l.MaLoaiKH, l.TenLoaiKH]));
  const nvMap = Object.fromEntries(nvs.map((n) => [n.MaNV, `${n.HoNV} ${n.TenNV}`.trim()]));
  const ddMap = Object.fromEntries(ds.destinations.map((d) => [d.MaDDDV, d]));
  const dvMap = Object.fromEntries(ds.partners.map((p) => [p.MaDVDK, p]));
  const trips = lts
    .map((l) => {
      const myCts = cts.filter((c) => c.MaLT === l.MaLT);
      const myDvs = ctDvs.filter((b) => b.MaLT === l.MaLT);
      const summary = summarizeItineraryCosts(myCts, ddMap, dvMap, myDvs);
      return {
        ...l,
        TenNV: nvMap[l.MaNV] || l.MaNV || "",
        HoTenNV: nvMap[l.MaNV] || l.MaNV || "",
        SoNgay: diffDaysInclusive(l.NgayBD, l.NgayKT),
        SoDiemDen: summary.count,
        TongTienVe: summary.tongVe,
        TongTienDVDK: summary.tongDv,
        TongChiPhi: summary.tongVe + summary.tongDv,
        TongThoiGianThamQuan: summary.tongTg,
      };
    })
    .sort((a, b) => String(b.NgayBD || "").localeCompare(String(a.NgayBD || "")) || String(b.MaLT || "").localeCompare(String(a.MaLT || "")));
  const yr = new Date().getFullYear();
  const birthYr = kh.NgaySinh ? parseInt(String(kh.NgaySinh).slice(0, 4), 10) : yr;
  return {
    customer: {
      ...kh,
      HoTen: `${kh.HoKH} ${kh.TenKH}`.trim(),
      Tuoi: Number.isFinite(birthYr) ? Math.max(0, yr - birthYr) : null,
      TenLoaiKH: lMap[kh.MaLoaiKH] || kh.MaLoaiKH,
      SoLichTrinh: trips.length,
    },
    trips,
    itineraries: trips,
  };
}

export async function saveCustomer(db, sess, body, allowSelfRegister = false) {
  if (!allowSelfRegister) requireLoggedIn(sess);
  const isNew = allowSelfRegister || Boolean(pick(body, "isNew"));
  let ma = strVal(body, "MaKH");
  if (!ma && isNew) ma = await generateNextCode(db, "KhachHang", "MaKH", "KH", 3);
  if (!allowSelfRegister && sess.role === "Khách hàng" && ma !== sess.maKH) {
    throw new ApiError("Bạn chỉ có thể cập nhật hồ sơ cá nhân của chính mình.", 403);
  }

  const ho = strVal(body, "HoKH");
  const ten = strVal(body, "TenKH");
  const ngaySinh = strVal(body, "NgaySinh") || null;
  const diaChi = strVal(body, "DiaChi") || null;
  const sdt = strVal(body, "SDT");
  const gt = strVal(body, "GioiTinh") || "Nam";
  const gmail = strVal(body, "Gmail");
  const maLoai = allowSelfRegister ? "TH" : strVal(body, "MaLoaiKH") || "TH";

  if (!ho || !ten || !sdt || !gmail) throw new ApiError("Vui lòng nhập đủ Họ, Tên, SĐT và Gmail.", 400);
  if (!["Nam", "Nữ", "Khác"].includes(gt)) throw new ApiError("R5: Giới tính khách hàng chỉ được là 'Nam', 'Nữ' hoặc 'Khác'!", 400);
  if (ngaySinh && ngaySinh >= new Date().toISOString().slice(0, 10)) {
    throw new ApiError("R6: Ngày sinh khách hàng phải nhỏ hơn ngày hiện tại!", 400);
  }
  if (!gmail.includes("@")) throw new ApiError("R7: Địa chỉ Gmail không hợp lệ (phải chứa ký tự '@')!", 400);

  const allKh = await db.selectAll("KhachHang");
  if (allKh.some((x) => x.MaKH !== ma && x.SDT === sdt)) throw new ApiError(`R7: Số điện thoại [${sdt}] đã tồn tại trên hệ thống!`, 400);
  if (allKh.some((x) => x.MaKH !== ma && String(x.Gmail || "").toLowerCase() === gmail.toLowerCase())) {
    throw new ApiError(`R7: Địa chỉ Gmail [${gmail}] đã tồn tại trên hệ thống!`, 400);
  }
  const lk = await db.selectOne("LoaiKH", { MaLoaiKH: maLoai });
  if (!lk) throw new ApiError(`Hạng thành viên [${maLoai}] không tồn tại!`, 400);

  const row = { MaKH: ma, MaLoaiKH: maLoai, HoKH: ho, TenKH: ten, NgaySinh: ngaySinh, DiaChi: diaChi, SDT: sdt, GioiTinh: gt, Gmail: gmail };
  const exists = await db.selectOne("KhachHang", { MaKH: ma });
  let createdUsername = "";

  if (allowSelfRegister) {
    const rawUser = normalizeUsername(strVal(body, "TenDangNhap", "tenDangNhap", "username"));
    const matKhau = strVal(body, "MatKhau", "matKhau", "password");
    const xacNhan = strVal(body, "XacNhanMatKhau", "xacNhanMatKhau", "confirmPassword");
    if (!/^[a-z0-9_.-]{3,32}$/.test(rawUser)) {
      throw new ApiError("Tên đăng nhập phải gồm 3–32 ký tự chữ thường, số hoặc dấu '.', '_', '-'.", 400);
    }
    if (matKhau.length < 6) throw new ApiError("Mật khẩu đăng ký phải có tối thiểu 6 ký tự.", 400);
    if (xacNhan && xacNhan !== matKhau) throw new ApiError("Mật khẩu xác nhận không khớp.", 400);
    const tks = await db.selectAll("sys_TaiKhoan");
    if (tks.some((t) => normalizeUsername(t.TenDangNhap) === rawUser)) {
      throw new ApiError(`Tên đăng nhập [${rawUser}] đã tồn tại trên hệ thống!`, 400);
    }
    if (exists) throw new ApiError(`Mã khách hàng [${ma}] đã tồn tại.`, 400);
    await db.insert("KhachHang", row);
    try {
      await db.insert("sys_TaiKhoan", {
        TenDangNhap: rawUser,
        MatKhauHash: hashPassword(matKhau),
        LoaiTK: "KH",
        MaNV: null,
        MaKH: ma,
        TrangThai: "Hoạt động",
      });
    } catch (err) {
      try {
        await db.deleteWhere("KhachHang", { MaKH: ma });
      } catch {}
      throw err;
    }
    createdUsername = rawUser;
  } else {
    if (exists && !isNew) await db.updateWhere("KhachHang", { MaKH: ma }, row);
    else if (exists && isNew) throw new ApiError(`Mã khách hàng [${ma}] đã tồn tại.`, 400);
    else {
      await db.insert("KhachHang", row);
      const rawUser = normalizeUsername(strVal(body, "TenDangNhap", "tenDangNhap", "username") || ma);
      const matKhau = strVal(body, "MatKhau", "matKhau", "password") || "123456";
      try {
        await db.insert("sys_TaiKhoan", {
          TenDangNhap: rawUser,
          MatKhauHash: hashPassword(matKhau),
          LoaiTK: "KH",
          MaNV: null,
          MaKH: ma,
          TrangThai: "Hoạt động",
        });
      } catch {}
      createdUsername = rawUser;
    }
  }

  return {
    message: allowSelfRegister
      ? `Đăng ký thành công! Vui lòng đăng nhập bằng tài khoản [${createdUsername}].`
      : `Đã lưu khách hàng ${ma} — ${ho} ${ten}.`,
    MaKH: ma,
    TenDangNhap: createdUsername,
  };
}

export async function extendMembership(db, sess, body) {
  requireLoggedIn(sess);
  let maKH = strVal(body, "MaKH");
  if (sess.role === "Khách hàng") maKH = sess.maKH;
  const maLoai = strVal(body, "MaLoaiKH");
  if (!maKH || !maLoai) throw new ApiError("Vui lòng chọn khách hàng và hạng thành viên mới.", 400);
  const lk = await db.selectOne("LoaiKH", { MaLoaiKH: maLoai });
  if (!lk) throw new ApiError(`Hạng thành viên [${maLoai}] không tồn tại trong danh mục LoaiKH!`, 400);
  await db.updateWhere("KhachHang", { MaKH: maKH }, { MaLoaiKH: maLoai });
  return { message: `Đã nâng hạng thành viên cho ${maKH} thành ${lk.TenLoaiKH}.`, MaKH: maKH, MaLoaiKH: maLoai };
}

export async function getItineraries(db, sess, q = {}) {
  requireLoggedIn(sess);
  if (sess.role === "Khách vãng lai") throw new ApiError("Khách vãng lai không xem danh sách lịch trình cá nhân.", 403);
  const [lts, cts, ctDvs, ds, khs, nvs] = await Promise.all([
    db.selectAll("LichTrinh", "MaLT"),
    db.selectAll("ChiTietLichTrinh"),
    db.selectAll("sys_ChiTietDVDK"),
    loadGisDataset(db),
    db.selectAll("KhachHang"),
    db.selectAll("NhanVien"),
  ]);
  const ddMap = Object.fromEntries(ds.destinations.map((d) => [d.MaDDDV, d]));
  const dvMap = Object.fromEntries(ds.partners.map((p) => [p.MaDVDK, p]));
  const khMap = Object.fromEntries(khs.map((k) => [k.MaKH, `${k.HoKH} ${k.TenKH}`.trim()]));
  const nvMap = Object.fromEntries(nvs.map((n) => [n.MaNV, `${n.HoNV} ${n.TenNV}`.trim()]));
  const kw = String(q.kw || "").trim().toLowerCase();

  return lts
    .filter((l) => (sess.role === "Khách hàng" ? l.MaKH === sess.maKH : true))
    .map((l) => {
      const myCts = cts.filter((c) => c.MaLT === l.MaLT);
      const myDvs = ctDvs.filter((b) => b.MaLT === l.MaLT);
      const summary = summarizeItineraryCosts(myCts, ddMap, dvMap, myDvs);
      return {
        ...l,
        TenKhach: khMap[l.MaKH] || l.MaKH,
        HoTenKH: khMap[l.MaKH] || l.MaKH,
        TenKH: khMap[l.MaKH] || l.MaKH,
        HoTenNV: nvMap[l.MaNV] || l.MaNV,
        TenNV: nvMap[l.MaNV] || l.MaNV,
        SoNgay: diffDaysInclusive(l.NgayBD, l.NgayKT),
        SoDiemDen: summary.count,
        TongTienVe: summary.tongVe,
        TongTienDVDK: summary.tongDv,
        TongChiPhi: summary.tongVe + summary.tongDv,
        TongThoiGianThamQuan: summary.tongTg,
      };
    })
    .filter((l) => !kw || `${l.MaLT} ${l.HoTenKH} ${l.HoTenNV}`.toLowerCase().includes(kw));
}

export async function getItineraryDetail(db, sess, maLT) {
  requireLoggedIn(sess);
  const lt = await db.selectOne("LichTrinh", { MaLT: maLT });
  if (!lt) throw new ApiError(`Không tìm thấy lịch trình [${maLT}].`, 404);
  if (sess.role === "Khách hàng" && lt.MaKH !== sess.maKH) {
    throw new ApiError("Bạn chỉ có thể xem chi tiết lịch trình của chính mình.", 403);
  }
  const [cts, ctDvs, ds, kh, nv] = await Promise.all([
    db.selectWhere("ChiTietLichTrinh", { MaLT: maLT }),
    db.selectWhere("sys_ChiTietDVDK", { MaLT: maLT }),
    loadGisDataset(db),
    db.selectOne("KhachHang", { MaKH: lt.MaKH }),
    db.selectOne("NhanVien", { MaNV: lt.MaNV }),
  ]);
  const ddMap = Object.fromEntries(ds.destinations.map((d) => [d.MaDDDV, d]));
  const dvMap = Object.fromEntries(ds.partners.map((p) => [p.MaDVDK, p]));
  const items = enrichItineraryStops(cts, ddMap, dvMap, ctDvs);
  const tongVe = items.reduce((s, c) => s + c.ThanhTienVe, 0);
  const tongDv = items.reduce((s, c) => s + c.ThanhTienDVDK, 0);
  const tongTg = items.reduce((s, c) => s + c.ThoiLuongThamQuan, 0);
  const header = {
    ...lt,
    HoTenKH: kh ? `${kh.HoKH} ${kh.TenKH}`.trim() : lt.MaKH,
    TenKhach: kh ? `${kh.HoKH} ${kh.TenKH}`.trim() : lt.MaKH,
    TenKH: kh ? `${kh.HoKH} ${kh.TenKH}`.trim() : lt.MaKH,
    SDTKhach: kh?.SDT || "",
    HoTenNV: nv ? `${nv.HoNV} ${nv.TenNV}`.trim() : lt.MaNV,
    TenNV: nv ? `${nv.HoNV} ${nv.TenNV}`.trim() : lt.MaNV,
    SoNgay: diffDaysInclusive(lt.NgayBD, lt.NgayKT),
    SoDiemDen: items.length,
    TongTienVe: tongVe,
    TongTienDVDK: tongDv,
    TongChiPhi: tongVe + tongDv,
    TongThoiGianThamQuan: tongTg,
  };
  return {
    ...header,
    maLT: lt.MaLT,
    itinerary: header,
    stops: items,
    items,
  };
}

export async function saveItinerary(db, sess, body) {
  requireLoggedIn(sess);
  if (sess.role === "Khách vãng lai") throw new ApiError("Vui lòng đăng nhập để lưu lịch trình.", 403);
  const isNew = Boolean(pick(body, "isNew"));
  let maLT = strVal(body, "MaLT");
  if (!maLT && isNew) maLT = await generateNextCode(db, "LichTrinh", "MaLT", "LT", 3);
  if (!maLT) throw new ApiError("Thiếu mã lịch trình (MaLT).", 400);

  const maKH = sess.role === "Khách hàng" ? sess.maKH : strVal(body, "MaKH");
  const maNV = strVal(body, "MaNV") || (sess.maNV || "NV02");
  const ngayBD = strVal(body, "NgayBD");
  const ngayKT = strVal(body, "NgayKT");
  const shapeLT = strVal(body, "ShapeLT") || null;
  let quangDuong = toNum(pick(body, "QuangDuong"), 0);

  if (!maKH || !ngayBD || !ngayKT) throw new ApiError("Vui lòng nhập Khách hàng, Ngày bắt đầu và Ngày kết thúc!", 400);
  if (ngayKT < ngayBD) throw new ApiError("R1: Ngày kết thúc lịch trình phải lớn hơn hoặc bằng ngày bắt đầu!", 400);
  if (quangDuong < 0) throw new ApiError("R2: Quãng đường lịch trình phải >= 0!", 400);
  if (shapeLT && quangDuong <= 0) throw new ApiError("R2: Quãng đường lịch trình phải > 0 khi có tuyến hình học ShapeLT!", 400);

  const [khRow, nvRow] = await Promise.all([
    db.selectOne("KhachHang", { MaKH: maKH }),
    db.selectOne("NhanVien", { MaNV: maNV }),
  ]);
  if (!khRow) throw new ApiError(`Khách hàng [${maKH}] không tồn tại!`, 400);
  if (!nvRow) throw new ApiError(`Nhân viên [${maNV}] không tồn tại!`, 400);

  const ds = await loadGisDataset(db);
  const ddMap = Object.fromEntries(ds.destinations.map((d) => [d.MaDDDV, d]));
  const dvMap = Object.fromEntries(ds.partners.map((p) => [p.MaDVDK, p]));
  const items = Array.isArray(pick(body, "stops", "items")) ? pick(body, "stops", "items") : null;

  // Validate stops BEFORE touching DB
  if (items) {
    const usedOrders = new Set();
    for (const it of items) {
      const maDD = strVal(it, "MaDDDV");
      const d = ddMap[maDD];
      if (!d) throw new ApiError(`Điểm đến [${maDD}] không tồn tại!`, 400);
      const thuTuRaw = pick(it, "ThuTu");
      const thuTu = thuTuRaw !== null && thuTuRaw !== undefined && thuTuRaw !== "" ? parseInt(thuTuRaw, 10) : null;
      if (thuTu !== null) {
        if (!(thuTu > 0)) throw new ApiError(`R11: Thứ tự điểm dừng [${maDD}] phải > 0!`, 400);
        if (usedOrders.has(thuTu)) throw new ApiError(`R13: Hai chặng trong cùng lịch trình không được trùng thứ tự (ThuTu = ${thuTu})!`, 400);
        usedOrders.add(thuTu);
      }
      const ngayTq = strVal(it, "NgayThamQuan") || null;
      if (ngayTq && (ngayTq < ngayBD || ngayTq > ngayKT)) {
        throw new ApiError(`R12: Ngày tham quan của [${maDD}] phải nằm trong khoảng [NgayBD, NgayKT]!`, 400);
      }
      const gioDen = strVal(it, "GioDen") ? strVal(it, "GioDen").slice(0, 5) : null;
      if (gioDen && d.GioMo && d.GioDong && (timeToMin(gioDen) < timeToMin(d.GioMo) || timeToMin(gioDen) > timeToMin(d.GioDong))) {
        throw new ApiError(`R12: Giờ đến (${gioDen}) tại [${maDD}] phải nằm trong khung giờ mở cửa [${d.GioMo} – ${d.GioDong}]!`, 400);
      }
      const soVe = parseInt(pick(it, "SoLuongVeDDDV") ?? 1, 10);
      if (!(soVe > 0)) throw new ApiError(`R12: Số lượng vé điểm đến [${maDD}] phải > 0!`, 400);
      if (Array.isArray(it.dvDiKems)) {
        for (const dvRow of it.dvDiKems) {
          const maDv = strVal(dvRow, "MaDVDK");
          if (!maDv) continue;
          if (!dvMap[maDv]) throw new ApiError(`Dịch vụ đi kèm [${maDv}] không tồn tại!`, 400);
          const rawQty = pick(dvRow, "SoLuongDVDK");
          const qDv = rawQty !== null && rawQty !== undefined && rawQty !== "" ? parseInt(rawQty, 10) : 0;
          if (!(qDv > 0)) throw new ApiError("R15: Khi đặt dịch vụ đi kèm, số lượng (SoLuongDVDK) phải > 0!", 400);
        }
      } else {
        const maDvdk = strVal(it, "MaDVDK") || null;
        const soDv = pick(it, "SoLuongDVDK") !== null && pick(it, "SoLuongDVDK") !== undefined && pick(it, "SoLuongDVDK") !== "" ? parseInt(pick(it, "SoLuongDVDK"), 10) : null;
        if (maDvdk) {
          if (!dvMap[maDvdk]) throw new ApiError(`Dịch vụ đi kèm [${maDvdk}] không tồn tại!`, 400);
          if (!(soDv > 0)) throw new ApiError("R15: Khi đặt dịch vụ đi kèm, số lượng (SoLuongDVDK) phải > 0!", 400);
        }
      }
    }
  }

  const ltRow = { MaLT: maLT, MaNV: maNV, MaKH: maKH, NgayBD: ngayBD, NgayKT: ngayKT, QuangDuong: quangDuong, ShapeLT: shapeLT };
  const exists = await db.selectOne("LichTrinh", { MaLT: maLT });
  if (exists && !isNew) {
    if (sess.role === "Khách hàng" && exists.MaKH !== sess.maKH) throw new ApiError("Không có quyền sửa lịch trình của khách hàng khác.", 403);
    await db.updateWhere("LichTrinh", { MaLT: maLT }, ltRow);
  } else if (exists && isNew) {
    throw new ApiError(`Mã lịch trình [${maLT}] đã tồn tại.`, 400);
  } else {
    await db.insert("LichTrinh", ltRow);
  }

  if (items) {
    await db.deleteWhere("sys_ChiTietDVDK", { MaLT: maLT });
    await db.deleteWhere("ChiTietLichTrinh", { MaLT: maLT });
    const ctRows = [];
    const dvRows = [];
    for (const it of items) {
      const maDD = strVal(it, "MaDDDV");
      const rawDvList = Array.isArray(it.dvDiKems)
        ? it.dvDiKems
        : (strVal(it, "MaDVDK") ? [{ MaDVDK: strVal(it, "MaDVDK"), SoLuongDVDK: pick(it, "SoLuongDVDK") ?? 1 }] : []);
      const dvMerged = new Map();
      for (const dvRow of rawDvList) {
        const maDv = strVal(dvRow, "MaDVDK");
        if (!maDv || !dvMap[maDv]) continue;
        dvMerged.set(maDv, Math.max(1, parseInt(pick(dvRow, "SoLuongDVDK") ?? 1, 10) || 1));
      }
      const totalDvQty = Array.from(dvMerged.values()).reduce((s, q) => s + q, 0);
      ctRows.push({
        MaDDDV: maDD,
        MaLT: maLT,
        ThuTu: pick(it, "ThuTu") !== null && pick(it, "ThuTu") !== undefined && pick(it, "ThuTu") !== "" ? parseInt(pick(it, "ThuTu"), 10) : null,
        NgayThamQuan: strVal(it, "NgayThamQuan") || null,
        GioDen: strVal(it, "GioDen") ? strVal(it, "GioDen").slice(0, 5) : null,
        SoLuongVeDDDV: Math.max(1, parseInt(pick(it, "SoLuongVeDDDV") ?? 1, 10) || 1),
        SoLuongDVDK: totalDvQty > 0 ? totalDvQty : null,
      });
      for (const [maDv, qDv] of dvMerged.entries()) {
        dvRows.push({
          MaLT: maLT,
          MaDDDV: maDD,
          MaDVDK: maDv,
          SoLuongDVDK: qDv,
        });
      }
    }
    if (ctRows.length) await db.insertMany("ChiTietLichTrinh", ctRows);
    if (dvRows.length) await db.insertMany("sys_ChiTietDVDK", dvRows);
  }

  return await getItineraryDetail(db, sess, maLT);
}

export async function bookService(db, sess, maLT, body) {
  requireLoggedIn(sess);
  if (sess.role === "Khách vãng lai") throw new ApiError("Vui lòng đăng nhập để đặt dịch vụ đi kèm.", 403);
  const lt = await db.selectOne("LichTrinh", { MaLT: maLT });
  if (!lt) throw new ApiError(`Không tìm thấy lịch trình [${maLT}].`, 404);
  if (sess.role === "Khách hàng" && lt.MaKH !== sess.maKH) {
    throw new ApiError("Bạn chỉ được đặt dịch vụ cho lịch trình của chính mình.", 403);
  }
  const maDD = strVal(body, "MaDDDV");
  if (!maDD) throw new ApiError("Thiếu mã điểm đến dịch vụ (MaDDDV).", 400);
  const stop = await db.selectOne("ChiTietLichTrinh", { MaLT: maLT, MaDDDV: maDD });
  if (!stop) throw new ApiError(`Chặng [${maDD}] không tồn tại trong lịch trình [${maLT}].`, 404);

  const action = strVal(body, "action").toLowerCase();
  const maDVDK = strVal(body, "MaDVDK") || null;
  const replaceAll = Boolean(pick(body, "replace"));

  if (action === "clear" || (!Array.isArray(body.dvDiKems) && !maDVDK)) {
    await db.deleteWhere("sys_ChiTietDVDK", { MaLT: maLT, MaDDDV: maDD });
  } else if (action === "remove" || action === "cancel") {
    if (maDVDK) await db.deleteWhere("sys_ChiTietDVDK", { MaLT: maLT, MaDDDV: maDD, MaDVDK: maDVDK });
    else await db.deleteWhere("sys_ChiTietDVDK", { MaLT: maLT, MaDDDV: maDD });
  } else if (Array.isArray(body.dvDiKems) || replaceAll) {
    const arr = Array.isArray(body.dvDiKems) ? body.dvDiKems : [];
    const allDv = await db.selectAll("DVDiKem");
    const validDvSet = new Set(allDv.map((d) => d.MaDVDK));
    const seen = new Map();
    for (const row of arr) {
      const m = strVal(row, "MaDVDK");
      if (!m) continue;
      if (!validDvSet.has(m)) throw new ApiError(`Dịch vụ đi kèm [${m}] không tồn tại!`, 400);
      const q = parseInt(pick(row, "SoLuongDVDK") ?? 1, 10);
      if (!(q > 0)) throw new ApiError("R15: Số lượng dịch vụ đi kèm (SoLuongDVDK) phải > 0!", 400);
      seen.set(m, q);
    }
    await db.deleteWhere("sys_ChiTietDVDK", { MaLT: maLT, MaDDDV: maDD });
    const dvRows = Array.from(seen.entries()).map(([m, q]) => ({ MaLT: maLT, MaDDDV: maDD, MaDVDK: m, SoLuongDVDK: q }));
    if (dvRows.length) await db.insertMany("sys_ChiTietDVDK", dvRows);
  } else if (maDVDK) {
    if (!(await db.selectOne("DVDiKem", { MaDVDK: maDVDK }))) throw new ApiError(`Dịch vụ đi kèm [${maDVDK}] không tồn tại!`, 400);
    const rawQty = pick(body, "SoLuongDVDK");
    const qty = rawQty !== null && rawQty !== undefined && rawQty !== "" ? parseInt(rawQty, 10) : 1;
    if (!(qty > 0)) throw new ApiError("R15: Số lượng dịch vụ đi kèm (SoLuongDVDK) phải > 0!", 400);
    const existing = await db.selectOne("sys_ChiTietDVDK", { MaLT: maLT, MaDDDV: maDD, MaDVDK: maDVDK });
    if (existing) {
      await db.updateWhere("sys_ChiTietDVDK", { MaLT: maLT, MaDDDV: maDD, MaDVDK: maDVDK }, { SoLuongDVDK: qty });
    } else {
      await db.insert("sys_ChiTietDVDK", { MaLT: maLT, MaDDDV: maDD, MaDVDK: maDVDK, SoLuongDVDK: qty });
    }
  }

  const remaining = await db.selectWhere("sys_ChiTietDVDK", { MaLT: maLT, MaDDDV: maDD });
  const totalQty = remaining.reduce((s, r) => s + (parseInt(r.SoLuongDVDK, 10) || 0), 0);
  await db.updateWhere("ChiTietLichTrinh", { MaLT: maLT, MaDDDV: maDD }, { SoLuongDVDK: totalQty > 0 ? totalQty : null });
  return await getItineraryDetail(db, sess, maLT);
}

export async function getStats(db, sess, code = "TK01", from = "", to = "", year = "") {
  requireStaffOrAdmin(sess);
  const c = String(code || "TK01").toUpperCase();
  const ds = await loadGisDataset(db);
  const [lts, cts, ctDvs, khs, nvs, loaiKhs] = await Promise.all([
    db.selectAll("LichTrinh", "MaLT"),
    db.selectAll("ChiTietLichTrinh"),
    db.selectAll("sys_ChiTietDVDK"),
    db.selectAll("KhachHang", "MaKH"),
    db.selectAll("NhanVien", "MaNV"),
    db.selectAll("LoaiKH", "MaLoaiKH"),
  ]);
  const ddMap = Object.fromEntries(ds.destinations.map((d) => [d.MaDDDV, d]));
  const dvMap = Object.fromEntries(ds.partners.map((p) => [p.MaDVDK, p]));
  const nvMap = Object.fromEntries(nvs.map((n) => [n.MaNV, `${n.HoNV} ${n.TenNV}`.trim()]));
  const lkhMap = Object.fromEntries(loaiKhs.map((l) => [l.MaLoaiKH, l.TenLoaiKH]));
  const filtLts = lts.filter((l) => {
    const bd = String(l.NgayBD || "").slice(0, 10);
    if (year && !bd.startsWith(String(year).trim())) return false;
    if (from && bd < from) return false;
    if (to && bd > to) return false;
    return true;
  });
  const filtLtIds = new Set(filtLts.map((l) => l.MaLT));
  const filtCts = cts.filter((ct) => filtLtIds.has(ct.MaLT));

  if (c === "TK01") {
    const grp = {};
    for (const d of ds.destinations) {
      const k = `${d.TenLoaiDDDV}||${d.TenXP}`;
      if (!grp[k]) grp[k] = { LoaiHinh: d.TenLoaiDDDV, XaPhuong: d.TenXP, SoDiemDen: 0, sumGia: 0 };
      grp[k].SoDiemDen++;
      grp[k].sumGia += d.GiaVe;
    }
    const rows = Object.values(grp).map((g) => ({
      LoaiHinh: g.LoaiHinh,
      XaPhuong: g.XaPhuong,
      SoDiemDen: g.SoDiemDen,
      GiaVeTrungBinh: Math.round(g.sumGia / g.SoDiemDen),
    }));
    return { code: "TK01", title: "TK01: Điểm đến dịch vụ theo Loại hình & Xã/Phường", labelKey: "LoaiHinh", valueKey: "SoDiemDen", columns: ["LoaiHinh", "XaPhuong", "SoDiemDen", "GiaVeTrungBinh"], rows };
  }
  if (c === "TK02") {
    const grp = {};
    for (const p of ds.partners) {
      const k = `${p.TenLoaiDVDK}||${p.TenXP}`;
      if (!grp[k]) grp[k] = { LoaiDichVu: p.TenLoaiDVDK, XaPhuong: p.TenXP, SoDoiTac: 0, sumPhi: 0 };
      grp[k].SoDoiTac++;
      grp[k].sumPhi += p.ChiPhi;
    }
    const rows = Object.values(grp).map((g) => ({
      LoaiDichVu: g.LoaiDichVu,
      XaPhuong: g.XaPhuong,
      SoDoiTac: g.SoDoiTac,
      ChiPhiTrungBinh: Math.round(g.sumPhi / g.SoDoiTac),
    }));
    return { code: "TK02", title: "TK02: Đối tác dịch vụ đi kèm theo Loại & Xã/Phường", labelKey: "LoaiDichVu", valueKey: "SoDoiTac", columns: ["LoaiDichVu", "XaPhuong", "SoDoiTac", "ChiPhiTrungBinh"], rows };
  }
  if (c === "TK03") {
    const grp = {};
    for (const l of filtLts) {
      const nm = nvMap[l.MaNV] || l.MaNV;
      if (!grp[nm]) grp[nm] = { NhanVien: nm, SoLichTrinh: 0, TongQuangDuong: 0 };
      grp[nm].SoLichTrinh++;
      grp[nm].TongQuangDuong = roundN(grp[nm].TongQuangDuong + toNum(l.QuangDuong, 0), 2);
    }
    return { code: "TK03", title: "TK03: Lượt lập Lịch trình & Quãng đường theo Nhân viên", labelKey: "NhanVien", valueKey: "SoLichTrinh", columns: ["NhanVien", "SoLichTrinh", "TongQuangDuong"], rows: Object.values(grp) };
  }
  if (c === "TK04") {
    const grp = {};
    for (const ct of filtCts) {
      const d = ddMap[ct.MaDDDV];
      if (!d) continue;
      if (!grp[d.MaDDDV]) grp[d.MaDDDV] = { MaDDDV: d.MaDDDV, TenDDDV: d.TenDDDV, LoaiHinh: d.TenLoaiDDDV, SoLuotGhe: 0, TongVeDuKien: 0 };
      grp[d.MaDDDV].SoLuotGhe++;
      grp[d.MaDDDV].TongVeDuKien += Math.max(1, parseInt(ct.SoLuongVeDDDV, 10) || 1);
    }
    const rows = Object.values(grp).sort((a, b) => b.SoLuotGhe - a.SoLuotGhe);
    return { code: "TK04", title: "TK04: Tần suất ghé thăm Điểm đến & Tổng số vé dự kiến", labelKey: "TenDDDV", valueKey: "TongVeDuKien", columns: ["MaDDDV", "TenDDDV", "LoaiHinh", "SoLuotGhe", "TongVeDuKien"], rows };
  }
  if (c === "TK05") {
    const grp = {};
    for (const k of khs) {
      const h = lkhMap[k.MaLoaiKH] || k.MaLoaiKH;
      const g = k.GioiTinh || "Khác";
      const key = `${h}||${g}`;
      if (!grp[key]) grp[key] = { HangThanhVien: h, GioiTinh: g, SoKhachHang: 0 };
      grp[key].SoKhachHang++;
    }
    return { code: "TK05", title: "TK05: Cơ cấu Khách hàng theo Hạng thành viên & Giới tính", labelKey: "HangThanhVien", valueKey: "SoKhachHang", columns: ["HangThanhVien", "GioiTinh", "SoKhachHang"], rows: Object.values(grp) };
  }
  // TK06
  const dvByStop = new Map();
  for (const b of ctDvs) {
    const k = `${b.MaLT}::${b.MaDDDV}`;
    if (!dvByStop.has(k)) dvByStop.set(k, []);
    dvByStop.get(k).push(b);
  }
  const grp = {};
  for (const ct of filtCts) {
    const d = ddMap[ct.MaDDDV];
    if (!d) continue;
    if (!grp[d.TenLoaiDDDV]) grp[d.TenLoaiDDDV] = { LoaiDiemDen: d.TenLoaiDDDV, SoLuot: 0, TongVe: 0, DoanhThuVe: 0, DoanhThuDVDK: 0, TongDoanhThu: 0 };
    const soVe = Math.max(1, parseInt(ct.SoLuongVeDDDV, 10) || 1);
    const revVe = soVe * d.GiaVe;
    let revDv = 0;
    for (const b of dvByStop.get(`${ct.MaLT}::${ct.MaDDDV}`) || []) {
      const dv = dvMap[b.MaDVDK];
      if (dv) revDv += Math.max(1, parseInt(b.SoLuongDVDK, 10) || 1) * dv.ChiPhi;
    }
    grp[d.TenLoaiDDDV].SoLuot++;
    grp[d.TenLoaiDDDV].TongVe += soVe;
    grp[d.TenLoaiDDDV].DoanhThuVe += revVe;
    grp[d.TenLoaiDDDV].DoanhThuDVDK += revDv;
    grp[d.TenLoaiDDDV].TongDoanhThu += revVe + revDv;
  }
  return {
    code: "TK06",
    title: "TK06: Doanh thu dự kiến Vé tham quan & Dịch vụ đi kèm theo Loại điểm đến",
    labelKey: "LoaiDiemDen",
    valueKey: "TongDoanhThu",
    columns: ["LoaiDiemDen", "SoLuot", "TongVe", "DoanhThuVe", "DoanhThuDVDK", "TongDoanhThu"],
    rows: Object.values(grp).sort((a, b) => b.TongDoanhThu - a.TongDoanhThu),
  };
}

export async function getMapData(db, sess, mode) {
  requireLoggedIn(sess);
  const m = String(mode || "DD_ALL").trim();
  const up = m.toUpperCase();
  if (up === "DV_ALL") {
    if (sess.role !== "Quản trị viên") throw new ApiError("Chế độ bản đồ đối tác dịch vụ đi kèm chỉ dành cho Quản trị viên.", 403);
  } else if (up === "XP_ALL") {
    if (sess.role !== "Quản trị viên") throw new ApiError("Chế độ bản đồ 11 Xã / Phường chỉ dành cho Quản trị viên.", 403);
  } else if (up.startsWith("LT:") || up.startsWith("KH:")) {
    if (sess.role === "Khách vãng lai") {
      throw new ApiError(up.startsWith("KH:") ? "Vui lòng đăng nhập để xem bản đồ lịch trình khách hàng." : "Vui lòng đăng nhập để xem bản đồ lộ trình.", 403);
    }
  }

  const ds = await loadGisDataset(db);
  const ddMap = Object.fromEntries(ds.destinations.map((d) => [d.MaDDDV, d]));
  const dvMap = Object.fromEntries(ds.partners.map((p) => [p.MaDVDK, p]));
  const cLat = 12.2451;
  const cLng = 109.1943;
  const dayColors = ["#F28C28", "#2E75B6", "#2E8B57", "#8E44AD", "#C0392B"];
  const pins = [];
  const segments = [];
  const directions = [];

  if (up === "DD_ALL") {
    ds.destinations.forEach((d, i) => {
      pins.push({
        num: String(i + 1),
        kind: "DD",
        id: d.MaDDDV,
        title: d.TenDDDV,
        sub: `${d.TenLoaiDDDV} • ${d.GioMo}-${d.GioDong} • ${d.GiaVe > 0 ? formatMoney(d.GiaVe) + " đ" : "Miễn phí"}`,
        detail: `Mã: ${d.MaDDDV}\nLoại: ${d.TenLoaiDDDV}\nKhu vực: ${d.TenXP}\nGiờ mở cửa: ${d.GioMo}–${d.GioDong}\nThời lượng TB: ${d.ThoiLuongThamQuan} phút\nGiá vé: ${d.GiaVe > 0 ? formatMoney(d.GiaVe) + " đ" : "Miễn phí"}\nWKT: ${d.ShapeDDDV}`,
        lat: d.ViDo,
        lng: d.KinhDo,
        giaVe: d.GiaVe,
        color: "#1F4E79",
      });
    });
    return { mode: "DD_ALL", title: `Bản đồ điểm đến dịch vụ TP. Nha Trang`, center: [cLat, cLng], pins, segments, directions };
  }

  if (up === "DV_ALL") {
    ds.partners.forEach((p, i) => {
      pins.push({
        num: String(i + 1),
        kind: "DV",
        id: p.MaDVDK,
        title: p.TenDVDK,
        sub: `${p.TenLoaiDVDK} • ${p.TenXP}`,
        detail: `Mã DV: ${p.MaDVDK}\nLoại: ${p.TenLoaiDVDK}\nKhu vực: ${p.TenXP}\nChi phí: ${formatMoney(p.ChiPhi)} đ\nWKT: ${p.ShapeDVDK}`,
        lat: p.ViDo,
        lng: p.KinhDo,
        color: "#2E75B6",
      });
    });
    return { mode: "DV_ALL", title: `Bản đồ các đối tác Dịch vụ đi kèm Nha Trang`, center: [cLat, cLng], pins, segments, directions };
  }

  if (up === "XP_ALL") {
    ds.wards.forEach((w, i) => {
      pins.push({
        num: String(i + 1),
        kind: "XP",
        id: w.MaXP,
        title: w.TenXP,
        sub: `${w.MaXP} • ${w.areaKm2} km²`,
        detail: `Mã Xã/Phường: ${w.MaXP}\nTên: ${w.TenXP}\nDiện tích: ${w.areaKm2} km²\nChu vi: ${w.perimeterKm} km`,
        lat: w.ViDo,
        lng: w.KinhDo,
        color: "#2E8B57",
      });
    });
    return { mode: "XP_ALL", title: `Bản đồ ${ds.wards.length} Xã / Phường TP. Nha Trang`, center: [cLat, cLng], pins, segments, directions };
  }

  if (up.startsWith("LT:")) {
    const maLT = m.slice(3).trim();
    const lt = await db.selectOne("LichTrinh", { MaLT: maLT });
    if (!lt) throw new ApiError(`Không tìm thấy lịch trình [${maLT}].`, 404);
    if (sess.role === "Khách hàng" && lt.MaKH !== sess.maKH) throw new ApiError("Bạn chỉ có thể xem bản đồ lộ trình của chính mình.", 403);
    const [kh, cts, ctDvs] = await Promise.all([
      db.selectOne("KhachHang", { MaKH: lt.MaKH }),
      db.selectWhere("ChiTietLichTrinh", { MaLT: maLT }),
      db.selectWhere("sys_ChiTietDVDK", { MaLT: maLT }),
    ]);
    const tenKH = kh ? `${kh.HoKH} ${kh.TenKH}`.trim() : lt.MaKH;
    const items = enrichItineraryStops(cts, ddMap, dvMap, ctDvs);
    const noiO = "Trung tâm TP. Nha Trang — Dokkaebi Travel";

    pins.push({
      num: "XP",
      kind: "HOME",
      id: maLT,
      title: noiO,
      sub: "Điểm xuất phát (08:00)",
      detail: `Lịch trình: ${maLT}\nKhách hàng: ${tenKH}\nQuãng đường: ${toNum(lt.QuangDuong, 0)} km`,
      lat: cLat,
      lng: cLng,
      color: "#2E8B57",
    });

    let la = cLat;
    let ln = cLng;
    let prevNg = null;
    let prevName = noiO;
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
        detail: `Chặng #${idx + 1} (${it.MaDDDV})\nNgày: ${it.NgayThamQuan || "Chưa xếp"} (${it.GioDen || "--"}–${it.GioDi || "--"})\nLoại: ${it.TenLoaiDDDV}\nKhoảng cách chặng: ${it.KhoangCach} km\nVé ×${it.SoLuongVeDDDV}: ${formatMoney(it.ThanhTienVe)} đ`,
        lat: it.ViDo,
        lng: it.KinhDo,
        giaVe: it.GiaVe,
        SoLuongVeDDDV: it.SoLuongVeDDDV,
        ThanhTienVe: it.ThanhTienVe,
        MaDVDK: it.MaDVDK,
        TenDVDK: it.TenDVDK,
        SoLuongDVDK: it.SoLuongDVDK,
        ThanhTienDVDK: it.ThanhTienDVDK,
        color: col,
      });
      la = it.ViDo;
      ln = it.KinhDo;
      prevName = it.TenDDDV;
      if (ng) prevNg = ng;
    });
    if (items.length > 0) {
      const retCol = dayColors[(dayNo - 1) % dayColors.length];
      appendRoutedLeg(segments, directions, ctx, dayNo, retCol, true, false, prevName, noiO, la, ln, cLat, cLng);
    }

    return {
      mode: `LT:${maLT}`,
      title: `Lộ trình ${maLT} (${tenKH} • ${toNum(lt.QuangDuong, 0)} km)`,
      center: [cLat, cLng],
      lt,
      pins,
      segments,
      directions,
    };
  }

  if (up.startsWith("KH:")) {
    const maKH = m.slice(3).trim();
    if (sess.role === "Khách hàng" && maKH !== sess.maKH) throw new ApiError("Bạn chỉ có thể xem bản đồ lịch trình của chính mình.", 403);
    const kh = await db.selectOne("KhachHang", { MaKH: maKH });
    const tenKH = kh ? `${kh.HoKH} ${kh.TenKH}`.trim() : maKH;
    const lts = await db.selectWhere("LichTrinh", { MaKH: maKH }, "MaLT");
    const tripColors = ["#1F4E79", "#F28C28", "#2E8B57", "#8E44AD", "#C0392B", "#16A085"];
    const ctx = { legNo: 0 };
    const seen = new Set();

    for (let tIdx = 0; tIdx < lts.length; tIdx++) {
      const lt = lts[tIdx];
      const col = tripColors[tIdx % tripColors.length];
      const [rows, dvRows] = await Promise.all([
        db.selectWhere("ChiTietLichTrinh", { MaLT: lt.MaLT }),
        db.selectWhere("sys_ChiTietDVDK", { MaLT: lt.MaLT }),
      ]);
      const items = enrichItineraryStops(rows, ddMap, dvMap, dvRows);
      let la = cLat;
      let ln = cLng;
      const homeLabel = `${lt.MaLT}: Trung tâm TP. Nha Trang`;
      let prevName = homeLabel;
      let prevNg = null;
      let dayNo = 1;
      for (const it of items) {
        if (prevNg !== null && it.NgayThamQuan && prevNg !== it.NgayThamQuan) {
          appendRoutedLeg(segments, directions, ctx, dayNo, col, true, false, prevName, homeLabel, la, ln, cLat, cLng);
          la = cLat;
          ln = cLng;
          prevName = homeLabel;
          dayNo += 1;
        }
        appendRoutedLeg(segments, directions, ctx, dayNo, col, false, !it.NgayThamQuan, prevName, `${lt.MaLT}: ${it.TenDDDV}`, la, ln, it.ViDo, it.KinhDo);
        la = it.ViDo;
        ln = it.KinhDo;
        prevName = `${lt.MaLT}: ${it.TenDDDV}`;
        if (it.NgayThamQuan) prevNg = it.NgayThamQuan;
        if (!seen.has(it.MaDDDV)) {
          seen.add(it.MaDDDV);
          pins.push({
            num: String(pins.length + 1),
            kind: "DD",
            id: it.MaDDDV,
            title: it.TenDDDV,
            sub: `${lt.MaLT} • ${it.TenLoaiDDDV} • ${it.TenXP}`,
            detail: `Điểm đến: ${it.TenDDDV} (${it.MaDDDV})\nLoại: ${it.TenLoaiDDDV} | Khu vực: ${it.TenXP}\nLịch trình: ${lt.MaLT}`,
            lat: it.ViDo,
            lng: it.KinhDo,
            giaVe: it.GiaVe,
            color: col,
          });
        }
      }
      if (items.length > 0) {
        appendRoutedLeg(segments, directions, ctx, dayNo, col, true, false, prevName, homeLabel, la, ln, cLat, cLng);
      }
    }
    return {
      mode: `KH:${maKH}`,
      title: `Điểm đến lịch trình của ${tenKH} (${maKH})`,
      center: [cLat, cLng],
      pins,
      segments,
      directions,
    };
  }
  throw new ApiError(`Chế độ bản đồ không hợp lệ: ${mode}`, 400);
}
