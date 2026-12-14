-- ============================================================================
-- Migration 005: Chuan hoa ChiTietLichTrinh (7 cot theo ERD.ldm/ERD.pdm)
-- va tach bang van hanh sys_ChiTietDVDK cho phep thue nhieu DVDiKem/1 DDDV
-- ============================================================================

-- 1. Drop views phu thuoc truoc khi doi cau truc ChiTietLichTrinh
DROP VIEW IF EXISTS public.qry_lich_trinh_tong_hop;
DROP VIEW IF EXISTS public.qry_chi_tiet_lich_trinh_full;

-- 2. Tao bang sys_ChiTietDVDK (chua FK toi ChiTietLichTrinh sau khi phuc hoi PK)
CREATE TABLE IF NOT EXISTS "sys_ChiTietDVDK" (
    "MaLT"        VARCHAR(20) NOT NULL,
    "MaDDDV"      VARCHAR(20) NOT NULL,
    "MaDVDK"      VARCHAR(20) NOT NULL REFERENCES "DVDiKem"("MaDVDK") ON UPDATE CASCADE ON DELETE RESTRICT,
    "SoLuongDVDK" INTEGER NOT NULL CHECK ("SoLuongDVDK" > 0),
    PRIMARY KEY ("MaLT", "MaDDDV", "MaDVDK")
);
CREATE INDEX IF NOT EXISTS "IX_sys_ChiTietDVDK_Stop" ON "sys_ChiTietDVDK"("MaLT", "MaDDDV");
CREATE INDEX IF NOT EXISTS "IX_sys_ChiTietDVDK_MaDVDK" ON "sys_ChiTietDVDK"("MaDVDK");

-- 3. Di tru du lieu DVDiKem hien co trong ChiTietLichTrinh (neu cot MaDVDK ton tai)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'ChiTietLichTrinh' AND column_name = 'MaDVDK'
  ) THEN
    INSERT INTO "sys_ChiTietDVDK" ("MaLT", "MaDDDV", "MaDVDK", "SoLuongDVDK")
    SELECT "MaLT", "MaDDDV", "MaDVDK", GREATEST(COALESCE("SoLuongDVDK", 1), 1)
    FROM "ChiTietLichTrinh"
    WHERE "MaDVDK" IS NOT NULL
    ON CONFLICT ("MaLT", "MaDDDV", "MaDVDK") DO UPDATE
      SET "SoLuongDVDK" = GREATEST("sys_ChiTietDVDK"."SoLuongDVDK", EXCLUDED."SoLuongDVDK");

    -- Hop nhat cac dong trung (MaDDDV, MaLT) neu co do migration 004
    CREATE TEMP TABLE tmp_ct_merged AS
    SELECT "MaDDDV",
           "MaLT",
           min("ThuTu") AS "ThuTu",
           min("NgayThamQuan") AS "NgayThamQuan",
           min("GioDen") AS "GioDen",
           max("SoLuongVeDDDV") AS "SoLuongVeDDDV",
           sum(CASE WHEN "MaDVDK" IS NOT NULL THEN COALESCE("SoLuongDVDK", 1) ELSE 0 END)::INTEGER AS "TongDVDK"
    FROM "ChiTietLichTrinh"
    GROUP BY "MaDDDV", "MaLT";

    DELETE FROM "ChiTietLichTrinh";

    ALTER TABLE "ChiTietLichTrinh" DROP CONSTRAINT IF EXISTS "PK_ChiTietLichTrinh";
    ALTER TABLE "ChiTietLichTrinh" DROP CONSTRAINT IF EXISTS "ChiTietLichTrinh_pkey";
    ALTER TABLE "ChiTietLichTrinh" DROP CONSTRAINT IF EXISTS "R15_ChiTiet_SoLuongDVDK";
    DROP INDEX IF EXISTS "UX_ChiTiet_Stop_DVDK";

    ALTER TABLE "ChiTietLichTrinh"
      DROP COLUMN IF EXISTS "MaCTLT",
      DROP COLUMN IF EXISTS "MaDVDK";

    INSERT INTO "ChiTietLichTrinh" ("MaDDDV", "MaLT", "ThuTu", "NgayThamQuan", "GioDen", "SoLuongVeDDDV", "SoLuongDVDK")
    SELECT "MaDDDV", "MaLT", "ThuTu", "NgayThamQuan", "GioDen", "SoLuongVeDDDV",
           NULLIF("TongDVDK", 0)
    FROM tmp_ct_merged;

    DROP TABLE tmp_ct_merged;
  END IF;
END $$;

-- 4. Dam bao PK (MaDDDV, MaLT), R15 va FK tu sys_ChiTietDVDK -> ChiTietLichTrinh
ALTER TABLE "ChiTietLichTrinh" DROP CONSTRAINT IF EXISTS "PK_ChiTietLichTrinh";
ALTER TABLE "ChiTietLichTrinh" DROP CONSTRAINT IF EXISTS "ChiTietLichTrinh_pkey";
ALTER TABLE "ChiTietLichTrinh" ADD CONSTRAINT "ChiTietLichTrinh_pkey" PRIMARY KEY ("MaDDDV", "MaLT");

ALTER TABLE "ChiTietLichTrinh" DROP CONSTRAINT IF EXISTS "R15_ChiTiet_SoLuongDVDK";
ALTER TABLE "ChiTietLichTrinh" ADD CONSTRAINT "R15_ChiTiet_SoLuongDVDK"
  CHECK ("SoLuongDVDK" IS NULL OR "SoLuongDVDK" > 0);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'FK_sys_CTDVDK_ChiTiet'
  ) THEN
    ALTER TABLE "sys_ChiTietDVDK"
      ADD CONSTRAINT "FK_sys_CTDVDK_ChiTiet"
      FOREIGN KEY ("MaDDDV", "MaLT") REFERENCES "ChiTietLichTrinh"("MaDDDV", "MaLT")
      ON UPDATE CASCADE ON DELETE CASCADE;
  END IF;
END $$;

-- 5. Seed mau da DVDiKem cho LT001/DD01 (DV09 x1 + DV10 x1 neu Stop ton tai)
INSERT INTO "sys_ChiTietDVDK" ("MaLT", "MaDDDV", "MaDVDK", "SoLuongDVDK")
SELECT 'LT001', 'DD01', 'DV09', 1
WHERE EXISTS (SELECT 1 FROM "ChiTietLichTrinh" WHERE "MaLT" = 'LT001' AND "MaDDDV" = 'DD01')
  AND EXISTS (SELECT 1 FROM "DVDiKem" WHERE "MaDVDK" = 'DV09')
ON CONFLICT ("MaLT", "MaDDDV", "MaDVDK") DO NOTHING;

INSERT INTO "sys_ChiTietDVDK" ("MaLT", "MaDDDV", "MaDVDK", "SoLuongDVDK")
SELECT 'LT001', 'DD01', 'DV10', 1
WHERE EXISTS (SELECT 1 FROM "ChiTietLichTrinh" WHERE "MaLT" = 'LT001' AND "MaDDDV" = 'DD01')
  AND EXISTS (SELECT 1 FROM "DVDiKem" WHERE "MaDVDK" = 'DV10')
ON CONFLICT ("MaLT", "MaDDDV", "MaDVDK") DO NOTHING;

UPDATE "ChiTietLichTrinh" ct
SET "SoLuongDVDK" = sub."Tong"
FROM (
  SELECT "MaLT", "MaDDDV", sum("SoLuongDVDK")::INTEGER AS "Tong"
  FROM "sys_ChiTietDVDK"
  GROUP BY "MaLT", "MaDDDV"
) sub
WHERE ct."MaLT" = sub."MaLT" AND ct."MaDDDV" = sub."MaDDDV";

-- 6. Bat RLS cong khai cho bang sys_ChiTietDVDK nhat quan voi cac bang khac
ALTER TABLE "sys_ChiTietDVDK" ENABLE ROW LEVEL SECURITY;
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'sys_ChiTietDVDK' AND policyname = 'allow_all_sys_chitiet_dvdk'
  ) THEN
    CREATE POLICY allow_all_sys_chitiet_dvdk ON "sys_ChiTietDVDK" FOR ALL USING (true) WITH CHECK (true);
  END IF;
END $$;

-- 7. Tao lai 2 views tong hop doc tu sys_ChiTietDVDK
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
