# -*- coding: utf-8 -*-
"""Export all live seed rows from D:\\prjBtnhom\\app\\DokkaebiTravel.db into PostgreSQL seed SQL."""
import os
import sqlite3

DB_PATH = r"D:\prjBtnhom\app\DokkaebiTravel.db"
OUT_SQL = r"D:\prjBtnhom\supabase\migrations\002_seed_nha_trang_data.sql"

TABLES = [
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
    ("ChiTietLichTrinh", ["MaDDDV", "MaLT", "ThuTu", "NgayThamQuan", "GioDen", "SoLuongVeDDDV", "MaDVDK", "SoLuongDVDK"]),
]


def sql_lit(val):
    if val is None:
        return "NULL"
    if isinstance(val, (int, float)):
        return str(val)
    s = str(val).replace("'", "''")
    return f"'{s}'"


def main():
    con = sqlite3.connect(DB_PATH)
    lines = [
        "-- ============================================================================",
        "-- SEED DATA NHA TRANG - DOKKAEBI TRAVEL GIS (SPEC v9)",
        "-- Exported cleanly from D:\\prjBtnhom\\app\\DokkaebiTravel.db",
        "-- ============================================================================",
        "",
        "TRUNCATE TABLE \"ChiTietLichTrinh\", \"LichTrinh\", \"KhachHang\", \"LoaiKH\", \"NhanVien\", \"LoaiNV\", \"DVDiKem\", \"LoaiDVDK\", \"DiemDenDichVu\", \"LoaiDDDV\", \"XaPhuong\" CASCADE;",
        "",
    ]
    total = 0
    for tbl, cols in TABLES:
        rows = con.execute(f"SELECT {', '.join(cols)} FROM {tbl}").fetchall()
        col_sql = ", ".join(f'"{c}"' for c in cols)
        lines.append(f'-- {tbl}: {len(rows)} rows')
        for r in rows:
            vals = ", ".join(sql_lit(v) for v in r)
            lines.append(f'INSERT INTO "{tbl}" ({col_sql}) VALUES ({vals});')
        lines.append("")
        total += len(rows)
    os.makedirs(os.path.dirname(OUT_SQL), exist_ok=True)
    with open(OUT_SQL, "w", encoding="utf-8") as f:
        f.write("\n".join(lines))
    print(f"[SEED] Wrote {total} rows across {len(TABLES)} tables -> {OUT_SQL}")


if __name__ == "__main__":
    main()
