using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Text;

namespace DokkaebiApp
{
    public static class TravelAlgorithms
    {
        // Nha Trang city center default origin
        public const double StartLat = 12.2451;
        public const double StartLng = 109.1943;
        public const int DefaultStartMinutes = 480; // 08:00
        public const double HeSoDuong = 1.3;
        public const double TocDoKmh = 25.0;
        public const int GioKetThucPhut = 1320; // 22:00

        private sealed class StopNode
        {
            public string Ma;
            public string Ten;
            public double Lat;
            public double Lng;
            public int Mo;
            public int Dong;
            public int ThoiLuong;
            public DateTime Ngay;
            public int Den;
            public int Di;
            public int ThuTu;
            public bool Xep;
        }

        public static double KcChimBay(double lat1, double lng1, double lat2, double lng2)
        {
            const double R = 6371.0;
            double dLat = (lat2 - lat1) * Math.PI / 180.0;
            double dLng = (lng2 - lng1) * Math.PI / 180.0;
            double a = Math.Sin(dLat / 2.0) * Math.Sin(dLat / 2.0) +
                       Math.Cos(lat1 * Math.PI / 180.0) * Math.Cos(lat2 * Math.PI / 180.0) *
                       Math.Sin(dLng / 2.0) * Math.Sin(dLng / 2.0);
            if (a > 1.0) a = 1.0;
            if (a < 0.0) a = 0.0;
            return R * 2.0 * Math.Atan2(Math.Sqrt(a), Math.Sqrt(1.0 - a));
        }

        public static double KcDuong(double lat1, double lng1, double lat2, double lng2)
        {
            if (Math.Abs(lat1 - lat2) < 1e-7 && Math.Abs(lng1 - lng2) < 1e-7)
                return 0.0;
            bool inBounds = lat1 >= 12.10 && lat1 <= 12.40 && lng1 >= 109.12 && lng1 <= 109.36 &&
                            lat2 >= 12.10 && lat2 <= 12.40 && lng2 >= 109.12 && lng2 <= 109.36;
            double km = inBounds
                ? NhaTrangRoadGraph.CalcDistanceKm(lat1, lng1, lat2, lng2)
                : Math.Round(KcChimBay(lat1, lng1, lat2, lng2) * HeSoDuong, 2);
            return km < 0.05 ? 0.05 : Math.Round(km, 2);
        }

        public static int PhutDiChuyen(double km)
        {
            if (km <= 0.0) return 0;
            int m = (int)Math.Floor(km / TocDoKmh * 60.0 + 0.5);
            return m < 5 ? 5 : m;
        }

        public static int ToPhut(object val)
        {
            string s = Convert.ToString(val ?? "").Trim();
            if (string.IsNullOrEmpty(s)) return 0;
            if (s.Length >= 16 && (s[10] == ' ' || s[10] == 'T')) s = s.Substring(11);
            string[] parts = s.Split(':');
            int h, m;
            if (parts.Length >= 2 && int.TryParse(parts[0], out h) && int.TryParse(parts[1], out m))
                return h * 60 + m;
            return 0;
        }

        public static string FmtPhut(int m)
        {
            if (m < 0) m = 0;
            if (m > 1439) m = 1439;
            return string.Format("{0:00}:{1:00}", m / 60, m % 60);
        }

        public static DateTime ParseDate(object val, DateTime fallback)
        {
            string s = Convert.ToString(val ?? "").Trim();
            if (s.Length > 10) s = s.Substring(0, 10);
            DateTime dt;
            if (DateTime.TryParseExact(s, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out dt))
                return dt;
            if (DateTime.TryParse(s, out dt))
                return dt.Date;
            return fallback;
        }

        public static string FmtDateIso(DateTime dt)
        {
            return dt.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
        }

        public static string FmtDateVn(object val)
        {
            string s = Convert.ToString(val ?? "").Trim();
            if (string.IsNullOrEmpty(s)) return "";
            DateTime dt;
            if (DateTime.TryParseExact(s.Substring(0, Math.Min(10, s.Length)), "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out dt))
                return dt.ToString("dd/MM/yyyy");
            return s;
        }

        public static string FmtMoney(double v)
        {
            return string.Format(CultureInfo.GetCultureInfo("vi-VN"), "{0:#,##0} đ", v);
        }

        public static double Dbl(object v, double def = 0.0)
        {
            if (v == null || v == DBNull.Value) return def;
            double r;
            return double.TryParse(Convert.ToString(v, CultureInfo.InvariantCulture), NumberStyles.Any, CultureInfo.InvariantCulture, out r) ? r : def;
        }

        public static int IntVal(object v, int def = 0)
        {
            if (v == null || v == DBNull.Value) return def;
            int r;
            return int.TryParse(Convert.ToString(v, CultureInfo.InvariantCulture), out r) ? r : def;
        }

        private static void ParsePointOrDefault(object shapeObj, double defLat, double defLng, out double lat, out double lng)
        {
            if (!GisEngine.TryParsePointWkt(Convert.ToString(shapeObj ?? ""), out lat, out lng))
            {
                lat = defLat;
                lng = defLng;
            }
        }

        private static int ClampArrivalToWindow(int den, int mo, int dong)
        {
            if (den < mo) den = mo;
            if (den > dong) den = dong;
            if (den < 0) den = 0;
            if (den > 1439) den = 1439;
            return den;
        }

        public static string ComputeStopStatus(object ngayThamQuanObj, object gioDenObj)
        {
            string gioDen = Convert.ToString(gioDenObj ?? "").Trim();
            if (string.IsNullOrEmpty(gioDen)) return "Chờ tối ưu";
            string ng = Convert.ToString(ngayThamQuanObj ?? "").Trim();
            if (string.IsNullOrEmpty(ng)) return "Chờ tối ưu";
            DateTime dt = ParseDate(ng, DateTime.MaxValue);
            if (dt != DateTime.MaxValue && dt.Date < DateTime.Today)
                return "Đã tham quan";
            return "Chưa đi";
        }

        public static string ComputeStopGhiChu(int soLuongVe, double thanhTienVe, string maDVDK, string tenDVDK, int soLuongDVDK, List<Dictionary<string, object>> dvDiKems = null)
        {
            int slVe = soLuongVe > 0 ? soLuongVe : 1;
            string veStr = string.Format(CultureInfo.GetCultureInfo("vi-VN"), "{0:#,##0}", Math.Round(thanhTienVe, 0));
            string note = string.Format("Vé: {0} ({1}đ)", slVe, veStr);
            if (dvDiKems != null && dvDiKems.Count > 0)
            {
                var parts = new List<string>();
                foreach (var x in dvDiKems)
                {
                    string n = DictStr(x, "TenDVDK");
                    if (string.IsNullOrEmpty(n)) n = DictStr(x, "MaDVDK");
                    int q = IntVal(x.ContainsKey("SoLuongDVDK") ? x["SoLuongDVDK"] : 0, 0);
                    if (!string.IsNullOrEmpty(n) && q > 0) parts.Add(n + " x" + q);
                }
                if (parts.Count > 0) note += " | DV: " + string.Join(", ", parts);
            }
            else if (!string.IsNullOrWhiteSpace(maDVDK))
            {
                string dvName = !string.IsNullOrWhiteSpace(tenDVDK) ? tenDVDK.Trim() : maDVDK.Trim();
                note += string.Format(" | DV: {0} x{1}", dvName, Math.Max(0, soLuongDVDK));
            }
            return note;
        }

        public static List<Dictionary<string, object>> NormalizeStopDvDiKems(
            Dictionary<string, object> rawStop,
            Dictionary<string, Dictionary<string, object>> dvMap,
            List<Dictionary<string, object>> dbRowsForStop = null)
        {
            var merged = new Dictionary<string, Dictionary<string, object>>(StringComparer.OrdinalIgnoreCase);
            Action<string, int, string, string, double> upsert = (ma, q, tenFallback, loaiFallback, phiFallback) =>
            {
                if (string.IsNullOrEmpty(ma)) return;
                int qty = q > 0 ? q : 1;
                string ten = tenFallback ?? ma;
                string loai = loaiFallback ?? "";
                double phi = phiFallback;
                if (dvMap != null && dvMap.ContainsKey(ma))
                {
                    var dv = dvMap[ma];
                    ma = Convert.ToString(dv["MaDVDK"] ?? ma);
                    ten = Convert.ToString(dv["TenDVDK"] ?? ten);
                    loai = dv.ContainsKey("TenLoaiDVDK") ? Convert.ToString(dv["TenLoaiDVDK"] ?? "") : loai;
                    phi = Math.Round(Dbl(dv.ContainsKey("ChiPhi") ? dv["ChiPhi"] : 0, 0.0), 0);
                }
                merged[ma] = new Dictionary<string, object>
                {
                    { "MaDVDK", ma },
                    { "TenDVDK", ten },
                    { "TenLoaiDVDK", loai },
                    { "DonGiaDVDK", phi },
                    { "ChiPhi", phi },
                    { "SoLuongDVDK", qty },
                    { "ThanhTienDVDK", Math.Round(qty * phi, 0) }
                };
            };

            if (dbRowsForStop != null)
            {
                foreach (var r in dbRowsForStop)
                {
                    string ma = DictStr(r, "MaDVDK");
                    int qty = IntVal(r.ContainsKey("SoLuongDVDK") ? r["SoLuongDVDK"] : 1, 1);
                    upsert(ma, qty, DictStr(r, "TenDVDK"), DictStr(r, "TenLoaiDVDK"), Dbl(r.ContainsKey("ChiPhi") ? r["ChiPhi"] : 0, 0.0));
                }
                return merged.Values.ToList();
            }

            object rawArr = rawStop != null && rawStop.ContainsKey("dvDiKems") ? rawStop["dvDiKems"] : null;
            var ie = rawArr as System.Collections.IEnumerable;
            if (ie != null && !(rawArr is string))
            {
                foreach (var itemObj in ie)
                {
                    var d = itemObj as IDictionary<string, object>;
                    if (d == null) continue;
                    var dict = d as Dictionary<string, object> ?? new Dictionary<string, object>(d);
                    string ma = DictStr(dict, "MaDVDK");
                    if (string.IsNullOrEmpty(ma)) continue;
                    int qty = IntVal(dict.ContainsKey("SoLuongDVDK") ? dict["SoLuongDVDK"] : (dict.ContainsKey("SoLuongDV") ? dict["SoLuongDV"] : 1), 1);
                    double phi = Dbl(dict.ContainsKey("ChiPhi") ? dict["ChiPhi"] : (dict.ContainsKey("DonGiaDVDK") ? dict["DonGiaDVDK"] : 0), 0.0);
                    upsert(ma, qty, DictStr(dict, "TenDVDK"), DictStr(dict, "TenLoaiDVDK"), phi);
                }
                return merged.Values.ToList();
            }

            if (rawStop != null)
            {
                string ma = DictStr(rawStop, "MaDVDK");
                if (!string.IsNullOrEmpty(ma))
                {
                    object rawSl = rawStop.ContainsKey("SoLuongDVDK") ? rawStop["SoLuongDVDK"] : (rawStop.ContainsKey("SoLuongDV") ? rawStop["SoLuongDV"] : 1);
                    int qty = IntVal(rawSl, 1);
                    upsert(ma, qty, DictStr(rawStop, "TenDVDK"), DictStr(rawStop, "TenLoaiDVDK"), Dbl(rawStop.ContainsKey("ChiPhi") ? rawStop["ChiPhi"] : 0, 0.0));
                }
            }
            return merged.Values.ToList();
        }

        private static bool MoPhong(List<StopNode> p, int[] seq, double sLat, double sLng, int sT,
                                    double hLat, double hLng, out double tongKm, bool ghi)
        {
            double la = sLat, ln = sLng;
            int t = sT;
            tongKm = 0.0;
            bool ok = true;
            for (int j = 0; j < seq.Length; j++)
            {
                StopNode nd = p[seq[j]];
                double km = KcDuong(la, ln, nd.Lat, nd.Lng);
                int den = t + PhutDiChuyen(km);
                if (den < nd.Mo) den = nd.Mo;
                if (den > nd.Dong || den + nd.ThoiLuong > nd.Dong || den + nd.ThoiLuong > GioKetThucPhut)
                    ok = false;
                if (ghi)
                {
                    nd.Den = ClampArrivalToWindow(den, nd.Mo, nd.Dong);
                    nd.Di = Math.Min(1439, nd.Den + nd.ThoiLuong);
                }
                tongKm += km;
                t = den + nd.ThoiLuong;
                la = nd.Lat;
                ln = nd.Lng;
            }
            tongKm += KcDuong(la, ln, hLat, hLng);
            return ok;
        }

        public static string ToiUuLichTrinh(SqliteDb db, string maLT, string tuThoiDiemIso = null)
        {
            var lt = db.QueryOne("SELECT MaLT, NgayBD, NgayKT FROM LichTrinh WHERE MaLT=?", maLT);
            if (lt == null) return "Không tìm thấy lịch trình " + maLT;

            DateTime ngayBD = ParseDate(lt["NgayBD"], DateTime.Today);
            DateTime ngayKT = ParseDate(lt["NgayKT"], ngayBD);
            int gioBD = DefaultStartMinutes;
            double hLat = StartLat;
            double hLng = StartLng;

            DateTime ngay = ngayBD;
            int t = gioBD;
            double curLat = hLat, curLng = hLng;
            bool coTD = !string.IsNullOrWhiteSpace(tuThoiDiemIso);
            string cutDateIso = FmtDateIso(ngayBD);
            int cutMin = gioBD;
            if (coTD)
            {
                DateTime tdDate = ParseDate(tuThoiDiemIso, ngayBD);
                int tdMin = ToPhut(tuThoiDiemIso);
                if (tdDate >= ngayBD)
                {
                    ngay = tdDate <= ngayKT ? tdDate : ngayKT;
                    if (tdMin > gioBD && ngay == tdDate) t = tdMin;
                    cutDateIso = FmtDateIso(ngay);
                    cutMin = t;
                    var prev = db.QueryOne(
                        "SELECT d.ShapeDDDV FROM ChiTietLichTrinh c INNER JOIN DiemDenDichVu d ON c.MaDDDV=d.MaDDDV " +
                        "WHERE c.MaLT=? AND c.NgayThamQuan=? AND c.GioDen IS NOT NULL AND c.GioDen < ? " +
                        "ORDER BY c.GioDen DESC, COALESCE(c.ThuTu, 0) DESC LIMIT 1",
                        maLT, cutDateIso, FmtPhut(cutMin));
                    if (prev != null)
                    {
                        ParsePointOrDefault(prev["ShapeDDDV"], hLat, hLng, out curLat, out curLng);
                    }
                }
                else
                {
                    coTD = false;
                }
            }

            DateTime ngay0 = ngay;
            int t0 = t;
            double lat0 = curLat, lng0 = curLng;

            var allStops = db.Query(
                "SELECT c.MaDDDV, c.ThuTu, c.NgayThamQuan, c.GioDen, d.TenDDDV, d.ShapeDDDV, d.GioMo, d.GioDong, l.ThoiLuongThamQuan " +
                "FROM ChiTietLichTrinh c INNER JOIN DiemDenDichVu d ON c.MaDDDV=d.MaDDDV " +
                "INNER JOIN LoaiDDDV l ON d.MaLoaiDDDV=l.MaLoaiDDDV " +
                "WHERE c.MaLT=?", maLT);

            var rawStops = new List<Dictionary<string, object>>();
            int thuTu = 0;
            foreach (var r in allStops)
            {
                string ngStr = Convert.ToString(r["NgayThamQuan"] ?? "").Trim();
                string gdStr = Convert.ToString(r["GioDen"] ?? "").Trim();
                bool isFixedBeforeCut = coTD && !string.IsNullOrEmpty(ngStr) && !string.IsNullOrEmpty(gdStr) &&
                    (string.Compare(ngStr, cutDateIso, StringComparison.Ordinal) < 0 ||
                     (ngStr == cutDateIso && ToPhut(gdStr) < cutMin));
                if (isFixedBeforeCut)
                {
                    int ttExist = IntVal(r["ThuTu"], 0);
                    if (ttExist > thuTu) thuTu = ttExist;
                }
                else
                {
                    rawStops.Add(r);
                }
            }

            if (rawStops.Count == 0)
                return "Lịch trình chưa có điểm đến nào cần sắp xếp.";

            List<StopNode> p = new List<StopNode>();
            foreach (var r in rawStops)
            {
                int mo = ToPhut(r["GioMo"]);
                int dong = ToPhut(r["GioDong"]);
                if (dong <= mo) dong = 1439;
                double sLat, sLng;
                ParsePointOrDefault(r["ShapeDDDV"], StartLat, StartLng, out sLat, out sLng);
                p.Add(new StopNode
                {
                    Ma = Convert.ToString(r["MaDDDV"]),
                    Ten = Convert.ToString(r["TenDDDV"]),
                    Lat = sLat,
                    Lng = sLng,
                    Mo = mo,
                    Dong = dong,
                    ThoiLuong = Math.Max(15, IntVal(r["ThoiLuongThamQuan"], 60))
                });
            }

            StringBuilder canhBao = new StringBuilder();
            int conLai = p.Count;
            bool ngayMoi = (t == gioBD && Math.Abs(curLat - hLat) < 1e-9 && Math.Abs(curLng - hLng) < 1e-9);
            int placedOnDay = 0;
            int dayCap = (ngay < ngayKT) ? Math.Max(1, (int)Math.Ceiling((double)conLai / Math.Max(1, (ngayKT - ngay).Days + 1))) : conLai;

            while (conLai > 0)
            {
                int best = -1;
                double bestCost = double.MaxValue;
                for (int i = 0; i < p.Count; i++)
                {
                    if (p[i].Xep) continue;
                    double km = KcDuong(curLat, curLng, p[i].Lat, p[i].Lng);
                    int den = t + PhutDiChuyen(km);
                    if (den < p[i].Mo) den = p[i].Mo;
                    int kt = den + p[i].ThoiLuong;
                    if (kt <= p[i].Dong && kt <= GioKetThucPhut)
                    {
                        double cost = (den - t) + km * 0.01;
                        if (cost < bestCost)
                        {
                            bestCost = cost;
                            best = i;
                        }
                    }
                }
                if (best < 0 && ngayMoi)
                {
                    for (int i = 0; i < p.Count; i++)
                    {
                        if (p[i].Xep) continue;
                        double km = KcDuong(curLat, curLng, p[i].Lat, p[i].Lng);
                        if (km < bestCost)
                        {
                            bestCost = km;
                            best = i;
                        }
                    }
                    canhBao.AppendLine("  - " + p[best].Ten + ": khung giờ mở cửa không đủ cho thời lượng tham quan.");
                }
                if (best >= 0)
                {
                    double km = KcDuong(curLat, curLng, p[best].Lat, p[best].Lng);
                    int den = ClampArrivalToWindow(t + PhutDiChuyen(km), p[best].Mo, Math.Max(p[best].Mo, p[best].Dong - p[best].ThoiLuong));
                    int di = Math.Min(1439, den + p[best].ThoiLuong);
                    if (di < den) di = den;
                    thuTu++;
                    p[best].Xep = true;
                    p[best].Ngay = ngay;
                    p[best].Den = den;
                    p[best].Di = di;
                    p[best].ThuTu = thuTu;
                    t = di;
                    curLat = p[best].Lat;
                    curLng = p[best].Lng;
                    conLai--;
                    placedOnDay++;
                    ngayMoi = false;
                    if (conLai > 0 && ngay < ngayKT && placedOnDay >= dayCap)
                    {
                        ngay = ngay.AddDays(1);
                        t = gioBD;
                        curLat = hLat;
                        curLng = hLng;
                        ngayMoi = true;
                        placedOnDay = 0;
                        dayCap = (ngay < ngayKT) ? Math.Max(1, (int)Math.Ceiling((double)conLai / Math.Max(1, (ngayKT - ngay).Days + 1))) : conLai;
                    }
                }
                else if (ngay < ngayKT)
                {
                    ngay = ngay.AddDays(1);
                    t = gioBD;
                    curLat = hLat;
                    curLng = hLng;
                    ngayMoi = true;
                    placedOnDay = 0;
                    dayCap = (ngay < ngayKT) ? Math.Max(1, (int)Math.Ceiling((double)conLai / Math.Max(1, (ngayKT - ngay).Days + 1))) : conLai;
                }
                else
                {
                    // R12 & R13: Clamp to NgayKT and [GioMo, GioDong]
                    for (int i = 0; i < p.Count; i++)
                    {
                        if (p[i].Xep) continue;
                        double km = KcDuong(curLat, curLng, p[i].Lat, p[i].Lng);
                        if (km < bestCost) { bestCost = km; best = i; }
                    }
                    if (best >= 0)
                    {
                        double km = KcDuong(curLat, curLng, p[best].Lat, p[best].Lng);
                        int rawDen = t + PhutDiChuyen(km);
                        if (rawDen < p[best].Mo) rawDen = p[best].Mo;
                        int den = Math.Min(Math.Min(rawDen, GioKetThucPhut), Math.Max(p[best].Mo, p[best].Dong - p[best].ThoiLuong));
                        if (den < t) den = t;
                        int di = Math.Min(1439, den + p[best].ThoiLuong);
                        if (di < den) di = den;
                        thuTu++;
                        p[best].Xep = true;
                        p[best].Ngay = ngay;
                        p[best].Den = den;
                        p[best].Di = di;
                        p[best].ThuTu = thuTu;
                        t = di;
                        curLat = p[best].Lat;
                        curLng = p[best].Lng;
                        conLai--;
                        ngayMoi = false;
                        canhBao.AppendLine("  - " + p[best].Ten + ": vượt quá sức chứa theo ngày (R12: giữ trong ngày cuối " + ngay.ToString("dd/MM/yyyy") + ").");
                    }
                }
            }

            // 2-opt improvement per day
            for (DateTime dd = ngay0; dd <= ngay; dd = dd.AddDays(1))
            {
                List<int> dayIndices = p
                    .Select((node, idx) => new { node, idx })
                    .Where(x => x.node.Ngay == dd)
                    .OrderBy(x => x.node.ThuTu)
                    .Select(x => x.idx)
                    .ToList();

                int m = dayIndices.Count;
                if (m >= 3)
                {
                    int[] s = dayIndices.ToArray();
                    double sLat = (dd == ngay0) ? lat0 : hLat;
                    double sLng = (dd == ngay0) ? lng0 : hLng;
                    int sT = (dd == ngay0) ? t0 : gioBD;
                    double baseKm;
                    if (MoPhong(p, s, sLat, sLng, sT, hLat, hLng, out baseKm, false))
                    {
                        bool improved = true;
                        while (improved)
                        {
                            improved = false;
                            for (int a = 0; a < m - 1; a++)
                            {
                                for (int b = a + 1; b < m; b++)
                                {
                                    int[] s2 = (int[])s.Clone();
                                    for (int j = 0; j <= b - a; j++)
                                        s2[a + j] = s[b - j];
                                    double kmMoi;
                                    if (MoPhong(p, s2, sLat, sLng, sT, hLat, hLng, out kmMoi, false) && kmMoi < baseKm - 0.01)
                                    {
                                        s = s2;
                                        baseKm = kmMoi;
                                        improved = true;
                                    }
                                }
                            }
                        }
                        double dummy;
                        MoPhong(p, s, sLat, sLng, sT, hLat, hLng, out dummy, true);
                        int minTT = s.Min(idx => p[idx].ThuTu);
                        for (int j = 0; j < m; j++)
                            p[s[j]].ThuTu = minTT + j;
                    }
                }
            }

            db.RunTransaction(tx =>
            {
                foreach (var nd in p)
                {
                    tx.Execute(
                        "UPDATE ChiTietLichTrinh SET ThuTu=NULL WHERE MaLT=? AND MaDDDV=?",
                        maLT, nd.Ma);
                }
                foreach (var nd in p)
                {
                    tx.Execute(
                        "UPDATE ChiTietLichTrinh SET ThuTu=?, NgayThamQuan=?, GioDen=? WHERE MaLT=? AND MaDDDV=?",
                        nd.ThuTu, FmtDateIso(nd.Ngay), FmtPhut(nd.Den), maLT, nd.Ma);
                }
            });

            double tongKm = CapNhatQuangDuong(db, maLT);

            int soNgay = (ngay - ngay0).Days + 1;
            StringBuilder kq = new StringBuilder();
            if (coTD)
                kq.AppendFormat("TÁI TỐI ƯU từ {0} {1}\n", ngay0.ToString("dd/MM/yyyy"), FmtPhut(t0));
            kq.AppendFormat("Đã tối ưu hóa {0} điểm đến ({1} ngày).\n", p.Count, soNgay);
            kq.AppendFormat(CultureInfo.InvariantCulture, "Tổng quãng đường dự kiến: {0:0.00} km.\n", tongKm);
            if (canhBao.Length > 0)
                kq.Append("\nCẢNH BÁO:\n").Append(canhBao.ToString());
            return kq.ToString();
        }

        public static double CapNhatQuangDuong(SqliteDb db, string maLT)
        {
            double hLat = StartLat;
            double hLng = StartLng;

            var stops = db.Query(
                "SELECT c.MaDDDV, c.NgayThamQuan, d.ShapeDDDV " +
                "FROM ChiTietLichTrinh c INNER JOIN DiemDenDichVu d ON c.MaDDDV=d.MaDDDV " +
                "WHERE c.MaLT=? AND c.NgayThamQuan IS NOT NULL " +
                "ORDER BY c.NgayThamQuan, COALESCE(c.ThuTu, 999), COALESCE(c.GioDen, '')", maLT);

            double la = hLat, ln = hLng, tong = 0.0;
            string prevNg = null;
            StringBuilder shp = new StringBuilder();
            shp.AppendFormat(CultureInfo.InvariantCulture, "{0:0.0000} {1:0.0000}", hLng, hLat);

            foreach (var s in stops)
            {
                string ng = Convert.ToString(s["NgayThamQuan"] ?? "");
                if (prevNg != null && prevNg != ng)
                {
                    tong += KcDuong(la, ln, hLat, hLng);
                    la = hLat;
                    ln = hLng;
                    shp.AppendFormat(CultureInfo.InvariantCulture, ", {0:0.0000} {1:0.0000}", hLng, hLat);
                }
                double vLat, vLng;
                ParsePointOrDefault(s["ShapeDDDV"], hLat, hLng, out vLat, out vLng);
                double km = KcDuong(la, ln, vLat, vLng);
                tong += km;
                la = vLat;
                ln = vLng;
                prevNg = ng;
                shp.AppendFormat(CultureInfo.InvariantCulture, ", {0:0.0000} {1:0.0000}", ln, la);
            }

            if (stops.Count > 0)
            {
                tong += KcDuong(la, ln, hLat, hLng);
                tong = Math.Round(tong, 2);
                shp.AppendFormat(CultureInfo.InvariantCulture, ", {0:0.0000} {1:0.0000}", hLng, hLat);
            }
            else
            {
                tong = 0.0;
            }

            if (stops.Count > 0 && tong > 0)
            {
                db.Execute("UPDATE LichTrinh SET QuangDuong=?, ShapeLT=? WHERE MaLT=?",
                    tong, "LINESTRING(" + shp + ")", maLT);
            }
            else
            {
                db.Execute("UPDATE LichTrinh SET QuangDuong=0, ShapeLT=NULL WHERE MaLT=?", maLT);
            }
            return tong;
        }

        public static double TongTienVe(SqliteDb db, string maLT)
        {
            double ve = Dbl(db.Scalar(
                "SELECT COALESCE(SUM(COALESCE(c.SoLuongVeDDDV, 1) * COALESCE(d.GiaVe, 0)), 0) " +
                "FROM ChiTietLichTrinh c " +
                "INNER JOIN DiemDenDichVu d ON c.MaDDDV = d.MaDDDV " +
                "WHERE c.MaLT=?", maLT), 0.0);
            return Math.Round(ve, 0);
        }

        public static double TongTienDVDK(SqliteDb db, string maLT)
        {
            double dv = Dbl(db.Scalar(
                "SELECT COALESCE(SUM(COALESCE(s.SoLuongDVDK, 0) * COALESCE(l.ChiPhi, 0)), 0) " +
                "FROM sys_ChiTietDVDK s " +
                "INNER JOIN DVDiKem d ON s.MaDVDK = d.MaDVDK " +
                "INNER JOIN LoaiDVDK l ON d.MaLoaiDVDK = l.MaLoaiDVDK " +
                "WHERE s.MaLT=?", maLT), 0.0);
            return Math.Round(dv, 0);
        }

        public static int TongThoiGianThamQuan(SqliteDb db, string maLT)
        {
            return IntVal(db.Scalar(
                "SELECT COALESCE(SUM(COALESCE(l.ThoiLuongThamQuan, 0)), 0) " +
                "FROM ChiTietLichTrinh c " +
                "INNER JOIN DiemDenDichVu d ON c.MaDDDV = d.MaDDDV " +
                "INNER JOIN LoaiDDDV l ON d.MaLoaiDDDV = l.MaLoaiDDDV " +
                "WHERE c.MaLT=?", maLT), 0);
        }

        public static double TongChiPhi(SqliteDb db, string maLT)
        {
            return Math.Round(TongTienVe(db, maLT) + TongTienDVDK(db, maLT), 0);
        }

        public static List<string> KiemTraXungDot(SqliteDb db, string maLT)
        {
            List<string> warns = new List<string>();
            var lt = db.QueryOne("SELECT NgayBD, NgayKT FROM LichTrinh WHERE MaLT=?", maLT);
            if (lt == null) { warns.Add("Không tìm thấy lịch trình."); return warns; }

            DateTime ngayBD = ParseDate(lt["NgayBD"], DateTime.Today);
            DateTime ngayKT = ParseDate(lt["NgayKT"], ngayBD);
            if (ngayKT < ngayBD)
                warns.Add("R1: Ngày kết thúc đang nhỏ hơn ngày bắt đầu.");

            var stops = db.Query(
                "SELECT c.MaDDDV, c.MaLT, c.ThuTu, c.NgayThamQuan, c.GioDen, " +
                "COALESCE(c.SoLuongVeDDDV, 1) AS SoLuongVeDDDV, c.SoLuongDVDK, " +
                "d.TenDDDV, d.GioMo, d.GioDong, COALESCE(l.ThoiLuongThamQuan, 60) AS ThoiLuongThamQuan " +
                "FROM ChiTietLichTrinh c INNER JOIN DiemDenDichVu d ON c.MaDDDV=d.MaDDDV " +
                "LEFT JOIN LoaiDDDV l ON d.MaLoaiDDDV=l.MaLoaiDDDV " +
                "WHERE c.MaLT=? " +
                "ORDER BY c.NgayThamQuan, COALESCE(c.ThuTu, 999), c.GioDen", maLT);

            var badSysDv = db.Query("SELECT MaDDDV, MaDVDK, SoLuongDVDK FROM sys_ChiTietDVDK WHERE MaLT=? AND (SoLuongDVDK IS NULL OR SoLuongDVDK <= 0)", maLT);
            foreach (var b in badSysDv)
                warns.Add("R15: Điểm [" + b["MaDDDV"] + "] dịch vụ (" + b["MaDVDK"] + "): SoLuongDVDK phải > 0.");

            string prevNgay = null;
            int prevDi = -1;
            foreach (var r in stops)
            {
                string ten = Convert.ToString(r["TenDDDV"]);
                string ngayStr = Convert.ToString(r["NgayThamQuan"] ?? "");
                string denStr = Convert.ToString(r["GioDen"] ?? "");
                int slVe = IntVal(r["SoLuongVeDDDV"], 1);
                if (slVe <= 0)
                    warns.Add("R12: " + ten + ": số lượng vé điểm đến (SoLuongVeDDDV) phải > 0.");
                if (r["SoLuongDVDK"] != null && IntVal(r["SoLuongDVDK"], 0) <= 0)
                    warns.Add("R15: " + ten + ": SoLuongDVDK phải > 0.");

                if (string.IsNullOrEmpty(ngayStr) || string.IsNullOrEmpty(denStr))
                {
                    warns.Add(ten + ": chưa được xếp lịch (hãy bấm Tối ưu lộ trình).");
                }
                else
                {
                    int den = ToPhut(denStr);
                    int di = den + IntVal(r["ThoiLuongThamQuan"], 60);
                    string diStr = FmtPhut(di);
                    int mo = ToPhut(r["GioMo"]);
                    int dong = ToPhut(r["GioDong"]);
                    if (den < mo || den > dong)
                    {
                        warns.Add(string.Format("R12: {0}: giờ đến {1} nằm ngoài giờ mở cửa ({2}-{3}).",
                            ten, denStr, r["GioMo"], r["GioDong"]));
                    }
                    else if (di > dong)
                    {
                        warns.Add(string.Format("{0}: thời gian tham quan {1}-{2} vượt quá giờ đóng cửa ({3}).",
                            ten, denStr, diStr, r["GioDong"]));
                    }
                    DateTime ng = ParseDate(ngayStr, ngayBD);
                    if (ng < ngayBD || ng > ngayKT)
                        warns.Add(string.Format("R12: {0}: ngày tham quan {1} nằm ngoài khoảng [{2} – {3}].",
                            ten, FmtDateVn(ngayStr), FmtDateVn(lt["NgayBD"]), FmtDateVn(lt["NgayKT"])));
                    if (prevNgay == ngayStr && den < prevDi)
                        warns.Add(ten + ": trùng giờ với điểm đến trước đó.");
                    if (di > GioKetThucPhut)
                        warns.Add(ten + ": kết thúc quá muộn (sau 22:00).");
                    prevNgay = ngayStr;
                    prevDi = di;
                }
            }
            return warns;
        }

        public static int TuDongChonDiemDen(SqliteDb db, string maLT, int soDiemNgay, string maLoaiUuTien = "", int tongSoDiem = 0)
        {
            var lt = db.QueryOne("SELECT NgayBD, NgayKT FROM LichTrinh WHERE MaLT=?", maLT);
            if (lt == null) return 0;

            int soNgay = Math.Max(1, (ParseDate(lt["NgayKT"], DateTime.Today) - ParseDate(lt["NgayBD"], DateTime.Today)).Days + 1);
            string uuTien = (maLoaiUuTien ?? "").Trim();
            double hLat = StartLat;
            double hLng = StartLng;

            int dangCo = IntVal(db.Scalar("SELECT COUNT(*) FROM ChiTietLichTrinh WHERE MaLT=?", maLT), 0);
            int targetTotal = tongSoDiem > 0 ? Math.Max(1, tongSoDiem) : soNgay * Math.Max(1, soDiemNgay);
            int can = targetTotal - dangCo;
            if (can <= 0) return 0;

            var cands = db.Query(
                "SELECT MaDDDV, MaLoaiDDDV, ShapeDDDV FROM DiemDenDichVu " +
                "WHERE MaDDDV NOT IN (SELECT MaDDDV FROM ChiTietLichTrinh WHERE MaLT=?)", maLT)
                .Select(r =>
                {
                    double dLat, dLng;
                    ParsePointOrDefault(r["ShapeDDDV"], hLat, hLng, out dLat, out dLng);
                    return new
                    {
                        Ma = Convert.ToString(r["MaDDDV"]),
                        Loai = Convert.ToString(r["MaLoaiDDDV"]),
                        Dist = KcChimBay(hLat, hLng, dLat, dLng)
                    };
                })
                .OrderBy(x => x.Dist)
                .ToList();

            if (cands.Count == 0) return 0;

            List<string> types = new List<string>();
            if (!string.IsNullOrEmpty(uuTien)) types.Add(uuTien);
            foreach (var r in db.Query("SELECT MaLoaiDDDV FROM LoaiDDDV ORDER BY MaLoaiDDDV"))
            {
                string t = Convert.ToString(r["MaLoaiDDDV"]);
                if (!string.Equals(t, uuTien, StringComparison.OrdinalIgnoreCase)) types.Add(t);
            }

            int nextTT = IntVal(db.Scalar("SELECT COALESCE(MAX(ThuTu),0) FROM ChiTietLichTrinh WHERE MaLT=?", maLT), 0);
            HashSet<string> used = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            int added = 0;
            db.RunTransaction(tx =>
            {
                for (int round = 0; round < 50 && added < can && used.Count < cands.Count; round++)
                {
                    for (int r = 0; r < types.Count && added < can; r++)
                    {
                        int reps = (r == 0 && !string.IsNullOrEmpty(uuTien)) ? 2 : 1;
                        for (int k = 0; k < reps && added < can; k++)
                        {
                            var pick = cands.FirstOrDefault(c => !used.Contains(c.Ma) && string.Equals(c.Loai, types[r], StringComparison.OrdinalIgnoreCase));
                            if (pick != null)
                            {
                                used.Add(pick.Ma);
                                nextTT++;
                                tx.Execute(
                                    "INSERT INTO ChiTietLichTrinh (MaLT, MaDDDV, ThuTu, SoLuongVeDDDV) VALUES (?,?,?,1)",
                                    maLT, pick.Ma, nextTT);
                                added++;
                            }
                        }
                    }
                }
            });
            return added;
        }

        // =====================================================================
        // PURE IN-MEMORY PREVIEW ALGORITHMS (ZERO DATABASE WRITES)
        // =====================================================================

        private static string DictStr(Dictionary<string, object> d, string key, string def = "")
        {
            if (d == null || !d.ContainsKey(key) || d[key] == null) return def;
            string s = Convert.ToString(d[key]).Trim();
            return string.IsNullOrEmpty(s) ? def : s;
        }

        private static Dictionary<string, object> CloneStop(Dictionary<string, object> src)
        {
            var dst = new Dictionary<string, object>(StringComparer.OrdinalIgnoreCase);
            if (src != null)
            {
                foreach (var kv in src) dst[kv.Key] = kv.Value;
            }
            return dst;
        }

        public static List<Dictionary<string, object>> EnrichDraftStops(SqliteDb db, List<Dictionary<string, object>> rawStops)
        {
            var ddRows = db.Query(
                "SELECT d.MaDDDV, d.MaLoaiDDDV, d.MaXP, d.TenDDDV, d.GioMo, d.GioDong, d.ShapeDDDV, COALESCE(d.GiaVe, 0) AS GiaVe, " +
                "l.TenLoaiDDDV, l.ThoiLuongThamQuan, x.TenXP " +
                "FROM (DiemDenDichVu d INNER JOIN LoaiDDDV l ON d.MaLoaiDDDV=l.MaLoaiDDDV) INNER JOIN XaPhuong x ON d.MaXP=x.MaXP");
            var ddMap = new Dictionary<string, Dictionary<string, object>>(StringComparer.OrdinalIgnoreCase);
            foreach (var r in ddRows)
            {
                double lat, lon;
                ParsePointOrDefault(r["ShapeDDDV"], StartLat, StartLng, out lat, out lon);
                r["ViDo"] = lat;
                r["KinhDo"] = lon;
                int moMin = ToPhut(r["GioMo"]);
                int dongMin = ToPhut(r["GioDong"]);
                r["SoGioMoCua"] = dongMin > moMin ? Math.Round((dongMin - moMin) / 60.0, 2) : 0.0;
                ddMap[Convert.ToString(r["MaDDDV"])] = r;
            }

            var dvRows = db.Query(
                "SELECT dv.MaDVDK, dv.TenDVDK, l.TenLoaiDVDK, COALESCE(l.ChiPhi, 0) AS ChiPhi " +
                "FROM DVDiKem dv INNER JOIN LoaiDVDK l ON dv.MaLoaiDVDK=l.MaLoaiDVDK");
            var dvMap = new Dictionary<string, Dictionary<string, object>>(StringComparer.OrdinalIgnoreCase);
            foreach (var r in dvRows)
                dvMap[Convert.ToString(r["MaDVDK"])] = r;

            var result = new List<Dictionary<string, object>>();
            var seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            if (rawStops == null) return result;

            foreach (var s0 in rawStops)
            {
                string maDD = DictStr(s0, "MaDDDV");
                if (string.IsNullOrEmpty(maDD) || !ddMap.ContainsKey(maDD) || seen.Contains(maDD)) continue;
                seen.Add(maDD);

                var s = CloneStop(s0);
                var dd = ddMap[maDD];
                double giaVe = Math.Round(Dbl(dd["GiaVe"], 0.0), 0);
                int slVe = IntVal(s.ContainsKey("SoLuongVeDDDV") ? s["SoLuongVeDDDV"] : null, 1);
                if (slVe <= 0) slVe = 1;
                double thanhTienVe = Math.Round(slVe * giaVe, 0);

                var dvDiKems = NormalizeStopDvDiKems(s, dvMap, null);
                double thanhTienDv = 0.0;
                int totalDvQty = 0;
                var dvNames = new List<string>();
                foreach (var dvItem in dvDiKems)
                {
                    int qDv = IntVal(dvItem["SoLuongDVDK"], 1);
                    totalDvQty += qDv;
                    thanhTienDv += Dbl(dvItem["ThanhTienDVDK"], 0.0);
                    dvNames.Add(Convert.ToString(dvItem["TenDVDK"] ?? dvItem["MaDVDK"]) + " ×" + qDv);
                }
                thanhTienDv = Math.Round(thanhTienDv, 0);
                var firstDv = dvDiKems.Count > 0 ? dvDiKems[0] : null;
                string maDv = firstDv != null ? Convert.ToString(firstDv["MaDVDK"] ?? "") : "";
                string tenDv = string.Join(", ", dvNames);
                int slDv = totalDvQty;
                double donGiaDv = totalDvQty > 0 ? Math.Round(thanhTienDv / totalDvQty, 0) : 0.0;

                s["MaDDDV"] = Convert.ToString(dd["MaDDDV"]);
                s["TenDDDV"] = dd["TenDDDV"];
                s["MaLoaiDDDV"] = dd["MaLoaiDDDV"];
                s["GioMo"] = dd["GioMo"];
                s["GioDong"] = dd["GioDong"];
                s["ShapeDDDV"] = dd["ShapeDDDV"];
                s["GiaVe"] = giaVe;
                s["ViDo"] = dd["ViDo"];
                s["KinhDo"] = dd["KinhDo"];
                s["SoGioMoCua"] = dd["SoGioMoCua"];
                s["TenLoaiDDDV"] = dd["TenLoaiDDDV"];
                s["ThoiLuongThamQuan"] = dd["ThoiLuongThamQuan"];
                s["MaXP"] = dd["MaXP"];
                s["TenXP"] = dd["TenXP"];

                s["SoLuongVeDDDV"] = slVe;
                s["ThanhTienVe"] = thanhTienVe;
                s["dvDiKems"] = dvDiKems;
                s["MaDVDK"] = string.IsNullOrEmpty(maDv) ? null : (object)maDv;
                s["TenDVDK"] = tenDv;
                s["TenLoaiDVDK"] = firstDv != null ? Convert.ToString(firstDv["TenLoaiDVDK"] ?? "") : "";
                s["SoLuongDVDK"] = totalDvQty > 0 ? (object)totalDvQty : null;
                s["DonGiaDVDK"] = donGiaDv;
                s["ChiPhi"] = donGiaDv;
                s["ThanhTienDVDK"] = thanhTienDv;
                s["TongThanhTien"] = Math.Round(thanhTienVe + thanhTienDv, 0);

                string ng = DictStr(s, "NgayThamQuan");
                string gd = DictStr(s, "GioDen");
                if (!string.IsNullOrEmpty(gd))
                {
                    int tl = Math.Max(1, IntVal(dd["ThoiLuongThamQuan"], 60));
                    s["GioDi"] = FmtPhut(ToPhut(gd) + tl);
                }
                else
                {
                    s["GioDi"] = "";
                }
                s["TrangThai"] = ComputeStopStatus(ng, gd);
                s["GhiChu"] = ComputeStopGhiChu(slVe, thanhTienVe, maDv, tenDv, slDv, dvDiKems);

                result.Add(s);
            }

            result.Sort((a, b) =>
            {
                int ta = IntVal(a.ContainsKey("ThuTu") ? a["ThuTu"] : null, 999);
                int tb = IntVal(b.ContainsKey("ThuTu") ? b["ThuTu"] : null, 999);
                if (ta != tb) return ta.CompareTo(tb);
                int cNg = string.Compare(DictStr(a, "NgayThamQuan"), DictStr(b, "NgayThamQuan"), StringComparison.Ordinal);
                if (cNg != 0) return cNg;
                int cGd = string.Compare(DictStr(a, "GioDen"), DictStr(b, "GioDen"), StringComparison.Ordinal);
                if (cGd != 0) return cGd;
                return string.Compare(DictStr(a, "MaDDDV"), DictStr(b, "MaDDDV"), StringComparison.Ordinal);
            });
            return result;
        }

        public static double ComputeDraftTicketTotal(List<Dictionary<string, object>> stops)
        {
            double ve = 0.0;
            if (stops == null) return 0.0;
            foreach (var s in stops)
            {
                int slVe = IntVal(s.ContainsKey("SoLuongVeDDDV") ? s["SoLuongVeDDDV"] : 1, 1);
                if (slVe <= 0) slVe = 1;
                double giaVe = Dbl(s.ContainsKey("GiaVe") ? s["GiaVe"] : 0, 0.0);
                ve += slVe * giaVe;
            }
            return Math.Round(ve, 0);
        }

        public static double ComputeDraftServiceTotal(List<Dictionary<string, object>> stops)
        {
            double dv = 0.0;
            if (stops == null) return 0.0;
            foreach (var s in stops)
            {
                var dvIe = (s.ContainsKey("dvDiKems") ? s["dvDiKems"] : null) as System.Collections.IEnumerable;
                if (dvIe != null && !(s["dvDiKems"] is string))
                {
                    foreach (var obj in dvIe)
                    {
                        var d = obj as IDictionary<string, object>;
                        if (d == null) continue;
                        int q = IntVal(d.ContainsKey("SoLuongDVDK") ? d["SoLuongDVDK"] : 0, 0);
                        double p = Dbl(d.ContainsKey("ChiPhi") ? d["ChiPhi"] : (d.ContainsKey("DonGiaDVDK") ? d["DonGiaDVDK"] : 0), 0.0);
                        if (q > 0) dv += q * p;
                    }
                    continue;
                }
                string maDv = DictStr(s, "MaDVDK");
                if (!string.IsNullOrEmpty(maDv))
                {
                    int slDv = IntVal(s.ContainsKey("SoLuongDVDK") ? s["SoLuongDVDK"] : 0, 0);
                    double donGia = Dbl(s.ContainsKey("DonGiaDVDK") ? s["DonGiaDVDK"] : (s.ContainsKey("ChiPhi") ? s["ChiPhi"] : 0), 0.0);
                    if (slDv > 0) dv += slDv * donGia;
                }
            }
            return Math.Round(dv, 0);
        }

        public static int ComputeDraftVisitMinutes(List<Dictionary<string, object>> stops)
        {
            int mins = 0;
            if (stops == null) return 0;
            foreach (var s in stops)
            {
                mins += Math.Max(0, IntVal(s.ContainsKey("ThoiLuongThamQuan") ? s["ThoiLuongThamQuan"] : 0, 0));
            }
            return mins;
        }

        public static double ComputeDraftTotalCost(List<Dictionary<string, object>> stops)
        {
            return Math.Round(ComputeDraftTicketTotal(stops) + ComputeDraftServiceTotal(stops), 0);
        }

        public static void RecalcDraftMetrics(Dictionary<string, object> draft, List<Dictionary<string, object>> stops,
                                              out double tongKm, out string shapeLT)
        {
            double hLat = StartLat;
            double hLng = StartLng;
            if (draft != null)
            {
                double dLat = Dbl(draft.ContainsKey("startLat") ? draft["startLat"] : (draft.ContainsKey("XP_ViDo") ? draft["XP_ViDo"] : StartLat), StartLat);
                double dLng = Dbl(draft.ContainsKey("startLng") ? draft["startLng"] : (draft.ContainsKey("XP_KinhDo") ? draft["XP_KinhDo"] : StartLng), StartLng);
                if (GisEngine.IsValidNhaTrangCoord(dLat, dLng)) { hLat = dLat; hLng = dLng; }
            }

            var scheduled = stops
                .Where(s => !string.IsNullOrEmpty(DictStr(s, "NgayThamQuan")))
                .OrderBy(s => DictStr(s, "NgayThamQuan"))
                .ThenBy(s => IntVal(s.ContainsKey("ThuTu") ? s["ThuTu"] : 999, 999))
                .ThenBy(s => DictStr(s, "GioDen"))
                .ToList();

            foreach (var s in stops)
            {
                s["KhoangCach"] = 0.0;
                string gd = DictStr(s, "GioDen");
                string ng = DictStr(s, "NgayThamQuan");
                if (!string.IsNullOrEmpty(gd))
                    s["GioDi"] = FmtPhut(ToPhut(gd) + Math.Max(1, IntVal(s.ContainsKey("ThoiLuongThamQuan") ? s["ThoiLuongThamQuan"] : 60, 60)));
                s["TrangThai"] = ComputeStopStatus(ng, gd);
            }

            double la = hLat, ln = hLng, tong = 0.0;
            string prevNg = null;
            StringBuilder shp = new StringBuilder();
            shp.AppendFormat(CultureInfo.InvariantCulture, "{0:0.0000} {1:0.0000}", hLng, hLat);

            foreach (var s in scheduled)
            {
                string ng = DictStr(s, "NgayThamQuan");
                if (prevNg != null && prevNg != ng)
                {
                    tong += KcDuong(la, ln, hLat, hLng);
                    la = hLat; ln = hLng;
                    shp.AppendFormat(CultureInfo.InvariantCulture, ", {0:0.0000} {1:0.0000}", hLng, hLat);
                }
                double vLat = Dbl(s.ContainsKey("ViDo") ? s["ViDo"] : hLat, hLat);
                double vLng = Dbl(s.ContainsKey("KinhDo") ? s["KinhDo"] : hLng, hLng);
                double km = KcDuong(la, ln, vLat, vLng);
                s["KhoangCach"] = km;
                tong += km;
                la = vLat; ln = vLng; prevNg = ng;
                shp.AppendFormat(CultureInfo.InvariantCulture, ", {0:0.0000} {1:0.0000}", ln, la);
            }

            if (scheduled.Count > 0)
            {
                tong += KcDuong(la, ln, hLat, hLng);
                tong = Math.Round(tong, 2);
                shp.AppendFormat(CultureInfo.InvariantCulture, ", {0:0.0000} {1:0.0000}", hLng, hLat);
            }
            else
            {
                tong = 0.0;
            }

            if (scheduled.Count > 0 && tong > 0)
            {
                tongKm = tong;
                shapeLT = "LINESTRING(" + shp + ")";
            }
            else
            {
                tongKm = 0.0;
                shapeLT = null;
            }
        }

        public static List<string> PreviewCheckConflicts(Dictionary<string, object> draft, List<Dictionary<string, object>> stops)
        {
            List<string> warns = new List<string>();
            DateTime ngayBD = ParseDate(draft != null && draft.ContainsKey("NgayBD") ? draft["NgayBD"] : null, DateTime.Today);
            DateTime ngayKT = ParseDate(draft != null && draft.ContainsKey("NgayKT") ? draft["NgayKT"] : null, ngayBD);
            if (ngayKT < ngayBD)
                warns.Add("R1: Ngày kết thúc đang nhỏ hơn ngày bắt đầu.");

            var active = stops
                .OrderBy(s => DictStr(s, "NgayThamQuan"))
                .ThenBy(s => IntVal(s.ContainsKey("ThuTu") ? s["ThuTu"] : 999, 999))
                .ThenBy(s => DictStr(s, "GioDen"))
                .ToList();

            string prevNgay = null;
            int prevDi = -1;
            foreach (var r in active)
            {
                string ten = DictStr(r, "TenDDDV", DictStr(r, "MaDDDV"));
                string ngayStr = DictStr(r, "NgayThamQuan");
                string denStr = DictStr(r, "GioDen");
                int slVe = IntVal(r.ContainsKey("SoLuongVeDDDV") ? r["SoLuongVeDDDV"] : 1, 1);
                if (slVe <= 0)
                    warns.Add("R12: " + ten + ": số lượng vé (SoLuongVeDDDV) phải > 0.");
                var dvIe = (r.ContainsKey("dvDiKems") ? r["dvDiKems"] : null) as System.Collections.IEnumerable;
                if (dvIe != null && !(r["dvDiKems"] is string))
                {
                    foreach (var obj in dvIe)
                    {
                        var d = obj as IDictionary<string, object>;
                        if (d == null) continue;
                        if (IntVal(d.ContainsKey("SoLuongDVDK") ? d["SoLuongDVDK"] : 0, 0) <= 0)
                            warns.Add("R15: " + ten + ": số lượng dịch vụ đi kèm (SoLuongDVDK) phải > 0.");
                    }
                }
                else
                {
                    string maDv = DictStr(r, "MaDVDK");
                    int slDv = IntVal(r.ContainsKey("SoLuongDVDK") ? r["SoLuongDVDK"] : 0, 0);
                    if (!string.IsNullOrEmpty(maDv) && slDv <= 0)
                        warns.Add("R15: " + ten + ": số lượng dịch vụ đi kèm (SoLuongDVDK) phải > 0.");
                }

                if (string.IsNullOrEmpty(ngayStr) || string.IsNullOrEmpty(denStr))
                {
                    warns.Add(ten + ": chưa được xếp lịch (hãy bấm Tối ưu lộ trình).");
                }
                else
                {
                    int den = ToPhut(denStr);
                    int tl = Math.Max(1, IntVal(r.ContainsKey("ThoiLuongThamQuan") ? r["ThoiLuongThamQuan"] : 60, 60));
                    int di = den + tl;
                    string diStr = FmtPhut(di);
                    int mo = ToPhut(r.ContainsKey("GioMo") ? r["GioMo"] : null);
                    int dong = ToPhut(r.ContainsKey("GioDong") ? r["GioDong"] : null);
                    if (den < mo || den > dong)
                    {
                        warns.Add(string.Format("R12: {0}: giờ đến {1} nằm ngoài giờ mở cửa ({2}-{3}).",
                            ten, denStr, DictStr(r, "GioMo"), DictStr(r, "GioDong")));
                    }
                    else if (di > dong)
                    {
                        warns.Add(string.Format("{0}: thời gian tham quan {1}-{2} vượt quá giờ đóng cửa ({3}).",
                            ten, denStr, diStr, DictStr(r, "GioDong")));
                    }
                    DateTime ng = ParseDate(ngayStr, ngayBD);
                    if (ng < ngayBD || ng > ngayKT)
                        warns.Add(string.Format("R12: {0}: ngày tham quan {1} nằm ngoài thời gian chuyến đi.", ten, FmtDateVn(ngayStr)));
                    if (prevNgay == ngayStr && den < prevDi)
                        warns.Add(ten + ": trùng giờ với điểm đến trước đó.");
                    if (di > GioKetThucPhut)
                        warns.Add(ten + ": kết thúc quá muộn (sau 22:00).");
                    prevNgay = ngayStr;
                    prevDi = di;
                }
            }
            return warns;
        }

        public static int PreviewAutoPick(SqliteDb db, Dictionary<string, object> draft,
                                          List<Dictionary<string, object>> stops, int soDiemNgay, int tongSoDiem = 0, string maLoaiUuTien = "")
        {
            DateTime bd = ParseDate(draft != null && draft.ContainsKey("NgayBD") ? draft["NgayBD"] : null, DateTime.Today);
            DateTime kt = ParseDate(draft != null && draft.ContainsKey("NgayKT") ? draft["NgayKT"] : null, bd);
            int soNgay = Math.Max(1, (kt - bd).Days + 1);
            string uuTien = (maLoaiUuTien ?? "").Trim();
            if (string.IsNullOrEmpty(uuTien) && draft != null) uuTien = DictStr(draft, "MaLoaiUuTien");
            double hLat = StartLat;
            double hLng = StartLng;

            var existingIds = new HashSet<string>(stops.Select(s => DictStr(s, "MaDDDV")), StringComparer.OrdinalIgnoreCase);
            int dangCo = stops.Count;
            int targetTotal = tongSoDiem > 0 ? Math.Max(1, tongSoDiem) : soNgay * Math.Max(1, soDiemNgay);
            int can = targetTotal - dangCo;
            if (can <= 0) return 0;

            var cands = db.Query("SELECT MaDDDV, MaLoaiDDDV, ShapeDDDV FROM DiemDenDichVu")
                .Where(r => !existingIds.Contains(Convert.ToString(r["MaDDDV"])))
                .Select(r =>
                {
                    double dLat, dLng;
                    ParsePointOrDefault(r["ShapeDDDV"], hLat, hLng, out dLat, out dLng);
                    return new
                    {
                        Ma = Convert.ToString(r["MaDDDV"]),
                        Loai = Convert.ToString(r["MaLoaiDDDV"]),
                        Dist = KcChimBay(hLat, hLng, dLat, dLng)
                    };
                })
                .OrderBy(x => x.Dist)
                .ToList();

            if (cands.Count == 0) return 0;

            List<string> types = new List<string>();
            if (!string.IsNullOrEmpty(uuTien)) types.Add(uuTien);
            foreach (var r in db.Query("SELECT MaLoaiDDDV FROM LoaiDDDV ORDER BY MaLoaiDDDV"))
            {
                string t = Convert.ToString(r["MaLoaiDDDV"]);
                if (!string.Equals(t, uuTien, StringComparison.OrdinalIgnoreCase)) types.Add(t);
            }

            int nextTT = stops.Count == 0 ? 0 : stops.Max(s => IntVal(s.ContainsKey("ThuTu") ? s["ThuTu"] : 0, 0));
            HashSet<string> used = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            int added = 0;
            // Pass 1: Strictly prioritize requested category (uuTien) if provided
            if (!string.IsNullOrEmpty(uuTien))
            {
                foreach (var c in cands.Where(c => string.Equals(c.Loai, uuTien, StringComparison.OrdinalIgnoreCase)))
                {
                    if (added >= can) break;
                    if (!used.Add(c.Ma)) continue;
                    nextTT++;
                    stops.Add(new Dictionary<string, object> { { "MaDDDV", c.Ma }, { "ThuTu", nextTT }, { "SoLuongVeDDDV", 1 } });
                    added++;
                }
            }
            // Pass 2: Round-robin across categories so fallback always fills to requested total
            for (int round = 0; round < 50 && added < can && used.Count < cands.Count; round++)
            {
                for (int r = 0; r < types.Count && added < can; r++)
                {
                    var pick = cands.FirstOrDefault(c => !used.Contains(c.Ma) && string.Equals(c.Loai, types[r], StringComparison.OrdinalIgnoreCase));
                    if (pick != null)
                    {
                        used.Add(pick.Ma);
                        nextTT++;
                        stops.Add(new Dictionary<string, object>
                        {
                            { "MaDDDV", pick.Ma },
                            { "ThuTu", nextTT },
                            { "SoLuongVeDDDV", 1 }
                        });
                        added++;
                    }
                }
            }
            return added;
        }

        public static int EstimateAutoDays(List<Dictionary<string, object>> stops, string transportMode = "car", string pacing = "balanced")
        {
            int total = stops != null ? stops.Count : 0;
            if (total == 0) return 1;
            double speed = transportMode == "walk" ? 5.2 : transportMode == "taxi" ? 34.0 : transportMode == "motorbike" ? 32.0 : 28.0;
            int bufferMin = pacing == "relaxed" ? 20 : pacing == "intensive" ? 4 : 10;
            int dayStartMin = 480;
            const int dayEndMin = 1320;
            int maxStopsPerDay = pacing == "relaxed" ? 3 : pacing == "intensive" ? 6 : 4;
            int maxActiveMinPerDay = pacing == "relaxed" ? 360 : pacing == "intensive" ? 600 : 480;
            var remaining = new List<Dictionary<string, object>>(stops);
            int days = 0;
            while (remaining.Count > 0 && days < total + 2)
            {
                days++;
                int clock = dayStartMin;
                double curLat = StartLat, curLng = StartLng;
                int placed = 0, activeMin = 0;
                bool progress = true;
                while (progress && remaining.Count > 0 && placed < maxStopsPerDay)
                {
                    progress = false;
                    int bestIdx = -1;
                    double bestScore = double.MaxValue;
                    for (int i = 0; i < remaining.Count; i++)
                    {
                        var r = remaining[i];
                        double lat = Dbl(r.ContainsKey("ViDo") ? r["ViDo"] : StartLat, StartLat);
                        double lng = Dbl(r.ContainsKey("KinhDo") ? r["KinhDo"] : StartLng, StartLng);
                        int mo = ToPhut(r.ContainsKey("GioMo") ? r["GioMo"] : null); if (mo <= 0) mo = 360;
                        int dong = ToPhut(r.ContainsKey("GioDong") ? r["GioDong"] : null); if (dong <= mo) dong = 1439;
                        int tl = Math.Max(15, IntVal(r.ContainsKey("ThoiLuongThamQuan") ? r["ThoiLuongThamQuan"] : 60, 60));
                        double dist = KcDuong(curLat, curLng, lat, lng);
                        int travelMin = Math.Max(4, (int)Math.Round((dist / speed) * 60.0));
                        int arr = Math.Max(mo, clock + (placed == 0 ? travelMin : bufferMin + travelMin));
                        int dep = arr + tl;
                        if (dep <= dong && dep <= dayEndMin && activeMin + tl <= maxActiveMinPerDay)
                        {
                            double score = dist * 1.4 + Math.Max(0, arr - (clock + travelMin)) * 0.6 + Math.Max(0, dong - dep) * 0.05;
                            if (score < bestScore) { bestScore = score; bestIdx = i; }
                        }
                    }
                    if (bestIdx >= 0)
                    {
                        var chosen = remaining[bestIdx];
                        remaining.RemoveAt(bestIdx);
                        double lat = Dbl(chosen.ContainsKey("ViDo") ? chosen["ViDo"] : StartLat, StartLat);
                        double lng = Dbl(chosen.ContainsKey("KinhDo") ? chosen["KinhDo"] : StartLng, StartLng);
                        int mo = ToPhut(chosen.ContainsKey("GioMo") ? chosen["GioMo"] : null); if (mo <= 0) mo = 360;
                        int tl = Math.Max(15, IntVal(chosen.ContainsKey("ThoiLuongThamQuan") ? chosen["ThoiLuongThamQuan"] : 60, 60));
                        double dist = KcDuong(curLat, curLng, lat, lng);
                        int travelMin = Math.Max(4, (int)Math.Round((dist / speed) * 60.0));
                        int arr = Math.Max(mo, clock + (placed == 0 ? travelMin : bufferMin + travelMin));
                        clock = arr + tl;
                        curLat = lat; curLng = lng;
                        placed++; activeMin += tl; progress = true;
                    }
                }
                if (placed == 0) remaining.RemoveAt(0);
            }
            return Math.Max(1, Math.Min(27, days));
        }

        public static string PreviewOptimize(SqliteDb db, Dictionary<string, object> draft,
                                             List<Dictionary<string, object>> stops,
                                             out double tongKm, out string shapeLT,
                                             string tuThoiDiemIso = null)
        {
            DateTime ngayBD = ParseDate(draft != null && draft.ContainsKey("NgayBD") ? draft["NgayBD"] : null, DateTime.Today);
            DateTime ngayKT = ParseDate(draft != null && draft.ContainsKey("NgayKT") ? draft["NgayKT"] : null, ngayBD);
            int gioBD = DefaultStartMinutes;
            if (draft != null && draft.ContainsKey("GioBatDau"))
            {
                int parsedBd = ToPhut(draft["GioBatDau"]);
                if (parsedBd > 0) gioBD = parsedBd;
            }
            double hLat = StartLat;
            double hLng = StartLng;
            if (draft != null)
            {
                double dLat = Dbl(draft.ContainsKey("startLat") ? draft["startLat"] : (draft.ContainsKey("XP_ViDo") ? draft["XP_ViDo"] : StartLat), StartLat);
                double dLng = Dbl(draft.ContainsKey("startLng") ? draft["startLng"] : (draft.ContainsKey("XP_KinhDo") ? draft["XP_KinhDo"] : StartLng), StartLng);
                if (GisEngine.IsValidNhaTrangCoord(dLat, dLng)) { hLat = dLat; hLng = dLng; }
            }

            DateTime ngay = ngayBD;
            int t = gioBD;
            double curLat = hLat, curLng = hLng;
            bool coTD = !string.IsNullOrWhiteSpace(tuThoiDiemIso);
            string cutDateIso = FmtDateIso(ngayBD);
            int cutMin = gioBD;
            if (coTD)
            {
                DateTime tdDate = ParseDate(tuThoiDiemIso, ngayBD);
                int tdMin = ToPhut(tuThoiDiemIso);
                if (tdDate >= ngayBD)
                {
                    ngay = tdDate <= ngayKT ? tdDate : ngayKT;
                    if (tdMin > gioBD && ngay == tdDate) t = tdMin;
                    cutDateIso = FmtDateIso(ngay);
                    cutMin = t;
                    var prev = stops
                        .Where(s =>
                        {
                            string ngStr = DictStr(s, "NgayThamQuan");
                            string gdStr = DictStr(s, "GioDen");
                            return ngStr == cutDateIso && !string.IsNullOrEmpty(gdStr) && ToPhut(gdStr) < cutMin;
                        })
                        .OrderByDescending(s => DictStr(s, "GioDi"))
                        .FirstOrDefault();
                    if (prev != null)
                    {
                        curLat = Dbl(prev.ContainsKey("ViDo") ? prev["ViDo"] : hLat, hLat);
                        curLng = Dbl(prev.ContainsKey("KinhDo") ? prev["KinhDo"] : hLng, hLng);
                    }
                }
                else
                {
                    coTD = false;
                }
            }

            DateTime ngay0 = ngay;
            int t0 = t;
            double lat0 = curLat, lng0 = curLng;

            var fixedSet = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            int thuTu = 0;
            if (coTD)
            {
                foreach (var s in stops)
                {
                    string ngStr = DictStr(s, "NgayThamQuan");
                    string gdStr = DictStr(s, "GioDen");
                    if (!string.IsNullOrEmpty(ngStr) && !string.IsNullOrEmpty(gdStr) &&
                        (string.Compare(ngStr, cutDateIso, StringComparison.Ordinal) < 0 ||
                         (ngStr == cutDateIso && ToPhut(gdStr) < cutMin)))
                    {
                        fixedSet.Add(DictStr(s, "MaDDDV"));
                        int v = IntVal(s.ContainsKey("ThuTu") ? s["ThuTu"] : 0, 0);
                        if (v > thuTu) thuTu = v;
                    }
                }
            }

            var pendingStops = stops.Where(s => !fixedSet.Contains(DictStr(s, "MaDDDV"))).ToList();

            if (pendingStops.Count == 0)
            {
                RecalcDraftMetrics(draft, stops, out tongKm, out shapeLT);
                return "Lịch trình chưa có điểm đến nào cần sắp xếp.";
            }

            List<StopNode> p = new List<StopNode>();
            foreach (var r in pendingStops)
            {
                int mo = ToPhut(r.ContainsKey("GioMo") ? r["GioMo"] : null);
                int dong = ToPhut(r.ContainsKey("GioDong") ? r["GioDong"] : null);
                if (dong <= mo) dong = 1439;
                p.Add(new StopNode
                {
                    Ma = DictStr(r, "MaDDDV"),
                    Ten = DictStr(r, "TenDDDV"),
                    Lat = Dbl(r.ContainsKey("ViDo") ? r["ViDo"] : StartLat, StartLat),
                    Lng = Dbl(r.ContainsKey("KinhDo") ? r["KinhDo"] : StartLng, StartLng),
                    Mo = mo,
                    Dong = dong,
                    ThoiLuong = Math.Max(15, IntVal(r.ContainsKey("ThoiLuongThamQuan") ? r["ThoiLuongThamQuan"] : 60, 60))
                });
            }

            StringBuilder canhBao = new StringBuilder();
            int conLai = p.Count;
            bool ngayMoi = (t == gioBD && Math.Abs(curLat - hLat) < 1e-9 && Math.Abs(curLng - hLng) < 1e-9);
            int placedOnDay = 0;
            int dayCap = (ngay < ngayKT) ? Math.Max(1, (int)Math.Ceiling((double)conLai / Math.Max(1, (ngayKT - ngay).Days + 1))) : conLai;

            while (conLai > 0)
            {
                int best = -1;
                double bestCost = double.MaxValue;
                for (int i = 0; i < p.Count; i++)
                {
                    if (p[i].Xep) continue;
                    double km = KcDuong(curLat, curLng, p[i].Lat, p[i].Lng);
                    int den = t + PhutDiChuyen(km);
                    if (den < p[i].Mo) den = p[i].Mo;
                    int kt = den + p[i].ThoiLuong;
                    if (kt <= p[i].Dong && kt <= GioKetThucPhut)
                    {
                        double cost = (den - t) + km * 1.5 + Math.Max(0, p[i].Dong - kt) * 0.08;
                        if (cost < bestCost) { bestCost = cost; best = i; }
                    }
                }
                if (best < 0 && ngay < ngayKT)
                {
                    // No feasible stop remains on this day -> start fresh next day (keeps balanced distribution)
                    ngay = ngay.AddDays(1);
                    t = gioBD;
                    curLat = hLat;
                    curLng = hLng;
                    ngayMoi = true;
                    placedOnDay = 0;
                    dayCap = (ngay < ngayKT) ? Math.Max(1, (int)Math.Ceiling((double)conLai / Math.Max(1, (ngayKT - ngay).Days + 1))) : conLai;
                    continue;
                }
                if (best < 0 && ngayMoi)
                {
                    double pickKm = double.MaxValue;
                    for (int i = 0; i < p.Count; i++)
                    {
                        if (p[i].Xep) continue;
                        double km = KcDuong(curLat, curLng, p[i].Lat, p[i].Lng);
                        if (km < pickKm) { pickKm = km; best = i; }
                    }
                    if (best >= 0) canhBao.AppendLine("  - " + p[best].Ten + ": khung giờ mở cửa không đủ cho thời lượng tham quan.");
                }
                if (best >= 0)
                {
                    double km = KcDuong(curLat, curLng, p[best].Lat, p[best].Lng);
                    int rawDen = t + PhutDiChuyen(km);
                    if (rawDen < p[best].Mo) rawDen = p[best].Mo;
                    int maxStart = Math.Max(p[best].Mo, p[best].Dong - p[best].ThoiLuong);
                    bool fitsWindow = (rawDen + p[best].ThoiLuong <= p[best].Dong && rawDen + p[best].ThoiLuong <= GioKetThucPhut);
                    int den = fitsWindow ? ClampArrivalToWindow(rawDen, p[best].Mo, maxStart) : Math.Min(Math.Min(rawDen, GioKetThucPhut), p[best].Dong);
                    int di = Math.Min(1439, den + p[best].ThoiLuong);
                    if (di < den) di = den;
                    thuTu++;
                    p[best].Xep = true;
                    p[best].Ngay = ngay;
                    p[best].Den = den;
                    p[best].Di = di;
                    p[best].ThuTu = thuTu;
                    t = di;
                    curLat = p[best].Lat;
                    curLng = p[best].Lng;
                    conLai--;
                    placedOnDay++;
                    ngayMoi = false;
                    if (conLai > 0 && ngay < ngayKT && placedOnDay >= dayCap)
                    {
                        ngay = ngay.AddDays(1);
                        t = gioBD;
                        curLat = hLat;
                        curLng = hLng;
                        ngayMoi = true;
                        placedOnDay = 0;
                        dayCap = (ngay < ngayKT) ? Math.Max(1, (int)Math.Ceiling((double)conLai / Math.Max(1, (ngayKT - ngay).Days + 1))) : conLai;
                    }
                }
                else if (ngay < ngayKT)
                {
                    ngay = ngay.AddDays(1);
                    t = gioBD;
                    curLat = hLat;
                    curLng = hLng;
                    ngayMoi = true;
                    placedOnDay = 0;
                    dayCap = (ngay < ngayKT) ? Math.Max(1, (int)Math.Ceiling((double)conLai / Math.Max(1, (ngayKT - ngay).Days + 1))) : conLai;
                }
                else
                {
                    for (int i = 0; i < p.Count; i++)
                    {
                        if (p[i].Xep) continue;
                        double km = KcDuong(curLat, curLng, p[i].Lat, p[i].Lng);
                        if (km < bestCost) { bestCost = km; best = i; }
                    }
                    if (best >= 0)
                    {
                        double km = KcDuong(curLat, curLng, p[best].Lat, p[best].Lng);
                        int rawDen = t + PhutDiChuyen(km);
                        if (rawDen < p[best].Mo) rawDen = p[best].Mo;
                        int den = Math.Min(Math.Min(rawDen, GioKetThucPhut), Math.Max(p[best].Mo, p[best].Dong - p[best].ThoiLuong));
                        if (den < t) den = t;
                        int di = Math.Min(1439, den + p[best].ThoiLuong);
                        if (di < den) di = den;
                        thuTu++;
                        p[best].Xep = true;
                        p[best].Ngay = ngay;
                        p[best].Den = den;
                        p[best].Di = di;
                        p[best].ThuTu = thuTu;
                        t = di;
                        curLat = p[best].Lat;
                        curLng = p[best].Lng;
                        conLai--;
                        ngayMoi = false;
                        canhBao.AppendLine("  - " + p[best].Ten + ": vượt quá sức chứa theo ngày (R12: giữ trong ngày cuối " + ngay.ToString("dd/MM/yyyy") + ").");
                    }
                }
            }

            // 2-opt improvement per day
            for (DateTime dd = ngay0; dd <= ngay; dd = dd.AddDays(1))
            {
                List<int> dayIndices = p
                    .Select((node, idx) => new { node, idx })
                    .Where(x => x.node.Ngay == dd)
                    .OrderBy(x => x.node.ThuTu)
                    .Select(x => x.idx)
                    .ToList();

                int m = dayIndices.Count;
                if (m >= 3)
                {
                    int[] s = dayIndices.ToArray();
                    double sLat = (dd == ngay0) ? lat0 : hLat;
                    double sLng = (dd == ngay0) ? lng0 : hLng;
                    int sT = (dd == ngay0) ? t0 : gioBD;
                    double baseKm;
                    if (MoPhong(p, s, sLat, sLng, sT, hLat, hLng, out baseKm, false))
                    {
                        bool improved = true;
                        while (improved)
                        {
                            improved = false;
                            for (int a = 0; a < m - 1; a++)
                            {
                                for (int b = a + 1; b < m; b++)
                                {
                                    int[] s2 = (int[])s.Clone();
                                    for (int j = 0; j <= b - a; j++)
                                        s2[a + j] = s[b - j];
                                    double kmMoi;
                                    if (MoPhong(p, s2, sLat, sLng, sT, hLat, hLng, out kmMoi, false) && kmMoi < baseKm - 0.01)
                                    {
                                        s = s2; baseKm = kmMoi; improved = true;
                                    }
                                }
                            }
                        }
                        double dummy;
                        MoPhong(p, s, sLat, sLng, sT, hLat, hLng, out dummy, true);
                        int minTT = s.Min(idx => p[idx].ThuTu);
                        for (int j = 0; j < m; j++)
                            p[s[j]].ThuTu = minTT + j;
                    }
                }
            }

            var nodeMap = p.ToDictionary(nd => nd.Ma, StringComparer.OrdinalIgnoreCase);
            foreach (var st in stops)
            {
                string ma = DictStr(st, "MaDDDV");
                if (nodeMap.ContainsKey(ma))
                {
                    var nd = nodeMap[ma];
                    st["ThuTu"] = nd.ThuTu;
                    st["NgayThamQuan"] = FmtDateIso(nd.Ngay);
                    st["GioDen"] = FmtPhut(nd.Den);
                    st["GioDi"] = FmtPhut(nd.Di);
                }
            }

            stops.Sort((a, b) =>
            {
                int ta = IntVal(a.ContainsKey("ThuTu") ? a["ThuTu"] : null, 999);
                int tb = IntVal(b.ContainsKey("ThuTu") ? b["ThuTu"] : null, 999);
                if (ta != tb) return ta.CompareTo(tb);
                int cNg = string.Compare(DictStr(a, "NgayThamQuan"), DictStr(b, "NgayThamQuan"), StringComparison.Ordinal);
                if (cNg != 0) return cNg;
                return string.Compare(DictStr(a, "GioDen"), DictStr(b, "GioDen"), StringComparison.Ordinal);
            });

            RecalcDraftMetrics(draft, stops, out tongKm, out shapeLT);

            int soNgay = (ngay - ngay0).Days + 1;
            StringBuilder kq = new StringBuilder();
            if (coTD)
                kq.AppendFormat("TÁI TỐI ƯU từ {0} {1}\n", ngay0.ToString("dd/MM/yyyy"), FmtPhut(t0));
            kq.AppendFormat("Đã tối ưu hóa {0} điểm đến ({1} ngày).\n", p.Count, soNgay);
            kq.AppendFormat(CultureInfo.InvariantCulture, "Tổng quãng đường dự kiến: {0:0.00} km.\n", tongKm);
            if (canhBao.Length > 0)
                kq.Append("\nCẢNH BÁO:\n").Append(canhBao.ToString());
            return kq.ToString();
        }
    }
}
