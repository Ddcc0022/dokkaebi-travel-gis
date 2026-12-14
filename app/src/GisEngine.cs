using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Text;
using System.Web.Script.Serialization;

namespace DokkaebiApp
{
    public static class GisEngine
    {
        private const double EarthRadiusKm = 6371.0;

        private sealed class WardInfo
        {
            public string MaXP;
            public string TenXP;
            public double ViDo;
            public double KinhDo;
            public string ShapeXP;
            public List<double[]> Polygon;
            public double AreaKm2;
            public double PerimeterKm;
        }

        // =====================================================================
        // WKT SPATIAL HELPERS (POINT / POLYGON / LINESTRING / BOUNDS)
        // =====================================================================
        public static bool IsValidNhaTrangCoord(double lat, double lon)
        {
            if (double.IsNaN(lat) || double.IsNaN(lon) || double.IsInfinity(lat) || double.IsInfinity(lon))
                return false;
            return lat >= 11.5 && lat <= 12.6 && lon >= 108.8 && lon <= 109.6;
        }

        public static bool TryParsePointWkt(string wkt, out double lat, out double lon)
        {
            lat = 0.0;
            lon = 0.0;
            if (string.IsNullOrWhiteSpace(wkt)) return false;

            string s = wkt.Trim();
            if (!s.StartsWith("POINT", StringComparison.OrdinalIgnoreCase)) return false;

            int open = s.IndexOf('(');
            int close = s.LastIndexOf(')');
            if (open < 5 || close <= open || close != s.Length - 1) return false;

            string prefix = s.Substring(5, open - 5).Trim();
            if (prefix.Length > 0) return false;

            string inner = s.Substring(open + 1, close - open - 1).Trim();
            if (inner.IndexOf('(') >= 0 || inner.IndexOf(')') >= 0 || inner.IndexOf(',') >= 0)
                return false;

            string[] tokens = inner.Split(new char[] { ' ', '\t', '\r', '\n' }, StringSplitOptions.RemoveEmptyEntries);
            if (tokens.Length != 2) return false;

            double parsedLon, parsedLat;
            if (!double.TryParse(tokens[0], NumberStyles.Float, CultureInfo.InvariantCulture, out parsedLon) ||
                !double.TryParse(tokens[1], NumberStyles.Float, CultureInfo.InvariantCulture, out parsedLat))
            {
                return false;
            }
            if (double.IsNaN(parsedLon) || double.IsNaN(parsedLat) || double.IsInfinity(parsedLon) || double.IsInfinity(parsedLat))
                return false;

            lon = parsedLon;
            lat = parsedLat;
            return true;
        }

        public static string FormatPointWkt(double lat, double lon)
        {
            return string.Format(CultureInfo.InvariantCulture, "POINT({0:0.0000##} {1:0.0000##})", lon, lat);
        }

        public static List<double[]> ParseWktPolygon(string wkt)
        {
            var ring = new List<double[]>();
            if (string.IsNullOrWhiteSpace(wkt)) return ring;

            string s = wkt.Trim();
            int idxPoly = s.IndexOf("POLYGON", StringComparison.OrdinalIgnoreCase);
            if (idxPoly < 0) return ring;

            int open1 = s.IndexOf('(', idxPoly);
            if (open1 < 0) return ring;
            int open2 = s.IndexOf('(', open1 + 1);
            int start = open2 >= 0 ? open2 + 1 : open1 + 1;
            int close = s.IndexOf(')', start);
            if (close < 0) close = s.Length;

            string inner = s.Substring(start, close - start);
            string[] pairs = inner.Split(new char[] { ',' }, StringSplitOptions.RemoveEmptyEntries);
            foreach (string pair in pairs)
            {
                string[] tokens = pair.Trim().Split(new char[] { ' ', '\t', '\r', '\n' }, StringSplitOptions.RemoveEmptyEntries);
                if (tokens.Length < 2) continue;
                double lng, lat;
                if (double.TryParse(tokens[0], NumberStyles.Float, CultureInfo.InvariantCulture, out lng) &&
                    double.TryParse(tokens[1], NumberStyles.Float, CultureInfo.InvariantCulture, out lat))
                {
                    if (!double.IsNaN(lng) && !double.IsNaN(lat) && !double.IsInfinity(lng) && !double.IsInfinity(lat))
                        ring.Add(new double[] { lat, lng });
                }
            }
            return ring;
        }

        public static bool ComputePolygonCentroid(string wkt, out double lat, out double lon)
        {
            lat = 0.0;
            lon = 0.0;
            var ring = ParseWktPolygon(wkt);
            if (ring == null || ring.Count < 3) return false;

            int m = ring.Count;
            if (Math.Abs(ring[0][0] - ring[m - 1][0]) < 1e-9 &&
                Math.Abs(ring[0][1] - ring[m - 1][1]) < 1e-9)
            {
                m--;
            }
            if (m < 3) return false;

            double signedArea2 = 0.0;
            double cx = 0.0;
            double cy = 0.0;
            for (int i = 0; i < m; i++)
            {
                int j = (i + 1) % m;
                double x0 = ring[i][1];
                double y0 = ring[i][0];
                double x1 = ring[j][1];
                double y1 = ring[j][0];
                double cross = x0 * y1 - x1 * y0;
                signedArea2 += cross;
                cx += (x0 + x1) * cross;
                cy += (y0 + y1) * cross;
            }

            if (Math.Abs(signedArea2) > 1e-12)
            {
                lon = Math.Round(cx / (3.0 * signedArea2), 6);
                lat = Math.Round(cy / (3.0 * signedArea2), 6);
                return true;
            }

            double sumLat = 0.0;
            double sumLon = 0.0;
            for (int i = 0; i < m; i++)
            {
                sumLat += ring[i][0];
                sumLon += ring[i][1];
            }
            lat = Math.Round(sumLat / m, 6);
            lon = Math.Round(sumLon / m, 6);
            return true;
        }

        public static bool ValidatePolygonWkt(string wkt, out string error)
        {
            error = "";
            if (string.IsNullOrWhiteSpace(wkt))
            {
                error = "R10: Hình học ShapeXP không được để trống (phải là WKT POLYGON((lon lat, ...))).";
                return false;
            }
            string s = wkt.Trim();
            if (!s.StartsWith("POLYGON", StringComparison.OrdinalIgnoreCase) || s.IndexOf("((") < 0 || !s.EndsWith("))"))
            {
                error = "R10: ShapeXP phải có định dạng WKT POLYGON((lon lat, ...)) hợp lệ.";
                return false;
            }
            var ring = ParseWktPolygon(s);
            if (ring.Count < 4)
            {
                error = "R10: Hình học POLYGON của Xã/Phường phải có tối thiểu 4 đỉnh tọa độ!";
                return false;
            }
            double cLat, cLon;
            if (!ComputePolygonCentroid(s, out cLat, out cLon) || !IsValidNhaTrangCoord(cLat, cLon))
            {
                error = "R10: Tâm đa giác ShapeXP của Xã/Phường phải nằm trong khu vực Nha Trang (11.5–12.6, 108.8–109.6)!";
                return false;
            }
            return true;
        }

        public static List<double[]> ParseWktLineString(string wkt)
        {
            var pts = new List<double[]>();
            if (string.IsNullOrWhiteSpace(wkt)) return pts;
            string s = wkt.Trim();
            int idx = s.IndexOf("LINESTRING", StringComparison.OrdinalIgnoreCase);
            if (idx < 0) return pts;
            int open = s.IndexOf('(', idx);
            int close = s.LastIndexOf(')');
            if (open < 0 || close <= open) return pts;
            string inner = s.Substring(open + 1, close - open - 1);
            string[] pairs = inner.Split(new char[] { ',' }, StringSplitOptions.RemoveEmptyEntries);
            foreach (string pair in pairs)
            {
                string[] tokens = pair.Trim().Split(new char[] { ' ', '\t', '\r', '\n' }, StringSplitOptions.RemoveEmptyEntries);
                if (tokens.Length < 2) continue;
                double lng, lat;
                if (double.TryParse(tokens[0], NumberStyles.Float, CultureInfo.InvariantCulture, out lng) &&
                    double.TryParse(tokens[1], NumberStyles.Float, CultureInfo.InvariantCulture, out lat))
                {
                    pts.Add(new double[] { lat, lng });
                }
            }
            return pts;
        }

        private static bool IsPointOnSegment(double py, double px, double y1, double x1, double y2, double x2)
        {
            const double eps = 1e-9;
            if (py < Math.Min(y1, y2) - eps || py > Math.Max(y1, y2) + eps ||
                px < Math.Min(x1, x2) - eps || px > Math.Max(x1, x2) + eps)
            {
                return false;
            }
            double cross = Math.Abs((py - y1) * (x2 - x1) - (px - x1) * (y2 - y1));
            double segLen = Math.Sqrt((y2 - y1) * (y2 - y1) + (x2 - x1) * (x2 - x1));
            if (segLen < 1e-12) return Math.Sqrt((py - y1) * (py - y1) + (px - x1) * (px - x1)) <= eps;
            return (cross / segLen) <= eps;
        }

        public static bool PointInPolygon(double lat, double lng, List<double[]> ring)
        {
            if (ring == null || ring.Count < 3) return false;
            int n = ring.Count;
            for (int i = 0, j = n - 1; i < n; j = i++)
            {
                if (IsPointOnSegment(lat, lng, ring[j][0], ring[j][1], ring[i][0], ring[i][1]))
                    return true;
            }

            bool inside = false;
            for (int i = 0, j = n - 1; i < n; j = i++)
            {
                double yi = ring[i][0], xi = ring[i][1];
                double yj = ring[j][0], xj = ring[j][1];
                bool intersect = ((yi > lat) != (yj > lat)) &&
                                 (lng < (xj - xi) * (lat - yi) / (yj - yi) + xi);
                if (intersect) inside = !inside;
            }
            return inside;
        }

        public static double HaversineKm(double lat1, double lng1, double lat2, double lng2)
        {
            double degToRad = Math.PI / 180.0;
            double dLat = (lat2 - lat1) * degToRad;
            double dLng = (lng2 - lng1) * degToRad;
            double rLat1 = lat1 * degToRad;
            double rLat2 = lat2 * degToRad;
            double a = Math.Sin(dLat / 2.0) * Math.Sin(dLat / 2.0) +
                       Math.Cos(rLat1) * Math.Cos(rLat2) *
                       Math.Sin(dLng / 2.0) * Math.Sin(dLng / 2.0);
            if (a > 1.0) a = 1.0;
            if (a < 0.0) a = 0.0;
            return EarthRadiusKm * 2.0 * Math.Atan2(Math.Sqrt(a), Math.Sqrt(1.0 - a));
        }

        public static double PolygonAreaKm2(List<double[]> ring)
        {
            if (ring == null || ring.Count < 3) return 0.0;
            int m = ring.Count;
            if (Math.Abs(ring[0][0] - ring[m - 1][0]) < 1e-9 &&
                Math.Abs(ring[0][1] - ring[m - 1][1]) < 1e-9)
            {
                m--;
            }
            if (m < 3) return 0.0;

            double sumLat = 0.0, sumLng = 0.0;
            for (int i = 0; i < m; i++)
            {
                sumLat += ring[i][0];
                sumLng += ring[i][1];
            }
            double lat0 = sumLat / m;
            double lng0 = sumLng / m;
            double degToRad = Math.PI / 180.0;
            double cosLat0 = Math.Cos(lat0 * degToRad);

            double sum = 0.0;
            for (int i = 0; i < m; i++)
            {
                int j = (i + 1) % m;
                double xi = EarthRadiusKm * (ring[i][1] - lng0) * degToRad * cosLat0;
                double yi = EarthRadiusKm * (ring[i][0] - lat0) * degToRad;
                double xj = EarthRadiusKm * (ring[j][1] - lng0) * degToRad * cosLat0;
                double yj = EarthRadiusKm * (ring[j][0] - lat0) * degToRad;
                sum += (xi * yj - xj * yi);
            }
            return Math.Round(Math.Abs(sum) * 0.5, 4);
        }

        public static double PolygonPerimeterKm(List<double[]> ring)
        {
            if (ring == null || ring.Count < 2) return 0.0;
            double total = 0.0;
            int n = ring.Count;
            for (int i = 0; i < n; i++)
            {
                int j = (i + 1) % n;
                total += HaversineKm(ring[i][0], ring[i][1], ring[j][0], ring[j][1]);
            }
            return Math.Round(total, 4);
        }

        public static Dictionary<string, object> LatLngToUtm49N(double lat, double lng)
        {
            const double a = 6378137.0;
            const double f = 1.0 / 298.257223563;
            const double k0 = 0.9996;
            const double E0 = 500000.0;
            const double lon0Deg = 111.0;

            double e2 = 2.0 * f - f * f;
            double ep2 = e2 / (1.0 - e2);
            double e4 = e2 * e2;
            double e6 = e4 * e2;

            double degToRad = Math.PI / 180.0;
            double phi = lat * degToRad;
            double lam = lng * degToRad;
            double lam0 = lon0Deg * degToRad;

            double sinPhi = Math.Sin(phi);
            double cosPhi = Math.Cos(phi);
            double tanPhi = Math.Tan(phi);

            double N = a / Math.Sqrt(1.0 - e2 * sinPhi * sinPhi);
            double T = tanPhi * tanPhi;
            double C = ep2 * cosPhi * cosPhi;
            double A = cosPhi * (lam - lam0);

            double M = a * (
                (1.0 - e2 / 4.0 - 3.0 * e4 / 64.0 - 5.0 * e6 / 256.0) * phi
                - (3.0 * e2 / 8.0 + 3.0 * e4 / 32.0 + 45.0 * e6 / 1024.0) * Math.Sin(2.0 * phi)
                + (15.0 * e4 / 256.0 + 45.0 * e6 / 1024.0) * Math.Sin(4.0 * phi)
                - (35.0 * e6 / 3072.0) * Math.Sin(6.0 * phi)
            );

            double A2 = A * A;
            double A3 = A2 * A;
            double A4 = A2 * A2;
            double A5 = A4 * A;
            double A6 = A4 * A2;

            double easting = E0 + k0 * N * (
                A
                + (1.0 - T + C) * A3 / 6.0
                + (5.0 - 18.0 * T + T * T + 72.0 * C - 58.0 * ep2) * A5 / 120.0
            );

            double northing = k0 * (
                M + N * tanPhi * (
                    A2 / 2.0
                    + (5.0 - T + 9.0 * C + 4.0 * C * C) * A4 / 24.0
                    + (61.0 - 58.0 * T + T * T + 600.0 * C - 330.0 * ep2) * A6 / 720.0
                )
            );
            if (lat < 0.0) northing += 10000000.0;

            double rE = Math.Round(easting, 2);
            double rN = Math.Round(northing, 2);
            string formatted = string.Format(CultureInfo.InvariantCulture, "49N {0:0.00}E {1:0.00}N", rE, rN);

            return new Dictionary<string, object>
            {
                { "zone", "49N" },
                { "epsg", "EPSG:32649" },
                { "easting", rE },
                { "northing", rN },
                { "formatted", formatted }
            };
        }

        public static string FormatDms(double deg, bool isLat)
        {
            char hemi = isLat ? (deg >= 0 ? 'N' : 'S') : (deg >= 0 ? 'E' : 'W');
            double abs = Math.Abs(deg);
            int d = (int)Math.Floor(abs);
            double remMin = (abs - d) * 60.0;
            int m = (int)Math.Floor(remMin);
            double s = (remMin - m) * 60.0;
            if (Math.Round(s, 2) >= 60.0)
            {
                s = 0.0;
                m++;
                if (m >= 60)
                {
                    m = 0;
                    d++;
                }
            }
            return string.Format(CultureInfo.InvariantCulture, "{0}°{1:00}'{2:00.00}\"{3}", d, m, s, hemi);
        }

        private static void ValidateR9(double lat, double lng, string label)
        {
            if (!IsValidNhaTrangCoord(lat, lng))
            {
                throw new ApiException("R9: Tọa độ " + label + " phải nằm trong khu vực Nha Trang (Vĩ độ 11.5–12.6, Kinh độ 108.8–109.6)!", 400);
            }
        }

        private static List<WardInfo> LoadWards(SqliteDb db)
        {
            var rows = db.Query("SELECT MaXP, TenXP, ShapeXP FROM XaPhuong ORDER BY MaXP");
            var list = new List<WardInfo>(rows.Count);
            foreach (var r in rows)
            {
                string shape = Convert.ToString(r["ShapeXP"] ?? "");
                var ring = ParseWktPolygon(shape);
                double cLat, cLon;
                if (!ComputePolygonCentroid(shape, out cLat, out cLon))
                {
                    cLat = TravelAlgorithms.StartLat;
                    cLon = TravelAlgorithms.StartLng;
                }
                list.Add(new WardInfo
                {
                    MaXP = Convert.ToString(r["MaXP"] ?? ""),
                    TenXP = Convert.ToString(r["TenXP"] ?? ""),
                    ViDo = cLat,
                    KinhDo = cLon,
                    ShapeXP = shape,
                    Polygon = ring,
                    AreaKm2 = PolygonAreaKm2(ring),
                    PerimeterKm = PolygonPerimeterKm(ring)
                });
            }
            return list;
        }

        private static List<Dictionary<string, object>> LoadDestinations(SqliteDb db)
        {
            var rows = db.Query(
                "SELECT d.MaDDDV, d.MaLoaiDDDV, d.MaXP, d.TenDDDV, d.GioMo, d.GioDong, d.ShapeDDDV, COALESCE(d.GiaVe, 0) AS GiaVe, " +
                "l.TenLoaiDDDV, l.ThoiLuongThamQuan, x.TenXP " +
                "FROM (DiemDenDichVu d INNER JOIN LoaiDDDV l ON d.MaLoaiDDDV=l.MaLoaiDDDV) " +
                "INNER JOIN XaPhuong x ON d.MaXP=x.MaXP ORDER BY d.MaDDDV");
            foreach (var r in rows)
            {
                double lat, lon;
                if (!TryParsePointWkt(Convert.ToString(r["ShapeDDDV"] ?? ""), out lat, out lon))
                {
                    lat = TravelAlgorithms.StartLat;
                    lon = TravelAlgorithms.StartLng;
                }
                r["ViDo"] = lat;
                r["KinhDo"] = lon;
                int moMin = TravelAlgorithms.ToPhut(r["GioMo"]);
                int dongMin = TravelAlgorithms.ToPhut(r["GioDong"]);
                r["SoGioMoCua"] = dongMin > moMin ? Math.Round((dongMin - moMin) / 60.0, 2) : 0.0;
            }
            return rows;
        }

        private static List<Dictionary<string, object>> LoadServices(SqliteDb db)
        {
            var rows = db.Query(
                "SELECT dv.MaDVDK, dv.MaXP, dv.MaLoaiDVDK, dv.TenDVDK, dv.ShapeDVDK, " +
                "l.TenLoaiDVDK, l.ChiPhi, x.TenXP " +
                "FROM (DVDiKem dv INNER JOIN LoaiDVDK l ON dv.MaLoaiDVDK=l.MaLoaiDVDK) " +
                "INNER JOIN XaPhuong x ON dv.MaXP=x.MaXP ORDER BY dv.MaDVDK");
            foreach (var r in rows)
            {
                double lat, lon;
                if (!TryParsePointWkt(Convert.ToString(r["ShapeDVDK"] ?? ""), out lat, out lon))
                {
                    lat = TravelAlgorithms.StartLat;
                    lon = TravelAlgorithms.StartLng;
                }
                r["ViDo"] = lat;
                r["KinhDo"] = lon;
            }
            return rows;
        }

        private static bool BelongsToWard(WardInfo ward, double lat, double lng, string rowMaXP)
        {
            if (ward.Polygon != null && ward.Polygon.Count >= 3)
                return PointInPolygon(lat, lng, ward.Polygon);
            return string.Equals(rowMaXP, ward.MaXP, StringComparison.OrdinalIgnoreCase);
        }

        public static Dictionary<string, object> GetGisLayers(SqliteDb db, SessionState sess)
        {
            bool isAdmin = sess != null && sess.IsAdmin;
            var wards = LoadWards(db);
            var destinations = LoadDestinations(db);
            var services = isAdmin ? LoadServices(db) : new List<Dictionary<string, object>>();

            var wardDtos = new List<Dictionary<string, object>>(wards.Count);
            foreach (var w in wards)
            {
                int ddCount = 0;
                int dvCount = 0;
                var categories = new Dictionary<string, int>(StringComparer.OrdinalIgnoreCase);

                foreach (var d in destinations)
                {
                    double dLat = TravelAlgorithms.Dbl(d["ViDo"], 0);
                    double dLng = TravelAlgorithms.Dbl(d["KinhDo"], 0);
                    string dMaXP = Convert.ToString(d["MaXP"] ?? "");
                    if (!BelongsToWard(w, dLat, dLng, dMaXP)) continue;

                    ddCount++;
                    string cat = Convert.ToString(d["TenLoaiDDDV"] ?? "Khác");
                    if (!categories.ContainsKey(cat)) categories[cat] = 0;
                    categories[cat]++;
                }

                if (isAdmin)
                {
                    foreach (var sv in services)
                    {
                        double sLat = TravelAlgorithms.Dbl(sv["ViDo"], 0);
                        double sLng = TravelAlgorithms.Dbl(sv["KinhDo"], 0);
                        string sMaXP = Convert.ToString(sv["MaXP"] ?? "");
                        if (BelongsToWard(w, sLat, sLng, sMaXP))
                            dvCount++;
                    }
                }

                double density = w.AreaKm2 > 0.0 ? Math.Round(ddCount / w.AreaKm2, 2) : 0.0;
                wardDtos.Add(new Dictionary<string, object>
                {
                    { "MaXP", w.MaXP },
                    { "TenXP", w.TenXP },
                    { "ViDo", w.ViDo },
                    { "KinhDo", w.KinhDo },
                    { "TamViDo", w.ViDo },
                    { "TamKinhDo", w.KinhDo },
                    { "ShapeXP", w.ShapeXP },
                    { "polygon", w.Polygon },
                    { "areaKm2", w.AreaKm2 },
                    { "perimeterKm", w.PerimeterKm },
                    { "ddCount", ddCount },
                    { "ddActiveCount", ddCount },
                    { "dvCount", isAdmin ? dvCount : 0 },
                    { "SoDDDV", ddCount },
                    { "SoDVDK", isAdmin ? dvCount : 0 },
                    { "densityPerKm2", density },
                    { "categories", categories }
                });
            }

            return new Dictionary<string, object>
            {
                { "crs", "EPSG:4326 / EPSG:32649 (UTM 49N)" },
                { "isAdmin", isAdmin },
                { "wards", wardDtos },
                { "destinations", destinations },
                { "services", services }
            };
        }

        public static List<Dictionary<string, object>> GetGisWards(SqliteDb db, SessionState sess)
        {
            var layers = GetGisLayers(db, sess);
            return (List<Dictionary<string, object>>)layers["wards"];
        }

        public static Dictionary<string, object> BufferQuery(SqliteDb db, SessionState sess, double lat, double lng, double radiusKm, bool includeDv)
        {
            if (includeDv && (sess == null || !sess.IsAdmin))
                throw new ApiException("Chỉ Quản trị viên mới được truy vấn lớp Đối tác dịch vụ đi kèm.", 403);

            ValidateR9(lat, lng, "tâm vùng đệm");
            if (double.IsNaN(radiusKm) || radiusKm < 0.05 || radiusKm > 50.0)
                throw new ApiException("Bán kính vùng đệm (radiusKm) phải nằm trong khoảng [0.05, 50.0] km.", 400);

            var wards = LoadWards(db);
            Dictionary<string, object> containingWard = null;
            foreach (var w in wards)
            {
                if (w.Polygon.Count >= 3 && PointInPolygon(lat, lng, w.Polygon))
                {
                    containingWard = new Dictionary<string, object>
                    {
                        { "MaXP", w.MaXP },
                        { "TenXP", w.TenXP },
                        { "ViDo", w.ViDo },
                        { "KinhDo", w.KinhDo },
                        { "insidePolygon", true }
                    };
                    break;
                }
            }

            var allDests = LoadDestinations(db);
            var matchedDests = new List<Dictionary<string, object>>();
            foreach (var d in allDests)
            {
                double dLat = TravelAlgorithms.Dbl(d["ViDo"], 0);
                double dLng = TravelAlgorithms.Dbl(d["KinhDo"], 0);
                double distKm = HaversineKm(lat, lng, dLat, dLng);
                if (distKm <= radiusKm)
                {
                    var route = NhaTrangRoadGraph.RouteLeg(lat, lng, dLat, dLng);
                    var item = new Dictionary<string, object>(d, StringComparer.OrdinalIgnoreCase);
                    item["distKm"] = Math.Round(distKm, 3);
                    item["distM"] = (int)Math.Round(distKm * 1000.0);
                    item["roadKm"] = route.TotalKm;
                    item["roadMinutes"] = route.TotalMinutes;
                    item["streetSummary"] = route.StreetSummary ?? "";
                    matchedDests.Add(item);
                }
            }
            matchedDests.Sort((a, b) => TravelAlgorithms.Dbl(a["distKm"], 0).CompareTo(TravelAlgorithms.Dbl(b["distKm"], 0)));

            var matchedServices = new List<Dictionary<string, object>>();
            if (includeDv && sess != null && sess.IsAdmin)
            {
                var allServs = LoadServices(db);
                foreach (var sv in allServs)
                {
                    double sLat = TravelAlgorithms.Dbl(sv["ViDo"], 0);
                    double sLng = TravelAlgorithms.Dbl(sv["KinhDo"], 0);
                    double distKm = HaversineKm(lat, lng, sLat, sLng);
                    if (distKm <= radiusKm)
                    {
                        var route = NhaTrangRoadGraph.RouteLeg(lat, lng, sLat, sLng);
                        var item = new Dictionary<string, object>(sv, StringComparer.OrdinalIgnoreCase);
                        item["distKm"] = Math.Round(distKm, 3);
                        item["distM"] = (int)Math.Round(distKm * 1000.0);
                        item["roadKm"] = route.TotalKm;
                        item["roadMinutes"] = route.TotalMinutes;
                        item["streetSummary"] = route.StreetSummary ?? "";
                        matchedServices.Add(item);
                    }
                }
                matchedServices.Sort((a, b) => TravelAlgorithms.Dbl(a["distKm"], 0).CompareTo(TravelAlgorithms.Dbl(b["distKm"], 0)));
            }

            return new Dictionary<string, object>
            {
                { "lat", lat },
                { "lng", lng },
                { "radiusKm", radiusKm },
                { "utm", LatLngToUtm49N(lat, lng) },
                { "dmsLat", FormatDms(lat, true) },
                { "dmsLng", FormatDms(lng, false) },
                { "ward", containingWard },
                { "ddCount", matchedDests.Count },
                { "dvCount", matchedServices.Count },
                { "destinations", matchedDests },
                { "services", matchedServices }
            };
        }

        public static Dictionary<string, object> WardSpatialQuery(SqliteDb db, SessionState sess, string maXP)
        {
            if (string.IsNullOrWhiteSpace(maXP))
                throw new ApiException("Vui lòng cung cấp mã Xã/Phường (maXP).", 400);

            var row = db.QueryOne("SELECT MaXP, TenXP, ShapeXP FROM XaPhuong WHERE MaXP=?", maXP.Trim());
            if (row == null)
                throw new ApiException("Không tìm thấy Xã/Phường [" + maXP + "].", 404);

            string shape = Convert.ToString(row["ShapeXP"] ?? "");
            var ring = ParseWktPolygon(shape);
            double areaKm2 = PolygonAreaKm2(ring);
            double perimeterKm = PolygonPerimeterKm(ring);
            double wLat, wLng;
            if (!ComputePolygonCentroid(shape, out wLat, out wLng))
            {
                wLat = TravelAlgorithms.StartLat;
                wLng = TravelAlgorithms.StartLng;
            }

            var allDests = LoadDestinations(db);
            var matchedDests = new List<Dictionary<string, object>>();
            var categories = new Dictionary<string, int>(StringComparer.OrdinalIgnoreCase);

            foreach (var d in allDests)
            {
                double dLat = TravelAlgorithms.Dbl(d["ViDo"], 0);
                double dLng = TravelAlgorithms.Dbl(d["KinhDo"], 0);
                if (PointInPolygon(dLat, dLng, ring))
                {
                    matchedDests.Add(d);
                    string cat = Convert.ToString(d["TenLoaiDDDV"] ?? "Khác");
                    if (!categories.ContainsKey(cat)) categories[cat] = 0;
                    categories[cat]++;
                }
            }

            bool isAdmin = sess != null && sess.IsAdmin;
            var matchedServs = new List<Dictionary<string, object>>();
            if (isAdmin)
            {
                var allServs = LoadServices(db);
                foreach (var sv in allServs)
                {
                    double sLat = TravelAlgorithms.Dbl(sv["ViDo"], 0);
                    double sLng = TravelAlgorithms.Dbl(sv["KinhDo"], 0);
                    if (PointInPolygon(sLat, sLng, ring))
                        matchedServs.Add(sv);
                }
            }

            double density = areaKm2 > 0.0 ? Math.Round(matchedDests.Count / areaKm2, 2) : 0.0;

            return new Dictionary<string, object>
            {
                { "MaXP", Convert.ToString(row["MaXP"] ?? "") },
                { "TenXP", Convert.ToString(row["TenXP"] ?? "") },
                { "ShapeXP", shape },
                { "ViDo", wLat },
                { "KinhDo", wLng },
                { "TamViDo", wLat },
                { "TamKinhDo", wLng },
                { "polygon", ring },
                { "areaKm2", areaKm2 },
                { "perimeterKm", perimeterKm },
                { "densityPerKm2", density },
                { "ddCount", matchedDests.Count },
                { "dvCount", isAdmin ? matchedServs.Count : 0 },
                { "SoDDDV", matchedDests.Count },
                { "SoDVDK", isAdmin ? matchedServs.Count : 0 },
                { "categories", categories },
                { "destinations", matchedDests },
                { "services", matchedServs }
            };
        }

        public static Dictionary<string, object> LocateCoordinate(SqliteDb db, double lat, double lng)
        {
            ValidateR9(lat, lng, "cần định vị");

            var wards = LoadWards(db);
            WardInfo matched = null;
            bool insidePolygon = false;

            foreach (var w in wards)
            {
                if (w.Polygon.Count >= 3 && PointInPolygon(lat, lng, w.Polygon))
                {
                    matched = w;
                    insidePolygon = true;
                    break;
                }
            }

            double bestWardDist = double.MaxValue;
            if (matched == null)
            {
                foreach (var w in wards)
                {
                    double d = HaversineKm(lat, lng, w.ViDo, w.KinhDo);
                    if (d < bestWardDist)
                    {
                        bestWardDist = d;
                        matched = w;
                    }
                }
            }
            else
            {
                bestWardDist = HaversineKm(lat, lng, matched.ViDo, matched.KinhDo);
            }

            Dictionary<string, object> wardDict = null;
            if (matched != null)
            {
                wardDict = new Dictionary<string, object>
                {
                    { "MaXP", matched.MaXP },
                    { "TenXP", matched.TenXP },
                    { "ViDo", matched.ViDo },
                    { "KinhDo", matched.KinhDo },
                    { "insidePolygon", insidePolygon },
                    { "distToCentroidKm", Math.Round(bestWardDist, 3) }
                };
            }

            var allDests = LoadDestinations(db);
            Dictionary<string, object> nearestDest = null;
            double bestDestDist = double.MaxValue;
            foreach (var d in allDests)
            {
                double dLat = TravelAlgorithms.Dbl(d["ViDo"], 0);
                double dLng = TravelAlgorithms.Dbl(d["KinhDo"], 0);
                double dist = HaversineKm(lat, lng, dLat, dLng);
                if (dist < bestDestDist)
                {
                    bestDestDist = dist;
                    nearestDest = new Dictionary<string, object>(d, StringComparer.OrdinalIgnoreCase);
                    nearestDest["distKm"] = Math.Round(dist, 3);
                    nearestDest["distM"] = (int)Math.Round(dist * 1000.0);
                }
            }

            return new Dictionary<string, object>
            {
                { "lat", lat },
                { "lng", lng },
                { "wkt", FormatPointWkt(lat, lng) },
                { "utm", LatLngToUtm49N(lat, lng) },
                { "dmsLat", FormatDms(lat, true) },
                { "dmsLng", FormatDms(lng, false) },
                { "insidePolygon", insidePolygon },
                { "maXP", matched != null ? matched.MaXP : "" },
                { "tenXP", matched != null ? matched.TenXP : "" },
                { "ward", wardDict },
                { "nearestDestination", nearestDest }
            };
        }

        public static Dictionary<string, object> MeasurePath(List<double[]> points)
        {
            if (points == null || points.Count < 2)
                throw new ApiException("Cần tối thiểu 2 điểm tọa độ (lat, lng) để đo khoảng cách!", 400);

            var utmPoints = new List<Dictionary<string, object>>(points.Count);
            for (int i = 0; i < points.Count; i++)
            {
                if (points[i] == null || points[i].Length < 2)
                    throw new ApiException("Điểm tọa độ thứ " + (i + 1) + " không hợp lệ!", 400);
                ValidateR9(points[i][0], points[i][1], "điểm đo #" + (i + 1));
                utmPoints.Add(LatLngToUtm49N(points[i][0], points[i][1]));
            }

            double totalStraight = 0.0;
            double totalRoad = 0.0;
            int totalMins = 0;
            var legs = new List<Dictionary<string, object>>();

            for (int i = 0; i < points.Count - 1; i++)
            {
                double lat1 = points[i][0], lng1 = points[i][1];
                double lat2 = points[i + 1][0], lng2 = points[i + 1][1];
                double straightKm = HaversineKm(lat1, lng1, lat2, lng2);
                var route = NhaTrangRoadGraph.RouteLeg(lat1, lng1, lat2, lng2);
                totalStraight += straightKm;
                totalRoad += route.TotalKm;
                totalMins += route.TotalMinutes;
                legs.Add(new Dictionary<string, object>
                {
                    { "legNo", i + 1 },
                    { "from", new double[] { lat1, lng1 } },
                    { "to", new double[] { lat2, lng2 } },
                    { "straightKm", Math.Round(straightKm, 3) },
                    { "straightM", (int)Math.Round(straightKm * 1000.0) },
                    { "roadKm", Math.Round(route.TotalKm, 3) },
                    { "roadMinutes", route.TotalMinutes },
                    { "streetSummary", route.StreetSummary ?? "" },
                    { "points", route.AllPoints ?? new List<double[]>() }
                });
            }

            return new Dictionary<string, object>
            {
                { "pointCount", points.Count },
                { "straightKm", Math.Round(totalStraight, 3) },
                { "straightM", (int)Math.Round(totalStraight * 1000.0) },
                { "roadKm", Math.Round(totalRoad, 3) },
                { "roadMinutes", totalMins },
                { "legs", legs },
                { "utmPoints", utmPoints }
            };
        }

        private static string EscapeXml(string s)
        {
            if (string.IsNullOrEmpty(s)) return "";
            return s.Replace("&", "&amp;")
                    .Replace("<", "&lt;")
                    .Replace(">", "&gt;")
                    .Replace("\"", "&quot;")
                    .Replace("'", "&apos;");
        }

        private static string SanitizeFilePart(string s)
        {
            if (string.IsNullOrWhiteSpace(s)) return "DD_ALL";
            var sb = new StringBuilder(s.Length);
            foreach (char ch in s.Trim())
            {
                if ((ch >= 'A' && ch <= 'Z') || (ch >= 'a' && ch <= 'z') || (ch >= '0' && ch <= '9') || ch == '_' || ch == '-')
                    sb.Append(ch);
                else
                    sb.Append('_');
            }
            return sb.ToString();
        }

        public static Dictionary<string, object> BuildExportPayload(SqliteDb db, AppService svc, SessionState sess, string format, string mode)
        {
            string fmt = (format ?? "geojson").Trim().ToLowerInvariant();
            if (fmt != "geojson" && fmt != "kml" && fmt != "gpx")
                throw new ApiException("Định dạng xuất GIS không hợp lệ (chỉ hỗ trợ geojson, kml, gpx).", 400);

            string reqMode = string.IsNullOrEmpty(mode) ? "DD_ALL" : mode.Trim();
            // Enforce all role-security rules from GetMapData first
            var mapData = (Dictionary<string, object>)svc.GetMapData(reqMode);
            string effectiveMode = Convert.ToString(mapData.ContainsKey("mode") ? mapData["mode"] : reqMode);
            string title = Convert.ToString(mapData.ContainsKey("title") ? mapData["title"] : ("Dokkaebi GIS - " + effectiveMode));

            var pins = mapData.ContainsKey("pins") ? (mapData["pins"] as List<Dictionary<string, object>>) : null;
            if (pins == null) pins = new List<Dictionary<string, object>>();
            var segments = mapData.ContainsKey("segments") ? (mapData["segments"] as List<Dictionary<string, object>>) : null;
            if (segments == null) segments = new List<Dictionary<string, object>>();

            bool includeWardPolygons = string.Equals(effectiveMode, "XP_ALL", StringComparison.OrdinalIgnoreCase);
            List<WardInfo> wards = includeWardPolygons ? LoadWards(db) : new List<WardInfo>();

            string safeMode = SanitizeFilePart(effectiveMode);
            string stamp = DateTime.Now.ToString("yyyyMMdd_HHmmss", CultureInfo.InvariantCulture);
            string filename = "DokkaebiGIS_" + safeMode + "_" + stamp + "." + fmt;
            string mime;
            string content;

            if (fmt == "geojson")
            {
                mime = "application/geo+json; charset=utf-8";
                content = BuildGeoJson(title, pins, segments, wards);
            }
            else if (fmt == "kml")
            {
                mime = "application/vnd.google-earth.kml+xml; charset=utf-8";
                content = BuildKml(title, pins, segments, wards);
            }
            else
            {
                mime = "application/gpx+xml; charset=utf-8";
                content = BuildGpx(title, pins, segments, wards);
            }

            return new Dictionary<string, object>
            {
                { "filename", filename },
                { "mime", mime },
                { "content", content }
            };
        }

        private static string BuildGeoJson(
            string title,
            List<Dictionary<string, object>> pins,
            List<Dictionary<string, object>> segments,
            List<WardInfo> wards)
        {
            var features = new List<Dictionary<string, object>>();

            foreach (var p in pins)
            {
                double lat = TravelAlgorithms.Dbl(p.ContainsKey("lat") ? p["lat"] : 0, 0);
                double lng = TravelAlgorithms.Dbl(p.ContainsKey("lng") ? p["lng"] : 0, 0);
                var utm = LatLngToUtm49N(lat, lng);

                features.Add(new Dictionary<string, object>
                {
                    { "type", "Feature" },
                    { "geometry", new Dictionary<string, object>
                        {
                            { "type", "Point" },
                            { "coordinates", new double[] { lng, lat } }
                        }
                    },
                    { "properties", new Dictionary<string, object>
                        {
                            { "featureType", "pin" },
                            { "id", Convert.ToString(p.ContainsKey("id") ? p["id"] : "") },
                            { "num", Convert.ToString(p.ContainsKey("num") ? p["num"] : "") },
                            { "kind", Convert.ToString(p.ContainsKey("kind") ? p["kind"] : "") },
                            { "title", Convert.ToString(p.ContainsKey("title") ? p["title"] : "") },
                            { "sub", Convert.ToString(p.ContainsKey("sub") ? p["sub"] : "") },
                            { "detail", Convert.ToString(p.ContainsKey("detail") ? p["detail"] : "") },
                            { "color", Convert.ToString(p.ContainsKey("color") ? p["color"] : "") },
                            { "utm", utm["formatted"] },
                            { "epsg", "EPSG:32649" }
                        }
                    }
                });
            }

            foreach (var seg in segments)
            {
                var pts = seg.ContainsKey("points") ? (seg["points"] as List<double[]>) : null;
                if (pts == null || pts.Count < 2) continue;
                var coords = new List<double[]>(pts.Count);
                foreach (var pt in pts)
                {
                    if (pt == null || pt.Length < 2) continue;
                    coords.Add(new double[] { pt[1], pt[0] });
                }
                if (coords.Count < 2) continue;

                features.Add(new Dictionary<string, object>
                {
                    { "type", "Feature" },
                    { "geometry", new Dictionary<string, object>
                        {
                            { "type", "LineString" },
                            { "coordinates", coords }
                        }
                    },
                    { "properties", new Dictionary<string, object>
                        {
                            { "featureType", "segment" },
                            { "label", Convert.ToString(seg.ContainsKey("label") ? seg["label"] : "") },
                            { "mode", Convert.ToString(seg.ContainsKey("mode") ? seg["mode"] : "") },
                            { "streetSummary", Convert.ToString(seg.ContainsKey("streetSummary") ? seg["streetSummary"] : "") },
                            { "distKm", TravelAlgorithms.Dbl(seg.ContainsKey("distKm") ? seg["distKm"] : 0, 0) },
                            { "mins", TravelAlgorithms.IntVal(seg.ContainsKey("mins") ? seg["mins"] : 0, 0) },
                            { "color", Convert.ToString(seg.ContainsKey("color") ? seg["color"] : "") },
                            { "dashed", seg.ContainsKey("dashed") && Convert.ToBoolean(seg["dashed"]) }
                        }
                    }
                });
            }

            foreach (var w in wards)
            {
                if (w.Polygon == null || w.Polygon.Count < 3) continue;
                var ringCoords = new List<double[]>(w.Polygon.Count + 1);
                foreach (var pt in w.Polygon)
                    ringCoords.Add(new double[] { pt[1], pt[0] });
                var first = ringCoords[0];
                var last = ringCoords[ringCoords.Count - 1];
                if (Math.Abs(first[0] - last[0]) > 1e-9 || Math.Abs(first[1] - last[1]) > 1e-9)
                    ringCoords.Add(new double[] { first[0], first[1] });

                features.Add(new Dictionary<string, object>
                {
                    { "type", "Feature" },
                    { "geometry", new Dictionary<string, object>
                        {
                            { "type", "Polygon" },
                            { "coordinates", new object[] { ringCoords } }
                        }
                    },
                    { "properties", new Dictionary<string, object>
                        {
                            { "featureType", "ward" },
                            { "maXP", w.MaXP },
                            { "tenXP", w.TenXP },
                            { "areaKm2", w.AreaKm2 },
                            { "perimeterKm", w.PerimeterKm }
                        }
                    }
                });
            }

            var fc = new Dictionary<string, object>
            {
                { "type", "FeatureCollection" },
                { "name", title },
                { "features", features }
            };
            var js = new JavaScriptSerializer { MaxJsonLength = int.MaxValue };
            return js.Serialize(fc);
        }

        private static string BuildKml(
            string title,
            List<Dictionary<string, object>> pins,
            List<Dictionary<string, object>> segments,
            List<WardInfo> wards)
        {
            var sb = new StringBuilder();
            sb.AppendLine("<?xml version=\"1.0\" encoding=\"UTF-8\"?>");
            sb.AppendLine("<kml xmlns=\"http://www.opengis.net/kml/2.2\">");
            sb.AppendLine("  <Document>");
            sb.AppendLine("    <name>" + EscapeXml(title) + "</name>");
            sb.AppendLine("    <Style id=\"dokkaebiLine\"><LineStyle><color>ff288cf2</color><width>3</width></LineStyle></Style>");
            sb.AppendLine("    <Style id=\"dokkaebiPoly\"><LineStyle><color>ff578b2e</color><width>2</width></LineStyle><PolyStyle><color>44578b2e</color></PolyStyle></Style>");

            foreach (var p in pins)
            {
                double lat = TravelAlgorithms.Dbl(p.ContainsKey("lat") ? p["lat"] : 0, 0);
                double lng = TravelAlgorithms.Dbl(p.ContainsKey("lng") ? p["lng"] : 0, 0);
                string pTitle = Convert.ToString(p.ContainsKey("title") ? p["title"] : "");
                string pDetail = Convert.ToString(p.ContainsKey("detail") ? p["detail"] : "");
                string pSub = Convert.ToString(p.ContainsKey("sub") ? p["sub"] : "");
                string desc = string.IsNullOrEmpty(pDetail) ? pSub : pDetail;

                sb.AppendLine("    <Placemark>");
                sb.AppendLine("      <name>" + EscapeXml(pTitle) + "</name>");
                sb.AppendLine("      <description>" + EscapeXml(desc) + "</description>");
                sb.AppendLine("      <Point><coordinates>" +
                    lng.ToString("0.######", CultureInfo.InvariantCulture) + "," +
                    lat.ToString("0.######", CultureInfo.InvariantCulture) + ",0</coordinates></Point>");
                sb.AppendLine("    </Placemark>");
            }

            foreach (var seg in segments)
            {
                var pts = seg.ContainsKey("points") ? (seg["points"] as List<double[]>) : null;
                if (pts == null || pts.Count < 2) continue;
                string label = Convert.ToString(seg.ContainsKey("label") ? seg["label"] : "Tuyến đường");
                string street = Convert.ToString(seg.ContainsKey("streetSummary") ? seg["streetSummary"] : "");

                sb.AppendLine("    <Placemark>");
                sb.AppendLine("      <name>" + EscapeXml(label) + "</name>");
                if (!string.IsNullOrEmpty(street))
                    sb.AppendLine("      <description>" + EscapeXml(street) + "</description>");
                sb.AppendLine("      <styleUrl>#dokkaebiLine</styleUrl>");
                sb.Append("      <LineString><tessellate>1</tessellate><coordinates>");
                for (int i = 0; i < pts.Count; i++)
                {
                    if (i > 0) sb.Append(" ");
                    sb.Append(pts[i][1].ToString("0.######", CultureInfo.InvariantCulture));
                    sb.Append(",");
                    sb.Append(pts[i][0].ToString("0.######", CultureInfo.InvariantCulture));
                    sb.Append(",0");
                }
                sb.AppendLine("</coordinates></LineString>");
                sb.AppendLine("    </Placemark>");
            }

            foreach (var w in wards)
            {
                if (w.Polygon == null || w.Polygon.Count < 3) continue;
                var ring = new List<double[]>(w.Polygon);
                var first = ring[0];
                var last = ring[ring.Count - 1];
                if (Math.Abs(first[0] - last[0]) > 1e-9 || Math.Abs(first[1] - last[1]) > 1e-9)
                    ring.Add(new double[] { first[0], first[1] });

                sb.AppendLine("    <Placemark>");
                sb.AppendLine("      <name>" + EscapeXml(w.MaXP + " - " + w.TenXP) + "</name>");
                sb.AppendLine("      <description>" + EscapeXml(string.Format(CultureInfo.InvariantCulture, "Diện tích: {0:0.####} km2 | Chu vi: {1:0.####} km", w.AreaKm2, w.PerimeterKm)) + "</description>");
                sb.AppendLine("      <styleUrl>#dokkaebiPoly</styleUrl>");
                sb.Append("      <Polygon><outerBoundaryIs><LinearRing><coordinates>");
                for (int i = 0; i < ring.Count; i++)
                {
                    if (i > 0) sb.Append(" ");
                    sb.Append(ring[i][1].ToString("0.######", CultureInfo.InvariantCulture));
                    sb.Append(",");
                    sb.Append(ring[i][0].ToString("0.######", CultureInfo.InvariantCulture));
                    sb.Append(",0");
                }
                sb.AppendLine("</coordinates></LinearRing></outerBoundaryIs></Polygon>");
                sb.AppendLine("    </Placemark>");
            }

            sb.AppendLine("  </Document>");
            sb.AppendLine("</kml>");
            return sb.ToString();
        }

        private static string BuildGpx(
            string title,
            List<Dictionary<string, object>> pins,
            List<Dictionary<string, object>> segments,
            List<WardInfo> wards)
        {
            var sb = new StringBuilder();
            sb.AppendLine("<?xml version=\"1.0\" encoding=\"UTF-8\"?>");
            sb.AppendLine("<gpx version=\"1.1\" creator=\"DokkaebiTravelGIS\" xmlns=\"http://www.topografix.com/GPX/1/1\">");
            sb.AppendLine("  <metadata>");
            sb.AppendLine("    <name>" + EscapeXml(title) + "</name>");
            sb.AppendLine("    <time>" + DateTime.UtcNow.ToString("yyyy-MM-ddTHH:mm:ssZ", CultureInfo.InvariantCulture) + "</time>");
            sb.AppendLine("  </metadata>");

            foreach (var p in pins)
            {
                double lat = TravelAlgorithms.Dbl(p.ContainsKey("lat") ? p["lat"] : 0, 0);
                double lng = TravelAlgorithms.Dbl(p.ContainsKey("lng") ? p["lng"] : 0, 0);
                string pTitle = Convert.ToString(p.ContainsKey("title") ? p["title"] : "");
                string pDetail = Convert.ToString(p.ContainsKey("detail") ? p["detail"] : "");
                string pKind = Convert.ToString(p.ContainsKey("kind") ? p["kind"] : "");

                sb.AppendLine("  <wpt lat=\"" + lat.ToString("0.######", CultureInfo.InvariantCulture) + "\" lon=\"" + lng.ToString("0.######", CultureInfo.InvariantCulture) + "\">");
                sb.AppendLine("    <name>" + EscapeXml(pTitle) + "</name>");
                if (!string.IsNullOrEmpty(pDetail))
                    sb.AppendLine("    <desc>" + EscapeXml(pDetail) + "</desc>");
                if (!string.IsNullOrEmpty(pKind))
                    sb.AppendLine("    <type>" + EscapeXml(pKind) + "</type>");
                sb.AppendLine("  </wpt>");
            }

            foreach (var seg in segments)
            {
                var pts = seg.ContainsKey("points") ? (seg["points"] as List<double[]>) : null;
                if (pts == null || pts.Count < 2) continue;
                string label = Convert.ToString(seg.ContainsKey("label") ? seg["label"] : "Tuyến đường");
                string segMode = Convert.ToString(seg.ContainsKey("mode") ? seg["mode"] : "road");

                sb.AppendLine("  <trk>");
                sb.AppendLine("    <name>" + EscapeXml(label) + "</name>");
                sb.AppendLine("    <type>" + EscapeXml(segMode) + "</type>");
                sb.AppendLine("    <trkseg>");
                foreach (var pt in pts)
                {
                    sb.AppendLine("      <trkpt lat=\"" + pt[0].ToString("0.######", CultureInfo.InvariantCulture) + "\" lon=\"" + pt[1].ToString("0.######", CultureInfo.InvariantCulture) + "\" />");
                }
                sb.AppendLine("    </trkseg>");
                sb.AppendLine("  </trk>");
            }

            foreach (var w in wards)
            {
                if (w.Polygon == null || w.Polygon.Count < 3) continue;
                sb.AppendLine("  <trk>");
                sb.AppendLine("    <name>" + EscapeXml(w.MaXP + " - " + w.TenXP) + "</name>");
                sb.AppendLine("    <type>ward_boundary</type>");
                sb.AppendLine("    <trkseg>");
                foreach (var pt in w.Polygon)
                {
                    sb.AppendLine("      <trkpt lat=\"" + pt[0].ToString("0.######", CultureInfo.InvariantCulture) + "\" lon=\"" + pt[1].ToString("0.######", CultureInfo.InvariantCulture) + "\" />");
                }
                sb.AppendLine("    </trkseg>");
                sb.AppendLine("  </trk>");
            }

            sb.AppendLine("</gpx>");
            return sb.ToString();
        }
    }
}
