using System;
using System.Collections.Generic;
using System.Collections.Specialized;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;

namespace DokkaebiApp
{
    public sealed class AppService
    {
        private readonly SqliteDb _db;
        private readonly string _backupDir;
        public SessionState Session { get; private set; }

        private static readonly HashSet<string> ValidGenders = new HashSet<string>(StringComparer.Ordinal)
        {
            "Nam", "Nữ", "Khác"
        };

        public AppService(SqliteDb db, string backupDir)
        {
            _db = db;
            _backupDir = backupDir;
            Session = new SessionState();
        }

        private static string S(Dictionary<string, object> d, string k, string def = "")
        {
            if (d == null || !d.ContainsKey(k) || d[k] == null) return def;
            return Convert.ToString(d[k]).Trim();
        }

        private static string SDef(Dictionary<string, object> d, string k, string def)
        {
            string v = S(d, k);
            return string.IsNullOrEmpty(v) ? def : v;
        }

        private static object NStr(Dictionary<string, object> d, string k)
        {
            string s = S(d, k);
            return string.IsNullOrEmpty(s) ? null : (object)s;
        }

        private static bool HasNonEmpty(Dictionary<string, object> d, string k)
        {
            return !string.IsNullOrEmpty(S(d, k));
        }

        private static string NormTime(string t)
        {
            t = (t ?? "").Trim();
            if (t.Length == 4 && t[1] == ':') return "0" + t;
            if (t.Length >= 5 && t[2] == ':') return t.Substring(0, 5);
            return t;
        }

        private static bool IsValidIsoDate(string s)
        {
            DateTime dt;
            return !string.IsNullOrEmpty(s) && s.Length >= 10 &&
                   DateTime.TryParseExact(s.Substring(0, 10), "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out dt);
        }

        private static bool IsValidTimeHHmm(string s)
        {
            if (string.IsNullOrEmpty(s)) return false;
            string n = NormTime(s);
            if (n.Length != 5 || n[2] != ':') return false;
            int h, m;
            return int.TryParse(n.Substring(0, 2), out h) && int.TryParse(n.Substring(3, 2), out m) &&
                   h >= 0 && h <= 23 && m >= 0 && m <= 59;
        }

        private static bool IsAdminRoleRow(string maLoaiNV, string tenLoaiNV)
        {
            if (string.Equals((maLoaiNV ?? "").Trim(), "LNV01", StringComparison.OrdinalIgnoreCase))
                return true;
            if (!string.IsNullOrEmpty(tenLoaiNV) && tenLoaiNV.IndexOf("Quản trị", StringComparison.OrdinalIgnoreCase) >= 0)
                return true;
            return false;
        }

        private void RequireLoggedIn(string message = "Vui lòng đăng nhập để thực hiện thao tác này.")
        {
            if (!Session.IsLoggedIn)
                throw new ApiException(message, 401);
        }

        private void RequireStaffOrAdmin()
        {
            if (!Session.IsAdmin && !Session.IsNV)
                throw new ApiException("Bạn không có quyền thực hiện thao tác quản trị / nghiệp vụ này.", 403);
        }

        private void RequireAdmin(string message = "Chức năng này chỉ dành cho Quản trị viên.")
        {
            if (!Session.IsAdmin)
                throw new ApiException(message, 403);
        }

        private string NextCode(string prefix, string table, string pkCol, int digits)
        {
            var rows = _db.Query("SELECT " + pkCol + " AS Id FROM " + table);
            int maxNum = 0;
            foreach (var r in rows)
            {
                string id = Convert.ToString(r["Id"] ?? "");
                if (id.StartsWith(prefix, StringComparison.OrdinalIgnoreCase))
                {
                    int num;
                    if (int.TryParse(id.Substring(prefix.Length), out num) && num > maxNum)
                        maxNum = num;
                }
            }
            return prefix + (maxNum + 1).ToString("D" + digits);
        }

        private string ResolveDefaultMaNV()
        {
            if ((Session.IsNV || Session.IsAdmin) && !string.IsNullOrEmpty(Session.MaNV))
                return Session.MaNV;
            object nv = _db.Scalar("SELECT MaNV FROM NhanVien WHERE MaLoaiNV<>'LNV01' ORDER BY MaNV LIMIT 1");
            if (nv != null && !string.IsNullOrEmpty(Convert.ToString(nv)))
                return Convert.ToString(nv);
            nv = _db.Scalar("SELECT MaNV FROM NhanVien ORDER BY MaNV LIMIT 1");
            return nv != null ? Convert.ToString(nv) : "NV01";
        }

        private void GetWardCentroidOrDefault(string maXP, out double lat, out double lon)
        {
            lat = TravelAlgorithms.StartLat;
            lon = TravelAlgorithms.StartLng;
            if (string.IsNullOrEmpty(maXP)) return;
            var w = _db.QueryOne("SELECT ShapeXP FROM XaPhuong WHERE MaXP=?", maXP);
            if (w == null) return;
            double cLat, cLon;
            if (GisEngine.ComputePolygonCentroid(Convert.ToString(w["ShapeXP"] ?? ""), out cLat, out cLon) &&
                GisEngine.IsValidNhaTrangCoord(cLat, cLon))
            {
                lat = cLat;
                lon = cLon;
            }
        }

        private string ResolvePointWktFromBody(Dictionary<string, object> body, string shapeKey, string maXP, string entityLabel, out double outLat, out double outLon)
        {
            string rawShape = S(body, shapeKey);
            if (!string.IsNullOrEmpty(rawShape))
            {
                double lat, lon;
                if (!GisEngine.TryParsePointWkt(rawShape, out lat, out lon))
                    throw new ApiException("R9: " + shapeKey + " của " + entityLabel + " phải đúng định dạng WKT POINT(KinhDo ViDo)!", 400);
                if (!GisEngine.IsValidNhaTrangCoord(lat, lon))
                    throw new ApiException("R9: Tọa độ " + entityLabel + " phải nằm trong khu vực Nha Trang (Vĩ độ 11.5–12.6, Kinh độ 108.8–109.6)!", 400);
                outLat = lat;
                outLon = lon;
                return GisEngine.FormatPointWkt(lat, lon);
            }

            bool hasLat = HasNonEmpty(body, "ViDo");
            bool hasLng = HasNonEmpty(body, "KinhDo");
            if (hasLat || hasLng)
            {
                if (!hasLat || !hasLng)
                    throw new ApiException("R9: Vui lòng cung cấp đủ cả Vĩ độ (ViDo) và Kinh độ (KinhDo) hoặc chuỗi WKT " + shapeKey + "!", 400);
                double lat, lon;
                if (!double.TryParse(S(body, "ViDo"), NumberStyles.Float, CultureInfo.InvariantCulture, out lat) ||
                    !double.TryParse(S(body, "KinhDo"), NumberStyles.Float, CultureInfo.InvariantCulture, out lon))
                    throw new ApiException("R9: Giá trị Vĩ độ / Kinh độ của " + entityLabel + " không hợp lệ!", 400);
                if (!GisEngine.IsValidNhaTrangCoord(lat, lon))
                    throw new ApiException("R9: Tọa độ " + entityLabel + " phải nằm trong khu vực Nha Trang (Vĩ độ 11.5–12.6, Kinh độ 108.8–109.6)!", 400);
                outLat = lat;
                outLon = lon;
                return GisEngine.FormatPointWkt(lat, lon);
            }

            GetWardCentroidOrDefault(maXP, out outLat, out outLon);
            if (!GisEngine.IsValidNhaTrangCoord(outLat, outLon))
                throw new ApiException("R9: Không xác định được tọa độ hợp lệ trong Nha Trang cho " + entityLabel + "!", 400);
            return GisEngine.FormatPointWkt(outLat, outLon);
        }

        private static object ComputeAge(object ngaySinhObj)
        {
            string s = Convert.ToString(ngaySinhObj ?? "").Trim();
            if (string.IsNullOrEmpty(s)) return null;
            DateTime dob = TravelAlgorithms.ParseDate(s, DateTime.MinValue);
            if (dob == DateTime.MinValue) return null;
            DateTime today = DateTime.Today;
            int age = today.Year - dob.Year;
            if (dob.Date > today.AddYears(-age)) age--;
            return age >= 0 ? (object)age : (object)0;
        }

        private static double ComputeOpenHours(object gioMoObj, object gioDongObj)
        {
            int mo = TravelAlgorithms.ToPhut(gioMoObj);
            int dong = TravelAlgorithms.ToPhut(gioDongObj);
            return dong > mo ? Math.Round((dong - mo) / 60.0, 2) : 0.0;
        }

        private static int ComputeSoNgay(object ngayBdObj, object ngayKtObj)
        {
            DateTime bd = TravelAlgorithms.ParseDate(ngayBdObj, DateTime.Today);
            DateTime kt = TravelAlgorithms.ParseDate(ngayKtObj, bd);
            return Math.Max(1, (kt - bd).Days + 1);
        }

        private static void EnrichDestinationRow(Dictionary<string, object> r)
        {
            if (r == null) return;
            double lat, lon;
            if (!GisEngine.TryParsePointWkt(Convert.ToString(r.ContainsKey("ShapeDDDV") ? r["ShapeDDDV"] ?? "" : ""), out lat, out lon))
            {
                lat = TravelAlgorithms.StartLat;
                lon = TravelAlgorithms.StartLng;
            }
            r["ViDo"] = lat;
            r["KinhDo"] = lon;
            r["SoGioMoCua"] = ComputeOpenHours(
                r.ContainsKey("GioMo") ? r["GioMo"] : null,
                r.ContainsKey("GioDong") ? r["GioDong"] : null);
            r["GiaVe"] = r.ContainsKey("GiaVe") ? Math.Round(TravelAlgorithms.Dbl(r["GiaVe"], 0.0), 0) : 0.0;
        }

        private static void EnrichPartnerRow(Dictionary<string, object> r)
        {
            if (r == null) return;
            double lat, lon;
            if (!GisEngine.TryParsePointWkt(Convert.ToString(r.ContainsKey("ShapeDVDK") ? r["ShapeDVDK"] ?? "" : ""), out lat, out lon))
            {
                lat = TravelAlgorithms.StartLat;
                lon = TravelAlgorithms.StartLng;
            }
            r["ViDo"] = lat;
            r["KinhDo"] = lon;
        }

        private static void EnrichWardRow(Dictionary<string, object> r)
        {
            if (r == null) return;
            string shape = Convert.ToString(r.ContainsKey("ShapeXP") ? r["ShapeXP"] ?? "" : "");
            double lat, lon;
            if (!GisEngine.ComputePolygonCentroid(shape, out lat, out lon))
            {
                lat = TravelAlgorithms.StartLat;
                lon = TravelAlgorithms.StartLng;
            }
            var ring = GisEngine.ParseWktPolygon(shape);
            r["ViDo"] = lat;
            r["KinhDo"] = lon;
            r["TamViDo"] = lat;
            r["TamKinhDo"] = lon;
            r["areaKm2"] = GisEngine.PolygonAreaKm2(ring);
            r["perimeterKm"] = GisEngine.PolygonPerimeterKm(ring);
        }

        private static void EnrichCustomerRow(Dictionary<string, object> r)
        {
            if (r == null) return;
            string ho = Convert.ToString(r.ContainsKey("HoKH") ? r["HoKH"] ?? "" : "").Trim();
            string ten = Convert.ToString(r.ContainsKey("TenKH") ? r["TenKH"] ?? "" : "").Trim();
            r["HoTen"] = (ho + " " + ten).Trim();
            r["Tuoi"] = ComputeAge(r.ContainsKey("NgaySinh") ? r["NgaySinh"] : null);
        }

        private static void EnrichStaffRow(Dictionary<string, object> r)
        {
            if (r == null) return;
            string ho = Convert.ToString(r.ContainsKey("HoNV") ? r["HoNV"] ?? "" : "").Trim();
            string ten = Convert.ToString(r.ContainsKey("TenNV") ? r["TenNV"] ?? "" : "").Trim();
            string maLoai = Convert.ToString(r.ContainsKey("MaLoaiNV") ? r["MaLoaiNV"] ?? "" : "");
            string tenLoai = Convert.ToString(r.ContainsKey("TenLoaiNV") ? r["TenLoaiNV"] ?? "" : "");
            r["HoTen"] = (ho + " " + ten).Trim();
            r["VaiTro"] = IsAdminRoleRow(maLoai, tenLoai) ? "Quản trị viên" : "Nhân viên";
        }

        private static void EnrichItineraryRow(Dictionary<string, object> r)
        {
            if (r == null) return;
            if (r.ContainsKey("TenKH") && !r.ContainsKey("HoTenKH"))
                r["HoTenKH"] = r["TenKH"];
            if (r.ContainsKey("TenNV") && !r.ContainsKey("HoTenNV"))
                r["HoTenNV"] = r["TenNV"];
            r["SoNgay"] = ComputeSoNgay(
                r.ContainsKey("NgayBD") ? r["NgayBD"] : null,
                r.ContainsKey("NgayKT") ? r["NgayKT"] : null);
            double ve = r.ContainsKey("TongTienVe") ? Math.Round(TravelAlgorithms.Dbl(r["TongTienVe"], 0.0), 0) : 0.0;
            double dv = r.ContainsKey("TongTienDVDK") ? Math.Round(TravelAlgorithms.Dbl(r["TongTienDVDK"], 0.0), 0) : 0.0;
            r["TongTienVe"] = ve;
            r["TongTienDVDK"] = dv;
            r["TongChiPhi"] = Math.Round(ve + dv, 0);
        }

        private static void ValidateArrivalTimeR12(string gioDen, string gioMo, string gioDong, string label)
        {
            if (string.IsNullOrEmpty(gioDen)) return;
            if (!IsValidTimeHHmm(gioDen))
                throw new ApiException("R12: Giờ đến tại [" + label + "] phải có định dạng HH:mm hợp lệ!", 400);
            string gd = NormTime(gioDen);
            string gm = NormTime(gioMo);
            string gdo = NormTime(gioDong);
            if (!string.IsNullOrEmpty(gm) && !string.IsNullOrEmpty(gdo) &&
                (TravelAlgorithms.ToPhut(gd) < TravelAlgorithms.ToPhut(gm) || TravelAlgorithms.ToPhut(gd) > TravelAlgorithms.ToPhut(gdo)))
            {
                throw new ApiException("R12: Giờ đến (" + gd + ") tại [" + label + "] phải nằm trong khung giờ mở cửa [" + gm + " – " + gdo + "]!", 400);
            }
        }

        // ------------------------------------------------------------------
        // SESSION / AUTH / USERS / DASHBOARD / HELP
        // ------------------------------------------------------------------
        private Dictionary<string, object> BuildUserObject()
        {
            if (!Session.IsLoggedIn) return null;
            return new Dictionary<string, object>
            {
                { "role", Session.Role },
                { "name", Session.HoTen },
                { "hoTen", Session.HoTen },
                { "id", Session.Id },
                { "identifier", Session.Identifier },
                { "username", Session.Username },
                { "title", Session.Title },
                { "maLoai", Session.MaLoai },
                { "maNV", Session.MaNV },
                { "maKH", Session.MaKH },
                { "isAdmin", Session.IsAdmin },
                { "isNV", Session.IsNV },
                { "isKH", Session.IsKH },
                { "isGuest", Session.IsGuest },
                { "loggedIn", Session.IsLoggedIn }
            };
        }

        public Dictionary<string, object> GetSessionInfo()
        {
            var user = BuildUserObject();
            return new Dictionary<string, object>
            {
                { "loggedIn", Session.IsLoggedIn },
                { "username", Session.Username },
                { "identifier", Session.Identifier },
                { "role", Session.Role },
                { "id", Session.Id },
                { "name", Session.HoTen },
                { "hoTen", Session.HoTen },
                { "title", Session.Title },
                { "maLoai", Session.MaLoai },
                { "maNV", Session.MaNV },
                { "maKH", Session.MaKH },
                { "isAdmin", Session.IsAdmin },
                { "isNV", Session.IsNV },
                { "isKH", Session.IsKH },
                { "isGuest", Session.IsGuest },
                { "user", user }
            };
        }

        public static string HashPassword(string password, string fixedSalt = null)
        {
            string salt = fixedSalt;
            if (string.IsNullOrEmpty(salt))
            {
                byte[] buf = new byte[8];
                using (RandomNumberGenerator rng = RandomNumberGenerator.Create())
                {
                    rng.GetBytes(buf);
                }
                StringBuilder sb = new StringBuilder(16);
                foreach (byte b in buf) sb.Append(b.ToString("x2"));
                salt = sb.ToString();
            }
            return SqliteDb.ComputeSaltedSha256(password ?? "", salt);
        }

        public static bool VerifyPassword(string password, string storedHash)
        {
            if (string.IsNullOrEmpty(password) || string.IsNullOrEmpty(storedHash)) return false;
            string[] parts = storedHash.Trim().Split(':');
            if (parts.Length != 3 || !string.Equals(parts[0], "sha256", StringComparison.Ordinal)) return false;
            string expected = SqliteDb.ComputeSaltedSha256(password, parts[1]);
            return string.Equals(expected, storedHash.Trim(), StringComparison.OrdinalIgnoreCase);
        }

        private static string NormalizeUsername(string u)
        {
            return (u ?? "").Trim().ToLowerInvariant();
        }

        public Dictionary<string, object> Login(string identifier, string password = "")
        {
            identifier = (identifier ?? "").Trim();
            password = password ?? "";
            if (string.IsNullOrEmpty(identifier) || string.IsNullOrEmpty(password))
                throw new ApiException("Vui lòng nhập đầy đủ Tên đăng nhập và Mật khẩu!", 400);

            string idLow = identifier.ToLowerInvariant();
            var tk = _db.QueryOne("SELECT * FROM sys_TaiKhoan WHERE lower(TRIM(TenDangNhap))=? LIMIT 1", idLow);
            Dictionary<string, object> nv = null;
            Dictionary<string, object> kh = null;

            if (tk == null)
            {
                nv = _db.QueryOne(
                    "SELECT nv.MaNV, nv.MaLoaiNV, nv.HoNV, nv.TenNV, l.TenLoaiNV " +
                    "FROM NhanVien nv LEFT JOIN LoaiNV l ON nv.MaLoaiNV=l.MaLoaiNV " +
                    "WHERE lower(TRIM(nv.MaNV))=? LIMIT 1", idLow);
                if (nv != null)
                    tk = _db.QueryOne("SELECT * FROM sys_TaiKhoan WHERE MaNV=? LIMIT 1", Convert.ToString(nv["MaNV"] ?? ""));
            }
            if (tk == null && nv == null)
            {
                kh = _db.QueryOne(
                    "SELECT k.MaKH, k.MaLoaiKH, k.HoKH, k.TenKH, k.SDT, k.Gmail, l.TenLoaiKH " +
                    "FROM KhachHang k LEFT JOIN LoaiKH l ON k.MaLoaiKH=l.MaLoaiKH " +
                    "WHERE lower(TRIM(k.MaKH))=? OR lower(TRIM(COALESCE(k.Gmail,'')))=? OR TRIM(COALESCE(k.SDT,''))=? LIMIT 1",
                    idLow, idLow, identifier);
                if (kh != null)
                    tk = _db.QueryOne("SELECT * FROM sys_TaiKhoan WHERE MaKH=? LIMIT 1", Convert.ToString(kh["MaKH"] ?? ""));
            }

            if (tk == null || !VerifyPassword(password, Convert.ToString(tk["MatKhauHash"] ?? "")))
                throw new ApiException("Tên đăng nhập hoặc mật khẩu không chính xác!", 401);
            if (string.Equals(Convert.ToString(tk["TrangThai"] ?? ""), "Tạm khóa", StringComparison.OrdinalIgnoreCase))
                throw new ApiException("Tài khoản của bạn hiện đang tạm khóa!", 403);

            string tenDN = Convert.ToString(tk["TenDangNhap"] ?? idLow);
            try
            {
                _db.Execute("UPDATE sys_TaiKhoan SET LanDangNhapCuoi=datetime('now','+7 hours') WHERE TenDangNhap=?", tenDN);
            }
            catch { }

            string tkMaNV = Convert.ToString(tk["MaNV"] ?? "");
            string tkMaKH = Convert.ToString(tk["MaKH"] ?? "");

            if (!string.IsNullOrEmpty(tkMaNV))
            {
                if (nv == null)
                    nv = _db.QueryOne(
                        "SELECT nv.MaNV, nv.MaLoaiNV, nv.HoNV, nv.TenNV, l.TenLoaiNV " +
                        "FROM NhanVien nv LEFT JOIN LoaiNV l ON nv.MaLoaiNV=l.MaLoaiNV WHERE nv.MaNV=?", tkMaNV);
                if (nv != null)
                {
                    string maNV = Convert.ToString(nv["MaNV"] ?? "");
                    string maLoai = Convert.ToString(nv["MaLoaiNV"] ?? "");
                    string tenLoai = Convert.ToString(nv["TenLoaiNV"] ?? "");
                    bool isAdmin = IsAdminRoleRow(maLoai, tenLoai);

                    Session.Identifier = tenDN;
                    Session.Username = tenDN;
                    Session.Role = isAdmin ? "Quản trị viên" : "Nhân viên";
                    Session.Id = maNV;
                    Session.MaNV = maNV;
                    Session.MaKH = "";
                    Session.HoTen = (Convert.ToString(nv["HoNV"] ?? "") + " " + Convert.ToString(nv["TenNV"] ?? "")).Trim();
                    Session.Title = string.IsNullOrEmpty(tenLoai) ? Session.Role : tenLoai;
                    Session.MaLoai = maLoai;
                    return GetSessionInfo();
                }
            }

            if (!string.IsNullOrEmpty(tkMaKH))
            {
                if (kh == null)
                    kh = _db.QueryOne(
                        "SELECT k.MaKH, k.MaLoaiKH, k.HoKH, k.TenKH, k.SDT, k.Gmail, l.TenLoaiKH " +
                        "FROM KhachHang k LEFT JOIN LoaiKH l ON k.MaLoaiKH=l.MaLoaiKH WHERE k.MaKH=?", tkMaKH);
                if (kh != null)
                {
                    string maKH = Convert.ToString(kh["MaKH"] ?? "");
                    string maLoai = Convert.ToString(kh["MaLoaiKH"] ?? "TH");
                    string tenLoai = Convert.ToString(kh["TenLoaiKH"] ?? "Khách hàng");

                    Session.Identifier = tenDN;
                    Session.Username = tenDN;
                    Session.Role = "Khách hàng";
                    Session.Id = maKH;
                    Session.MaNV = "";
                    Session.MaKH = maKH;
                    Session.HoTen = (Convert.ToString(kh["HoKH"] ?? "") + " " + Convert.ToString(kh["TenKH"] ?? "")).Trim();
                    Session.Title = string.IsNullOrEmpty(tenLoai) ? "Khách hàng" : tenLoai;
                    Session.MaLoai = maLoai;
                    return GetSessionInfo();
                }
            }

            throw new ApiException("Tài khoản chưa liên kết hồ sơ hợp lệ!", 401);
        }

        public object ChangePassword(string oldPassword, string newPassword)
        {
            RequireLoggedIn();
            if (Session.IsGuest) throw new ApiException("Khách vãng lai không thể đổi mật khẩu.", 403);
            oldPassword = oldPassword ?? "";
            newPassword = newPassword ?? "";
            if (string.IsNullOrEmpty(oldPassword) || string.IsNullOrEmpty(newPassword))
                throw new ApiException("Vui lòng nhập đầy đủ mật khẩu hiện tại và mật khẩu mới!", 400);
            if (newPassword.Length < 6)
                throw new ApiException("Mật khẩu mới phải có tối thiểu 6 ký tự!", 400);

            var tk = _db.QueryOne("SELECT * FROM sys_TaiKhoan WHERE lower(TenDangNhap)=lower(?) LIMIT 1", Session.Username);
            if (tk == null || !VerifyPassword(oldPassword, Convert.ToString(tk["MatKhauHash"] ?? "")))
                throw new ApiException("Mật khẩu hiện tại không chính xác!", 400);

            _db.Execute("UPDATE sys_TaiKhoan SET MatKhauHash=? WHERE TenDangNhap=?",
                HashPassword(newPassword), Convert.ToString(tk["TenDangNhap"]));
            return new Dictionary<string, object> { { "message", "Đổi mật khẩu thành công!" } };
        }

        public object ResetUserPassword(string tenDangNhap, string newPassword)
        {
            RequireAdmin();
            string u = NormalizeUsername(tenDangNhap);
            if (string.IsNullOrEmpty(u) || (newPassword ?? "").Length < 6)
                throw new ApiException("Vui lòng nhập Tên đăng nhập và mật khẩu mới tối thiểu 6 ký tự!", 400);
            int n = _db.Execute("UPDATE sys_TaiKhoan SET MatKhauHash=? WHERE lower(TenDangNhap)=?", HashPassword(newPassword), u);
            if (n == 0) throw new ApiException("Không tìm thấy tài khoản [" + u + "].", 404);
            return new Dictionary<string, object> { { "message", "Đã đặt lại mật khẩu cho tài khoản [" + u + "]." } };
        }

        public object ToggleAccountStatus(string tenDangNhap)
        {
            RequireAdmin();
            string u = NormalizeUsername(tenDangNhap);
            if (string.IsNullOrEmpty(u)) throw new ApiException("Thiếu Tên đăng nhập.", 400);
            if (string.Equals(u, NormalizeUsername(Session.Username), StringComparison.OrdinalIgnoreCase))
                throw new ApiException("Không thể khóa tài khoản đang đăng nhập!", 400);
            var tk = _db.QueryOne("SELECT * FROM sys_TaiKhoan WHERE lower(TenDangNhap)=? LIMIT 1", u);
            if (tk == null) throw new ApiException("Không tìm thấy tài khoản.", 404);
            string cur = Convert.ToString(tk["TrangThai"] ?? "Hoạt động");
            string next = string.Equals(cur, "Tạm khóa", StringComparison.OrdinalIgnoreCase) ? "Hoạt động" : "Tạm khóa";
            _db.Execute("UPDATE sys_TaiKhoan SET TrangThai=? WHERE TenDangNhap=?", next, Convert.ToString(tk["TenDangNhap"]));
            return new Dictionary<string, object>
            {
                { "TrangThai", next },
                { "message", "Đã chuyển trạng thái tài khoản [" + u + "] sang " + next + "." }
            };
        }

        public object UpsertLiveLocation(Dictionary<string, object> body)
        {
            RequireLoggedIn();
            double lat = TravelAlgorithms.Dbl(body.ContainsKey("lat") ? body["lat"] : (body.ContainsKey("ViDo") ? body["ViDo"] : null), double.NaN);
            double lng = TravelAlgorithms.Dbl(body.ContainsKey("lng") ? body["lng"] : (body.ContainsKey("lon") ? body["lon"] : (body.ContainsKey("KinhDo") ? body["KinhDo"] : null)), double.NaN);
            if (double.IsNaN(lat) || double.IsNaN(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180)
                throw new ApiException("Tọa độ GPS không hợp lệ.", 400);

            double acc = Math.Max(1.0, TravelAlgorithms.Dbl(body.ContainsKey("accuracy") ? body["accuracy"] : null, 15.0));
            double spd = Math.Max(0.0, TravelAlgorithms.Dbl(body.ContainsKey("speed") ? body["speed"] : null, 0.0));
            double hdg = TravelAlgorithms.Dbl(body.ContainsKey("heading") ? body["heading"] : null, 0.0);
            string maLT = NStr(body, "maLT") != null ? S(body, "maLT") : (NStr(body, "MaLT") != null ? S(body, "MaLT") : null);
            string devId = Regex.Replace(SDef(body, "deviceId", "WEB"), "[^a-zA-Z0-9_:-]", "");
            if (devId.Length > 40) devId = devId.Substring(0, 40);

            string maPhien = Session.IsKH
                ? "KH:" + Session.MaKH
                : (Session.IsAdmin || Session.IsNV)
                    ? "NV:" + Session.MaNV
                    : "GUEST:" + (string.IsNullOrEmpty(devId) ? "WEB" : devId);

            string nowIso = DateTime.UtcNow.ToString("o");
            _db.Execute(
                "INSERT INTO sys_ViTriLive (MaPhien, TenDangNhap, HoTen, VaiTro, MaLT, ViDo, KinhDo, DoChinhXac, TocDoKmh, HuongDi, CapNhatLuc) " +
                "VALUES (?,?,?,?,?,?,?,?,?,?,?) " +
                "ON CONFLICT(MaPhien) DO UPDATE SET TenDangNhap=excluded.TenDangNhap, HoTen=excluded.HoTen, VaiTro=excluded.VaiTro, " +
                "MaLT=excluded.MaLT, ViDo=excluded.ViDo, KinhDo=excluded.KinhDo, DoChinhXac=excluded.DoChinhXac, TocDoKmh=excluded.TocDoKmh, " +
                "HuongDi=excluded.HuongDi, CapNhatLuc=excluded.CapNhatLuc",
                maPhien, Session.Username ?? "guest", Session.HoTen ?? "Khách tham quan", Session.Role, maLT,
                Math.Round(lat, 6), Math.Round(lng, 6), Math.Round(acc, 1), Math.Round(spd, 1), Math.Round(hdg, 1), nowIso);

            return new Dictionary<string, object>
            {
                { "MaPhien", maPhien },
                { "TenDangNhap", Session.Username ?? "guest" },
                { "HoTen", Session.HoTen ?? "" },
                { "VaiTro", Session.Role },
                { "MaLT", maLT },
                { "ViDo", Math.Round(lat, 6) },
                { "KinhDo", Math.Round(lng, 6) },
                { "DoChinhXac", Math.Round(acc, 1) },
                { "TocDoKmh", Math.Round(spd, 1) },
                { "HuongDi", Math.Round(hdg, 1) },
                { "CapNhatLuc", nowIso }
            };
        }

        public object GetLiveLocations()
        {
            RequireLoggedIn();
            var rows = _db.Query("SELECT * FROM sys_ViTriLive ORDER BY CapNhatLuc DESC");
            if (Session.IsAdmin || Session.IsNV) return rows;
            var filtered = new List<Dictionary<string, object>>();
            foreach (var r in rows)
            {
                string mp = Convert.ToString(r["MaPhien"] ?? "");
                if (Session.IsKH && mp == "KH:" + Session.MaKH) filtered.Add(r);
                else if (Session.IsGuest && mp.StartsWith("GUEST:", StringComparison.Ordinal)) filtered.Add(r);
            }
            return filtered;
        }

        public Dictionary<string, object> GuestLogin()
        {
            Session.Identifier = "guest";
            Session.Username = "guest";
            Session.Role = "Khách vãng lai";
            Session.Id = "guest";
            Session.MaNV = "";
            Session.MaKH = "";
            Session.HoTen = "Người dùng vãng lai";
            Session.Title = "Khách vãng lai";
            Session.MaLoai = "";
            return GetSessionInfo();
        }

        public Dictionary<string, object> Logout()
        {
            Session = new SessionState();
            return GetSessionInfo();
        }

        public void SyncCloudSession(Dictionary<string, object> user)
        {
            if (user == null)
            {
                Session = new SessionState();
                return;
            }
            string role = S(user, "role");
            string username = S(user, "username");
            string identifier = SDef(user, "identifier", username);
            if (string.IsNullOrEmpty(role) && string.IsNullOrEmpty(username) && string.IsNullOrEmpty(identifier))
            {
                Session = new SessionState();
                return;
            }
            Session = new SessionState
            {
                Username = username,
                Identifier = identifier,
                Role = role,
                Id = S(user, "id"),
                MaNV = S(user, "maNV"),
                MaKH = S(user, "maKH"),
                HoTen = SDef(user, "hoTen", S(user, "name")),
                Title = SDef(user, "title", role),
                MaLoai = S(user, "maLoai")
            };
        }

        public object RegisterCustomer(Dictionary<string, object> body)
        {
            string rawUser = NormalizeUsername(SDef(body, "TenDangNhap", S(body, "username")));
            string matKhau = SDef(body, "MatKhau", S(body, "password"));
            string xacNhan = SDef(body, "XacNhanMatKhau", S(body, "confirmPassword"));
            string ho = S(body, "HoKH");
            string ten = S(body, "TenKH");
            string gt = SDef(body, "GioiTinh", "Nam");
            string ns = S(body, "NgaySinh");
            string diaChi = S(body, "DiaChi");
            string sdt = S(body, "SDT");
            string gmail = S(body, "Gmail");

            if (!Regex.IsMatch(rawUser, "^[a-z0-9_.-]{3,32}$"))
                throw new ApiException("Tên đăng nhập phải từ 3–32 ký tự chữ thường, số hoặc '.', '_', '-'.");
            if (matKhau.Length < 6)
                throw new ApiException("Mật khẩu đăng ký phải có tối thiểu 6 ký tự!");
            if (!string.IsNullOrEmpty(xacNhan) && xacNhan != matKhau)
                throw new ApiException("Mật khẩu xác nhận không khớp!");
            if (TravelAlgorithms.IntVal(_db.Scalar("SELECT COUNT(*) FROM sys_TaiKhoan WHERE lower(TenDangNhap)=?", rawUser), 0) > 0)
                throw new ApiException("Tên đăng nhập [" + rawUser + "] đã tồn tại trên hệ thống!");

            if (string.IsNullOrEmpty(ho) || string.IsNullOrEmpty(ten) || string.IsNullOrEmpty(sdt) || string.IsNullOrEmpty(gmail))
                throw new ApiException("Vui lòng nhập đầy đủ Họ, Tên, Số điện thoại và Gmail!");
            if (!ValidGenders.Contains(gt))
                throw new ApiException("R5: Giới tính khách hàng chỉ được là 'Nam', 'Nữ' hoặc 'Khác'!");
            if (!string.IsNullOrEmpty(ns))
            {
                if (!IsValidIsoDate(ns) || TravelAlgorithms.ParseDate(ns, DateTime.Today) >= DateTime.Today)
                    throw new ApiException("R6: Ngày sinh khách hàng phải nhỏ hơn ngày hiện tại!");
            }
            if (gmail.IndexOf('@') < 1 || gmail.IndexOf('@') == gmail.Length - 1)
                throw new ApiException("R7: Địa chỉ Gmail không hợp lệ (phải chứa ký tự '@')!");
            if (TravelAlgorithms.IntVal(_db.Scalar("SELECT COUNT(*) FROM KhachHang WHERE SDT=?", sdt), 0) > 0)
                throw new ApiException("R7: Số điện thoại [" + sdt + "] đã tồn tại trên hệ thống!");
            if (TravelAlgorithms.IntVal(_db.Scalar("SELECT COUNT(*) FROM KhachHang WHERE lower(Gmail)=lower(?)", gmail), 0) > 0)
                throw new ApiException("R7: Địa chỉ Gmail [" + gmail + "] đã tồn tại trên hệ thống!");
            if (_db.QueryOne("SELECT MaLoaiKH FROM LoaiKH WHERE MaLoaiKH='TH'") == null)
                throw new ApiException("Hạng thành viên mặc định 'TH' chưa tồn tại trong danh mục LoaiKH!");

            string maKH = NextCode("KH", "KhachHang", "MaKH", 3);
            _db.Execute(
                "INSERT INTO KhachHang (MaKH, MaLoaiKH, HoKH, TenKH, NgaySinh, DiaChi, SDT, GioiTinh, Gmail) " +
                "VALUES (?,?,?,?,?,?,?,?,?)",
                maKH, "TH", ho, ten, string.IsNullOrEmpty(ns) ? null : ns.Substring(0, 10),
                string.IsNullOrEmpty(diaChi) ? null : diaChi, sdt, gt, gmail);
            _db.Execute(
                "INSERT INTO sys_TaiKhoan (TenDangNhap, MatKhauHash, LoaiTK, MaNV, MaKH, TrangThai) VALUES (?,?,?,?,?,?)",
                rawUser, HashPassword(matKhau), "KH", null, maKH, "Hoạt động");

            return new Dictionary<string, object>
            {
                { "maKH", maKH },
                { "MaKH", maKH },
                { "TenDangNhap", rawUser },
                { "identifier", rawUser },
                { "sdt", sdt },
                { "gmail", gmail },
                { "message", "Đăng ký tài khoản thành công! Vui lòng đăng nhập bằng tài khoản [" + rawUser + "]." }
            };
        }

        public object GetUsers(string roleFilter)
        {
            RequireAdmin();
            string rFilter = (roleFilter ?? "").Trim();

            var tkByNv = new Dictionary<string, Dictionary<string, object>>(StringComparer.OrdinalIgnoreCase);
            var tkByKh = new Dictionary<string, Dictionary<string, object>>(StringComparer.OrdinalIgnoreCase);
            foreach (var tk in _db.Query("SELECT TenDangNhap, LoaiTK, MaNV, MaKH, TrangThai, LanDangNhapCuoi FROM sys_TaiKhoan"))
            {
                string nvId = Convert.ToString(tk["MaNV"] ?? "");
                string khId = Convert.ToString(tk["MaKH"] ?? "");
                if (!string.IsNullOrEmpty(nvId)) tkByNv[nvId] = tk;
                if (!string.IsNullOrEmpty(khId)) tkByKh[khId] = tk;
            }

            var staffRows = _db.Query(
                "SELECT nv.MaNV, nv.MaLoaiNV, nv.HoNV, nv.TenNV, l.TenLoaiNV, " +
                "(SELECT COUNT(*) FROM LichTrinh lt WHERE lt.MaNV=nv.MaNV) AS SoLichTrinh " +
                "FROM NhanVien nv INNER JOIN LoaiNV l ON nv.MaLoaiNV=l.MaLoaiNV ORDER BY nv.MaNV");
            var staff = new List<Dictionary<string, object>>();
            var accounts = new List<Dictionary<string, object>>();

            foreach (var r in staffRows)
            {
                string maNV = Convert.ToString(r["MaNV"] ?? "");
                string maLoai = Convert.ToString(r["MaLoaiNV"] ?? "");
                string tenLoai = Convert.ToString(r["TenLoaiNV"] ?? "");
                string hoTen = (Convert.ToString(r["HoNV"] ?? "") + " " + Convert.ToString(r["TenNV"] ?? "")).Trim();
                string vaiTro = IsAdminRoleRow(maLoai, tenLoai) ? "Quản trị viên" : "Nhân viên";
                int soLT = TravelAlgorithms.IntVal(r["SoLichTrinh"], 0);
                var tk = tkByNv.ContainsKey(maNV) ? tkByNv[maNV] : null;
                string tenDN = tk != null ? Convert.ToString(tk["TenDangNhap"] ?? maNV.ToLowerInvariant()) : maNV.ToLowerInvariant();
                string trangThai = tk != null ? Convert.ToString(tk["TrangThai"] ?? "Hoạt động") : "Hoạt động";

                if (!string.IsNullOrEmpty(rFilter) && vaiTro != rFilter && !string.Equals(maLoai, rFilter, StringComparison.OrdinalIgnoreCase))
                    continue;

                var item = new Dictionary<string, object>
                {
                    { "MaNV", maNV },
                    { "MaLoaiNV", maLoai },
                    { "TenLoaiNV", tenLoai },
                    { "HoNV", r["HoNV"] },
                    { "TenNV", r["TenNV"] },
                    { "HoTen", hoTen },
                    { "VaiTro", vaiTro },
                    { "TenDangNhap", tenDN },
                    { "TrangThai", trangThai },
                    { "SoLichTrinh", soLT }
                };
                staff.Add(item);
                accounts.Add(new Dictionary<string, object>
                {
                    { "khoa", "NV:" + maNV },
                    { "loai", "NV" },
                    { "ma", maNV },
                    { "identifier", tenDN },
                    { "tenDangNhap", tenDN },
                    { "trangThai", trangThai },
                    { "hoTen", hoTen },
                    { "vaiTro", vaiTro },
                    { "chucDanh", tenLoai },
                    { "maLoai", maLoai },
                    { "soLichTrinh", soLT }
                });
            }

            var custRows = _db.Query(
                "SELECT k.MaKH, k.MaLoaiKH, k.HoKH, k.TenKH, k.NgaySinh, k.DiaChi, k.SDT, k.GioiTinh, k.Gmail, l.TenLoaiKH, " +
                "(SELECT COUNT(*) FROM LichTrinh lt WHERE lt.MaKH=k.MaKH) AS SoLichTrinh " +
                "FROM KhachHang k INNER JOIN LoaiKH l ON k.MaLoaiKH=l.MaLoaiKH ORDER BY k.MaKH");
            var customers = new List<Dictionary<string, object>>();
            foreach (var r in custRows)
            {
                EnrichCustomerRow(r);
                string maKH = Convert.ToString(r["MaKH"] ?? "");
                string hoTen = Convert.ToString(r["HoTen"] ?? "");
                var tk = tkByKh.ContainsKey(maKH) ? tkByKh[maKH] : null;
                string tenDN = tk != null ? Convert.ToString(tk["TenDangNhap"] ?? maKH.ToLowerInvariant()) : maKH.ToLowerInvariant();
                string trangThai = tk != null ? Convert.ToString(tk["TrangThai"] ?? "Hoạt động") : "Hoạt động";
                r["TenDangNhap"] = tenDN;
                r["TrangThai"] = trangThai;
                if (string.IsNullOrEmpty(rFilter) || rFilter == "Khách hàng")
                {
                    customers.Add(r);
                    accounts.Add(new Dictionary<string, object>
                    {
                        { "khoa", "KH:" + maKH },
                        { "loai", "KH" },
                        { "ma", maKH },
                        { "identifier", tenDN },
                        { "tenDangNhap", tenDN },
                        { "trangThai", trangThai },
                        { "hoTen", hoTen },
                        { "vaiTro", "Khách hàng" },
                        { "chucDanh", r["TenLoaiKH"] },
                        { "maLoai", r["MaLoaiKH"] },
                        { "sdt", r["SDT"] },
                        { "gmail", r["Gmail"] },
                        { "soLichTrinh", TravelAlgorithms.IntVal(r["SoLichTrinh"], 0) }
                    });
                }
            }

            return new Dictionary<string, object>
            {
                { "staff", staff },
                { "employees", staff },
                { "customers", customers },
                { "accounts", accounts },
                { "loaiNV", _db.Query("SELECT MaLoaiNV, TenLoaiNV FROM LoaiNV ORDER BY MaLoaiNV") },
                { "loaiKH", _db.Query("SELECT MaLoaiKH, TenLoaiKH FROM LoaiKH ORDER BY MaLoaiKH") }
            };
        }

        public object SaveUser(Dictionary<string, object> body)
        {
            RequireAdmin();
            string action = S(body, "action").ToLowerInvariant();
            if (action == "delete")
                return DeleteUser(S(body, "MaNV"));

            bool isNew = body.ContainsKey("isNew") && Convert.ToBoolean(body["isNew"]);
            string id = S(body, "MaNV");
            if (isNew && string.IsNullOrEmpty(id)) id = NextCode("NV", "NhanVien", "MaNV", 2);
            string maLoai = SDef(body, "MaLoaiNV", "LNV02");
            string ho = S(body, "HoNV");
            string ten = S(body, "TenNV");

            if (string.IsNullOrEmpty(id) || string.IsNullOrEmpty(ho) || string.IsNullOrEmpty(ten))
                throw new ApiException("Vui lòng nhập đầy đủ Mã NV, Họ và Tên nhân viên!");
            if (_db.QueryOne("SELECT MaLoaiNV FROM LoaiNV WHERE MaLoaiNV=?", maLoai) == null)
                throw new ApiException("Loại nhân viên [" + maLoai + "] không tồn tại trong danh mục LoaiNV!");

            var exist = _db.QueryOne("SELECT MaNV FROM NhanVien WHERE MaNV=?", id);
            if (isNew && exist != null)
                throw new ApiException("Mã nhân viên [" + id + "] đã tồn tại!");

            if (exist == null)
            {
                _db.Execute("INSERT INTO NhanVien (MaNV, MaLoaiNV, HoNV, TenNV) VALUES (?,?,?,?)", id, maLoai, ho, ten);
                string uname = NormalizeUsername(SDef(body, "TenDangNhap", id));
                string pw = SDef(body, "MatKhau", "123456");
                if (pw.Length < 6) pw = "123456";
                _db.Execute(
                    "INSERT OR IGNORE INTO sys_TaiKhoan (TenDangNhap, MatKhauHash, LoaiTK, MaNV, MaKH, TrangThai) VALUES (?,?,?,?,?,?)",
                    uname, HashPassword(pw), "NV", id, null, "Hoạt động");
            }
            else
            {
                _db.Execute("UPDATE NhanVien SET MaLoaiNV=?, HoNV=?, TenNV=? WHERE MaNV=?", maLoai, ho, ten, id);
                string pw = S(body, "MatKhau");
                if (!string.IsNullOrEmpty(pw) && pw.Length >= 6)
                    _db.Execute("UPDATE sys_TaiKhoan SET MatKhauHash=? WHERE MaNV=?", HashPassword(pw), id);
            }

            return new Dictionary<string, object>
            {
                { "maNV", id },
                { "MaNV", id },
                { "message", "Đã lưu hồ sơ nhân viên [" + id + "]!" }
            };
        }

        private static string PreviewIds(IEnumerable<string> ids, int max = 5)
        {
            var uniq = new List<string>();
            var seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            foreach (var x in ids)
            {
                string s = (x ?? "").Trim();
                if (!string.IsNullOrEmpty(s) && seen.Add(s)) uniq.Add(s);
            }
            if (uniq.Count <= max) return string.Join(", ", uniq);
            return string.Join(", ", uniq.GetRange(0, max)) + ", ... (+" + (uniq.Count - max) + ")";
        }

        public object DeleteUser(string maNV, bool cascade = false)
        {
            RequireAdmin();
            maNV = (maNV ?? "").Trim();
            if (string.IsNullOrEmpty(maNV)) throw new ApiException("Vui lòng chọn Mã nhân viên cần xóa!");
            if (string.Equals(maNV, Session.MaNV, StringComparison.OrdinalIgnoreCase))
                throw new ApiException("Không thể xóa tài khoản nhân viên đang đăng nhập!");

            var target = _db.QueryOne("SELECT MaNV, MaLoaiNV FROM NhanVien WHERE MaNV=?", maNV);
            if (target != null && string.Equals(Convert.ToString(target["MaLoaiNV"] ?? ""), "LNV01", StringComparison.OrdinalIgnoreCase))
            {
                int adminCount = TravelAlgorithms.IntVal(_db.Scalar("SELECT COUNT(*) FROM NhanVien WHERE MaLoaiNV='LNV01'"), 0);
                if (adminCount <= 1) throw new ApiException("Không thể xóa Quản trị viên cuối cùng của hệ thống!", 400);
            }

            var trips = _db.Query("SELECT MaLT FROM LichTrinh WHERE MaNV=? ORDER BY MaLT", maNV);
            var ltIds = new List<string>();
            foreach (var r in trips) ltIds.Add(Convert.ToString(r["MaLT"] ?? ""));

            string reassignTo = Convert.ToString(_db.Scalar("SELECT MaNV FROM NhanVien WHERE MaNV=? AND MaNV<>?", Session.MaNV ?? "", maNV) ?? "");
            if (string.IsNullOrEmpty(reassignTo))
                reassignTo = Convert.ToString(_db.Scalar("SELECT MaNV FROM NhanVien WHERE MaNV<>? ORDER BY MaNV LIMIT 1", maNV) ?? "");

            if (ltIds.Count > 0 && !cascade)
                throw new ApiException("FK_LINKED:NhanVien: Nhân viên [" + maNV + "] đang phụ trách " + ltIds.Count + " lịch trình (" + PreviewIds(ltIds) + "). Nếu tiếp tục xóa, các lịch trình này sẽ được bàn giao cho [" + (reassignTo != "" ? reassignTo : "QTV") + "] và xóa tài khoản đăng nhập của " + maNV + ".", 409);

            if (ltIds.Count > 0)
            {
                if (string.IsNullOrEmpty(reassignTo)) throw new ApiException("Không còn nhân viên khác để bàn giao lịch trình trước khi xóa.", 409);
                _db.Execute("UPDATE LichTrinh SET MaNV=? WHERE MaNV=?", reassignTo, maNV);
            }
            _db.Execute("DELETE FROM sys_TaiKhoan WHERE MaNV=?", maNV);
            _db.Execute("DELETE FROM NhanVien WHERE MaNV=?", maNV);
            return new Dictionary<string, object>
            {
                { "message", ltIds.Count > 0
                    ? "Đã xóa nhân viên [" + maNV + "] và bàn giao " + ltIds.Count + " lịch trình cho [" + reassignTo + "]."
                    : "Đã xóa nhân viên [" + maNV + "]." }
            };
        }

        public object GetDashboard()
        {
            int kDD = TravelAlgorithms.IntVal(_db.Scalar("SELECT COUNT(*) FROM DiemDenDichVu"), 0);
            int kDV = TravelAlgorithms.IntVal(_db.Scalar("SELECT COUNT(*) FROM DVDiKem"), 0);
            int kXP = TravelAlgorithms.IntVal(_db.Scalar("SELECT COUNT(*) FROM XaPhuong"), 0);
            int kLoaiDD = TravelAlgorithms.IntVal(_db.Scalar("SELECT COUNT(*) FROM LoaiDDDV"), 0);

            int kKH = 0, kNV = 0, kLT = 0, kLuotTQ = 0, kSuCo = 0;
            double kTongKm = 0.0, kTongTienVe = 0.0, kTongTienDVDK = 0.0;
            string hangTV = "", maLoaiKH = "";

            if (Session.IsAdmin || Session.IsNV)
            {
                kKH = TravelAlgorithms.IntVal(_db.Scalar("SELECT COUNT(*) FROM KhachHang"), 0);
                kNV = TravelAlgorithms.IntVal(_db.Scalar("SELECT COUNT(*) FROM NhanVien"), 0);
                kLT = TravelAlgorithms.IntVal(_db.Scalar("SELECT COUNT(*) FROM LichTrinh"), 0);
                kTongKm = Math.Round(TravelAlgorithms.Dbl(_db.Scalar("SELECT COALESCE(SUM(QuangDuong),0) FROM LichTrinh"), 0.0), 2);
                kLuotTQ = TravelAlgorithms.IntVal(_db.Scalar("SELECT COUNT(*) FROM ChiTietLichTrinh"), 0);
                kTongTienVe = Math.Round(TravelAlgorithms.Dbl(_db.Scalar(
                    "SELECT COALESCE(SUM(COALESCE(c.SoLuongVeDDDV,1)*COALESCE(d.GiaVe,0)),0) " +
                    "FROM ChiTietLichTrinh c INNER JOIN DiemDenDichVu d ON c.MaDDDV=d.MaDDDV"), 0.0), 0);
                kTongTienDVDK = Math.Round(TravelAlgorithms.Dbl(_db.Scalar(
                    "SELECT COALESCE(SUM(COALESCE(s.SoLuongDVDK,0)*COALESCE(l.ChiPhi,0)),0) " +
                    "FROM sys_ChiTietDVDK s INNER JOIN DVDiKem dv ON s.MaDVDK=dv.MaDVDK INNER JOIN LoaiDVDK l ON dv.MaLoaiDVDK=l.MaLoaiDVDK"), 0.0), 0);
                kSuCo = TravelAlgorithms.IntVal(_db.Scalar("SELECT COUNT(*) FROM ChiTietLichTrinh WHERE GioDen IS NULL OR TRIM(GioDen)=''"), 0);
            }
            else if (Session.IsKH && !string.IsNullOrEmpty(Session.MaKH))
            {
                kLT = TravelAlgorithms.IntVal(_db.Scalar("SELECT COUNT(*) FROM LichTrinh WHERE MaKH=?", Session.MaKH), 0);
                kTongKm = Math.Round(TravelAlgorithms.Dbl(_db.Scalar("SELECT COALESCE(SUM(QuangDuong),0) FROM LichTrinh WHERE MaKH=?", Session.MaKH), 0.0), 2);
                kLuotTQ = TravelAlgorithms.IntVal(_db.Scalar(
                    "SELECT COUNT(*) FROM ChiTietLichTrinh c INNER JOIN LichTrinh lt ON c.MaLT=lt.MaLT " +
                    "WHERE lt.MaKH=?", Session.MaKH), 0);
                kTongTienVe = Math.Round(TravelAlgorithms.Dbl(_db.Scalar(
                    "SELECT COALESCE(SUM(COALESCE(c.SoLuongVeDDDV,1)*COALESCE(d.GiaVe,0)),0) " +
                    "FROM ChiTietLichTrinh c INNER JOIN LichTrinh lt ON c.MaLT=lt.MaLT " +
                    "INNER JOIN DiemDenDichVu d ON c.MaDDDV=d.MaDDDV " +
                    "WHERE lt.MaKH=?", Session.MaKH), 0.0), 0);
                kTongTienDVDK = Math.Round(TravelAlgorithms.Dbl(_db.Scalar(
                    "SELECT COALESCE(SUM(COALESCE(s.SoLuongDVDK,0)*COALESCE(l.ChiPhi,0)),0) " +
                    "FROM sys_ChiTietDVDK s INNER JOIN LichTrinh lt ON s.MaLT=lt.MaLT " +
                    "INNER JOIN DVDiKem dv ON s.MaDVDK=dv.MaDVDK INNER JOIN LoaiDVDK l ON dv.MaLoaiDVDK=l.MaLoaiDVDK " +
                    "WHERE lt.MaKH=?", Session.MaKH), 0.0), 0);
                kSuCo = TravelAlgorithms.IntVal(_db.Scalar(
                    "SELECT COUNT(*) FROM ChiTietLichTrinh c INNER JOIN LichTrinh lt ON c.MaLT=lt.MaLT " +
                    "WHERE lt.MaKH=? AND (c.GioDen IS NULL OR TRIM(c.GioDen)='')", Session.MaKH), 0);
                var khInfo = _db.QueryOne(
                    "SELECT k.MaLoaiKH, l.TenLoaiKH FROM KhachHang k INNER JOIN LoaiKH l ON k.MaLoaiKH=l.MaLoaiKH WHERE k.MaKH=?", Session.MaKH);
                if (khInfo != null)
                {
                    maLoaiKH = Convert.ToString(khInfo["MaLoaiKH"] ?? "");
                    hangTV = Convert.ToString(khInfo["TenLoaiKH"] ?? "");
                }
            }

            var destByCategory = _db.Query(
                "SELECT l.MaLoaiDDDV, l.TenLoaiDDDV AS label, COUNT(d.MaDDDV) AS value " +
                "FROM LoaiDDDV l LEFT JOIN DiemDenDichVu d ON l.MaLoaiDDDV=d.MaLoaiDDDV " +
                "GROUP BY l.MaLoaiDDDV, l.TenLoaiDDDV ORDER BY value DESC, l.MaLoaiDDDV");

            var destByWard = _db.Query(
                "SELECT x.MaXP, x.TenXP AS label, COUNT(d.MaDDDV) AS value " +
                "FROM XaPhuong x LEFT JOIN DiemDenDichVu d ON x.MaXP=d.MaXP " +
                "GROUP BY x.MaXP, x.TenXP ORDER BY value DESC, x.MaXP");

            var customersByTier = (Session.IsAdmin || Session.IsNV)
                ? _db.Query(
                    "SELECT l.MaLoaiKH, l.TenLoaiKH AS label, COUNT(k.MaKH) AS value " +
                    "FROM LoaiKH l LEFT JOIN KhachHang k ON l.MaLoaiKH=k.MaLoaiKH " +
                    "GROUP BY l.MaLoaiKH, l.TenLoaiKH ORDER BY value DESC, l.MaLoaiKH")
                : new List<Dictionary<string, object>>();

            List<Dictionary<string, object>> itinerariesByMonth;
            List<Dictionary<string, object>> stopsByStatus;
            if (Session.IsAdmin || Session.IsNV)
            {
                itinerariesByMonth = _db.Query(
                    "SELECT substr(NgayBD,1,7) AS label, COUNT(*) AS value, ROUND(COALESCE(SUM(QuangDuong),0),2) AS distanceKm " +
                    "FROM LichTrinh GROUP BY substr(NgayBD,1,7) ORDER BY label");
                stopsByStatus = _db.Query(
                    "SELECT CASE " +
                    "WHEN GioDen IS NULL OR TRIM(GioDen)='' THEN 'Chờ tối ưu' " +
                    "WHEN NgayThamQuan IS NOT NULL AND NgayThamQuan < date('now','+7 hours') THEN 'Đã tham quan' " +
                    "ELSE 'Chưa đi' END AS label, COUNT(*) AS value " +
                    "FROM ChiTietLichTrinh GROUP BY label ORDER BY value DESC");
            }
            else if (Session.IsKH && !string.IsNullOrEmpty(Session.MaKH))
            {
                itinerariesByMonth = _db.Query(
                    "SELECT substr(NgayBD,1,7) AS label, COUNT(*) AS value, ROUND(COALESCE(SUM(QuangDuong),0),2) AS distanceKm " +
                    "FROM LichTrinh WHERE MaKH=? GROUP BY substr(NgayBD,1,7) ORDER BY label", Session.MaKH);
                stopsByStatus = _db.Query(
                    "SELECT CASE " +
                    "WHEN c.GioDen IS NULL OR TRIM(c.GioDen)='' THEN 'Chờ tối ưu' " +
                    "WHEN c.NgayThamQuan IS NOT NULL AND c.NgayThamQuan < date('now','+7 hours') THEN 'Đã tham quan' " +
                    "ELSE 'Chưa đi' END AS label, COUNT(*) AS value " +
                    "FROM ChiTietLichTrinh c INNER JOIN LichTrinh lt ON c.MaLT=lt.MaLT WHERE lt.MaKH=? " +
                    "GROUP BY label ORDER BY value DESC", Session.MaKH);
            }
            else
            {
                itinerariesByMonth = new List<Dictionary<string, object>>();
                stopsByStatus = new List<Dictionary<string, object>>();
            }

            double kTongChiPhi = Math.Round(kTongTienVe + kTongTienDVDK, 0);
            return new Dictionary<string, object>
            {
                { "session", GetSessionInfo() },
                { "kpis", new Dictionary<string, object>
                    {
                        { "diemDen", kDD },
                        { "dvDiKem", kDV },
                        { "xaPhuong", kXP },
                        { "loaiDDDV", kLoaiDD },
                        { "khachHang", kKH },
                        { "nhanVien", kNV },
                        { "lichTrinh", kLT },
                        { "tongQuangDuong", kTongKm },
                        { "luotThamQuan", kLuotTQ },
                        { "tongTienVe", kTongTienVe },
                        { "tongTienDVDK", kTongTienDVDK },
                        { "tongChiPhi", kTongChiPhi },
                        { "doanhThuVe", kTongTienVe },
                        { "suCo", kSuCo },
                        { "hangTV", hangTV },
                        { "maLoaiKH", maLoaiKH }
                    }
                },
                { "charts", new Dictionary<string, object>
                    {
                        { "destinationsByCategory", destByCategory },
                        { "destinationsByWard", destByWard },
                        { "customersByTier", customersByTier },
                        { "itinerariesByMonth", itinerariesByMonth },
                        { "stopsByStatus", stopsByStatus }
                    }
                }
            };
        }

        public object GetHelpTopics()
        {
            return new object[]
            {
                new Dictionary<string, object>
                {
                    { "id", 1 },
                    { "title", "1. Giới thiệu tổng quan hệ thống (11 bảng chuẩn ERD — SPEC v9)" },
                    { "content",
                        "HỆ THỐNG TỐI ƯU HÓA LỊCH TRÌNH CÁ NHÂN – DOKKAEBI TRAVEL\n" +
                        "Địa chỉ: 37 Tô Hiến Thành, P. Tân Lập, TP. Nha Trang | MST: 0108646416\n\n" +
                        "Hệ thống sử dụng cơ sở dữ liệu quan hệ chuẩn hóa kết hợp bản đồ không gian GIS thực tế.\n\n" +
                        "Người dùng đăng nhập bằng Tên đăng nhập và Mật khẩu cá nhân đã đăng ký hoặc được cấp quyền." }
                },
                new Dictionary<string, object>
                {
                    { "id", 2 },
                    { "title", "2. Đăng nhập & Phân quyền 4 vai trò" },
                    { "content",
                        "PHÂN QUYỀN 4 NHÓM TÁC NHÂN:\n\n" +
                        "• Quản trị viên (LNV01): Quản lý nhân viên, danh mục nền tảng, đối tác dịch vụ đi kèm, toàn bộ lớp GIS (gồm DV_ALL, XP_ALL), sao lưu/khôi phục và thống kê.\n" +
                        "• Nhân viên (LNV02–LNV04): Quản lý khách hàng, hạng thành viên, điểm đến, lập & tối ưu hóa lịch trình, xử lý sự cố và thống kê TK01–TK06.\n" +
                        "• Khách hàng: Xem/cập nhật hồ sơ cá nhân, nâng hạng thành viên, tra cứu điểm đến/bản đồ, lập & tối ưu lịch trình của chính mình.\n" +
                        "• Khách vãng lai: Tra cứu điểm đến Nha Trang, khám phá bản đồ điểm đến (DD_ALL) và đăng ký trở thành khách hàng." }
                },
                new Dictionary<string, object>
                {
                    { "id", 3 },
                    { "title", "3. Lập & Tối ưu hóa lộ trình (Nearest-Neighbor + 2-opt)" },
                    { "content",
                        "QUY TRÌNH LẬP & TỐI ƯU HÓA LỊCH TRÌNH:\n\n" +
                        "1. Chọn khách hàng, ngày bắt đầu (NgayBD), ngày kết thúc (NgayKT) và danh sách điểm đến cùng SoLuongVeDDDV.\n" +
                        "2. Bấm Tối ưu lộ trình (xem trước không ghi CSDL): thuật toán Nearest-Neighbor + 2-opt trên đồ thị đường thực NhaTrangRoadGraph sẽ tính ThuTu, NgayThamQuan, GioDen, GioDi, QuangDuong, TongTienVe, TongTienDVDK, TongChiPhi và tuyến ShapeLT (LINESTRING).\n" +
                        "3. Đặt Dịch vụ đi kèm (MaDVDK, SoLuongDVDK > 0) cho từng điểm dừng qua /book-service hoặc xem gợi ý cùng Xã/Phường.\n" +
                        "4. Bấm Lưu lịch trình để xác thực toàn bộ R1, R2, R11–R15 và ghi vào CSDL." }
                },
                new Dictionary<string, object>
                {
                    { "id", 4 },
                    { "title", "4. Xử lý sự cố & Tái tối ưu lộ trình" },
                    { "content",
                        "XỬ LÝ SỰ CỐ THỜI GIAN THỰC:\n\n" +
                        "Khi phát sinh thời tiết xấu, ùn tắc, điểm đến đóng cửa hoặc đổi kế hoạch:\n" +
                        "• Đổi điểm: xóa chặng cũ và chèn điểm thay thế (MaDDDVThayThe) vào ChiTietLichTrinh, giữ nguyên ThuTu và SoLuongVeDDDV, kẹp GioDen vào [GioMo, GioDong] của điểm mới và cập nhật QuangDuong.\n" +
                        "• Hủy chặng: xóa chặng bị hủy khỏi ChiTietLichTrinh và tái tính lộ trình còn lại." }
                },
                new Dictionary<string, object>
                {
                    { "id", 5 },
                    { "title", "5. 15 Ràng buộc toàn vẹn phi khóa (R1 – R15) & 11 Khóa ngoại" },
                    { "content",
                        "15 RÀNG BUỘC TOÀN VẸN PHI KHÓA (R1 – R15):\n\n" +
                        "• R1 (LichTrinh): NgayKT >= NgayBD.\n" +
                        "• R2 (LichTrinh): QuangDuong >= 0 (và > 0 khi ShapeLT không rỗng).\n" +
                        "• R3 (DiemDenDichVu): GioDong > GioMo.\n" +
                        "• R4 (LoaiDVDK): ChiPhi >= 0.\n" +
                        "• R5 (KhachHang): GioiTinh thuộc {'Nam', 'Nữ', 'Khác'}.\n" +
                        "• R6 (KhachHang): NgaySinh < Hôm nay.\n" +
                        "• R7 (KhachHang): SDT duy nhất, Gmail duy nhất và phải chứa '@'.\n" +
                        "• R8 (LoaiDDDV): ThoiLuongThamQuan > 0.\n" +
                        "• R9 (DiemDenDichVu, DVDiKem): ShapeDDDV / ShapeDVDK là WKT POINT(lon lat) hợp lệ trong Nha Trang (ViDo 11.5–12.6, KinhDo 108.8–109.6).\n" +
                        "• R10 (XaPhuong): ShapeXP là WKT POLYGON(...) hợp lệ với >= 4 đỉnh.\n" +
                        "• R11 (ChiTietLichTrinh): ThuTu IS NULL OR ThuTu > 0.\n" +
                        "• R12 (ChiTietLichTrinh): NgayThamQuan thuộc [LichTrinh.NgayBD, LichTrinh.NgayKT]; GioDen thuộc [GioMo, GioDong]; SoLuongVeDDDV > 0.\n" +
                        "• R13 (ChiTietLichTrinh): (MaLT, ThuTu) duy nhất khi ThuTu khác rỗng.\n" +
                        "• R14 (DiemDenDichVu): GiaVe >= 0.\n" +
                        "• R15 (ChiTietLichTrinh): Khi đặt dịch vụ đi kèm (MaDVDK <> NULL) thì SoLuongDVDK > 0." }
                },
                new Dictionary<string, object>
                {
                    { "id", 6 },
                    { "title", "6. Bản đồ GIS không gian thực & Sao lưu dữ liệu" },
                    { "content",
                        "BẢN ĐỒ GIS & SAO LƯU:\n\n" +
                        "• Hỗ trợ truy vấn vùng đệm (Buffer), điểm trong đa giác Xã/Phường (Point-in-Polygon), định vị hệ tọa độ WGS84/UTM 49N (EPSG:32649), đo khoảng cách đường thực và xuất GeoJSON / KML / GPX.\n" +
                        "• Sao lưu nguyên khối tệp SQLite (.db) bằng VACUUM INTO và kiểm tra PRAGMA integrity_check + đủ 11 bảng chuẩn (54 cột, 11 FK) trước khi khôi phục." }
                },
                new Dictionary<string, object>
                {
                    { "id", 7 },
                    { "title", "7. 6 Chỉ tiêu Thống kê (TK01 – TK06) & Báo cáo" },
                    { "content",
                        "6 CHỈ TIÊU THỐNG KÊ:\n\n" +
                        "• TK01: Điểm đến dịch vụ theo Loại điểm đến & Xã/Phường (kèm GiaVe TB).\n" +
                        "• TK02: Đối tác dịch vụ đi kèm theo Loại dịch vụ & Xã/Phường (kèm đơn giá TB).\n" +
                        "• TK03: Lượt lập Lịch trình & tổng quãng đường theo Nhân viên / thời gian (NgayBD).\n" +
                        "• TK04: Tần suất ghé thăm Điểm đến & Tổng vé = SUM(SoLuongVeDDDV).\n" +
                        "• TK05: Cơ cấu Khách hàng theo Hạng thành viên (LoaiKH) & Giới tính.\n" +
                        "• TK06: Doanh thu dự kiến Vé tham quan = SUM(SoLuongVeDDDV * GiaVe) & DV đi kèm = SUM(SoLuongDVDK * ChiPhi) theo Loại điểm đến." }
                }
            };
        }

        // ------------------------------------------------------------------
        // BACKUP & RESTORE
        // ------------------------------------------------------------------
        public object ListBackups()
        {
            RequireAdmin();
            Directory.CreateDirectory(_backupDir);
            var files = new DirectoryInfo(_backupDir)
                .GetFiles("*.db")
                .OrderByDescending(f => f.LastWriteTime)
                .Select(f => new Dictionary<string, object>
                {
                    { "name", f.Name },
                    { "modified", f.LastWriteTime.ToString("dd/MM/yyyy HH:mm:ss") },
                    { "sizeKb", Math.Max(1, (long)Math.Round(f.Length / 1024.0)) },
                    { "path", f.FullName }
                }).ToList();
            return new Dictionary<string, object>
            {
                { "folder", _backupDir },
                { "files", files }
            };
        }

        public object CreateBackup()
        {
            RequireAdmin();
            Directory.CreateDirectory(_backupDir);
            string name = "DokkaebiBackup_" + DateTime.Now.ToString("yyyyMMdd_HHmmss") + ".db";
            string dest = Path.Combine(_backupDir, name);
            string escapedDest = dest.Replace("'", "''");
            _db.Execute("VACUUM INTO '" + escapedDest + "'");
            return new Dictionary<string, object>
            {
                { "name", name },
                { "path", dest },
                { "message", "Sao lưu dữ liệu thành công!\nTệp: " + dest }
            };
        }

        public object RestoreBackup(string srcPath)
        {
            RequireAdmin();
            if (string.IsNullOrWhiteSpace(srcPath)) throw new ApiException("Vui lòng chọn tệp sao lưu cần phục hồi!");
            string err;
            if (!SqliteDb.ValidateBackupDatabase(srcPath, out err))
                throw new ApiException("Tệp sao lưu không hợp lệ: " + err);

            Directory.CreateDirectory(_backupDir);
            string preSnap = Path.Combine(_backupDir, "_PreRestore_" + DateTime.Now.ToString("yyyyMMdd_HHmmss") + ".db");
            File.Copy(_db.DbPath, preSnap, true);
            try
            {
                File.Copy(srcPath, _db.DbPath, true);
            }
            catch
            {
                try { File.Copy(preSnap, _db.DbPath, true); } catch { }
                throw;
            }
            return new Dictionary<string, object>
            {
                { "message", "Phục hồi cơ sở dữ liệu thành công từ:\n" + Path.GetFileName(srcPath) }
            };
        }

        // ------------------------------------------------------------------
        // DESTINATIONS (DiemDenDichVu)
        // ------------------------------------------------------------------
        public object GetDestinations(NameValueCollection q)
        {
            string kw = (q != null ? q["kw"] ?? "" : "").Trim().ToLowerInvariant();
            string loai = (q != null ? q["loai"] ?? "" : "").Trim();
            string xp = (q != null ? q["xp"] ?? "" : "").Trim();
            string gio = NormTime(q != null ? q["gio"] ?? "" : "");

            var sql = new StringBuilder(
                "SELECT d.MaDDDV, d.MaLoaiDDDV, d.MaXP, d.TenDDDV, d.GioMo, d.GioDong, d.ShapeDDDV, COALESCE(d.GiaVe, 0) AS GiaVe, " +
                "l.TenLoaiDDDV, l.ThoiLuongThamQuan, x.TenXP " +
                "FROM DiemDenDichVu d " +
                "INNER JOIN LoaiDDDV l ON d.MaLoaiDDDV=l.MaLoaiDDDV " +
                "INNER JOIN XaPhuong x ON d.MaXP=x.MaXP WHERE 1=1 ");
            List<object> p = new List<object>();

            if (!string.IsNullOrEmpty(kw))
            {
                sql.Append("AND (lower(d.MaDDDV) LIKE ? OR lower(d.TenDDDV) LIKE ? OR lower(l.TenLoaiDDDV) LIKE ? OR lower(x.TenXP) LIKE ?) ");
                string lk = "%" + kw + "%";
                p.Add(lk); p.Add(lk); p.Add(lk); p.Add(lk);
            }
            if (!string.IsNullOrEmpty(loai)) { sql.Append("AND d.MaLoaiDDDV=? "); p.Add(loai); }
            if (!string.IsNullOrEmpty(xp)) { sql.Append("AND d.MaXP=? "); p.Add(xp); }
            if (!string.IsNullOrEmpty(gio)) { sql.Append("AND d.GioMo<=? AND d.GioDong>=? "); p.Add(gio); p.Add(gio); }
            sql.Append("ORDER BY d.MaDDDV");

            var rows = _db.Query(sql.ToString(), p.ToArray());
            foreach (var r in rows) EnrichDestinationRow(r);
            return rows;
        }

        public object GetDestinationHistory(string maDDDV)
        {
            var rows = _db.Query(
                "SELECT c.MaLT, k.HoKH || ' ' || k.TenKH AS TenKH, k.HoKH || ' ' || k.TenKH AS HoTenKH, k.HoKH || ' ' || k.TenKH AS TenKhach, " +
                "c.ThuTu, c.NgayThamQuan, c.GioDen, COALESCE(c.SoLuongVeDDDV,1) AS SoLuongVeDDDV, c.SoLuongDVDK, " +
                "COALESCE(l.ThoiLuongThamQuan,60) AS ThoiLuongThamQuan, " +
                "COALESCE(d.GiaVe,0) AS GiaVe, lt.NgayBD, lt.NgayKT " +
                "FROM ChiTietLichTrinh c " +
                "INNER JOIN LichTrinh lt ON c.MaLT=lt.MaLT " +
                "INNER JOIN KhachHang k ON lt.MaKH=k.MaKH " +
                "INNER JOIN DiemDenDichVu d ON c.MaDDDV=d.MaDDDV " +
                "LEFT JOIN LoaiDDDV l ON d.MaLoaiDDDV=l.MaLoaiDDDV " +
                "WHERE c.MaDDDV=? ORDER BY c.NgayThamQuan DESC, c.MaLT DESC", maDDDV);

            var dvRows = _db.Query(
                "SELECT s.MaLT, s.MaDVDK, dv.TenDVDK, ldv.TenLoaiDVDK, COALESCE(ldv.ChiPhi,0) AS ChiPhi, s.SoLuongDVDK " +
                "FROM sys_ChiTietDVDK s INNER JOIN DVDiKem dv ON s.MaDVDK=dv.MaDVDK " +
                "INNER JOIN LoaiDVDK ldv ON dv.MaLoaiDVDK=ldv.MaLoaiDVDK WHERE s.MaDDDV=? ORDER BY s.MaDVDK", maDDDV);
            var dvByLt = new Dictionary<string, List<Dictionary<string, object>>>(StringComparer.OrdinalIgnoreCase);
            foreach (var d in dvRows)
            {
                string ltKey = Convert.ToString(d["MaLT"] ?? "");
                if (!dvByLt.ContainsKey(ltKey)) dvByLt[ltKey] = new List<Dictionary<string, object>>();
                dvByLt[ltKey].Add(d);
            }

            foreach (var r in rows)
            {
                string ltKey = Convert.ToString(r["MaLT"] ?? "");
                string gd = Convert.ToString(r["GioDen"] ?? "");
                string ng = Convert.ToString(r["NgayThamQuan"] ?? "");
                int slVe = Math.Max(1, TravelAlgorithms.IntVal(r["SoLuongVeDDDV"], 1));
                double giaVe = Math.Round(TravelAlgorithms.Dbl(r["GiaVe"], 0.0), 0);
                double thanhTienVe = Math.Round(slVe * giaVe, 0);
                var dvDiKems = TravelAlgorithms.NormalizeStopDvDiKems(null, null, dvByLt.ContainsKey(ltKey) ? dvByLt[ltKey] : new List<Dictionary<string, object>>());
                double thanhTienDv = 0.0;
                int totalDvQty = 0;
                var dvNames = new List<string>();
                foreach (var x in dvDiKems)
                {
                    int q = TravelAlgorithms.IntVal(x["SoLuongDVDK"], 1);
                    totalDvQty += q;
                    thanhTienDv += TravelAlgorithms.Dbl(x["ThanhTienDVDK"], 0.0);
                    dvNames.Add(Convert.ToString(x["TenDVDK"] ?? x["MaDVDK"]) + " ×" + q);
                }
                thanhTienDv = Math.Round(thanhTienDv, 0);
                string maDv = dvDiKems.Count > 0 ? Convert.ToString(dvDiKems[0]["MaDVDK"] ?? "") : "";
                string tenDv = string.Join(", ", dvNames);
                double donGiaDv = totalDvQty > 0 ? Math.Round(thanhTienDv / totalDvQty, 0) : 0.0;

                r["GioDi"] = !string.IsNullOrEmpty(gd)
                    ? TravelAlgorithms.FmtPhut(TravelAlgorithms.ToPhut(gd) + TravelAlgorithms.IntVal(r["ThoiLuongThamQuan"], 60))
                    : "";
                r["ThanhTienVe"] = thanhTienVe;
                r["dvDiKems"] = dvDiKems;
                r["MaDVDK"] = string.IsNullOrEmpty(maDv) ? null : (object)maDv;
                r["TenDVDK"] = tenDv;
                r["SoLuongDVDK"] = totalDvQty > 0 ? (object)totalDvQty : null;
                r["DonGiaDVDK"] = donGiaDv;
                r["ThanhTienDVDK"] = thanhTienDv;
                r["TongThanhTien"] = Math.Round(thanhTienVe + thanhTienDv, 0);
                r["TrangThai"] = TravelAlgorithms.ComputeStopStatus(ng, gd);
                r["GhiChu"] = TravelAlgorithms.ComputeStopGhiChu(slVe, thanhTienVe, maDv, tenDv, totalDvQty, dvDiKems);
            }
            return rows;
        }

        public object SaveDestination(Dictionary<string, object> body)
        {
            RequireStaffOrAdmin();
            bool isNew = body.ContainsKey("isNew") && Convert.ToBoolean(body["isNew"]);
            string ma = S(body, "MaDDDV");
            if (isNew && string.IsNullOrEmpty(ma)) ma = NextCode("DD", "DiemDenDichVu", "MaDDDV", 2);

            string ten = S(body, "TenDDDV");
            string maLoai = S(body, "MaLoaiDDDV");
            string maXP = S(body, "MaXP");
            string gioMo = NormTime(SDef(body, "GioMo", "08:00"));
            string gioDong = NormTime(SDef(body, "GioDong", "17:00"));
            double giaVe = 0.0;
            if (HasNonEmpty(body, "GiaVe"))
            {
                if (!double.TryParse(S(body, "GiaVe"), NumberStyles.Float, CultureInfo.InvariantCulture, out giaVe))
                    throw new ApiException("R14: Giá vé điểm đến (GiaVe) không hợp lệ!", 400);
            }
            if (giaVe < 0.0)
                throw new ApiException("R14: Giá vé điểm đến (GiaVe) phải lớn hơn hoặc bằng 0!", 400);
            giaVe = Math.Round(giaVe, 0);

            if (string.IsNullOrEmpty(ma) || string.IsNullOrEmpty(ten) || string.IsNullOrEmpty(maLoai) || string.IsNullOrEmpty(maXP))
                throw new ApiException("Vui lòng nhập đầy đủ Mã, Tên điểm đến, Loại điểm đến và Xã/Phường!");
            if (_db.QueryOne("SELECT MaLoaiDDDV FROM LoaiDDDV WHERE MaLoaiDDDV=?", maLoai) == null)
                throw new ApiException("Loại điểm đến [" + maLoai + "] không tồn tại trong danh mục LoaiDDDV!");
            if (_db.QueryOne("SELECT MaXP FROM XaPhuong WHERE MaXP=?", maXP) == null)
                throw new ApiException("Xã/Phường [" + maXP + "] không tồn tại trong danh mục XaPhuong!");
            if (!IsValidTimeHHmm(gioMo) || !IsValidTimeHHmm(gioDong) || string.Compare(gioDong, gioMo, StringComparison.Ordinal) <= 0)
                throw new ApiException("R3: Giờ đóng cửa phải lớn hơn giờ mở cửa!");

            double viDo, kinhDo;
            string shapeDDDV = ResolvePointWktFromBody(body, "ShapeDDDV", maXP, "điểm đến", out viDo, out kinhDo);

            var exist = _db.QueryOne("SELECT MaDDDV FROM DiemDenDichVu WHERE MaDDDV=?", ma);
            if (isNew && exist != null) throw new ApiException("Mã điểm đến [" + ma + "] đã tồn tại!");

            if (exist == null)
            {
                _db.Execute(
                    "INSERT INTO DiemDenDichVu (MaDDDV, MaLoaiDDDV, MaXP, TenDDDV, GioMo, GioDong, ShapeDDDV, GiaVe) " +
                    "VALUES (?,?,?,?,?,?,?,?)",
                    ma, maLoai, maXP, ten, gioMo, gioDong, shapeDDDV, giaVe);
            }
            else
            {
                _db.Execute(
                    "UPDATE DiemDenDichVu SET MaLoaiDDDV=?, MaXP=?, TenDDDV=?, GioMo=?, GioDong=?, ShapeDDDV=?, GiaVe=? WHERE MaDDDV=?",
                    maLoai, maXP, ten, gioMo, gioDong, shapeDDDV, giaVe, ma);
            }
            return new Dictionary<string, object>
            {
                { "maDDDV", ma },
                { "MaDDDV", ma },
                { "ShapeDDDV", shapeDDDV },
                { "ViDo", viDo },
                { "KinhDo", kinhDo },
                { "GiaVe", giaVe },
                { "SoGioMoCua", ComputeOpenHours(gioMo, gioDong) },
                { "message", "Đã lưu điểm đến [" + ma + "] (" + shapeDDDV + ")." }
            };
        }

        public object DeleteDestination(string ma, bool cascade = false)
        {
            RequireStaffOrAdmin();
            if (string.IsNullOrWhiteSpace(ma)) throw new ApiException("Vui lòng chọn Mã điểm đến cần xóa!");
            ma = ma.Trim();
            var refs = _db.Query("SELECT DISTINCT MaLT FROM ChiTietLichTrinh WHERE MaDDDV=? ORDER BY MaLT", ma);
            var ltIds = new List<string>();
            foreach (var r in refs) ltIds.Add(Convert.ToString(r["MaLT"] ?? ""));
            if (ltIds.Count > 0 && !cascade)
                throw new ApiException("FK_LINKED:DiemDenDichVu: Điểm đến [" + ma + "] đang nằm trong " + ltIds.Count + " lịch trình (" + PreviewIds(ltIds) + "). Nếu tiếp tục xóa, điểm dừng này (cùng dịch vụ đi kèm tại điểm đó) sẽ bị gỡ khỏi các lịch trình liên quan.", 409);

            if (ltIds.Count > 0)
            {
                _db.Execute("DELETE FROM sys_ChiTietDVDK WHERE MaDDDV=?", ma);
                _db.Execute("DELETE FROM ChiTietLichTrinh WHERE MaDDDV=?", ma);
            }
            _db.Execute("DELETE FROM DiemDenDichVu WHERE MaDDDV=?", ma);
            return new Dictionary<string, object>
            {
                { "message", ltIds.Count > 0
                    ? "Đã xóa điểm đến [" + ma + "] và gỡ khỏi " + ltIds.Count + " lịch trình liên quan."
                    : "Đã xóa điểm đến [" + ma + "]." }
            };
        }

        // ------------------------------------------------------------------
        // PARTNERS (DVDiKem) & WARDS (XaPhuong)
        // ------------------------------------------------------------------
        public object GetPartners(NameValueCollection q)
        {
            string xp = (q != null ? q["xp"] ?? "" : "").Trim();
            string loai = (q != null ? q["loai"] ?? "" : "").Trim();
            string kw = (q != null ? q["kw"] ?? "" : "").Trim().ToLowerInvariant();

            var sql = new StringBuilder(
                "SELECT dv.MaDVDK, dv.MaXP, dv.MaLoaiDVDK, dv.TenDVDK, dv.ShapeDVDK, " +
                "l.TenLoaiDVDK, l.ChiPhi, x.TenXP " +
                "FROM DVDiKem dv " +
                "INNER JOIN LoaiDVDK l ON dv.MaLoaiDVDK=l.MaLoaiDVDK " +
                "INNER JOIN XaPhuong x ON dv.MaXP=x.MaXP WHERE 1=1 ");
            List<object> p = new List<object>();

            if (!string.IsNullOrEmpty(xp)) { sql.Append("AND dv.MaXP=? "); p.Add(xp); }
            if (!string.IsNullOrEmpty(loai)) { sql.Append("AND dv.MaLoaiDVDK=? "); p.Add(loai); }
            if (!string.IsNullOrEmpty(kw))
            {
                sql.Append("AND (lower(dv.MaDVDK) LIKE ? OR lower(dv.TenDVDK) LIKE ? OR lower(l.TenLoaiDVDK) LIKE ? OR lower(x.TenXP) LIKE ?) ");
                string lk = "%" + kw + "%";
                p.Add(lk); p.Add(lk); p.Add(lk); p.Add(lk);
            }
            sql.Append("ORDER BY dv.MaDVDK");

            var rows = _db.Query(sql.ToString(), p.ToArray());
            foreach (var r in rows) EnrichPartnerRow(r);
            return rows;
        }

        public object SavePartner(Dictionary<string, object> body)
        {
            RequireAdmin();
            bool isNew = body.ContainsKey("isNew") && Convert.ToBoolean(body["isNew"]);
            string id = S(body, "MaDVDK");
            if (isNew && string.IsNullOrEmpty(id)) id = NextCode("DV", "DVDiKem", "MaDVDK", 2);

            string ten = S(body, "TenDVDK");
            string xp = S(body, "MaXP");
            string loai = S(body, "MaLoaiDVDK");

            if (string.IsNullOrEmpty(id) || string.IsNullOrEmpty(ten) || string.IsNullOrEmpty(xp) || string.IsNullOrEmpty(loai))
                throw new ApiException("Vui lòng nhập đầy đủ Mã, Tên dịch vụ đi kèm, Loại dịch vụ và Xã/Phường!");
            if (_db.QueryOne("SELECT MaXP FROM XaPhuong WHERE MaXP=?", xp) == null)
                throw new ApiException("Xã/Phường [" + xp + "] không tồn tại trong danh mục XaPhuong!");
            if (_db.QueryOne("SELECT MaLoaiDVDK FROM LoaiDVDK WHERE MaLoaiDVDK=?", loai) == null)
                throw new ApiException("Loại dịch vụ đi kèm [" + loai + "] không tồn tại trong danh mục LoaiDVDK!");

            double lat, lon;
            string shapeDVDK = ResolvePointWktFromBody(body, "ShapeDVDK", xp, "dịch vụ đi kèm", out lat, out lon);

            var exist = _db.QueryOne("SELECT MaDVDK FROM DVDiKem WHERE MaDVDK=?", id);
            if (isNew && exist != null) throw new ApiException("Mã dịch vụ đi kèm [" + id + "] đã tồn tại!");

            if (exist == null)
                _db.Execute("INSERT INTO DVDiKem (MaDVDK, MaXP, MaLoaiDVDK, TenDVDK, ShapeDVDK) VALUES (?,?,?,?,?)",
                    id, xp, loai, ten, shapeDVDK);
            else
                _db.Execute("UPDATE DVDiKem SET MaXP=?, MaLoaiDVDK=?, TenDVDK=?, ShapeDVDK=? WHERE MaDVDK=?",
                    xp, loai, ten, shapeDVDK, id);

            return new Dictionary<string, object>
            {
                { "maDVDK", id },
                { "MaDVDK", id },
                { "ShapeDVDK", shapeDVDK },
                { "ViDo", lat },
                { "KinhDo", lon },
                { "message", "Đã lưu đối tác dịch vụ đi kèm [" + id + "] (" + shapeDVDK + ")." }
            };
        }

        public object DeletePartner(string id, bool cascade = false)
        {
            RequireAdmin();
            if (string.IsNullOrWhiteSpace(id)) throw new ApiException("Vui lòng chọn Mã dịch vụ đi kèm cần xóa!");
            id = id.Trim();
            var refs = _db.Query("SELECT MaLT FROM sys_ChiTietDVDK WHERE MaDVDK=? ORDER BY MaLT", id);
            var ltIds = new List<string>();
            foreach (var r in refs) ltIds.Add(Convert.ToString(r["MaLT"] ?? ""));
            if (refs.Count > 0 && !cascade)
                throw new ApiException("FK_LINKED:DVDiKem: Dịch vụ đi kèm [" + id + "] đang được thuê " + refs.Count + " lượt trong " + PreviewIds(ltIds) + ". Nếu tiếp tục xóa, các lượt thuê dịch vụ này sẽ bị gỡ bỏ.", 409);

            if (refs.Count > 0) _db.Execute("DELETE FROM sys_ChiTietDVDK WHERE MaDVDK=?", id);
            _db.Execute("DELETE FROM DVDiKem WHERE MaDVDK=?", id);
            return new Dictionary<string, object>
            {
                { "message", refs.Count > 0
                    ? "Đã xóa đối tác [" + id + "] và gỡ " + refs.Count + " lượt thuê liên quan."
                    : "Đã xóa đối tác dịch vụ [" + id + "]." }
            };
        }

        public object GetWards()
        {
            var rows = _db.Query(
                "SELECT x.MaXP, x.TenXP, x.ShapeXP, " +
                "(SELECT COUNT(*) FROM DiemDenDichVu d WHERE d.MaXP=x.MaXP) AS SoDDDV, " +
                "(SELECT COUNT(*) FROM DVDiKem dv WHERE dv.MaXP=x.MaXP) AS SoDVDK " +
                "FROM XaPhuong x ORDER BY x.MaXP");
            foreach (var r in rows) EnrichWardRow(r);
            return rows;
        }

        public object SaveWard(Dictionary<string, object> body)
        {
            RequireAdmin();
            string id = S(body, "MaXP");
            string ten = S(body, "TenXP");
            string shp = S(body, "ShapeXP");

            if (string.IsNullOrEmpty(id) || string.IsNullOrEmpty(ten))
                throw new ApiException("Vui lòng nhập Mã và Tên Xã/Phường!");

            if (string.IsNullOrEmpty(shp))
            {
                bool hasLat = HasNonEmpty(body, "ViDo");
                bool hasLng = HasNonEmpty(body, "KinhDo");
                if (!hasLat || !hasLng)
                    throw new ApiException("R10: Vui lòng nhập chuỗi hình học ShapeXP (POLYGON) hợp lệ với >= 4 đỉnh!");
                double lat, lon;
                if (!double.TryParse(S(body, "ViDo"), NumberStyles.Float, CultureInfo.InvariantCulture, out lat) ||
                    !double.TryParse(S(body, "KinhDo"), NumberStyles.Float, CultureInfo.InvariantCulture, out lon) ||
                    !GisEngine.IsValidNhaTrangCoord(lat, lon))
                    throw new ApiException("R10: Tọa độ tâm đa giác Xã/Phường phải nằm trong khu vực Nha Trang (11.5–12.6, 108.8–109.6)!");
                const double d = 0.008;
                shp = string.Format(CultureInfo.InvariantCulture,
                    "POLYGON(({0:0.0000} {1:0.0000}, {2:0.0000} {1:0.0000}, {2:0.0000} {3:0.0000}, {0:0.0000} {3:0.0000}, {0:0.0000} {1:0.0000}))",
                    lon - d, lat - d, lon + d, lat + d);
            }

            string polyErr;
            if (!GisEngine.ValidatePolygonWkt(shp, out polyErr))
                throw new ApiException(polyErr, 400);

            if (_db.QueryOne("SELECT MaXP FROM XaPhuong WHERE MaXP=?", id) == null)
                _db.Execute("INSERT INTO XaPhuong (MaXP, TenXP, ShapeXP) VALUES (?,?,?)", id, ten, shp);
            else
                _db.Execute("UPDATE XaPhuong SET TenXP=?, ShapeXP=? WHERE MaXP=?", ten, shp, id);

            double cLat, cLon;
            GisEngine.ComputePolygonCentroid(shp, out cLat, out cLon);
            return new Dictionary<string, object>
            {
                { "maXP", id },
                { "MaXP", id },
                { "ShapeXP", shp },
                { "ViDo", cLat },
                { "KinhDo", cLon },
                { "message", "Đã lưu Xã/Phường [" + id + "]." }
            };
        }

        // ------------------------------------------------------------------
        // CUSTOMERS & MEMBERSHIP TIER
        // ------------------------------------------------------------------
        public object GetCustomers(NameValueCollection q)
        {
            if (Session.IsGuest || !Session.IsLoggedIn)
                throw new ApiException("Vui lòng đăng nhập để xem hồ sơ khách hàng.", 403);
            string kw = (q != null ? q["kw"] ?? "" : "").Trim().ToLowerInvariant();
            string hang = (q != null ? (q["hang"] ?? q["maLoaiKH"] ?? "") : "").Trim();

            var sql = new StringBuilder(
                "SELECT k.MaKH, k.MaLoaiKH, k.HoKH, k.TenKH, k.NgaySinh, k.DiaChi, k.SDT, k.GioiTinh, k.Gmail, " +
                "l.TenLoaiKH, (SELECT COUNT(*) FROM LichTrinh lt WHERE lt.MaKH=k.MaKH) AS SoLichTrinh " +
                "FROM KhachHang k INNER JOIN LoaiKH l ON k.MaLoaiKH=l.MaLoaiKH WHERE 1=1 ");
            List<object> p = new List<object>();

            if (Session.IsKH && !string.IsNullOrEmpty(Session.MaKH))
            {
                sql.Append("AND k.MaKH=? ");
                p.Add(Session.MaKH);
            }
            if (!string.IsNullOrEmpty(kw))
            {
                sql.Append("AND (lower(k.MaKH) LIKE ? OR lower(k.HoKH || ' ' || k.TenKH) LIKE ? OR lower(k.SDT) LIKE ? OR lower(k.Gmail) LIKE ?) ");
                string lk = "%" + kw + "%";
                p.Add(lk); p.Add(lk); p.Add(lk); p.Add(lk);
            }
            if (!string.IsNullOrEmpty(hang)) { sql.Append("AND k.MaLoaiKH=? "); p.Add(hang); }
            sql.Append("ORDER BY k.MaKH");
            var rows = _db.Query(sql.ToString(), p.ToArray());
            foreach (var r in rows) EnrichCustomerRow(r);
            return rows;
        }

        public object GetCustomerDetail(string maKH)
        {
            if (Session.IsGuest || !Session.IsLoggedIn)
                throw new ApiException("Không có quyền truy cập.", 403);
            if (Session.IsKH && !string.Equals(Session.MaKH, maKH, StringComparison.OrdinalIgnoreCase))
                throw new ApiException("Chỉ được xem hồ sơ cá nhân của bạn.", 403);

            var kh = _db.QueryOne(
                "SELECT k.MaKH, k.MaLoaiKH, k.HoKH, k.TenKH, k.NgaySinh, k.DiaChi, k.SDT, k.GioiTinh, k.Gmail, l.TenLoaiKH, " +
                "(SELECT COUNT(*) FROM LichTrinh lt WHERE lt.MaKH=k.MaKH) AS SoLichTrinh " +
                "FROM KhachHang k INNER JOIN LoaiKH l ON k.MaLoaiKH=l.MaLoaiKH WHERE k.MaKH=?", maKH);
            if (kh == null) throw new ApiException("Không tìm thấy khách hàng!", 404);
            EnrichCustomerRow(kh);

            var trips = _db.Query(
                "SELECT lt.MaLT, lt.MaNV, nv.HoNV || ' ' || nv.TenNV AS TenNV, nv.HoNV || ' ' || nv.TenNV AS HoTenNV, lt.NgayBD, lt.NgayKT, lt.QuangDuong, " +
                "(SELECT COUNT(*) FROM ChiTietLichTrinh c WHERE c.MaLT=lt.MaLT) AS SoDiemDen, " +
                "(SELECT COALESCE(SUM(COALESCE(c.SoLuongVeDDDV,1)*COALESCE(d.GiaVe,0)),0) FROM ChiTietLichTrinh c INNER JOIN DiemDenDichVu d ON c.MaDDDV=d.MaDDDV WHERE c.MaLT=lt.MaLT) AS TongTienVe, " +
                "(SELECT COALESCE(SUM(COALESCE(s.SoLuongDVDK,0)*COALESCE(ldv.ChiPhi,0)),0) FROM sys_ChiTietDVDK s INNER JOIN DVDiKem dv ON s.MaDVDK=dv.MaDVDK INNER JOIN LoaiDVDK ldv ON dv.MaLoaiDVDK=ldv.MaLoaiDVDK WHERE s.MaLT=lt.MaLT) AS TongTienDVDK, " +
                "(SELECT COALESCE(SUM(COALESCE(ldd.ThoiLuongThamQuan,0)),0) FROM ChiTietLichTrinh c INNER JOIN DiemDenDichVu d ON c.MaDDDV=d.MaDDDV INNER JOIN LoaiDDDV ldd ON d.MaLoaiDDDV=ldd.MaLoaiDDDV WHERE c.MaLT=lt.MaLT) AS TongThoiGianThamQuan " +
                "FROM LichTrinh lt LEFT JOIN NhanVien nv ON lt.MaNV=nv.MaNV WHERE lt.MaKH=? ORDER BY lt.NgayBD DESC, lt.MaLT DESC", maKH);
            foreach (var t in trips) EnrichItineraryRow(t);

            return new Dictionary<string, object> { { "customer", kh }, { "trips", trips }, { "itineraries", trips } };
        }

        public object SaveCustomer(Dictionary<string, object> body)
        {
            if (Session.IsGuest || !Session.IsLoggedIn)
                throw new ApiException("Không có quyền sửa hồ sơ.", 403);
            bool isNew = body.ContainsKey("isNew") && Convert.ToBoolean(body["isNew"]);
            string ma = S(body, "MaKH");
            if (Session.IsKH)
            {
                isNew = false;
                ma = Session.MaKH;
            }
            else RequireStaffOrAdmin();

            if (isNew && string.IsNullOrEmpty(ma)) ma = NextCode("KH", "KhachHang", "MaKH", 3);
            string maLoai = SDef(body, "MaLoaiKH", "TH");
            string ho = S(body, "HoKH");
            string ten = S(body, "TenKH");
            string sdt = S(body, "SDT");
            string gmail = S(body, "Gmail");
            string gt = SDef(body, "GioiTinh", "Nam");
            string ns = S(body, "NgaySinh");
            string diaChi = S(body, "DiaChi");

            if (string.IsNullOrEmpty(ma) || string.IsNullOrEmpty(ho) || string.IsNullOrEmpty(ten) || string.IsNullOrEmpty(sdt) || string.IsNullOrEmpty(gmail))
                throw new ApiException("Vui lòng nhập đầy đủ Mã KH, Họ, Tên, Điện thoại và Gmail!");
            if (_db.QueryOne("SELECT MaLoaiKH FROM LoaiKH WHERE MaLoaiKH=?", maLoai) == null)
                throw new ApiException("Loại khách hàng [" + maLoai + "] không tồn tại trong danh mục LoaiKH!");
            if (!ValidGenders.Contains(gt))
                throw new ApiException("R5: Giới tính khách hàng chỉ được là 'Nam', 'Nữ' hoặc 'Khác'!");
            if (!string.IsNullOrEmpty(ns))
            {
                if (!IsValidIsoDate(ns) || TravelAlgorithms.ParseDate(ns, DateTime.Today) >= DateTime.Today)
                    throw new ApiException("R6: Ngày sinh khách hàng phải nhỏ hơn ngày hiện tại!");
            }
            if (gmail.IndexOf('@') < 1 || gmail.IndexOf('@') == gmail.Length - 1)
                throw new ApiException("R7: Địa chỉ Gmail không hợp lệ (phải chứa ký tự '@')!");
            if (TravelAlgorithms.IntVal(_db.Scalar("SELECT COUNT(*) FROM KhachHang WHERE SDT=? AND MaKH<>?", sdt, ma), 0) > 0)
                throw new ApiException("R7: Số điện thoại [" + sdt + "] đã tồn tại trên hệ thống!");
            if (TravelAlgorithms.IntVal(_db.Scalar("SELECT COUNT(*) FROM KhachHang WHERE lower(Gmail)=lower(?) AND MaKH<>?", gmail, ma), 0) > 0)
                throw new ApiException("R7: Địa chỉ Gmail [" + gmail + "] đã tồn tại trên hệ thống!");

            var exist = _db.QueryOne("SELECT MaKH FROM KhachHang WHERE MaKH=?", ma);
            if (isNew && exist != null) throw new ApiException("Mã khách hàng [" + ma + "] đã tồn tại!");

            if (exist == null)
            {
                _db.Execute(
                    "INSERT INTO KhachHang (MaKH, MaLoaiKH, HoKH, TenKH, NgaySinh, DiaChi, SDT, GioiTinh, Gmail) " +
                    "VALUES (?,?,?,?,?,?,?,?,?)",
                    ma, maLoai, ho, ten, string.IsNullOrEmpty(ns) ? null : ns.Substring(0, 10),
                    string.IsNullOrEmpty(diaChi) ? null : diaChi, sdt, gt, gmail);
            }
            else
            {
                _db.Execute(
                    "UPDATE KhachHang SET MaLoaiKH=?, HoKH=?, TenKH=?, NgaySinh=?, DiaChi=?, SDT=?, GioiTinh=?, Gmail=? WHERE MaKH=?",
                    maLoai, ho, ten, string.IsNullOrEmpty(ns) ? null : ns.Substring(0, 10),
                    string.IsNullOrEmpty(diaChi) ? null : diaChi, sdt, gt, gmail, ma);
            }
            return new Dictionary<string, object>
            {
                { "maKH", ma },
                { "MaKH", ma },
                { "message", "Đã lưu hồ sơ khách hàng [" + ma + "]." }
            };
        }

        public object DeleteCustomer(string maKH, bool cascade = false)
        {
            RequireStaffOrAdmin();
            if (string.IsNullOrWhiteSpace(maKH)) throw new ApiException("Vui lòng chọn Mã khách hàng cần xóa!");
            maKH = maKH.Trim();
            var trips = _db.Query("SELECT MaLT FROM LichTrinh WHERE MaKH=? ORDER BY MaLT", maKH);
            var ltIds = new List<string>();
            foreach (var r in trips) ltIds.Add(Convert.ToString(r["MaLT"] ?? ""));
            if (ltIds.Count > 0 && !cascade)
                throw new ApiException("FK_LINKED:KhachHang: Khách hàng [" + maKH + "] đang có " + ltIds.Count + " lịch trình (" + PreviewIds(ltIds) + "). Nếu tiếp tục xóa, toàn bộ lịch trình và tài khoản đăng nhập của khách hàng này sẽ bị xóa vĩnh viễn.", 409);

            foreach (var ltId in ltIds)
            {
                _db.Execute("DELETE FROM sys_ChiTietDVDK WHERE MaLT=?", ltId);
                _db.Execute("DELETE FROM ChiTietLichTrinh WHERE MaLT=?", ltId);
                try { _db.Execute("UPDATE sys_ViTriLive SET MaLT=NULL WHERE MaLT=?", ltId); } catch { }
            }
            if (ltIds.Count > 0) _db.Execute("DELETE FROM LichTrinh WHERE MaKH=?", maKH);
            _db.Execute("DELETE FROM sys_TaiKhoan WHERE MaKH=?", maKH);
            _db.Execute("DELETE FROM KhachHang WHERE MaKH=?", maKH);
            return new Dictionary<string, object>
            {
                { "message", ltIds.Count > 0
                    ? "Đã xóa khách hàng [" + maKH + "] cùng " + ltIds.Count + " lịch trình và tài khoản liên quan."
                    : "Đã xóa khách hàng [" + maKH + "]." }
            };
        }

        public object ExtendMembership(Dictionary<string, object> body)
        {
            if (Session.IsGuest || !Session.IsLoggedIn)
                throw new ApiException("Vui lòng đăng nhập để nâng hạng thành viên.", 403);
            string maKH = S(body, "MaKH");
            string maLoai = S(body, "MaLoaiKH");

            if (Session.IsKH && string.IsNullOrEmpty(maKH)) maKH = Session.MaKH;
            if (Session.IsKH && !string.Equals(maKH, Session.MaKH, StringComparison.OrdinalIgnoreCase))
                throw new ApiException("Chỉ được thay đổi hạng thành viên của chính bạn.", 403);
            if (string.IsNullOrEmpty(maKH) || string.IsNullOrEmpty(maLoai))
                throw new ApiException("Vui lòng chọn khách hàng (MaKH) và hạng thành viên (MaLoaiKH)!");

            var kh = _db.QueryOne("SELECT MaKH, HoKH, TenKH FROM KhachHang WHERE MaKH=?", maKH);
            if (kh == null) throw new ApiException("Không tìm thấy khách hàng [" + maKH + "]!", 404);
            var loaiRow = _db.QueryOne("SELECT MaLoaiKH, TenLoaiKH FROM LoaiKH WHERE MaLoaiKH=?", maLoai);
            if (loaiRow == null) throw new ApiException("Hạng thành viên [" + maLoai + "] không tồn tại trong danh mục LoaiKH!", 400);

            _db.Execute("UPDATE KhachHang SET MaLoaiKH=? WHERE MaKH=?", maLoai, maKH);

            string tenLoai = Convert.ToString(loaiRow["TenLoaiKH"] ?? maLoai);
            if (Session.IsKH && string.Equals(Session.MaKH, maKH, StringComparison.OrdinalIgnoreCase))
            {
                Session.MaLoai = maLoai;
                Session.Title = tenLoai;
            }

            return new Dictionary<string, object>
            {
                { "maKH", maKH },
                { "MaKH", maKH },
                { "maLoaiKH", maLoai },
                { "MaLoaiKH", maLoai },
                { "tenLoaiKH", tenLoai },
                { "message", "Đã cập nhật hạng thành viên khách hàng [" + maKH + "] sang: " + tenLoai + "!" }
            };
        }

        // ------------------------------------------------------------------
        // LOOKUPS & 7 CATALOG TABLES
        // ------------------------------------------------------------------
        public object GetAllLookups()
        {
            var khRows = (Session.IsAdmin || Session.IsNV)
                ? _db.Query("SELECT k.MaKH, k.HoKH, k.TenKH, k.HoKH || ' ' || k.TenKH AS HoTen, k.NgaySinh, k.SDT, k.Gmail, k.MaLoaiKH, l.TenLoaiKH, (SELECT COUNT(*) FROM LichTrinh lt WHERE lt.MaKH=k.MaKH) AS SoLichTrinh FROM KhachHang k INNER JOIN LoaiKH l ON k.MaLoaiKH=l.MaLoaiKH ORDER BY k.MaKH")
                : (Session.IsKH && !string.IsNullOrEmpty(Session.MaKH)
                    ? _db.Query("SELECT k.MaKH, k.HoKH, k.TenKH, k.HoKH || ' ' || k.TenKH AS HoTen, k.NgaySinh, k.SDT, k.Gmail, k.MaLoaiKH, l.TenLoaiKH, (SELECT COUNT(*) FROM LichTrinh lt WHERE lt.MaKH=k.MaKH) AS SoLichTrinh FROM KhachHang k INNER JOIN LoaiKH l ON k.MaLoaiKH=l.MaLoaiKH WHERE k.MaKH=?", Session.MaKH)
                    : new List<Dictionary<string, object>>());
            foreach (var k in khRows) EnrichCustomerRow(k);

            var nvRows = (Session.IsAdmin || Session.IsNV || Session.IsKH)
                ? _db.Query("SELECT nv.MaNV, nv.HoNV, nv.TenNV, nv.HoNV || ' ' || nv.TenNV AS HoTen, nv.MaLoaiNV, l.TenLoaiNV, (SELECT COUNT(*) FROM LichTrinh lt WHERE lt.MaNV=nv.MaNV) AS SoLichTrinh FROM NhanVien nv INNER JOIN LoaiNV l ON nv.MaLoaiNV=l.MaLoaiNV ORDER BY nv.MaNV")
                : new List<Dictionary<string, object>>();
            foreach (var nv in nvRows) EnrichStaffRow(nv);

            var wards = _db.Query(
                "SELECT x.MaXP, x.TenXP, x.ShapeXP, " +
                "(SELECT COUNT(*) FROM DiemDenDichVu d WHERE d.MaXP=x.MaXP) AS SoDDDV, " +
                "(SELECT COUNT(*) FROM DVDiKem dv WHERE dv.MaXP=x.MaXP) AS SoDVDK " +
                "FROM XaPhuong x ORDER BY x.TenXP");
            foreach (var w in wards) EnrichWardRow(w);

            var dests = _db.Query(
                "SELECT d.MaDDDV, d.TenDDDV, d.MaLoaiDDDV, d.MaXP, d.GioMo, d.GioDong, d.ShapeDDDV, COALESCE(d.GiaVe, 0) AS GiaVe, " +
                "l.TenLoaiDDDV, l.ThoiLuongThamQuan, x.TenXP " +
                "FROM (DiemDenDichVu d INNER JOIN LoaiDDDV l ON d.MaLoaiDDDV=l.MaLoaiDDDV) " +
                "INNER JOIN XaPhuong x ON d.MaXP=x.MaXP ORDER BY d.MaDDDV");
            foreach (var d in dests) EnrichDestinationRow(d);

            var partners = _db.Query(
                "SELECT dv.MaDVDK, dv.MaXP, dv.MaLoaiDVDK, dv.TenDVDK, dv.ShapeDVDK, " +
                "l.TenLoaiDVDK, l.ChiPhi, x.TenXP " +
                "FROM (DVDiKem dv INNER JOIN LoaiDVDK l ON dv.MaLoaiDVDK=l.MaLoaiDVDK) " +
                "INNER JOIN XaPhuong x ON dv.MaXP=x.MaXP ORDER BY dv.MaDVDK");
            foreach (var dv in partners) EnrichPartnerRow(dv);

            return new Dictionary<string, object>
            {
                { "xaPhuong", wards },
                { "loaiDDDV", _db.Query("SELECT MaLoaiDDDV, TenLoaiDDDV, ThoiLuongThamQuan FROM LoaiDDDV ORDER BY TenLoaiDDDV") },
                { "loaiDVDK", _db.Query("SELECT MaLoaiDVDK, TenLoaiDVDK, ChiPhi FROM LoaiDVDK ORDER BY TenLoaiDVDK") },
                { "loaiNV", _db.Query("SELECT MaLoaiNV, TenLoaiNV FROM LoaiNV ORDER BY MaLoaiNV") },
                { "loaiKH", _db.Query("SELECT MaLoaiKH, TenLoaiKH FROM LoaiKH ORDER BY MaLoaiKH") },
                { "nhanVien", nvRows },
                { "khachHang", khRows },
                { "diemDen", dests },
                { "dvDiKem", partners }
            };
        }

        public object GetCatalog(string table, NameValueCollection q)
        {
            if (table == "LoaiDDDV")
                return _db.Query("SELECT MaLoaiDDDV, TenLoaiDDDV, ThoiLuongThamQuan FROM LoaiDDDV ORDER BY MaLoaiDDDV");
            if (table == "XaPhuong")
                return GetWards();
            if (table == "DVDiKem")
                return GetPartners(q);
            if (table == "NhanVien")
            {
                var staff = _db.Query(
                    "SELECT nv.MaNV, nv.MaLoaiNV, nv.HoNV, nv.TenNV, l.TenLoaiNV, " +
                    "(SELECT COUNT(*) FROM LichTrinh lt WHERE lt.MaNV=nv.MaNV) AS SoLichTrinh " +
                    "FROM NhanVien nv INNER JOIN LoaiNV l ON nv.MaLoaiNV=l.MaLoaiNV ORDER BY nv.MaNV");
                foreach (var s in staff) EnrichStaffRow(s);
                return staff;
            }
            if (table == "LoaiDVDK")
                return _db.Query("SELECT MaLoaiDVDK, TenLoaiDVDK, ChiPhi FROM LoaiDVDK ORDER BY MaLoaiDVDK");
            if (table == "LoaiNV")
                return _db.Query("SELECT MaLoaiNV, TenLoaiNV FROM LoaiNV ORDER BY MaLoaiNV");
            if (table == "LoaiKH")
                return _db.Query("SELECT MaLoaiKH, TenLoaiKH FROM LoaiKH ORDER BY MaLoaiKH");
            throw new ApiException("Danh mục không hợp lệ: " + table, 404);
        }

        public object SaveCatalog(string table, Dictionary<string, object> body)
        {
            RequireAdmin();

            if (table == "LoaiDDDV")
            {
                string id = S(body, "MaLoaiDDDV");
                string ten = S(body, "TenLoaiDDDV");
                int tl = HasNonEmpty(body, "ThoiLuongThamQuan") ? TravelAlgorithms.IntVal(body["ThoiLuongThamQuan"], 0) : 90;
                if (string.IsNullOrEmpty(id) || string.IsNullOrEmpty(ten))
                    throw new ApiException("Vui lòng nhập Mã và Tên loại điểm đến!");
                if (tl <= 0)
                    throw new ApiException("R8: Thời lượng tham quan phải lớn hơn 0 phút!");
                if (_db.QueryOne("SELECT MaLoaiDDDV FROM LoaiDDDV WHERE MaLoaiDDDV=?", id) == null)
                    _db.Execute("INSERT INTO LoaiDDDV (MaLoaiDDDV, TenLoaiDDDV, ThoiLuongThamQuan) VALUES (?,?,?)", id, ten, tl);
                else
                    _db.Execute("UPDATE LoaiDDDV SET TenLoaiDDDV=?, ThoiLuongThamQuan=? WHERE MaLoaiDDDV=?", ten, tl, id);
                return new Dictionary<string, object> { { "message", "Đã lưu loại điểm đến [" + id + "]." } };
            }
            if (table == "XaPhuong")
                return SaveWard(body);
            if (table == "DVDiKem")
                return SavePartner(body);
            if (table == "NhanVien")
                return SaveUser(body);
            if (table == "LoaiDVDK")
            {
                string id = S(body, "MaLoaiDVDK");
                string ten = S(body, "TenLoaiDVDK");
                double cp = HasNonEmpty(body, "ChiPhi") ? TravelAlgorithms.Dbl(body["ChiPhi"], -1) : 0;
                if (string.IsNullOrEmpty(id) || string.IsNullOrEmpty(ten))
                    throw new ApiException("Vui lòng nhập Mã và Tên loại dịch vụ!");
                if (cp < 0)
                    throw new ApiException("R4: Chi phí loại dịch vụ đi kèm phải >= 0!");
                if (_db.QueryOne("SELECT MaLoaiDVDK FROM LoaiDVDK WHERE MaLoaiDVDK=?", id) == null)
                    _db.Execute("INSERT INTO LoaiDVDK (MaLoaiDVDK, TenLoaiDVDK, ChiPhi) VALUES (?,?,?)", id, ten, cp);
                else
                    _db.Execute("UPDATE LoaiDVDK SET TenLoaiDVDK=?, ChiPhi=? WHERE MaLoaiDVDK=?", ten, cp, id);
                return new Dictionary<string, object> { { "message", "Đã lưu loại dịch vụ [" + id + "]." } };
            }
            if (table == "LoaiNV")
            {
                string id = S(body, "MaLoaiNV");
                string ten = S(body, "TenLoaiNV");
                if (string.IsNullOrEmpty(id) || string.IsNullOrEmpty(ten))
                    throw new ApiException("Vui lòng nhập Mã và Tên loại nhân viên!");
                if (_db.QueryOne("SELECT MaLoaiNV FROM LoaiNV WHERE MaLoaiNV=?", id) == null)
                    _db.Execute("INSERT INTO LoaiNV (MaLoaiNV, TenLoaiNV) VALUES (?,?)", id, ten);
                else
                    _db.Execute("UPDATE LoaiNV SET TenLoaiNV=? WHERE MaLoaiNV=?", ten, id);
                return new Dictionary<string, object> { { "message", "Đã lưu loại nhân viên [" + id + "]." } };
            }
            if (table == "LoaiKH")
            {
                string id = S(body, "MaLoaiKH");
                string ten = S(body, "TenLoaiKH");
                if (string.IsNullOrEmpty(id) || string.IsNullOrEmpty(ten))
                    throw new ApiException("Vui lòng nhập Mã và Tên loại khách hàng!");
                if (_db.QueryOne("SELECT MaLoaiKH FROM LoaiKH WHERE MaLoaiKH=?", id) == null)
                    _db.Execute("INSERT INTO LoaiKH (MaLoaiKH, TenLoaiKH) VALUES (?,?)", id, ten);
                else
                    _db.Execute("UPDATE LoaiKH SET TenLoaiKH=? WHERE MaLoaiKH=?", ten, id);
                return new Dictionary<string, object> { { "message", "Đã lưu loại khách hàng [" + id + "]." } };
            }
            throw new ApiException("Danh mục không hợp lệ.", 404);
        }

        public object DeleteCatalog(string table, string id, bool cascade = false)
        {
            RequireAdmin();
            id = (id ?? "").Trim();
            if (string.IsNullOrEmpty(id)) throw new ApiException("Vui lòng chọn mã mục cần xóa!", 400);
            if (table == "NhanVien") return DeleteUser(id, cascade);
            if (table == "DVDiKem") return DeletePartner(id, cascade);

            if (table == "XaPhuong")
            {
                int nDD = TravelAlgorithms.IntVal(_db.Scalar("SELECT COUNT(*) FROM DiemDenDichVu WHERE MaXP=?", id), 0);
                int nDV = TravelAlgorithms.IntVal(_db.Scalar("SELECT COUNT(*) FROM DVDiKem WHERE MaXP=?", id), 0);
                if (nDD > 0 || nDV > 0)
                    throw new ApiException("Không thể xóa Xã/Phường [" + id + "] vì đang có " + nDD + " điểm đến và " + nDV + " dịch vụ đi kèm thuộc khu vực này.", 409);
            }
            else if (table == "LoaiDDDV")
            {
                int n = TravelAlgorithms.IntVal(_db.Scalar("SELECT COUNT(*) FROM DiemDenDichVu WHERE MaLoaiDDDV=?", id), 0);
                if (n > 0) throw new ApiException("Không thể xóa Loại điểm đến [" + id + "] vì đang có " + n + " điểm đến sử dụng.", 409);
            }
            else if (table == "LoaiDVDK")
            {
                int n = TravelAlgorithms.IntVal(_db.Scalar("SELECT COUNT(*) FROM DVDiKem WHERE MaLoaiDVDK=?", id), 0);
                if (n > 0) throw new ApiException("Không thể xóa Loại dịch vụ [" + id + "] vì đang có " + n + " dịch vụ đi kèm sử dụng.", 409);
            }
            else if (table == "LoaiNV")
            {
                int n = TravelAlgorithms.IntVal(_db.Scalar("SELECT COUNT(*) FROM NhanVien WHERE MaLoaiNV=?", id), 0);
                if (n > 0) throw new ApiException("Không thể xóa Loại nhân viên [" + id + "] vì đang có " + n + " nhân viên sử dụng.", 409);
            }
            else if (table == "LoaiKH")
            {
                int n = TravelAlgorithms.IntVal(_db.Scalar("SELECT COUNT(*) FROM KhachHang WHERE MaLoaiKH=?", id), 0);
                if (n > 0) throw new ApiException("Không thể xóa Hạng khách hàng [" + id + "] vì đang có " + n + " khách hàng thuộc hạng này.", 409);
            }

            Dictionary<string, string> pks = new Dictionary<string, string>
            {
                { "LoaiDDDV", "MaLoaiDDDV" }, { "XaPhuong", "MaXP" }, { "DVDiKem", "MaDVDK" },
                { "NhanVien", "MaNV" }, { "LoaiDVDK", "MaLoaiDVDK" }, { "LoaiNV", "MaLoaiNV" }, { "LoaiKH", "MaLoaiKH" }
            };
            if (!pks.ContainsKey(table)) throw new ApiException("Danh mục không hợp lệ.", 404);
            _db.Execute("DELETE FROM " + table + " WHERE " + pks[table] + "=?", id);
            return new Dictionary<string, object> { { "message", "Đã xóa mục [" + id + "] khỏi danh mục." } };
        }

        // ------------------------------------------------------------------
        // ITINERARIES, OPTIMIZATION, SUGGESTIONS, CONFLICTS & INCIDENTS
        // ------------------------------------------------------------------
        public object GetItineraries(NameValueCollection q)
        {
            if (Session.IsGuest || !Session.IsLoggedIn)
                throw new ApiException("Vui lòng đăng nhập để quản lý lịch trình.", 403);
            string kw = (q != null ? q["kw"] ?? "" : "").Trim().ToLowerInvariant();
            string maKHFilter = (q != null ? q["maKH"] ?? "" : "").Trim();
            string maNVFilter = (q != null ? q["maNV"] ?? "" : "").Trim();

            var sql = new StringBuilder(
                "SELECT lt.MaLT, lt.MaNV, lt.MaKH, lt.NgayBD, lt.NgayKT, lt.QuangDuong, lt.ShapeLT, " +
                "k.HoKH || ' ' || k.TenKH AS HoTenKH, k.HoKH || ' ' || k.TenKH AS TenKH, k.HoKH || ' ' || k.TenKH AS TenKhach, k.SDT AS SDTKhach, " +
                "nv.HoNV || ' ' || nv.TenNV AS HoTenNV, nv.HoNV || ' ' || nv.TenNV AS TenNV, " +
                "(SELECT COUNT(*) FROM ChiTietLichTrinh c WHERE c.MaLT=lt.MaLT) AS SoDiemDen, " +
                "(SELECT COUNT(*) FROM ChiTietLichTrinh c WHERE c.MaLT=lt.MaLT AND (c.GioDen IS NULL OR TRIM(c.GioDen)='')) AS SoSuCo, " +
                "(SELECT COALESCE(SUM(COALESCE(c.SoLuongVeDDDV,1)*COALESCE(d.GiaVe,0)),0) FROM ChiTietLichTrinh c INNER JOIN DiemDenDichVu d ON c.MaDDDV=d.MaDDDV WHERE c.MaLT=lt.MaLT) AS TongTienVe, " +
                "(SELECT COALESCE(SUM(COALESCE(s.SoLuongDVDK,0)*COALESCE(ldv.ChiPhi,0)),0) FROM sys_ChiTietDVDK s INNER JOIN DVDiKem dv ON s.MaDVDK=dv.MaDVDK INNER JOIN LoaiDVDK ldv ON dv.MaLoaiDVDK=ldv.MaLoaiDVDK WHERE s.MaLT=lt.MaLT) AS TongTienDVDK, " +
                "(SELECT COALESCE(SUM(COALESCE(ldd.ThoiLuongThamQuan,0)),0) FROM ChiTietLichTrinh c INNER JOIN DiemDenDichVu d ON c.MaDDDV=d.MaDDDV INNER JOIN LoaiDDDV ldd ON d.MaLoaiDDDV=ldd.MaLoaiDDDV WHERE c.MaLT=lt.MaLT) AS TongThoiGianThamQuan " +
                "FROM LichTrinh lt " +
                "INNER JOIN KhachHang k ON lt.MaKH=k.MaKH " +
                "INNER JOIN NhanVien nv ON lt.MaNV=nv.MaNV WHERE 1=1 ");
            List<object> p = new List<object>();

            if (Session.IsKH && !string.IsNullOrEmpty(Session.MaKH))
            {
                sql.Append("AND lt.MaKH=? ");
                p.Add(Session.MaKH);
            }
            else if (!string.IsNullOrEmpty(maKHFilter))
            {
                sql.Append("AND lt.MaKH=? ");
                p.Add(maKHFilter);
            }
            if (!string.IsNullOrEmpty(maNVFilter))
            {
                sql.Append("AND lt.MaNV=? ");
                p.Add(maNVFilter);
            }
            if (!string.IsNullOrEmpty(kw))
            {
                sql.Append("AND (lower(lt.MaLT) LIKE ? OR lower(k.HoKH || ' ' || k.TenKH) LIKE ? OR lower(nv.HoNV || ' ' || nv.TenNV) LIKE ?) ");
                string lk = "%" + kw + "%";
                p.Add(lk); p.Add(lk); p.Add(lk);
            }
            sql.Append("ORDER BY lt.NgayBD DESC, lt.MaLT DESC");
            var rows = _db.Query(sql.ToString(), p.ToArray());
            foreach (var r in rows) EnrichItineraryRow(r);
            return rows;
        }

        private List<Dictionary<string, object>> LoadEnrichedItineraryItems(string maLT)
        {
            var items = _db.Query(
                "SELECT c.MaLT, c.MaDDDV, c.ThuTu, c.NgayThamQuan, c.GioDen, " +
                "COALESCE(c.SoLuongVeDDDV, 1) AS SoLuongVeDDDV, c.SoLuongDVDK, " +
                "d.TenDDDV, d.MaLoaiDDDV, d.MaXP, d.GioMo, d.GioDong, d.ShapeDDDV, COALESCE(d.GiaVe, 0) AS GiaVe, " +
                "l.TenLoaiDDDV, l.ThoiLuongThamQuan, x.TenXP " +
                "FROM ChiTietLichTrinh c " +
                "INNER JOIN DiemDenDichVu d ON c.MaDDDV=d.MaDDDV " +
                "INNER JOIN LoaiDDDV l ON d.MaLoaiDDDV=l.MaLoaiDDDV " +
                "INNER JOIN XaPhuong x ON d.MaXP=x.MaXP " +
                "WHERE c.MaLT=? ORDER BY COALESCE(c.ThuTu, 999), c.NgayThamQuan, c.GioDen, c.MaDDDV", maLT);

            var allDvRows = _db.Query(
                "SELECT s.MaDDDV, s.MaDVDK, dv.TenDVDK, ldv.TenLoaiDVDK, COALESCE(ldv.ChiPhi, 0) AS ChiPhi, s.SoLuongDVDK " +
                "FROM sys_ChiTietDVDK s " +
                "INNER JOIN DVDiKem dv ON s.MaDVDK=dv.MaDVDK " +
                "INNER JOIN LoaiDVDK ldv ON dv.MaLoaiDVDK=ldv.MaLoaiDVDK " +
                "WHERE s.MaLT=? ORDER BY s.MaDVDK", maLT);
            var dvByStop = new Dictionary<string, List<Dictionary<string, object>>>(StringComparer.OrdinalIgnoreCase);
            foreach (var d in allDvRows)
            {
                string ddKey = Convert.ToString(d["MaDDDV"] ?? "");
                if (!dvByStop.ContainsKey(ddKey)) dvByStop[ddKey] = new List<Dictionary<string, object>>();
                dvByStop[ddKey].Add(d);
            }

            double la = TravelAlgorithms.StartLat, ln = TravelAlgorithms.StartLng;
            string prevNg = null;

            foreach (var r in items)
            {
                EnrichDestinationRow(r);
                string ddKey = Convert.ToString(r["MaDDDV"] ?? "");
                string gd = Convert.ToString(r["GioDen"] ?? "");
                string ng = Convert.ToString(r["NgayThamQuan"] ?? "");
                int tl = Math.Max(1, TravelAlgorithms.IntVal(r["ThoiLuongThamQuan"], 60));
                r["GioDi"] = !string.IsNullOrEmpty(gd) ? TravelAlgorithms.FmtPhut(TravelAlgorithms.ToPhut(gd) + tl) : "";

                int slVe = Math.Max(1, TravelAlgorithms.IntVal(r["SoLuongVeDDDV"], 1));
                double giaVe = TravelAlgorithms.Dbl(r["GiaVe"], 0.0);
                double thanhTienVe = Math.Round(slVe * giaVe, 0);

                var dvDiKems = TravelAlgorithms.NormalizeStopDvDiKems(
                    null, null, dvByStop.ContainsKey(ddKey) ? dvByStop[ddKey] : new List<Dictionary<string, object>>());
                double thanhTienDv = 0.0;
                int totalDvQty = 0;
                var dvNames = new List<string>();
                foreach (var x in dvDiKems)
                {
                    int q = TravelAlgorithms.IntVal(x["SoLuongDVDK"], 1);
                    totalDvQty += q;
                    thanhTienDv += TravelAlgorithms.Dbl(x["ThanhTienDVDK"], 0.0);
                    dvNames.Add(Convert.ToString(x["TenDVDK"] ?? x["MaDVDK"]) + " ×" + q);
                }
                thanhTienDv = Math.Round(thanhTienDv, 0);
                var firstDv = dvDiKems.Count > 0 ? dvDiKems[0] : null;
                string maDv = firstDv != null ? Convert.ToString(firstDv["MaDVDK"] ?? "") : "";
                string tenDv = string.Join(", ", dvNames);
                double donGiaDv = totalDvQty > 0 ? Math.Round(thanhTienDv / totalDvQty, 0) : 0.0;
                double tongThanhTien = Math.Round(thanhTienVe + thanhTienDv, 0);

                r["SoLuongVeDDDV"] = slVe;
                r["ThanhTienVe"] = thanhTienVe;
                r["dvDiKems"] = dvDiKems;
                r["MaDVDK"] = string.IsNullOrEmpty(maDv) ? null : (object)maDv;
                r["TenDVDK"] = tenDv;
                r["TenLoaiDVDK"] = firstDv != null ? Convert.ToString(firstDv["TenLoaiDVDK"] ?? "") : "";
                r["SoLuongDVDK"] = totalDvQty > 0 ? (object)totalDvQty : null;
                r["DonGiaDVDK"] = donGiaDv;
                r["ChiPhi"] = donGiaDv;
                r["ThanhTienDVDK"] = thanhTienDv;
                r["TongThanhTien"] = tongThanhTien;
                r["TrangThai"] = TravelAlgorithms.ComputeStopStatus(ng, gd);
                r["GhiChu"] = TravelAlgorithms.ComputeStopGhiChu(slVe, thanhTienVe, maDv, tenDv, totalDvQty, dvDiKems);

                if (!string.IsNullOrEmpty(ng))
                {
                    if (prevNg != null && prevNg != ng)
                    {
                        la = TravelAlgorithms.StartLat;
                        ln = TravelAlgorithms.StartLng;
                    }
                    double vLat = TravelAlgorithms.Dbl(r["ViDo"], TravelAlgorithms.StartLat);
                    double vLng = TravelAlgorithms.Dbl(r["KinhDo"], TravelAlgorithms.StartLng);
                    r["KhoangCach"] = TravelAlgorithms.KcDuong(la, ln, vLat, vLng);
                    la = vLat;
                    ln = vLng;
                    prevNg = ng;
                }
                else
                {
                    r["KhoangCach"] = 0.0;
                }
            }
            return items;
        }

        public object GetItineraryDetail(string maLT)
        {
            if (Session.IsGuest || !Session.IsLoggedIn)
                throw new ApiException("Vui lòng đăng nhập để xem lịch trình.", 403);

            var lt = _db.QueryOne(
                "SELECT lt.MaLT, lt.MaNV, lt.MaKH, lt.NgayBD, lt.NgayKT, lt.QuangDuong, lt.ShapeLT, " +
                "k.HoKH || ' ' || k.TenKH AS HoTenKH, k.HoKH || ' ' || k.TenKH AS TenKH, k.HoKH || ' ' || k.TenKH AS TenKhach, k.SDT AS SDTKhach, k.Gmail AS GmailKhach, " +
                "nv.HoNV || ' ' || nv.TenNV AS HoTenNV, nv.HoNV || ' ' || nv.TenNV AS TenNV " +
                "FROM LichTrinh lt INNER JOIN KhachHang k ON lt.MaKH=k.MaKH INNER JOIN NhanVien nv ON lt.MaNV=nv.MaNV " +
                "WHERE lt.MaLT=?", maLT);
            if (lt == null) throw new ApiException("Không tìm thấy lịch trình " + maLT, 404);
            if (Session.IsKH && !string.Equals(Convert.ToString(lt["MaKH"] ?? ""), Session.MaKH, StringComparison.OrdinalIgnoreCase))
                throw new ApiException("Bạn chỉ có thể xem lịch trình của chính mình.", 403);

            var items = LoadEnrichedItineraryItems(maLT);
            int soNgay = ComputeSoNgay(lt["NgayBD"], lt["NgayKT"]);
            int soDiemDen = items.Count;
            int soSuCo = items.Count(x => Convert.ToString(x["TrangThai"] ?? "") == "Chờ tối ưu");
            double tongTienVe = 0.0;
            double tongTienDVDK = 0.0;
            int tongThoiGianThamQuan = 0;
            foreach (var it in items)
            {
                tongTienVe += TravelAlgorithms.Dbl(it["ThanhTienVe"], 0.0);
                tongTienDVDK += TravelAlgorithms.Dbl(it["ThanhTienDVDK"], 0.0);
                tongThoiGianThamQuan += Math.Max(0, TravelAlgorithms.IntVal(it["ThoiLuongThamQuan"], 0));
            }
            tongTienVe = Math.Round(tongTienVe, 0);
            tongTienDVDK = Math.Round(tongTienDVDK, 0);
            double tongChiPhi = Math.Round(tongTienVe + tongTienDVDK, 0);

            lt["SoNgay"] = soNgay;
            lt["SoDiemDen"] = soDiemDen;
            lt["SoSuCo"] = soSuCo;
            lt["TongTienVe"] = tongTienVe;
            lt["TongTienDVDK"] = tongTienDVDK;
            lt["TongChiPhi"] = tongChiPhi;
            lt["TongThoiGianThamQuan"] = tongThoiGianThamQuan;

            return new Dictionary<string, object>
            {
                { "MaLT", lt["MaLT"] },
                { "MaNV", lt["MaNV"] },
                { "MaKH", lt["MaKH"] },
                { "NgayBD", lt["NgayBD"] },
                { "NgayKT", lt["NgayKT"] },
                { "QuangDuong", lt["QuangDuong"] },
                { "ShapeLT", lt["ShapeLT"] },
                { "HoTenKH", lt["HoTenKH"] },
                { "HoTenNV", lt["HoTenNV"] },
                { "TenKH", lt["TenKH"] },
                { "TenNV", lt["TenNV"] },
                { "SoNgay", soNgay },
                { "SoDiemDen", soDiemDen },
                { "SoSuCo", soSuCo },
                { "TongTienVe", tongTienVe },
                { "TongTienDVDK", tongTienDVDK },
                { "TongChiPhi", tongChiPhi },
                { "TongThoiGianThamQuan", tongThoiGianThamQuan },
                { "itinerary", lt },
                { "items", items },
                { "stops", items }
            };
        }

        public object GetNextItineraryCode()
        {
            if (!Session.IsLoggedIn || Session.IsGuest)
                throw new ApiException("Vui lòng đăng nhập để lập lịch trình.", 403);
            string code = NextCode("LT", "LichTrinh", "MaLT", 3);
            return new Dictionary<string, object> { { "maLT", code }, { "MaLT", code } };
        }

        public object SaveItinerary(Dictionary<string, object> body)
        {
            if (!Session.IsLoggedIn || Session.IsGuest)
                throw new ApiException("Vui lòng đăng nhập để lập lịch trình.", 403);

            bool isNew = body.ContainsKey("isNew") && Convert.ToBoolean(body["isNew"]);
            string ma = S(body, "MaLT");
            if (string.IsNullOrEmpty(ma) || (isNew && Session.IsKH))
                ma = NextCode("LT", "LichTrinh", "MaLT", 3);

            string maKH = S(body, "MaKH");
            if (Session.IsKH && !string.IsNullOrEmpty(Session.MaKH)) maKH = Session.MaKH;
            string maNV = SDef(body, "MaNV", ResolveDefaultMaNV());
            string ngayBD = S(body, "NgayBD");
            string ngayKT = S(body, "NgayKT");

            if (string.IsNullOrEmpty(ma) || string.IsNullOrEmpty(maKH))
                throw new ApiException("Vui lòng chọn Khách hàng (*)!");
            if (string.IsNullOrEmpty(ngayBD) || string.IsNullOrEmpty(ngayKT))
                throw new ApiException("Vui lòng nhập Ngày bắt đầu (*) và Ngày kết thúc (*)!");
            if (string.Compare(ngayKT, ngayBD, StringComparison.Ordinal) < 0)
                throw new ApiException("R1: Ngày kết thúc lịch trình phải lớn hơn hoặc bằng ngày bắt đầu!");
            if (_db.QueryOne("SELECT MaKH FROM KhachHang WHERE MaKH=?", maKH) == null)
                throw new ApiException("Khách hàng [" + maKH + "] không tồn tại trong hệ thống!");
            if (_db.QueryOne("SELECT MaNV FROM NhanVien WHERE MaNV=?", maNV) == null)
                throw new ApiException("Nhân viên [" + maNV + "] không tồn tại trong hệ thống!");

            bool hasExplicitQd = HasNonEmpty(body, "QuangDuong");
            double explicitQd = hasExplicitQd ? TravelAlgorithms.Dbl(body["QuangDuong"], -1) : 0.0;
            if (hasExplicitQd && explicitQd < 0)
                throw new ApiException("R2: Quãng đường lịch trình phải >= 0!");
            string explicitShape = S(body, "ShapeLT");

            var exist = _db.QueryOne("SELECT MaLT, MaKH FROM LichTrinh WHERE MaLT=?", ma);
            if (isNew && exist != null) throw new ApiException("Mã lịch trình [" + ma + "] đã tồn tại!");
            if (Session.IsKH && exist == null && !isNew && string.IsNullOrEmpty(S(body, "MaLT")))
            {
                ma = NextCode("LT", "LichTrinh", "MaLT", 3);
            }
            if (Session.IsKH && exist != null && !string.Equals(Convert.ToString(exist["MaKH"] ?? ""), Session.MaKH, StringComparison.OrdinalIgnoreCase))
                throw new ApiException("Bạn chỉ có thể chỉnh sửa lịch trình của chính mình.", 403);

            bool hasStopsPayload = (body.ContainsKey("items") && body["items"] != null) || (body.ContainsKey("stops") && body["stops"] != null);
            List<Dictionary<string, object>> rawStops = null;
            if (hasStopsPayload)
                rawStops = body.ContainsKey("items") && body["items"] != null ? ExtractStopList(body, "items") : ExtractStopList(body, "stops");

            if (hasStopsPayload)
            {
                HashSet<int> usedOrders = new HashSet<int>();
                foreach (var rawSt in rawStops)
                {
                    string rMaDD = S(rawSt, "MaDDDV");
                    if (string.IsNullOrEmpty(rMaDD)) continue;

                    var ddRow = _db.QueryOne("SELECT MaDDDV, GioMo, GioDong FROM DiemDenDichVu WHERE MaDDDV=?", rMaDD);
                    if (ddRow == null)
                        throw new ApiException("Điểm đến [" + rMaDD + "] không tồn tại trong danh mục DiemDenDichVu!");

                    // R11: ThuTu > 0 & R13: Unique (MaLT, ThuTu)
                    if (HasNonEmpty(rawSt, "ThuTu"))
                    {
                        int ttVal = TravelAlgorithms.IntVal(rawSt["ThuTu"], 0);
                        if (ttVal <= 0)
                            throw new ApiException("R11: Thứ tự điểm dừng [" + rMaDD + "] phải lớn hơn 0!");
                        if (!usedOrders.Add(ttVal))
                            throw new ApiException("R13: Hai chặng trong cùng lịch trình không được trùng thứ tự (ThuTu = " + ttVal + ")!");
                    }

                    // R12: NgayThamQuan within [NgayBD, NgayKT], GioDen within [GioMo, GioDong], SoLuongVeDDDV > 0
                    string rNgTQ = S(rawSt, "NgayThamQuan");
                    if (!string.IsNullOrEmpty(rNgTQ) &&
                        (string.Compare(rNgTQ, ngayBD, StringComparison.Ordinal) < 0 || string.Compare(rNgTQ, ngayKT, StringComparison.Ordinal) > 0))
                        throw new ApiException("R12: Ngày tham quan của [" + rMaDD + "] phải nằm trong khoảng [NgayBD, NgayKT]!");

                    string rGioDen = S(rawSt, "GioDen");
                    if (!string.IsNullOrEmpty(rGioDen))
                        ValidateArrivalTimeR12(rGioDen, Convert.ToString(ddRow["GioMo"] ?? ""), Convert.ToString(ddRow["GioDong"] ?? ""), rMaDD);

                    if (HasNonEmpty(rawSt, "SoLuongVeDDDV"))
                    {
                        int slVeVal = TravelAlgorithms.IntVal(rawSt["SoLuongVeDDDV"], 0);
                        if (slVeVal <= 0)
                            throw new ApiException("R12: Số lượng vé điểm đến (SoLuongVeDDDV) tại [" + rMaDD + "] phải lớn hơn 0!");
                    }

                    // FK sys_ChiTietDVDK -> DVDiKem & R15: SoLuongDVDK > 0
                    var rawDvIe = (rawSt.ContainsKey("dvDiKems") ? rawSt["dvDiKems"] : null) as System.Collections.IEnumerable;
                    if (rawDvIe != null && !(rawSt["dvDiKems"] is string))
                    {
                        foreach (var dvObj in rawDvIe)
                        {
                            var dvDict = dvObj as IDictionary<string, object>;
                            if (dvDict == null) continue;
                            string dvId = dvDict.ContainsKey("MaDVDK") ? Convert.ToString(dvDict["MaDVDK"] ?? "").Trim() : "";
                            if (string.IsNullOrEmpty(dvId)) continue;
                            if (_db.QueryOne("SELECT MaDVDK FROM DVDiKem WHERE MaDVDK=?", dvId) == null)
                                throw new ApiException("Dịch vụ đi kèm [" + dvId + "] không tồn tại trong danh mục DVDiKem!", 400);
                            int qDv = dvDict.ContainsKey("SoLuongDVDK") ? TravelAlgorithms.IntVal(dvDict["SoLuongDVDK"], 0) : 0;
                            if (qDv <= 0)
                                throw new ApiException("R15: Khi đặt dịch vụ đi kèm (" + dvId + "), số lượng (SoLuongDVDK) phải lớn hơn 0!", 400);
                        }
                    }
                    else
                    {
                        string rMaDv = S(rawSt, "MaDVDK");
                        if (!string.IsNullOrEmpty(rMaDv))
                        {
                            if (_db.QueryOne("SELECT MaDVDK FROM DVDiKem WHERE MaDVDK=?", rMaDv) == null)
                                throw new ApiException("Dịch vụ đi kèm [" + rMaDv + "] không tồn tại trong danh mục DVDiKem!", 400);
                            int slDvVal = HasNonEmpty(rawSt, "SoLuongDVDK")
                                ? TravelAlgorithms.IntVal(rawSt["SoLuongDVDK"], 0)
                                : (HasNonEmpty(rawSt, "SoLuongDV") ? TravelAlgorithms.IntVal(rawSt["SoLuongDV"], 0) : 0);
                            if (slDvVal <= 0)
                                throw new ApiException("R15: Khi đặt dịch vụ đi kèm (" + rMaDv + "), số lượng (SoLuongDVDK) phải lớn hơn 0!", 400);
                        }
                        else if (HasNonEmpty(rawSt, "SoLuongDVDK") && TravelAlgorithms.IntVal(rawSt["SoLuongDVDK"], 0) <= 0)
                        {
                            throw new ApiException("R15: Số lượng dịch vụ đi kèm (SoLuongDVDK) phải lớn hơn 0!", 400);
                        }
                    }
                }
            }
            else
            {
                if (!string.IsNullOrEmpty(explicitShape) && explicitQd <= 0)
                    throw new ApiException("R2: Quãng đường lịch trình phải > 0 khi có tuyến hình học ShapeLT!");
                if (exist != null)
                {
                    int badExisting = TravelAlgorithms.IntVal(_db.Scalar(
                        "SELECT COUNT(*) FROM ChiTietLichTrinh WHERE MaLT=? AND NgayThamQuan IS NOT NULL AND (NgayThamQuan<? OR NgayThamQuan>?)",
                        ma, ngayBD, ngayKT), 0);
                    if (badExisting > 0)
                        throw new ApiException("R12: Không thể thu hẹp khoảng ngày lịch trình vì còn điểm tham quan nằm ngoài [NgayBD, NgayKT]!");
                }
            }

            List<Dictionary<string, object>> stopsToSave = hasStopsPayload
                ? TravelAlgorithms.EnrichDraftStops(_db, rawStops)
                : null;

            double qdVal = explicitQd;
            string shapeVal = explicitShape;

            if (hasStopsPayload)
            {
                double recalcKm;
                string recalcShape;
                TravelAlgorithms.RecalcDraftMetrics(body, stopsToSave, out recalcKm, out recalcShape);
                if (recalcKm > 0 && !string.IsNullOrEmpty(recalcShape))
                {
                    qdVal = recalcKm;
                    shapeVal = recalcShape;
                }
                else
                {
                    if (!string.IsNullOrEmpty(explicitShape) && explicitQd <= 0)
                        throw new ApiException("R2: Quãng đường lịch trình phải > 0 khi có tuyến hình học ShapeLT!");
                    qdVal = explicitQd > 0 ? explicitQd : 0.0;
                    shapeVal = (qdVal > 0 && !string.IsNullOrEmpty(explicitShape)) ? explicitShape : null;
                }
            }
            if (qdVal < 0)
                throw new ApiException("R2: Quãng đường lịch trình phải >= 0!");
            if (!string.IsNullOrEmpty(shapeVal) && qdVal <= 0)
                throw new ApiException("R2: Quãng đường lịch trình phải > 0 khi có tuyến hình học ShapeLT!");
            object shapeDb = string.IsNullOrEmpty(shapeVal) ? null : (object)shapeVal;

            _db.RunTransaction(tx =>
            {
                if (exist == null)
                {
                    tx.Execute(
                        "INSERT INTO LichTrinh (MaLT, MaNV, MaKH, NgayBD, NgayKT, QuangDuong, ShapeLT) VALUES (?,?,?,?,?,?,?)",
                        ma, maNV, maKH, ngayBD, ngayKT, qdVal, shapeDb);
                }
                else if (hasStopsPayload || hasExplicitQd || !string.IsNullOrEmpty(explicitShape))
                {
                    if (hasStopsPayload)
                        tx.Execute("DELETE FROM ChiTietLichTrinh WHERE MaLT=?", ma);
                    tx.Execute(
                        "UPDATE LichTrinh SET MaNV=?, MaKH=?, NgayBD=?, NgayKT=?, QuangDuong=?, ShapeLT=? WHERE MaLT=?",
                        maNV, maKH, ngayBD, ngayKT, qdVal, shapeDb, ma);
                }
                else
                {
                    tx.Execute(
                        "UPDATE LichTrinh SET MaNV=?, MaKH=?, NgayBD=?, NgayKT=? WHERE MaLT=?",
                        maNV, maKH, ngayBD, ngayKT, ma);
                }

                if (hasStopsPayload)
                {
                    HashSet<int> assignedOrders = new HashSet<int>();
                    foreach (var st in stopsToSave)
                    {
                        if (HasNonEmpty(st, "ThuTu"))
                            assignedOrders.Add(TravelAlgorithms.IntVal(st["ThuTu"], 1));
                    }
                    int autoOrder = 1;
                    foreach (var st in stopsToSave)
                    {
                        string maDD = S(st, "MaDDDV");
                        if (string.IsNullOrEmpty(maDD)) continue;
                        int ttVal;
                        if (HasNonEmpty(st, "ThuTu"))
                        {
                            ttVal = TravelAlgorithms.IntVal(st["ThuTu"], 1);
                        }
                        else
                        {
                            while (assignedOrders.Contains(autoOrder)) autoOrder++;
                            ttVal = autoOrder;
                            assignedOrders.Add(ttVal);
                        }
                        object ngTQ = NStr(st, "NgayThamQuan");
                        object gDen = HasNonEmpty(st, "GioDen") ? (object)NormTime(S(st, "GioDen")) : null;
                        int slVeVal = HasNonEmpty(st, "SoLuongVeDDDV") ? Math.Max(1, TravelAlgorithms.IntVal(st["SoLuongVeDDDV"], 1)) : 1;
                        var dvList = (st.ContainsKey("dvDiKems") ? st["dvDiKems"] : null) as List<Dictionary<string, object>>;
                        int totalDvQty = 0;
                        if (dvList != null)
                        {
                            foreach (var dvItem in dvList)
                                totalDvQty += Math.Max(1, TravelAlgorithms.IntVal(dvItem["SoLuongDVDK"], 1));
                        }
                        object slDvDb = totalDvQty > 0 ? (object)totalDvQty : null;

                        tx.Execute(
                            "INSERT INTO ChiTietLichTrinh (MaDDDV, MaLT, ThuTu, NgayThamQuan, GioDen, SoLuongVeDDDV, SoLuongDVDK) " +
                            "VALUES (?,?,?,?,?,?,?)",
                            maDD, ma, ttVal, ngTQ, gDen, slVeVal, slDvDb);

                        if (dvList != null)
                        {
                            foreach (var dvItem in dvList)
                            {
                                string maDvItem = Convert.ToString(dvItem["MaDVDK"] ?? "").Trim();
                                int qDvItem = Math.Max(1, TravelAlgorithms.IntVal(dvItem["SoLuongDVDK"], 1));
                                if (!string.IsNullOrEmpty(maDvItem))
                                {
                                    tx.Execute(
                                        "INSERT INTO sys_ChiTietDVDK (MaLT, MaDDDV, MaDVDK, SoLuongDVDK) VALUES (?,?,?,?)",
                                        ma, maDD, maDvItem, qDvItem);
                                }
                            }
                        }
                    }
                }
            });

            double tongTienVe = TravelAlgorithms.TongTienVe(_db, ma);
            double tongTienDVDK = TravelAlgorithms.TongTienDVDK(_db, ma);
            double tongChiPhi = Math.Round(tongTienVe + tongTienDVDK, 0);
            int tongThoiGian = TravelAlgorithms.TongThoiGianThamQuan(_db, ma);
            return new Dictionary<string, object>
            {
                { "maLT", ma },
                { "MaLT", ma },
                { "QuangDuong", qdVal },
                { "ShapeLT", shapeVal },
                { "TongTienVe", tongTienVe },
                { "TongTienDVDK", tongTienDVDK },
                { "TongChiPhi", tongChiPhi },
                { "TongThoiGianThamQuan", tongThoiGian },
                { "message", "Đã lưu lịch trình [" + ma + "] vào hệ thống!" }
            };
        }

        public object DeleteItinerary(string maLT)
        {
            if (Session.IsGuest || !Session.IsLoggedIn)
                throw new ApiException("Không có quyền xóa lịch trình.", 403);
            if (string.IsNullOrWhiteSpace(maLT)) throw new ApiException("Vui lòng chọn Mã lịch trình cần xóa!");
            maLT = maLT.Trim();
            var ex = _db.QueryOne("SELECT MaLT, MaKH FROM LichTrinh WHERE MaLT=?", maLT);
            if (ex == null) throw new ApiException("Không tìm thấy lịch trình " + maLT, 404);
            if (Session.IsKH && !string.Equals(Convert.ToString(ex["MaKH"] ?? ""), Session.MaKH, StringComparison.OrdinalIgnoreCase))
                throw new ApiException("Không có quyền xóa lịch trình người khác.", 403);

            _db.Execute("DELETE FROM sys_ChiTietDVDK WHERE MaLT=?", maLT);
            _db.Execute("DELETE FROM ChiTietLichTrinh WHERE MaLT=?", maLT);
            try { _db.Execute("UPDATE sys_ViTriLive SET MaLT=NULL WHERE MaLT=?", maLT); } catch { }
            _db.Execute("DELETE FROM LichTrinh WHERE MaLT=?", maLT);
            return new Dictionary<string, object> { { "message", "Đã xóa lịch trình [" + maLT + "]." } };
        }

        public object AddItineraryStop(string maLT, Dictionary<string, object> body)
        {
            if (Session.IsGuest || !Session.IsLoggedIn) throw new ApiException("Không có quyền chỉnh sửa.", 403);
            var lt = _db.QueryOne("SELECT MaLT, MaKH, NgayBD, NgayKT FROM LichTrinh WHERE MaLT=?", maLT);
            if (lt == null) throw new ApiException("Không tìm thấy lịch trình " + maLT, 404);
            if (Session.IsKH && !string.Equals(Convert.ToString(lt["MaKH"] ?? ""), Session.MaKH, StringComparison.OrdinalIgnoreCase))
                throw new ApiException("Bạn chỉ có thể chỉnh sửa lịch trình của chính mình.", 403);

            string maDD = S(body, "MaDDDV");
            string ngTQ = S(body, "NgayThamQuan");
            string gioDen = S(body, "GioDen");
            int slVe = HasNonEmpty(body, "SoLuongVeDDDV") ? TravelAlgorithms.IntVal(body["SoLuongVeDDDV"], 0) : 1;
            string maDVDK = S(body, "MaDVDK");
            int slDVDK = HasNonEmpty(body, "SoLuongDVDK")
                ? TravelAlgorithms.IntVal(body["SoLuongDVDK"], 0)
                : (HasNonEmpty(body, "SoLuongDV") ? TravelAlgorithms.IntVal(body["SoLuongDV"], 0) : 0);

            if (string.IsNullOrEmpty(maDD)) throw new ApiException("Vui lòng chọn điểm đến cần thêm!");
            var ddRow = _db.QueryOne("SELECT MaDDDV, GioMo, GioDong FROM DiemDenDichVu WHERE MaDDDV=?", maDD);
            if (ddRow == null) throw new ApiException("Điểm đến [" + maDD + "] không tồn tại trong danh mục DiemDenDichVu!");
            if (_db.QueryOne("SELECT MaDDDV FROM ChiTietLichTrinh WHERE MaLT=? AND MaDDDV=?", maLT, maDD) != null)
                throw new ApiException("Điểm đến này đã có trong lịch trình!");

            int thuTu = HasNonEmpty(body, "ThuTu")
                ? TravelAlgorithms.IntVal(body["ThuTu"], 0)
                : TravelAlgorithms.IntVal(_db.Scalar("SELECT COALESCE(MAX(ThuTu),0) FROM ChiTietLichTrinh WHERE MaLT=?", maLT), 0) + 1;
            if (thuTu <= 0) throw new ApiException("R11: Thứ tự điểm dừng phải > 0!");
            if (_db.QueryOne("SELECT MaDDDV FROM ChiTietLichTrinh WHERE MaLT=? AND ThuTu=?", maLT, thuTu) != null)
                throw new ApiException("R13: Thứ tự điểm dừng (ThuTu = " + thuTu + ") đã tồn tại trong lịch trình [" + maLT + "]!");

            if (slVe <= 0)
                throw new ApiException("R12: Số lượng vé điểm đến (SoLuongVeDDDV) phải lớn hơn 0!");

            string ngayBD = Convert.ToString(lt["NgayBD"] ?? "");
            string ngayKT = Convert.ToString(lt["NgayKT"] ?? "");
            if (!string.IsNullOrEmpty(ngTQ) &&
                (string.Compare(ngTQ, ngayBD, StringComparison.Ordinal) < 0 || string.Compare(ngTQ, ngayKT, StringComparison.Ordinal) > 0))
                throw new ApiException("R12: Ngày tham quan phải nằm trong khoảng [NgayBD, NgayKT]!");

            if (!string.IsNullOrEmpty(gioDen))
                ValidateArrivalTimeR12(gioDen, Convert.ToString(ddRow["GioMo"] ?? ""), Convert.ToString(ddRow["GioDong"] ?? ""), maDD);

            object slDvDb = null;
            if (!string.IsNullOrEmpty(maDVDK))
            {
                if (_db.QueryOne("SELECT MaDVDK FROM DVDiKem WHERE MaDVDK=?", maDVDK) == null)
                    throw new ApiException("Dịch vụ đi kèm [" + maDVDK + "] không tồn tại trong danh mục DVDiKem!", 400);
                if (slDVDK <= 0)
                    throw new ApiException("R15: Khi đặt dịch vụ đi kèm (" + maDVDK + "), số lượng (SoLuongDVDK) phải lớn hơn 0!", 400);
                slDvDb = slDVDK;
            }
            else if (HasNonEmpty(body, "SoLuongDVDK") && slDVDK <= 0)
            {
                throw new ApiException("R15: Số lượng dịch vụ đi kèm (SoLuongDVDK) phải lớn hơn 0!", 400);
            }

            _db.RunTransaction(tx =>
            {
                tx.Execute(
                    "INSERT INTO ChiTietLichTrinh (MaDDDV, MaLT, ThuTu, NgayThamQuan, GioDen, SoLuongVeDDDV, SoLuongDVDK) VALUES (?,?,?,?,?,?,?)",
                    maDD, maLT, thuTu, string.IsNullOrEmpty(ngTQ) ? null : ngTQ,
                    string.IsNullOrEmpty(gioDen) ? null : NormTime(gioDen), slVe, slDvDb);
                if (!string.IsNullOrEmpty(maDVDK))
                {
                    tx.Execute(
                        "INSERT INTO sys_ChiTietDVDK (MaLT, MaDDDV, MaDVDK, SoLuongDVDK) VALUES (?,?,?,?)",
                        maLT, maDD, maDVDK, slDVDK);
                }
            });
            return new Dictionary<string, object> { { "message", "Đã thêm điểm đến [" + maDD + "] vào lịch trình [" + maLT + "]." } };
        }

        public object DeleteItineraryStop(string maLT, string maDDDV)
        {
            if (Session.IsGuest || !Session.IsLoggedIn) throw new ApiException("Không có quyền chỉnh sửa.", 403);
            var lt = _db.QueryOne("SELECT MaKH FROM LichTrinh WHERE MaLT=?", maLT);
            if (lt == null) throw new ApiException("Không tìm thấy lịch trình " + maLT, 404);
            if (Session.IsKH && !string.Equals(Convert.ToString(lt["MaKH"] ?? ""), Session.MaKH, StringComparison.OrdinalIgnoreCase))
                throw new ApiException("Bạn chỉ có thể chỉnh sửa lịch trình của chính mình.", 403);
            _db.Execute("DELETE FROM ChiTietLichTrinh WHERE MaLT=? AND MaDDDV=?", maLT, maDDDV);
            TravelAlgorithms.CapNhatQuangDuong(_db, maLT);
            return new Dictionary<string, object> { { "message", "Đã xóa điểm đến khỏi lịch trình." } };
        }

        public object ToggleStopStatus(string maLT, string maDDDV, string explicitStatus = "")
        {
            if (Session.IsGuest || !Session.IsLoggedIn) throw new ApiException("Không có quyền chỉnh sửa.", 403);
            var row = _db.QueryOne(
                "SELECT c.NgayThamQuan, c.GioDen, lt.MaKH " +
                "FROM ChiTietLichTrinh c INNER JOIN LichTrinh lt ON c.MaLT=lt.MaLT WHERE c.MaLT=? AND c.MaDDDV=?",
                maLT, maDDDV);
            if (row == null) throw new ApiException("Không tìm thấy điểm dừng!", 404);
            if (Session.IsKH && !string.Equals(Convert.ToString(row["MaKH"] ?? ""), Session.MaKH, StringComparison.OrdinalIgnoreCase))
                throw new ApiException("Bạn chỉ có thể chỉnh sửa lịch trình của chính mình.", 403);

            string computed = TravelAlgorithms.ComputeStopStatus(row["NgayThamQuan"], row["GioDen"]);
            return new Dictionary<string, object>
            {
                { "trangThai", computed },
                { "TrangThai", computed },
                { "message", "Theo SPEC v9, TrangThai được tính động từ GioDen và NgayThamQuan (" + computed + ")." }
            };
        }

        public object AutoPickItineraryStops(string maLT, Dictionary<string, object> body)
        {
            if (Session.IsGuest || !Session.IsLoggedIn) throw new ApiException("Không có quyền chỉnh sửa.", 403);
            var lt = _db.QueryOne("SELECT MaKH FROM LichTrinh WHERE MaLT=?", maLT);
            if (lt == null) throw new ApiException("Không tìm thấy lịch trình " + maLT, 404);
            if (Session.IsKH && !string.Equals(Convert.ToString(lt["MaKH"] ?? ""), Session.MaKH, StringComparison.OrdinalIgnoreCase))
                throw new ApiException("Bạn chỉ có thể chỉnh sửa lịch trình của chính mình.", 403);

            int tongSoDiem = (body.ContainsKey("tongSoDiem") && body["tongSoDiem"] != null)
                ? TravelAlgorithms.IntVal(body["tongSoDiem"], 0)
                : ((body.ContainsKey("totalStops") && body["totalStops"] != null) ? TravelAlgorithms.IntVal(body["totalStops"], 0) : 0);
            int perDay = Math.Max(1, TravelAlgorithms.IntVal(body.ContainsKey("soDiemNgay") ? body["soDiemNgay"] : 3, 3));
            string uuTien = S(body, "MaLoaiUuTien");
            int added = TravelAlgorithms.TuDongChonDiemDen(_db, maLT, perDay, uuTien, tongSoDiem);
            return new Dictionary<string, object>
            {
                { "added", added },
                { "message", added > 0
                    ? "Đã tự động chọn thêm " + added + " điểm đến phù hợp!"
                    : "Lịch trình đã đủ số điểm tham quan dự kiến." }
            };
        }

        public object OptimizeItinerary(string maLT)
        {
            if (Session.IsGuest || !Session.IsLoggedIn) throw new ApiException("Không có quyền tối ưu.", 403);
            var lt = _db.QueryOne("SELECT MaKH FROM LichTrinh WHERE MaLT=?", maLT);
            if (lt == null) throw new ApiException("Không tìm thấy lịch trình " + maLT, 404);
            if (Session.IsKH && !string.Equals(Convert.ToString(lt["MaKH"] ?? ""), Session.MaKH, StringComparison.OrdinalIgnoreCase))
                throw new ApiException("Bạn chỉ có thể tối ưu lịch trình của chính mình.", 403);

            string kq = TravelAlgorithms.ToiUuLichTrinh(_db, maLT);
            List<string> warns = TravelAlgorithms.KiemTraXungDot(_db, maLT);
            if (warns.Count > 0)
                kq += "\nKIỂM TRA RÀNG BUỘC:\n  - " + string.Join("\n  - ", warns);
            return new Dictionary<string, object>
            {
                { "message", kq },
                { "warnings", warns }
            };
        }

        public object CheckItineraryConflicts(string maLT)
        {
            List<string> warns = TravelAlgorithms.KiemTraXungDot(_db, maLT);
            double tongTienVe = TravelAlgorithms.TongTienVe(_db, maLT);
            double tongTienDVDK = TravelAlgorithms.TongTienDVDK(_db, maLT);
            double tongChiPhi = Math.Round(tongTienVe + tongTienDVDK, 0);
            int tongThoiGian = TravelAlgorithms.TongThoiGianThamQuan(_db, maLT);
            return new Dictionary<string, object>
            {
                { "valid", warns.Count == 0 },
                { "warnings", warns },
                { "TongTienVe", tongTienVe },
                { "tongTienVe", tongTienVe },
                { "TongTienDVDK", tongTienDVDK },
                { "tongTienDVDK", tongTienDVDK },
                { "TongChiPhi", tongChiPhi },
                { "tongChiPhi", tongChiPhi },
                { "TongThoiGianThamQuan", tongThoiGian }
            };
        }

        public object ConfirmItinerary(string maLT)
        {
            if (Session.IsGuest || !Session.IsLoggedIn) throw new ApiException("Không có quyền chốt.", 403);
            int cnt = TravelAlgorithms.IntVal(_db.Scalar("SELECT COUNT(*) FROM ChiTietLichTrinh WHERE MaLT=?", maLT), 0);
            if (cnt == 0) throw new ApiException("Chưa có điểm đến nào trong lịch trình để chốt!");

            int unscheduled = TravelAlgorithms.IntVal(_db.Scalar("SELECT COUNT(*) FROM ChiTietLichTrinh WHERE MaLT=? AND (NgayThamQuan IS NULL OR GioDen IS NULL)", maLT), 0);
            if (unscheduled > 0)
                TravelAlgorithms.ToiUuLichTrinh(_db, maLT);

            return new Dictionary<string, object> { { "message", "Đã kiểm tra & hoàn tất chốt lịch trình [" + maLT + "]!" } };
        }

        public object GetServiceSuggestions(string maLT, string scope, string typeFilter)
        {
            var lt = _db.QueryOne("SELECT MaLT, MaKH FROM LichTrinh WHERE MaLT=?", maLT);
            if (lt == null) throw new ApiException("Không tìm thấy lịch trình " + maLT, 404);
            if (Session.IsKH && !string.Equals(Convert.ToString(lt["MaKH"] ?? ""), Session.MaKH, StringComparison.OrdinalIgnoreCase))
                throw new ApiException("Bạn chỉ có thể xem gợi ý dịch vụ cho lịch trình của chính mình.", 403);

            scope = string.IsNullOrEmpty(scope) ? "XP" : scope;
            var stopRows = _db.Query(
                "SELECT c.MaDDDV, d.TenDDDV, d.MaXP, x.TenXP, d.ShapeDDDV " +
                "FROM (ChiTietLichTrinh c INNER JOIN DiemDenDichVu d ON c.MaDDDV=d.MaDDDV) INNER JOIN XaPhuong x ON d.MaXP=x.MaXP " +
                "WHERE c.MaLT=? ORDER BY COALESCE(c.ThuTu,999)", maLT);
            foreach (var st in stopRows) EnrichDestinationRow(st);

            var sql = new StringBuilder(
                "SELECT dv.MaDVDK, dv.TenDVDK, dv.MaXP, dv.MaLoaiDVDK, dv.ShapeDVDK, l.TenLoaiDVDK, x.TenXP, l.ChiPhi " +
                "FROM (DVDiKem dv INNER JOIN LoaiDVDK l ON dv.MaLoaiDVDK=l.MaLoaiDVDK) INNER JOIN XaPhuong x ON dv.MaXP=x.MaXP WHERE 1=1 ");
            List<object> p = new List<object>();

            if (scope == "XP")
            {
                sql.Append("AND dv.MaXP IN (SELECT d.MaXP FROM ChiTietLichTrinh c INNER JOIN DiemDenDichVu d ON c.MaDDDV=d.MaDDDV WHERE c.MaLT=?) ");
                p.Add(maLT);
            }
            if (!string.IsNullOrEmpty(typeFilter))
            {
                sql.Append("AND dv.MaLoaiDVDK=? ");
                p.Add(typeFilter);
            }
            sql.Append("ORDER BY x.TenXP, l.ChiPhi, dv.MaDVDK");
            var suggestions = _db.Query(sql.ToString(), p.ToArray());

            var pairs = new List<Dictionary<string, object>>();
            foreach (var sv in suggestions)
            {
                EnrichPartnerRow(sv);
                double dvLat = TravelAlgorithms.Dbl(sv["ViDo"], TravelAlgorithms.StartLat);
                double dvLon = TravelAlgorithms.Dbl(sv["KinhDo"], TravelAlgorithms.StartLng);
                string dvXp = Convert.ToString(sv["MaXP"] ?? "");

                Dictionary<string, object> bestStop = null;
                double bestKm = double.MaxValue;
                foreach (var st in stopRows)
                {
                    string stXp = Convert.ToString(st["MaXP"] ?? "");
                    if (scope == "XP" && !string.Equals(stXp, dvXp, StringComparison.OrdinalIgnoreCase))
                        continue;
                    double stLat = TravelAlgorithms.Dbl(st["ViDo"], TravelAlgorithms.StartLat);
                    double stLon = TravelAlgorithms.Dbl(st["KinhDo"], TravelAlgorithms.StartLng);
                    double km = Math.Round(GisEngine.HaversineKm(stLat, stLon, dvLat, dvLon), 3);
                    if (string.Equals(stXp, dvXp, StringComparison.OrdinalIgnoreCase))
                    {
                        pairs.Add(new Dictionary<string, object>
                        {
                            { "MaLT", maLT },
                            { "MaDDDV", st["MaDDDV"] },
                            { "TenDDDV", st["TenDDDV"] },
                            { "MaXP", dvXp },
                            { "TenXP", sv["TenXP"] },
                            { "MaDVDK", sv["MaDVDK"] },
                            { "TenDVDK", sv["TenDVDK"] },
                            { "TenLoaiDVDK", sv["TenLoaiDVDK"] },
                            { "ChiPhi", sv["ChiPhi"] },
                            { "KhoangCachKm", km }
                        });
                    }
                    if (km < bestKm)
                    {
                        bestKm = km;
                        bestStop = st;
                    }
                }
                if (bestStop != null)
                {
                    sv["MaDDDV"] = bestStop["MaDDDV"];
                    sv["TenDDDV"] = bestStop["TenDDDV"];
                    sv["KhoangCachKm"] = bestKm;
                }
                else
                {
                    sv["KhoangCachKm"] = 0.0;
                }
            }

            var wards = _db.Query(
                "SELECT DISTINCT x.MaXP, x.TenXP FROM (ChiTietLichTrinh c INNER JOIN DiemDenDichVu d ON c.MaDDDV=d.MaDDDV) INNER JOIN XaPhuong x ON d.MaXP=x.MaXP " +
                "WHERE c.MaLT=? ORDER BY x.TenXP", maLT);

            return new Dictionary<string, object>
            {
                { "readOnly", true },
                { "suggestions", suggestions },
                { "pairs", pairs },
                { "wards", wards },
                { "stops", stopRows }
            };
        }

        public object BookService(string maLT, Dictionary<string, object> body)
        {
            if (Session.IsGuest || !Session.IsLoggedIn)
                throw new ApiException("Không có quyền đặt dịch vụ đi kèm.", 403);
            var lt = _db.QueryOne("SELECT MaLT, MaKH FROM LichTrinh WHERE MaLT=?", maLT);
            if (lt == null) throw new ApiException("Không tìm thấy lịch trình " + maLT, 404);
            if (Session.IsKH && !string.Equals(Convert.ToString(lt["MaKH"] ?? ""), Session.MaKH, StringComparison.OrdinalIgnoreCase))
                throw new ApiException("Bạn chỉ có thể đặt dịch vụ cho lịch trình của chính mình.", 403);

            string maDD = S(body, "MaDDDV");
            if (string.IsNullOrEmpty(maDD))
                throw new ApiException("Vui lòng chọn Điểm đến (MaDDDV) để gắn dịch vụ đi kèm!", 400);
            if (_db.QueryOne("SELECT MaDDDV FROM ChiTietLichTrinh WHERE MaLT=? AND MaDDDV=?", maLT, maDD) == null)
                throw new ApiException("Chặng [" + maDD + "] không có trong lịch trình [" + maLT + "]!", 404);

            string action = S(body, "action").ToLowerInvariant();
            string maDVDK = S(body, "MaDVDK");
            bool hasArrayPayload = body.ContainsKey("dvDiKems") && body["dvDiKems"] is System.Collections.IEnumerable && !(body["dvDiKems"] is string);
            bool replaceAll = body.ContainsKey("replace") && body["replace"] != null && Convert.ToBoolean(body["replace"]);
            string msg;

            if (action == "clear")
            {
                _db.Execute("DELETE FROM sys_ChiTietDVDK WHERE MaLT=? AND MaDDDV=?", maLT, maDD);
                msg = "Đã xóa toàn bộ dịch vụ đi kèm tại điểm [" + maDD + "].";
            }
            else if (action == "cancel" || action == "remove")
            {
                if (!string.IsNullOrEmpty(maDVDK))
                {
                    _db.Execute("DELETE FROM sys_ChiTietDVDK WHERE MaLT=? AND MaDDDV=? AND MaDVDK=?", maLT, maDD, maDVDK);
                    msg = "Đã hủy dịch vụ [" + maDVDK + "] tại điểm [" + maDD + "].";
                }
                else
                {
                    _db.Execute("DELETE FROM sys_ChiTietDVDK WHERE MaLT=? AND MaDDDV=?", maLT, maDD);
                    msg = "Đã hủy dịch vụ đi kèm tại điểm [" + maDD + "].";
                }
            }
            else if (hasArrayPayload || replaceAll)
            {
                var toSave = new Dictionary<string, int>(StringComparer.OrdinalIgnoreCase);
                if (hasArrayPayload)
                {
                    foreach (var obj in (System.Collections.IEnumerable)body["dvDiKems"])
                    {
                        var d = obj as IDictionary<string, object>;
                        if (d == null) continue;
                        string m = d.ContainsKey("MaDVDK") ? Convert.ToString(d["MaDVDK"] ?? "").Trim() : "";
                        if (string.IsNullOrEmpty(m)) continue;
                        if (_db.QueryOne("SELECT MaDVDK FROM DVDiKem WHERE MaDVDK=?", m) == null)
                            throw new ApiException("Dịch vụ đi kèm [" + m + "] không tồn tại trong danh mục DVDiKem!", 400);
                        int q = d.ContainsKey("SoLuongDVDK") ? TravelAlgorithms.IntVal(d["SoLuongDVDK"], 0) : 0;
                        if (q <= 0)
                            throw new ApiException("R15: Khi đặt dịch vụ đi kèm (" + m + "), số lượng (SoLuongDVDK) phải lớn hơn 0!", 400);
                        toSave[m] = q;
                    }
                }
                _db.RunTransaction(tx =>
                {
                    tx.Execute("DELETE FROM sys_ChiTietDVDK WHERE MaLT=? AND MaDDDV=?", maLT, maDD);
                    foreach (var kv in toSave)
                        tx.Execute("INSERT INTO sys_ChiTietDVDK (MaLT, MaDDDV, MaDVDK, SoLuongDVDK) VALUES (?,?,?,?)", maLT, maDD, kv.Key, kv.Value);
                });
                msg = "Đã cập nhật " + toSave.Count + " dịch vụ đi kèm cho chặng [" + maDD + "]!";
            }
            else
            {
                if (string.IsNullOrEmpty(maDVDK))
                    throw new ApiException("Vui lòng chọn Dịch vụ đi kèm (MaDVDK)!", 400);
                var dvRow = _db.QueryOne(
                    "SELECT dv.MaDVDK, dv.TenDVDK, COALESCE(l.ChiPhi, 0) AS ChiPhi " +
                    "FROM DVDiKem dv INNER JOIN LoaiDVDK l ON dv.MaLoaiDVDK=l.MaLoaiDVDK WHERE dv.MaDVDK=?", maDVDK);
                if (dvRow == null)
                    throw new ApiException("Dịch vụ đi kèm [" + maDVDK + "] không tồn tại trong danh mục DVDiKem!", 400);
                int slDVDK = HasNonEmpty(body, "SoLuongDVDK")
                    ? TravelAlgorithms.IntVal(body["SoLuongDVDK"], 0)
                    : (HasNonEmpty(body, "SoLuongDV") ? TravelAlgorithms.IntVal(body["SoLuongDV"], 0) : 0);
                if (slDVDK <= 0)
                    throw new ApiException("R15: Số lượng dịch vụ đi kèm (SoLuongDVDK) phải lớn hơn 0!", 400);

                _db.Execute(
                    "INSERT INTO sys_ChiTietDVDK (MaLT, MaDDDV, MaDVDK, SoLuongDVDK) VALUES (?,?,?,?) " +
                    "ON CONFLICT(MaLT, MaDDDV, MaDVDK) DO UPDATE SET SoLuongDVDK=excluded.SoLuongDVDK",
                    maLT, maDD, maDVDK, slDVDK);
                msg = "Đã đặt dịch vụ [" + dvRow["TenDVDK"] + "] x" + slDVDK + " cho chặng [" + maDD + "]!";
            }

            var stopDvRows = _db.Query(
                "SELECT s.MaDVDK, dv.TenDVDK, l.TenLoaiDVDK, COALESCE(l.ChiPhi, 0) AS ChiPhi, s.SoLuongDVDK " +
                "FROM sys_ChiTietDVDK s INNER JOIN DVDiKem dv ON s.MaDVDK=dv.MaDVDK INNER JOIN LoaiDVDK l ON dv.MaLoaiDVDK=l.MaLoaiDVDK " +
                "WHERE s.MaLT=? AND s.MaDDDV=? ORDER BY s.MaDVDK", maLT, maDD);
            var dvDiKems = TravelAlgorithms.NormalizeStopDvDiKems(null, null, stopDvRows);
            int sumQty = 0;
            double stopThanhTienDv = 0.0;
            var names = new List<string>();
            foreach (var x in dvDiKems)
            {
                int q = TravelAlgorithms.IntVal(x["SoLuongDVDK"], 1);
                sumQty += q;
                stopThanhTienDv += TravelAlgorithms.Dbl(x["ThanhTienDVDK"], 0.0);
                names.Add(Convert.ToString(x["TenDVDK"] ?? x["MaDVDK"]) + " ×" + q);
            }
            _db.Execute("UPDATE ChiTietLichTrinh SET SoLuongDVDK=? WHERE MaLT=? AND MaDDDV=?",
                sumQty > 0 ? (object)sumQty : null, maLT, maDD);

            double tongTienVe = TravelAlgorithms.TongTienVe(_db, maLT);
            double tongTienDv = TravelAlgorithms.TongTienDVDK(_db, maLT);
            double tongChiPhi = Math.Round(tongTienVe + tongTienDv, 0);
            var first = dvDiKems.Count > 0 ? dvDiKems[0] : null;
            double avgDonGia = sumQty > 0 ? Math.Round(stopThanhTienDv / sumQty, 0) : 0.0;

            return new Dictionary<string, object>
            {
                { "MaLT", maLT },
                { "MaDDDV", maDD },
                { "dvDiKems", dvDiKems },
                { "MaDVDK", first != null ? first["MaDVDK"] : null },
                { "TenDVDK", string.Join(", ", names) },
                { "SoLuongDVDK", sumQty > 0 ? (object)sumQty : null },
                { "DonGiaDVDK", avgDonGia },
                { "ThanhTienDVDK", Math.Round(stopThanhTienDv, 0) },
                { "TongTienVe", tongTienVe },
                { "TongTienDVDK", tongTienDv },
                { "TongChiPhi", tongChiPhi },
                { "message", msg }
            };
        }

        public object ServiceBookingAction(string maLT, Dictionary<string, object> body)
        {
            return BookService(maLT, body);
        }

        private static bool IsLikelyIndoorCategory(string tenLoai)
        {
            string s = (tenLoai ?? "").ToLowerInvariant();
            return s.Contains("bảo tàng") || s.Contains("mua sắm") || s.Contains("ẩm thực") ||
                   s.Contains("tắm bùn") || s.Contains("spa") || s.Contains("trong nhà") || s.Contains("chợ");
        }

        public object GetIncidentCandidates(string maLT, string maDD, string loaiSuCo)
        {
            double lat0 = TravelAlgorithms.StartLat, lng0 = TravelAlgorithms.StartLng;
            if (!string.IsNullOrEmpty(maDD))
            {
                var pt = _db.QueryOne("SELECT ShapeDDDV FROM DiemDenDichVu WHERE MaDDDV=?", maDD);
                if (pt != null)
                {
                    double pLat, pLng;
                    if (GisEngine.TryParsePointWkt(Convert.ToString(pt["ShapeDDDV"] ?? ""), out pLat, out pLng))
                    {
                        lat0 = pLat;
                        lng0 = pLng;
                    }
                }
            }

            var rawRows = _db.Query(
                "SELECT d.MaDDDV, d.TenDDDV, d.ShapeDDDV, d.GioMo, d.GioDong, COALESCE(d.GiaVe,0) AS GiaVe, l.TenLoaiDDDV, l.ThoiLuongThamQuan, x.TenXP " +
                "FROM DiemDenDichVu d INNER JOIN LoaiDDDV l ON d.MaLoaiDDDV=l.MaLoaiDDDV INNER JOIN XaPhuong x ON d.MaXP=x.MaXP " +
                "WHERE d.MaDDDV NOT IN (SELECT MaDDDV FROM ChiTietLichTrinh WHERE MaLT=?)", maLT);

            bool preferIndoor = string.Equals((loaiSuCo ?? "").Trim(), "Thời tiết xấu", StringComparison.OrdinalIgnoreCase);
            var rows = rawRows
                .Select(r =>
                {
                    double dLat, dLng;
                    if (!GisEngine.TryParsePointWkt(Convert.ToString(r["ShapeDDDV"] ?? ""), out dLat, out dLng))
                    {
                        dLat = lat0;
                        dLng = lng0;
                    }
                    double dist = TravelAlgorithms.KcDuong(lat0, lng0, dLat, dLng);
                    string tenLoai = Convert.ToString(r["TenLoaiDDDV"] ?? "");
                    return new Dictionary<string, object>
                    {
                        { "MaDDDV", r["MaDDDV"] },
                        { "TenDDDV", r["TenDDDV"] },
                        { "TenLoaiDDDV", tenLoai },
                        { "TenXP", r["TenXP"] },
                        { "GioMo", r["GioMo"] },
                        { "GioDong", r["GioDong"] },
                        { "GiaVe", TravelAlgorithms.Dbl(r["GiaVe"], 0.0) },
                        { "ShapeDDDV", r["ShapeDDDV"] },
                        { "ViDo", dLat },
                        { "KinhDo", dLng },
                        { "KhoangCach", dist },
                        { "_indoor", IsLikelyIndoorCategory(tenLoai) ? 0 : 1 }
                    };
                })
                .OrderBy(r => preferIndoor ? TravelAlgorithms.IntVal(r["_indoor"], 1) : 0)
                .ThenBy(r => TravelAlgorithms.Dbl(r["KhoangCach"], 999))
                .Take(12)
                .ToList();
            foreach (var r in rows) r.Remove("_indoor");

            var stopRow = !string.IsNullOrEmpty(maDD)
                ? _db.QueryOne("SELECT NgayThamQuan, GioDen FROM ChiTietLichTrinh WHERE MaLT=? AND MaDDDV=?", maLT, maDD)
                : null;
            string suggestedTime = "";
            if (stopRow != null && stopRow["NgayThamQuan"] != null)
            {
                string ng = Convert.ToString(stopRow["NgayThamQuan"]);
                string gd = Convert.ToString(stopRow["GioDen"] ?? "09:00");
                suggestedTime = ng + "T" + gd;
            }

            return new Dictionary<string, object>
            {
                { "candidates", rows },
                { "suggestedTime", suggestedTime }
            };
        }

        private static string ClampGioDenToWindow(string preferredHHmm, string gioMo, string gioDong)
        {
            int mo = TravelAlgorithms.ToPhut(gioMo);
            int dong = TravelAlgorithms.ToPhut(gioDong);
            if (dong <= mo) { mo = 480; dong = 1020; }
            int target = !string.IsNullOrEmpty(preferredHHmm) ? TravelAlgorithms.ToPhut(preferredHHmm) : mo;
            if (target < mo) target = mo;
            if (target > dong) target = dong;
            return TravelAlgorithms.FmtPhut(target);
        }

        public object ExecuteIncident(string maLT, Dictionary<string, object> body)
        {
            if (Session.IsGuest || !Session.IsLoggedIn) throw new ApiException("Không có quyền xử lý sự cố.", 403);
            var lt = _db.QueryOne("SELECT MaLT, MaKH, NgayBD, NgayKT FROM LichTrinh WHERE MaLT=?", maLT);
            if (lt == null) throw new ApiException("Không tìm thấy lịch trình " + maLT, 404);
            if (Session.IsKH && !string.Equals(Convert.ToString(lt["MaKH"] ?? ""), Session.MaKH, StringComparison.OrdinalIgnoreCase))
                throw new ApiException("Bạn chỉ có thể xử lý sự cố cho lịch trình của chính mình.", 403);

            string ddCu = S(body, "MaDDDV");
            string ddMoi = S(body, "MaDDDVThayThe");
            string loaiSC = S(body, "LoaiSuCo");
            string pa = SDef(body, "phuongAn", !string.IsNullOrEmpty(ddMoi) ? "THAY" : "BO").ToUpperInvariant();
            string moTa = S(body, "GhiChu");
            if (string.IsNullOrEmpty(moTa)) moTa = S(body, "moTa");
            string tdInput = S(body, "thoiGian");
            bool doReopt = body.ContainsKey("reoptimize") && body["reoptimize"] != null && Convert.ToBoolean(body["reoptimize"]);

            string reason = !string.IsNullOrEmpty(moTa) ? moTa : loaiSC;

            if (!string.IsNullOrEmpty(ddCu) && _db.QueryOne("SELECT MaDDDV FROM DiemDenDichVu WHERE MaDDDV=?", ddCu) == null)
                throw new ApiException("Điểm đến [" + ddCu + "] không tồn tại trong danh mục DiemDenDichVu!");

            Dictionary<string, object> ddMoiRow = null;
            if (!string.IsNullOrEmpty(ddMoi))
            {
                if (!string.IsNullOrEmpty(ddCu) && string.Equals(ddCu, ddMoi, StringComparison.OrdinalIgnoreCase))
                    throw new ApiException("Điểm đến thay thế phải khác điểm đến bị sự cố!");
                ddMoiRow = _db.QueryOne("SELECT MaDDDV, GioMo, GioDong FROM DiemDenDichVu WHERE MaDDDV=?", ddMoi);
                if (ddMoiRow == null)
                    throw new ApiException("Điểm đến thay thế [" + ddMoi + "] không tồn tại trong danh mục DiemDenDichVu!");
                if (_db.QueryOne("SELECT MaDDDV FROM ChiTietLichTrinh WHERE MaLT=? AND MaDDDV=?", maLT, ddMoi) != null)
                    throw new ApiException("Điểm đến thay thế [" + ddMoi + "] đã có trong lịch trình [" + maLT + "]!");
            }

            if (pa == "THAY" || !string.IsNullOrEmpty(ddMoi))
            {
                if (string.IsNullOrEmpty(ddCu)) throw new ApiException("Vui lòng chọn Điểm đến bị ảnh hưởng!");
                if (string.IsNullOrEmpty(ddMoi)) throw new ApiException("Vui lòng chọn một Điểm đến thay thế!");
                if (_db.QueryOne("SELECT MaDDDV FROM ChiTietLichTrinh WHERE MaLT=? AND MaDDDV=?", maLT, ddCu) == null)
                    throw new ApiException("Chặng [" + ddCu + "] không có trong lịch trình [" + maLT + "]!", 404);
                pa = "THAY";
            }
            else if (pa == "BO")
            {
                if (string.IsNullOrEmpty(ddCu))
                    throw new ApiException("Vui lòng chọn Điểm đến cần bỏ qua!");
                if (_db.QueryOne("SELECT MaDDDV FROM ChiTietLichTrinh WHERE MaLT=? AND MaDDDV=?", maLT, ddCu) == null)
                    throw new ApiException("Chặng [" + ddCu + "] không có trong lịch trình [" + maLT + "]!", 404);
            }

            string kq = "", kqOpt = "";
            string ngayBD = Convert.ToString(lt["NgayBD"] ?? "");
            string ngayKT = Convert.ToString(lt["NgayKT"] ?? "");

            if (pa == "HUYLT")
            {
                string todayIso = TravelAlgorithms.FmtDateIso(DateTime.Today);
                _db.Execute(
                    "DELETE FROM ChiTietLichTrinh WHERE MaLT=? AND (NgayThamQuan IS NULL OR GioDen IS NULL OR NgayThamQuan >= ?)",
                    maLT, todayIso);
                TravelAlgorithms.CapNhatQuangDuong(_db, maLT);
                kq = "Xóa các chặng chưa tham quan" + (!string.IsNullOrEmpty(reason) ? " (" + reason + ")" : "");
            }
            else if (pa == "THAY")
            {
                var oldStop = _db.QueryOne(
                    "SELECT ThuTu, NgayThamQuan, GioDen, COALESCE(SoLuongVeDDDV, 1) AS SoLuongVeDDDV, SoLuongDVDK " +
                    "FROM ChiTietLichTrinh WHERE MaLT=? AND MaDDDV=?",
                    maLT, ddCu);
                var oldDvs = _db.Query("SELECT MaDVDK, SoLuongDVDK FROM sys_ChiTietDVDK WHERE MaLT=? AND MaDDDV=?", maLT, ddCu);

                string ngTQ = oldStop != null ? Convert.ToString(oldStop["NgayThamQuan"] ?? "") : "";
                if (string.IsNullOrEmpty(ngTQ) || string.Compare(ngTQ, ngayBD, StringComparison.Ordinal) < 0 || string.Compare(ngTQ, ngayKT, StringComparison.Ordinal) > 0)
                    ngTQ = ngayBD;

                string prefGio = oldStop != null ? Convert.ToString(oldStop["GioDen"] ?? "") : "";
                if (!string.IsNullOrEmpty(tdInput))
                {
                    DateTime parsedTd;
                    if (DateTime.TryParse(tdInput.Replace('T', ' '), out parsedTd))
                        prefGio = parsedTd.ToString("HH:mm");
                }
                string newGioDen = ClampGioDenToWindow(
                    prefGio,
                    Convert.ToString(ddMoiRow["GioMo"] ?? "08:00"),
                    Convert.ToString(ddMoiRow["GioDong"] ?? "17:00"));

                int keptOrder = oldStop != null && oldStop["ThuTu"] != null
                    ? TravelAlgorithms.IntVal(oldStop["ThuTu"], 1)
                    : TravelAlgorithms.IntVal(_db.Scalar("SELECT COALESCE(MAX(ThuTu),0) FROM ChiTietLichTrinh WHERE MaLT=?", maLT), 0) + 1;
                if (keptOrder <= 0) keptOrder = 1;
                int keptVe = oldStop != null ? Math.Max(1, TravelAlgorithms.IntVal(oldStop["SoLuongVeDDDV"], 1)) : 1;
                int keptDvSum = 0;
                foreach (var od in oldDvs) keptDvSum += Math.Max(1, TravelAlgorithms.IntVal(od["SoLuongDVDK"], 1));
                object keptSlDv = keptDvSum > 0 ? (object)keptDvSum : null;

                _db.RunTransaction(tx =>
                {
                    tx.Execute("DELETE FROM ChiTietLichTrinh WHERE MaLT=? AND MaDDDV=?", maLT, ddCu);
                    tx.Execute(
                        "INSERT INTO ChiTietLichTrinh (MaDDDV, MaLT, ThuTu, NgayThamQuan, GioDen, SoLuongVeDDDV, SoLuongDVDK) " +
                        "VALUES (?,?,?,?,?,?,?)",
                        ddMoi, maLT, keptOrder, string.IsNullOrEmpty(ngTQ) ? null : ngTQ, newGioDen, keptVe, keptSlDv);
                    foreach (var od in oldDvs)
                    {
                        tx.Execute(
                            "INSERT INTO sys_ChiTietDVDK (MaLT, MaDDDV, MaDVDK, SoLuongDVDK) VALUES (?,?,?,?)",
                            maLT, ddMoi, od["MaDVDK"], Math.Max(1, TravelAlgorithms.IntVal(od["SoLuongDVDK"], 1)));
                    }
                });

                if (doReopt)
                {
                    string tdFull = !string.IsNullOrEmpty(tdInput) ? tdInput.Replace('T', ' ') : null;
                    kqOpt = TravelAlgorithms.ToiUuLichTrinh(_db, maLT, tdFull);
                }
                else
                {
                    TravelAlgorithms.CapNhatQuangDuong(_db, maLT);
                }
                kq = "Thay thế " + ddCu + " -> " + ddMoi + " (ThuTu=" + keptOrder + ", SoLuongVeDDDV=" + keptVe + ").";
            }
            else if (pa == "BO")
            {
                _db.Execute("DELETE FROM ChiTietLichTrinh WHERE MaLT=? AND MaDDDV=?", maLT, ddCu);
                if (!string.IsNullOrEmpty(tdInput))
                    kqOpt = TravelAlgorithms.ToiUuLichTrinh(_db, maLT, tdInput.Replace('T', ' '));
                else
                    TravelAlgorithms.CapNhatQuangDuong(_db, maLT);
                kq = "Đã xóa chặng " + ddCu + " khỏi lịch trình" + (!string.IsNullOrEmpty(reason) ? " (" + reason + ")" : "") + ".";
            }
            else
            {
                if (!string.IsNullOrEmpty(tdInput))
                    kqOpt = TravelAlgorithms.ToiUuLichTrinh(_db, maLT, tdInput.Replace('T', ' '));
                else
                    TravelAlgorithms.CapNhatQuangDuong(_db, maLT);
                kq = "Đã cập nhật lộ trình sau sự cố" + (!string.IsNullOrEmpty(ddCu) ? " tại " + ddCu : "") + ".";
            }

            double tongTienVe = TravelAlgorithms.TongTienVe(_db, maLT);
            double tongTienDVDK = TravelAlgorithms.TongTienDVDK(_db, maLT);
            return new Dictionary<string, object>
            {
                { "maLT", maLT },
                { "MaLT", maLT },
                { "TongTienVe", tongTienVe },
                { "TongTienDVDK", tongTienDVDK },
                { "TongChiPhi", Math.Round(tongTienVe + tongTienDVDK, 0) },
                { "message", "Đã xử lý sự cố thành công!\n• Kết quả: " + kq + (!string.IsNullOrEmpty(kqOpt) ? "\n\n" + kqOpt : "") }
            };
        }

        // ------------------------------------------------------------------
        // STATELESS IN-MEMORY PREVIEW ENDPOINTS (ZERO DB WRITES)
        // ------------------------------------------------------------------
        private static Dictionary<string, object> ToCaseInsensitive(Dictionary<string, object> src)
        {
            var dst = new Dictionary<string, object>(StringComparer.OrdinalIgnoreCase);
            if (src == null) return dst;
            foreach (var kv in src)
            {
                if (!dst.ContainsKey(kv.Key))
                    dst[kv.Key] = kv.Value;
                else
                {
                    string existing = dst[kv.Key] != null ? Convert.ToString(dst[kv.Key]).Trim() : "";
                    string incoming = kv.Value != null ? Convert.ToString(kv.Value).Trim() : "";
                    if (string.IsNullOrEmpty(existing) && !string.IsNullOrEmpty(incoming))
                        dst[kv.Key] = kv.Value;
                }
            }
            return dst;
        }

        private static Dictionary<string, object> ExtractDict(Dictionary<string, object> body, string key)
        {
            if (body == null || !body.ContainsKey(key) || body[key] == null)
                return new Dictionary<string, object>(StringComparer.OrdinalIgnoreCase);
            var d = body[key] as Dictionary<string, object>;
            if (d != null) return ToCaseInsensitive(d);
            return new Dictionary<string, object>(StringComparer.OrdinalIgnoreCase);
        }

        private static List<Dictionary<string, object>> ExtractStopList(Dictionary<string, object> body, string key)
        {
            var list = new List<Dictionary<string, object>>();
            if (body == null || !body.ContainsKey(key) || body[key] == null) return list;
            var enumerable = body[key] as System.Collections.IEnumerable;
            if (enumerable == null || body[key] is string) return list;
            foreach (var item in enumerable)
            {
                var d = item as Dictionary<string, object>;
                if (d != null)
                {
                    list.Add(ToCaseInsensitive(d));
                }
                else if (item is string)
                {
                    string s = Convert.ToString(item).Trim();
                    if (!string.IsNullOrEmpty(s))
                        list.Add(new Dictionary<string, object>(StringComparer.OrdinalIgnoreCase) { { "MaDDDV", s } });
                }
            }
            return list;
        }

        private List<Dictionary<string, object>> ExtractPreviewStops(Dictionary<string, object> body, Dictionary<string, object> draft)
        {
            if (body.ContainsKey("items") && body["items"] != null)
                return ExtractStopList(body, "items");
            if (body.ContainsKey("stops") && body["stops"] != null)
                return ExtractStopList(body, "stops");
            if (body.ContainsKey("destinationIds") && body["destinationIds"] != null)
                return ExtractStopList(body, "destinationIds");

            string maLT = S(draft, "MaLT");
            if (string.IsNullOrEmpty(maLT)) maLT = S(body, "MaLT");
            if (!string.IsNullOrEmpty(maLT))
                return LoadEnrichedItineraryItems(maLT);
            return new List<Dictionary<string, object>>();
        }

        private Dictionary<string, object> ExtractPreviewDraft(Dictionary<string, object> body)
        {
            var draft = body.ContainsKey("itinerary") && body["itinerary"] is Dictionary<string, object>
                ? ExtractDict(body, "itinerary")
                : ToCaseInsensitive(body);

            string maLT = S(draft, "MaLT");
            if (!string.IsNullOrEmpty(maLT) && (string.IsNullOrEmpty(S(draft, "NgayBD")) || string.IsNullOrEmpty(S(draft, "NgayKT"))))
            {
                var lt = _db.QueryOne("SELECT MaLT, MaNV, MaKH, NgayBD, NgayKT FROM LichTrinh WHERE MaLT=?", maLT);
                if (lt != null)
                {
                    if (string.IsNullOrEmpty(S(draft, "NgayBD"))) draft["NgayBD"] = lt["NgayBD"];
                    if (string.IsNullOrEmpty(S(draft, "NgayKT"))) draft["NgayKT"] = lt["NgayKT"];
                    if (string.IsNullOrEmpty(S(draft, "MaKH"))) draft["MaKH"] = lt["MaKH"];
                    if (string.IsNullOrEmpty(S(draft, "MaNV"))) draft["MaNV"] = lt["MaNV"];
                }
            }
            return draft;
        }

        private static void ValidateDraftDatesIfPresent(Dictionary<string, object> draft)
        {
            string bd = S(draft, "NgayBD");
            string kt = S(draft, "NgayKT");
            if (!string.IsNullOrEmpty(bd) && !string.IsNullOrEmpty(kt) && string.Compare(kt, bd, StringComparison.Ordinal) < 0)
                throw new ApiException("R1: Ngày kết thúc lịch trình phải lớn hơn hoặc bằng ngày bắt đầu!");
        }

        public object PreviewAutoPick(Dictionary<string, object> body)
        {
            if (Session.IsGuest || !Session.IsLoggedIn) throw new ApiException("Không có quyền chỉnh sửa.", 403);
            var draft = ExtractPreviewDraft(body);
            ValidateDraftDatesIfPresent(draft);
            var stops = TravelAlgorithms.EnrichDraftStops(_db, ExtractPreviewStops(body, draft));
            int tongSoDiem = (body.ContainsKey("tongSoDiem") && body["tongSoDiem"] != null)
                ? TravelAlgorithms.IntVal(body["tongSoDiem"], 0)
                : ((body.ContainsKey("totalStops") && body["totalStops"] != null) ? TravelAlgorithms.IntVal(body["totalStops"], 0) : 0);
            int perDay = Math.Max(1, TravelAlgorithms.IntVal(body.ContainsKey("soDiemNgay") ? body["soDiemNgay"] : 3, 3));
            string maLoaiUuTien = S(body, "MaLoaiDDDV");
            if (string.IsNullOrEmpty(maLoaiUuTien)) maLoaiUuTien = S(body, "MaLoaiUuTien");

            int added = TravelAlgorithms.PreviewAutoPick(_db, draft, stops, perDay, tongSoDiem, maLoaiUuTien);
            stops = TravelAlgorithms.EnrichDraftStops(_db, stops);
            bool autoDays = true;
            if (body.ContainsKey("autoDays") && body["autoDays"] != null)
            {
                string sAuto = Convert.ToString(body["autoDays"]).Trim().ToLowerInvariant();
                autoDays = !(sAuto == "false" || sAuto == "0" || sAuto == "no");
            }
            int autoDayCount = 0;
            if (autoDays && stops.Count > 0)
            {
                string modeT = S(body, "transportMode");
                if (string.IsNullOrEmpty(modeT)) modeT = "car";
                string paceT = S(body, "pacing");
                if (string.IsNullOrEmpty(paceT)) paceT = "balanced";
                autoDayCount = TravelAlgorithms.EstimateAutoDays(stops, modeT, paceT);
                DateTime bdAuto = TravelAlgorithms.ParseDate(draft.ContainsKey("NgayBD") ? draft["NgayBD"] : null, DateTime.Today);
                draft["NgayKT"] = TravelAlgorithms.FmtDateIso(bdAuto.AddDays(autoDayCount - 1));
                stops = TravelAlgorithms.EnrichDraftStops(_db, stops);
            }
            double tongKm = 0; string shapeLT = null;
            if (stops.Count > 0)
                TravelAlgorithms.PreviewOptimize(_db, draft, stops, out tongKm, out shapeLT);
            else
                TravelAlgorithms.RecalcDraftMetrics(draft, stops, out tongKm, out shapeLT);
            double ticketTotal = TravelAlgorithms.ComputeDraftTicketTotal(stops);
            double serviceTotal = TravelAlgorithms.ComputeDraftServiceTotal(stops);
            double totalCost = Math.Round(ticketTotal + serviceTotal, 0);
            int visitMins = TravelAlgorithms.ComputeDraftVisitMinutes(stops);
            DateTime bdDt = TravelAlgorithms.ParseDate(draft.ContainsKey("NgayBD") ? draft["NgayBD"] : null, DateTime.Today);
            DateTime ktDt = TravelAlgorithms.ParseDate(draft.ContainsKey("NgayKT") ? draft["NgayKT"] : null, bdDt);
            int soNgay = autoDayCount > 0 ? autoDayCount : Math.Max(1, (ktDt - bdDt).Days + 1);

            return new Dictionary<string, object>
            {
                { "added", added },
                { "NgayBD", TravelAlgorithms.FmtDateIso(bdDt) },
                { "NgayKT", TravelAlgorithms.FmtDateIso(ktDt) },
                { "SoNgay", soNgay },
                { "soNgay", soNgay },
                { "items", stops },
                { "stops", stops },
                { "QuangDuong", tongKm },
                { "quangDuong", tongKm },
                { "ShapeLT", shapeLT },
                { "shapeLT", shapeLT },
                { "TongTienVe", ticketTotal },
                { "tongTienVe", ticketTotal },
                { "TongTienDVDK", serviceTotal },
                { "tongTienDVDK", serviceTotal },
                { "TongChiPhi", totalCost },
                { "tongChiPhi", totalCost },
                { "TongThoiGianThamQuan", visitMins },
                { "message", added > 0
                    ? string.Format("Đã gợi ý thêm {0} điểm đến (tổng {1} điểm, phân bổ cho {2} ngày trên màn hình — bấm Lưu để ghi vào hệ thống)!", added, stops.Count, soNgay)
                    : (stops.Count > 0
                        ? string.Format("Lịch trình đã có đủ {0} điểm đến và đã phân bổ đều cho {1} ngày.", stops.Count, soNgay)
                        : "Không tìm thấy điểm đến phù hợp để gợi ý.") }
            };
        }

        public object PreviewOptimize(Dictionary<string, object> body)
        {
            if (Session.IsGuest || !Session.IsLoggedIn) throw new ApiException("Không có quyền tối ưu.", 403);
            var draft = ExtractPreviewDraft(body);
            ValidateDraftDatesIfPresent(draft);
            var stops = TravelAlgorithms.EnrichDraftStops(_db, ExtractPreviewStops(body, draft));

            double tongKm; string shapeLT;
            string kq = TravelAlgorithms.PreviewOptimize(_db, draft, stops, out tongKm, out shapeLT);
            List<string> warns = TravelAlgorithms.PreviewCheckConflicts(draft, stops);
            if (warns.Count > 0)
                kq += "\nKIỂM TRA RÀNG BUỘC:\n  - " + string.Join("\n  - ", warns);
            kq += "\n\n(Lưu ý: Kết quả tối ưu chỉ xem trước, chưa lưu vào hệ thống. Hãy bấm Lưu khi hoàn tất.)";
            double ticketTotal = TravelAlgorithms.ComputeDraftTicketTotal(stops);
            double serviceTotal = TravelAlgorithms.ComputeDraftServiceTotal(stops);
            double totalCost = Math.Round(ticketTotal + serviceTotal, 0);
            int visitMins = TravelAlgorithms.ComputeDraftVisitMinutes(stops);

            return new Dictionary<string, object>
            {
                { "items", stops },
                { "stops", stops },
                { "QuangDuong", tongKm },
                { "quangDuong", tongKm },
                { "ShapeLT", shapeLT },
                { "shapeLT", shapeLT },
                { "TongTienVe", ticketTotal },
                { "tongTienVe", ticketTotal },
                { "TongTienDVDK", serviceTotal },
                { "tongTienDVDK", serviceTotal },
                { "TongChiPhi", totalCost },
                { "tongChiPhi", totalCost },
                { "TongThoiGianThamQuan", visitMins },
                { "warnings", warns },
                { "message", kq }
            };
        }

        public object PreviewRecalc(Dictionary<string, object> body)
        {
            if (Session.IsGuest || !Session.IsLoggedIn) throw new ApiException("Không có quyền chỉnh sửa.", 403);
            var draft = ExtractPreviewDraft(body);
            var stops = TravelAlgorithms.EnrichDraftStops(_db, ExtractPreviewStops(body, draft));
            double tongKm; string shapeLT;
            TravelAlgorithms.RecalcDraftMetrics(draft, stops, out tongKm, out shapeLT);
            double ticketTotal = TravelAlgorithms.ComputeDraftTicketTotal(stops);
            double serviceTotal = TravelAlgorithms.ComputeDraftServiceTotal(stops);
            double totalCost = Math.Round(ticketTotal + serviceTotal, 0);
            int visitMins = TravelAlgorithms.ComputeDraftVisitMinutes(stops);
            return new Dictionary<string, object>
            {
                { "items", stops },
                { "stops", stops },
                { "QuangDuong", tongKm },
                { "quangDuong", tongKm },
                { "ShapeLT", shapeLT },
                { "shapeLT", shapeLT },
                { "TongTienVe", ticketTotal },
                { "tongTienVe", ticketTotal },
                { "TongTienDVDK", serviceTotal },
                { "tongTienDVDK", serviceTotal },
                { "TongChiPhi", totalCost },
                { "tongChiPhi", totalCost },
                { "TongThoiGianThamQuan", visitMins }
            };
        }

        public object PreviewConflicts(Dictionary<string, object> body)
        {
            var draft = ExtractPreviewDraft(body);
            var stops = TravelAlgorithms.EnrichDraftStops(_db, ExtractPreviewStops(body, draft));
            List<string> warns = TravelAlgorithms.PreviewCheckConflicts(draft, stops);
            double ticketTotal = TravelAlgorithms.ComputeDraftTicketTotal(stops);
            double serviceTotal = TravelAlgorithms.ComputeDraftServiceTotal(stops);
            double totalCost = Math.Round(ticketTotal + serviceTotal, 0);
            int visitMins = TravelAlgorithms.ComputeDraftVisitMinutes(stops);
            return new Dictionary<string, object>
            {
                { "valid", warns.Count == 0 },
                { "warnings", warns },
                { "TongTienVe", ticketTotal },
                { "tongTienVe", ticketTotal },
                { "TongTienDVDK", serviceTotal },
                { "tongTienDVDK", serviceTotal },
                { "TongChiPhi", totalCost },
                { "tongChiPhi", totalCost },
                { "TongThoiGianThamQuan", visitMins }
            };
        }

        public object PreviewConfirm(Dictionary<string, object> body)
        {
            if (Session.IsGuest || !Session.IsLoggedIn) throw new ApiException("Không có quyền chốt.", 403);
            var draft = ExtractPreviewDraft(body);
            ValidateDraftDatesIfPresent(draft);
            var stops = TravelAlgorithms.EnrichDraftStops(_db, ExtractPreviewStops(body, draft));
            if (stops.Count == 0) throw new ApiException("Chưa có điểm đến nào trong lịch trình để chốt!");

            double tongKm; string shapeLT;
            TravelAlgorithms.RecalcDraftMetrics(draft, stops, out tongKm, out shapeLT);
            if (tongKm <= 0)
                TravelAlgorithms.PreviewOptimize(_db, draft, stops, out tongKm, out shapeLT);
            double ticketTotal = TravelAlgorithms.ComputeDraftTicketTotal(stops);
            double serviceTotal = TravelAlgorithms.ComputeDraftServiceTotal(stops);
            double totalCost = Math.Round(ticketTotal + serviceTotal, 0);
            int visitMins = TravelAlgorithms.ComputeDraftVisitMinutes(stops);
            return new Dictionary<string, object>
            {
                { "items", stops },
                { "stops", stops },
                { "QuangDuong", tongKm },
                { "quangDuong", tongKm },
                { "ShapeLT", shapeLT },
                { "shapeLT", shapeLT },
                { "TongTienVe", ticketTotal },
                { "tongTienVe", ticketTotal },
                { "TongTienDVDK", serviceTotal },
                { "tongTienDVDK", serviceTotal },
                { "TongChiPhi", totalCost },
                { "tongChiPhi", totalCost },
                { "TongThoiGianThamQuan", visitMins },
                { "message", "Đã kiểm tra & hoàn tất lịch trình trên màn hình (chưa lưu — bấm Lưu để lưu chính thức)!" }
            };
        }

        public object PreviewServiceSuggestions(Dictionary<string, object> body)
        {
            var draft = ExtractPreviewDraft(body);
            var stops = TravelAlgorithms.EnrichDraftStops(_db, ExtractPreviewStops(body, draft));
            string scope = SDef(body, "scope", "XP");
            string typeFilter = S(body, "type");

            var activeStops = stops.ToList();
            var wardMap = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
            foreach (var s in activeStops)
            {
                string mxp = S(s, "MaXP");
                string txp = S(s, "TenXP");
                if (!string.IsNullOrEmpty(mxp) && !wardMap.ContainsKey(mxp)) wardMap[mxp] = txp;
            }

            var sql = new StringBuilder(
                "SELECT dv.MaDVDK, dv.TenDVDK, dv.MaXP, dv.MaLoaiDVDK, dv.ShapeDVDK, l.TenLoaiDVDK, x.TenXP, l.ChiPhi " +
                "FROM (DVDiKem dv INNER JOIN LoaiDVDK l ON dv.MaLoaiDVDK=l.MaLoaiDVDK) INNER JOIN XaPhuong x ON dv.MaXP=x.MaXP WHERE 1=1 ");
            List<object> p = new List<object>();

            if (scope == "XP")
            {
                if (wardMap.Count == 0)
                    sql.Append("AND 1=0 ");
                else
                {
                    string placeholders = string.Join(",", wardMap.Keys.Select(_ => "?"));
                    sql.Append("AND dv.MaXP IN (" + placeholders + ") ");
                    foreach (var k in wardMap.Keys) p.Add(k);
                }
            }
            if (!string.IsNullOrEmpty(typeFilter))
            {
                sql.Append("AND dv.MaLoaiDVDK=? ");
                p.Add(typeFilter);
            }
            sql.Append("ORDER BY x.TenXP, l.ChiPhi, dv.MaDVDK");
            var suggestions = _db.Query(sql.ToString(), p.ToArray());
            foreach (var sv in suggestions)
            {
                EnrichPartnerRow(sv);
                double dvLat = TravelAlgorithms.Dbl(sv["ViDo"], TravelAlgorithms.StartLat);
                double dvLon = TravelAlgorithms.Dbl(sv["KinhDo"], TravelAlgorithms.StartLng);
                string dvXp = Convert.ToString(sv["MaXP"] ?? "");
                Dictionary<string, object> bestStop = null;
                double bestKm = double.MaxValue;
                foreach (var st in activeStops)
                {
                    if (scope == "XP" && !string.Equals(S(st, "MaXP"), dvXp, StringComparison.OrdinalIgnoreCase))
                        continue;
                    double stLat = TravelAlgorithms.Dbl(st.ContainsKey("ViDo") ? st["ViDo"] : TravelAlgorithms.StartLat, TravelAlgorithms.StartLat);
                    double stLon = TravelAlgorithms.Dbl(st.ContainsKey("KinhDo") ? st["KinhDo"] : TravelAlgorithms.StartLng, TravelAlgorithms.StartLng);
                    double km = Math.Round(GisEngine.HaversineKm(stLat, stLon, dvLat, dvLon), 3);
                    if (km < bestKm) { bestKm = km; bestStop = st; }
                }
                if (bestStop != null)
                {
                    sv["MaDDDV"] = bestStop["MaDDDV"];
                    sv["TenDDDV"] = bestStop["TenDDDV"];
                    sv["KhoangCachKm"] = bestKm;
                }
                else
                {
                    sv["KhoangCachKm"] = 0.0;
                }
            }

            var wards = wardMap.OrderBy(kv => kv.Value).Select(kv => new Dictionary<string, object>
            {
                { "MaXP", kv.Key }, { "TenXP", kv.Value }
            }).ToList();

            var stopOptions = activeStops.Select(s => new Dictionary<string, object>
            {
                { "MaDDDV", s["MaDDDV"] }, { "TenDDDV", s["TenDDDV"] }, { "MaXP", s["MaXP"] }, { "TenXP", s["TenXP"] }
            }).ToList();

            return new Dictionary<string, object>
            {
                { "readOnly", true },
                { "suggestions", suggestions },
                { "wards", wards },
                { "stops", stopOptions }
            };
        }

        public object PreviewIncidentCandidates(Dictionary<string, object> body)
        {
            var draft = ExtractPreviewDraft(body);
            var stops = TravelAlgorithms.EnrichDraftStops(_db, ExtractPreviewStops(body, draft));
            string maDD = S(body, "MaDDDV");
            string loaiSuCo = S(body, "LoaiSuCo");

            double lat0 = TravelAlgorithms.StartLat, lng0 = TravelAlgorithms.StartLng;
            var matchStop = stops.FirstOrDefault(s => string.Equals(S(s, "MaDDDV"), maDD, StringComparison.OrdinalIgnoreCase));
            if (matchStop != null)
            {
                lat0 = TravelAlgorithms.Dbl(matchStop.ContainsKey("ViDo") ? matchStop["ViDo"] : lat0, lat0);
                lng0 = TravelAlgorithms.Dbl(matchStop.ContainsKey("KinhDo") ? matchStop["KinhDo"] : lng0, lng0);
            }
            else if (!string.IsNullOrEmpty(maDD))
            {
                var pt = _db.QueryOne("SELECT ShapeDDDV FROM DiemDenDichVu WHERE MaDDDV=?", maDD);
                if (pt != null)
                {
                    double pLat, pLng;
                    if (GisEngine.TryParsePointWkt(Convert.ToString(pt["ShapeDDDV"] ?? ""), out pLat, out pLng))
                    {
                        lat0 = pLat; lng0 = pLng;
                    }
                }
            }

            var allIds = new HashSet<string>(
                stops.Select(s => S(s, "MaDDDV")),
                StringComparer.OrdinalIgnoreCase);

            bool preferIndoor = string.Equals(loaiSuCo, "Thời tiết xấu", StringComparison.OrdinalIgnoreCase);
            var rows = _db.Query(
                "SELECT d.MaDDDV, d.TenDDDV, d.ShapeDDDV, d.GioMo, d.GioDong, COALESCE(d.GiaVe,0) AS GiaVe, l.TenLoaiDDDV, x.TenXP " +
                "FROM DiemDenDichVu d INNER JOIN LoaiDDDV l ON d.MaLoaiDDDV=l.MaLoaiDDDV INNER JOIN XaPhuong x ON d.MaXP=x.MaXP")
                .Where(r => !allIds.Contains(Convert.ToString(r["MaDDDV"])))
                .Select(r =>
                {
                    double dLat, dLng;
                    if (!GisEngine.TryParsePointWkt(Convert.ToString(r["ShapeDDDV"] ?? ""), out dLat, out dLng))
                    {
                        dLat = lat0; dLng = lng0;
                    }
                    double dist = TravelAlgorithms.KcDuong(lat0, lng0, dLat, dLng);
                    string tenLoai = Convert.ToString(r["TenLoaiDDDV"] ?? "");
                    return new Dictionary<string, object>
                    {
                        { "MaDDDV", r["MaDDDV"] },
                        { "TenDDDV", r["TenDDDV"] },
                        { "TenLoaiDDDV", tenLoai },
                        { "TenXP", r["TenXP"] },
                        { "GioMo", r["GioMo"] },
                        { "GioDong", r["GioDong"] },
                        { "GiaVe", TravelAlgorithms.Dbl(r["GiaVe"], 0.0) },
                        { "ShapeDDDV", r["ShapeDDDV"] },
                        { "ViDo", dLat },
                        { "KinhDo", dLng },
                        { "KhoangCach", dist },
                        { "_indoor", IsLikelyIndoorCategory(tenLoai) ? 0 : 1 }
                    };
                })
                .OrderBy(r => preferIndoor ? TravelAlgorithms.IntVal(r["_indoor"], 1) : 0)
                .ThenBy(r => TravelAlgorithms.Dbl(r["KhoangCach"], 999))
                .Take(12)
                .ToList();
            foreach (var r in rows) r.Remove("_indoor");

            string suggestedTime = "";
            if (matchStop != null && !string.IsNullOrEmpty(S(matchStop, "NgayThamQuan")))
            {
                string ng = S(matchStop, "NgayThamQuan");
                string gd = SDef(matchStop, "GioDen", "09:00");
                suggestedTime = ng + "T" + gd;
            }
            return new Dictionary<string, object>
            {
                { "candidates", rows },
                { "suggestedTime", suggestedTime }
            };
        }

        public object PreviewIncident(Dictionary<string, object> body)
        {
            if (Session.IsGuest || !Session.IsLoggedIn) throw new ApiException("Không có quyền xử lý sự cố.", 403);
            var draft = ExtractPreviewDraft(body);
            var stops = TravelAlgorithms.EnrichDraftStops(_db, ExtractPreviewStops(body, draft));

            string ddCu = S(body, "MaDDDV");
            string ddMoi = S(body, "MaDDDVThayThe");
            string loaiSC = S(body, "LoaiSuCo");
            string pa = SDef(body, "phuongAn", !string.IsNullOrEmpty(ddMoi) ? "THAY" : "BO").ToUpperInvariant();
            string moTa = S(body, "GhiChu");
            if (string.IsNullOrEmpty(moTa)) moTa = S(body, "moTa");
            string tdInput = S(body, "thoiGian");
            string reason = !string.IsNullOrEmpty(moTa) ? moTa : loaiSC;

            if (!string.IsNullOrEmpty(ddMoi))
            {
                if (!string.IsNullOrEmpty(ddCu) && string.Equals(ddCu, ddMoi, StringComparison.OrdinalIgnoreCase))
                    throw new ApiException("Điểm đến thay thế phải khác điểm đến bị sự cố!");
                if (stops.Any(s => string.Equals(S(s, "MaDDDV"), ddMoi, StringComparison.OrdinalIgnoreCase)))
                    throw new ApiException("Điểm đến thay thế [" + ddMoi + "] đã có trong lịch trình!");
                pa = "THAY";
            }

            double tongKm = 0; string shapeLT = null;
            string kq = "", kqOpt = "";

            if (pa == "HUYLT")
            {
                string todayIso = TravelAlgorithms.FmtDateIso(DateTime.Today);
                stops.RemoveAll(st =>
                {
                    string ng = S(st, "NgayThamQuan");
                    string gd = S(st, "GioDen");
                    return string.IsNullOrEmpty(ng) || string.IsNullOrEmpty(gd) || string.Compare(ng, todayIso, StringComparison.Ordinal) >= 0;
                });
                TravelAlgorithms.RecalcDraftMetrics(draft, stops, out tongKm, out shapeLT);
                kq = "Xóa các chặng chưa đi" + (!string.IsNullOrEmpty(reason) ? " (" + reason + ")" : "");
            }
            else if (pa == "THAY")
            {
                if (string.IsNullOrEmpty(ddCu)) throw new ApiException("Vui lòng chọn Điểm đến bị ảnh hưởng!");
                if (string.IsNullOrEmpty(ddMoi)) throw new ApiException("Vui lòng chọn một Điểm đến thay thế!");
                var oldSt = stops.FirstOrDefault(s => string.Equals(S(s, "MaDDDV"), ddCu, StringComparison.OrdinalIgnoreCase));
                int keptOrder = oldSt != null ? TravelAlgorithms.IntVal(oldSt.ContainsKey("ThuTu") ? oldSt["ThuTu"] : 1, 1) : (stops.Count + 1);
                int keptVe = oldSt != null ? Math.Max(1, TravelAlgorithms.IntVal(oldSt.ContainsKey("SoLuongVeDDDV") ? oldSt["SoLuongVeDDDV"] : 1, 1)) : 1;
                string keptNg = oldSt != null ? S(oldSt, "NgayThamQuan") : S(draft, "NgayBD");
                string keptGd = oldSt != null ? S(oldSt, "GioDen") : "";
                object keptDv = null;
                object keptSlDv = null;

                if (oldSt != null) stops.Remove(oldSt);
                stops.Add(new Dictionary<string, object>
                {
                    { "MaDDDV", ddMoi },
                    { "ThuTu", keptOrder },
                    { "NgayThamQuan", keptNg },
                    { "GioDen", keptGd },
                    { "SoLuongVeDDDV", keptVe },
                    { "dvDiKems", new List<Dictionary<string, object>>() },
                    { "MaDVDK", keptDv },
                    { "SoLuongDVDK", keptSlDv }
                });
                stops = TravelAlgorithms.EnrichDraftStops(_db, stops);
                string tdFull = !string.IsNullOrEmpty(tdInput) ? tdInput.Replace('T', ' ') : null;
                kqOpt = TravelAlgorithms.PreviewOptimize(_db, draft, stops, out tongKm, out shapeLT, tdFull);
                kq = "Thay " + ddCu + " -> " + ddMoi + "; tái tối ưu lộ trình còn lại.";
            }
            else if (pa == "BO")
            {
                if (string.IsNullOrEmpty(ddCu)) throw new ApiException("Vui lòng chọn Điểm đến cần bỏ qua!");
                stops.RemoveAll(s => string.Equals(S(s, "MaDDDV"), ddCu, StringComparison.OrdinalIgnoreCase));
                string tdFull = !string.IsNullOrEmpty(tdInput) ? tdInput.Replace('T', ' ') : null;
                kqOpt = TravelAlgorithms.PreviewOptimize(_db, draft, stops, out tongKm, out shapeLT, tdFull);
                kq = "Xóa điểm " + ddCu + "; tái tối ưu các điểm còn lại.";
            }
            else
            {
                string tdFull = !string.IsNullOrEmpty(tdInput) ? tdInput.Replace('T', ' ') : null;
                kqOpt = TravelAlgorithms.PreviewOptimize(_db, draft, stops, out tongKm, out shapeLT, tdFull);
                kq = "Cập nhật chặng & tái tối ưu.";
            }

            stops = TravelAlgorithms.EnrichDraftStops(_db, stops);
            TravelAlgorithms.RecalcDraftMetrics(draft, stops, out tongKm, out shapeLT);

            double ticketTotal = TravelAlgorithms.ComputeDraftTicketTotal(stops);
            double serviceTotal = TravelAlgorithms.ComputeDraftServiceTotal(stops);
            double totalCost = Math.Round(ticketTotal + serviceTotal, 0);
            int visitMins = TravelAlgorithms.ComputeDraftVisitMinutes(stops);
            return new Dictionary<string, object>
            {
                { "items", stops },
                { "stops", stops },
                { "QuangDuong", tongKm },
                { "quangDuong", tongKm },
                { "ShapeLT", shapeLT },
                { "shapeLT", shapeLT },
                { "TongTienVe", ticketTotal },
                { "tongTienVe", ticketTotal },
                { "TongTienDVDK", serviceTotal },
                { "tongTienDVDK", serviceTotal },
                { "TongChiPhi", totalCost },
                { "tongChiPhi", totalCost },
                { "TongThoiGianThamQuan", visitMins },
                { "message", "Đã xử lý sự cố trên màn hình (chưa lưu — bấm Lưu để lưu)!\n• Kết quả: " + kq + (!string.IsNullOrEmpty(kqOpt) ? "\n\n" + kqOpt : "") }
            };
        }

        private static void AppendRoutedLeg(
            List<Dictionary<string, object>> segments,
            List<Dictionary<string, object>> directions,
            ref int legIdx,
            int dayNo,
            string dayColor,
            bool isReturn,
            bool isUnscheduled,
            string fromName,
            string toName,
            double lat1, double lng1,
            double lat2, double lng2)
        {
            legIdx++;
            var route = NhaTrangRoadGraph.RouteLeg(lat1, lng1, lat2, lng2);
            string label = fromName + " → " + toName;

            if (route.SubLegs != null)
            {
                foreach (var sub in route.SubLegs)
                {
                    if (sub.Points == null || sub.Points.Count == 0) continue;
                    string segMode = isReturn ? "return" : sub.Mode;
                    bool dashed = isReturn || isUnscheduled || sub.Mode == "sea" || sub.Mode == "cable";
                    string segColor = (sub.Mode == "sea") ? "#0284C7" : ((sub.Mode == "cable") ? "#7C3AED" : dayColor);
                    segments.Add(new Dictionary<string, object>
                    {
                        { "from", sub.Points[0] },
                        { "to", sub.Points[sub.Points.Count - 1] },
                        { "points", sub.Points },
                        { "mode", segMode },
                        { "dashed", dashed },
                        { "color", segColor },
                        { "label", label },
                        { "streetSummary", sub.StreetSummary ?? "" },
                        { "distKm", sub.DistKm },
                        { "mins", sub.Minutes },
                        { "steps", sub.Steps ?? new List<string>() }
                    });
                }
            }

            directions.Add(new Dictionary<string, object>
            {
                { "legNo", legIdx },
                { "dayNo", dayNo },
                { "isReturn", isReturn },
                { "fromTitle", fromName },
                { "toTitle", toName },
                { "distKm", route.TotalKm },
                { "mins", route.TotalMinutes },
                { "streetSummary", route.StreetSummary ?? "" },
                { "steps", route.Steps ?? new List<string>() },
                { "points", route.AllPoints ?? new List<double[]>() }
            });
        }

        public object PreviewMapData(Dictionary<string, object> body)
        {
            var draft = ExtractPreviewDraft(body);
            var stops = TravelAlgorithms.EnrichDraftStops(_db, ExtractPreviewStops(body, draft));
            double tongKm; string shapeLT;
            TravelAlgorithms.RecalcDraftMetrics(draft, stops, out tongKm, out shapeLT);

            double hLat = TravelAlgorithms.StartLat;
            double hLng = TravelAlgorithms.StartLng;
            string maLT = SDef(draft, "MaLT", "Bản nháp chưa lưu");
            string noiO = "Trung tâm TP. Nha Trang — Dokkaebi Travel";
            string maKH = S(draft, "MaKH");
            string tenKhach = "";
            if (!string.IsNullOrEmpty(maKH))
            {
                var kh = _db.QueryOne("SELECT HoKH || ' ' || TenKH AS HoTen FROM KhachHang WHERE MaKH=?", maKH);
                if (kh != null) tenKhach = Convert.ToString(kh["HoTen"]);
            }

            var pins = new List<Dictionary<string, object>>();
            var segments = new List<Dictionary<string, object>>();
            var directions = new List<Dictionary<string, object>>();
            string title = "Xem trước lộ trình [" + maLT + "]" + (!string.IsNullOrEmpty(tenKhach) ? " — " + tenKhach : "");

            pins.Add(new Dictionary<string, object>
            {
                { "num", "XP" }, { "kind", "DRAFT_HOME" }, { "id", maLT }, { "title", noiO },
                { "sub", "Điểm xuất phát (08:00)" },
                { "detail", "Lịch trình: " + maLT + " (Chưa lưu)\nKhách hàng: " + (string.IsNullOrEmpty(tenKhach) ? "(Chưa chọn)" : tenKhach) + "\nQuãng đường: " + tongKm + " km" },
                { "lat", hLat }, { "lng", hLng }, { "color", "#2E8B57" }
            });

            var active = stops
                .OrderBy(s => TravelAlgorithms.IntVal(s.ContainsKey("ThuTu") ? s["ThuTu"] : 999, 999))
                .ThenBy(s => S(s, "NgayThamQuan"))
                .ThenBy(s => S(s, "GioDen"))
                .ToList();

            double la = hLat, ln = hLng;
            string prevNg = null;
            string prevName = noiO;
            int dayNo = 1;
            string[] dayColors = new string[] { "#F28C28", "#2E75B6", "#2E8B57", "#8E44AD", "#C0392B" };
            int idx = 0;
            int legIdx = 0;

            foreach (var s in active)
            {
                idx++;
                string ng = S(s, "NgayThamQuan");
                if (prevNg != null && !string.IsNullOrEmpty(ng) && prevNg != ng)
                {
                    string retCol = dayColors[(dayNo - 1) % dayColors.Length];
                    AppendRoutedLeg(segments, directions, ref legIdx, dayNo, retCol, true, false, prevName, noiO, la, ln, hLat, hLng);
                    la = hLat; ln = hLng;
                    prevName = noiO;
                    dayNo++;
                }
                double pLat = TravelAlgorithms.Dbl(s.ContainsKey("ViDo") ? s["ViDo"] : hLat, hLat);
                double pLng = TravelAlgorithms.Dbl(s.ContainsKey("KinhDo") ? s["KinhDo"] : hLng, hLng);
                string col = dayColors[(dayNo - 1) % dayColors.Length];
                string stopName = SDef(s, "TenDDDV", S(s, "MaDDDV"));
                bool isUnscheduled = string.IsNullOrEmpty(ng);
                AppendRoutedLeg(segments, directions, ref legIdx, dayNo, col, false, isUnscheduled, prevName, stopName, la, ln, pLat, pLng);

                pins.Add(new Dictionary<string, object>
                {
                    { "num", idx.ToString() }, { "kind", "DD" }, { "id", s["MaDDDV"] },
                    { "title", s["TenDDDV"] },
                    { "sub", "Ngày " + dayNo + " • " + S(s, "GioDen") + "-" + S(s, "GioDi") + " • " + S(s, "TenXP") },
                    { "detail", "Chặng #" + idx + " (" + S(s, "MaDDDV") + ")\nNgày: " + TravelAlgorithms.FmtDateVn(ng) + " (" + S(s, "GioDen") + "–" + S(s, "GioDi") + ")\nLoại: " + S(s, "TenLoaiDDDV") + "\nKhoảng cách: " + SDef(s, "KhoangCach", "0") + " km" },
                    { "lat", pLat }, { "lng", pLng }, { "color", col }
                });
                la = pLat; ln = pLng; prevName = stopName;
                if (!string.IsNullOrEmpty(ng)) prevNg = ng;
            }
            if (active.Count > 0)
            {
                string retCol = dayColors[(dayNo - 1) % dayColors.Length];
                AppendRoutedLeg(segments, directions, ref legIdx, dayNo, retCol, true, false, prevName, noiO, la, ln, hLat, hLng);
            }

            return new Dictionary<string, object>
            {
                { "title", title },
                { "center", new double[] { hLat, hLng } },
                { "pins", pins },
                { "segments", segments },
                { "directions", directions }
            };
        }

        // ------------------------------------------------------------------
        // GIS MAP DATA (WITH ROLE SECURITY 403 GATES)
        // ------------------------------------------------------------------
        public object GetMapData(string mode)
        {
            mode = string.IsNullOrEmpty(mode) ? "DD_ALL" : mode.Trim();
            var pins = new List<Dictionary<string, object>>();
            var segments = new List<Dictionary<string, object>>();
            var directions = new List<Dictionary<string, object>>();
            string title = "";
            double cLat = TravelAlgorithms.StartLat, cLng = TravelAlgorithms.StartLng;

            if (mode.StartsWith("KH:", StringComparison.OrdinalIgnoreCase))
            {
                if (!Session.IsLoggedIn || Session.IsGuest)
                    throw new ApiException("Vui lòng đăng nhập để xem bản đồ lịch trình khách hàng.", 403);

                string maKH = mode.Substring(3).Trim();
                if (Session.IsKH)
                {
                    if (string.IsNullOrEmpty(maKH))
                        maKH = Session.MaKH;
                    else if (!string.Equals(maKH, Session.MaKH, StringComparison.OrdinalIgnoreCase))
                        throw new ApiException("Bạn chỉ có thể xem bản đồ lịch trình của chính mình.", 403);
                }
                if (string.IsNullOrEmpty(maKH))
                    throw new ApiException("Vui lòng chọn khách hàng cần xem bản đồ!");

                var kh = _db.QueryOne("SELECT MaKH, HoKH || ' ' || TenKH AS HoTen FROM KhachHang WHERE MaKH=?", maKH);
                if (kh == null)
                    throw new ApiException("Không tìm thấy khách hàng " + maKH, 404);
                string tenKH = Convert.ToString(kh["HoTen"] ?? maKH).Trim();

                var trips = _db.Query(
                    "SELECT MaLT, NgayBD, NgayKT, QuangDuong FROM LichTrinh WHERE MaKH=? ORDER BY NgayBD, MaLT", maKH);

                var stopRows = _db.Query(
                    "SELECT lt.MaLT, lt.NgayBD, lt.NgayKT, " +
                    "c.ThuTu, c.NgayThamQuan, c.GioDen, COALESCE(l.ThoiLuongThamQuan,60) AS ThoiLuongThamQuan, " +
                    "d.MaDDDV, d.TenDDDV, d.GioMo, d.GioDong, d.ShapeDDDV, " +
                    "l.TenLoaiDDDV, x.TenXP " +
                    "FROM ChiTietLichTrinh c " +
                    "INNER JOIN LichTrinh lt ON c.MaLT=lt.MaLT " +
                    "INNER JOIN DiemDenDichVu d ON c.MaDDDV=d.MaDDDV " +
                    "INNER JOIN LoaiDDDV l ON d.MaLoaiDDDV=l.MaLoaiDDDV " +
                    "INNER JOIN XaPhuong x ON d.MaXP=x.MaXP " +
                    "WHERE lt.MaKH=? " +
                    "ORDER BY lt.NgayBD, lt.MaLT, COALESCE(c.ThuTu, 999), COALESCE(c.NgayThamQuan,''), COALESCE(c.GioDen,''), d.MaDDDV",
                    maKH);

                foreach (var r in stopRows)
                {
                    EnrichDestinationRow(r);
                    r["TrangThaiStop"] = TravelAlgorithms.ComputeStopStatus(r["NgayThamQuan"], r["GioDen"]);
                }

                if (trips.Count == 0 || stopRows.Count == 0)
                {
                    return new Dictionary<string, object>
                    {
                        { "mode", "KH:" + maKH },
                        { "title", "Điểm đến lịch trình của " + tenKH + " (" + maKH + ") — Chưa có lịch trình hiệu lực" },
                        { "center", new double[] { cLat, cLng } },
                        { "pins", pins },
                        { "segments", segments },
                        { "directions", directions }
                    };
                }

                string[] tripColors = new string[] { "#1F4E79", "#F28C28", "#2E8B57", "#8E44AD", "#C0392B", "#16A085" };
                var tripColorMap = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
                for (int i = 0; i < trips.Count; i++)
                    tripColorMap[Convert.ToString(trips[i]["MaLT"])] = tripColors[i % tripColors.Length];

                var stopsByTrip = new Dictionary<string, List<Dictionary<string, object>>>(StringComparer.OrdinalIgnoreCase);
                foreach (var r in stopRows)
                {
                    string ltId = Convert.ToString(r["MaLT"]);
                    if (!stopsByTrip.ContainsKey(ltId)) stopsByTrip[ltId] = new List<Dictionary<string, object>>();
                    stopsByTrip[ltId].Add(r);
                }

                int legIdx = 0;
                foreach (var tr in trips)
                {
                    string ltId = Convert.ToString(tr["MaLT"]);
                    if (!stopsByTrip.ContainsKey(ltId) || stopsByTrip[ltId].Count == 0) continue;
                    double hLat = TravelAlgorithms.StartLat, hLng = TravelAlgorithms.StartLng;
                    string homeLabel = ltId + ": Trung tâm TP. Nha Trang";
                    string col = tripColorMap[ltId];
                    double la = hLat, ln = hLng;
                    string prevNg = null;
                    string prevName = homeLabel;
                    int dayNo = 1;

                    foreach (var s in stopsByTrip[ltId])
                    {
                        string ng = Convert.ToString(s["NgayThamQuan"] ?? "");
                        if (prevNg != null && !string.IsNullOrEmpty(ng) && prevNg != ng)
                        {
                            AppendRoutedLeg(segments, directions, ref legIdx, dayNo, col, true, false, prevName, homeLabel, la, ln, hLat, hLng);
                            la = hLat; ln = hLng; prevName = homeLabel; dayNo++;
                        }
                        double pLat = TravelAlgorithms.Dbl(s["ViDo"], hLat);
                        double pLng = TravelAlgorithms.Dbl(s["KinhDo"], hLng);
                        string stopTitle = ltId + ": " + Convert.ToString(s["TenDDDV"] ?? s["MaDDDV"]);
                        bool isUnscheduled = string.IsNullOrEmpty(ng);
                        AppendRoutedLeg(segments, directions, ref legIdx, dayNo, col, false, isUnscheduled, prevName, stopTitle, la, ln, pLat, pLng);
                        la = pLat; ln = pLng; prevName = stopTitle;
                        if (!string.IsNullOrEmpty(ng)) prevNg = ng;
                    }
                    AppendRoutedLeg(segments, directions, ref legIdx, dayNo, col, true, false, prevName, homeLabel, la, ln, hLat, hLng);
                }

                var ddOrder = new List<string>();
                var ddInfo = new Dictionary<string, Dictionary<string, object>>(StringComparer.OrdinalIgnoreCase);
                var ddVisits = new Dictionary<string, List<Dictionary<string, object>>>(StringComparer.OrdinalIgnoreCase);
                foreach (var r in stopRows)
                {
                    string maDD = Convert.ToString(r["MaDDDV"]);
                    if (!ddInfo.ContainsKey(maDD))
                    {
                        ddOrder.Add(maDD);
                        ddInfo[maDD] = r;
                        ddVisits[maDD] = new List<Dictionary<string, object>>();
                    }
                    ddVisits[maDD].Add(r);
                }

                int idx = 0;
                double sumLat = 0, sumLng = 0;
                foreach (string maDD in ddOrder)
                {
                    idx++;
                    var info = ddInfo[maDD];
                    var visits = ddVisits[maDD];
                    double pLat = TravelAlgorithms.Dbl(info["ViDo"], TravelAlgorithms.StartLat);
                    double pLng = TravelAlgorithms.Dbl(info["KinhDo"], TravelAlgorithms.StartLng);
                    sumLat += pLat; sumLng += pLng;

                    var ltCodes = visits.Select(v => Convert.ToString(v["MaLT"])).Distinct().ToList();
                    string firstLt = ltCodes[0];
                    string col = tripColorMap.ContainsKey(firstLt) ? tripColorMap[firstLt] : "#1F4E79";

                    var detailSb = new StringBuilder();
                    detailSb.AppendLine("Điểm đến: " + info["TenDDDV"] + " (" + maDD + ")");
                    detailSb.AppendLine("Loại hình: " + info["TenLoaiDDDV"] + " | Khu vực: " + info["TenXP"]);
                    detailSb.AppendLine("Giờ mở cửa: " + info["GioMo"] + "–" + info["GioDong"]);
                    detailSb.Append("Lịch trình ghé thăm (" + string.Join(", ", ltCodes) + "):");
                    foreach (var v in visits)
                    {
                        string ng = Convert.ToString(v["NgayThamQuan"] ?? "");
                        string gd = Convert.ToString(v["GioDen"] ?? "");
                        string gdi = !string.IsNullOrEmpty(gd)
                            ? TravelAlgorithms.FmtPhut(TravelAlgorithms.ToPhut(gd) + TravelAlgorithms.IntVal(v["ThoiLuongThamQuan"], 60))
                            : "";
                        string whenStr = !string.IsNullOrEmpty(ng)
                            ? TravelAlgorithms.FmtDateVn(ng) + (!string.IsNullOrEmpty(gd) ? " (" + gd + "–" + gdi + ")" : "")
                            : TravelAlgorithms.FmtDateVn(v["NgayBD"]) + "–" + TravelAlgorithms.FmtDateVn(v["NgayKT"]) + " (Chưa xếp giờ)";
                        detailSb.Append("\n  • " + v["MaLT"] + ": " + whenStr + " • " + v["TrangThaiStop"]);
                    }

                    pins.Add(new Dictionary<string, object>
                    {
                        { "num", idx.ToString() },
                        { "kind", "DD" },
                        { "id", maDD },
                        { "title", info["TenDDDV"] },
                        { "sub", string.Join(", ", ltCodes) + " • " + info["TenLoaiDDDV"] + " • " + info["TenXP"] },
                        { "detail", detailSb.ToString() },
                        { "lat", pLat },
                        { "lng", pLng },
                        { "color", col }
                    });
                }

                cLat = sumLat / ddOrder.Count;
                cLng = sumLng / ddOrder.Count;
                title = "Điểm đến lịch trình của " + tenKH + " (" + maKH + ") — " + stopsByTrip.Count + " lịch trình";
                mode = "KH:" + maKH;
            }
            else if (mode.StartsWith("LT:", StringComparison.OrdinalIgnoreCase))
            {
                if (!Session.IsLoggedIn || Session.IsGuest)
                    throw new ApiException("Vui lòng đăng nhập để xem bản đồ lộ trình.", 403);

                string maLT = mode.Substring(3).Trim();
                if (string.IsNullOrEmpty(maLT))
                    throw new ApiException("Vui lòng chọn lịch trình cần xem bản đồ!");
                var lt = _db.QueryOne(
                    "SELECT lt.MaLT, lt.MaNV, lt.MaKH, lt.NgayBD, lt.NgayKT, lt.QuangDuong, lt.ShapeLT, " +
                    "k.HoKH || ' ' || k.TenKH AS TenKH " +
                    "FROM LichTrinh lt INNER JOIN KhachHang k ON lt.MaKH=k.MaKH WHERE lt.MaLT=?", maLT);
                if (lt == null) throw new ApiException("Không tìm thấy lịch trình " + maLT, 404);
                if (Session.IsKH && !string.Equals(Convert.ToString(lt["MaKH"] ?? ""), Session.MaKH, StringComparison.OrdinalIgnoreCase))
                    throw new ApiException("Bạn chỉ có thể xem bản đồ lộ trình của chính mình.", 403);

                double hLat = TravelAlgorithms.StartLat;
                double hLng = TravelAlgorithms.StartLng;
                string noiO = "Trung tâm TP. Nha Trang — Dokkaebi Travel";
                cLat = hLat; cLng = hLng;
                title = "Lộ trình " + maLT + " (" + lt["TenKH"] + ")";

                double qdKm = TravelAlgorithms.Dbl(lt["QuangDuong"], 0.0);
                pins.Add(new Dictionary<string, object>
                {
                    { "num", "XP" }, { "kind", "HOME" }, { "id", maLT }, { "title", noiO },
                    { "sub", "Điểm xuất phát (08:00)" },
                    { "detail", "Lịch trình: " + maLT + "\nKhách hàng: " + lt["TenKH"] + "\nQuãng đường: " + qdKm + " km" },
                    { "lat", hLat }, { "lng", hLng }, { "color", "#2E8B57" }
                });

                var stops = _db.Query(
                    "SELECT c.ThuTu, c.NgayThamQuan, c.GioDen, COALESCE(l.ThoiLuongThamQuan,60) AS ThoiLuongThamQuan, " +
                    "d.MaDDDV, d.TenDDDV, d.ShapeDDDV, l.TenLoaiDDDV, x.TenXP " +
                    "FROM ChiTietLichTrinh c INNER JOIN DiemDenDichVu d ON c.MaDDDV=d.MaDDDV " +
                    "INNER JOIN LoaiDDDV l ON d.MaLoaiDDDV=l.MaLoaiDDDV INNER JOIN XaPhuong x ON d.MaXP=x.MaXP " +
                    "WHERE c.MaLT=? " +
                    "ORDER BY COALESCE(c.ThuTu,999), c.NgayThamQuan, c.GioDen", maLT);

                double la = hLat, ln = hLng;
                string prevNg = null;
                string prevName = noiO;
                int dayNo = 1;
                string[] dayColors = new string[] { "#F28C28", "#2E75B6", "#2E8B57", "#8E44AD", "#C0392B" };
                int idx = 0;
                int legIdx = 0;

                foreach (var s in stops)
                {
                    EnrichDestinationRow(s);
                    idx++;
                    string ng = Convert.ToString(s["NgayThamQuan"] ?? "");
                    if (prevNg != null && !string.IsNullOrEmpty(ng) && prevNg != ng)
                    {
                        string retCol = dayColors[(dayNo - 1) % dayColors.Length];
                        AppendRoutedLeg(segments, directions, ref legIdx, dayNo, retCol, true, false, prevName, noiO, la, ln, hLat, hLng);
                        la = hLat; ln = hLng; prevName = noiO; dayNo++;
                    }
                    double pLat = TravelAlgorithms.Dbl(s["ViDo"], hLat);
                    double pLng = TravelAlgorithms.Dbl(s["KinhDo"], hLng);
                    string col = dayColors[(dayNo - 1) % dayColors.Length];
                    string stopName = Convert.ToString(s["TenDDDV"] ?? s["MaDDDV"] ?? "");
                    bool isUnscheduled = string.IsNullOrEmpty(ng);
                    double legKm = TravelAlgorithms.KcDuong(la, ln, pLat, pLng);
                    AppendRoutedLeg(segments, directions, ref legIdx, dayNo, col, false, isUnscheduled, prevName, stopName, la, ln, pLat, pLng);

                    string gd = Convert.ToString(s["GioDen"] ?? "");
                    string gdi = !string.IsNullOrEmpty(gd)
                        ? TravelAlgorithms.FmtPhut(TravelAlgorithms.ToPhut(gd) + TravelAlgorithms.IntVal(s["ThoiLuongThamQuan"], 60))
                        : "";

                    pins.Add(new Dictionary<string, object>
                    {
                        { "num", idx.ToString() }, { "kind", "DD" }, { "id", s["MaDDDV"] },
                        { "title", s["TenDDDV"] },
                        { "sub", "Ngày " + dayNo + " • " + gd + (string.IsNullOrEmpty(gdi) ? "" : "-" + gdi) + " • " + s["TenXP"] },
                        { "detail", "Chặng #" + idx + " (" + s["MaDDDV"] + ")\nNgày: " + TravelAlgorithms.FmtDateVn(ng) + " (" + gd + "–" + gdi + ")\nLoại: " + s["TenLoaiDDDV"] + "\nKhoảng cách chặng: " + legKm + " km" },
                        { "lat", pLat }, { "lng", pLng }, { "color", col }
                    });
                    la = pLat; ln = pLng; prevName = stopName;
                    if (!string.IsNullOrEmpty(ng)) prevNg = ng;
                }
                if (stops.Count > 0)
                {
                    string retCol = dayColors[(dayNo - 1) % dayColors.Length];
                    AppendRoutedLeg(segments, directions, ref legIdx, dayNo, retCol, true, false, prevName, noiO, la, ln, hLat, hLng);
                }
            }
            else if (string.Equals(mode, "DV_ALL", StringComparison.OrdinalIgnoreCase))
            {
                RequireAdmin("Chế độ bản đồ đối tác dịch vụ đi kèm chỉ dành cho Quản trị viên.");
                title = "Bản đồ các đối tác Dịch vụ đi kèm Nha Trang";
                int idx = 0;
                foreach (var r in _db.Query(
                    "SELECT dv.MaDVDK, dv.TenDVDK, dv.ShapeDVDK, l.TenLoaiDVDK, l.ChiPhi, x.TenXP " +
                    "FROM (DVDiKem dv INNER JOIN LoaiDVDK l ON dv.MaLoaiDVDK=l.MaLoaiDVDK) INNER JOIN XaPhuong x ON dv.MaXP=x.MaXP ORDER BY dv.MaDVDK"))
                {
                    EnrichPartnerRow(r);
                    idx++;
                    pins.Add(new Dictionary<string, object>
                    {
                        { "num", idx.ToString() }, { "kind", "DV" }, { "id", r["MaDVDK"] },
                        { "title", r["TenDVDK"] },
                        { "sub", r["TenLoaiDVDK"] + " • " + r["TenXP"] },
                        { "detail", "Mã DV: " + r["MaDVDK"] + "\nLoại: " + r["TenLoaiDVDK"] + "\nKhu vực: " + r["TenXP"] + "\nChi phí: " + TravelAlgorithms.FmtMoney(TravelAlgorithms.Dbl(r["ChiPhi"])) + "\nWKT: " + r["ShapeDVDK"] },
                        { "lat", TravelAlgorithms.Dbl(r["ViDo"], cLat) }, { "lng", TravelAlgorithms.Dbl(r["KinhDo"], cLng) },
                        { "color", "#2E75B6" }
                    });
                }
            }
            else if (string.Equals(mode, "XP_ALL", StringComparison.OrdinalIgnoreCase))
            {
                RequireAdmin("Chế độ bản đồ 11 Xã / Phường chỉ dành cho Quản trị viên.");
                title = "Bản đồ 11 Xã / Phường TP. Nha Trang";
                int idx = 0;
                foreach (var r in _db.Query("SELECT MaXP, TenXP, ShapeXP FROM XaPhuong ORDER BY MaXP"))
                {
                    EnrichWardRow(r);
                    idx++;
                    pins.Add(new Dictionary<string, object>
                    {
                        { "num", idx.ToString() }, { "kind", "XP" }, { "id", r["MaXP"] },
                        { "title", r["TenXP"] },
                        { "sub", r["MaXP"] + " • " + r["areaKm2"] + " km²" },
                        { "detail", "Mã Xã/Phường: " + r["MaXP"] + "\nTên: " + r["TenXP"] + "\nDiện tích: " + r["areaKm2"] + " km²\nChu vi: " + r["perimeterKm"] + " km" },
                        { "lat", TravelAlgorithms.Dbl(r["ViDo"], cLat) }, { "lng", TravelAlgorithms.Dbl(r["KinhDo"], cLng) },
                        { "color", "#2E8B57" }
                    });
                }
            }
            else
            {
                title = "Bản đồ điểm đến dịch vụ TP. Nha Trang";
                int idx = 0;
                foreach (var r in _db.Query(
                    "SELECT d.MaDDDV, d.TenDDDV, d.GioMo, d.GioDong, d.ShapeDDDV, COALESCE(d.GiaVe,0) AS GiaVe, l.TenLoaiDDDV, l.ThoiLuongThamQuan, x.TenXP " +
                    "FROM (DiemDenDichVu d INNER JOIN LoaiDDDV l ON d.MaLoaiDDDV=l.MaLoaiDDDV) INNER JOIN XaPhuong x ON d.MaXP=x.MaXP ORDER BY d.MaDDDV"))
                {
                    EnrichDestinationRow(r);
                    idx++;
                    pins.Add(new Dictionary<string, object>
                    {
                        { "num", idx.ToString() }, { "kind", "DD" }, { "id", r["MaDDDV"] },
                        { "title", r["TenDDDV"] },
                        { "sub", r["TenLoaiDDDV"] + " • " + r["GioMo"] + "-" + r["GioDong"] + " • " + TravelAlgorithms.FmtMoney(TravelAlgorithms.Dbl(r["GiaVe"], 0)) },
                        { "detail", "Mã: " + r["MaDDDV"] + "\nLoại: " + r["TenLoaiDDDV"] + "\nKhu vực: " + r["TenXP"] + "\nGiờ mở cửa: " + r["GioMo"] + "–" + r["GioDong"] + "\nThời lượng TB: " + r["ThoiLuongThamQuan"] + " phút\nGiá vé: " + TravelAlgorithms.FmtMoney(TravelAlgorithms.Dbl(r["GiaVe"], 0)) + "\nWKT: " + r["ShapeDDDV"] },
                        { "lat", TravelAlgorithms.Dbl(r["ViDo"], cLat) }, { "lng", TravelAlgorithms.Dbl(r["KinhDo"], cLng) },
                        { "color", "#1F4E79" }
                    });
                }
            }

            return new Dictionary<string, object>
            {
                { "mode", mode },
                { "title", title },
                { "center", new double[] { cLat, cLng } },
                { "pins", pins },
                { "segments", segments },
                { "directions", directions }
            };
        }

        // ------------------------------------------------------------------
        // REAL GIS SPATIAL ENGINE & EXPORT
        // ------------------------------------------------------------------
        public object GetGisLayers()
        {
            return GisEngine.GetGisLayers(_db, Session);
        }

        public object GetGisWards()
        {
            return GisEngine.GetGisWards(_db, Session);
        }

        public object GisBuffer(double lat, double lng, double radiusKm, bool includeDv)
        {
            return GisEngine.BufferQuery(_db, Session, lat, lng, radiusKm, includeDv);
        }

        public object GisWard(string maXP)
        {
            return GisEngine.WardSpatialQuery(_db, Session, maXP);
        }

        public object GisLocate(double lat, double lng)
        {
            return GisEngine.LocateCoordinate(_db, lat, lng);
        }

        public object GisMeasure(List<double[]> points)
        {
            return GisEngine.MeasurePath(points);
        }

        public Dictionary<string, object> GisExport(string format, string mode)
        {
            return GisEngine.BuildExportPayload(_db, this, Session, format, mode);
        }

        // ------------------------------------------------------------------
        // 6 STATISTICS INDICATORS (TK01 – TK06) & REPORTS
        // ------------------------------------------------------------------
        public Dictionary<string, object> GetStats(string code, string tu, string den, string nam)
        {
            RequireStaffOrAdmin();
            code = string.IsNullOrWhiteSpace(code) ? "TK01" : code.Trim().ToUpperInvariant();
            tu = (tu ?? "").Trim();
            den = (den ?? "").Trim();
            nam = (nam ?? "").Trim();

            string title = "";
            string[] cols = new string[0];
            List<Dictionary<string, object>> raw = new List<Dictionary<string, object>>();

            if (code == "TK01")
            {
                title = "TK01 — Điểm đến dịch vụ theo Loại điểm đến & Xã/Phường";
                cols = new string[] { "Mã loại", "Loại điểm đến", "Xã / Phường", "Số điểm đến", "Thời lượng TB (phút)", "Giá vé TB (đ)" };
                raw = _db.Query(
                    "SELECT l.MaLoaiDDDV AS [Mã loại], l.TenLoaiDDDV AS [Loại điểm đến], x.TenXP AS [Xã / Phường], " +
                    "COUNT(d.MaDDDV) AS [Số điểm đến], ROUND(AVG(l.ThoiLuongThamQuan), 0) AS [Thời lượng TB (phút)], " +
                    "ROUND(AVG(COALESCE(d.GiaVe, 0)), 0) AS [Giá vé TB (đ)] " +
                    "FROM DiemDenDichVu d " +
                    "INNER JOIN LoaiDDDV l ON d.MaLoaiDDDV=l.MaLoaiDDDV " +
                    "INNER JOIN XaPhuong x ON d.MaXP=x.MaXP " +
                    "GROUP BY l.MaLoaiDDDV, l.TenLoaiDDDV, x.TenXP " +
                    "ORDER BY [Số điểm đến] DESC, l.TenLoaiDDDV, x.TenXP");
            }
            else if (code == "TK02")
            {
                title = "TK02 — Đối tác dịch vụ đi kèm theo Loại dịch vụ & Xã/Phường";
                cols = new string[] { "Mã loại DV", "Loại dịch vụ đi kèm", "Xã / Phường", "Số đối tác", "Đơn giá TB (đ)" };
                raw = _db.Query(
                    "SELECT l.MaLoaiDVDK AS [Mã loại DV], l.TenLoaiDVDK AS [Loại dịch vụ đi kèm], x.TenXP AS [Xã / Phường], " +
                    "COUNT(dv.MaDVDK) AS [Số đối tác], ROUND(AVG(l.ChiPhi), 0) AS [Đơn giá TB (đ)] " +
                    "FROM DVDiKem dv " +
                    "INNER JOIN LoaiDVDK l ON dv.MaLoaiDVDK=l.MaLoaiDVDK " +
                    "INNER JOIN XaPhuong x ON dv.MaXP=x.MaXP " +
                    "GROUP BY l.MaLoaiDVDK, l.TenLoaiDVDK, x.TenXP " +
                    "ORDER BY [Số đối tác] DESC, l.TenLoaiDVDK, x.TenXP");
            }
            else if (code == "TK03")
            {
                title = "TK03 — Lượt lập Lịch trình & Tổng quãng đường theo Nhân viên / Thời gian";
                cols = new string[] { "Tháng", "Mã NV", "Nhân viên phụ trách", "Số lịch trình", "Tổng quãng đường (km)", "Quãng đường TB (km)" };
                var sb = new StringBuilder(
                    "SELECT substr(lt.NgayBD, 1, 7) AS [Tháng], nv.MaNV AS [Mã NV], " +
                    "nv.HoNV || ' ' || nv.TenNV AS [Nhân viên phụ trách], " +
                    "COUNT(lt.MaLT) AS [Số lịch trình], " +
                    "ROUND(SUM(COALESCE(lt.QuangDuong, 0)), 2) AS [Tổng quãng đường (km)], " +
                    "ROUND(AVG(COALESCE(lt.QuangDuong, 0)), 2) AS [Quãng đường TB (km)] " +
                    "FROM LichTrinh lt INNER JOIN NhanVien nv ON lt.MaNV=nv.MaNV WHERE 1=1 ");
                var prms = new List<object>();
                if (!string.IsNullOrEmpty(tu)) { sb.Append("AND lt.NgayBD>=? "); prms.Add(tu); }
                if (!string.IsNullOrEmpty(den)) { sb.Append("AND lt.NgayBD<=? "); prms.Add(den); }
                if (!string.IsNullOrEmpty(nam)) { sb.Append("AND strftime('%Y', lt.NgayBD)=? "); prms.Add(nam); }
                sb.Append("GROUP BY substr(lt.NgayBD, 1, 7), nv.MaNV, nv.HoNV, nv.TenNV ORDER BY [Tháng] DESC, [Số lịch trình] DESC, nv.MaNV");
                raw = _db.Query(sb.ToString(), prms.ToArray());
            }
            else if (code == "TK04")
            {
                title = "TK04 — Tần suất ghé thăm Điểm đến & Tổng số vé";
                cols = new string[] { "Mã điểm", "Tên điểm đến", "Loại điểm đến", "Tổng lượt ghé", "Tổng vé", "Đã tham quan", "Chưa đi", "Chờ tối ưu" };
                var sb = new StringBuilder(
                    "SELECT d.MaDDDV AS [Mã điểm], d.TenDDDV AS [Tên điểm đến], l.TenLoaiDDDV AS [Loại điểm đến], " +
                    "COUNT(c.MaLT) AS [Tổng lượt ghé], " +
                    "COALESCE(SUM(COALESCE(c.SoLuongVeDDDV, 1)), 0) AS [Tổng vé], " +
                    "SUM(CASE WHEN c.GioDen IS NOT NULL AND TRIM(c.GioDen)<>'' AND c.NgayThamQuan IS NOT NULL AND c.NgayThamQuan < date('now','+7 hours') THEN 1 ELSE 0 END) AS [Đã tham quan], " +
                    "SUM(CASE WHEN c.GioDen IS NOT NULL AND TRIM(c.GioDen)<>'' AND (c.NgayThamQuan IS NULL OR c.NgayThamQuan >= date('now','+7 hours')) THEN 1 ELSE 0 END) AS [Chưa đi], " +
                    "SUM(CASE WHEN c.GioDen IS NULL OR TRIM(c.GioDen)='' THEN 1 ELSE 0 END) AS [Chờ tối ưu] " +
                    "FROM ChiTietLichTrinh c " +
                    "INNER JOIN LichTrinh lt ON c.MaLT=lt.MaLT " +
                    "INNER JOIN DiemDenDichVu d ON c.MaDDDV=d.MaDDDV " +
                    "INNER JOIN LoaiDDDV l ON d.MaLoaiDDDV=l.MaLoaiDDDV WHERE 1=1 ");
                var prms = new List<object>();
                if (!string.IsNullOrEmpty(tu)) { sb.Append("AND COALESCE(c.NgayThamQuan, lt.NgayBD)>=? "); prms.Add(tu); }
                if (!string.IsNullOrEmpty(den)) { sb.Append("AND COALESCE(c.NgayThamQuan, lt.NgayBD)<=? "); prms.Add(den); }
                if (!string.IsNullOrEmpty(nam)) { sb.Append("AND strftime('%Y', COALESCE(c.NgayThamQuan, lt.NgayBD))=? "); prms.Add(nam); }
                sb.Append("GROUP BY d.MaDDDV, d.TenDDDV, l.TenLoaiDDDV ORDER BY [Tổng lượt ghé] DESC, [Tổng vé] DESC, d.MaDDDV");
                raw = _db.Query(sb.ToString(), prms.ToArray());
            }
            else if (code == "TK05")
            {
                title = "TK05 — Cơ cấu Khách hàng theo Hạng thành viên & Giới tính";
                cols = new string[] { "Mã hạng", "Hạng thành viên", "Giới tính", "Số khách hàng", "Số lịch trình đã lập" };
                raw = _db.Query(
                    "SELECT l.MaLoaiKH AS [Mã hạng], l.TenLoaiKH AS [Hạng thành viên], k.GioiTinh AS [Giới tính], " +
                    "COUNT(DISTINCT k.MaKH) AS [Số khách hàng], COUNT(lt.MaLT) AS [Số lịch trình đã lập] " +
                    "FROM KhachHang k " +
                    "INNER JOIN LoaiKH l ON k.MaLoaiKH=l.MaLoaiKH " +
                    "LEFT JOIN LichTrinh lt ON lt.MaKH=k.MaKH " +
                    "GROUP BY l.MaLoaiKH, l.TenLoaiKH, k.GioiTinh " +
                    "ORDER BY l.MaLoaiKH, k.GioiTinh");
            }
            else if (code == "TK06")
            {
                title = "TK06 — Doanh thu dự kiến Vé tham quan & DV đi kèm theo Loại điểm đến";
                cols = new string[] { "Mã loại", "Loại điểm đến", "Số lượt tham quan", "Tổng vé", "Doanh thu vé dự kiến (đ)", "Doanh thu DV đi kèm (đ)", "Tổng doanh thu dự kiến (đ)" };
                var sb = new StringBuilder(
                    "SELECT l.MaLoaiDDDV AS [Mã loại], l.TenLoaiDDDV AS [Loại điểm đến], " +
                    "COUNT(c.MaDDDV) AS [Số lượt tham quan], " +
                    "COALESCE(SUM(COALESCE(c.SoLuongVeDDDV, 1)), 0) AS [Tổng vé], " +
                    "ROUND(COALESCE(SUM(COALESCE(c.SoLuongVeDDDV, 1) * COALESCE(d.GiaVe, 0)), 0), 0) AS [Doanh thu vé dự kiến (đ)], " +
                    "ROUND(COALESCE(SUM(COALESCE(dvagg.DvRev, 0)), 0), 0) AS [Doanh thu DV đi kèm (đ)], " +
                    "ROUND(COALESCE(SUM(COALESCE(c.SoLuongVeDDDV, 1) * COALESCE(d.GiaVe, 0) + COALESCE(dvagg.DvRev, 0)), 0), 0) AS [Tổng doanh thu dự kiến (đ)] " +
                    "FROM ChiTietLichTrinh c " +
                    "INNER JOIN LichTrinh lt ON c.MaLT=lt.MaLT " +
                    "INNER JOIN DiemDenDichVu d ON c.MaDDDV=d.MaDDDV " +
                    "INNER JOIN LoaiDDDV l ON d.MaLoaiDDDV=l.MaLoaiDDDV " +
                    "LEFT JOIN (SELECT s.MaLT, s.MaDDDV, SUM(COALESCE(s.SoLuongDVDK, 0) * COALESCE(ldv.ChiPhi, 0)) AS DvRev " +
                    "  FROM sys_ChiTietDVDK s INNER JOIN DVDiKem dv ON s.MaDVDK=dv.MaDVDK INNER JOIN LoaiDVDK ldv ON dv.MaLoaiDVDK=ldv.MaLoaiDVDK " +
                    "  GROUP BY s.MaLT, s.MaDDDV) dvagg ON dvagg.MaLT=c.MaLT AND dvagg.MaDDDV=c.MaDDDV " +
                    "WHERE 1=1 ");
                var prms = new List<object>();
                if (!string.IsNullOrEmpty(tu)) { sb.Append("AND COALESCE(c.NgayThamQuan, lt.NgayBD)>=? "); prms.Add(tu); }
                if (!string.IsNullOrEmpty(den)) { sb.Append("AND COALESCE(c.NgayThamQuan, lt.NgayBD)<=? "); prms.Add(den); }
                if (!string.IsNullOrEmpty(nam)) { sb.Append("AND strftime('%Y', COALESCE(c.NgayThamQuan, lt.NgayBD))=? "); prms.Add(nam); }
                sb.Append("GROUP BY l.MaLoaiDDDV, l.TenLoaiDDDV ORDER BY [Tổng doanh thu dự kiến (đ)] DESC, [Số lượt tham quan] DESC");
                raw = _db.Query(sb.ToString(), prms.ToArray());
            }
            else
            {
                throw new ApiException("Mã chỉ tiêu thống kê không hợp lệ (hỗ trợ TK01 – TK06): " + code, 400);
            }

            return new Dictionary<string, object>
            {
                { "code", code },
                { "title", title },
                { "columns", cols },
                { "rows", raw },
                { "rowCount", raw.Count }
            };
        }

        public string ExportStatsCsv(string code, string tu, string den, string nam)
        {
            var stats = GetStats(code, tu, den, nam);
            string[] cols = (string[])stats["columns"];
            var rows = (List<Dictionary<string, object>>)stats["rows"];

            StringBuilder sb = new StringBuilder();
            sb.AppendLine(string.Join(",", cols.Select(c => "\"" + c.Replace("\"", "\"\"") + "\"")));
            foreach (var r in rows)
            {
                sb.AppendLine(string.Join(",", cols.Select(c =>
                {
                    string v = r.ContainsKey(c) && r[c] != null ? Convert.ToString(r[c]) : "";
                    return "\"" + v.Replace("\"", "\"\"") + "\"";
                })));
            }
            return sb.ToString();
        }

        public object GetReportData(string type, string id, string code, string tu, string den, string nam)
        {
            if (type == "itinerary")
            {
                var detail = (Dictionary<string, object>)GetItineraryDetail(id);
                detail["reportType"] = "itinerary";
                return detail;
            }
            if (type == "cost_estimate" || type == "voucher")
            {
                if (Session.IsGuest || !Session.IsLoggedIn)
                    throw new ApiException("Vui lòng đăng nhập để xem phiếu dự toán chi phí.", 403);
                var detail = (Dictionary<string, object>)GetItineraryDetail(id);
                var sug = (Dictionary<string, object>)GetServiceSuggestions(id, "XP", "");
                detail["reportType"] = type;
                detail["suggestedServices"] = sug["suggestions"];
                detail["suggestions"] = sug["suggestions"];
                detail["suggestionPairs"] = sug["pairs"];
                return detail;
            }

            // Summary report
            var stats = GetStats(string.IsNullOrEmpty(code) ? "TK01" : code, tu, den, nam);
            var summaryTrips = _db.Query(
                "SELECT lt.MaLT, k.HoKH || ' ' || k.TenKH AS HoTenKH, k.HoKH || ' ' || k.TenKH AS TenKH, k.HoKH || ' ' || k.TenKH AS TenKhach, " +
                "nv.HoNV || ' ' || nv.TenNV AS HoTenNV, nv.HoNV || ' ' || nv.TenNV AS TenNV, lt.NgayBD, lt.NgayKT, lt.QuangDuong, " +
                "(SELECT COUNT(*) FROM ChiTietLichTrinh c WHERE c.MaLT=lt.MaLT) AS SoDiemDen, " +
                "(SELECT COALESCE(SUM(COALESCE(c.SoLuongVeDDDV,1)*COALESCE(d.GiaVe,0)),0) FROM ChiTietLichTrinh c INNER JOIN DiemDenDichVu d ON c.MaDDDV=d.MaDDDV WHERE c.MaLT=lt.MaLT) AS TongTienVe, " +
                "(SELECT COALESCE(SUM(COALESCE(s.SoLuongDVDK,0)*COALESCE(ldv.ChiPhi,0)),0) FROM sys_ChiTietDVDK s INNER JOIN DVDiKem dv ON s.MaDVDK=dv.MaDVDK INNER JOIN LoaiDVDK ldv ON dv.MaLoaiDVDK=ldv.MaLoaiDVDK WHERE s.MaLT=lt.MaLT) AS TongTienDVDK, " +
                "(SELECT COALESCE(SUM(COALESCE(ldd.ThoiLuongThamQuan,0)),0) FROM ChiTietLichTrinh c INNER JOIN DiemDenDichVu d ON c.MaDDDV=d.MaDDDV INNER JOIN LoaiDDDV ldd ON d.MaLoaiDDDV=ldd.MaLoaiDDDV WHERE c.MaLT=lt.MaLT) AS TongThoiGianThamQuan " +
                "FROM LichTrinh lt INNER JOIN KhachHang k ON lt.MaKH=k.MaKH INNER JOIN NhanVien nv ON lt.MaNV=nv.MaNV ORDER BY lt.NgayBD DESC, lt.MaLT DESC");
            foreach (var t in summaryTrips) EnrichItineraryRow(t);
            return new Dictionary<string, object>
            {
                { "reportType", "summary" },
                { "stats", stats },
                { "trips", summaryTrips }
            };
        }
    }
}
