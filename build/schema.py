# -*- coding: utf-8 -*-
"""Tao DUNG 11 bang ERD chuan (54 cot), 11 quan he khoa ngoai R1-R11, 15 RBTV phi khoa R1-R15, 14 QueryDefs & du lieu mau."""
from gis_polygons import get_ward_wkt
import hashlib

dbText, dbBoolean, dbInteger, dbMemo = 10, 1, 3, 12
dbFailOnError = 128
dbRelationUpdateCascade, dbRelationDeleteCascade = 256, 4096


def point_wkt_rule(col):
    """Access ValidationRule: dung dinh dang POINT(KinhDo ViDo) va toa do trong TP. Nha Trang [108.8..109.6 ; 11.5..12.6]."""
    m = f'Mid([{col}],7)'
    sp = f'InStr({m}," ")'
    lon = f'Val(Left({m},IIf({sp}>1,{sp}-1,0)))'
    lat = f'Val(Mid([{col}],InStr([{col}]," ")+1))'
    return f'Like "POINT(* *)" And {lon}>=108.8 And {lon}<=109.6 And {lat}>=11.5 And {lat}<=12.6'


# ==============================================================================
# DUNG 11 BANG CANONICAL ERD — 54 COT (SPEC v9)
# ==============================================================================
TABLES = [
    ("XaPhuong", """CREATE TABLE XaPhuong (
        MaXP TEXT(20) CONSTRAINT PK_XaPhuong PRIMARY KEY,
        TenXP TEXT(50) NOT NULL,
        ShapeXP MEMO)"""),
    ("LoaiDDDV", """CREATE TABLE LoaiDDDV (
        MaLoaiDDDV TEXT(20) CONSTRAINT PK_LoaiDDDV PRIMARY KEY,
        TenLoaiDDDV TEXT(50) NOT NULL,
        ThoiLuongThamQuan INTEGER NOT NULL)"""),
    ("DiemDenDichVu", """CREATE TABLE DiemDenDichVu (
        MaDDDV TEXT(20) CONSTRAINT PK_DiemDenDichVu PRIMARY KEY,
        MaLoaiDDDV TEXT(20) NOT NULL,
        MaXP TEXT(20) NOT NULL,
        TenDDDV TEXT(100) NOT NULL,
        GioMo DATETIME,
        GioDong DATETIME,
        ShapeDDDV TEXT(50) NOT NULL,
        GiaVe CURRENCY NOT NULL)"""),
    ("LoaiDVDK", """CREATE TABLE LoaiDVDK (
        MaLoaiDVDK TEXT(20) CONSTRAINT PK_LoaiDVDK PRIMARY KEY,
        TenLoaiDVDK TEXT(50) NOT NULL,
        ChiPhi CURRENCY NOT NULL)"""),
    ("DVDiKem", """CREATE TABLE DVDiKem (
        MaDVDK TEXT(20) CONSTRAINT PK_DVDiKem PRIMARY KEY,
        MaXP TEXT(20) NOT NULL,
        MaLoaiDVDK TEXT(20) NOT NULL,
        TenDVDK TEXT(100) NOT NULL,
        ShapeDVDK TEXT(50) NOT NULL)"""),
    ("LoaiNV", """CREATE TABLE LoaiNV (
        MaLoaiNV TEXT(20) CONSTRAINT PK_LoaiNV PRIMARY KEY,
        TenLoaiNV TEXT(50) NOT NULL)"""),
    ("NhanVien", """CREATE TABLE NhanVien (
        MaNV TEXT(20) CONSTRAINT PK_NhanVien PRIMARY KEY,
        MaLoaiNV TEXT(20) NOT NULL,
        HoNV TEXT(50) NOT NULL,
        TenNV TEXT(50) NOT NULL)"""),
    ("LoaiKH", """CREATE TABLE LoaiKH (
        MaLoaiKH TEXT(20) CONSTRAINT PK_LoaiKH PRIMARY KEY,
        TenLoaiKH TEXT(50) NOT NULL)"""),
    ("KhachHang", """CREATE TABLE KhachHang (
        MaKH TEXT(20) CONSTRAINT PK_KhachHang PRIMARY KEY,
        MaLoaiKH TEXT(20) NOT NULL,
        HoKH TEXT(50) NOT NULL,
        TenKH TEXT(50) NOT NULL,
        NgaySinh DATETIME,
        DiaChi TEXT(150),
        SDT TEXT(20),
        GioiTinh TEXT(10),
        Gmail TEXT(50))"""),
    ("LichTrinh", """CREATE TABLE LichTrinh (
        MaLT TEXT(20) CONSTRAINT PK_LichTrinh PRIMARY KEY,
        MaNV TEXT(20) NOT NULL,
        MaKH TEXT(20) NOT NULL,
        NgayBD DATETIME NOT NULL,
        NgayKT DATETIME NOT NULL,
        QuangDuong DOUBLE,
        ShapeLT MEMO)"""),
    ("ChiTietLichTrinh", """CREATE TABLE ChiTietLichTrinh (
        MaDDDV TEXT(20) NOT NULL,
        MaLT TEXT(20) NOT NULL,
        ThuTu INTEGER,
        NgayThamQuan DATETIME,
        GioDen DATETIME,
        SoLuongVeDDDV INTEGER,
        MaDVDK TEXT(20),
        SoLuongDVDK INTEGER,
        CONSTRAINT PK_ChiTietLichTrinh PRIMARY KEY (MaDDDV, MaLT))"""),
]

CAPTIONS = {
    "XaPhuong": dict(MaXP="Mã xã phường", TenXP="Tên xã phường", ShapeXP="Hình học (Polygon WKT)"),
    "LoaiDDDV": dict(MaLoaiDDDV="Mã loại điểm đến", TenLoaiDDDV="Tên loại điểm đến", ThoiLuongThamQuan="Thời lượng tham quan (phút)"),
    "DiemDenDichVu": dict(MaDDDV="Mã điểm đến", MaLoaiDDDV="Loại điểm đến", MaXP="Xã phường", TenDDDV="Tên điểm đến",
                          GioMo="Giờ mở cửa", GioDong="Giờ đóng cửa", ShapeDDDV="Tọa độ (Point WKT)", GiaVe="Giá vé (đ)"),
    "LoaiDVDK": dict(MaLoaiDVDK="Mã loại DV đi kèm", TenLoaiDVDK="Tên loại DV đi kèm", ChiPhi="Chi phí (đ)"),
    "DVDiKem": dict(MaDVDK="Mã DV đi kèm", MaXP="Xã phường", MaLoaiDVDK="Loại DV đi kèm", TenDVDK="Tên DV đi kèm",
                    ShapeDVDK="Tọa độ (Point WKT)"),
    "LoaiNV": dict(MaLoaiNV="Mã loại nhân viên", TenLoaiNV="Tên loại nhân viên"),
    "NhanVien": dict(MaNV="Mã nhân viên", MaLoaiNV="Loại nhân viên", HoNV="Họ nhân viên", TenNV="Tên nhân viên"),
    "LoaiKH": dict(MaLoaiKH="Mã loại khách hàng", TenLoaiKH="Tên loại khách hàng"),
    "KhachHang": dict(MaKH="Mã khách hàng", MaLoaiKH="Loại khách hàng", HoKH="Họ khách hàng", TenKH="Tên khách hàng",
                      NgaySinh="Ngày sinh", DiaChi="Địa chỉ", SDT="Số điện thoại", GioiTinh="Giới tính", Gmail="Gmail"),
    "LichTrinh": dict(MaLT="Mã lịch trình", MaNV="Nhân viên phụ trách", MaKH="Khách hàng", NgayBD="Ngày bắt đầu",
                      NgayKT="Ngày kết thúc", QuangDuong="Quãng đường (km)", ShapeLT="Hình học (LineString WKT)"),
    "ChiTietLichTrinh": dict(MaDDDV="Điểm đến", MaLT="Mã lịch trình", ThuTu="Thứ tự", NgayThamQuan="Ngày tham quan",
                             GioDen="Giờ đến", SoLuongVeDDDV="Số lượng vé", MaDVDK="Dịch vụ đi kèm", SoLuongDVDK="SL dịch vụ đi kèm"),
}

# ==============================================================================
# 15 RANG BUOC TOAN VEN PHI KHOA (R1 - R15)
# ==============================================================================
FIELD_RULES = {
    ("LichTrinh", "QuangDuong"): (">=0 Or Is Null", "R2: Quãng đường của lịch trình phải lớn hơn hoặc bằng 0."),
    ("LoaiDVDK", "ChiPhi"): (">=0", "R4: Chi phí của loại dịch vụ đi kèm phải lớn hơn hoặc bằng 0."),
    ("KhachHang", "GioiTinh"): ('In ("Nam","Nữ","Khác") Or Is Null', "R5: Giới tính khách hàng chỉ nhận Nam, Nữ hoặc Khác."),
    ("KhachHang", "NgaySinh"): ("<Date() Or Is Null", "R6: Ngày sinh của khách hàng phải nhỏ hơn ngày hiện tại."),
    ("KhachHang", "Gmail"): ('Like "*@*" Or Is Null', "R7: Địa chỉ Gmail phải đúng định dạng (chứa ký tự '@')."),
    ("LoaiDDDV", "ThoiLuongThamQuan"): (">0", "R8: Thời lượng tham quan tiêu chuẩn phải lớn hơn 0 phút."),
    ("DiemDenDichVu", "ShapeDDDV"): (point_wkt_rule("ShapeDDDV"),
                                     "R9: ShapeDDDV phải đúng dạng POINT(KinhDo ViDo) thuộc TP. Nha Trang [108.8..109.6 ; 11.5..12.6]."),
    ("DiemDenDichVu", "GiaVe"): (">=0", "R14: Giá vé tham quan của điểm đến phải lớn hơn hoặc bằng 0."),
    ("DVDiKem", "ShapeDVDK"): (point_wkt_rule("ShapeDVDK"),
                               "R9: ShapeDVDK phải đúng dạng POINT(KinhDo ViDo) thuộc TP. Nha Trang [108.8..109.6 ; 11.5..12.6]."),
    ("XaPhuong", "ShapeXP"): ('Like "POLYGON((*,*,*,*))" Or Is Null', "R10: ShapeXP phải đúng định dạng WKT POLYGON có ít nhất 4 đỉnh."),
    ("ChiTietLichTrinh", "ThuTu"): (">0 Or Is Null", "R11: Thứ tự ghé thăm chặng phải lớn hơn 0."),
    ("ChiTietLichTrinh", "SoLuongVeDDDV"): (">0 Or Is Null", "R12: Số lượng vé tham quan điểm đến phải lớn hơn 0."),
    ("ChiTietLichTrinh", "SoLuongDVDK"): (">0 Or Is Null", "R15: Số lượng dịch vụ đi kèm phải lớn hơn 0."),
}

TABLE_RULES = {
    "LichTrinh": ('([NgayKT]>=[NgayBD]) And ([ShapeLT] Is Null Or ([ShapeLT] Like "LINESTRING(*)" And [QuangDuong] Is Not Null And [QuangDuong]>0))',
                  "R1/R2: Ngày kết thúc >= Ngày bắt đầu; khi có ShapeLT (LINESTRING) thì Quãng đường phải > 0."),
    "DiemDenDichVu": ("([GioMo] Is Null And [GioDong] Is Null) Or ([GioMo] Is Not Null And [GioDong] Is Not Null And [GioDong]>[GioMo])",
                      "R3: Giờ đóng cửa phải lớn hơn giờ mở cửa."),
    "ChiTietLichTrinh": ("([MaDVDK] Is Null) Or ([SoLuongDVDK] Is Not Null And [SoLuongDVDK]>0)",
                         "R15: Khi đã chọn dịch vụ đi kèm (MaDVDK) thì số lượng dịch vụ đi kèm (SoLuongDVDK) phải lớn hơn 0."),
}

DEFAULTS = {
    ("DiemDenDichVu", "GiaVe"): "0",
    ("LoaiDVDK", "ChiPhi"): "0",
    ("KhachHang", "GioiTinh"): '"Nam"',
    ("LichTrinh", "MaNV"): '"NV02"',
    ("LichTrinh", "QuangDuong"): "0",
    ("ChiTietLichTrinh", "SoLuongVeDDDV"): "1",
}

UNIQUE_IDX_NULLABLE = [
    ("UX_KhachHang_SDT", "KhachHang", ["SDT"]),
    ("UX_KhachHang_Gmail", "KhachHang", ["Gmail"]),
    ("UX_ChiTiet_MaLT_ThuTu", "ChiTietLichTrinh", ["MaLT", "ThuTu"]),
]  # R7 & R13

# ==============================================================================
# DUNG 11 QUAN HE KHOA NGOAI (R1 - R11) + 11 FK LOOKUP COMBOBOXES
# ==============================================================================
UC, DC = dbRelationUpdateCascade, dbRelationDeleteCascade
RELATIONS = [
    ("R1_LoaiKH_KhachHang", "LoaiKH", "KhachHang", [("MaLoaiKH", "MaLoaiKH")], UC),
    ("R2_LoaiNV_NhanVien", "LoaiNV", "NhanVien", [("MaLoaiNV", "MaLoaiNV")], UC),
    ("R3_XaPhuong_DDDV", "XaPhuong", "DiemDenDichVu", [("MaXP", "MaXP")], UC),
    ("R4_LoaiDDDV_DDDV", "LoaiDDDV", "DiemDenDichVu", [("MaLoaiDDDV", "MaLoaiDDDV")], UC),
    ("R5_XaPhuong_DVDK", "XaPhuong", "DVDiKem", [("MaXP", "MaXP")], UC),
    ("R6_LoaiDVDK_DVDK", "LoaiDVDK", "DVDiKem", [("MaLoaiDVDK", "MaLoaiDVDK")], UC),
    ("R7_NhanVien_LichTrinh", "NhanVien", "LichTrinh", [("MaNV", "MaNV")], UC),
    ("R8_KhachHang_LichTrinh", "KhachHang", "LichTrinh", [("MaKH", "MaKH")], UC),
    ("R9_LichTrinh_ChiTiet", "LichTrinh", "ChiTietLichTrinh", [("MaLT", "MaLT")], UC | DC),
    ("R10_DDDV_ChiTiet", "DiemDenDichVu", "ChiTietLichTrinh", [("MaDDDV", "MaDDDV")], UC),
    ("R11_DVDiKem_ChiTiet", "DVDiKem", "ChiTietLichTrinh", [("MaDVDK", "MaDVDK")], UC),
]

FK_LOOKUPS = {
    ("KhachHang", "MaLoaiKH"): "SELECT MaLoaiKH, TenLoaiKH FROM LoaiKH ORDER BY TenLoaiKH",
    ("NhanVien", "MaLoaiNV"): "SELECT MaLoaiNV, TenLoaiNV FROM LoaiNV ORDER BY TenLoaiNV",
    ("DiemDenDichVu", "MaXP"): "SELECT MaXP, TenXP FROM XaPhuong ORDER BY TenXP",
    ("DiemDenDichVu", "MaLoaiDDDV"): "SELECT MaLoaiDDDV, TenLoaiDDDV FROM LoaiDDDV ORDER BY TenLoaiDDDV",
    ("DVDiKem", "MaXP"): "SELECT MaXP, TenXP FROM XaPhuong ORDER BY TenXP",
    ("DVDiKem", "MaLoaiDVDK"): "SELECT MaLoaiDVDK, TenLoaiDVDK FROM LoaiDVDK ORDER BY TenLoaiDVDK",
    ("LichTrinh", "MaNV"): "SELECT MaNV, HoNV & ' ' & TenNV FROM NhanVien ORDER BY TenNV, HoNV",
    ("LichTrinh", "MaKH"): "SELECT MaKH, HoKH & ' ' & TenKH FROM KhachHang ORDER BY TenKH, HoKH",
    ("ChiTietLichTrinh", "MaLT"): "SELECT MaLT, Format(NgayBD,'dd/mm/yy') & ' - ' & Format(NgayKT,'dd/mm/yy') FROM LichTrinh ORDER BY MaLT DESC",
    ("ChiTietLichTrinh", "MaDDDV"): "SELECT MaDDDV, TenDDDV FROM DiemDenDichVu ORDER BY TenDDDV",
    ("ChiTietLichTrinh", "MaDVDK"): "SELECT MaDVDK, TenDVDK FROM DVDiKem ORDER BY TenDVDK",
}


def q(v):
    if v is None:
        return "Null"
    if isinstance(v, bool):
        return "True" if v else "False"
    if isinstance(v, (int, float)):
        return repr(v)
    s = str(v)
    if s.startswith('#') and s.endswith('#'):
        return s
    return "'" + s.replace("'", "''") + "'"


def ins(db, table, cols, rows):
    for r in rows:
        sql = "INSERT INTO %s (%s) VALUES (%s)" % (table, ",".join(cols), ",".join(q(v) for v in r))
        try:
            db.Execute(sql, dbFailOnError)
        except Exception as e:
            raise RuntimeError("Loi insert %s: %s\n%s" % (table, sql, e))


def d(s):
    return "#%s#" % s


def point(lat, lng):
    return "POINT(%.4f %.4f)" % (lng, lat)


# ==============================================================================
# DU LIEU MAU THUC TE TP. NHA TRANG (11 XP, 27 DDDV, 19 DVDK, 6 NV, 12 KH, 7 LT)
# ==============================================================================
XAPHUONG = [
    ("XP01", "Lộc Thọ"),
    ("XP02", "Tân Lập"),
    ("XP03", "Xương Huân"),
    ("XP04", "Vĩnh Phước"),
    ("XP05", "Vĩnh Nguyên"),
    ("XP06", "Vĩnh Hòa"),
    ("XP07", "Phước Tân"),
    ("XP08", "Phương Sơn"),
    ("XP09", "Vĩnh Ngọc"),
    ("XP10", "Phước Long"),
    ("XP11", "Vĩnh Lương"),
]

LOAIDDDV = [
    ("DT", "Di tích văn hóa - lịch sử", 90),
    ("BD", "Sinh thái biển đảo", 240),
    ("AT", "Ẩm thực địa phương", 60),
    ("GT", "Giải trí - vui chơi", 150),
    ("TB", "Thư giãn - tắm bùn", 150),
    ("MS", "Mua sắm - chợ", 90),
]

# (MaDDDV, MaLoaiDDDV, MaXP, TenDDDV, GioMo, GioDong, Lat, Lng, GiaVe)
DDDV = [
    ("DD01", "DT", "XP04", "Tháp Bà Ponagar", "06:00", "17:30", 12.2655, 109.1953, 30000),
    ("DD02", "DT", "XP07", "Nhà thờ Chính tòa Nha Trang (Nhà thờ Núi)", "05:00", "17:00", 12.2468, 109.1887, 0),
    ("DD03", "DT", "XP08", "Chùa Long Sơn", "07:00", "17:00", 12.2508, 109.1803, 0),
    ("DD04", "DT", "XP03", "Bảo tàng Alexandre Yersin", "07:30", "17:00", 12.2477, 109.1965, 30000),
    ("DD05", "DT", "XP05", "Khu biệt thự Bảo Đại", "07:00", "18:00", 12.2028, 109.2180, 50000),
    ("DD06", "DT", "XP05", "Viện Hải dương học Nha Trang", "06:00", "18:00", 12.2075, 109.2145, 40000),
    ("DD07", "BD", "XP05", "Hòn Mun - lặn ngắm san hô", "07:00", "16:00", 12.1676, 109.3011, 150000),
    ("DD08", "BD", "XP05", "Đảo Hòn Tằm", "08:00", "16:30", 12.1792, 109.2542, 300000),
    ("DD09", "BD", "XP01", "Bãi tắm Trần Phú", "05:00", "21:00", 12.2385, 109.1972, 0),
    ("DD10", "BD", "XP04", "Hòn Chồng", "06:00", "18:00", 12.2723, 109.2050, 30000),
    ("DD11", "BD", "XP06", "Bãi Tiên", "06:00", "18:00", 12.2995, 109.2120, 0),
    ("DD12", "GT", "XP05", "VinWonders Nha Trang", "08:30", "21:00", 12.2183, 109.2420, 880000),
    ("DD13", "MS", "XP01", "Chợ đêm Nha Trang", "17:00", "23:00", 12.2440, 109.1960, 0),
    ("DD14", "MS", "XP03", "Chợ Đầm", "05:00", "18:00", 12.2546, 109.1916, 0),
    ("DD15", "GT", "XP01", "Quảng trường 2/4 - Tháp Trầm Hương", "05:00", "23:00", 12.2423, 109.1968, 0),
    ("DD16", "GT", "XP01", "Skylight Nha Trang", "17:00", "23:30", 12.2412, 109.1968, 250000),
    ("DD17", "GT", "XP01", "Sailing Club Nha Trang", "08:00", "23:30", 12.2340, 109.1985, 0),
    ("DD18", "TB", "XP09", "Tắm bùn I-Resort", "07:00", "18:30", 12.2923, 109.1715, 350000),
    ("DD19", "TB", "XP04", "Tắm bùn Tháp Bà", "07:00", "19:30", 12.2681, 109.1898, 300000),
    ("DD20", "TB", "XP01", "Galina Mud Bath & Spa", "07:00", "21:00", 12.2400, 109.1945, 400000),
    ("DD21", "AT", "XP03", "Nem nướng Đặng Văn Quyên", "07:00", "21:00", 12.2523, 109.1921, 100000),
    ("DD22", "AT", "XP02", "Bún sứa Nguyên Loan", "06:00", "14:00", 12.2408, 109.1890, 50000),
    ("DD23", "AT", "XP05", "Nhà hàng hải sản Thanh Sương", "10:00", "22:00", 12.2100, 109.2120, 300000),
    ("DD24", "AT", "XP02", "Bánh căn 51 Tô Hiến Thành", "06:00", "21:00", 12.2410, 109.1920, 60000),
    ("DD25", "AT", "XP03", "Nhà hàng Lạc Cảnh", "10:00", "21:30", 12.2535, 109.1935, 250000),
    ("DD26", "GT", "XP01", "Công viên nước Phù Đổng", "08:00", "17:00", 12.2490, 109.1972, 60000),
    ("DD27", "BD", "XP11", "Bãi biển Dốc Lết mini - Vĩnh Lương", "06:00", "17:30", 12.3420, 109.2150, 20000),
]

LOAIDVDK = [
    ("XE", "Xe đưa đón", 350000),
    ("KS", "Phòng khách sạn", 900000),
    ("VE", "Vé tour trọn gói", 450000),
    ("NH", "Đặt bàn nhà hàng", 200000),
    ("HDV", "Hướng dẫn viên tiếng Hàn", 600000),
    ("SPA", "Spa - massage", 400000),
    ("CANO", "Thuê cano / tàu", 1800000),
    ("THUE", "Thuê xe máy", 150000),
]

# (MaDVDK, MaXP, MaLoaiDVDK, TenDVDK, Lat, Lng)
DVDK = [
    ("DV01", "XP01", "XE", "Xe đưa đón Dokkaebi - Lộc Thọ", 12.2400, 109.1955),
    ("DV02", "XP01", "KS", "Sheraton Nha Trang Hotel", 12.2445, 109.1958),
    ("DV03", "XP01", "KS", "Novotel Nha Trang", 12.2420, 109.1965),
    ("DV04", "XP05", "CANO", "Cano Cầu Đá", 12.2068, 109.2155),
    ("DV05", "XP05", "VE", "Vé tour 4 đảo Cầu Đá", 12.2070, 109.2140),
    ("DV06", "XP03", "NH", "Nhà hàng Yến Sào Khánh Hòa", 12.2520, 109.1940),
    ("DV07", "XP02", "HDV", "HDV tiếng Hàn Dokkaebi", 12.2405, 109.1925),
    ("DV08", "XP02", "SPA", "Su Spa Nha Trang", 12.2395, 109.1915),
    ("DV09", "XP04", "XE", "Xe đưa đón Vĩnh Phước", 12.2670, 109.1950),
    ("DV10", "XP04", "THUE", "Thuê xe máy Tháp Bà", 12.2660, 109.1940),
    ("DV11", "XP03", "KS", "Mường Thanh Luxury Nha Trang", 12.2500, 109.1960),
    ("DV12", "XP05", "NH", "Nhà hàng hải sản Cầu Đá", 12.2090, 109.2130),
    ("DV13", "XP05", "KS", "Vinpearl Resort Hòn Tre", 12.2200, 109.2450),
    ("DV14", "XP04", "SPA", "Spa Hòn Chồng", 12.2715, 109.2040),
    ("DV15", "XP09", "XE", "Xe đưa đón Vĩnh Ngọc", 12.2900, 109.1720),
    ("DV16", "XP01", "NH", "Nhà hàng Phố Biển", 12.2380, 109.1960),
    ("DV17", "XP07", "THUE", "Thuê xe máy Phước Tân", 12.2465, 109.1880),
    ("DV18", "XP06", "KS", "Amiana Resort Nha Trang", 12.2980, 109.2140),
    ("DV19", "XP08", "XE", "Xe đưa đón Phương Sơn", 12.2512, 109.1795),
]

LOAINV = [
    ("LNV01", "Quản trị viên"),
    ("LNV02", "Nhân viên tư vấn"),
    ("LNV03", "Nhân viên điều hành"),
    ("LNV04", "Nhân viên chăm sóc KH"),
]

NHANVIEN = [
    ("NV01", "LNV01", "Nguyễn Văn", "An"),
    ("NV02", "LNV02", "Trần Thị", "Bích"),
    ("NV03", "LNV03", "Lê Hoàng", "Cường"),
    ("NV04", "LNV04", "Phạm Minh", "Đức"),
    ("NV05", "LNV02", "Kim", "Min-ji"),
    ("NV06", "LNV03", "Võ Thị", "Hồng"),
]

LOAIKH = [
    ("TH", "Khách thường"),
    ("BAC", "Thành viên Bạc"),
    ("VANG", "Thành viên Vàng"),
    ("KC", "Thành viên Kim cương"),
]

# (MaKH, MaLoaiKH, HoKH, TenKH, NgaySinh, DiaChi, SDT, GioiTinh, Gmail)
KHACHHANG = [
    ("KH001", "VANG", "Park", "Ji-hoon", "1990-02-14", "Seoul, Hàn Quốc", "01012345001", "Nam", "jihoon.park@gmail.com"),
    ("KH002", "BAC", "Lee", "Seo-yeon", "1993-07-21", "Busan, Hàn Quốc", "01012345002", "Nữ", "seoyeon.lee@gmail.com"),
    ("KH003", "KC", "Choi", "Min-ho", "1988-12-01", "Incheon, Hàn Quốc", "01012345003", "Nam", "minho.choi@gmail.com"),
    ("KH004", "TH", "Nguyễn Thu", "Hà", "1997-05-09", "Quận 3, TP. Hồ Chí Minh", "0912345004", "Nữ", "thuha.nguyen@gmail.com"),
    ("KH005", "BAC", "Trần Quốc", "Bảo", "1985-10-30", "Cầu Giấy, Hà Nội", "0912345005", "Nam", "quocbao.tran@gmail.com"),
    ("KH006", "TH", "Kim", "Ha-neul", "2000-04-04", "Daegu, Hàn Quốc", "01012345006", "Nữ", "haneul.kim@gmail.com"),
    ("KH007", "VANG", "Jung", "Woo-sung", "1982-09-15", "Seoul, Hàn Quốc", "01012345007", "Nam", "woosung.jung@gmail.com"),
    ("KH008", "TH", "Lê Thị", "Mai", "1999-12-12", "Hải Châu, Đà Nẵng", "0912345008", "Nữ", "mai.le@gmail.com"),
    ("KH009", "TH", "Smith", "John", "1979-01-08", "London, Anh", "447700900009", "Nam", "john.smith@gmail.com"),
    ("KH010", "BAC", "Phạm Gia", "Huy", "1991-08-08", "Vĩnh Hải, Nha Trang", "0912345010", "Nam", "giahuy.pham@gmail.com"),
    ("KH011", "TH", "Han", "So-hee", "1994-11-18", "Gwangju, Hàn Quốc", "01012345011", "Nữ", "sohee.han@gmail.com"),
    ("KH012", "TH", "Đỗ Ngọc", "Lan", "2001-06-25", "Ninh Kiều, Cần Thơ", "0912345012", "Khác", "ngoclan.do@gmail.com"),
]

# (MaLT, MaNV, MaKH, NgayBD, NgayKT, [MaDDDV...])
LICHTRINH = [
    ("LT001", "NV02", "KH001", "2026-12-10", "2026-12-12",
     ["DD01", "DD07", "DD12", "DD18", "DD13", "DD21", "DD23", "DD06", "DD15", "DD10"]),
    ("LT002", "NV05", "KH003", "2026-11-20", "2026-11-22",
     ["DD12", "DD06", "DD05", "DD14", "DD19", "DD25", "DD15", "DD16", "DD02"]),
    ("LT003", "NV02", "KH002", "2026-12-15", "2026-12-16",
     ["DD01", "DD02", "DD03", "DD04", "DD22", "DD24"]),
    ("LT004", "NV03", "KH005", "2025-07-05", "2025-07-07",
     ["DD18", "DD19", "DD09", "DD13", "DD21", "DD01", "DD10"]),
    ("LT005", "NV05", "KH004", "2026-08-12", "2026-08-14",
     ["DD07", "DD08", "DD09"]),
    ("LT006", "NV02", "KH007", "2026-12-08", "2026-12-09",
     ["DD22", "DD14", "DD21", "DD04", "DD25", "DD13", "DD24", "DD03"]),
    ("LT007", "NV06", "KH006", "2026-04-18", "2026-04-19",
     ["DD10", "DD01", "DD09", "DD08", "DD13"]),
]

def set_lookup_combo(fld, row_source):
    """Cau hinh Access Table-Design Lookup ComboBox tren truong khoa ngoai."""
    props = [
        ("DisplayControl", dbInteger, 111),
        ("RowSourceType", dbText, "Table/Query"),
        ("RowSource", dbMemo if len(row_source) > 255 else dbText, row_source),
        ("BoundColumn", dbInteger, 1),
        ("ColumnCount", dbInteger, 2),
        ("ColumnWidths", dbText, "1100;3600"),
        ("ListRows", dbInteger, 16),
        ("ListWidth", dbText, "4700"),
        ("LimitToList", dbBoolean, True),
        ("AllowValueListEdits", dbBoolean, False),
    ]
    for prop_name, prop_type, prop_val in props:
        try:
            fld.Properties(prop_name).Value = prop_val
        except Exception:
            try:
                fld.Properties.Delete(prop_name)
            except Exception:
                pass
            fld.Properties.Append(fld.CreateProperty(prop_name, prop_type, prop_val))


def create_schema(a):
    db = a.CurrentDb()
    for name, ddl in TABLES:
        db.Execute(" ".join(ddl.split()))
    db = a.CurrentDb()

    for t, caps in CAPTIONS.items():
        td = db.TableDefs(t)
        for f, cap in caps.items():
            fld = td.Fields(f)
            fld.Properties.Append(fld.CreateProperty("Caption", dbText, cap))
        td.Properties.Append(td.CreateProperty("Description", dbText, "Bảng " + t))

    for (t, f), (rule, txt) in FIELD_RULES.items():
        fld = db.TableDefs(t).Fields(f)
        fld.ValidationRule = rule
        fld.ValidationText = txt

    for t, (rule, txt) in TABLE_RULES.items():
        td = db.TableDefs(t)
        td.ValidationRule = rule
        td.ValidationText = txt

    for (t, f), v in DEFAULTS.items():
        db.TableDefs(t).Fields(f).DefaultValue = v

    # AllowZeroLength=False cho cac cot unique (R7)
    for t, f in [("KhachHang", "SDT"), ("KhachHang", "Gmail")]:
        db.TableDefs(t).Fields(f).AllowZeroLength = False

    for n, t, fields in UNIQUE_IDX_NULLABLE:
        td = db.TableDefs(t)
        idx = td.CreateIndex(n)
        idx.Unique = True
        idx.IgnoreNulls = True
        for f in fields:
            idx.Fields.Append(idx.CreateField(f))
        td.Indexes.Append(idx)

    for t, f in [("ChiTietLichTrinh", "MaLT"), ("ChiTietLichTrinh", "MaDVDK"), ("LichTrinh", "NgayBD")]:
        db.Execute("CREATE INDEX IX_%s_%s ON %s (%s)" % (t, f, t, f))

    fmt_map = {
        ("DiemDenDichVu", "GioMo"): "Short Time",
        ("DiemDenDichVu", "GioDong"): "Short Time",
        ("DiemDenDichVu", "GiaVe"): "#,##0",
        ("LoaiDVDK", "ChiPhi"): "#,##0",
        ("KhachHang", "NgaySinh"): "dd/mm/yyyy",
        ("LichTrinh", "NgayBD"): "dd/mm/yyyy",
        ("LichTrinh", "NgayKT"): "dd/mm/yyyy",
        ("LichTrinh", "QuangDuong"): "0.00",
        ("ChiTietLichTrinh", "NgayThamQuan"): "dd/mm/yyyy",
        ("ChiTietLichTrinh", "GioDen"): "Short Time",
    }
    for (t, f), fmt in fmt_map.items():
        fld = db.TableDefs(t).Fields(f)
        fld.Properties.Append(fld.CreateProperty("Format", dbText, fmt))

    for (t, f), row_source in FK_LOOKUPS.items():
        fld = db.TableDefs(t).Fields(f)
        fld.AllowZeroLength = False
        set_lookup_combo(fld, row_source)

    for name, parent, child, fields, attr in RELATIONS:
        rel = db.CreateRelation(name, parent, child, attr)
        for pf, cf in fields:
            fl = rel.CreateField(pf)
            fl.ForeignName = cf
            rel.Fields.Append(fl)
        db.Relations.Append(rel)

    # Bang he thong van hanh (khong tinh vao 11 bang ERD chuan): sys_TaiKhoan & sys_ViTriLive
    db.Execute("""CREATE TABLE sys_TaiKhoan (
        TenDangNhap TEXT(50) CONSTRAINT PK_sys_TaiKhoan PRIMARY KEY,
        MatKhauHash TEXT(200) NOT NULL,
        LoaiTK TEXT(10) NOT NULL,
        MaNV TEXT(20),
        MaKH TEXT(20),
        TrangThai TEXT(30) NOT NULL,
        NgayTao DATETIME,
        LanDangNhapCuoi DATETIME)""")
    db.Execute("CREATE INDEX IX_sys_TaiKhoan_MaNV ON sys_TaiKhoan (MaNV)")
    db.Execute("CREATE INDEX IX_sys_TaiKhoan_MaKH ON sys_TaiKhoan (MaKH)")

    db.Execute("""CREATE TABLE sys_ViTriLive (
        MaPhien TEXT(60) CONSTRAINT PK_sys_ViTriLive PRIMARY KEY,
        TenDangNhap TEXT(50),
        HoTen TEXT(120),
        VaiTro TEXT(40),
        MaLT TEXT(20),
        ViDo DOUBLE NOT NULL,
        KinhDo DOUBLE NOT NULL,
        DoChinhXac DOUBLE,
        TocDoKmh DOUBLE,
        HuongDi DOUBLE,
        CapNhatLuc DATETIME)""")


# ==============================================================================
# 14 QUERYDEFS CHUAN HOA SPEC v9 (THUOC TINH SUY DIEN CHI NAM TRONG QUERY)
# ==============================================================================
QUERIES = [
    ("qryDiemDenChiTiet", """SELECT d.MaDDDV, d.TenDDDV, l.TenLoaiDDDV, l.ThoiLuongThamQuan, x.TenXP,
        d.GioMo, d.GioDong,
        IIf(IsNull(d.GioMo) Or IsNull(d.GioDong), 0, Round(DateDiff('n', d.GioMo, d.GioDong) / 60, 2)) AS SoGioMoCua,
        d.GiaVe, d.ShapeDDDV,
        GetPointLat(d.ShapeDDDV) AS ViDo, GetPointLon(d.ShapeDDDV) AS KinhDo,
        d.MaLoaiDDDV, d.MaXP
        FROM (DiemDenDichVu AS d INNER JOIN LoaiDDDV AS l ON d.MaLoaiDDDV = l.MaLoaiDDDV)
        INNER JOIN XaPhuong AS x ON d.MaXP = x.MaXP
        ORDER BY d.MaDDDV"""),
    ("qryDVDiKemChiTiet", """SELECT dv.MaDVDK, dv.TenDVDK, l.TenLoaiDVDK, l.ChiPhi, x.TenXP,
        dv.ShapeDVDK, GetPointLat(dv.ShapeDVDK) AS ViDo, GetPointLon(dv.ShapeDVDK) AS KinhDo,
        dv.MaXP, dv.MaLoaiDVDK
        FROM (DVDiKem AS dv INNER JOIN LoaiDVDK AS l ON dv.MaLoaiDVDK = l.MaLoaiDVDK)
        INNER JOIN XaPhuong AS x ON dv.MaXP = x.MaXP
        ORDER BY dv.MaDVDK"""),
    ("qryKhachHangChiTiet", """SELECT k.MaKH, k.HoKH & ' ' & k.TenKH AS HoTen,
        IIf(IsNull(k.NgaySinh), Null, DateDiff('yyyy', k.NgaySinh, Date()) + IIf(Format(k.NgaySinh, 'mmdd') > Format(Date(), 'mmdd'), -1, 0)) AS Tuoi,
        l.TenLoaiKH, k.GioiTinh, k.NgaySinh, k.SDT, k.Gmail, k.DiaChi,
        DCount('*', 'LichTrinh', "MaKH='" & k.MaKH & "'") AS SoLichTrinh,
        k.MaLoaiKH, k.HoKH, k.TenKH
        FROM KhachHang AS k INNER JOIN LoaiKH AS l ON k.MaLoaiKH = l.MaLoaiKH
        ORDER BY k.MaKH"""),
    ("qryNhanVienChiTiet", """SELECT nv.MaNV, nv.HoNV & ' ' & nv.TenNV AS HoTen, l.TenLoaiNV,
        IIf(nv.MaLoaiNV='LNV01', 'Quản trị viên', 'Nhân viên') AS VaiTro,
        DCount('*', 'LichTrinh', "MaNV='" & nv.MaNV & "'") AS SoLichTrinh,
        nv.MaLoaiNV, nv.HoNV, nv.TenNV
        FROM NhanVien AS nv INNER JOIN LoaiNV AS l ON nv.MaLoaiNV = l.MaLoaiNV
        ORDER BY nv.MaNV"""),
    ("qryChiTietLichTrinhFull", """SELECT ChiTietLichTrinh.MaLT, ChiTietLichTrinh.MaDDDV, ChiTietLichTrinh.ThuTu,
        ChiTietLichTrinh.NgayThamQuan, ChiTietLichTrinh.GioDen,
        DateAdd('n', Nz(LoaiDDDV.ThoiLuongThamQuan, 60), ChiTietLichTrinh.GioDen) AS GioDi,
        DiemDenDichVu.TenDDDV, LoaiDDDV.TenLoaiDDDV, LoaiDDDV.ThoiLuongThamQuan, XaPhuong.TenXP,
        DiemDenDichVu.GiaVe,
        Nz(ChiTietLichTrinh.SoLuongVeDDDV, 1) AS SoLuongVeDDDV,
        Nz(ChiTietLichTrinh.SoLuongVeDDDV, 1) * Nz(DiemDenDichVu.GiaVe, 0) AS ThanhTienVe,
        ChiTietLichTrinh.MaDVDK, DVDiKem.TenDVDK,
        Nz(LoaiDVDK.ChiPhi, 0) AS DonGiaDVDK,
        ChiTietLichTrinh.SoLuongDVDK,
        IIf(IsNull(ChiTietLichTrinh.MaDVDK), 0, Nz(ChiTietLichTrinh.SoLuongDVDK, 0) * Nz(LoaiDVDK.ChiPhi, 0)) AS ThanhTienDVDK,
        Nz(ChiTietLichTrinh.SoLuongVeDDDV, 1) * Nz(DiemDenDichVu.GiaVe, 0) + IIf(IsNull(ChiTietLichTrinh.MaDVDK), 0, Nz(ChiTietLichTrinh.SoLuongDVDK, 0) * Nz(LoaiDVDK.ChiPhi, 0)) AS TongThanhTien,
        GetPointLat(DiemDenDichVu.ShapeDDDV) AS ViDo, GetPointLon(DiemDenDichVu.ShapeDDDV) AS KinhDo,
        IIf(ChiTietLichTrinh.GioDen Is Null, 'Chờ tối ưu', IIf(ChiTietLichTrinh.NgayThamQuan < Date(), 'Đã tham quan', 'Chưa đi')) AS TrangThai,
        'Vé: ' & Nz(ChiTietLichTrinh.SoLuongVeDDDV, 1) & ' (' & Format(Nz(ChiTietLichTrinh.SoLuongVeDDDV, 1) * Nz(DiemDenDichVu.GiaVe, 0), '#,##0') & 'đ)' & IIf(IsNull(ChiTietLichTrinh.MaDVDK), '', ' | DV: ' & DVDiKem.TenDVDK & ' x' & Nz(ChiTietLichTrinh.SoLuongDVDK, 0)) AS GhiChu
        FROM ((((ChiTietLichTrinh INNER JOIN DiemDenDichVu ON ChiTietLichTrinh.MaDDDV = DiemDenDichVu.MaDDDV)
        INNER JOIN LoaiDDDV ON DiemDenDichVu.MaLoaiDDDV = LoaiDDDV.MaLoaiDDDV)
        INNER JOIN XaPhuong ON DiemDenDichVu.MaXP = XaPhuong.MaXP)
        LEFT JOIN DVDiKem ON ChiTietLichTrinh.MaDVDK = DVDiKem.MaDVDK)
        LEFT JOIN LoaiDVDK ON DVDiKem.MaLoaiDVDK = LoaiDVDK.MaLoaiDVDK
        ORDER BY ChiTietLichTrinh.MaLT, ChiTietLichTrinh.NgayThamQuan, ChiTietLichTrinh.GioDen, ChiTietLichTrinh.ThuTu"""),
    ("qryLichTrinhTongHop", """SELECT lt.MaLT, lt.MaKH, k.HoKH & ' ' & k.TenKH AS HoTenKH, k.SDT AS SDTKhach,
        lkh.TenLoaiKH, lt.MaNV, nv.HoNV & ' ' & nv.TenNV AS HoTenNV,
        lt.NgayBD, lt.NgayKT, DateDiff('d', lt.NgayBD, lt.NgayKT) + 1 AS SoNgay,
        Count(ChiTietLichTrinh.MaDDDV) AS SoDiemDen,
        Sum(IIf(ChiTietLichTrinh.MaDDDV Is Null, 0, Nz(ChiTietLichTrinh.SoLuongVeDDDV, 1) * Nz(DiemDenDichVu.GiaVe, 0))) AS TongTienVe,
        Sum(IIf(IsNull(ChiTietLichTrinh.MaDVDK), 0, Nz(ChiTietLichTrinh.SoLuongDVDK, 0) * Nz(LoaiDVDK.ChiPhi, 0))) AS TongTienDVDK,
        Sum(IIf(ChiTietLichTrinh.MaDDDV Is Null, 0, Nz(ChiTietLichTrinh.SoLuongVeDDDV, 1) * Nz(DiemDenDichVu.GiaVe, 0)) + IIf(IsNull(ChiTietLichTrinh.MaDVDK), 0, Nz(ChiTietLichTrinh.SoLuongDVDK, 0) * Nz(LoaiDVDK.ChiPhi, 0))) AS TongChiPhi,
        Sum(Nz(LoaiDDDV.ThoiLuongThamQuan, 0)) AS TongThoiGianThamQuan,
        Nz(lt.QuangDuong, 0) AS QuangDuong
        FROM (((((((LichTrinh AS lt INNER JOIN KhachHang AS k ON lt.MaKH = k.MaKH)
        INNER JOIN LoaiKH AS lkh ON k.MaLoaiKH = lkh.MaLoaiKH)
        INNER JOIN NhanVien AS nv ON lt.MaNV = nv.MaNV)
        LEFT JOIN ChiTietLichTrinh ON lt.MaLT = ChiTietLichTrinh.MaLT)
        LEFT JOIN DiemDenDichVu ON ChiTietLichTrinh.MaDDDV = DiemDenDichVu.MaDDDV)
        LEFT JOIN LoaiDDDV ON DiemDenDichVu.MaLoaiDDDV = LoaiDDDV.MaLoaiDDDV)
        LEFT JOIN DVDiKem ON ChiTietLichTrinh.MaDVDK = DVDiKem.MaDVDK)
        LEFT JOIN LoaiDVDK ON DVDiKem.MaLoaiDVDK = LoaiDVDK.MaLoaiDVDK
        GROUP BY lt.MaLT, lt.MaKH, k.HoKH & ' ' & k.TenKH, k.SDT, lkh.TenLoaiKH,
        lt.MaNV, nv.HoNV & ' ' & nv.TenNV, lt.NgayBD, lt.NgayKT, Nz(lt.QuangDuong, 0)
        ORDER BY lt.NgayBD DESC, lt.MaLT DESC"""),
    ("qryGoiYDVDK", """SELECT c.MaLT, c.MaDDDV, DiemDenDichVu.TenDDDV, DiemDenDichVu.MaXP, XaPhuong.TenXP,
        DVDiKem.MaDVDK, DVDiKem.TenDVDK, LoaiDVDK.TenLoaiDVDK, LoaiDVDK.ChiPhi,
        Round(KhoangCachKm(GetPointLat(DiemDenDichVu.ShapeDDDV), GetPointLon(DiemDenDichVu.ShapeDDDV), GetPointLat(DVDiKem.ShapeDVDK), GetPointLon(DVDiKem.ShapeDVDK)), 2) AS KhoangCachKm
        FROM (((ChiTietLichTrinh AS c INNER JOIN DiemDenDichVu ON c.MaDDDV = DiemDenDichVu.MaDDDV)
        INNER JOIN XaPhuong ON DiemDenDichVu.MaXP = XaPhuong.MaXP)
        INNER JOIN DVDiKem ON DiemDenDichVu.MaXP = DVDiKem.MaXP)
        INNER JOIN LoaiDVDK ON DVDiKem.MaLoaiDVDK = LoaiDVDK.MaLoaiDVDK
        ORDER BY c.MaLT, c.ThuTu, Round(KhoangCachKm(GetPointLat(DiemDenDichVu.ShapeDDDV), GetPointLon(DiemDenDichVu.ShapeDDDV), GetPointLat(DVDiKem.ShapeDVDK), GetPointLon(DVDiKem.ShapeDVDK)), 2)"""),
    ("qryXaPhuongThongKe", """SELECT x.MaXP, x.TenXP,
        GetPolygonCentroidLat(x.ShapeXP) AS TamViDo,
        GetPolygonCentroidLon(x.ShapeXP) AS TamKinhDo,
        DCount('*', 'DiemDenDichVu', "MaXP='" & x.MaXP & "'") AS SoDDDV,
        DCount('*', 'DVDiKem', "MaXP='" & x.MaXP & "'") AS SoDVDK
        FROM XaPhuong AS x
        ORDER BY x.MaXP"""),
    ("qryTK_DiemDenTheoLoai", """SELECT l.MaLoaiDDDV, l.TenLoaiDDDV, x.TenXP, Count(d.MaDDDV) AS SoLuongDiem,
        Avg(d.GiaVe) AS GiaVeTB, Avg(l.ThoiLuongThamQuan) AS ThoiLuongTB
        FROM (DiemDenDichVu AS d INNER JOIN LoaiDDDV AS l ON d.MaLoaiDDDV = l.MaLoaiDDDV)
        INNER JOIN XaPhuong AS x ON d.MaXP = x.MaXP
        GROUP BY l.MaLoaiDDDV, l.TenLoaiDDDV, x.TenXP"""),
    ("qryTK_DVDiKemTheoLoai", """SELECT l.MaLoaiDVDK, l.TenLoaiDVDK, x.TenXP, Count(dv.MaDVDK) AS SoDoiTac,
        Avg(l.ChiPhi) AS ChiPhiTB
        FROM (DVDiKem AS dv INNER JOIN LoaiDVDK AS l ON dv.MaLoaiDVDK = l.MaLoaiDVDK)
        INNER JOIN XaPhuong AS x ON dv.MaXP = x.MaXP
        GROUP BY l.MaLoaiDVDK, l.TenLoaiDVDK, x.TenXP"""),
    ("qryTK_LichTrinhTheoNV", """SELECT Year(lt.NgayBD) AS Nam, nv.MaNV, nv.HoNV & ' ' & nv.TenNV AS HoTenNV,
        Count(lt.MaLT) AS SoLichTrinh, Sum(Nz(lt.QuangDuong, 0)) AS TongKm
        FROM LichTrinh AS lt INNER JOIN NhanVien AS nv ON lt.MaNV = nv.MaNV
        GROUP BY Year(lt.NgayBD), nv.MaNV, nv.HoNV & ' ' & nv.TenNV"""),
    ("qryTK_TanSuatDiemDen", """SELECT d.MaDDDV, d.TenDDDV, l.TenLoaiDDDV,
        Count(c.MaLT) AS TongLuot,
        Sum(Nz(c.SoLuongVeDDDV, 1)) AS TongVeDuKien,
        Sum(IIf(c.GioDen Is Not Null And c.NgayThamQuan < Date(), 1, 0)) AS DaThamQuan,
        Sum(IIf(c.GioDen Is Not Null And c.NgayThamQuan >= Date(), 1, 0)) AS ChuaDi,
        Sum(IIf(c.GioDen Is Null, 1, 0)) AS ChoToiUu
        FROM (ChiTietLichTrinh AS c INNER JOIN DiemDenDichVu AS d ON c.MaDDDV = d.MaDDDV)
        INNER JOIN LoaiDDDV AS l ON d.MaLoaiDDDV = l.MaLoaiDDDV
        GROUP BY d.MaDDDV, d.TenDDDV, l.TenLoaiDDDV"""),
    ("qryTK_KhachHangTheoHang", """SELECT l.MaLoaiKH, l.TenLoaiKH, Nz(k.GioiTinh, 'Chưa rõ') AS GioiTinh,
        Count(k.MaKH) AS SoKhachHang
        FROM KhachHang AS k INNER JOIN LoaiKH AS l ON k.MaLoaiKH = l.MaLoaiKH
        GROUP BY l.MaLoaiKH, l.TenLoaiKH, Nz(k.GioiTinh, 'Chưa rõ')"""),
    ("qryTK_DoanhThuVeTheoLoai", """SELECT l.MaLoaiDDDV, l.TenLoaiDDDV,
        Count(c.MaLT) AS SoLuotThamQuan,
        Sum(Nz(c.SoLuongVeDDDV, 1)) AS TongVe,
        Sum(Nz(c.SoLuongVeDDDV, 1) * Nz(d.GiaVe, 0)) AS DoanhThuVe,
        Sum(IIf(IsNull(c.MaDVDK), 0, Nz(c.SoLuongDVDK, 0) * Nz(ldv.ChiPhi, 0))) AS DoanhThuDVDK,
        Sum(Nz(c.SoLuongVeDDDV, 1) * Nz(d.GiaVe, 0) + IIf(IsNull(c.MaDVDK), 0, Nz(c.SoLuongDVDK, 0) * Nz(ldv.ChiPhi, 0))) AS TongDoanhThu
        FROM (((ChiTietLichTrinh AS c INNER JOIN DiemDenDichVu AS d ON c.MaDDDV = d.MaDDDV)
        INNER JOIN LoaiDDDV AS l ON d.MaLoaiDDDV = l.MaLoaiDDDV)
        LEFT JOIN DVDiKem AS dv ON c.MaDVDK = dv.MaDVDK)
        LEFT JOIN LoaiDVDK AS ldv ON dv.MaLoaiDVDK = ldv.MaLoaiDVDK
        GROUP BY l.MaLoaiDDDV, l.TenLoaiDDDV"""),
]


def create_queries(a):
    db = a.CurrentDb()
    for name, sql in QUERIES:
        clean_sql = " ".join(sql.split())
        try:
            db.CreateQueryDef(name, clean_sql)
        except Exception as e:
            raise RuntimeError("Loi tao query %s: %s" % (name, e))


def load_data(a):
    db = a.CurrentDb()
    ins(db, "XaPhuong", ["MaXP", "TenXP", "ShapeXP"],
        [(m, t, get_ward_wkt(m)) for m, t in XAPHUONG])
    ins(db, "LoaiDDDV", ["MaLoaiDDDV", "TenLoaiDDDV", "ThoiLuongThamQuan"], LOAIDDDV)
    ins(db, "DiemDenDichVu", ["MaDDDV", "MaLoaiDDDV", "MaXP", "TenDDDV", "GioMo", "GioDong", "ShapeDDDV", "GiaVe"],
        [(m, l, x, t, d(gm + ":00"), d(gd + ":00"), point(la, lo), gv)
         for m, l, x, t, gm, gd, la, lo, gv in DDDV])
    ins(db, "LoaiDVDK", ["MaLoaiDVDK", "TenLoaiDVDK", "ChiPhi"], LOAIDVDK)
    ins(db, "DVDiKem", ["MaDVDK", "MaXP", "MaLoaiDVDK", "TenDVDK", "ShapeDVDK"],
        [(m, x, l, t, point(la, lo)) for m, x, l, t, la, lo in DVDK])
    ins(db, "LoaiNV", ["MaLoaiNV", "TenLoaiNV"], LOAINV)
    ins(db, "NhanVien", ["MaNV", "MaLoaiNV", "HoNV", "TenNV"], NHANVIEN)
    ins(db, "LoaiKH", ["MaLoaiKH", "TenLoaiKH"], LOAIKH)
    ins(db, "KhachHang", ["MaKH", "MaLoaiKH", "HoKH", "TenKH", "NgaySinh", "DiaChi", "SDT", "GioiTinh", "Gmail"],
        [(r[0], r[1], r[2], r[3], d(r[4]), r[5], r[6], r[7], r[8]) for r in KHACHHANG])

    # So luong ve theo lich trinh & dich vu di kem mau cho ~11 chang tren LT001..LT007
    ticket_qty = {"LT001": 2, "LT002": 4, "LT003": 2, "LT004": 3, "LT005": 2, "LT006": 1, "LT007": 2}
    dvdk_seed = {
        ("LT001", "DD01"): ("DV09", 1),
        ("LT001", "DD07"): ("DV04", 1),
        ("LT001", "DD12"): ("DV13", 1),
        ("LT001", "DD18"): ("DV15", 1),
        ("LT001", "DD13"): ("DV02", 2),
        ("LT002", "DD12"): ("DV05", 4),
        ("LT002", "DD19"): ("DV14", 2),
        ("LT002", "DD25"): ("DV11", 2),
        ("LT003", "DD02"): ("DV17", 2),
        ("LT004", "DD13"): ("DV01", 1),
        ("LT005", "DD07"): ("DV04", 1),
        ("LT006", "DD21"): ("DV06", 1),
        ("LT007", "DD13"): ("DV03", 1),
    }

    for ma_lt, ma_nv, ma_kh, ngay_bd, ngay_kt, stops in LICHTRINH:
        ins(db, "LichTrinh", ["MaLT", "MaNV", "MaKH", "NgayBD", "NgayKT", "QuangDuong"],
            [(ma_lt, ma_nv, ma_kh, d(ngay_bd), d(ngay_kt), 0)])
        ve = ticket_qty.get(ma_lt, 1)
        ct_rows = []
        for m in stops:
            dv_ma, dv_sl = dvdk_seed.get((ma_lt, m), (None, None))
            ct_rows.append((m, ma_lt, ve, dv_ma, dv_sl))
        ins(db, "ChiTietLichTrinh", ["MaDDDV", "MaLT", "SoLuongVeDDDV", "MaDVDK", "SoLuongDVDK"], ct_rows)

    def _hash_seed(uid, raw_pw="123456"):
        salt = f"dkt_{uid.lower()}"
        dig = hashlib.sha256(f"{salt}:{raw_pw}".encode("utf-8")).hexdigest()
        return f"sha256:{salt}:{dig}"

    tk_rows = []
    for r in NHANVIEN:
        ma_nv = r[0]
        tk_rows.append((ma_nv.lower(), _hash_seed(ma_nv), "NV", ma_nv, None, "Hoạt động"))
    for r in KHACHHANG:
        ma_kh = r[0]
        tk_rows.append((ma_kh.lower(), _hash_seed(ma_kh), "KH", None, ma_kh, "Hoạt động"))
    ins(db, "sys_TaiKhoan", ["TenDangNhap", "MatKhauHash", "LoaiTK", "MaNV", "MaKH", "TrangThai"], tk_rows)


def post_data(a):
    """Chay sau khi da co module VBA: toi uu cac lich trinh mau LT001, LT002, LT004..LT007 (giu LT003 cho test)."""
    for lt in ["LT001", "LT002", "LT004", "LT005", "LT006", "LT007"]:
        a.Eval('ToiUuLichTrinh("%s", Null)' % lt)
