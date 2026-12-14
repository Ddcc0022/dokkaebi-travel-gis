-- ============================================================================
-- SEED DATA NHA TRANG - DOKKAEBI TRAVEL GIS (SPEC v9)
-- Exported cleanly from D:\prjBtnhom\app\DokkaebiTravel.db
-- ============================================================================

TRUNCATE TABLE "ChiTietLichTrinh", "LichTrinh", "KhachHang", "LoaiKH", "NhanVien", "LoaiNV", "DVDiKem", "LoaiDVDK", "DiemDenDichVu", "LoaiDDDV", "XaPhuong" CASCADE;

-- XaPhuong: 11 rows
INSERT INTO "XaPhuong" ("MaXP", "TenXP", "ShapeXP") VALUES ('XP01', 'Lộc Thọ', 'POLYGON((109.1936 12.2292, 109.2008 12.2292, 109.2022 12.2350, 109.2016 12.2418, 109.2012 12.2472, 109.2004 12.2504, 109.1968 12.2504, 109.1968 12.2468, 109.1936 12.2468, 109.1936 12.2380, 109.1936 12.2292))');
INSERT INTO "XaPhuong" ("MaXP", "TenXP", "ShapeXP") VALUES ('XP02', 'Tân Lập', 'POLYGON((109.1846 12.2335, 109.1934 12.2335, 109.1934 12.2424, 109.1905 12.2426, 109.1860 12.2424, 109.1846 12.2395, 109.1846 12.2335))');
INSERT INTO "XaPhuong" ("MaXP", "TenXP", "ShapeXP") VALUES ('XP03', 'Xương Huân', 'POLYGON((109.1848 12.2512, 109.1914 12.2512, 109.1914 12.2470, 109.1967 12.2470, 109.1967 12.2506, 109.2002 12.2506, 109.1995 12.2562, 109.1955 12.2598, 109.1885 12.2595, 109.1848 12.2560, 109.1848 12.2512))');
INSERT INTO "XaPhuong" ("MaXP", "TenXP", "ShapeXP") VALUES ('XP04', 'Vĩnh Phước', 'POLYGON((109.1852 12.2625, 109.1940 12.2614, 109.2015 12.2622, 109.2065 12.2685, 109.2102 12.2735, 109.2072 12.2785, 109.1980 12.2792, 109.1890 12.2775, 109.1850 12.2705, 109.1852 12.2625))');
INSERT INTO "XaPhuong" ("MaXP", "TenXP", "ShapeXP") VALUES ('XP05', 'Vĩnh Nguyên', 'POLYGON((109.2062 12.2125, 109.2095 12.2010, 109.2220 12.1920, 109.2560 12.1720, 109.3080 12.1605, 109.3140 12.1745, 109.2980 12.2080, 109.2680 12.2290, 109.2360 12.2305, 109.2200 12.2215, 109.2135 12.2160, 109.2062 12.2125))');
INSERT INTO "XaPhuong" ("MaXP", "TenXP", "ShapeXP") VALUES ('XP06', 'Vĩnh Hòa', 'POLYGON((109.1905 12.2802, 109.2040 12.2800, 109.2145 12.2835, 109.2235 12.2925, 109.2255 12.3045, 109.2175 12.3130, 109.2020 12.3110, 109.1915 12.2995, 109.1905 12.2802))');
INSERT INTO "XaPhuong" ("MaXP", "TenXP", "ShapeXP") VALUES ('XP07', 'Phước Tân', 'POLYGON((109.1842 12.2430, 109.1912 12.2430, 109.1912 12.2506, 109.1875 12.2512, 109.1842 12.2502, 109.1834 12.2465, 109.1842 12.2430))');
INSERT INTO "XaPhuong" ("MaXP", "TenXP", "ShapeXP") VALUES ('XP08', 'Phương Sơn', 'POLYGON((109.1722 12.2452, 109.1828 12.2455, 109.1832 12.2525, 109.1815 12.2572, 109.1755 12.2578, 109.1715 12.2530, 109.1722 12.2452))');
INSERT INTO "XaPhuong" ("MaXP", "TenXP", "ShapeXP") VALUES ('XP09', 'Vĩnh Ngọc', 'POLYGON((109.1585 12.2805, 109.1765 12.2800, 109.1835 12.2870, 109.1825 12.2985, 109.1745 12.3048, 109.1630 12.3020, 109.1575 12.2915, 109.1585 12.2805))');
INSERT INTO "XaPhuong" ("MaXP", "TenXP", "ShapeXP") VALUES ('XP10', 'Phước Long', 'POLYGON((109.1825 12.2035, 109.2025 12.2035, 109.2055 12.2125, 109.2035 12.2245, 109.1935 12.2275, 109.1835 12.2225, 109.1815 12.2125, 109.1825 12.2035))');
INSERT INTO "XaPhuong" ("MaXP", "TenXP", "ShapeXP") VALUES ('XP11', 'Vĩnh Lương', 'POLYGON((109.1950 12.3220, 109.2180 12.3235, 109.2295 12.3340, 109.2310 12.3495, 109.2215 12.3610, 109.2045 12.3600, 109.1935 12.3480, 109.1930 12.3335, 109.1950 12.3220))');

-- LoaiDDDV: 6 rows
INSERT INTO "LoaiDDDV" ("MaLoaiDDDV", "TenLoaiDDDV", "ThoiLuongThamQuan") VALUES ('AT', 'Ẩm thực địa phương', 60);
INSERT INTO "LoaiDDDV" ("MaLoaiDDDV", "TenLoaiDDDV", "ThoiLuongThamQuan") VALUES ('BD', 'Sinh thái biển đảo', 240);
INSERT INTO "LoaiDDDV" ("MaLoaiDDDV", "TenLoaiDDDV", "ThoiLuongThamQuan") VALUES ('DT', 'Di tích văn hóa - lịch sử', 90);
INSERT INTO "LoaiDDDV" ("MaLoaiDDDV", "TenLoaiDDDV", "ThoiLuongThamQuan") VALUES ('GT', 'Giải trí - vui chơi', 150);
INSERT INTO "LoaiDDDV" ("MaLoaiDDDV", "TenLoaiDDDV", "ThoiLuongThamQuan") VALUES ('MS', 'Mua sắm - chợ', 90);
INSERT INTO "LoaiDDDV" ("MaLoaiDDDV", "TenLoaiDDDV", "ThoiLuongThamQuan") VALUES ('TB', 'Thư giãn - tắm bùn', 150);

-- DiemDenDichVu: 27 rows
INSERT INTO "DiemDenDichVu" ("MaDDDV", "MaLoaiDDDV", "MaXP", "TenDDDV", "GioMo", "GioDong", "ShapeDDDV", "GiaVe") VALUES ('DD01', 'DT', 'XP04', 'Tháp Bà Ponagar', '06:00', '17:30', 'POINT(109.1953 12.2655)', 30000.0);
INSERT INTO "DiemDenDichVu" ("MaDDDV", "MaLoaiDDDV", "MaXP", "TenDDDV", "GioMo", "GioDong", "ShapeDDDV", "GiaVe") VALUES ('DD02', 'DT', 'XP07', 'Nhà thờ Chính tòa Nha Trang (Nhà thờ Núi)', '05:00', '17:00', 'POINT(109.1887 12.2468)', 0.0);
INSERT INTO "DiemDenDichVu" ("MaDDDV", "MaLoaiDDDV", "MaXP", "TenDDDV", "GioMo", "GioDong", "ShapeDDDV", "GiaVe") VALUES ('DD03', 'DT', 'XP08', 'Chùa Long Sơn', '07:00', '17:00', 'POINT(109.1803 12.2508)', 0.0);
INSERT INTO "DiemDenDichVu" ("MaDDDV", "MaLoaiDDDV", "MaXP", "TenDDDV", "GioMo", "GioDong", "ShapeDDDV", "GiaVe") VALUES ('DD04', 'DT', 'XP03', 'Bảo tàng Alexandre Yersin', '07:30', '17:00', 'POINT(109.1965 12.2477)', 30000.0);
INSERT INTO "DiemDenDichVu" ("MaDDDV", "MaLoaiDDDV", "MaXP", "TenDDDV", "GioMo", "GioDong", "ShapeDDDV", "GiaVe") VALUES ('DD05', 'DT', 'XP05', 'Khu biệt thự Bảo Đại', '07:00', '18:00', 'POINT(109.2180 12.2028)', 50000.0);
INSERT INTO "DiemDenDichVu" ("MaDDDV", "MaLoaiDDDV", "MaXP", "TenDDDV", "GioMo", "GioDong", "ShapeDDDV", "GiaVe") VALUES ('DD06', 'DT', 'XP05', 'Viện Hải dương học Nha Trang', '06:00', '18:00', 'POINT(109.2145 12.2075)', 40000.0);
INSERT INTO "DiemDenDichVu" ("MaDDDV", "MaLoaiDDDV", "MaXP", "TenDDDV", "GioMo", "GioDong", "ShapeDDDV", "GiaVe") VALUES ('DD07', 'BD', 'XP05', 'Hòn Mun - lặn ngắm san hô', '07:00', '16:00', 'POINT(109.3011 12.1676)', 150000.0);
INSERT INTO "DiemDenDichVu" ("MaDDDV", "MaLoaiDDDV", "MaXP", "TenDDDV", "GioMo", "GioDong", "ShapeDDDV", "GiaVe") VALUES ('DD08', 'BD', 'XP05', 'Đảo Hòn Tằm', '08:00', '16:30', 'POINT(109.2542 12.1792)', 300000.0);
INSERT INTO "DiemDenDichVu" ("MaDDDV", "MaLoaiDDDV", "MaXP", "TenDDDV", "GioMo", "GioDong", "ShapeDDDV", "GiaVe") VALUES ('DD09', 'BD', 'XP01', 'Bãi tắm Trần Phú', '05:00', '21:00', 'POINT(109.1972 12.2385)', 0.0);
INSERT INTO "DiemDenDichVu" ("MaDDDV", "MaLoaiDDDV", "MaXP", "TenDDDV", "GioMo", "GioDong", "ShapeDDDV", "GiaVe") VALUES ('DD10', 'BD', 'XP04', 'Hòn Chồng', '06:00', '18:00', 'POINT(109.2050 12.2723)', 30000.0);
INSERT INTO "DiemDenDichVu" ("MaDDDV", "MaLoaiDDDV", "MaXP", "TenDDDV", "GioMo", "GioDong", "ShapeDDDV", "GiaVe") VALUES ('DD11', 'BD', 'XP06', 'Bãi Tiên', '06:00', '18:00', 'POINT(109.2120 12.2995)', 0.0);
INSERT INTO "DiemDenDichVu" ("MaDDDV", "MaLoaiDDDV", "MaXP", "TenDDDV", "GioMo", "GioDong", "ShapeDDDV", "GiaVe") VALUES ('DD12', 'GT', 'XP05', 'VinWonders Nha Trang', '08:30', '21:00', 'POINT(109.2420 12.2183)', 880000.0);
INSERT INTO "DiemDenDichVu" ("MaDDDV", "MaLoaiDDDV", "MaXP", "TenDDDV", "GioMo", "GioDong", "ShapeDDDV", "GiaVe") VALUES ('DD13', 'MS', 'XP01', 'Chợ đêm Nha Trang', '17:00', '23:00', 'POINT(109.1960 12.2440)', 0.0);
INSERT INTO "DiemDenDichVu" ("MaDDDV", "MaLoaiDDDV", "MaXP", "TenDDDV", "GioMo", "GioDong", "ShapeDDDV", "GiaVe") VALUES ('DD14', 'MS', 'XP03', 'Chợ Đầm', '05:00', '18:00', 'POINT(109.1916 12.2546)', 0.0);
INSERT INTO "DiemDenDichVu" ("MaDDDV", "MaLoaiDDDV", "MaXP", "TenDDDV", "GioMo", "GioDong", "ShapeDDDV", "GiaVe") VALUES ('DD15', 'GT', 'XP01', 'Quảng trường 2/4 - Tháp Trầm Hương', '05:00', '23:00', 'POINT(109.1968 12.2423)', 0.0);
INSERT INTO "DiemDenDichVu" ("MaDDDV", "MaLoaiDDDV", "MaXP", "TenDDDV", "GioMo", "GioDong", "ShapeDDDV", "GiaVe") VALUES ('DD16', 'GT', 'XP01', 'Skylight Nha Trang', '17:00', '23:30', 'POINT(109.1968 12.2412)', 250000.0);
INSERT INTO "DiemDenDichVu" ("MaDDDV", "MaLoaiDDDV", "MaXP", "TenDDDV", "GioMo", "GioDong", "ShapeDDDV", "GiaVe") VALUES ('DD17', 'GT', 'XP01', 'Sailing Club Nha Trang', '08:00', '23:30', 'POINT(109.1985 12.2340)', 0.0);
INSERT INTO "DiemDenDichVu" ("MaDDDV", "MaLoaiDDDV", "MaXP", "TenDDDV", "GioMo", "GioDong", "ShapeDDDV", "GiaVe") VALUES ('DD18', 'TB', 'XP09', 'Tắm bùn I-Resort', '07:00', '18:30', 'POINT(109.1715 12.2923)', 350000.0);
INSERT INTO "DiemDenDichVu" ("MaDDDV", "MaLoaiDDDV", "MaXP", "TenDDDV", "GioMo", "GioDong", "ShapeDDDV", "GiaVe") VALUES ('DD19', 'TB', 'XP04', 'Tắm bùn Tháp Bà', '07:00', '19:30', 'POINT(109.1898 12.2681)', 300000.0);
INSERT INTO "DiemDenDichVu" ("MaDDDV", "MaLoaiDDDV", "MaXP", "TenDDDV", "GioMo", "GioDong", "ShapeDDDV", "GiaVe") VALUES ('DD20', 'TB', 'XP01', 'Galina Mud Bath & Spa', '07:00', '21:00', 'POINT(109.1945 12.2400)', 400000.0);
INSERT INTO "DiemDenDichVu" ("MaDDDV", "MaLoaiDDDV", "MaXP", "TenDDDV", "GioMo", "GioDong", "ShapeDDDV", "GiaVe") VALUES ('DD21', 'AT', 'XP03', 'Nem nướng Đặng Văn Quyên', '07:00', '21:00', 'POINT(109.1921 12.2523)', 100000.0);
INSERT INTO "DiemDenDichVu" ("MaDDDV", "MaLoaiDDDV", "MaXP", "TenDDDV", "GioMo", "GioDong", "ShapeDDDV", "GiaVe") VALUES ('DD22', 'AT', 'XP02', 'Bún sứa Nguyên Loan', '06:00', '14:00', 'POINT(109.1890 12.2408)', 50000.0);
INSERT INTO "DiemDenDichVu" ("MaDDDV", "MaLoaiDDDV", "MaXP", "TenDDDV", "GioMo", "GioDong", "ShapeDDDV", "GiaVe") VALUES ('DD23', 'AT', 'XP05', 'Nhà hàng hải sản Thanh Sương', '10:00', '22:00', 'POINT(109.2120 12.2100)', 300000.0);
INSERT INTO "DiemDenDichVu" ("MaDDDV", "MaLoaiDDDV", "MaXP", "TenDDDV", "GioMo", "GioDong", "ShapeDDDV", "GiaVe") VALUES ('DD24', 'AT', 'XP02', 'Bánh căn 51 Tô Hiến Thành', '06:00', '21:00', 'POINT(109.1920 12.2410)', 60000.0);
INSERT INTO "DiemDenDichVu" ("MaDDDV", "MaLoaiDDDV", "MaXP", "TenDDDV", "GioMo", "GioDong", "ShapeDDDV", "GiaVe") VALUES ('DD25', 'AT', 'XP03', 'Nhà hàng Lạc Cảnh', '10:00', '21:30', 'POINT(109.1935 12.2535)', 250000.0);
INSERT INTO "DiemDenDichVu" ("MaDDDV", "MaLoaiDDDV", "MaXP", "TenDDDV", "GioMo", "GioDong", "ShapeDDDV", "GiaVe") VALUES ('DD26', 'GT', 'XP01', 'Công viên nước Phù Đổng', '08:00', '17:00', 'POINT(109.1972 12.2490)', 60000.0);
INSERT INTO "DiemDenDichVu" ("MaDDDV", "MaLoaiDDDV", "MaXP", "TenDDDV", "GioMo", "GioDong", "ShapeDDDV", "GiaVe") VALUES ('DD27', 'BD', 'XP11', 'Bãi biển Dốc Lết mini - Vĩnh Lương', '06:00', '17:30', 'POINT(109.2150 12.3420)', 20000.0);

-- LoaiDVDK: 8 rows
INSERT INTO "LoaiDVDK" ("MaLoaiDVDK", "TenLoaiDVDK", "ChiPhi") VALUES ('CANO', 'Thuê cano / tàu', 1800000.0);
INSERT INTO "LoaiDVDK" ("MaLoaiDVDK", "TenLoaiDVDK", "ChiPhi") VALUES ('HDV', 'Hướng dẫn viên tiếng Hàn', 600000.0);
INSERT INTO "LoaiDVDK" ("MaLoaiDVDK", "TenLoaiDVDK", "ChiPhi") VALUES ('KS', 'Phòng khách sạn', 900000.0);
INSERT INTO "LoaiDVDK" ("MaLoaiDVDK", "TenLoaiDVDK", "ChiPhi") VALUES ('NH', 'Đặt bàn nhà hàng', 200000.0);
INSERT INTO "LoaiDVDK" ("MaLoaiDVDK", "TenLoaiDVDK", "ChiPhi") VALUES ('SPA', 'Spa - massage', 400000.0);
INSERT INTO "LoaiDVDK" ("MaLoaiDVDK", "TenLoaiDVDK", "ChiPhi") VALUES ('THUE', 'Thuê xe máy', 150000.0);
INSERT INTO "LoaiDVDK" ("MaLoaiDVDK", "TenLoaiDVDK", "ChiPhi") VALUES ('VE', 'Vé tour trọn gói', 450000.0);
INSERT INTO "LoaiDVDK" ("MaLoaiDVDK", "TenLoaiDVDK", "ChiPhi") VALUES ('XE', 'Xe đưa đón', 350000.0);

-- DVDiKem: 19 rows
INSERT INTO "DVDiKem" ("MaDVDK", "MaXP", "MaLoaiDVDK", "TenDVDK", "ShapeDVDK") VALUES ('DV01', 'XP01', 'XE', 'Xe đưa đón Dokkaebi - Lộc Thọ', 'POINT(109.1955 12.2400)');
INSERT INTO "DVDiKem" ("MaDVDK", "MaXP", "MaLoaiDVDK", "TenDVDK", "ShapeDVDK") VALUES ('DV02', 'XP01', 'KS', 'Sheraton Nha Trang Hotel', 'POINT(109.1958 12.2445)');
INSERT INTO "DVDiKem" ("MaDVDK", "MaXP", "MaLoaiDVDK", "TenDVDK", "ShapeDVDK") VALUES ('DV03', 'XP01', 'KS', 'Novotel Nha Trang', 'POINT(109.1965 12.2420)');
INSERT INTO "DVDiKem" ("MaDVDK", "MaXP", "MaLoaiDVDK", "TenDVDK", "ShapeDVDK") VALUES ('DV04', 'XP05', 'CANO', 'Cano Cầu Đá', 'POINT(109.2155 12.2068)');
INSERT INTO "DVDiKem" ("MaDVDK", "MaXP", "MaLoaiDVDK", "TenDVDK", "ShapeDVDK") VALUES ('DV05', 'XP05', 'VE', 'Vé tour 4 đảo Cầu Đá', 'POINT(109.2140 12.2070)');
INSERT INTO "DVDiKem" ("MaDVDK", "MaXP", "MaLoaiDVDK", "TenDVDK", "ShapeDVDK") VALUES ('DV06', 'XP03', 'NH', 'Nhà hàng Yến Sào Khánh Hòa', 'POINT(109.1940 12.2520)');
INSERT INTO "DVDiKem" ("MaDVDK", "MaXP", "MaLoaiDVDK", "TenDVDK", "ShapeDVDK") VALUES ('DV07', 'XP02', 'HDV', 'HDV tiếng Hàn Dokkaebi', 'POINT(109.1925 12.2405)');
INSERT INTO "DVDiKem" ("MaDVDK", "MaXP", "MaLoaiDVDK", "TenDVDK", "ShapeDVDK") VALUES ('DV08', 'XP02', 'SPA', 'Su Spa Nha Trang', 'POINT(109.1915 12.2395)');
INSERT INTO "DVDiKem" ("MaDVDK", "MaXP", "MaLoaiDVDK", "TenDVDK", "ShapeDVDK") VALUES ('DV09', 'XP04', 'XE', 'Xe đưa đón Vĩnh Phước', 'POINT(109.1950 12.2670)');
INSERT INTO "DVDiKem" ("MaDVDK", "MaXP", "MaLoaiDVDK", "TenDVDK", "ShapeDVDK") VALUES ('DV10', 'XP04', 'THUE', 'Thuê xe máy Tháp Bà', 'POINT(109.1940 12.2660)');
INSERT INTO "DVDiKem" ("MaDVDK", "MaXP", "MaLoaiDVDK", "TenDVDK", "ShapeDVDK") VALUES ('DV11', 'XP03', 'KS', 'Mường Thanh Luxury Nha Trang', 'POINT(109.1960 12.2500)');
INSERT INTO "DVDiKem" ("MaDVDK", "MaXP", "MaLoaiDVDK", "TenDVDK", "ShapeDVDK") VALUES ('DV12', 'XP05', 'NH', 'Nhà hàng hải sản Cầu Đá', 'POINT(109.2130 12.2090)');
INSERT INTO "DVDiKem" ("MaDVDK", "MaXP", "MaLoaiDVDK", "TenDVDK", "ShapeDVDK") VALUES ('DV13', 'XP05', 'KS', 'Vinpearl Resort Hòn Tre', 'POINT(109.2450 12.2200)');
INSERT INTO "DVDiKem" ("MaDVDK", "MaXP", "MaLoaiDVDK", "TenDVDK", "ShapeDVDK") VALUES ('DV14', 'XP04', 'SPA', 'Spa Hòn Chồng', 'POINT(109.2040 12.2715)');
INSERT INTO "DVDiKem" ("MaDVDK", "MaXP", "MaLoaiDVDK", "TenDVDK", "ShapeDVDK") VALUES ('DV15', 'XP09', 'XE', 'Xe đưa đón Vĩnh Ngọc', 'POINT(109.1720 12.2900)');
INSERT INTO "DVDiKem" ("MaDVDK", "MaXP", "MaLoaiDVDK", "TenDVDK", "ShapeDVDK") VALUES ('DV16', 'XP01', 'NH', 'Nhà hàng Phố Biển', 'POINT(109.1960 12.2380)');
INSERT INTO "DVDiKem" ("MaDVDK", "MaXP", "MaLoaiDVDK", "TenDVDK", "ShapeDVDK") VALUES ('DV17', 'XP07', 'THUE', 'Thuê xe máy Phước Tân', 'POINT(109.1880 12.2465)');
INSERT INTO "DVDiKem" ("MaDVDK", "MaXP", "MaLoaiDVDK", "TenDVDK", "ShapeDVDK") VALUES ('DV18', 'XP06', 'KS', 'Amiana Resort Nha Trang', 'POINT(109.2140 12.2980)');
INSERT INTO "DVDiKem" ("MaDVDK", "MaXP", "MaLoaiDVDK", "TenDVDK", "ShapeDVDK") VALUES ('DV19', 'XP08', 'XE', 'Xe đưa đón Phương Sơn', 'POINT(109.1795 12.2512)');

-- LoaiNV: 4 rows
INSERT INTO "LoaiNV" ("MaLoaiNV", "TenLoaiNV") VALUES ('LNV01', 'Quản trị viên');
INSERT INTO "LoaiNV" ("MaLoaiNV", "TenLoaiNV") VALUES ('LNV02', 'Nhân viên tư vấn');
INSERT INTO "LoaiNV" ("MaLoaiNV", "TenLoaiNV") VALUES ('LNV03', 'Nhân viên điều hành');
INSERT INTO "LoaiNV" ("MaLoaiNV", "TenLoaiNV") VALUES ('LNV04', 'Nhân viên chăm sóc KH');

-- NhanVien: 6 rows
INSERT INTO "NhanVien" ("MaNV", "MaLoaiNV", "HoNV", "TenNV") VALUES ('NV01', 'LNV01', 'Nguyễn Văn', 'An');
INSERT INTO "NhanVien" ("MaNV", "MaLoaiNV", "HoNV", "TenNV") VALUES ('NV02', 'LNV02', 'Trần Thị', 'Bích');
INSERT INTO "NhanVien" ("MaNV", "MaLoaiNV", "HoNV", "TenNV") VALUES ('NV03', 'LNV03', 'Lê Hoàng', 'Cường');
INSERT INTO "NhanVien" ("MaNV", "MaLoaiNV", "HoNV", "TenNV") VALUES ('NV04', 'LNV04', 'Phạm Minh', 'Đức');
INSERT INTO "NhanVien" ("MaNV", "MaLoaiNV", "HoNV", "TenNV") VALUES ('NV05', 'LNV02', 'Kim', 'Min-ji');
INSERT INTO "NhanVien" ("MaNV", "MaLoaiNV", "HoNV", "TenNV") VALUES ('NV06', 'LNV03', 'Võ Thị', 'Hồng');

-- LoaiKH: 4 rows
INSERT INTO "LoaiKH" ("MaLoaiKH", "TenLoaiKH") VALUES ('BAC', 'Thành viên Bạc');
INSERT INTO "LoaiKH" ("MaLoaiKH", "TenLoaiKH") VALUES ('KC', 'Thành viên Kim cương');
INSERT INTO "LoaiKH" ("MaLoaiKH", "TenLoaiKH") VALUES ('TH', 'Khách thường');
INSERT INTO "LoaiKH" ("MaLoaiKH", "TenLoaiKH") VALUES ('VANG', 'Thành viên Vàng');

-- KhachHang: 12 rows
INSERT INTO "KhachHang" ("MaKH", "MaLoaiKH", "HoKH", "TenKH", "NgaySinh", "DiaChi", "SDT", "GioiTinh", "Gmail") VALUES ('KH001', 'VANG', 'Park', 'Ji-hoon', '1990-02-14', 'Seoul, Hàn Quốc', '01012345001', 'Nam', 'jihoon.park@gmail.com');
INSERT INTO "KhachHang" ("MaKH", "MaLoaiKH", "HoKH", "TenKH", "NgaySinh", "DiaChi", "SDT", "GioiTinh", "Gmail") VALUES ('KH002', 'BAC', 'Lee', 'Seo-yeon', '1993-07-21', 'Busan, Hàn Quốc', '01012345002', 'Nữ', 'seoyeon.lee@gmail.com');
INSERT INTO "KhachHang" ("MaKH", "MaLoaiKH", "HoKH", "TenKH", "NgaySinh", "DiaChi", "SDT", "GioiTinh", "Gmail") VALUES ('KH003', 'KC', 'Choi', 'Min-ho', '1988-12-01', 'Incheon, Hàn Quốc', '01012345003', 'Nam', 'minho.choi@gmail.com');
INSERT INTO "KhachHang" ("MaKH", "MaLoaiKH", "HoKH", "TenKH", "NgaySinh", "DiaChi", "SDT", "GioiTinh", "Gmail") VALUES ('KH004', 'TH', 'Nguyễn Thu', 'Hà', '1997-05-09', 'Quận 3, TP. Hồ Chí Minh', '0912345004', 'Nữ', 'thuha.nguyen@gmail.com');
INSERT INTO "KhachHang" ("MaKH", "MaLoaiKH", "HoKH", "TenKH", "NgaySinh", "DiaChi", "SDT", "GioiTinh", "Gmail") VALUES ('KH005', 'BAC', 'Trần Quốc', 'Bảo', '1985-10-30', 'Cầu Giấy, Hà Nội', '0912345005', 'Nam', 'quocbao.tran@gmail.com');
INSERT INTO "KhachHang" ("MaKH", "MaLoaiKH", "HoKH", "TenKH", "NgaySinh", "DiaChi", "SDT", "GioiTinh", "Gmail") VALUES ('KH006', 'TH', 'Kim', 'Ha-neul', '2000-04-04', 'Daegu, Hàn Quốc', '01012345006', 'Nữ', 'haneul.kim@gmail.com');
INSERT INTO "KhachHang" ("MaKH", "MaLoaiKH", "HoKH", "TenKH", "NgaySinh", "DiaChi", "SDT", "GioiTinh", "Gmail") VALUES ('KH007', 'VANG', 'Jung', 'Woo-sung', '1982-09-15', 'Seoul, Hàn Quốc', '01012345007', 'Nam', 'woosung.jung@gmail.com');
INSERT INTO "KhachHang" ("MaKH", "MaLoaiKH", "HoKH", "TenKH", "NgaySinh", "DiaChi", "SDT", "GioiTinh", "Gmail") VALUES ('KH008', 'TH', 'Lê Thị', 'Mai', '1999-12-12', 'Hải Châu, Đà Nẵng', '0912345008', 'Nữ', 'mai.le@gmail.com');
INSERT INTO "KhachHang" ("MaKH", "MaLoaiKH", "HoKH", "TenKH", "NgaySinh", "DiaChi", "SDT", "GioiTinh", "Gmail") VALUES ('KH009', 'TH', 'Smith', 'John', '1979-01-08', 'London, Anh', '447700900009', 'Nam', 'john.smith@gmail.com');
INSERT INTO "KhachHang" ("MaKH", "MaLoaiKH", "HoKH", "TenKH", "NgaySinh", "DiaChi", "SDT", "GioiTinh", "Gmail") VALUES ('KH010', 'BAC', 'Phạm Gia', 'Huy', '1991-08-08', 'Vĩnh Hải, Nha Trang', '0912345010', 'Nam', 'giahuy.pham@gmail.com');
INSERT INTO "KhachHang" ("MaKH", "MaLoaiKH", "HoKH", "TenKH", "NgaySinh", "DiaChi", "SDT", "GioiTinh", "Gmail") VALUES ('KH011', 'TH', 'Han', 'So-hee', '1994-11-18', 'Gwangju, Hàn Quốc', '01012345011', 'Nữ', 'sohee.han@gmail.com');
INSERT INTO "KhachHang" ("MaKH", "MaLoaiKH", "HoKH", "TenKH", "NgaySinh", "DiaChi", "SDT", "GioiTinh", "Gmail") VALUES ('KH012', 'TH', 'Đỗ Ngọc', 'Lan', '2001-06-25', 'Ninh Kiều, Cần Thơ', '0912345012', 'Khác', 'ngoclan.do@gmail.com');

-- LichTrinh: 7 rows
INSERT INTO "LichTrinh" ("MaLT", "MaNV", "MaKH", "NgayBD", "NgayKT", "QuangDuong", "ShapeLT") VALUES ('LT001', 'NV02', 'KH001', '2026-12-10', '2026-12-12', 103.84, 'LINESTRING(109.1943 12.2451, 109.1968 12.2423, 109.1921 12.2523, 109.1953 12.2655, 109.205 12.2723, 109.196 12.244, 109.212 12.21, 109.1943 12.2451, 109.2145 12.2075, 109.242 12.2183, 109.1715 12.2923, 109.1943 12.2451, 109.3011 12.1676, 109.1943 12.2451)');
INSERT INTO "LichTrinh" ("MaLT", "MaNV", "MaKH", "NgayBD", "NgayKT", "QuangDuong", "ShapeLT") VALUES ('LT002', 'NV05', 'KH003', '2026-11-20', '2026-11-22', 56.89, 'LINESTRING(109.1943 12.2451, 109.1887 12.2468, 109.1916 12.2546, 109.1935 12.2535, 109.1968 12.2423, 109.2145 12.2075, 109.242 12.2183, 109.1943 12.2451, 109.1898 12.2681, 109.218 12.2028, 109.1968 12.2412, 109.1943 12.2451)');
INSERT INTO "LichTrinh" ("MaLT", "MaNV", "MaKH", "NgayBD", "NgayKT", "QuangDuong", "ShapeLT") VALUES ('LT003', 'NV02', 'KH002', '2026-12-15', '2026-12-16', 0.0, NULL);
INSERT INTO "LichTrinh" ("MaLT", "MaNV", "MaKH", "NgayBD", "NgayKT", "QuangDuong", "ShapeLT") VALUES ('LT004', 'NV03', 'KH005', '2025-07-05', '2025-07-07', 39.75, 'LINESTRING(109.1943 12.2451, 109.1921 12.2523, 109.1953 12.2655, 109.1898 12.2681, 109.1972 12.2385, 109.196 12.244, 109.1943 12.2451, 109.205 12.2723, 109.1715 12.2923, 109.1943 12.2451)');
INSERT INTO "LichTrinh" ("MaLT", "MaNV", "MaKH", "NgayBD", "NgayKT", "QuangDuong", "ShapeLT") VALUES ('LT005', 'NV05', 'KH004', '2026-08-12', '2026-08-14', 58.52, 'LINESTRING(109.1943 12.2451, 109.1972 12.2385, 109.2542 12.1792, 109.1943 12.2451, 109.3011 12.1676, 109.1943 12.2451)');
INSERT INTO "LichTrinh" ("MaLT", "MaNV", "MaKH", "NgayBD", "NgayKT", "QuangDuong", "ShapeLT") VALUES ('LT006', 'NV02', 'KH007', '2026-12-08', '2026-12-09', 12.08, 'LINESTRING(109.1943 12.2451, 109.192 12.241, 109.189 12.2408, 109.1921 12.2523, 109.1916 12.2546, 109.1935 12.2535, 109.1965 12.2477, 109.196 12.244, 109.1943 12.2451, 109.1803 12.2508, 109.1943 12.2451)');
INSERT INTO "LichTrinh" ("MaLT", "MaNV", "MaKH", "NgayBD", "NgayKT", "QuangDuong", "ShapeLT") VALUES ('LT007', 'NV06', 'KH006', '2026-04-18', '2026-04-19', 46.81, 'LINESTRING(109.1943 12.2451, 109.1972 12.2385, 109.205 12.2723, 109.196 12.244, 109.1943 12.2451, 109.1953 12.2655, 109.2542 12.1792, 109.1943 12.2451)');

-- ChiTietLichTrinh: 48 rows
INSERT INTO "ChiTietLichTrinh" ("MaDDDV", "MaLT", "ThuTu", "NgayThamQuan", "GioDen", "SoLuongVeDDDV", "MaDVDK", "SoLuongDVDK") VALUES ('DD01', 'LT001', 3, '2026-12-10', '11:50', 2, 'DV09', 1);
INSERT INTO "ChiTietLichTrinh" ("MaDDDV", "MaLT", "ThuTu", "NgayThamQuan", "GioDen", "SoLuongVeDDDV", "MaDVDK", "SoLuongDVDK") VALUES ('DD01', 'LT003', NULL, NULL, NULL, 2, NULL, NULL);
INSERT INTO "ChiTietLichTrinh" ("MaDDDV", "MaLT", "ThuTu", "NgayThamQuan", "GioDen", "SoLuongVeDDDV", "MaDVDK", "SoLuongDVDK") VALUES ('DD01', 'LT004', 2, '2025-07-05', '09:14', 3, NULL, NULL);
INSERT INTO "ChiTietLichTrinh" ("MaDDDV", "MaLT", "ThuTu", "NgayThamQuan", "GioDen", "SoLuongVeDDDV", "MaDVDK", "SoLuongDVDK") VALUES ('DD01', 'LT007', 4, '2026-04-19', '08:14', 2, NULL, NULL);
INSERT INTO "ChiTietLichTrinh" ("MaDDDV", "MaLT", "ThuTu", "NgayThamQuan", "GioDen", "SoLuongVeDDDV", "MaDVDK", "SoLuongDVDK") VALUES ('DD02', 'LT002', 1, '2026-11-20', '08:05', 4, NULL, NULL);
INSERT INTO "ChiTietLichTrinh" ("MaDDDV", "MaLT", "ThuTu", "NgayThamQuan", "GioDen", "SoLuongVeDDDV", "MaDVDK", "SoLuongDVDK") VALUES ('DD02', 'LT003', NULL, NULL, NULL, 2, 'DV17', 2);
INSERT INTO "ChiTietLichTrinh" ("MaDDDV", "MaLT", "ThuTu", "NgayThamQuan", "GioDen", "SoLuongVeDDDV", "MaDVDK", "SoLuongDVDK") VALUES ('DD03', 'LT003', NULL, NULL, NULL, 2, NULL, NULL);
INSERT INTO "ChiTietLichTrinh" ("MaDDDV", "MaLT", "ThuTu", "NgayThamQuan", "GioDen", "SoLuongVeDDDV", "MaDVDK", "SoLuongDVDK") VALUES ('DD03', 'LT006', 8, '2026-12-09', '08:06', 1, NULL, NULL);
INSERT INTO "ChiTietLichTrinh" ("MaDDDV", "MaLT", "ThuTu", "NgayThamQuan", "GioDen", "SoLuongVeDDDV", "MaDVDK", "SoLuongDVDK") VALUES ('DD04', 'LT003', NULL, NULL, NULL, 2, NULL, NULL);
INSERT INTO "ChiTietLichTrinh" ("MaDDDV", "MaLT", "ThuTu", "NgayThamQuan", "GioDen", "SoLuongVeDDDV", "MaDVDK", "SoLuongDVDK") VALUES ('DD04', 'LT006', 6, '2026-12-08', '14:00', 1, NULL, NULL);
INSERT INTO "ChiTietLichTrinh" ("MaDDDV", "MaLT", "ThuTu", "NgayThamQuan", "GioDen", "SoLuongVeDDDV", "MaDVDK", "SoLuongDVDK") VALUES ('DD05', 'LT002', 8, '2026-11-21', '11:19', 4, NULL, NULL);
INSERT INTO "ChiTietLichTrinh" ("MaDDDV", "MaLT", "ThuTu", "NgayThamQuan", "GioDen", "SoLuongVeDDDV", "MaDVDK", "SoLuongDVDK") VALUES ('DD06', 'LT001', 7, '2026-12-11', '08:17', 2, NULL, NULL);
INSERT INTO "ChiTietLichTrinh" ("MaDDDV", "MaLT", "ThuTu", "NgayThamQuan", "GioDen", "SoLuongVeDDDV", "MaDVDK", "SoLuongDVDK") VALUES ('DD06', 'LT002', 5, '2026-11-20', '15:04', 4, NULL, NULL);
INSERT INTO "ChiTietLichTrinh" ("MaDDDV", "MaLT", "ThuTu", "NgayThamQuan", "GioDen", "SoLuongVeDDDV", "MaDVDK", "SoLuongDVDK") VALUES ('DD07', 'LT001', 10, '2026-12-12', '08:42', 2, 'DV04', 1);
INSERT INTO "ChiTietLichTrinh" ("MaDDDV", "MaLT", "ThuTu", "NgayThamQuan", "GioDen", "SoLuongVeDDDV", "MaDVDK", "SoLuongDVDK") VALUES ('DD07', 'LT005', 3, '2026-08-13', '08:42', 2, 'DV04', 1);
INSERT INTO "ChiTietLichTrinh" ("MaDDDV", "MaLT", "ThuTu", "NgayThamQuan", "GioDen", "SoLuongVeDDDV", "MaDVDK", "SoLuongDVDK") VALUES ('DD08', 'LT005', 2, '2026-08-12', '12:30', 2, NULL, NULL);
INSERT INTO "ChiTietLichTrinh" ("MaDDDV", "MaLT", "ThuTu", "NgayThamQuan", "GioDen", "SoLuongVeDDDV", "MaDVDK", "SoLuongDVDK") VALUES ('DD08', 'LT007', 5, '2026-04-19', '10:24', 2, NULL, NULL);
INSERT INTO "ChiTietLichTrinh" ("MaDDDV", "MaLT", "ThuTu", "NgayThamQuan", "GioDen", "SoLuongVeDDDV", "MaDVDK", "SoLuongDVDK") VALUES ('DD09', 'LT004', 4, '2025-07-05', '13:36', 3, NULL, NULL);
INSERT INTO "ChiTietLichTrinh" ("MaDDDV", "MaLT", "ThuTu", "NgayThamQuan", "GioDen", "SoLuongVeDDDV", "MaDVDK", "SoLuongDVDK") VALUES ('DD09', 'LT005', 1, '2026-08-12', '08:05', 2, NULL, NULL);
INSERT INTO "ChiTietLichTrinh" ("MaDDDV", "MaLT", "ThuTu", "NgayThamQuan", "GioDen", "SoLuongVeDDDV", "MaDVDK", "SoLuongDVDK") VALUES ('DD09', 'LT007', 1, '2026-04-18', '08:05', 2, NULL, NULL);
INSERT INTO "ChiTietLichTrinh" ("MaDDDV", "MaLT", "ThuTu", "NgayThamQuan", "GioDen", "SoLuongVeDDDV", "MaDVDK", "SoLuongDVDK") VALUES ('DD10', 'LT001', 4, '2026-12-10', '13:25', 2, NULL, NULL);
INSERT INTO "ChiTietLichTrinh" ("MaDDDV", "MaLT", "ThuTu", "NgayThamQuan", "GioDen", "SoLuongVeDDDV", "MaDVDK", "SoLuongDVDK") VALUES ('DD10', 'LT004', 6, '2025-07-06', '08:14', 3, NULL, NULL);
INSERT INTO "ChiTietLichTrinh" ("MaDDDV", "MaLT", "ThuTu", "NgayThamQuan", "GioDen", "SoLuongVeDDDV", "MaDVDK", "SoLuongDVDK") VALUES ('DD10', 'LT007', 2, '2026-04-18', '12:19', 2, NULL, NULL);
INSERT INTO "ChiTietLichTrinh" ("MaDDDV", "MaLT", "ThuTu", "NgayThamQuan", "GioDen", "SoLuongVeDDDV", "MaDVDK", "SoLuongDVDK") VALUES ('DD12', 'LT001', 8, '2026-12-11', '10:00', 2, 'DV13', 1);
INSERT INTO "ChiTietLichTrinh" ("MaDDDV", "MaLT", "ThuTu", "NgayThamQuan", "GioDen", "SoLuongVeDDDV", "MaDVDK", "SoLuongDVDK") VALUES ('DD12', 'LT002', 6, '2026-11-20', '16:47', 4, 'DV05', 4);
INSERT INTO "ChiTietLichTrinh" ("MaDDDV", "MaLT", "ThuTu", "NgayThamQuan", "GioDen", "SoLuongVeDDDV", "MaDVDK", "SoLuongDVDK") VALUES ('DD13', 'LT001', 5, '2026-12-10', '17:37', 2, 'DV02', 2);
INSERT INTO "ChiTietLichTrinh" ("MaDDDV", "MaLT", "ThuTu", "NgayThamQuan", "GioDen", "SoLuongVeDDDV", "MaDVDK", "SoLuongDVDK") VALUES ('DD13', 'LT004', 5, '2025-07-05', '17:41', 3, 'DV01', 1);
INSERT INTO "ChiTietLichTrinh" ("MaDDDV", "MaLT", "ThuTu", "NgayThamQuan", "GioDen", "SoLuongVeDDDV", "MaDVDK", "SoLuongDVDK") VALUES ('DD13', 'LT006', 7, '2026-12-08', '17:00', 1, NULL, NULL);
INSERT INTO "ChiTietLichTrinh" ("MaDDDV", "MaLT", "ThuTu", "NgayThamQuan", "GioDen", "SoLuongVeDDDV", "MaDVDK", "SoLuongDVDK") VALUES ('DD13', 'LT007', 3, '2026-04-18', '17:00', 2, 'DV03', 1);
INSERT INTO "ChiTietLichTrinh" ("MaDDDV", "MaLT", "ThuTu", "NgayThamQuan", "GioDen", "SoLuongVeDDDV", "MaDVDK", "SoLuongDVDK") VALUES ('DD14', 'LT002', 2, '2026-11-20', '09:40', 4, NULL, NULL);
INSERT INTO "ChiTietLichTrinh" ("MaDDDV", "MaLT", "ThuTu", "NgayThamQuan", "GioDen", "SoLuongVeDDDV", "MaDVDK", "SoLuongDVDK") VALUES ('DD14', 'LT006', 4, '2026-12-08', '11:20', 1, NULL, NULL);
INSERT INTO "ChiTietLichTrinh" ("MaDDDV", "MaLT", "ThuTu", "NgayThamQuan", "GioDen", "SoLuongVeDDDV", "MaDVDK", "SoLuongDVDK") VALUES ('DD15', 'LT001', 1, '2026-12-10', '08:05', 2, NULL, NULL);
INSERT INTO "ChiTietLichTrinh" ("MaDDDV", "MaLT", "ThuTu", "NgayThamQuan", "GioDen", "SoLuongVeDDDV", "MaDVDK", "SoLuongDVDK") VALUES ('DD15', 'LT002', 4, '2026-11-20', '12:21', 4, NULL, NULL);
INSERT INTO "ChiTietLichTrinh" ("MaDDDV", "MaLT", "ThuTu", "NgayThamQuan", "GioDen", "SoLuongVeDDDV", "MaDVDK", "SoLuongDVDK") VALUES ('DD16', 'LT002', 9, '2026-11-21', '17:00', 4, NULL, NULL);
INSERT INTO "ChiTietLichTrinh" ("MaDDDV", "MaLT", "ThuTu", "NgayThamQuan", "GioDen", "SoLuongVeDDDV", "MaDVDK", "SoLuongDVDK") VALUES ('DD18', 'LT001', 9, '2026-12-11', '13:23', 2, 'DV15', 1);
INSERT INTO "ChiTietLichTrinh" ("MaDDDV", "MaLT", "ThuTu", "NgayThamQuan", "GioDen", "SoLuongVeDDDV", "MaDVDK", "SoLuongDVDK") VALUES ('DD18', 'LT004', 7, '2025-07-06', '12:33', 3, NULL, NULL);
INSERT INTO "ChiTietLichTrinh" ("MaDDDV", "MaLT", "ThuTu", "NgayThamQuan", "GioDen", "SoLuongVeDDDV", "MaDVDK", "SoLuongDVDK") VALUES ('DD19', 'LT002', 7, '2026-11-21', '08:16', 4, 'DV14', 2);
INSERT INTO "ChiTietLichTrinh" ("MaDDDV", "MaLT", "ThuTu", "NgayThamQuan", "GioDen", "SoLuongVeDDDV", "MaDVDK", "SoLuongDVDK") VALUES ('DD19', 'LT004', 3, '2025-07-05', '10:49', 3, NULL, NULL);
INSERT INTO "ChiTietLichTrinh" ("MaDDDV", "MaLT", "ThuTu", "NgayThamQuan", "GioDen", "SoLuongVeDDDV", "MaDVDK", "SoLuongDVDK") VALUES ('DD21', 'LT001', 2, '2026-12-10', '10:41', 2, NULL, NULL);
INSERT INTO "ChiTietLichTrinh" ("MaDDDV", "MaLT", "ThuTu", "NgayThamQuan", "GioDen", "SoLuongVeDDDV", "MaDVDK", "SoLuongDVDK") VALUES ('DD21', 'LT004', 1, '2025-07-05', '08:05', 3, NULL, NULL);
INSERT INTO "ChiTietLichTrinh" ("MaDDDV", "MaLT", "ThuTu", "NgayThamQuan", "GioDen", "SoLuongVeDDDV", "MaDVDK", "SoLuongDVDK") VALUES ('DD21', 'LT006', 3, '2026-12-08', '10:15', 1, 'DV06', 1);
INSERT INTO "ChiTietLichTrinh" ("MaDDDV", "MaLT", "ThuTu", "NgayThamQuan", "GioDen", "SoLuongVeDDDV", "MaDVDK", "SoLuongDVDK") VALUES ('DD22', 'LT003', NULL, NULL, NULL, 2, NULL, NULL);
INSERT INTO "ChiTietLichTrinh" ("MaDDDV", "MaLT", "ThuTu", "NgayThamQuan", "GioDen", "SoLuongVeDDDV", "MaDVDK", "SoLuongDVDK") VALUES ('DD22', 'LT006', 2, '2026-12-08', '09:10', 1, NULL, NULL);
INSERT INTO "ChiTietLichTrinh" ("MaDDDV", "MaLT", "ThuTu", "NgayThamQuan", "GioDen", "SoLuongVeDDDV", "MaDVDK", "SoLuongDVDK") VALUES ('DD23', 'LT001', 6, '2026-12-10', '19:20', 2, NULL, NULL);
INSERT INTO "ChiTietLichTrinh" ("MaDDDV", "MaLT", "ThuTu", "NgayThamQuan", "GioDen", "SoLuongVeDDDV", "MaDVDK", "SoLuongDVDK") VALUES ('DD24', 'LT003', NULL, NULL, NULL, 2, NULL, NULL);
INSERT INTO "ChiTietLichTrinh" ("MaDDDV", "MaLT", "ThuTu", "NgayThamQuan", "GioDen", "SoLuongVeDDDV", "MaDVDK", "SoLuongDVDK") VALUES ('DD24', 'LT006', 1, '2026-12-08', '08:05', 1, NULL, NULL);
INSERT INTO "ChiTietLichTrinh" ("MaDDDV", "MaLT", "ThuTu", "NgayThamQuan", "GioDen", "SoLuongVeDDDV", "MaDVDK", "SoLuongDVDK") VALUES ('DD25', 'LT002', 3, '2026-11-20', '11:15', 4, 'DV11', 2);
INSERT INTO "ChiTietLichTrinh" ("MaDDDV", "MaLT", "ThuTu", "NgayThamQuan", "GioDen", "SoLuongVeDDDV", "MaDVDK", "SoLuongDVDK") VALUES ('DD25', 'LT006', 5, '2026-12-08', '12:55', 1, NULL, NULL);
