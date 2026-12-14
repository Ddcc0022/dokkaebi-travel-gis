-- ============================================================================
-- DOKKAEBI TRAVEL GIS - SUPABASE POSTGRESQL SCHEMA (SPEC v9)
-- 11 Bang (54 Cot) | 11 Khoa ngoai | 15 RBTV (R1-R15) | 14 Query Views tinh toan
-- Khop tuyet doi PowerDesigner (ERD/LDM/PDM) <-> Access <-> SQLite <-> Vercel Web
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. XaPhuong
CREATE TABLE IF NOT EXISTS "XaPhuong" (
    "MaXP"      VARCHAR(20) PRIMARY KEY,
    "TenXP"     VARCHAR(50) NOT NULL,
    "ShapeXP"   TEXT NOT NULL CONSTRAINT "R10_XaPhuong_Shape" CHECK (
        upper(trim("ShapeXP")) LIKE 'POLYGON((%))'
    )
);

-- 2. LoaiDDDV
CREATE TABLE IF NOT EXISTS "LoaiDDDV" (
    "MaLoaiDDDV"        VARCHAR(20) PRIMARY KEY,
    "TenLoaiDDDV"       VARCHAR(50) NOT NULL,
    "ThoiLuongThamQuan" INTEGER NOT NULL CONSTRAINT "R8_LoaiDDDV_ThoiLuong" CHECK ("ThoiLuongThamQuan" > 0)
);

-- 3. DiemDenDichVu
CREATE TABLE IF NOT EXISTS "DiemDenDichVu" (
    "MaDDDV"     VARCHAR(20) PRIMARY KEY,
    "MaLoaiDDDV" VARCHAR(20) NOT NULL REFERENCES "LoaiDDDV"("MaLoaiDDDV") ON UPDATE CASCADE ON DELETE RESTRICT,
    "MaXP"       VARCHAR(20) NOT NULL REFERENCES "XaPhuong"("MaXP") ON UPDATE CASCADE ON DELETE RESTRICT,
    "TenDDDV"    VARCHAR(100) NOT NULL,
    "GioMo"      TIME,
    "GioDong"    TIME,
    "ShapeDDDV"  VARCHAR(50) NOT NULL,
    "GiaVe"      NUMERIC(14, 2) NOT NULL DEFAULT 0 CONSTRAINT "R14_DiemDen_GiaVe" CHECK ("GiaVe" >= 0),
    CONSTRAINT "R3_DiemDen_Gio" CHECK (
        ("GioMo" IS NULL AND "GioDong" IS NULL) OR ("GioMo" IS NOT NULL AND "GioDong" IS NOT NULL AND "GioDong" > "GioMo")
    ),
    CONSTRAINT "R9_DiemDen_Shape" CHECK (
        "ShapeDDDV" ~* '^\s*POINT\s*\(\s*10[89]\.[0-9]+\s+1[12]\.[0-9]+\s*\)\s*$'
    )
);
CREATE INDEX IF NOT EXISTS "IX_DiemDen_MaXP" ON "DiemDenDichVu"("MaXP");

-- 4. LoaiDVDK
CREATE TABLE IF NOT EXISTS "LoaiDVDK" (
    "MaLoaiDVDK"  VARCHAR(20) PRIMARY KEY,
    "TenLoaiDVDK" VARCHAR(50) NOT NULL,
    "ChiPhi"      NUMERIC(14, 2) NOT NULL DEFAULT 0 CONSTRAINT "R4_LoaiDVDK_ChiPhi" CHECK ("ChiPhi" >= 0)
);

-- 5. DVDiKem
CREATE TABLE IF NOT EXISTS "DVDiKem" (
    "MaDVDK"     VARCHAR(20) PRIMARY KEY,
    "MaXP"       VARCHAR(20) NOT NULL REFERENCES "XaPhuong"("MaXP") ON UPDATE CASCADE ON DELETE RESTRICT,
    "MaLoaiDVDK" VARCHAR(20) NOT NULL REFERENCES "LoaiDVDK"("MaLoaiDVDK") ON UPDATE CASCADE ON DELETE RESTRICT,
    "TenDVDK"    VARCHAR(100) NOT NULL,
    "ShapeDVDK"  VARCHAR(50) NOT NULL CONSTRAINT "R9_DVDiKem_Shape" CHECK (
        "ShapeDVDK" ~* '^\s*POINT\s*\(\s*10[89]\.[0-9]+\s+1[12]\.[0-9]+\s*\)\s*$'
    )
);
CREATE INDEX IF NOT EXISTS "IX_DVDiKem_MaXP" ON "DVDiKem"("MaXP");

-- 6. LoaiNV
CREATE TABLE IF NOT EXISTS "LoaiNV" (
    "MaLoaiNV"  VARCHAR(20) PRIMARY KEY,
    "TenLoaiNV" VARCHAR(50) NOT NULL
);

-- 7. NhanVien
CREATE TABLE IF NOT EXISTS "NhanVien" (
    "MaNV"     VARCHAR(20) PRIMARY KEY,
    "MaLoaiNV" VARCHAR(20) NOT NULL REFERENCES "LoaiNV"("MaLoaiNV") ON UPDATE CASCADE ON DELETE RESTRICT,
    "HoNV"     VARCHAR(50) NOT NULL,
    "TenNV"    VARCHAR(50) NOT NULL
);

-- 8. LoaiKH
CREATE TABLE IF NOT EXISTS "LoaiKH" (
    "MaLoaiKH"  VARCHAR(20) PRIMARY KEY,
    "TenLoaiKH" VARCHAR(50) NOT NULL
);

-- 9. KhachHang
CREATE TABLE IF NOT EXISTS "KhachHang" (
    "MaKH"     VARCHAR(20) PRIMARY KEY,
    "MaLoaiKH" VARCHAR(20) NOT NULL REFERENCES "LoaiKH"("MaLoaiKH") ON UPDATE CASCADE ON DELETE RESTRICT,
    "HoKH"     VARCHAR(50) NOT NULL,
    "TenKH"    VARCHAR(50) NOT NULL,
    "NgaySinh" DATE,
    "DiaChi"   VARCHAR(150),
    "SDT"      VARCHAR(20),
    "GioiTinh" VARCHAR(10) CONSTRAINT "R5_KhachHang_GioiTinh" CHECK ("GioiTinh" IS NULL OR "GioiTinh" IN ('Nam', 'Nữ', 'Khác')),
    "Gmail"    VARCHAR(50) CONSTRAINT "R7_KhachHang_GmailFormat" CHECK ("Gmail" IS NULL OR position('@' IN "Gmail") > 1)
);
CREATE UNIQUE INDEX IF NOT EXISTS "UX_KhachHang_SDT" ON "KhachHang"("SDT") WHERE "SDT" IS NOT NULL AND trim("SDT") <> '';
CREATE UNIQUE INDEX IF NOT EXISTS "UX_KhachHang_Gmail" ON "KhachHang"(lower("Gmail")) WHERE "Gmail" IS NOT NULL AND trim("Gmail") <> '';

-- 10. LichTrinh
CREATE TABLE IF NOT EXISTS "LichTrinh" (
    "MaLT"       VARCHAR(20) PRIMARY KEY,
    "MaNV"       VARCHAR(20) NOT NULL REFERENCES "NhanVien"("MaNV") ON UPDATE CASCADE ON DELETE RESTRICT,
    "MaKH"       VARCHAR(20) NOT NULL REFERENCES "KhachHang"("MaKH") ON UPDATE CASCADE ON DELETE RESTRICT,
    "NgayBD"     DATE NOT NULL,
    "NgayKT"     DATE NOT NULL,
    "QuangDuong" DOUBLE PRECISION DEFAULT 0 CONSTRAINT "R2_LichTrinh_QuangDuong" CHECK ("QuangDuong" IS NULL OR "QuangDuong" >= 0),
    "ShapeLT"    TEXT,
    CONSTRAINT "R1_LichTrinh_NgayKT" CHECK ("NgayKT" >= "NgayBD"),
    CONSTRAINT "R2_LichTrinh_ShapeLT" CHECK ("ShapeLT" IS NULL OR trim("ShapeLT") = '' OR COALESCE("QuangDuong", 0) > 0)
);
CREATE INDEX IF NOT EXISTS "IX_LichTrinh_MaKH" ON "LichTrinh"("MaKH");
CREATE INDEX IF NOT EXISTS "IX_LichTrinh_MaNV" ON "LichTrinh"("MaNV");

-- 11. ChiTietLichTrinh (7 cot dung chuan ERD.ldm & ERD.pdm, PK (MaDDDV, MaLT))
CREATE TABLE IF NOT EXISTS "ChiTietLichTrinh" (
    "MaDDDV"        VARCHAR(20) NOT NULL REFERENCES "DiemDenDichVu"("MaDDDV") ON UPDATE CASCADE ON DELETE RESTRICT,
    "MaLT"          VARCHAR(20) NOT NULL REFERENCES "LichTrinh"("MaLT") ON UPDATE CASCADE ON DELETE CASCADE,
    "ThuTu"         INTEGER CONSTRAINT "R11_ChiTiet_ThuTu" CHECK ("ThuTu" IS NULL OR "ThuTu" > 0),
    "NgayThamQuan"  DATE,
    "GioDen"        TIME,
    "SoLuongVeDDDV" INTEGER CONSTRAINT "R12_ChiTiet_SoLuongVe" CHECK ("SoLuongVeDDDV" IS NULL OR "SoLuongVeDDDV" > 0),
    "SoLuongDVDK"   INTEGER CONSTRAINT "R15_ChiTiet_SoLuongDVDK" CHECK ("SoLuongDVDK" IS NULL OR "SoLuongDVDK" > 0),
    PRIMARY KEY ("MaDDDV", "MaLT")
);
CREATE INDEX IF NOT EXISTS "IX_ChiTiet_MaLT" ON "ChiTietLichTrinh"("MaLT");
CREATE UNIQUE INDEX IF NOT EXISTS "UX_ChiTiet_MaLT_ThuTu" ON "ChiTietLichTrinh"("MaLT", "ThuTu") WHERE "ThuTu" IS NOT NULL;

-- Bang van hanh cho phep thue nhieu DVDiKem cho 1 DiemDenDichVu trong 1 LichTrinh
CREATE TABLE IF NOT EXISTS "sys_ChiTietDVDK" (
    "MaLT"        VARCHAR(20) NOT NULL,
    "MaDDDV"      VARCHAR(20) NOT NULL,
    "MaDVDK"      VARCHAR(20) NOT NULL REFERENCES "DVDiKem"("MaDVDK") ON UPDATE CASCADE ON DELETE RESTRICT,
    "SoLuongDVDK" INTEGER NOT NULL CHECK ("SoLuongDVDK" > 0),
    PRIMARY KEY ("MaLT", "MaDDDV", "MaDVDK"),
    CONSTRAINT "FK_sys_CTDVDK_ChiTiet" FOREIGN KEY ("MaDDDV", "MaLT") REFERENCES "ChiTietLichTrinh"("MaDDDV", "MaLT") ON UPDATE CASCADE ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS "IX_sys_ChiTietDVDK_Stop" ON "sys_ChiTietDVDK"("MaLT", "MaDDDV");
CREATE INDEX IF NOT EXISTS "IX_sys_ChiTietDVDK_MaDVDK" ON "sys_ChiTietDVDK"("MaDVDK");

-- ============================================================================
-- HAM TINH TOAN KHONG GIAN & TRIGGERS R6, R9, R12, R13
-- ============================================================================
CREATE OR REPLACE FUNCTION public.get_point_lon(wkt TEXT)
RETURNS DOUBLE PRECISION LANGUAGE SQL IMMUTABLE AS $$
  SELECT NULLIF(split_part(regexp_replace(trim(wkt), '^POINT\s*\(\s*|\s*\)$', '', 'gi'), ' ', 1), '')::DOUBLE PRECISION;
$$;

CREATE OR REPLACE FUNCTION public.get_point_lat(wkt TEXT)
RETURNS DOUBLE PRECISION LANGUAGE SQL IMMUTABLE AS $$
  SELECT NULLIF(split_part(regexp_replace(trim(wkt), '^POINT\s*\(\s*|\s*\)$', '', 'gi'), ' ', 2), '')::DOUBLE PRECISION;
$$;

CREATE OR REPLACE FUNCTION public.khoang_cach_km(lat1 DOUBLE PRECISION, lon1 DOUBLE PRECISION, lat2 DOUBLE PRECISION, lon2 DOUBLE PRECISION)
RETURNS DOUBLE PRECISION LANGUAGE SQL IMMUTABLE AS $$
  SELECT CASE
    WHEN lat1 IS NULL OR lon1 IS NULL OR lat2 IS NULL OR lon2 IS NULL THEN 0
    ELSE round((6371.0 * 2 * asin(sqrt(
      power(sin(radians((lat2 - lat1) / 2.0)), 2) +
      cos(radians(lat1)) * cos(radians(lat2)) * power(sin(radians((lon2 - lon1) / 2.0)), 2)
    )))::numeric, 2)::DOUBLE PRECISION
  END;
$$;

CREATE OR REPLACE FUNCTION public.fn_check_khach_hang_r6()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  IF NEW."NgaySinh" IS NOT NULL AND NEW."NgaySinh" >= CURRENT_DATE THEN
    RAISE EXCEPTION 'R6: Ngày sinh của khách hàng phải nhỏ hơn ngày hiện tại.';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS "TR_KhachHang_R6" ON "KhachHang";
CREATE TRIGGER "TR_KhachHang_R6" BEFORE INSERT OR UPDATE ON "KhachHang"
FOR EACH ROW EXECUTE FUNCTION public.fn_check_khach_hang_r6();

CREATE OR REPLACE FUNCTION public.fn_check_nha_trang_point()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE
  wkt TEXT;
  lat DOUBLE PRECISION;
  lon DOUBLE PRECISION;
BEGIN
  wkt := COALESCE(to_jsonb(NEW)->>'ShapeDDDV', to_jsonb(NEW)->>'ShapeDVDK');
  lon := public.get_point_lon(wkt);
  lat := public.get_point_lat(wkt);
  IF lat IS NULL OR lon IS NULL OR lat < 11.5 OR lat > 12.6 OR lon < 108.8 OR lon > 109.6 THEN
    RAISE EXCEPTION 'R9: Tọa độ WKT POINT(KinhDo ViDo) phải nằm trong khu vực TP. Nha Trang (11.5–12.6, 108.8–109.6).';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS "TR_DiemDen_R9" ON "DiemDenDichVu";
CREATE TRIGGER "TR_DiemDen_R9" BEFORE INSERT OR UPDATE ON "DiemDenDichVu"
FOR EACH ROW EXECUTE FUNCTION public.fn_check_nha_trang_point();

DROP TRIGGER IF EXISTS "TR_DVDiKem_R9" ON "DVDiKem";
CREATE TRIGGER "TR_DVDiKem_R9" BEFORE INSERT OR UPDATE ON "DVDiKem"
FOR EACH ROW EXECUTE FUNCTION public.fn_check_nha_trang_point();

CREATE OR REPLACE FUNCTION public.fn_check_chi_tiet_r12_r13()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE
  v_bd DATE;
  v_kt DATE;
  v_mo TIME;
  v_dong TIME;
BEGIN
  IF NEW."NgayThamQuan" IS NOT NULL THEN
    SELECT "NgayBD", "NgayKT" INTO v_bd, v_kt FROM "LichTrinh" WHERE "MaLT" = NEW."MaLT";
    IF v_bd IS NOT NULL AND (NEW."NgayThamQuan" < v_bd OR NEW."NgayThamQuan" > v_kt) THEN
      RAISE EXCEPTION 'R12: Ngày tham quan (%) phải nằm trong khoảng [NgayBD, NgayKT] của lịch trình.', NEW."NgayThamQuan";
    END IF;
  END IF;
  IF NEW."GioDen" IS NOT NULL THEN
    SELECT "GioMo", "GioDong" INTO v_mo, v_dong FROM "DiemDenDichVu" WHERE "MaDDDV" = NEW."MaDDDV";
    IF v_mo IS NOT NULL AND v_dong IS NOT NULL AND (NEW."GioDen" < v_mo OR NEW."GioDen" > v_dong) THEN
      RAISE EXCEPTION 'R12: Giờ đến (%) phải nằm trong khung giờ mở cửa [% - %].', NEW."GioDen", v_mo, v_dong;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS "TR_ChiTiet_R12_R13" ON "ChiTietLichTrinh";
CREATE TRIGGER "TR_ChiTiet_R12_R13" BEFORE INSERT OR UPDATE ON "ChiTietLichTrinh"
FOR EACH ROW EXECUTE FUNCTION public.fn_check_chi_tiet_r12_r13();

-- ============================================================================
-- 14 QUERY VIEWS TINH TOAN SUY DIEN (DUNG HAM, KHONG LUU COT DU THUA)
-- ============================================================================
CREATE OR REPLACE VIEW public.qry_diem_den_chi_tiet AS
SELECT d."MaDDDV", d."MaLoaiDDDV", l."TenLoaiDDDV", l."ThoiLuongThamQuan",
       d."MaXP", x."TenXP", d."TenDDDV", d."GioMo", d."GioDong", d."ShapeDDDV", d."GiaVe",
       public.get_point_lat(d."ShapeDDDV") AS "ViDo",
       public.get_point_lon(d."ShapeDDDV") AS "KinhDo",
       round((EXTRACT(EPOCH FROM (d."GioDong" - d."GioMo")) / 3600.0)::numeric, 2) AS "SoGioMoCua"
FROM "DiemDenDichVu" d
JOIN "LoaiDDDV" l ON l."MaLoaiDDDV" = d."MaLoaiDDDV"
JOIN "XaPhuong" x ON x."MaXP" = d."MaXP";

CREATE OR REPLACE VIEW public.qry_dv_di_kem_chi_tiet AS
SELECT dv."MaDVDK", dv."TenDVDK", dv."MaXP", x."TenXP", dv."MaLoaiDVDK", l."TenLoaiDVDK", l."ChiPhi", dv."ShapeDVDK",
       public.get_point_lat(dv."ShapeDVDK") AS "ViDo",
       public.get_point_lon(dv."ShapeDVDK") AS "KinhDo"
FROM "DVDiKem" dv
JOIN "LoaiDVDK" l ON l."MaLoaiDVDK" = dv."MaLoaiDVDK"
JOIN "XaPhuong" x ON x."MaXP" = dv."MaXP";

CREATE OR REPLACE VIEW public.qry_khach_hang_chi_tiet AS
SELECT k."MaKH", k."MaLoaiKH", l."TenLoaiKH", k."HoKH", k."TenKH",
       (k."HoKH" || ' ' || k."TenKH") AS "HoTen",
       k."NgaySinh",
       EXTRACT(YEAR FROM age(CURRENT_DATE, k."NgaySinh"))::INTEGER AS "Tuoi",
       k."DiaChi", k."SDT", k."GioiTinh", k."Gmail",
       (SELECT count(*) FROM "LichTrinh" lt WHERE lt."MaKH" = k."MaKH")::INTEGER AS "SoLichTrinh"
FROM "KhachHang" k
JOIN "LoaiKH" l ON l."MaLoaiKH" = k."MaLoaiKH";

CREATE OR REPLACE VIEW public.qry_nhan_vien_chi_tiet AS
SELECT n."MaNV", n."MaLoaiNV", l."TenLoaiNV", n."HoNV", n."TenNV",
       (n."HoNV" || ' ' || n."TenNV") AS "HoTen",
       CASE WHEN n."MaLoaiNV" = 'LNV01' OR l."TenLoaiNV" ILIKE '%Quản trị%' THEN 'Quản trị viên' ELSE 'Nhân viên' END AS "VaiTro",
       (SELECT count(*) FROM "LichTrinh" lt WHERE lt."MaNV" = n."MaNV")::INTEGER AS "SoLichTrinh"
FROM "NhanVien" n
JOIN "LoaiNV" l ON l."MaLoaiNV" = n."MaLoaiNV";

CREATE OR REPLACE VIEW public.qry_chi_tiet_lich_trinh_full AS
SELECT ct."MaLT", ct."MaDDDV", d."TenDDDV", d."MaXP", x."TenXP", d."MaLoaiDDDV", l."TenLoaiDDDV",
       l."ThoiLuongThamQuan", d."GioMo", d."GioDong", d."GiaVe", d."ShapeDDDV",
       public.get_point_lat(d."ShapeDDDV") AS "ViDo",
       public.get_point_lon(d."ShapeDDDV") AS "KinhDo",
       ct."ThuTu", ct."NgayThamQuan", ct."GioDen",
       (ct."GioDen" + (COALESCE(l."ThoiLuongThamQuan", 60) || ' minutes')::INTERVAL)::TIME AS "GioDi",
       ct."SoLuongVeDDDV",
       (COALESCE(ct."SoLuongVeDDDV", 0) * d."GiaVe") AS "ThanhTienVe",
       dv_agg."MaDVDK",
       dv_agg."TenDVDK",
       CASE WHEN COALESCE(dv_agg."TongSoLuongDVDK", 0) > 0 THEN round((dv_agg."TongTienDVDK"::numeric / dv_agg."TongSoLuongDVDK"), 0)::INTEGER ELSE NULL END AS "DonGiaDVDK",
       COALESCE(dv_agg."TongSoLuongDVDK", ct."SoLuongDVDK") AS "SoLuongDVDK",
       COALESCE(dv_agg."TongTienDVDK", 0) AS "ThanhTienDVDK",
       (COALESCE(ct."SoLuongVeDDDV", 0) * d."GiaVe" + COALESCE(dv_agg."TongTienDVDK", 0)) AS "TongThanhTien",
       CASE
         WHEN ct."GioDen" IS NULL THEN 'Chờ tối ưu'
         WHEN ct."NgayThamQuan" < CURRENT_DATE THEN 'Đã tham quan'
         ELSE 'Chưa đi'
       END AS "TrangThai",
       (CASE WHEN ct."SoLuongVeDDDV" IS NOT NULL THEN 'Vé: ' || ct."SoLuongVeDDDV" || ' (' || trim(to_char(ct."SoLuongVeDDDV" * d."GiaVe", '999,999,990')) || 'đ)' ELSE '' END ||
         CASE WHEN dv_agg."TenDVDK" IS NOT NULL THEN CASE WHEN ct."SoLuongVeDDDV" IS NOT NULL THEN ' | DV: ' ELSE 'DV bổ sung: ' END || dv_agg."TenDVDK" ELSE '' END) AS "GhiChu"
FROM "ChiTietLichTrinh" ct
JOIN "DiemDenDichVu" d ON d."MaDDDV" = ct."MaDDDV"
JOIN "LoaiDDDV" l ON l."MaLoaiDDDV" = d."MaLoaiDDDV"
JOIN "XaPhuong" x ON x."MaXP" = d."MaXP"
LEFT JOIN LATERAL (
  SELECT min(s."MaDVDK") AS "MaDVDK",
         string_agg(dv."TenDVDK" || ' x' || s."SoLuongDVDK", ', ' ORDER BY s."MaDVDK") AS "TenDVDK",
         sum(s."SoLuongDVDK")::INTEGER AS "TongSoLuongDVDK",
         sum(s."SoLuongDVDK" * COALESCE(ld."ChiPhi", 0))::BIGINT AS "TongTienDVDK"
  FROM "sys_ChiTietDVDK" s
  JOIN "DVDiKem" dv ON dv."MaDVDK" = s."MaDVDK"
  JOIN "LoaiDVDK" ld ON ld."MaLoaiDVDK" = dv."MaLoaiDVDK"
  WHERE s."MaLT" = ct."MaLT" AND s."MaDDDV" = ct."MaDDDV"
) dv_agg ON TRUE;

CREATE OR REPLACE VIEW public.qry_lich_trinh_tong_hop AS
SELECT lt."MaLT", lt."MaNV", (nv."HoNV" || ' ' || nv."TenNV") AS "HoTenNV",
       lt."MaKH", (kh."HoKH" || ' ' || kh."TenKH") AS "HoTenKH",
       lt."NgayBD", lt."NgayKT",
       ((lt."NgayKT" - lt."NgayBD") + 1)::INTEGER AS "SoNgay",
       lt."QuangDuong", lt."ShapeLT",
       count(DISTINCT f."MaDDDV")::INTEGER AS "SoDiemDen",
       COALESCE(sum(f."ThanhTienVe"), 0) AS "TongTienVe",
       COALESCE(sum(f."ThanhTienDVDK"), 0) AS "TongTienDVDK",
       COALESCE(sum(f."TongThanhTien"), 0) AS "TongChiPhi",
       COALESCE(sum(CASE WHEN f."SoLuongVeDDDV" IS NOT NULL THEN f."ThoiLuongThamQuan" ELSE 0 END), 0)::INTEGER AS "TongThoiGianThamQuan"
FROM "LichTrinh" lt
JOIN "NhanVien" nv ON nv."MaNV" = lt."MaNV"
JOIN "KhachHang" kh ON kh."MaKH" = lt."MaKH"
LEFT JOIN public.qry_chi_tiet_lich_trinh_full f ON f."MaLT" = lt."MaLT"
GROUP BY lt."MaLT", lt."MaNV", nv."HoNV", nv."TenNV", lt."MaKH", kh."HoKH", kh."TenKH", lt."NgayBD", lt."NgayKT", lt."QuangDuong", lt."ShapeLT";

CREATE OR REPLACE VIEW public.qry_goi_y_dvdk AS
SELECT ct."MaLT", ct."MaDDDV", d."TenDDDV", d."MaXP", x."TenXP",
       dv."MaDVDK", dv."TenDVDK", ld."TenLoaiDVDK", ld."ChiPhi",
       public.khoang_cach_km(
         public.get_point_lat(d."ShapeDDDV"), public.get_point_lon(d."ShapeDDDV"),
         public.get_point_lat(dv."ShapeDVDK"), public.get_point_lon(dv."ShapeDVDK")
       ) AS "KhoangCachKm"
FROM "ChiTietLichTrinh" ct
JOIN "DiemDenDichVu" d ON d."MaDDDV" = ct."MaDDDV"
JOIN "XaPhuong" x ON x."MaXP" = d."MaXP"
JOIN "DVDiKem" dv ON dv."MaXP" = d."MaXP"
JOIN "LoaiDVDK" ld ON ld."MaLoaiDVDK" = dv."MaLoaiDVDK"
WHERE ct."SoLuongVeDDDV" IS NOT NULL;
