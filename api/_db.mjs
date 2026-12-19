// Dual database adapter:
// 1. Cloud Production (Vercel): Supabase PostgREST HTTPS API (SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY)
// 2. Local Dev / QA Testing: Node 24 built-in node:sqlite against app/DokkaebiTravel.db
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");

export class ApiError extends Error {
  constructor(message, statusCode = 400) {
    super(message);
    this.statusCode = statusCode;
  }
}

export function isSupabaseConfigured() {
  return Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
}

function friendlyPgOrSqliteError(msg) {
  const s = String(msg || "");
  if (s.includes("R1_LichTrinh_NgayKT")) return "R1: Ngày kết thúc lịch trình phải lớn hơn hoặc bằng ngày bắt đầu!";
  if (s.includes("R2_LichTrinh_QuangDuong")) return "R2: Quãng đường lịch trình phải lớn hơn hoặc bằng 0!";
  if (s.includes("R2_LichTrinh_ShapeLT")) return "R2: Quãng đường phải > 0 khi có tuyến hình học ShapeLT!";
  if (s.includes("R3_DiemDen_Gio")) return "R3: Giờ đóng cửa phải lớn hơn giờ mở cửa!";
  if (s.includes("R4_LoaiDVDK_ChiPhi")) return "R4: Chi phí loại dịch vụ đi kèm phải >= 0!";
  if (s.includes("R5_KhachHang_GioiTinh")) return "R5: Giới tính khách hàng chỉ được là 'Nam', 'Nữ' hoặc 'Khác'!";
  if (s.includes("R7_KhachHang_GmailFormat")) return "R7: Địa chỉ Gmail không hợp lệ (phải chứa '@')!";
  if (s.includes("UX_KhachHang_SDT")) return "R7: Số điện thoại khách hàng đã tồn tại trên hệ thống!";
  if (s.includes("UX_KhachHang_Gmail")) return "R7: Địa chỉ Gmail khách hàng đã tồn tại trên hệ thống!";
  if (s.includes("R8_LoaiDDDV_ThoiLuong")) return "R8: Thời lượng tham quan trung bình phải > 0 phút!";
  if (s.includes("R9_DiemDen_Shape") || s.includes("R9_DVDiKem_Shape"))
    return "R9: Tọa độ WKT POINT(KinhDo ViDo) phải nằm trong khu vực TP. Nha Trang!";
  if (s.includes("R10_XaPhuong_Shape")) return "R10: ShapeXP của Xã/Phường phải đúng định dạng WKT POLYGON!";
  if (s.includes("R11_ChiTiet_ThuTu")) return "R11: Thứ tự điểm dừng trong lịch trình phải > 0!";
  if (s.includes("R12_ChiTiet_SoLuongVe")) return "R12: Số lượng vé điểm đến (SoLuongVeDDDV) phải > 0!";
  if (s.includes("UX_ChiTiet_MaLT_ThuTu") || (s.includes("duplicate") && s.includes("ThuTu")))
    return "R13: Hai điểm dừng trong cùng một lịch trình không được trùng thứ tự (ThuTu)!";
  if (s.includes("R14_DiemDen_GiaVe")) return "R14: Giá vé điểm đến (GiaVe) phải >= 0!";
  if (s.includes("R15_ChiTiet_SoLuongDVDK")) return "R15: Khi đặt dịch vụ đi kèm, số lượng dịch vụ (SoLuongDVDK) phải > 0!";
  const rMatch = s.match(/R\d+:\s*[^\n]+/);
  if (rMatch) return rMatch[0];
  if (s.includes("23503") || s.toLowerCase().includes("foreign key constraint"))
    return "Lỗi khóa ngoại: Dữ liệu đang được bảng khác tham chiếu hoặc mã danh mục cha không tồn tại.";
  if (s.includes("23505") || s.toLowerCase().includes("unique constraint") || s.toLowerCase().includes("duplicate key"))
    return "Dữ liệu bị trùng mã khóa chính hoặc trường định danh duy nhất.";
  return s;
}

const CACHE_TABLES = new Set([
  "XaPhuong",
  "LoaiDDDV",
  "LoaiDVDK",
  "LoaiNV",
  "LoaiKH",
  "DiemDenDichVu",
  "DVDiKem",
]);
const DYNAMIC_CACHE_TABLES = new Set([
  "LichTrinh",
  "ChiTietLichTrinh",
  "sys_ChiTietDVDK",
  "KhachHang",
  "NhanVien",
  "sys_TaiKhoan",
]);
const CACHE_TTL_MS = 300_000;
const DYNAMIC_CACHE_TTL_MS = 30_000;

function getCacheTtl(table, isCloud = false) {
  if (isCloud) return 0; // Serverless lambdas must never serve stale cross-lambda cached rows
  if (CACHE_TABLES.has(table)) return CACHE_TTL_MS;
  if (DYNAMIC_CACHE_TABLES.has(table)) return DYNAMIC_CACHE_TTL_MS;
  return 0;
}

class SupabaseAdapter {
  constructor() {
    this.baseUrl = process.env.SUPABASE_URL.replace(/\/+$/, "");
    this.key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    this.kind = "supabase";
    this.isCloud = true;
    this._cache = new Map();
  }

  invalidateCache(table = null) {
    if (!table) {
      this._cache.clear();
      return;
    }
    for (const k of this._cache.keys()) {
      if (k.startsWith(`${table}:`)) this._cache.delete(k);
    }
  }

  headers(extra = {}) {
    return {
      apikey: this.key,
      Authorization: `Bearer ${this.key}`,
      "Content-Type": "application/json",
      ...extra,
    };
  }

  async req(method, pathAndQuery, body = null, extraHeaders = {}) {
    const isIdempotent = method === "GET" || method === "HEAD";
    const maxAttempts = isIdempotent ? 2 : 1;
    let lastErr = null;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
      const timer = ctrl ? setTimeout(() => ctrl.abort(), 12000) : null;
      try {
        const res = await fetch(`${this.baseUrl}/rest/v1/${pathAndQuery}`, {
          method,
          headers: this.headers(extraHeaders),
          body: body !== null ? JSON.stringify(body) : undefined,
          signal: ctrl ? ctrl.signal : undefined,
        });
        const text = await res.text();
        let parsed = null;
        try {
          parsed = text ? JSON.parse(text) : null;
        } catch {
          parsed = text;
        }
        if (!res.ok) {
          if (isIdempotent && attempt < maxAttempts && (res.status === 502 || res.status === 503 || res.status === 504)) {
            await new Promise((r) => setTimeout(r, 180));
            continue;
          }
          const msg = (parsed && (parsed.message || parsed.details || parsed.hint || parsed.error)) || text || `HTTP ${res.status}`;
          throw new ApiError(friendlyPgOrSqliteError(msg), 400);
        }
        return parsed;
      } catch (err) {
        if (err instanceof ApiError) throw err;
        lastErr = err;
        if (isIdempotent && attempt < maxAttempts) {
          await new Promise((r) => setTimeout(r, 180));
          continue;
        }
      } finally {
        if (timer) clearTimeout(timer);
      }
    }
    throw new ApiError(lastErr?.name === "AbortError" ? "Kết nối cơ sở dữ liệu quá thời gian chờ." : (lastErr?.message || "Lỗi kết nối Supabase."), 503);
  }

  async selectAll(table, orderCol = null) {
    const cacheKey = `${table}:${orderCol || ""}`;
    const ttl = getCacheTtl(table, true);
    if (ttl > 0) {
      const hit = this._cache.get(cacheKey);
      if (hit && Date.now() - hit.ts < ttl) return hit.rows;
    }
    const q = orderCol ? `${table}?select=*&order=${encodeURIComponent(orderCol)}.asc` : `${table}?select=*`;
    const rows = (await this.req("GET", q)) || [];
    if (ttl > 0) this._cache.set(cacheKey, { ts: Date.now(), rows });
    return rows;
  }

  async selectCols(table, cols = ["*"], orderCol = null, desc = false, limit = 50) {
    const sel = cols.map((c) => encodeURIComponent(c)).join(",");
    const ord = orderCol ? `&order=${encodeURIComponent(orderCol)}.${desc ? "desc" : "asc"}` : "";
    const lim = limit ? `&limit=${limit}` : "";
    return (await this.req("GET", `${table}?select=${sel}${ord}${lim}`)) || [];
  }

  async selectWhere(table, filters = {}, orderCol = null) {
    const parts = ["select=*"];
    for (const [k, v] of Object.entries(filters)) {
      if (v === null) parts.push(`${encodeURIComponent(k)}=is.null`);
      else parts.push(`${encodeURIComponent(k)}=eq.${encodeURIComponent(String(v))}`);
    }
    if (orderCol) parts.push(`order=${encodeURIComponent(orderCol)}.asc`);
    return (await this.req("GET", `${table}?${parts.join("&")}`)) || [];
  }

  async selectOne(table, filters = {}) {
    const rows = await this.selectWhere(table, filters);
    return rows.length ? rows[0] : null;
  }

  async insert(table, row) {
    this.invalidateCache(table);
    const out = await this.req("POST", table, row, { Prefer: "return=representation" });
    return Array.isArray(out) && out.length ? out[0] : row;
  }

  async upsert(table, row, onConflictCol) {
    this.invalidateCache(table);
    const pathQ = onConflictCol ? `${table}?on_conflict=${encodeURIComponent(onConflictCol)}` : table;
    const out = await this.req("POST", pathQ, row, { Prefer: "resolution=merge-duplicates,return=representation" });
    return Array.isArray(out) && out.length ? out[0] : row;
  }

  async updateWhere(table, filters, patch) {
    this.invalidateCache(table);
    const parts = Object.entries(filters).map(([k, v]) => `${encodeURIComponent(k)}=eq.${encodeURIComponent(String(v))}`);
    const out = await this.req("PATCH", `${table}?${parts.join("&")}`, patch, { Prefer: "return=representation" });
    return out || [];
  }

  async deleteWhere(table, filters) {
    this.invalidateCache(table);
    const parts = Object.entries(filters).map(([k, v]) => `${encodeURIComponent(k)}=eq.${encodeURIComponent(String(v))}`);
    await this.req("DELETE", `${table}?${parts.join("&")}`, null, { Prefer: "return=minimal" });
    return true;
  }

  async clearTable(table, notNullCol) {
    this.invalidateCache(table);
    await this.req("DELETE", `${table}?${encodeURIComponent(notNullCol)}=not.is.null`, null, { Prefer: "return=minimal" });
    return true;
  }

  async insertMany(table, rows = []) {
    this.invalidateCache(table);
    if (!rows.length) return [];
    const CHUNK = 400;
    for (let i = 0; i < rows.length; i += CHUNK) {
      await this.req("POST", table, rows.slice(i, i + CHUNK), { Prefer: "return=minimal" });
    }
    return rows;
  }
}

class LocalSqliteAdapter {
  constructor() {
    this.kind = "sqlite";
    this.isCloud = false;
    this._db = null;
    this._cache = new Map();
  }

  invalidateCache(table = null) {
    if (!table) {
      this._cache.clear();
      return;
    }
    for (const k of this._cache.keys()) {
      if (k.startsWith(`${table}:`)) this._cache.delete(k);
    }
  }

  async db() {
    if (this._db) return this._db;
    const { DatabaseSync } = await import("node:sqlite");
    const dbPath = process.env.SQLITE_DB_PATH || path.join(ROOT_DIR, "app", "DokkaebiTravel.db");
    this._db = new DatabaseSync(dbPath);
    this._db.exec("PRAGMA foreign_keys = ON;");
    return this._db;
  }

  async selectAll(table, orderCol = null) {
    const cacheKey = `${table}:${orderCol || ""}`;
    const ttl = getCacheTtl(table);
    if (ttl > 0) {
      const hit = this._cache.get(cacheKey);
      if (hit && Date.now() - hit.ts < ttl) return hit.rows;
    }
    const d = await this.db();
    const sql = orderCol ? `SELECT * FROM "${table}" ORDER BY "${orderCol}" ASC` : `SELECT * FROM "${table}"`;
    const rows = d.prepare(sql).all();
    if (ttl > 0) this._cache.set(cacheKey, { ts: Date.now(), rows });
    return rows;
  }

  async selectWhere(table, filters = {}, orderCol = null) {
    const d = await this.db();
    const clauses = [];
    const vals = [];
    for (const [k, v] of Object.entries(filters)) {
      if (v === null) clauses.push(`"${k}" IS NULL`);
      else {
        clauses.push(`"${k}" = ?`);
        vals.push(v);
      }
    }
    const where = clauses.length ? " WHERE " + clauses.join(" AND ") : "";
    const ord = orderCol ? ` ORDER BY "${orderCol}" ASC` : "";
    return d.prepare(`SELECT * FROM "${table}"${where}${ord}`).all(...vals);
  }

  async selectOne(table, filters = {}) {
    const rows = await this.selectWhere(table, filters);
    return rows.length ? rows[0] : null;
  }

  async insert(table, row) {
    this.invalidateCache(table);
    const d = await this.db();
    const keys = Object.keys(row);
    const cols = keys.map((k) => `"${k}"`).join(", ");
    const qs = keys.map(() => "?").join(", ");
    try {
      d.prepare(`INSERT INTO "${table}" (${cols}) VALUES (${qs})`).run(...keys.map((k) => row[k]));
      return row;
    } catch (e) {
      throw new ApiError(friendlyPgOrSqliteError(e.message), 400);
    }
  }

  async upsert(table, row, onConflictCol) {
    this.invalidateCache(table);
    const d = await this.db();
    const keys = Object.keys(row);
    const cols = keys.map((k) => `"${k}"`).join(", ");
    const qs = keys.map(() => "?").join(", ");
    const updateCols = keys.filter((k) => k !== onConflictCol);
    const updateSql = updateCols.length
      ? ` DO UPDATE SET ${updateCols.map((k) => `"${k}" = excluded."${k}"`).join(", ")}`
      : " DO NOTHING";
    try {
      d.prepare(`INSERT INTO "${table}" (${cols}) VALUES (${qs}) ON CONFLICT("${onConflictCol}")${updateSql}`).run(
        ...keys.map((k) => row[k])
      );
      return row;
    } catch (e) {
      throw new ApiError(friendlyPgOrSqliteError(e.message), 400);
    }
  }

  async updateWhere(table, filters, patch) {
    this.invalidateCache(table);
    const d = await this.db();
    const setKeys = Object.keys(patch);
    const setSql = setKeys.map((k) => `"${k}" = ?`).join(", ");
    const vals = setKeys.map((k) => patch[k]);
    const wClauses = [];
    for (const [k, v] of Object.entries(filters)) {
      wClauses.push(`"${k}" = ?`);
      vals.push(v);
    }
    try {
      d.prepare(`UPDATE "${table}" SET ${setSql} WHERE ${wClauses.join(" AND ")}`).run(...vals);
      return await this.selectWhere(table, filters);
    } catch (e) {
      throw new ApiError(friendlyPgOrSqliteError(e.message), 400);
    }
  }

  async deleteWhere(table, filters) {
    this.invalidateCache(table);
    const d = await this.db();
    const wClauses = [];
    const vals = [];
    for (const [k, v] of Object.entries(filters)) {
      wClauses.push(`"${k}" = ?`);
      vals.push(v);
    }
    try {
      d.prepare(`DELETE FROM "${table}" WHERE ${wClauses.join(" AND ")}`).run(...vals);
      return true;
    } catch (e) {
      throw new ApiError(friendlyPgOrSqliteError(e.message), 400);
    }
  }

  async selectCols(table, cols = ["*"], orderCol = null, desc = false, limit = 50) {
    const d = await this.db();
    const sel = cols.map((c) => (c === "*" ? "*" : `"${c}"`)).join(", ");
    const ord = orderCol ? ` ORDER BY "${orderCol}" ${desc ? "DESC" : "ASC"}` : "";
    const lim = limit ? ` LIMIT ${Number(limit)}` : "";
    return d.prepare(`SELECT ${sel} FROM "${table}"${ord}${lim}`).all();
  }

  async clearTable(table) {
    this.invalidateCache(table);
    const d = await this.db();
    d.prepare(`DELETE FROM "${table}"`).run();
    return true;
  }

  async insertMany(table, rows = []) {
    if (!rows.length) return [];
    this.invalidateCache(table);
    const d = await this.db();
    const keys = Object.keys(rows[0]);
    const cols = keys.map((k) => `"${k}"`).join(", ");
    const qs = keys.map(() => "?").join(", ");
    const stmt = d.prepare(`INSERT INTO "${table}" (${cols}) VALUES (${qs})`);
    try {
      d.exec("BEGIN");
      for (const r of rows) {
        stmt.run(...keys.map((k) => r[k]));
      }
      d.exec("COMMIT");
      return rows;
    } catch (e) {
      try { d.exec("ROLLBACK"); } catch {}
      throw new ApiError(friendlyPgOrSqliteError(e.message), 400);
    }
  }

  async ensureBackupTable() {
    const d = await this.db();
    d.exec(`CREATE TABLE IF NOT EXISTS "sys_SaoLuu" (
      "MaSaoLuu" TEXT PRIMARY KEY,
      "TenBanSao" TEXT NOT NULL,
      "NguoiTao" TEXT NOT NULL DEFAULT '',
      "Nguon" TEXT NOT NULL DEFAULT 'SQLite',
      "TongBang" INTEGER NOT NULL DEFAULT 13,
      "TongBanGhi" INTEGER NOT NULL DEFAULT 0,
      "KichThuocBytes" INTEGER NOT NULL DEFAULT 0,
      "DuLieuJson" TEXT NOT NULL,
      "NgayTao" TEXT NOT NULL
    )`);
  }
}

let cachedAdapter = null;
export function getDb() {
  if (cachedAdapter) return cachedAdapter;
  cachedAdapter = isSupabaseConfigured() ? new SupabaseAdapter() : new LocalSqliteAdapter();
  return cachedAdapter;
}

export function createRequestScopedDb(baseDb) {
  const memoAll = new Map();
  const memoWhere = new Map();
  const clearMemo = () => {
    memoAll.clear();
    memoWhere.clear();
  };
  return {
    kind: baseDb.kind,
    isCloud: baseDb.isCloud,
    invalidateCache: (tbl = null) => {
      clearMemo();
      return baseDb.invalidateCache(tbl);
    },
    req: (...args) => baseDb.req?.(...args),
    db: (...args) => baseDb.db?.(...args),
    ensureBackupTable: (...args) => baseDb.ensureBackupTable?.(...args),
    selectCols: (...args) => baseDb.selectCols(...args),
    selectAll(table, orderCol = null) {
      const k = `${table}:${orderCol || ""}`;
      if (memoAll.has(k)) return memoAll.get(k);
      const p = Promise.resolve(baseDb.selectAll(table, orderCol)).catch((e) => {
        memoAll.delete(k);
        throw e;
      });
      memoAll.set(k, p);
      return p;
    },
    selectWhere(table, filters = {}, orderCol = null) {
      const k = `${table}:${orderCol || ""}:${JSON.stringify(filters)}`;
      if (memoWhere.has(k)) return memoWhere.get(k);
      const p = Promise.resolve(baseDb.selectWhere(table, filters, orderCol)).catch((e) => {
        memoWhere.delete(k);
        throw e;
      });
      memoWhere.set(k, p);
      return p;
    },
    selectOne: (table, filters = {}) => baseDb.selectOne(table, filters),
    async insert(table, row) {
      clearMemo();
      return baseDb.insert(table, row);
    },
    async upsert(table, row, onConflictCol) {
      clearMemo();
      return baseDb.upsert(table, row, onConflictCol);
    },
    async updateWhere(table, filters, patch) {
      clearMemo();
      return baseDb.updateWhere(table, filters, patch);
    },
    async deleteWhere(table, filters) {
      clearMemo();
      return baseDb.deleteWhere(table, filters);
    },
    async clearTable(table, notNullCol) {
      clearMemo();
      return baseDb.clearTable(table, notNullCol);
    },
    async insertMany(table, rows = []) {
      clearMemo();
      return baseDb.insertMany(table, rows);
    },
  };
}

export async function generateNextCode(db, table, col, prefix, width = 3) {
  const rows = await db.selectAll(table);
  let maxN = 0;
  for (const r of rows) {
    const val = String(r[col] || "");
    if (val.toUpperCase().startsWith(prefix.toUpperCase())) {
      const rest = val.slice(prefix.length);
      if (/^\d+$/.test(rest)) {
        const n = parseInt(rest, 10);
        if (n > maxN) maxN = n;
      }
    }
  }
  return prefix + String(maxN + 1).padStart(width, "0");
}
