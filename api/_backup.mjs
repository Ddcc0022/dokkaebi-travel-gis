/**
 * Cloud & Local Database Backup/Restore engine stored directly in `sys_SaoLuu`.
 * Works uniformly across Vercel Web PWA, Windows Desktop (via cloud proxy / SQLite offline),
 * and Android APK — every platform saves to & restores from the exact same `sys_SaoLuu` table.
 */
import { ApiError } from "./_db.mjs";

const BACKUP_TABLES = [
  "XaPhuong",
  "LoaiDDDV",
  "LoaiDVDK",
  "LoaiNV",
  "LoaiKH",
  "NhanVien",
  "KhachHang",
  "DiemDenDichVu",
  "DVDiKem",
  "LichTrinh",
  "ChiTietLichTrinh",
  "sys_ChiTietDVDK",
  "sys_TaiKhoan",
];

const TABLE_NOT_NULL_COL = {
  XaPhuong: "MaXP",
  LoaiDDDV: "MaLoaiDDDV",
  LoaiDVDK: "MaLoaiDVDK",
  LoaiNV: "MaLoaiNV",
  LoaiKH: "MaLoaiKH",
  NhanVien: "MaNV",
  KhachHang: "MaKH",
  DiemDenDichVu: "MaDDDV",
  DVDiKem: "MaDVDK",
  LichTrinh: "MaLT",
  ChiTietLichTrinh: "MaLT",
  sys_ChiTietDVDK: "MaLT",
  sys_TaiKhoan: "TenDangNhap",
};

function fmtTimeVi(iso) {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso || "");
    const vn = new Date(d.getTime() + 7 * 3600 * 1000);
    const dd = String(vn.getUTCDate()).padStart(2, "0");
    const mm = String(vn.getUTCMonth() + 1).padStart(2, "0");
    const yyyy = vn.getUTCFullYear();
    const hh = String(vn.getUTCHours()).padStart(2, "0");
    const mi = String(vn.getUTCMinutes()).padStart(2, "0");
    const ss = String(vn.getUTCSeconds()).padStart(2, "0");
    return `${dd}/${mm}/${yyyy} ${hh}:${mi}:${ss}`;
  } catch {
    return String(iso || "");
  }
}

async function ensureBackupStorage(db) {
  if (!db.isCloud && typeof db.ensureBackupTable === "function") {
    await db.ensureBackupTable();
  }
}

export async function listDatabaseBackups(db) {
  await ensureBackupStorage(db);
  const rows = await db.selectCols(
    "sys_SaoLuu",
    ["MaSaoLuu", "TenBanSao", "NguoiTao", "Nguon", "TongBang", "TongBanGhi", "KichThuocBytes", "NgayTao"],
    "NgayTao",
    true,
    30
  );
  const files = rows.map((r) => ({
    id: r.MaSaoLuu,
    path: r.MaSaoLuu,
    name: r.TenBanSao,
    modified: fmtTimeVi(r.NgayTao),
    isoTime: r.NgayTao,
    sizeBytes: Number(r.KichThuocBytes || 0),
    sizeKb: Math.max(1, Math.round((Number(r.KichThuocBytes || 0) / 1024) * 10) / 10),
    source: r.Nguon || (db.isCloud ? "Cloud Supabase" : "SQLite"),
    creator: r.NguoiTao || "",
    totalTables: Number(r.TongBang || BACKUP_TABLES.length),
    totalRows: Number(r.TongBanGhi || 0),
  }));
  return {
    mode: db.kind || (db.isCloud ? "supabase" : "sqlite"),
    isCloud: Boolean(db.isCloud),
    folder: db.isCloud ? "Cloud Database (Supabase • bảng sys_SaoLuu)" : "CSDL cục bộ (SQLite • bảng sys_SaoLuu)",
    dbStatus: db.isCloud ? "Supabase PostgreSQL (13 bảng)" : "PRAGMA 11 bảng + sys",
    files,
    backups: files,
  };
}

export async function createDatabaseBackup(db, sess, opts = {}) {
  await ensureBackupStorage(db);
  const allData = await Promise.all(BACKUP_TABLES.map((t) => db.selectAll(t)));
  const tablesObj = {};
  let totalRows = 0;
  BACKUP_TABLES.forEach((tbl, idx) => {
    const rows = Array.isArray(allData[idx]) ? allData[idx] : [];
    tablesObj[tbl] = rows;
    totalRows += rows.length;
  });

  const now = new Date();
  const vn = new Date(now.getTime() + 7 * 3600 * 1000);
  const stamp = [
    vn.getUTCFullYear(),
    String(vn.getUTCMonth() + 1).padStart(2, "0"),
    String(vn.getUTCDate()).padStart(2, "0"),
    "_",
    String(vn.getUTCHours()).padStart(2, "0"),
    String(vn.getUTCMinutes()).padStart(2, "0"),
    String(vn.getUTCSeconds()).padStart(2, "0"),
  ].join("");
  const ms = String(now.getUTCMilliseconds()).padStart(3, "0");
  const ma = `BKP_${stamp}_${ms}`;
  const creator = sess?.username ? `${sess.username}${sess.hoTen ? ` (${sess.hoTen})` : ""}` : "Hệ thống";
  const source = opts.source || (db.isCloud ? "Web / Cloud" : "SQLite");
  const prefix = opts.prefix || "DokkaebiBackup";
  const name = `${prefix}_${stamp}.json`;

  const snapshot = {
    version: "dokkaebi-backup-v1",
    maSaoLuu: ma,
    createdAt: now.toISOString(),
    creator,
    source,
    totalTables: BACKUP_TABLES.length,
    totalRows,
    tables: tablesObj,
  };

  const jsonStr = JSON.stringify(snapshot);
  const byteSize = Buffer.byteLength(jsonStr, "utf8");

  await db.insert("sys_SaoLuu", {
    MaSaoLuu: ma,
    TenBanSao: name,
    NguoiTao: creator,
    Nguon: source,
    TongBang: BACKUP_TABLES.length,
    TongBanGhi: totalRows,
    KichThuocBytes: byteSize,
    DuLieuJson: db.isCloud ? snapshot : jsonStr,
    NgayTao: now.toISOString(),
  });

  return {
    message: `Đã sao lưu thành công ${BACKUP_TABLES.length} bảng (${totalRows} bản ghi, ${Math.max(1, Math.round(byteSize / 1024))} KB) vào CSDL ${db.isCloud ? "Supabase" : "SQLite"}!`,
    backup: {
      id: ma,
      path: ma,
      name,
      totalTables: BACKUP_TABLES.length,
      totalRows,
      sizeKb: Math.max(1, Math.round((byteSize / 1024) * 10) / 10),
    },
  };
}

export async function exportDatabaseBackup(db, id) {
  await ensureBackupStorage(db);
  const row = await db.selectOne("sys_SaoLuu", { MaSaoLuu: id });
  if (!row) throw new ApiError(`Không tìm thấy bản sao lưu [${id}] trong CSDL.`, 404);
  const snap = typeof row.DuLieuJson === "string" ? JSON.parse(row.DuLieuJson) : row.DuLieuJson;
  return {
    filename: row.TenBanSao || `${id}.json`,
    mime: "application/json; charset=utf-8",
    content: JSON.stringify(snap, null, 2),
  };
}

export async function restoreDatabaseBackup(db, sess, body = {}) {
  await ensureBackupStorage(db);
  let snapshot = body.snapshot && typeof body.snapshot === "object" ? body.snapshot : null;
  let label = body.filename || "Tệp tải lên";

  if (!snapshot) {
    const id = String(body.id || body.path || "").trim();
    if (!id) throw new ApiError("Vui lòng chọn một bản sao lưu hoặc tệp sao lưu hợp lệ!", 400);
    const row = await db.selectOne("sys_SaoLuu", { MaSaoLuu: id });
    if (!row) throw new ApiError(`Không tìm thấy bản sao lưu [${id}] trong CSDL.`, 404);
    snapshot = typeof row.DuLieuJson === "string" ? JSON.parse(row.DuLieuJson) : row.DuLieuJson;
    label = row.TenBanSao || id;
  }

  const tables = snapshot?.tables;
  if (!tables || typeof tables !== "object") {
    throw new ApiError("Tệp/bản sao lưu không đúng định dạng Dokkaebi Backup (.json)!", 400);
  }
  for (const required of ["XaPhuong", "DiemDenDichVu", "NhanVien", "KhachHang"]) {
    if (!Array.isArray(tables[required])) {
      throw new ApiError(`Bản sao lưu thiếu bảng dữ liệu cốt lõi [${required}]!`, 400);
    }
  }

  // Always create a Pre-Restore safety backup inside sys_SaoLuu first!
  const safety = await createDatabaseBackup(db, sess, { source: "Pre-Restore", prefix: "PreRestore" });

  // Delete child tables before parent tables (respecting all FK constraints)
  for (const tbl of [...BACKUP_TABLES].reverse()) {
    await db.clearTable(tbl, TABLE_NOT_NULL_COL[tbl]);
  }
  // Insert parent tables before child tables
  let restoredRows = 0;
  for (const tbl of BACKUP_TABLES) {
    const rows = Array.isArray(tables[tbl]) ? tables[tbl] : [];
    if (rows.length) {
      await db.insertMany(tbl, rows);
      restoredRows += rows.length;
    }
  }
  db.invalidateCache();

  return {
    message: `Đã phục hồi thành công ${restoredRows} bản ghi từ [${label}] (đã tự tạo bản dự phòng an toàn ${safety.backup.name})!`,
    restoredRows,
    preRestoreBackup: safety.backup.name,
  };
}

export async function deleteDatabaseBackup(db, id) {
  await ensureBackupStorage(db);
  await db.deleteWhere("sys_SaoLuu", { MaSaoLuu: id });
  return { message: `Đã xóa bản sao lưu [${id}].` };
}
