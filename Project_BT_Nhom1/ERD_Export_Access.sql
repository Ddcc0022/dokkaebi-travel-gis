/*==============================================================*/
/* DBMS name:      Microsoft Access 2007+ (ACE / Jet SQL)       */
/* Project:        He thong toi uu hoa lich trinh ca nhan       */
/*                 Cong ty TNHH Dokkaebi Travel - TP. Nha Trang */
/* Synced with:    ERD.cdm / ERD.ldm / ERD.pdm (11 bang, 11 FK) */
/*==============================================================*/

CREATE TABLE XaPhuong (
   MaXP                VARCHAR(20)     NOT NULL,
   TenXP               VARCHAR(50)     NOT NULL,
   ShapeXP             LONGTEXT,
   CONSTRAINT PK_XaPhuong PRIMARY KEY (MaXP)
);

CREATE TABLE LoaiDDDV (
   MaLoaiDDDV          VARCHAR(20)     NOT NULL,
   TenLoaiDDDV         VARCHAR(50)     NOT NULL,
   ThoiLuongThamQuan   INTEGER,
   CONSTRAINT PK_LoaiDDDV PRIMARY KEY (MaLoaiDDDV)
);

CREATE TABLE DiemDenDichVu (
   MaDDDV              VARCHAR(20)     NOT NULL,
   MaLoaiDDDV          VARCHAR(20)     NOT NULL,
   MaXP                VARCHAR(20)     NOT NULL,
   TenDDDV             VARCHAR(100)    NOT NULL,
   GioMo               DATETIME,
   GioDong             DATETIME,
   ShapeDDDV           VARCHAR(50)     NOT NULL,
   GiaVe               CURRENCY,
   CONSTRAINT PK_DiemDenDichVu PRIMARY KEY (MaDDDV),
   CONSTRAINT FK_DiemDen_LoaiDDDV FOREIGN KEY (MaLoaiDDDV) REFERENCES LoaiDDDV (MaLoaiDDDV),
   CONSTRAINT FK_DiemDen_XaPhuong FOREIGN KEY (MaXP) REFERENCES XaPhuong (MaXP)
);

CREATE TABLE LoaiDVDK (
   MaLoaiDVDK          VARCHAR(20)     NOT NULL,
   TenLoaiDVDK         VARCHAR(50)     NOT NULL,
   ChiPhi              CURRENCY,
   CONSTRAINT PK_LoaiDVDK PRIMARY KEY (MaLoaiDVDK)
);

CREATE TABLE DVDiKem (
   MaDVDK              VARCHAR(20)     NOT NULL,
   MaXP                VARCHAR(20)     NOT NULL,
   MaLoaiDVDK          VARCHAR(20)     NOT NULL,
   TenDVDK             VARCHAR(100)    NOT NULL,
   ShapeDVDK           VARCHAR(50)     NOT NULL,
   CONSTRAINT PK_DVDiKem PRIMARY KEY (MaDVDK),
   CONSTRAINT FK_DVDiKem_XaPhuong FOREIGN KEY (MaXP) REFERENCES XaPhuong (MaXP),
   CONSTRAINT FK_DVDiKem_LoaiDVDK FOREIGN KEY (MaLoaiDVDK) REFERENCES LoaiDVDK (MaLoaiDVDK)
);

CREATE TABLE LoaiNV (
   MaLoaiNV            VARCHAR(20)     NOT NULL,
   TenLoaiNV           VARCHAR(50)     NOT NULL,
   CONSTRAINT PK_LoaiNV PRIMARY KEY (MaLoaiNV)
);

CREATE TABLE NhanVien (
   MaNV                VARCHAR(20)     NOT NULL,
   MaLoaiNV            VARCHAR(20)     NOT NULL,
   HoNV                VARCHAR(50)     NOT NULL,
   TenNV               VARCHAR(50)     NOT NULL,
   CONSTRAINT PK_NhanVien PRIMARY KEY (MaNV),
   CONSTRAINT FK_NhanVien_LoaiNV FOREIGN KEY (MaLoaiNV) REFERENCES LoaiNV (MaLoaiNV)
);

CREATE TABLE LoaiKH (
   MaLoaiKH            VARCHAR(20)     NOT NULL,
   TenLoaiKH           VARCHAR(50)     NOT NULL,
   CONSTRAINT PK_LoaiKH PRIMARY KEY (MaLoaiKH)
);

CREATE TABLE KhachHang (
   MaKH                VARCHAR(20)     NOT NULL,
   MaLoaiKH            VARCHAR(20)     NOT NULL,
   HoKH                VARCHAR(50)     NOT NULL,
   TenKH               VARCHAR(50)     NOT NULL,
   NgaySinh            DATETIME,
   DiaChi              VARCHAR(150),
   SDT                 VARCHAR(20),
   GioiTinh            VARCHAR(10),
   Gmail               VARCHAR(50),
   CONSTRAINT PK_KhachHang PRIMARY KEY (MaKH),
   CONSTRAINT FK_KhachHang_LoaiKH FOREIGN KEY (MaLoaiKH) REFERENCES LoaiKH (MaLoaiKH)
);

CREATE TABLE LichTrinh (
   MaLT                VARCHAR(20)     NOT NULL,
   MaNV                VARCHAR(20)     NOT NULL,
   MaKH                VARCHAR(20)     NOT NULL,
   NgayBD              DATETIME        NOT NULL,
   NgayKT              DATETIME        NOT NULL,
   QuangDuong          DOUBLE,
   ShapeLT             LONGTEXT,
   CONSTRAINT PK_LichTrinh PRIMARY KEY (MaLT),
   CONSTRAINT FK_LichTrinh_NhanVien FOREIGN KEY (MaNV) REFERENCES NhanVien (MaNV),
   CONSTRAINT FK_LichTrinh_KhachHang FOREIGN KEY (MaKH) REFERENCES KhachHang (MaKH)
);

CREATE TABLE ChiTietLichTrinh (
   MaDDDV              VARCHAR(20)     NOT NULL,
   MaLT                VARCHAR(20)     NOT NULL,
   ThuTu               INTEGER,
   NgayThamQuan        DATETIME,
   GioDen              DATETIME,
   SoLuongVeDDDV       INTEGER,
   MaDVDK              VARCHAR(20),
   SoLuongDVDK         INTEGER,
   CONSTRAINT PK_ChiTietLichTrinh PRIMARY KEY (MaDDDV, MaLT),
   CONSTRAINT FK_CTLT_DiemDen FOREIGN KEY (MaDDDV) REFERENCES DiemDenDichVu (MaDDDV),
   CONSTRAINT FK_CTLT_LichTrinh FOREIGN KEY (MaLT) REFERENCES LichTrinh (MaLT),
   CONSTRAINT FK_CTLT_DVDiKem FOREIGN KEY (MaDVDK) REFERENCES DVDiKem (MaDVDK)
);
