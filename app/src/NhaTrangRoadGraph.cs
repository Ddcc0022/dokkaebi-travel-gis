using System;
using System.Collections.Generic;
using System.Globalization;
using System.Text;

namespace DokkaebiApp
{
    public sealed class RoadSubLeg
    {
        public string Mode; // road | sea | cable
        public string StreetSummary;
        public double DistKm;
        public int Minutes;
        public List<double[]> Points;
        public List<string> Steps;
    }

    public sealed class RoadRouteResult
    {
        public double TotalKm;
        public int TotalMinutes;
        public string StreetSummary;
        public List<RoadSubLeg> SubLegs = new List<RoadSubLeg>();
        public List<string> Steps = new List<string>();
        public List<double[]> AllPoints = new List<double[]>();
    }

    public static class NhaTrangRoadGraph
    {
        private struct RNode
        {
            public string Id, Name;
            public double Lat, Lng;
            public bool IsIsland;
        }

        private struct REdge
        {
            public int U, V;
            public string Kind, Street;
            public double Km;
            public double[,] Pts;
        }

        private static readonly RNode[] Nodes = new RNode[]
        {
            new RNode { Id = "PORT_VIN", Name = "Ga Cáp treo Vinpearl (Cầu Đá)", Lat = 12.2016, Lng = 109.2159, IsIsland = false },
            new RNode { Id = "BAODAI", Name = "Khu biệt thự Bảo Đại (Cầu Đá)", Lat = 12.2028, Lng = 109.2178, IsIsland = false },
            new RNode { Id = "PORT_CAUDA", Name = "Cảng Du lịch Cầu Đá", Lat = 12.2066, Lng = 109.2155, IsIsland = false },
            new RNode { Id = "TP_HAIDUONG", Name = "Viện Hải dương học (Cầu Đá)", Lat = 12.2075, Lng = 109.2144, IsIsland = false },
            new RNode { Id = "TP_HAISAN", Name = "Đầu đường Cầu Đá - Trần Phú", Lat = 12.2102, Lng = 109.2118, IsIsland = false },
            new RNode { Id = "TP_ANVIEN", Name = "Trần Phú - An Viên / Phước Long", Lat = 12.216, Lng = 109.2055, IsIsland = false },
            new RNode { Id = "TP_SAIL", Name = "Trần Phú - Hoàng Diệu (Sailing Club)", Lat = 12.2335, Lng = 109.1988, IsIsland = false },
            new RNode { Id = "TP_NTMK", Name = "Trần Phú - Nguyễn Thị Minh Khai", Lat = 12.2386, Lng = 109.1972, IsIsland = false },
            new RNode { Id = "TP_QT24", Name = "Quảng trường 2/4 (Trần Phú)", Lat = 12.2422, Lng = 109.1967, IsIsland = false },
            new RNode { Id = "TP_LTT", Name = "Trần Phú - Lê Thánh Tôn", Lat = 12.2435, Lng = 109.1962, IsIsland = false },
            new RNode { Id = "TP_SHER", Name = "Trần Phú - Pasteur (Sheraton)", Lat = 12.2448, Lng = 109.1959, IsIsland = false },
            new RNode { Id = "TP_YERSIN", Name = "Trần Phú - Yersin (Bảo tàng Yersin)", Lat = 12.248, Lng = 109.1963, IsIsland = false },
            new RNode { Id = "TP_CAUTR", Name = "Đầu nam Cầu Trần Phú", Lat = 12.2562, Lng = 109.1958, IsIsland = false },
            new RNode { Id = "CAU_TP_BAC", Name = "Đầu bắc Cầu Trần Phú (Cù Lao - Xóm Cồn)", Lat = 12.262, Lng = 109.1992, IsIsland = false },
            new RNode { Id = "PVD_HC", Name = "Phạm Văn Đồng - Nguyễn Đình Chiểu (Hòn Chồng)", Lat = 12.272, Lng = 109.2044, IsIsland = false },
            new RNode { Id = "PVD_BAITIEN", Name = "Đường Phạm Văn Đồng (Bãi Tiên)", Lat = 12.2994, Lng = 109.2116, IsIsland = false },
            new RNode { Id = "DOCLET_VL", Name = "Quốc lộ 1A (Vĩnh Lương)", Lat = 12.3418, Lng = 109.2145, IsIsland = false },
            new RNode { Id = "HV_GAL", Name = "Hùng Vương - Nguyễn Thị Minh Khai", Lat = 12.2392, Lng = 109.1945, IsIsland = false },
            new RNode { Id = "THT_VP", Name = "Tô Hiến Thành - Nguyễn Thị Minh Khai", Lat = 12.2405, Lng = 109.1925, IsIsland = false },
            new RNode { Id = "NGT_BS", Name = "Ngô Gia Tự - Hồng Bàng", Lat = 12.2408, Lng = 109.1892, IsIsland = false },
            new RNode { Id = "LTT_CHODAM", Name = "Lê Thánh Tôn - Hùng Vương", Lat = 12.2442, Lng = 109.1932, IsIsland = false },
            new RNode { Id = "TN_NTMK", Name = "Ngã 6 Nhà thờ Núi (Thái Nguyên - Lê Thánh Tôn)", Lat = 12.2468, Lng = 109.1889, IsIsland = false },
            new RNode { Id = "LO_QT", Name = "Quang Trung - Lãn Ông (Chợ Đầm Nam)", Lat = 12.2522, Lng = 109.1922, IsIsland = false },
            new RNode { Id = "PBC_DAM", Name = "Phan Bội Châu - Chợ Đầm", Lat = 12.2545, Lng = 109.1917, IsIsland = false },
            new RNode { Id = "NBK_LAC", Name = "Nguyễn Bỉnh Khiêm - Lê Lợi", Lat = 12.2535, Lng = 109.1936, IsIsland = false },
            new RNode { Id = "LONGSON", Name = "Đường 23/10 (Chùa Long Sơn)", Lat = 12.2506, Lng = 109.1806, IsIsland = false },
            new RNode { Id = "NGH_2310", Name = "Nút giao Ngọc Hội (Đường 23/10)", Lat = 12.2545, Lng = 109.1665, IsIsland = false },
            new RNode { Id = "MALI_24", Name = "Đầu nam Cầu Xóm Bóng - Hai Tháng Tư", Lat = 12.2602, Lng = 109.1924, IsIsland = false },
            new RNode { Id = "PONAGAR", Name = "Hai Tháng Tư - Tháp Bà Ponagar", Lat = 12.2654, Lng = 109.1951, IsIsland = false },
            new RNode { Id = "ND_TAMBUN", Name = "Ngô Đến - Suối khoáng nóng Tháp Bà", Lat = 12.2681, Lng = 109.1899, IsIsland = false },
            new RNode { Id = "IRESORT", Name = "Đường Xuân Ngọc - I-Resort Vĩnh Ngọc", Lat = 12.2921, Lng = 109.1715, IsIsland = false },
            new RNode { Id = "CAU_VINHNGOC", Name = "Lương Định Của - Vĩnh Ngọc", Lat = 12.275, Lng = 109.1715, IsIsland = false },
            new RNode { Id = "ISL_HONTAM", Name = "Đảo Hòn Tằm (Vịnh Nha Trang)", Lat = 12.1792, Lng = 109.2542, IsIsland = true },
            new RNode { Id = "ISL_HONMUN", Name = "Đảo Hòn Mun (Vịnh Nha Trang)", Lat = 12.1676, Lng = 109.3011, IsIsland = true },
            new RNode { Id = "ISL_HONTRE", Name = "VinWonders Nha Trang (Đảo Hòn Tre)", Lat = 12.2183, Lng = 109.242, IsIsland = true },
        };

        private static readonly REdge[] Edges = new REdge[]
        {
            new REdge { U = 0, V = 1, Kind = "road", Street = "Đường Cầu Đá", Km = 0.3, Pts = new double[,] { { 12.2016, 109.2159 }, { 12.20141, 109.21618 }, { 12.20165, 109.21685 }, { 12.20206, 109.21677 }, { 12.2028, 109.2178 } } },
            new REdge { U = 1, V = 2, Kind = "road", Street = "Đường Cầu Đá", Km = 1.467, Pts = new double[,] { { 12.2028, 109.2178 }, { 12.20206, 109.21677 }, { 12.20165, 109.21685 }, { 12.20107, 109.21559 }, { 12.2002, 109.21474 }, { 12.20144, 109.21356 }, { 12.20215, 109.21377 }, { 12.20242, 109.21439 }, { 12.20377, 109.21562 }, { 12.2051, 109.21531 }, { 12.20532, 109.21489 }, { 12.20685, 109.21483 }, { 12.2066, 109.2155 } } },
            new REdge { U = 2, V = 3, Kind = "road", Street = "Đường Cầu Đá", Km = 0.192, Pts = new double[,] { { 12.2066, 109.2155 }, { 12.20685, 109.21483 }, { 12.20723, 109.21484 }, { 12.20724, 109.21445 }, { 12.2075, 109.2144 } } },
            new REdge { U = 3, V = 4, Kind = "road", Street = "Đường Trần Phú", Km = 0.886, Pts = new double[,] { { 12.2075, 109.2144 }, { 12.20724, 109.21445 }, { 12.20723, 109.21484 }, { 12.20685, 109.21483 }, { 12.20702, 109.2143 }, { 12.20797, 109.21389 }, { 12.21131, 109.21321 }, { 12.21145, 109.21304 }, { 12.2102, 109.2118 } } },
            new REdge { U = 4, V = 5, Kind = "road", Street = "Đường Trần Phú", Km = 1.16, Pts = new double[,] { { 12.2102, 109.2118 }, { 12.21145, 109.21304 }, { 12.2132, 109.21077 }, { 12.216, 109.2055 } } },
            new REdge { U = 5, V = 6, Kind = "road", Street = "Đường Trần Phú", Km = 2.298, Pts = new double[,] { { 12.216, 109.2055 }, { 12.21705, 109.20697 }, { 12.22027, 109.20378 }, { 12.22381, 109.20173 }, { 12.22981, 109.19881 }, { 12.2335, 109.1988 } } },
            new REdge { U = 6, V = 7, Kind = "road", Street = "Đường Trần Phú", Km = 0.593, Pts = new double[,] { { 12.2335, 109.1988 }, { 12.2386, 109.1972 } } },
            new REdge { U = 7, V = 8, Kind = "road", Street = "Đường Trần Phú", Km = 0.404, Pts = new double[,] { { 12.2386, 109.1972 }, { 12.2422, 109.1967 } } },
            new REdge { U = 8, V = 9, Kind = "road", Street = "Đường Trần Phú", Km = 0.463, Pts = new double[,] { { 12.2422, 109.1967 }, { 12.24097, 109.19643 }, { 12.24364, 109.19639 }, { 12.2435, 109.1962 } } },
            new REdge { U = 9, V = 10, Kind = "road", Street = "Đường Trần Phú", Km = 0.259, Pts = new double[,] { { 12.2435, 109.1962 }, { 12.24521, 109.19637 }, { 12.2448, 109.1959 } } },
            new REdge { U = 10, V = 11, Kind = "road", Street = "Đường Trần Phú", Km = 0.379, Pts = new double[,] { { 12.2448, 109.1959 }, { 12.24521, 109.19637 }, { 12.248, 109.1963 } } },
            new REdge { U = 11, V = 12, Kind = "road", Street = "Đường Trần Phú", Km = 1.176, Pts = new double[,] { { 12.248, 109.1963 }, { 12.25354, 109.19652 }, { 12.25676, 109.19743 }, { 12.2562, 109.1958 } } },
            new REdge { U = 12, V = 13, Kind = "road", Street = "Cầu Trần Phú", Km = 0.801, Pts = new double[,] { { 12.2562, 109.1958 }, { 12.25676, 109.19743 }, { 12.262, 109.1992 } } },
            new REdge { U = 13, V = 14, Kind = "road", Street = "Đường Phạm Văn Đồng", Km = 1.968, Pts = new double[,] { { 12.262, 109.1992 }, { 12.26469, 109.20015 }, { 12.26619, 109.20136 }, { 12.26662, 109.20427 }, { 12.26835, 109.20565 }, { 12.26904, 109.2058 }, { 12.26983, 109.20562 }, { 12.2733, 109.20301 }, { 12.27189, 109.2042 }, { 12.272, 109.2044 } } },
            new REdge { U = 14, V = 15, Kind = "road", Street = "Đường Phạm Văn Đồng", Km = 3.558, Pts = new double[,] { { 12.272, 109.2044 }, { 12.27189, 109.2042 }, { 12.2739, 109.20265 }, { 12.27498, 109.20216 }, { 12.27656, 109.20212 }, { 12.27857, 109.20288 }, { 12.28032, 109.20265 }, { 12.28142, 109.20275 }, { 12.28632, 109.20471 }, { 12.29137, 109.20733 }, { 12.29231, 109.20848 }, { 12.29327, 109.21105 }, { 12.29483, 109.21116 }, { 12.29552, 109.21152 }, { 12.29628, 109.21105 }, { 12.2974, 109.21108 }, { 12.2994, 109.2116 } } },
            new REdge { U = 15, V = 16, Kind = "road", Street = "Đường Phạm Văn Đồng - QL1A", Km = 10.646, Pts = new double[,] { { 12.2994, 109.2116 }, { 12.29909, 109.21144 }, { 12.29891, 109.21201 }, { 12.29869, 109.2158 }, { 12.29707, 109.21594 }, { 12.29736, 109.21681 }, { 12.29735, 109.21864 }, { 12.29507, 109.22363 }, { 12.29496, 109.22436 }, { 12.29533, 109.22603 }, { 12.29481, 109.22741 }, { 12.29488, 109.22853 }, { 12.29442, 109.22975 }, { 12.2952, 109.23178 }, { 12.29516, 109.23268 }, { 12.29576, 109.23397 }, { 12.3009, 109.23161 }, { 12.30453, 109.2357 }, { 12.30514, 109.23589 }, { 12.30563, 109.23571 }, { 12.30752, 109.23377 }, { 12.30903, 109.23334 }, { 12.31032, 109.23195 }, { 12.31128, 109.23027 }, { 12.31107, 109.22926 }, { 12.31128, 109.22882 }, { 12.31237, 109.22825 }, { 12.31364, 109.22797 }, { 12.31443, 109.22737 }, { 12.31564, 109.2248 }, { 12.31534, 109.22295 }, { 12.31549, 109.22252 }, { 12.3177, 109.22132 }, { 12.31958, 109.22106 }, { 12.32047, 109.22059 }, { 12.32059, 109.21974 }, { 12.31889, 109.21801 }, { 12.31888, 109.21756 }, { 12.31946, 109.21639 }, { 12.31906, 109.21509 }, { 12.32069, 109.21015 }, { 12.32141, 109.20906 }, { 12.32283, 109.20828 }, { 12.32497, 109.20813 }, { 12.3268, 109.20821 }, { 12.32968, 109.20905 }, { 12.33066, 109.20893 }, { 12.33146, 109.20841 }, { 12.3418, 109.2145 } } },
            new REdge { U = 7, V = 17, Kind = "road", Street = "Đường Nguyễn Thị Minh Khai", Km = 0.862, Pts = new double[,] { { 12.2386, 109.1972 }, { 12.24111, 109.19647 }, { 12.23874, 109.1967 }, { 12.23862, 109.19514 }, { 12.23929, 109.19506 }, { 12.2392, 109.1945 } } },
            new REdge { U = 17, V = 18, Kind = "road", Street = "Đường Nguyễn Thị Minh Khai", Km = 0.498, Pts = new double[,] { { 12.2392, 109.1945 }, { 12.23857, 109.19461 }, { 12.23849, 109.19359 }, { 12.23995, 109.19348 }, { 12.23989, 109.19274 }, { 12.2405, 109.1925 } } },
            new REdge { U = 18, V = 19, Kind = "road", Street = "Tô Hiến Thành - Ngô Gia Tự", Km = 0.569, Pts = new double[,] { { 12.2405, 109.1925 }, { 12.23989, 109.19274 }, { 12.23987, 109.19211 }, { 12.24027, 109.19165 }, { 12.23945, 109.19092 }, { 12.2408, 109.1892 } } },
            new REdge { U = 9, V = 20, Kind = "road", Street = "Đường Lê Thánh Tôn", Km = 0.785, Pts = new double[,] { { 12.2435, 109.1962 }, { 12.24364, 109.19639 }, { 12.24602, 109.19636 }, { 12.24566, 109.19393 }, { 12.24433, 109.19392 }, { 12.2442, 109.1932 } } },
            new REdge { U = 20, V = 17, Kind = "road", Street = "Đường Hùng Vương", Km = 0.744, Pts = new double[,] { { 12.2442, 109.1932 }, { 12.24433, 109.19392 }, { 12.24303, 109.19392 }, { 12.24242, 109.19469 }, { 12.23929, 109.19506 }, { 12.2392, 109.1945 } } },
            new REdge { U = 20, V = 18, Kind = "road", Street = "Đường Tô Hiến Thành", Km = 0.913, Pts = new double[,] { { 12.2442, 109.1932 }, { 12.24433, 109.19392 }, { 12.24303, 109.19392 }, { 12.24371, 109.19312 }, { 12.23995, 109.19348 }, { 12.23989, 109.19274 }, { 12.2405, 109.1925 } } },
            new REdge { U = 20, V = 21, Kind = "road", Street = "Đường Lê Thánh Tôn", Km = 1.085, Pts = new double[,] { { 12.2442, 109.1932 }, { 12.24433, 109.19392 }, { 12.24303, 109.19392 }, { 12.24427, 109.19245 }, { 12.24524, 109.19219 }, { 12.24501, 109.19171 }, { 12.24515, 109.1913 }, { 12.24673, 109.18965 }, { 12.24743, 109.18926 }, { 12.24733, 109.18896 }, { 12.2468, 109.1889 } } },
            new REdge { U = 19, V = 21, Kind = "road", Street = "Đường Hồng Bàng - Thái Nguyên", Km = 0.855, Pts = new double[,] { { 12.2408, 109.1892 }, { 12.24321, 109.18664 }, { 12.2468, 109.1889 } } },
            new REdge { U = 21, V = 25, Kind = "road", Street = "Đường Thái Nguyên - 23 Tháng 10", Km = 1.099, Pts = new double[,] { { 12.2468, 109.1889 }, { 12.24722, 109.18892 }, { 12.2475, 109.18818 }, { 12.24929, 109.18273 }, { 12.24948, 109.18157 }, { 12.24956, 109.18187 }, { 12.2506, 109.1806 } } },
            new REdge { U = 25, V = 26, Kind = "road", Street = "Đường 23 Tháng 10", Km = 2.417, Pts = new double[,] { { 12.2506, 109.1806 }, { 12.24956, 109.18187 }, { 12.2507, 109.17807 }, { 12.25354, 109.17358 }, { 12.25405, 109.17151 }, { 12.25449, 109.17092 }, { 12.25435, 109.17037 }, { 12.25495, 109.16837 }, { 12.25523, 109.1655 }, { 12.25382, 109.16554 }, { 12.25382, 109.16616 }, { 12.2545, 109.1665 } } },
            new REdge { U = 21, V = 22, Kind = "road", Street = "Đường Quang Trung", Km = 0.811, Pts = new double[,] { { 12.2468, 109.1889 }, { 12.24733, 109.18896 }, { 12.24741, 109.1893 }, { 12.24961, 109.19066 }, { 12.25147, 109.19034 }, { 12.2522, 109.1922 } } },
            new REdge { U = 22, V = 23, Kind = "road", Street = "Đường Phan Bội Châu", Km = 0.358, Pts = new double[,] { { 12.2522, 109.1922 }, { 12.2527, 109.19184 }, { 12.25355, 109.19261 }, { 12.25452, 109.19209 }, { 12.2545, 109.1917 } } },
            new REdge { U = 22, V = 24, Kind = "road", Street = "Lãn Ông - Nguyễn Bỉnh Khiêm", Km = 0.21, Pts = new double[,] { { 12.2522, 109.1922 }, { 12.2535, 109.1936 } } },
            new REdge { U = 24, V = 11, Kind = "road", Street = "Đường Pasteur - Nguyễn Bỉnh Khiêm", Km = 1.025, Pts = new double[,] { { 12.2535, 109.1936 }, { 12.25361, 109.19454 }, { 12.25177, 109.19529 }, { 12.24945, 109.19479 }, { 12.24759, 109.19473 }, { 12.24754, 109.19638 }, { 12.248, 109.1963 } } },
            new REdge { U = 24, V = 12, Kind = "road", Street = "Đường Trần Phú", Km = 0.631, Pts = new double[,] { { 12.2535, 109.1936 }, { 12.25356, 109.1944 }, { 12.25439, 109.19538 }, { 12.25675, 109.19473 }, { 12.2562, 109.1958 } } },
            new REdge { U = 23, V = 27, Kind = "road", Street = "Đường Hai Tháng Tư", Km = 1.555, Pts = new double[,] { { 12.2545, 109.1917 }, { 12.25452, 109.19209 }, { 12.254, 109.19236 }, { 12.25395, 109.19153 }, { 12.25436, 109.191 }, { 12.25387, 109.18959 }, { 12.25698, 109.18856 }, { 12.25896, 109.18911 }, { 12.2605, 109.19 }, { 12.26006, 109.19154 }, { 12.25977, 109.19161 }, { 12.25968, 109.19219 }, { 12.2602, 109.1924 } } },
            new REdge { U = 27, V = 28, Kind = "road", Street = "Cầu Xóm Bóng - Hai Tháng Tư", Km = 1.448, Pts = new double[,] { { 12.2602, 109.1924 }, { 12.25968, 109.19219 }, { 12.25977, 109.19161 }, { 12.26006, 109.19154 }, { 12.2605, 109.19 }, { 12.26121, 109.19094 }, { 12.26172, 109.19435 }, { 12.26205, 109.19515 }, { 12.26541, 109.19624 }, { 12.2654, 109.1951 } } },
            new REdge { U = 13, V = 28, Kind = "road", Street = "Đường Tháp Bà (Xóm Cồn)", Km = 2.418, Pts = new double[,] { { 12.262, 109.1992 }, { 12.25824, 109.19807 }, { 12.26461, 109.20022 }, { 12.26533, 109.20074 }, { 12.26597, 109.20163 }, { 12.26624, 109.20158 }, { 12.2681, 109.19681 }, { 12.26541, 109.19624 }, { 12.2654, 109.1951 } } },
            new REdge { U = 28, V = 14, Kind = "road", Street = "Đường Tháp Bà - Phạm Văn Đồng", Km = 1.937, Pts = new double[,] { { 12.2654, 109.1951 }, { 12.26541, 109.19624 }, { 12.2681, 109.19681 }, { 12.27035, 109.19794 }, { 12.26974, 109.19936 }, { 12.26876, 109.20056 }, { 12.2701, 109.20256 }, { 12.27112, 109.20566 }, { 12.27163, 109.20594 }, { 12.27206, 109.20576 }, { 12.27181, 109.20494 }, { 12.272, 109.2044 } } },
            new REdge { U = 28, V = 29, Kind = "road", Street = "Đường Hai Tháng Tư - Ngô Đến", Km = 1.151, Pts = new double[,] { { 12.2654, 109.1951 }, { 12.26541, 109.19624 }, { 12.26623, 109.19641 }, { 12.26669, 109.19615 }, { 12.2666, 109.19525 }, { 12.26763, 109.19435 }, { 12.26933, 109.19353 }, { 12.2681, 109.1899 } } },
            new REdge { U = 28, V = 30, Kind = "road", Street = "Đường Hai Tháng Tư - Xuân Ngọc", Km = 5.509, Pts = new double[,] { { 12.2654, 109.1951 }, { 12.26541, 109.19624 }, { 12.2681, 109.19681 }, { 12.27044, 109.19797 }, { 12.27474, 109.198 }, { 12.27605, 109.19739 }, { 12.28813, 109.18975 }, { 12.28833, 109.18738 }, { 12.2877, 109.18518 }, { 12.28584, 109.18299 }, { 12.28576, 109.17897 }, { 12.28615, 109.17829 }, { 12.28622, 109.17706 }, { 12.28672, 109.1753 }, { 12.28895, 109.1731 }, { 12.28966, 109.17332 }, { 12.29088, 109.17249 }, { 12.29048, 109.17142 }, { 12.2921, 109.1715 } } },
            new REdge { U = 29, V = 30, Kind = "road", Street = "Đường Ngô Đến - Xuân Ngọc", Km = 6.154, Pts = new double[,] { { 12.2681, 109.1899 }, { 12.26933, 109.19353 }, { 12.26763, 109.19435 }, { 12.2666, 109.19525 }, { 12.26668, 109.19651 }, { 12.2681, 109.19681 }, { 12.27063, 109.19801 }, { 12.27428, 109.19805 }, { 12.27554, 109.1977 }, { 12.28813, 109.18975 }, { 12.28833, 109.18738 }, { 12.2877, 109.18518 }, { 12.28584, 109.18299 }, { 12.28576, 109.17897 }, { 12.28615, 109.17829 }, { 12.28622, 109.17706 }, { 12.28672, 109.1753 }, { 12.28895, 109.1731 }, { 12.28966, 109.17332 }, { 12.29088, 109.17249 }, { 12.29048, 109.17142 }, { 12.2921, 109.1715 } } },
            new REdge { U = 25, V = 31, Kind = "road", Street = "Đường Hương Lộ Ngọc Hiệp - Lương Định Của", Km = 7.658, Pts = new double[,] { { 12.2506, 109.1806 }, { 12.24956, 109.18187 }, { 12.24954, 109.18231 }, { 12.25019, 109.1844 }, { 12.25055, 109.18471 }, { 12.25046, 109.18508 }, { 12.25217, 109.19013 }, { 12.25657, 109.18857 }, { 12.25877, 109.18904 }, { 12.26034, 109.18985 }, { 12.261, 109.19046 }, { 12.26174, 109.19444 }, { 12.26213, 109.19522 }, { 12.26511, 109.1962 }, { 12.2681, 109.19681 }, { 12.27063, 109.19801 }, { 12.27507, 109.1979 }, { 12.27952, 109.1952 }, { 12.27929, 109.19213 }, { 12.28003, 109.18884 }, { 12.27889, 109.18511 }, { 12.27915, 109.18123 }, { 12.27864, 109.18078 }, { 12.27933, 109.1799 }, { 12.2797, 109.17765 }, { 12.27642, 109.17437 }, { 12.275, 109.1715 } } },
            new REdge { U = 26, V = 31, Kind = "road", Street = "Đường Vành đai Ngọc Hội - Vĩnh Ngọc", Km = 9.712, Pts = new double[,] { { 12.2545, 109.1665 }, { 12.25382, 109.16616 }, { 12.25382, 109.16554 }, { 12.25523, 109.1655 }, { 12.25495, 109.16837 }, { 12.25435, 109.17037 }, { 12.25446, 109.17103 }, { 12.25405, 109.17151 }, { 12.25354, 109.17358 }, { 12.25078, 109.17787 }, { 12.24956, 109.18187 }, { 12.24962, 109.18273 }, { 12.25019, 109.1844 }, { 12.25055, 109.18471 }, { 12.25046, 109.18508 }, { 12.25217, 109.19013 }, { 12.25657, 109.18857 }, { 12.25931, 109.18925 }, { 12.26034, 109.18985 }, { 12.26109, 109.19063 }, { 12.26174, 109.19444 }, { 12.26213, 109.19522 }, { 12.26511, 109.1962 }, { 12.2681, 109.19681 }, { 12.27044, 109.19797 }, { 12.27489, 109.19796 }, { 12.27956, 109.19508 }, { 12.27929, 109.19213 }, { 12.28003, 109.18884 }, { 12.27889, 109.18511 }, { 12.27915, 109.18123 }, { 12.27864, 109.18062 }, { 12.27933, 109.1799 }, { 12.2797, 109.17765 }, { 12.27642, 109.17437 }, { 12.275, 109.1715 } } },
            new REdge { U = 31, V = 30, Kind = "road", Street = "Đường Xuân Ngọc", Km = 2.668, Pts = new double[,] { { 12.275, 109.1715 }, { 12.27624, 109.17379 }, { 12.2765, 109.1745 }, { 12.2797, 109.17765 }, { 12.28049, 109.1777 }, { 12.28222, 109.1774 }, { 12.28353, 109.17671 }, { 12.28535, 109.17482 }, { 12.28662, 109.17546 }, { 12.28895, 109.1731 }, { 12.28966, 109.17332 }, { 12.29088, 109.17249 }, { 12.29048, 109.17142 }, { 12.2921, 109.1715 } } },
            new REdge { U = 30, V = 16, Kind = "road", Street = "Đường Hai Tháng Tư - Quốc lộ 1A", Km = 12.984, Pts = new double[,] { { 12.2921, 109.1715 }, { 12.29048, 109.17142 }, { 12.29088, 109.17249 }, { 12.28966, 109.17332 }, { 12.28895, 109.1731 }, { 12.28672, 109.1753 }, { 12.28622, 109.17706 }, { 12.28617, 109.17821 }, { 12.28567, 109.17951 }, { 12.28586, 109.18307 }, { 12.2877, 109.18518 }, { 12.2889, 109.18928 }, { 12.2928, 109.18693 }, { 12.29865, 109.18613 }, { 12.29983, 109.18643 }, { 12.30131, 109.1883 }, { 12.30256, 109.1888 }, { 12.30583, 109.18853 }, { 12.31123, 109.18742 }, { 12.31128, 109.18721 }, { 12.31486, 109.18692 }, { 12.32144, 109.18865 }, { 12.32422, 109.19082 }, { 12.32776, 109.19267 }, { 12.33188, 109.19361 }, { 12.33576, 109.19485 }, { 12.33944, 109.19515 }, { 12.34528, 109.19718 }, { 12.34658, 109.19733 }, { 12.34654, 109.19767 }, { 12.34534, 109.19912 }, { 12.34254, 109.20153 }, { 12.34166, 109.20164 }, { 12.33943, 109.20124 }, { 12.33762, 109.20126 }, { 12.33572, 109.20196 }, { 12.33146, 109.20841 }, { 12.3418, 109.2145 } } },
            new REdge { U = 2, V = 32, Kind = "sea", Street = "Tàu thủy / Cano Vịnh Nha Trang", Km = 5.202, Pts = new double[,] { { 12.2066, 109.2155 }, { 12.1965, 109.228 }, { 12.1865, 109.242 }, { 12.1792, 109.2542 } } },
            new REdge { U = 32, V = 33, Kind = "sea", Street = "Tàu thủy / Cano Hòn Tằm - Hòn Mun", Km = 5.259, Pts = new double[,] { { 12.1792, 109.2542 }, { 12.1745, 109.272 }, { 12.1705, 109.288 }, { 12.1676, 109.3011 } } },
            new REdge { U = 2, V = 33, Kind = "sea", Street = "Tàu thủy / Cano Vịnh Nha Trang", Km = 10.268, Pts = new double[,] { { 12.2066, 109.2155 }, { 12.1945, 109.24 }, { 12.181, 109.272 }, { 12.1676, 109.3011 } } },
            new REdge { U = 0, V = 34, Kind = "cable", Street = "Cáp treo vượt biển / Tàu cao tốc Vinpearl", Km = 3.39, Pts = new double[,] { { 12.2016, 109.2159 }, { 12.2072, 109.2248 }, { 12.2128, 109.2336 }, { 12.2183, 109.242 } } },
        };

        private static int SnapNode(double lat, double lng)
        {
            // Detect offshore island points (Hon Mun, Hon Tam, Hon Tre)
            bool wantIsland = (lng > 109.225 && lat < 12.238);
            if (!wantIsland)
            {
                for (int i = 0; i < Nodes.Length; i++)
                {
                    if (Nodes[i].IsIsland && TravelAlgorithms.KcChimBay(lat, lng, Nodes[i].Lat, Nodes[i].Lng) < 1.2)
                    { wantIsland = true; break; }
                }
            }
            int best = -1; double bestD = double.MaxValue;
            for (int i = 0; i < Nodes.Length; i++)
            {
                if (wantIsland != Nodes[i].IsIsland) continue;
                double d = TravelAlgorithms.KcChimBay(lat, lng, Nodes[i].Lat, Nodes[i].Lng);
                if (d < bestD) { bestD = d; best = i; }
            }
            if (best < 0)
            {
                for (int i = 0; i < Nodes.Length; i++)
                {
                    double d = TravelAlgorithms.KcChimBay(lat, lng, Nodes[i].Lat, Nodes[i].Lng);
                    if (d < bestD) { bestD = d; best = i; }
                }
            }
            return best;
        }

        private static bool InNhaTrangBounds(double lat, double lng)
        {
            return lat >= 12.10 && lat <= 12.40 && lng >= 109.12 && lng <= 109.36;
        }

        public static RoadRouteResult RouteLeg(double lat1, double lng1, double lat2, double lng2)
        {
            var res = new RoadRouteResult();
            double straight = TravelAlgorithms.KcChimBay(lat1, lng1, lat2, lng2);
            if (straight < 0.02 || !InNhaTrangBounds(lat1, lng1) || !InNhaTrangBounds(lat2, lng2))
            {
                double km = straight < 0.02 ? Math.Round(straight * TravelAlgorithms.HeSoDuong, 2) : TravelAlgorithms.KcChimBay(lat1, lng1, lat2, lng2) * TravelAlgorithms.HeSoDuong;
                km = Math.Round(km, 2);
                int mins = km <= 0 ? 0 : Math.Max(1, (int)Math.Round(km / 25.0 * 60.0));
                var pts = new List<double[]> { new double[] { lat1, lng1 }, new double[] { lat2, lng2 } };
                res.TotalKm = km; res.TotalMinutes = mins; res.StreetSummary = "Đường nội bộ Nha Trang";
                res.AllPoints = pts;
                res.Steps.Add("Di chuyển trực tiếp (~" + km.ToString("0.00", CultureInfo.InvariantCulture) + " km)");
                res.SubLegs.Add(new RoadSubLeg { Mode = "road", StreetSummary = res.StreetSummary, DistKm = km, Minutes = mins, Points = pts, Steps = new List<string>(res.Steps) });
                return res;
            }

            int s = SnapNode(lat1, lng1);
            int t = SnapNode(lat2, lng2);
            if (s == t)
            {
                double km = Math.Round(Math.Max(0.05, straight * 1.15), 2);
                int mins = Math.Max(2, (int)Math.Round(km / 22.0 * 60.0));
                var pts = new List<double[]> { new double[] { lat1, lng1 }, new double[] { lat2, lng2 } };
                string street = "Đường " + Nodes[s].Name;
                res.TotalKm = km; res.TotalMinutes = mins; res.StreetSummary = Nodes[s].Name;
                res.AllPoints = pts;
                res.Steps.Add("Đi dọc " + Nodes[s].Name + " (" + km.ToString("0.00", CultureInfo.InvariantCulture) + " km — ~" + mins + " phút)");
                res.SubLegs.Add(new RoadSubLeg { Mode = Nodes[s].IsIsland ? "sea" : "road", StreetSummary = street, DistKm = km, Minutes = mins, Points = pts, Steps = new List<string>(res.Steps) });
                return res;
            }

            int n = Nodes.Length;
            double[] dist = new double[n];
            int[] prevNode = new int[n];
            int[] prevEdge = new int[n];
            bool[] used = new bool[n];
            for (int i = 0; i < n; i++) { dist[i] = 1e18; prevNode[i] = -1; prevEdge[i] = -1; }
            dist[s] = 0;
            for (int iter = 0; iter < n; iter++)
            {
                int u = -1;
                for (int i = 0; i < n; i++)
                    if (!used[i] && (u < 0 || dist[i] < dist[u])) u = i;
                if (u < 0 || dist[u] >= 1e17 || u == t) break;
                used[u] = true;
                for (int e = 0; e < Edges.Length; e++)
                {
                    int v = -1;
                    if (Edges[e].U == u) v = Edges[e].V;
                    else if (Edges[e].V == u) v = Edges[e].U;
                    if (v < 0) continue;
                    double w = Edges[e].Km;
                    if (dist[u] + w < dist[v]) { dist[v] = dist[u] + w; prevNode[v] = u; prevEdge[v] = e; }
                }
            }

            var pathEdges = new List<int>();
            var pathDirs = new List<bool>(); // true = U->V, false = V->U
            int cur = t;
            while (cur != s && prevEdge[cur] >= 0)
            {
                int ei = prevEdge[cur];
                pathEdges.Add(ei);
                pathDirs.Add(Edges[ei].V == cur);
                cur = prevNode[cur];
            }
            pathEdges.Reverse();
            pathDirs.Reverse();

            if (pathEdges.Count == 0)
            {
                double km = Math.Round(straight * TravelAlgorithms.HeSoDuong, 2);
                int mins = Math.Max(3, (int)Math.Round(km / 25.0 * 60.0));
                var pts = new List<double[]> { new double[] { lat1, lng1 }, new double[] { lat2, lng2 } };
                res.TotalKm = km; res.TotalMinutes = mins; res.StreetSummary = "Nha Trang"; res.AllPoints = pts;
                res.SubLegs.Add(new RoadSubLeg { Mode = "road", StreetSummary = "Nha Trang", DistKm = km, Minutes = mins, Points = pts, Steps = new List<string> { "Di chuyển (~" + km.ToString("0.00", CultureInfo.InvariantCulture) + " km)" } });
                return res;
            }

            // Group consecutive path edges into sub-legs split whenever transport mode changes (road <-> sea/cable)
            double snapStartKm = Nodes[s].IsIsland ? 0 : TravelAlgorithms.KcChimBay(lat1, lng1, Nodes[s].Lat, Nodes[s].Lng);
            double snapEndKm = Nodes[t].IsIsland ? 0 : TravelAlgorithms.KcChimBay(Nodes[t].Lat, Nodes[t].Lng, lat2, lng2);
            RoadSubLeg activeSub = null;
            string curStepStreet = null;
            double curStepKm = 0;
            string curStepMode = null;
            var uniqueStreets = new List<string>();

            Action flushStep = () => {
                if (activeSub == null || string.IsNullOrEmpty(curStepStreet)) return;
                double k = Math.Round(curStepKm, 2);
                double spd = (curStepMode == "sea") ? 26.0 : ((curStepMode == "cable") ? 24.0 : 25.0);
                int m = Math.Max(1, (int)Math.Round(k / spd * 60.0));
                string verb = curStepMode == "sea" ? "Đi tàu / cano qua " : (curStepMode == "cable" ? "Đi cáp treo / tàu cao tốc: " : "Đi theo ");
                string txt = verb + curStepStreet + " (" + k.ToString("0.00", CultureInfo.InvariantCulture) + " km — ~" + m + " phút)";
                activeSub.Steps.Add(txt);
                res.Steps.Add(txt);
                curStepStreet = null; curStepKm = 0;
            };

            for (int i = 0; i < pathEdges.Count; i++)
            {
                REdge ed = Edges[pathEdges[i]];
                bool fwd = pathDirs[i];
                if (activeSub == null || activeSub.Mode != ed.Kind)
                {
                    flushStep();
                    activeSub = new RoadSubLeg { Mode = ed.Kind, Points = new List<double[]>(), Steps = new List<string>() };
                    res.SubLegs.Add(activeSub);
                    if (res.SubLegs.Count == 1 && !Nodes[s].IsIsland && snapStartKm > 0.03)
                        activeSub.Points.Add(new double[] { lat1, lng1 });
                }
                int pCount = ed.Pts.GetLength(0);
                for (int pi = 0; pi < pCount; pi++)
                {
                    int srcIdx = fwd ? pi : (pCount - 1 - pi);
                    double plat = ed.Pts[srcIdx, 0], plng = ed.Pts[srcIdx, 1];
                    if (activeSub.Points.Count > 0)
                    {
                        var last = activeSub.Points[activeSub.Points.Count - 1];
                        if (Math.Abs(last[0] - plat) < 1e-6 && Math.Abs(last[1] - plng) < 1e-6) continue;
                    }
                    activeSub.Points.Add(new double[] { plat, plng });
                }
                activeSub.DistKm += ed.Km;
                if (curStepStreet == ed.Street && curStepMode == ed.Kind) { curStepKm += ed.Km; }
                else { flushStep(); curStepStreet = ed.Street; curStepMode = ed.Kind; curStepKm = ed.Km; }
                if (uniqueStreets.Count == 0 || uniqueStreets[uniqueStreets.Count - 1] != ed.Street)
                    uniqueStreets.Add(ed.Street);
            }
            flushStep();

            if (activeSub != null && !Nodes[t].IsIsland && snapEndKm > 0.03)
            {
                activeSub.Points.Add(new double[] { lat2, lng2 });
            }
            if (res.SubLegs.Count > 0)
            {
                if (!Nodes[s].IsIsland) res.SubLegs[0].DistKm += snapStartKm;
                if (!Nodes[t].IsIsland) res.SubLegs[res.SubLegs.Count - 1].DistKm += snapEndKm;
            }

            double sumKm = 0; int sumMin = 0;
            foreach (var sub in res.SubLegs)
            {
                sub.DistKm = Math.Round(Math.Max(0.05, sub.DistKm), 2);
                double spd = (sub.Mode == "sea") ? 26.0 : ((sub.Mode == "cable") ? 24.0 : 25.0);
                sub.Minutes = Math.Max(1, (int)Math.Round(sub.DistKm / spd * 60.0));
                sub.StreetSummary = string.Join(" → ", sub.Steps.Count > 0 ? new string[] { uniqueStreets[0] } : new string[0]);
                if (sub.Steps.Count > 0)
                {
                    var names = new List<string>();
                    foreach (var st in sub.Steps)
                    {
                        int paren = st.IndexOf('(');
                        string clean = paren > 0 ? st.Substring(0, paren).Trim() : st;
                        clean = clean.Replace("Đi theo ", "").Replace("Đi tàu / cano qua ", "").Replace("Đi cáp treo / tàu cao tốc: ", "");
                        if (!names.Contains(clean)) names.Add(clean);
                    }
                    sub.StreetSummary = string.Join(" → ", names.ToArray());
                }
                sumKm += sub.DistKm; sumMin += sub.Minutes;
                foreach (var pt in sub.Points)
                {
                    if (res.AllPoints.Count == 0 || Math.Abs(res.AllPoints[res.AllPoints.Count - 1][0] - pt[0]) > 1e-6 || Math.Abs(res.AllPoints[res.AllPoints.Count - 1][1] - pt[1]) > 1e-6)
                        res.AllPoints.Add(pt);
                }
            }
            res.TotalKm = Math.Round(Math.Max(0.05, sumKm), 2);
            res.TotalMinutes = Math.Max(1, sumMin);
            res.StreetSummary = string.Join(" → ", uniqueStreets.ToArray());
            return res;
        }

        public static double CalcDistanceKm(double lat1, double lng1, double lat2, double lng2)
        {
            double straight = TravelAlgorithms.KcChimBay(lat1, lng1, lat2, lng2);
            if (straight < 0.02) return Math.Round(straight * TravelAlgorithms.HeSoDuong, 2);
            if (!InNhaTrangBounds(lat1, lng1) || !InNhaTrangBounds(lat2, lng2))
                return Math.Round(straight * TravelAlgorithms.HeSoDuong, 2);
            return RouteLeg(lat1, lng1, lat2, lng2).TotalKm;
        }
    }
}
