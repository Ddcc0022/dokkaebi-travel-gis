-- ============================================================================
-- Migration 006: Bang luu tru ban sao luu du lieu he thong (sys_SaoLuu)
-- Cho phep sao luu & phuc hoi snapshot toan bo 13 bang ngay trong CSDL Supabase
-- Dong bo chung giua Web PWA, Windows Desktop va Android APK
-- ============================================================================

CREATE TABLE IF NOT EXISTS "sys_SaoLuu" (
    "MaSaoLuu"       VARCHAR(40) PRIMARY KEY,
    "TenBanSao"      VARCHAR(180) NOT NULL,
    "NguoiTao"       VARCHAR(100) NOT NULL DEFAULT '',
    "Nguon"          VARCHAR(40) NOT NULL DEFAULT 'Cloud Web/API',
    "TongBang"       INTEGER NOT NULL DEFAULT 13,
    "TongBanGhi"     INTEGER NOT NULL DEFAULT 0,
    "KichThuocBytes" INTEGER NOT NULL DEFAULT 0,
    "DuLieuJson"     JSONB NOT NULL,
    "NgayTao"        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS "IX_sys_SaoLuu_NgayTao" ON "sys_SaoLuu"("NgayTao" DESC);

ALTER TABLE "sys_SaoLuu" ENABLE ROW LEVEL SECURITY;
