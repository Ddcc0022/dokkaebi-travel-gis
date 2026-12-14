-- ============================================================================
-- DOKKAEBI TRAVEL GIS - AUTH (sys_TaiKhoan) & REAL-TIME TELEMETRY (sys_ViTriLive)
-- Preserves all 11 canonical ERD tables untouched (54 cols, 11 FK, 15 RBTV)
-- ============================================================================

CREATE TABLE IF NOT EXISTS "sys_TaiKhoan" (
    "TenDangNhap"   VARCHAR(50) PRIMARY KEY,
    "MatKhauHash"   VARCHAR(200) NOT NULL,
    "LoaiTK"        VARCHAR(10) NOT NULL CHECK ("LoaiTK" IN ('NV', 'KH')),
    "MaNV"          VARCHAR(20) UNIQUE REFERENCES "NhanVien"("MaNV") ON UPDATE CASCADE ON DELETE CASCADE,
    "MaKH"          VARCHAR(20) UNIQUE REFERENCES "KhachHang"("MaKH") ON UPDATE CASCADE ON DELETE CASCADE,
    "TrangThai"     VARCHAR(30) NOT NULL DEFAULT 'Hoạt động' CHECK ("TrangThai" IN ('Hoạt động', 'Tạm khóa')),
    "NgayTao"       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "LanDangNhapCuoi" TIMESTAMPTZ,
    CONSTRAINT "CK_sys_TaiKhoan_Ref" CHECK (
        ("LoaiTK" = 'NV' AND "MaNV" IS NOT NULL AND "MaKH" IS NULL)
        OR ("LoaiTK" = 'KH' AND "MaKH" IS NOT NULL AND "MaNV" IS NULL)
    )
);
CREATE INDEX IF NOT EXISTS "IX_sys_TaiKhoan_MaNV" ON "sys_TaiKhoan"("MaNV");
CREATE INDEX IF NOT EXISTS "IX_sys_TaiKhoan_MaKH" ON "sys_TaiKhoan"("MaKH");

CREATE TABLE IF NOT EXISTS "sys_ViTriLive" (
    "MaPhien"       VARCHAR(60) PRIMARY KEY,
    "TenDangNhap"   VARCHAR(50) NOT NULL DEFAULT '',
    "HoTen"         VARCHAR(120) NOT NULL DEFAULT '',
    "VaiTro"        VARCHAR(40) NOT NULL DEFAULT '',
    "MaLT"          VARCHAR(20) REFERENCES "LichTrinh"("MaLT") ON UPDATE CASCADE ON DELETE SET NULL,
    "ViDo"          DOUBLE PRECISION NOT NULL,
    "KinhDo"        DOUBLE PRECISION NOT NULL,
    "DoChinhXac"    DOUBLE PRECISION NOT NULL DEFAULT 15,
    "TocDoKmh"      DOUBLE PRECISION NOT NULL DEFAULT 0,
    "HuongDi"       DOUBLE PRECISION NOT NULL DEFAULT 0,
    "CapNhatLuc"    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS "IX_sys_ViTriLive_CapNhat" ON "sys_ViTriLive"("CapNhatLuc" DESC);

-- Seed accounts for all existing NhanVien & KhachHang (default password salted SHA-256)
INSERT INTO "sys_TaiKhoan" ("TenDangNhap", "MatKhauHash", "LoaiTK", "MaNV", "MaKH", "TrangThai") VALUES
('nv01', 'sha256:dkt_nv01:8311c2609e7026e8ba1af80bd2efb27b84530ca39ed4d7e1b2f75925e56375f2', 'NV', 'NV01', NULL, 'Hoạt động'),
('nv02', 'sha256:dkt_nv02:19672a7c5f151029a3a14e470fa7d7f5ad4cf4b4c32b663eb5e0c36bf4702a1e', 'NV', 'NV02', NULL, 'Hoạt động'),
('nv03', 'sha256:dkt_nv03:fbd5ecb24959ad3463165b1421e57737d7a2e1fe02b2fcdabb0ef9413d5b96c5', 'NV', 'NV03', NULL, 'Hoạt động'),
('nv04', 'sha256:dkt_nv04:6a3650feb66dbbb46aad2d3399e85d98270f9a7086e829f108af8042f405269d', 'NV', 'NV04', NULL, 'Hoạt động'),
('nv05', 'sha256:dkt_nv05:553fd7ea1fd1b02a2d98fc1b09ac791fbcb99eff939ea13bfd467de652184880', 'NV', 'NV05', NULL, 'Hoạt động'),
('nv06', 'sha256:dkt_nv06:b1730cad9a5f6ae09f488d50339799a6a0bde9e84b3eb484c93203e199652b09', 'NV', 'NV06', NULL, 'Hoạt động'),
('kh001', 'sha256:dkt_kh001:3dfd756db15759dc10460547b115e0d54174adf4a21f8e4bc44169422d97c1cc', 'KH', NULL, 'KH001', 'Hoạt động'),
('kh002', 'sha256:dkt_kh002:d73a06e471e8c6054456ceb7a86284d723d563c436f57a285c9d9c38a4901e6d', 'KH', NULL, 'KH002', 'Hoạt động'),
('kh003', 'sha256:dkt_kh003:d6e45b3790d552a44560469a5a635f567de45a5ced719278c3c1885fca6ca76b', 'KH', NULL, 'KH003', 'Hoạt động'),
('kh004', 'sha256:dkt_kh004:6e01d4410c96fdaf34306be21ba0052c87598b072d7b68bd890f615bea46408e', 'KH', NULL, 'KH004', 'Hoạt động'),
('kh005', 'sha256:dkt_kh005:1c9196268cd8789816987b7c4e9efbf8e23381d48a8c60d44c73dced9d1bdd72', 'KH', NULL, 'KH005', 'Hoạt động'),
('kh006', 'sha256:dkt_kh006:45a074afce0a3bb8d8ccedc571728f315667de0923fd3fd7f20d0d4eb0fdc0c8', 'KH', NULL, 'KH006', 'Hoạt động'),
('kh007', 'sha256:dkt_kh007:6a6970d0756e0c47bf25a67349b2667e41066baf4fba7e0fa2175133e2845216', 'KH', NULL, 'KH007', 'Hoạt động'),
('kh008', 'sha256:dkt_kh008:59df8bf66002dc2703d2d2dac6331f9e4651660aa8a8308c2f5cd636818d2c57', 'KH', NULL, 'KH008', 'Hoạt động'),
('kh009', 'sha256:dkt_kh009:a64c39b544a8802921bb6ef53d81cf2752ea244f3ec1e6a4c1cf06903c378fc2', 'KH', NULL, 'KH009', 'Hoạt động'),
('kh010', 'sha256:dkt_kh010:3fce44327e9f31eb2a89429de4f2cdf69929532948c915f6db936892388f4d2f', 'KH', NULL, 'KH010', 'Hoạt động'),
('kh011', 'sha256:dkt_kh011:c2493b78e8ccb87d5af69e281c9d8c758a6ba82f94a1d4767f4eaecddc90fe8a', 'KH', NULL, 'KH011', 'Hoạt động'),
('kh012', 'sha256:dkt_kh012:ce4cc3d8194f153d20ff8fa9b1c73f052457071e4ad3bc870786cdb181906b56', 'KH', NULL, 'KH012', 'Hoạt động')
ON CONFLICT ("TenDangNhap") DO NOTHING;
