# -*- coding: utf-8 -*-
r"""
Xuat toan bo 11 bang ERD chuan (53 cot, SPEC v9), 10 khoa ngoai, 15 rang buoc toan ven phi khoa R1-R15
cung cac bang he thong van hanh (sys_TaiKhoan, sys_ViTriLive, sys_ChiTietDVDK) tu d:\prjBtnhom\DokkaebiTravel.accdb sang SQLite doc lap: d:\prjBtnhom\app\DokkaebiTravel.db
"""
import gc
import os
import sqlite3
import win32com.client

ACCDB_PATH = r"d:\prjBtnhom\DokkaebiTravel.accdb"
DB_PATH = r"d:\prjBtnhom\app\DokkaebiTravel.db"

SCHEMA_SQL = """
PRAGMA foreign_keys = ON;

CREATE TABLE XaPhuong (
    MaXP TEXT PRIMARY KEY,
    TenXP TEXT NOT NULL,
    ShapeXP TEXT,
    CONSTRAINT R10_XaPhuong_Shape CHECK (
        ShapeXP IS NULL OR upper(TRIM(ShapeXP)) LIKE 'POLYGON((%,%,%,%))'
    )
);

CREATE TABLE LoaiDDDV (
    MaLoaiDDDV TEXT PRIMARY KEY,
    TenLoaiDDDV TEXT NOT NULL,
    ThoiLuongThamQuan INTEGER NOT NULL CONSTRAINT R8_LoaiDDDV_ThoiLuong CHECK (ThoiLuongThamQuan > 0)
);

CREATE TABLE DiemDenDichVu (
    MaDDDV TEXT PRIMARY KEY,
    MaLoaiDDDV TEXT NOT NULL,
    MaXP TEXT NOT NULL,
    TenDDDV TEXT NOT NULL,
    GioMo TEXT,
    GioDong TEXT,
    ShapeDDDV TEXT NOT NULL,
    GiaVe REAL NOT NULL DEFAULT 0 CONSTRAINT R14_DiemDen_GiaVe CHECK (GiaVe >= 0),
    CONSTRAINT R3_DiemDen_Gio CHECK (
        (GioMo IS NULL AND GioDong IS NULL)
        OR (GioMo IS NOT NULL AND GioDong IS NOT NULL AND GioDong > GioMo)
    ),
    CONSTRAINT R9_DiemDen_Shape CHECK (
        upper(TRIM(ShapeDDDV)) LIKE 'POINT(% %)'
        AND CAST(substr(TRIM(ShapeDDDV), 7, instr(substr(TRIM(ShapeDDDV), 7), ' ') - 1) AS REAL) BETWEEN 108.8 AND 109.6
        AND CAST(substr(TRIM(ShapeDDDV), instr(TRIM(ShapeDDDV), ' ') + 1, length(TRIM(ShapeDDDV)) - instr(TRIM(ShapeDDDV), ' ') - 1) AS REAL) BETWEEN 11.5 AND 12.6
    ),
    CONSTRAINT FK_DiemDen_XaPhuong FOREIGN KEY (MaXP) REFERENCES XaPhuong(MaXP) ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT FK_DiemDen_LoaiDDDV FOREIGN KEY (MaLoaiDDDV) REFERENCES LoaiDDDV(MaLoaiDDDV) ON UPDATE CASCADE ON DELETE RESTRICT
);

CREATE TABLE LoaiDVDK (
    MaLoaiDVDK TEXT PRIMARY KEY,
    TenLoaiDVDK TEXT NOT NULL,
    ChiPhi REAL NOT NULL DEFAULT 0 CONSTRAINT R4_LoaiDVDK_ChiPhi CHECK (ChiPhi >= 0)
);

CREATE TABLE DVDiKem (
    MaDVDK TEXT PRIMARY KEY,
    MaXP TEXT NOT NULL,
    MaLoaiDVDK TEXT NOT NULL,
    TenDVDK TEXT NOT NULL,
    ShapeDVDK TEXT NOT NULL,
    CONSTRAINT R9_DVDiKem_Shape CHECK (
        upper(TRIM(ShapeDVDK)) LIKE 'POINT(% %)'
        AND CAST(substr(TRIM(ShapeDVDK), 7, instr(substr(TRIM(ShapeDVDK), 7), ' ') - 1) AS REAL) BETWEEN 108.8 AND 109.6
        AND CAST(substr(TRIM(ShapeDVDK), instr(TRIM(ShapeDVDK), ' ') + 1, length(TRIM(ShapeDVDK)) - instr(TRIM(ShapeDVDK), ' ') - 1) AS REAL) BETWEEN 11.5 AND 12.6
    ),
    CONSTRAINT FK_DVDiKem_XaPhuong FOREIGN KEY (MaXP) REFERENCES XaPhuong(MaXP) ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT FK_DVDiKem_LoaiDVDK FOREIGN KEY (MaLoaiDVDK) REFERENCES LoaiDVDK(MaLoaiDVDK) ON UPDATE CASCADE ON DELETE RESTRICT
);

CREATE TABLE LoaiNV (
    MaLoaiNV TEXT PRIMARY KEY,
    TenLoaiNV TEXT NOT NULL
);

CREATE TABLE NhanVien (
    MaNV TEXT PRIMARY KEY,
    MaLoaiNV TEXT NOT NULL,
    HoNV TEXT NOT NULL,
    TenNV TEXT NOT NULL,
    CONSTRAINT FK_NhanVien_LoaiNV FOREIGN KEY (MaLoaiNV) REFERENCES LoaiNV(MaLoaiNV) ON UPDATE CASCADE ON DELETE RESTRICT
);

CREATE TABLE LoaiKH (
    MaLoaiKH TEXT PRIMARY KEY,
    TenLoaiKH TEXT NOT NULL
);

CREATE TABLE KhachHang (
    MaKH TEXT PRIMARY KEY,
    MaLoaiKH TEXT NOT NULL,
    HoKH TEXT NOT NULL,
    TenKH TEXT NOT NULL,
    NgaySinh TEXT,
    DiaChi TEXT,
    SDT TEXT UNIQUE,
    GioiTinh TEXT CONSTRAINT R5_KhachHang_GioiTinh CHECK (GioiTinh IS NULL OR GioiTinh IN ('Nam', 'Nữ', 'Khác')),
    Gmail TEXT UNIQUE CONSTRAINT R7_KhachHang_GmailFormat CHECK (
        Gmail IS NULL OR (instr(Gmail, '@') > 1 AND length(Gmail) > instr(Gmail, '@'))
    ),
    CONSTRAINT FK_KhachHang_LoaiKH FOREIGN KEY (MaLoaiKH) REFERENCES LoaiKH(MaLoaiKH) ON UPDATE CASCADE ON DELETE RESTRICT
);

-- R6: KhachHang.NgaySinh < Today
CREATE TRIGGER TR_KhachHang_R6_Insert BEFORE INSERT ON KhachHang
WHEN NEW.NgaySinh IS NOT NULL AND NEW.NgaySinh >= date('now', '+7 hours')
BEGIN
    SELECT RAISE(ABORT, 'R6: Ngày sinh của khách hàng phải nhỏ hơn ngày hiện tại.');
END;

CREATE TRIGGER TR_KhachHang_R6_Update BEFORE UPDATE ON KhachHang
WHEN NEW.NgaySinh IS NOT NULL AND NEW.NgaySinh >= date('now', '+7 hours')
BEGIN
    SELECT RAISE(ABORT, 'R6: Ngày sinh của khách hàng phải nhỏ hơn ngày hiện tại.');
END;

-- R7: KhachHang SDT & Gmail unique (case-insensitive Gmail + clear Vietnamese message)
CREATE TRIGGER TR_KhachHang_R7_SDT_Insert BEFORE INSERT ON KhachHang
WHEN NEW.SDT IS NOT NULL AND EXISTS (SELECT 1 FROM KhachHang WHERE SDT = NEW.SDT)
BEGIN
    SELECT RAISE(ABORT, 'R7: Số điện thoại khách hàng đã tồn tại trên hệ thống.');
END;

CREATE TRIGGER TR_KhachHang_R7_SDT_Update BEFORE UPDATE ON KhachHang
WHEN NEW.SDT IS NOT NULL AND EXISTS (SELECT 1 FROM KhachHang WHERE SDT = NEW.SDT AND MaKH <> OLD.MaKH)
BEGIN
    SELECT RAISE(ABORT, 'R7: Số điện thoại khách hàng đã tồn tại trên hệ thống.');
END;

CREATE TRIGGER TR_KhachHang_R7_Gmail_Insert BEFORE INSERT ON KhachHang
WHEN NEW.Gmail IS NOT NULL AND EXISTS (SELECT 1 FROM KhachHang WHERE lower(Gmail) = lower(NEW.Gmail))
BEGIN
    SELECT RAISE(ABORT, 'R7: Địa chỉ Gmail khách hàng đã tồn tại trên hệ thống.');
END;

CREATE TRIGGER TR_KhachHang_R7_Gmail_Update BEFORE UPDATE ON KhachHang
WHEN NEW.Gmail IS NOT NULL AND EXISTS (SELECT 1 FROM KhachHang WHERE lower(Gmail) = lower(NEW.Gmail) AND MaKH <> OLD.MaKH)
BEGIN
    SELECT RAISE(ABORT, 'R7: Địa chỉ Gmail khách hàng đã tồn tại trên hệ thống.');
END;

CREATE TABLE LichTrinh (
    MaLT TEXT PRIMARY KEY,
    MaNV TEXT NOT NULL,
    MaKH TEXT NOT NULL,
    NgayBD TEXT NOT NULL,
    NgayKT TEXT NOT NULL,
    QuangDuong REAL DEFAULT 0 CONSTRAINT R2_LichTrinh_QuangDuong CHECK (QuangDuong IS NULL OR QuangDuong >= 0),
    ShapeLT TEXT,
    CONSTRAINT R1_LichTrinh_NgayKT CHECK (NgayKT >= NgayBD),
    CONSTRAINT R2_LichTrinh_ShapeLT CHECK (
        ShapeLT IS NULL
        OR (upper(TRIM(ShapeLT)) LIKE 'LINESTRING(%)' AND QuangDuong IS NOT NULL AND QuangDuong > 0)
    ),
    CONSTRAINT FK_LichTrinh_NhanVien FOREIGN KEY (MaNV) REFERENCES NhanVien(MaNV) ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT FK_LichTrinh_KhachHang FOREIGN KEY (MaKH) REFERENCES KhachHang(MaKH) ON UPDATE CASCADE ON DELETE RESTRICT
);

CREATE TABLE ChiTietLichTrinh (
    MaDDDV TEXT NOT NULL,
    MaLT TEXT NOT NULL,
    ThuTu INTEGER CONSTRAINT R11_ChiTiet_ThuTu CHECK (ThuTu IS NULL OR ThuTu > 0),
    NgayThamQuan TEXT,
    GioDen TEXT,
    SoLuongVeDDDV INTEGER CONSTRAINT R12_ChiTiet_SoLuongVe CHECK (SoLuongVeDDDV IS NULL OR SoLuongVeDDDV > 0),
    SoLuongDVDK INTEGER CONSTRAINT R15_ChiTiet_SoLuongDVDK CHECK (SoLuongDVDK IS NULL OR SoLuongDVDK > 0),
    PRIMARY KEY (MaDDDV, MaLT),
    CONSTRAINT FK_ChiTiet_LichTrinh FOREIGN KEY (MaLT) REFERENCES LichTrinh(MaLT) ON UPDATE CASCADE ON DELETE CASCADE,
    CONSTRAINT FK_ChiTiet_DDDV FOREIGN KEY (MaDDDV) REFERENCES DiemDenDichVu(MaDDDV) ON UPDATE CASCADE ON DELETE RESTRICT
);

-- R13: (MaLT, ThuTu) unique while allowing multiple NULL ThuTu
CREATE UNIQUE INDEX UX_ChiTiet_MaLT_ThuTu ON ChiTietLichTrinh(MaLT, ThuTu) WHERE ThuTu IS NOT NULL;

-- R12: NgayThamQuan must fall within [NgayBD, NgayKT] of parent LichTrinh
CREATE TRIGGER TR_ChiTiet_R12_Insert BEFORE INSERT ON ChiTietLichTrinh
WHEN NEW.NgayThamQuan IS NOT NULL
  AND EXISTS (
      SELECT 1 FROM LichTrinh lt
      WHERE lt.MaLT = NEW.MaLT
        AND (NEW.NgayThamQuan < lt.NgayBD OR NEW.NgayThamQuan > lt.NgayKT)
  )
BEGIN
    SELECT RAISE(ABORT, 'R12: Ngày tham quan của điểm đến phải nằm trong khoảng [NgayBD, NgayKT] của lịch trình.');
END;

CREATE TRIGGER TR_ChiTiet_R12_Update BEFORE UPDATE ON ChiTietLichTrinh
WHEN NEW.NgayThamQuan IS NOT NULL
  AND EXISTS (
      SELECT 1 FROM LichTrinh lt
      WHERE lt.MaLT = NEW.MaLT
        AND (NEW.NgayThamQuan < lt.NgayBD OR NEW.NgayThamQuan > lt.NgayKT)
  )
BEGIN
    SELECT RAISE(ABORT, 'R12: Ngày tham quan của điểm đến phải nằm trong khoảng [NgayBD, NgayKT] của lịch trình.');
END;

CREATE TRIGGER TR_LichTrinh_R12_Update BEFORE UPDATE OF NgayBD, NgayKT ON LichTrinh
WHEN EXISTS (
    SELECT 1 FROM ChiTietLichTrinh c
    WHERE c.MaLT = NEW.MaLT
      AND c.NgayThamQuan IS NOT NULL
      AND (c.NgayThamQuan < NEW.NgayBD OR c.NgayThamQuan > NEW.NgayKT)
)
BEGIN
    SELECT RAISE(ABORT, 'R12: Không thể thu hẹp khoảng ngày lịch trình khi còn điểm tham quan nằm ngoài [NgayBD, NgayKT].');
END;

-- R12: GioDen must fall within [GioMo, GioDong] of DiemDenDichVu
CREATE TRIGGER TR_ChiTiet_R12_GioDen_Insert BEFORE INSERT ON ChiTietLichTrinh
WHEN NEW.GioDen IS NOT NULL
  AND EXISTS (
      SELECT 1 FROM DiemDenDichVu d
      WHERE d.MaDDDV = NEW.MaDDDV
        AND d.GioMo IS NOT NULL AND d.GioDong IS NOT NULL
        AND (NEW.GioDen < d.GioMo OR NEW.GioDen > d.GioDong)
  )
BEGIN
    SELECT RAISE(ABORT, 'R12: Giờ đến phải nằm trong khung giờ hoạt động [GioMo, GioDong] của điểm đến.');
END;

CREATE TRIGGER TR_ChiTiet_R12_GioDen_Update BEFORE UPDATE ON ChiTietLichTrinh
WHEN NEW.GioDen IS NOT NULL
  AND EXISTS (
      SELECT 1 FROM DiemDenDichVu d
      WHERE d.MaDDDV = NEW.MaDDDV
        AND d.GioMo IS NOT NULL AND d.GioDong IS NOT NULL
        AND (NEW.GioDen < d.GioMo OR NEW.GioDen > d.GioDong)
  )
BEGIN
    SELECT RAISE(ABORT, 'R12: Giờ đến phải nằm trong khung giờ hoạt động [GioMo, GioDong] của điểm đến.');
END;

-- Performance indexes matching query & join patterns
CREATE INDEX IX_ChiTiet_MaLT ON ChiTietLichTrinh(MaLT);
CREATE INDEX IX_LichTrinh_MaKH ON LichTrinh(MaKH);
CREATE INDEX IX_LichTrinh_MaNV ON LichTrinh(MaNV);
CREATE INDEX IX_DiemDen_MaXP ON DiemDenDichVu(MaXP);
CREATE INDEX IX_DVDiKem_MaXP ON DVDiKem(MaXP);

-- Bang he thong van hanh: sys_TaiKhoan & sys_ViTriLive
CREATE TABLE sys_TaiKhoan (
    TenDangNhap TEXT PRIMARY KEY,
    MatKhauHash TEXT NOT NULL,
    LoaiTK TEXT NOT NULL CHECK (LoaiTK IN ('NV', 'KH')),
    MaNV TEXT UNIQUE REFERENCES NhanVien(MaNV) ON UPDATE CASCADE ON DELETE CASCADE,
    MaKH TEXT UNIQUE REFERENCES KhachHang(MaKH) ON UPDATE CASCADE ON DELETE CASCADE,
    TrangThai TEXT NOT NULL DEFAULT 'Hoạt động' CHECK (TrangThai IN ('Hoạt động', 'Tạm khóa')),
    NgayTao TEXT DEFAULT (datetime('now', '+7 hours')),
    LanDangNhapCuoi TEXT,
    CHECK ((LoaiTK = 'NV' AND MaNV IS NOT NULL AND MaKH IS NULL) OR (LoaiTK = 'KH' AND MaKH IS NOT NULL AND MaNV IS NULL))
);
CREATE INDEX IX_sys_TaiKhoan_MaNV ON sys_TaiKhoan(MaNV);
CREATE INDEX IX_sys_TaiKhoan_MaKH ON sys_TaiKhoan(MaKH);

CREATE TABLE sys_ViTriLive (
    MaPhien TEXT PRIMARY KEY,
    TenDangNhap TEXT NOT NULL DEFAULT '',
    HoTen TEXT NOT NULL DEFAULT '',
    VaiTro TEXT NOT NULL DEFAULT '',
    MaLT TEXT REFERENCES LichTrinh(MaLT) ON UPDATE CASCADE ON DELETE SET NULL,
    ViDo REAL NOT NULL,
    KinhDo REAL NOT NULL,
    DoChinhXac REAL NOT NULL DEFAULT 15,
    TocDoKmh REAL NOT NULL DEFAULT 0,
    HuongDi REAL NOT NULL DEFAULT 0,
    CapNhatLuc TEXT NOT NULL DEFAULT (datetime('now', '+7 hours'))
);
CREATE INDEX IX_sys_ViTriLive_CapNhat ON sys_ViTriLive(CapNhatLuc);

-- Bang chi tiet thue nhieu DVDiKem cho 1 DiemDenDichVu trong 1 LichTrinh (tach khoi 11 bang ERD chuan)
CREATE TABLE sys_ChiTietDVDK (
    MaLT TEXT NOT NULL,
    MaDDDV TEXT NOT NULL,
    MaDVDK TEXT NOT NULL,
    SoLuongDVDK INTEGER NOT NULL CHECK (SoLuongDVDK > 0),
    PRIMARY KEY (MaLT, MaDDDV, MaDVDK),
    CONSTRAINT FK_sys_CTDVDK_ChiTiet FOREIGN KEY (MaDDDV, MaLT) REFERENCES ChiTietLichTrinh(MaDDDV, MaLT) ON UPDATE CASCADE ON DELETE CASCADE,
    CONSTRAINT FK_sys_CTDVDK_DVDK FOREIGN KEY (MaDVDK) REFERENCES DVDiKem(MaDVDK) ON UPDATE CASCADE ON DELETE RESTRICT
);
CREATE INDEX IX_sys_ChiTietDVDK_Stop ON sys_ChiTietDVDK(MaLT, MaDDDV);
CREATE INDEX IX_sys_ChiTietDVDK_MaDVDK ON sys_ChiTietDVDK(MaDVDK);
"""

TABLE_ORDER = [
    ("XaPhuong", ["MaXP", "TenXP", "ShapeXP"]),
    ("LoaiDDDV", ["MaLoaiDDDV", "TenLoaiDDDV", "ThoiLuongThamQuan"]),
    ("DiemDenDichVu", ["MaDDDV", "MaLoaiDDDV", "MaXP", "TenDDDV", "GioMo", "GioDong", "ShapeDDDV", "GiaVe"]),
    ("LoaiDVDK", ["MaLoaiDVDK", "TenLoaiDVDK", "ChiPhi"]),
    ("DVDiKem", ["MaDVDK", "MaXP", "MaLoaiDVDK", "TenDVDK", "ShapeDVDK"]),
    ("LoaiNV", ["MaLoaiNV", "TenLoaiNV"]),
    ("NhanVien", ["MaNV", "MaLoaiNV", "HoNV", "TenNV"]),
    ("LoaiKH", ["MaLoaiKH", "TenLoaiKH"]),
    ("KhachHang", ["MaKH", "MaLoaiKH", "HoKH", "TenKH", "NgaySinh", "DiaChi", "SDT", "GioiTinh", "Gmail"]),
    ("LichTrinh", ["MaLT", "MaNV", "MaKH", "NgayBD", "NgayKT", "QuangDuong", "ShapeLT"]),
    ("ChiTietLichTrinh", ["MaDDDV", "MaLT", "ThuTu", "NgayThamQuan", "GioDen", "SoLuongVeDDDV", "SoLuongDVDK"]),
]

SEED_SYS_DVDK = [
    ("LT001", "DD01", "DV09", 1),
    ("LT001", "DD01", "DV10", 1),
    ("LT001", "DD07", "DV04", 1),
    ("LT001", "DD12", "DV13", 1),
    ("LT001", "DD18", "DV15", 1),
    ("LT001", "DD13", "DV02", 2),
    ("LT002", "DD12", "DV05", 4),
    ("LT002", "DD19", "DV14", 2),
    ("LT002", "DD25", "DV11", 2),
    ("LT003", "DD02", "DV17", 2),
    ("LT004", "DD13", "DV01", 1),
    ("LT005", "DD07", "DV04", 1),
    ("LT006", "DD21", "DV06", 1),
    ("LT007", "DD13", "DV03", 1),
]

TIME_COLS = {"GioMo", "GioDong", "GioDen"}
DATE_COLS = {"NgaySinh", "NgayBD", "NgayKT", "NgayThamQuan"}


def hide_access_window(app):
    try:
        app.Visible = False
    except Exception:
        pass
    try:
        import ctypes
        u32 = ctypes.windll.user32
        hwnd = app.hWndAccessApp()
        if hwnd:
            u32.ShowWindow(hwnd, 4)  # SW_SHOWNOACTIVATE
            u32.SetWindowPos(hwnd, 1, -32000, -32000, 0, 0, 0x0001 | 0x0010 | 0x0080)
    except Exception:
        pass


def fmt_val(col, val, tbl=None):
    if val is None:
        if col == "QuangDuong" and tbl == "LichTrinh":
            return 0.0
        if col == "GiaVe" and tbl == "DiemDenDichVu":
            return 0.0
        return None
    if hasattr(val, "year") and hasattr(val, "hour"):
        if col in TIME_COLS:
            return f"{val.hour:02d}:{val.minute:02d}"
        if col in DATE_COLS:
            return f"{val.year:04d}-{val.month:02d}-{val.day:02d}"
    if isinstance(val, (int, float)):
        return val
    try:
        from decimal import Decimal
        if isinstance(val, Decimal):
            return float(val)
    except Exception:
        pass
    s = str(val)
    if col in ("ShapeLT", "SDT", "Gmail", "MaDVDK") and not s.strip():
        return None
    return s


def _expect_fail(conn, sql, label):
    try:
        conn.execute(sql)
    except sqlite3.IntegrityError:
        print(f"  [SQLite PASS] {label}")
        return
    raise AssertionError(f"SQLite constraint {label} DID NOT fail for: {sql}")


def validate_exported_db(conn):
    conn.execute("PRAGMA foreign_keys = ON;")
    tbls = [
        r[0]
        for r in conn.execute(
            "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sys_%' AND name NOT LIKE 'sqlite_%' ORDER BY name"
        ).fetchall()
    ]
    assert len(tbls) == 11, f"Expected 11 ERD tables, got {tbls}"
    sys_tbls = {
        r[0]
        for r in conn.execute(
            "SELECT name FROM sqlite_master WHERE type='table' AND name LIKE 'sys_%' ORDER BY name"
        ).fetchall()
    }
    assert {"sys_TaiKhoan", "sys_ViTriLive", "sys_ChiTietDVDK"}.issubset(sys_tbls), f"Missing sys tables: {sys_tbls}"

    total_cols = 0
    for tbl, expected_cols in TABLE_ORDER:
        actual_cols = [r[1] for r in conn.execute(f"PRAGMA table_info({tbl});").fetchall()]
        assert actual_cols == expected_cols, f"{tbl} column mismatch: expected {expected_cols}, got {actual_cols}"
        total_cols += len(actual_cols)
    assert total_cols == 53, f"Expected 53 columns total, got {total_cols}"

    integ = conn.execute("PRAGMA integrity_check;").fetchone()[0]
    assert str(integ).lower() == "ok", f"PRAGMA integrity_check failed: {integ}"

    fk_errs = conn.execute("PRAGMA foreign_key_check;").fetchall()
    assert not fk_errs, f"PRAGMA foreign_key_check failed: {fk_errs}"

    total_fks = sum(len(conn.execute(f"PRAGMA foreign_key_list({t});").fetchall()) for t in tbls)
    assert total_fks == 10, f"Expected 10 foreign keys across 11 ERD tables, got {total_fks}"
    sys_dvdk_fks = len({r[0] for r in conn.execute("PRAGMA foreign_key_list(sys_ChiTietDVDK);").fetchall()})
    assert sys_dvdk_fks == 2, f"Expected 2 FKs on sys_ChiTietDVDK, got {sys_dvdk_fks}"

    idxs = {r[0] for r in conn.execute("SELECT name FROM sqlite_master WHERE type='index'").fetchall()}
    assert "UX_ChiTiet_MaLT_ThuTu" in idxs, "Missing R13 unique index UX_ChiTiet_MaLT_ThuTu"

    trgs = {r[0] for r in conn.execute("SELECT name FROM sqlite_master WHERE type='trigger'").fetchall()}
    for req_trg in (
        "TR_KhachHang_R6_Insert", "TR_KhachHang_R6_Update",
        "TR_KhachHang_R7_SDT_Insert", "TR_KhachHang_R7_SDT_Update",
        "TR_KhachHang_R7_Gmail_Insert", "TR_KhachHang_R7_Gmail_Update",
        "TR_ChiTiet_R12_Insert", "TR_ChiTiet_R12_Update", "TR_LichTrinh_R12_Update",
        "TR_ChiTiet_R12_GioDen_Insert", "TR_ChiTiet_R12_GioDen_Update",
    ):
        assert req_trg in trgs, f"Missing required trigger: {req_trg}"

    bad_r12_ngay = conn.execute(
        "SELECT c.MaLT, c.MaDDDV, c.NgayThamQuan, lt.NgayBD, lt.NgayKT "
        "FROM ChiTietLichTrinh c JOIN LichTrinh lt ON c.MaLT = lt.MaLT "
        "WHERE c.NgayThamQuan IS NOT NULL "
        "AND (c.NgayThamQuan < lt.NgayBD OR c.NgayThamQuan > lt.NgayKT)"
    ).fetchall()
    assert not bad_r12_ngay, f"ChiTietLichTrinh rows outside [NgayBD, NgayKT] (R12): {bad_r12_ngay}"

    bad_r12_gio = conn.execute(
        "SELECT c.MaLT, c.MaDDDV, c.GioDen, d.GioMo, d.GioDong "
        "FROM ChiTietLichTrinh c JOIN DiemDenDichVu d ON c.MaDDDV = d.MaDDDV "
        "WHERE c.GioDen IS NOT NULL "
        "AND d.GioMo IS NOT NULL AND d.GioDong IS NOT NULL "
        "AND (c.GioDen < d.GioMo OR c.GioDen > d.GioDong)"
    ).fetchall()
    assert not bad_r12_gio, f"ChiTietLichTrinh rows outside [GioMo, GioDong] (R12): {bad_r12_gio}"

    bad_r15 = conn.execute(
        "SELECT MaLT, MaDDDV, SoLuongDVDK FROM ChiTietLichTrinh "
        "WHERE SoLuongDVDK IS NOT NULL AND SoLuongDVDK <= 0"
    ).fetchall()
    assert not bad_r15, f"ChiTietLichTrinh rows violating R15: {bad_r15}"
    bad_sys_dvdk = conn.execute(
        "SELECT MaLT, MaDDDV, MaDVDK, SoLuongDVDK FROM sys_ChiTietDVDK WHERE SoLuongDVDK IS NULL OR SoLuongDVDK <= 0"
    ).fetchall()
    assert not bad_sys_dvdk, f"sys_ChiTietDVDK rows violating SoLuongDVDK > 0: {bad_sys_dvdk}"

    # Full R1-R15 SQLite constraint tests inside a rolled-back savepoint
    conn.execute("SAVEPOINT test_r1_r15;")
    try:
        _expect_fail(conn, "INSERT INTO LichTrinh (MaLT,MaNV,MaKH,NgayBD,NgayKT,QuangDuong) VALUES ('LTT','NV02','KH001','2026-12-20','2026-12-18',0)", "R1 NgayKT >= NgayBD")
        _expect_fail(conn, "INSERT INTO LichTrinh (MaLT,MaNV,MaKH,NgayBD,NgayKT,QuangDuong) VALUES ('LTT','NV02','KH001','2026-12-20','2026-12-21',-5)", "R2 QuangDuong >= 0")
        _expect_fail(conn, "INSERT INTO LichTrinh (MaLT,MaNV,MaKH,NgayBD,NgayKT,QuangDuong,ShapeLT) VALUES ('LTT','NV02','KH001','2026-12-20','2026-12-21',0,'LINESTRING(109.19 12.24, 109.20 12.25)')", "R2 ShapeLT => QuangDuong > 0")
        _expect_fail(conn, "INSERT INTO DiemDenDichVu (MaDDDV,MaLoaiDDDV,MaXP,TenDDDV,GioMo,GioDong,ShapeDDDV,GiaVe) VALUES ('DDT','DT','XP01','T','18:00','07:00','POINT(109.1950 12.2400)',0)", "R3 GioDong > GioMo")
        _expect_fail(conn, "INSERT INTO LoaiDVDK (MaLoaiDVDK,TenLoaiDVDK,ChiPhi) VALUES ('TST','T',-1)", "R4 ChiPhi >= 0")
        _expect_fail(conn, "INSERT INTO KhachHang (MaKH,MaLoaiKH,HoKH,TenKH,SDT,GioiTinh,Gmail) VALUES ('KHT','TH','A','B','0999888777','ABC','x@gmail.com')", "R5 GioiTinh")
        _expect_fail(conn, "INSERT INTO KhachHang (MaKH,MaLoaiKH,HoKH,TenKH,NgaySinh,SDT,GioiTinh,Gmail) VALUES ('KHT','TH','A','B','2099-01-01','0999888777','Nam','x@gmail.com')", "R6 NgaySinh < Today")
        _expect_fail(conn, "INSERT INTO KhachHang (MaKH,MaLoaiKH,HoKH,TenKH,SDT,GioiTinh,Gmail) VALUES ('KHT','TH','A','B','01012345001','Nam','other@gmail.com')", "R7 SDT unique")
        _expect_fail(conn, "INSERT INTO KhachHang (MaKH,MaLoaiKH,HoKH,TenKH,SDT,GioiTinh,Gmail) VALUES ('KHT','TH','A','B','0999888666','Nam','JIHOON.PARK@gmail.com')", "R7 Gmail unique CI")
        _expect_fail(conn, "INSERT INTO KhachHang (MaKH,MaLoaiKH,HoKH,TenKH,SDT,GioiTinh,Gmail) VALUES ('KHT','TH','A','B','0999888555','Nam','invalid_no_at')", "R7 Gmail format @")
        _expect_fail(conn, "INSERT INTO LoaiDDDV (MaLoaiDDDV,TenLoaiDDDV,ThoiLuongThamQuan) VALUES ('TST','T',0)", "R8 ThoiLuongThamQuan > 0")
        _expect_fail(conn, "INSERT INTO DiemDenDichVu (MaDDDV,MaLoaiDDDV,MaXP,TenDDDV,GioMo,GioDong,ShapeDDDV,GiaVe) VALUES ('DDT','DT','XP01','T','07:00','17:00','POINT(105.8000 21.0200)',0)", "R9 ShapeDDDV bounds")
        _expect_fail(conn, "INSERT INTO DVDiKem (MaDVDK,MaXP,MaLoaiDVDK,TenDVDK,ShapeDVDK) VALUES ('DVT','XP01','XE','T','POINT(105.8000 21.0200)')", "R9 ShapeDVDK bounds")
        _expect_fail(conn, "INSERT INTO XaPhuong (MaXP,TenXP,ShapeXP) VALUES ('XP99','T','POLYGON((109.19 12.24, 109.20 12.24))')", "R10 ShapeXP >= 4 vertices")
        _expect_fail(conn, "INSERT INTO ChiTietLichTrinh (MaDDDV,MaLT,ThuTu) VALUES ('DD10','LT003',0)", "R11 ThuTu > 0")
        _expect_fail(conn, "INSERT INTO ChiTietLichTrinh (MaDDDV,MaLT,NgayThamQuan) VALUES ('DD10','LT003','2026-12-25')", "R12 NgayThamQuan in [NgayBD, NgayKT]")
        _expect_fail(conn, "INSERT INTO ChiTietLichTrinh (MaDDDV,MaLT,GioDen) VALUES ('DD13','LT003','09:00')", "R12 GioDen in [GioMo, GioDong]")
        _expect_fail(conn, "INSERT INTO ChiTietLichTrinh (MaDDDV,MaLT,SoLuongVeDDDV) VALUES ('DD10','LT003',0)", "R12 SoLuongVeDDDV > 0")
        conn.execute("UPDATE ChiTietLichTrinh SET ThuTu=1 WHERE MaLT='LT003' AND MaDDDV='DD01'")
        _expect_fail(conn, "INSERT INTO ChiTietLichTrinh (MaDDDV,MaLT,ThuTu) VALUES ('DD10','LT003',1)", "R13 (MaLT, ThuTu) unique")
        # Verify multiple NULL ThuTu allowed in same MaLT
        conn.execute("INSERT INTO ChiTietLichTrinh (MaDDDV,MaLT,ThuTu,SoLuongVeDDDV) VALUES ('DD10','LT003',NULL,2)")
        print("  [SQLite PASS] R13 allows multiple NULL ThuTu in same MaLT")
        _expect_fail(conn, "INSERT INTO DiemDenDichVu (MaDDDV,MaLoaiDDDV,MaXP,TenDDDV,GioMo,GioDong,ShapeDDDV,GiaVe) VALUES ('DDT','DT','XP01','T','07:00','17:00','POINT(109.1950 12.2400)',-100)", "R14 GiaVe >= 0")
        _expect_fail(conn, "INSERT INTO ChiTietLichTrinh (MaDDDV,MaLT,SoLuongDVDK) VALUES ('DD11','LT003',0)", "R15 SoLuongDVDK > 0")
        _expect_fail(conn, "INSERT INTO sys_ChiTietDVDK (MaLT,MaDDDV,MaDVDK,SoLuongDVDK) VALUES ('LT003','DD01','DV09',0)", "sys_ChiTietDVDK SoLuongDVDK > 0")
        _expect_fail(conn, "INSERT INTO sys_ChiTietDVDK (MaLT,MaDDDV,MaDVDK,SoLuongDVDK) VALUES ('LT003','DD01','DV999',1)", "sys_ChiTietDVDK FK MaDVDK -> DVDiKem")
        _expect_fail(conn, "INSERT INTO sys_ChiTietDVDK (MaLT,MaDDDV,MaDVDK,SoLuongDVDK) VALUES ('LT003','DD27','DV09',1)", "sys_ChiTietDVDK FK -> ChiTietLichTrinh")
        # Verify multi-DVDK on same (MaLT, MaDDDV) works
        conn.execute("INSERT INTO sys_ChiTietDVDK (MaLT,MaDDDV,MaDVDK,SoLuongDVDK) VALUES ('LT003','DD01','DV09',1)")
        conn.execute("INSERT INTO sys_ChiTietDVDK (MaLT,MaDDDV,MaDVDK,SoLuongDVDK) VALUES ('LT003','DD01','DV10',2)")
        print("  [SQLite PASS] sys_ChiTietDVDK supports multiple DVDiKem per 1 DiemDenDichVu")
    finally:
        conn.execute("ROLLBACK TO test_r1_r15;")
        conn.execute("RELEASE test_r1_r15;")
    return tbls


def main():
    os.makedirs(os.path.dirname(DB_PATH), exist_ok=True)
    if os.path.exists(DB_PATH):
        os.remove(DB_PATH)

    app = win32com.client.Dispatch("Access.Application")
    hide_access_window(app)
    app.OpenCurrentDatabase(ACCDB_PATH)
    hide_access_window(app)
    acc_db = app.CurrentDb()

    conn = sqlite3.connect(DB_PATH)
    conn.executescript(SCHEMA_SQL)

    row_counts = {}
    try:
        for tbl, cols in TABLE_ORDER:
            rs = acc_db.OpenRecordset(f"SELECT {', '.join(cols)} FROM {tbl}")
            rows = []
            while not rs.EOF:
                row = [fmt_val(c, rs.Fields(c).Value, tbl) for c in cols]
                rows.append(row)
                rs.MoveNext()
            rs.Close()

            placeholders = ", ".join(["?"] * len(cols))
            conn.executemany(f"INSERT INTO {tbl} ({', '.join(cols)}) VALUES ({placeholders})", rows)
            row_counts[tbl] = len(rows)
            print(f"  [SQLite] {tbl:<18} -> {len(rows)} rows")

        import hashlib
        tk_rows = []
        for (ma_nv,) in conn.execute("SELECT MaNV FROM NhanVien ORDER BY MaNV").fetchall():
            uname = str(ma_nv).strip().lower()
            salt = "dkt_" + uname
            dig = hashlib.sha256((salt + ":123456").encode("utf-8")).hexdigest()
            tk_rows.append((uname, f"sha256:{salt}:{dig}", "NV", ma_nv, None, "Hoạt động"))
        for (ma_kh,) in conn.execute("SELECT MaKH FROM KhachHang ORDER BY MaKH").fetchall():
            uname = str(ma_kh).strip().lower()
            salt = "dkt_" + uname
            dig = hashlib.sha256((salt + ":123456").encode("utf-8")).hexdigest()
            tk_rows.append((uname, f"sha256:{salt}:{dig}", "KH", None, ma_kh, "Hoạt động"))
        if tk_rows:
            conn.executemany(
                "INSERT INTO sys_TaiKhoan (TenDangNhap, MatKhauHash, LoaiTK, MaNV, MaKH, TrangThai) VALUES (?, ?, ?, ?, ?, ?)",
                tk_rows,
            )
            print(f"  [SQLite] {'sys_TaiKhoan':<18} -> {len(tk_rows)} rows")

        conn.executemany(
            "INSERT INTO sys_ChiTietDVDK (MaLT, MaDDDV, MaDVDK, SoLuongDVDK) VALUES (?, ?, ?, ?)",
            SEED_SYS_DVDK,
        )
        conn.execute(
            """UPDATE ChiTietLichTrinh
               SET SoLuongDVDK = (
                   SELECT SUM(s.SoLuongDVDK)
                   FROM sys_ChiTietDVDK s
                   WHERE s.MaLT = ChiTietLichTrinh.MaLT AND s.MaDDDV = ChiTietLichTrinh.MaDDDV
               )
               WHERE EXISTS (
                   SELECT 1 FROM sys_ChiTietDVDK s
                   WHERE s.MaLT = ChiTietLichTrinh.MaLT AND s.MaDDDV = ChiTietLichTrinh.MaDDDV
               )"""
        )
        print(f"  [SQLite] {'sys_ChiTietDVDK':<18} -> {len(SEED_SYS_DVDK)} rows")
        conn.commit()
    finally:
        conn.close()
        app.CloseCurrentDatabase()
        app.Quit()
        del acc_db, app
        gc.collect()

    ver = sqlite3.connect(DB_PATH)
    try:
        tbls = validate_exported_db(ver)
    finally:
        ver.close()
    print(f"HOAN TAT XUAT SQLITE: {DB_PATH} ({os.path.getsize(DB_PATH):,} bytes, {len(tbls)} bang ERD, 53 cot, 10 FKs + sys_ChiTietDVDK, R1-R15 100% PASS)")


if __name__ == "__main__":
    main()
