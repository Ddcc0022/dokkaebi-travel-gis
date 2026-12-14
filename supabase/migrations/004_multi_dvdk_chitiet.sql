-- ============================================================================
-- Migration 004: Cho phep thue nhieu DVDiKem trong 1 DiemDenDichVu (MaCTLT PK)
-- ============================================================================
ALTER TABLE "ChiTietLichTrinh"
    DROP CONSTRAINT IF EXISTS "ChiTietLichTrinh_pkey";

ALTER TABLE "ChiTietLichTrinh"
    ADD COLUMN IF NOT EXISTS "MaCTLT" SERIAL;

UPDATE "ChiTietLichTrinh" SET "MaCTLT" = DEFAULT WHERE "MaCTLT" IS NULL;

ALTER TABLE "ChiTietLichTrinh"
    ADD CONSTRAINT "PK_ChiTietLichTrinh" PRIMARY KEY ("MaCTLT");

ALTER TABLE "ChiTietLichTrinh"
    ALTER COLUMN "SoLuongVeDDDV" DROP NOT NULL,
    ALTER COLUMN "SoLuongVeDDDV" DROP DEFAULT;

ALTER TABLE "ChiTietLichTrinh"
    DROP CONSTRAINT IF EXISTS "R12_ChiTiet_SoLuongVe";

ALTER TABLE "ChiTietLichTrinh"
    ADD CONSTRAINT "R12_ChiTiet_SoLuongVe" CHECK ("SoLuongVeDDDV" IS NULL OR "SoLuongVeDDDV" > 0);

CREATE UNIQUE INDEX IF NOT EXISTS "UX_ChiTiet_Stop_DVDK"
    ON "ChiTietLichTrinh"("MaLT", "MaDDDV", "MaDVDK") WHERE "MaDVDK" IS NOT NULL;

CREATE OR REPLACE VIEW public.qry_chi_tiet_lich_trinh_full AS
SELECT ct."MaLT", ct."MaDDDV", d."TenDDDV", d."MaXP", x."TenXP", d."MaLoaiDDDV", l."TenLoaiDDDV",
       l."ThoiLuongThamQuan", d."GioMo", d."GioDong", d."GiaVe", d."ShapeDDDV",
       public.get_point_lat(d."ShapeDDDV") AS "ViDo",
       public.get_point_lon(d."ShapeDDDV") AS "KinhDo",
       ct."ThuTu", ct."NgayThamQuan", ct."GioDen",
       (ct."GioDen" + (COALESCE(l."ThoiLuongThamQuan", 60) || ' minutes')::INTERVAL)::TIME AS "GioDi",
       ct."SoLuongVeDDDV",
       (COALESCE(ct."SoLuongVeDDDV", 0) * d."GiaVe") AS "ThanhTienVe",
       ct."MaDVDK", dv."TenDVDK", ld."ChiPhi" AS "DonGiaDVDK", ct."SoLuongDVDK",
       CASE WHEN ct."MaDVDK" IS NULL THEN 0 ELSE COALESCE(ct."SoLuongDVDK", 0) * COALESCE(ld."ChiPhi", 0) END AS "ThanhTienDVDK",
       (COALESCE(ct."SoLuongVeDDDV", 0) * d."GiaVe" + CASE WHEN ct."MaDVDK" IS NULL THEN 0 ELSE COALESCE(ct."SoLuongDVDK", 0) * COALESCE(ld."ChiPhi", 0) END) AS "TongThanhTien",
       CASE
         WHEN ct."GioDen" IS NULL THEN 'Chờ tối ưu'
         WHEN ct."NgayThamQuan" < CURRENT_DATE THEN 'Đã tham quan'
         ELSE 'Chưa đi'
       END AS "TrangThai",
       (CASE WHEN ct."SoLuongVeDDDV" IS NOT NULL THEN 'Vé: ' || ct."SoLuongVeDDDV" || ' (' || trim(to_char(ct."SoLuongVeDDDV" * d."GiaVe", '999,999,990')) || 'đ)' ELSE '' END ||
         CASE WHEN ct."MaDVDK" IS NOT NULL THEN CASE WHEN ct."SoLuongVeDDDV" IS NOT NULL THEN ' | DV: ' ELSE 'DV bổ sung: ' END || dv."TenDVDK" || ' x' || COALESCE(ct."SoLuongDVDK", 0) ELSE '' END) AS "GhiChu"
FROM "ChiTietLichTrinh" ct
JOIN "DiemDenDichVu" d ON d."MaDDDV" = ct."MaDDDV"
JOIN "LoaiDDDV" l ON l."MaLoaiDDDV" = d."MaLoaiDDDV"
JOIN "XaPhuong" x ON x."MaXP" = d."MaXP"
LEFT JOIN "DVDiKem" dv ON dv."MaDVDK" = ct."MaDVDK"
LEFT JOIN "LoaiDVDK" ld ON ld."MaLoaiDVDK" = dv."MaLoaiDVDK";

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
