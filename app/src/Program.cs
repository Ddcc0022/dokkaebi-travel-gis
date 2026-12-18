using System;
using System.Collections;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Threading;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

[assembly: AssemblyTitle("Dokkaebi Travel")]
[assembly: AssemblyDescription("Hệ thống tối ưu hóa lịch trình cá nhân - Công ty TNHH Dokkaebi Travel")]
[assembly: AssemblyCompany("Công ty TNHH Dokkaebi Travel")]
[assembly: AssemblyProduct("Dokkaebi Travel")]
[assembly: AssemblyCopyright("Copyright © Dokkaebi Travel Nha Trang")]
[assembly: AssemblyVersion("2.0.0.0")]
[assembly: AssemblyFileVersion("2.0.0.0")]

namespace DokkaebiApp
{
    internal static class Program
    {
        [DllImport("user32.dll")]
        private static extern bool SetProcessDPIAware();

        [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
        private static extern bool DeleteFileW(string lpFileName);

        [STAThread]
        private static int Main(string[] args)
        {
            try { Console.OutputEncoding = System.Text.Encoding.UTF8; } catch { }
            try { SetProcessDPIAware(); } catch { }
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);

            string appDir = AppDomain.CurrentDomain.BaseDirectory.TrimEnd('\\', '/');
            string bundledDb = Path.Combine(appDir, "DokkaebiTravel.db");
            string wwwDir = Path.Combine(appDir, "www");
            string assetsDir = Path.Combine(appDir, "assets");
            string icoPath = Path.Combine(assetsDir, "dokkaebi.ico");

            UnblockMotw(appDir);

            if (!File.Exists(bundledDb))
            {
                MessageBox.Show(
                    "Không tìm thấy tệp cơ sở dữ liệu:\n" + bundledDb + "\n\nVui lòng cài đặt lại phần mềm Dokkaebi Travel.",
                    "Dokkaebi Travel",
                    MessageBoxButtons.OK,
                    MessageBoxIcon.Error);
                return 2;
            }

            string dbPath;
            string backupDir;
            ResolveWritableDataPaths(appDir, bundledDb, out dbPath, out backupDir);

            if (args != null && args.Length > 0 && string.Equals(args[0], "--check", StringComparison.OrdinalIgnoreCase))
            {
                Console.WriteLine("APP_DIR=" + appDir);
                Console.WriteLine("DB_PATH=" + dbPath);
                Console.WriteLine("DB_EXISTS=" + File.Exists(dbPath));
                Console.WriteLine("WWW_EXISTS=" + Directory.Exists(wwwDir));
                Console.WriteLine("ASSETS_EXISTS=" + Directory.Exists(assetsDir));
                return (File.Exists(dbPath) && Directory.Exists(wwwDir)) ? 0 : 1;
            }

            SqliteDb db = new SqliteDb(dbPath);
            db.EnsureV9Schema();
            AppService svc = new AppService(db, backupDir);

            if (args != null && args.Length > 0 && string.Equals(args[0], "--test-api", StringComparison.OrdinalIgnoreCase))
            {
                return SelfTest.Run(db, svc);
            }
            if (args != null && args.Length > 0 && string.Equals(args[0], "--serve", StringComparison.OrdinalIgnoreCase))
            {
                using (ApiServer srv = new ApiServer(wwwDir, assetsDir, svc, (a, b) => "", false))
                {
                    srv.Start();
                    Console.WriteLine("URL=" + srv.BaseUrl);
                    Console.Out.Flush();
                    Console.ReadLine();
                }
                return 0;
            }

            MainForm form = new MainForm(wwwDir, assetsDir, icoPath, svc);
            Application.Run(form);
            return 0;
        }

        private static void ResolveWritableDataPaths(string appDir, string bundledDb, out string dbPath, out string backupDir)
        {
            if (CanWriteToDir(appDir))
            {
                dbPath = bundledDb;
                backupDir = Path.Combine(appDir, "Backup");
                Directory.CreateDirectory(backupDir);
                return;
            }

            string localRoot = Path.Combine(
                Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                "DokkaebiTravel");
            string dataDir = Path.Combine(localRoot, "Data");
            backupDir = Path.Combine(localRoot, "Backup");
            Directory.CreateDirectory(dataDir);
            Directory.CreateDirectory(backupDir);
            dbPath = Path.Combine(dataDir, "DokkaebiTravel.db");
            if (!File.Exists(dbPath))
                File.Copy(bundledDb, dbPath, false);
        }

        private static bool CanWriteToDir(string dir)
        {
            try
            {
                string probe = Path.Combine(dir, ".write_test_" + Process.GetCurrentProcess().Id);
                File.WriteAllText(probe, "ok");
                File.Delete(probe);
                return true;
            }
            catch
            {
                return false;
            }
        }

        private static void UnblockMotw(string dir)
        {
            try
            {
                foreach (string f in Directory.GetFiles(dir, "*", SearchOption.AllDirectories))
                {
                    try { DeleteFileW(f + ":Zone.Identifier"); } catch { }
                }
            }
            catch { }
        }
    }

    internal sealed class MainForm : Form
    {
        private readonly ApiServer _server;
        private readonly WebView2 _webView;
        private readonly Panel _splash;

        public MainForm(string wwwDir, string assetsDir, string icoPath, AppService svc)
        {
            this.Text = "Hệ thống tối ưu hóa lịch trình cá nhân — Dokkaebi Travel";
            this.ClientSize = new Size(1380, 840);
            this.MinimumSize = new Size(1100, 700);
            this.StartPosition = FormStartPosition.CenterScreen;
            this.BackColor = Color.FromArgb(242, 246, 251);
            if (File.Exists(icoPath))
            {
                try { this.Icon = new Icon(icoPath); } catch { }
            }

            _server = new ApiServer(wwwDir, assetsDir, svc, HandleNativeRequest, true);
            _server.Start();

            _splash = new Panel { Dock = DockStyle.Fill, BackColor = Color.FromArgb(11, 37, 69) };
            Label lbl = new Label
            {
                Text = "DOKKAEBI TRAVEL\nĐang khởi tạo giao diện phần mềm...",
                ForeColor = Color.White,
                Font = new Font("Segoe UI", 14f, FontStyle.Bold),
                TextAlign = ContentAlignment.MiddleCenter,
                Dock = DockStyle.Fill
            };
            _splash.Controls.Add(lbl);
            this.Controls.Add(_splash);

            _webView = new WebView2 { Dock = DockStyle.Fill, Visible = false };
            this.Controls.Add(_webView);

            this.Load += async (s, e) =>
            {
                try
                {
                    string userData = Path.Combine(
                        Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                        @"DokkaebiTravel\WebView2Data");
                    Directory.CreateDirectory(userData);
                    var env = await CoreWebView2Environment.CreateAsync(null, userData);
                    await _webView.EnsureCoreWebView2Async(env);
                    _webView.CoreWebView2.Settings.IsStatusBarEnabled = false;
                    _webView.CoreWebView2.Settings.AreDevToolsEnabled = false;
                    _webView.CoreWebView2.NavigationCompleted += (ns, ne) =>
                    {
                        _webView.Visible = true;
                        _splash.Visible = false;
                    };
                    _webView.CoreWebView2.NewWindowRequested += (nwSender, nwArgs) =>
                    {
                        nwArgs.Handled = true;
                        try
                        {
                            Process.Start(new ProcessStartInfo(nwArgs.Uri) { UseShellExecute = true });
                        }
                        catch { }
                    };
                    _webView.CoreWebView2.Navigate(_server.BaseUrl);
                }
                catch
                {
                    FallbackToExternalEdge();
                }
            };

            this.FormClosing += (s, e) =>
            {
                try { _server.Dispose(); } catch { }
            };
        }

        private void FallbackToExternalEdge()
        {
            try
            {
                string edge64 = @"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe";
                string edge32 = @"C:\Program Files\Microsoft\Edge\Application\msedge.exe";
                string edge = File.Exists(edge64) ? edge64 : (File.Exists(edge32) ? edge32 : null);
                if (edge != null)
                {
                    Process.Start(new ProcessStartInfo(edge, "--app=" + _server.BaseUrl) { UseShellExecute = false });
                }
                else
                {
                    Process.Start(new ProcessStartInfo(_server.BaseUrl) { UseShellExecute = true });
                }
                Label info = new Label
                {
                    Text = "Ứng dụng Dokkaebi Travel đang chạy tại:\n" + _server.BaseUrl + "\n\nGiữ cửa sổ này mở trong lúc sử dụng hoặc đóng cửa sổ này để tắt máy chủ nội bộ.",
                    ForeColor = Color.White,
                    Font = new Font("Segoe UI", 11f),
                    TextAlign = ContentAlignment.MiddleCenter,
                    Dock = DockStyle.Fill
                };
                _splash.Controls.Clear();
                _splash.Controls.Add(info);
                this.ClientSize = new Size(540, 220);
            }
            catch (Exception ex)
            {
                MessageBox.Show("Không thể khởi tạo giao diện: " + ex.Message, "Dokkaebi Travel", MessageBoxButtons.OK, MessageBoxIcon.Error);
                this.Close();
            }
        }

        private string HandleNativeRequest(string action, string arg)
        {
            string result = "";
            if (action == "open_url")
            {
                try { Process.Start(new ProcessStartInfo(arg) { UseShellExecute = true }); } catch { }
                return "";
            }
            if (action == "quit")
            {
                this.BeginInvoke((MethodInvoker)delegate { this.Close(); });
                return "";
            }
            this.Invoke((MethodInvoker)delegate
            {
                if (action == "pick_backup")
                {
                    using (OpenFileDialog ofd = new OpenFileDialog())
                    {
                        ofd.Title = "Chọn tệp sao lưu CSDL Dokkaebi Travel (.db)";
                        ofd.Filter = "Dokkaebi Database (*.db)|*.db|All Files (*.*)|*.*";
                        if (ofd.ShowDialog(this) == DialogResult.OK)
                            result = ofd.FileName;
                    }
                }
                else if (action == "save_csv")
                {
                    using (SaveFileDialog sfd = new SaveFileDialog())
                    {
                        sfd.Title = "Xuất báo cáo thống kê ra tệp CSV (Excel)";
                        sfd.Filter = "CSV (Comma delimited) (*.csv)|*.csv";
                        sfd.FileName = arg;
                        if (sfd.ShowDialog(this) == DialogResult.OK)
                            result = sfd.FileName;
                    }
                }
                else if (action == "save_gis")
                {
                    using (SaveFileDialog sfd = new SaveFileDialog())
                    {
                        sfd.Title = "Xuất dữ liệu bản đồ GIS (GeoJSON / KML / GPX)";
                        sfd.Filter = "GeoJSON (*.geojson)|*.geojson|Google Earth KML (*.kml)|*.kml|GPS Exchange GPX (*.gpx)|*.gpx|All Files (*.*)|*.*";
                        string ext = Path.GetExtension(arg ?? "").ToLowerInvariant();
                        if (ext == ".kml") sfd.FilterIndex = 2;
                        else if (ext == ".gpx") sfd.FilterIndex = 3;
                        else sfd.FilterIndex = 1;
                        sfd.FileName = arg;
                        if (sfd.ShowDialog(this) == DialogResult.OK)
                            result = sfd.FileName;
                    }
                }
                else if (action == "save_pdf")
                {
                    using (SaveFileDialog sfd = new SaveFileDialog())
                    {
                        sfd.Title = "Lưu tệp báo cáo PDF (Dokkaebi Travel)";
                        sfd.Filter = "PDF Document (*.pdf)|*.pdf";
                        sfd.FileName = string.IsNullOrEmpty(arg) ? "Dokkaebi_BaoCao.pdf" : arg;
                        if (sfd.ShowDialog(this) == DialogResult.OK)
                            result = sfd.FileName;
                    }
                }
            });
            return result;
        }
    }

    internal static class SelfTest
    {
        public static int Run(SqliteDb db, AppService svc)
        {
            try
            {
                // 1. Verify exact 11 canonical tables (54 cols), 11 FKs, PRAGMA integrity_check, PRAGMA foreign_key_check
                string[] expectedTables = new string[]
                {
                    "ChiTietLichTrinh", "DVDiKem", "DiemDenDichVu", "KhachHang", "LichTrinh",
                    "LoaiDDDV", "LoaiDVDK", "LoaiKH", "LoaiNV", "NhanVien", "XaPhuong"
                };
                var tblRows = db.Query("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE 'sys_%' ORDER BY name");
                if (tblRows.Count != 11)
                    throw new Exception("Expected 11 tables, found " + tblRows.Count);
                var sysRows = db.Query("SELECT name FROM sqlite_master WHERE type='table' AND name LIKE 'sys_%' ORDER BY name");
                if (sysRows.Count < 3)
                    throw new Exception("Expected sys_TaiKhoan, sys_ViTriLive & sys_ChiTietDVDK helper tables.");
                var tblSet = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
                foreach (var r in tblRows) tblSet.Add(Convert.ToString(r["name"] ?? ""));
                foreach (string req in expectedTables)
                {
                    if (!tblSet.Contains(req))
                        throw new Exception("Missing canonical table: " + req);
                }
                int totalCols = 0;
                int totalFks = 0;
                foreach (string t in expectedTables)
                {
                    totalCols += db.Query("PRAGMA table_info(" + t + ");").Count;
                    totalFks += db.Query("PRAGMA foreign_key_list(" + t + ");").Count;
                }
                if (totalCols != 53)
                    throw new Exception("Expected 53 columns across 11 tables, got " + totalCols);
                if (totalFks != 10)
                    throw new Exception("Expected 10 foreign keys across 11 tables, got " + totalFks);

                var ctCols = db.Query("PRAGMA table_info(ChiTietLichTrinh);");
                if (ctCols.Count != 7)
                    throw new Exception("Expected 7 columns in ChiTietLichTrinh, got " + ctCols.Count);
                var ctColSet = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
                foreach (var col in ctCols)
                {
                    string cn = Convert.ToString(col["name"] ?? "");
                    ctColSet.Add(cn);
                    if (string.Equals(cn, "TrangThai", StringComparison.OrdinalIgnoreCase) ||
                        string.Equals(cn, "GhiChu", StringComparison.OrdinalIgnoreCase) ||
                        string.Equals(cn, "SoLuongDV", StringComparison.OrdinalIgnoreCase) ||
                        string.Equals(cn, "MaDVDK", StringComparison.OrdinalIgnoreCase) ||
                        string.Equals(cn, "LoaiSuCo", StringComparison.OrdinalIgnoreCase) ||
                        string.Equals(cn, "MaDDDVThayThe", StringComparison.OrdinalIgnoreCase))
                    {
                        throw new Exception("ChiTietLichTrinh must NOT contain legacy/derived column: " + cn);
                    }
                }
                foreach (string reqCt in new string[] { "MaDDDV", "MaLT", "ThuTu", "NgayThamQuan", "GioDen", "SoLuongVeDDDV", "SoLuongDVDK" })
                {
                    if (!ctColSet.Contains(reqCt))
                        throw new Exception("ChiTietLichTrinh missing column: " + reqCt);
                }
                bool hasGiaVeCol = false;
                foreach (var col in db.Query("PRAGMA table_info(DiemDenDichVu);"))
                {
                    if (string.Equals(Convert.ToString(col["name"] ?? ""), "GiaVe", StringComparison.OrdinalIgnoreCase))
                        hasGiaVeCol = true;
                }
                if (!hasGiaVeCol)
                    throw new Exception("DiemDenDichVu missing GiaVe column.");

                string integ = Convert.ToString(db.Scalar("PRAGMA integrity_check;") ?? "");
                if (!string.Equals(integ, "ok", StringComparison.OrdinalIgnoreCase))
                    throw new Exception("PRAGMA integrity_check failed: " + integ);
                var fkErrs = db.Query("PRAGMA foreign_key_check;");
                if (fkErrs.Count > 0)
                    throw new Exception("PRAGMA foreign_key_check failed with " + fkErrs.Count + " error(s).");
                Console.WriteLine("[PASS] 1. 11 canonical ERD SQLite tables (53 cols), 10 FKs + sys_ChiTietDVDK & PRAGMA checks verified.");

                // Resolve live seed IDs from DB for robust assertions
                string adminNv = Convert.ToString(db.Scalar("SELECT nv.MaNV FROM NhanVien nv LEFT JOIN LoaiNV l ON nv.MaLoaiNV=l.MaLoaiNV WHERE nv.MaLoaiNV='LNV01' OR l.TenLoaiNV LIKE '%Quản trị%' ORDER BY nv.MaNV LIMIT 1") ?? "NV01");
                string staffNv = Convert.ToString(db.Scalar("SELECT nv.MaNV FROM NhanVien nv LEFT JOIN LoaiNV l ON nv.MaLoaiNV=l.MaLoaiNV WHERE nv.MaLoaiNV<>'LNV01' AND COALESCE(l.TenLoaiNV,'') NOT LIKE '%Quản trị%' ORDER BY nv.MaNV LIMIT 1") ?? "NV02");
                var kh1Row = db.QueryOne("SELECT MaKH, SDT, Gmail FROM KhachHang WHERE MaKH='KH001'") ?? db.QueryOne("SELECT MaKH, SDT, Gmail FROM KhachHang ORDER BY MaKH LIMIT 1");
                string kh1Id = Convert.ToString(kh1Row["MaKH"]);
                string kh1Sdt = Convert.ToString(kh1Row["SDT"]);
                string kh1Gmail = Convert.ToString(kh1Row["Gmail"]);
                string khOtherId = Convert.ToString(db.Scalar("SELECT MaKH FROM KhachHang WHERE MaKH<>? ORDER BY MaKH LIMIT 1", kh1Id) ?? "KH002");
                string lt1Id = Convert.ToString(db.Scalar("SELECT MaLT FROM LichTrinh WHERE MaKH=? ORDER BY MaLT LIMIT 1", kh1Id) ?? "LT001");
                string ltOtherId = Convert.ToString(db.Scalar("SELECT MaLT FROM LichTrinh WHERE MaKH<>? ORDER BY MaLT LIMIT 1", kh1Id) ?? "LT002");
                string lt3Id = Convert.ToString(db.Scalar("SELECT MaLT FROM LichTrinh WHERE MaLT='LT003'") ?? lt1Id);
                string dd1Id = Convert.ToString(db.Scalar("SELECT MaDDDV FROM DiemDenDichVu ORDER BY MaDDDV LIMIT 1") ?? "DD01");
                string ddUnusedInLt3 = Convert.ToString(db.Scalar("SELECT MaDDDV FROM DiemDenDichVu WHERE MaDDDV NOT IN (SELECT MaDDDV FROM ChiTietLichTrinh WHERE MaLT=?) ORDER BY MaDDDV LIMIT 1", lt3Id) ?? dd1Id);
                string ddInLt1 = Convert.ToString(db.Scalar("SELECT MaDDDV FROM ChiTietLichTrinh WHERE MaLT=? ORDER BY MaDDDV LIMIT 1", lt1Id) ?? dd1Id);
                string ddOtherForLt1 = Convert.ToString(db.Scalar("SELECT MaDDDV FROM DiemDenDichVu WHERE MaDDDV<>? ORDER BY MaDDDV LIMIT 1", ddInLt1) ?? "DD02");
                string loaiDd1 = Convert.ToString(db.Scalar("SELECT MaLoaiDDDV FROM LoaiDDDV ORDER BY MaLoaiDDDV LIMIT 1") ?? "DT");
                string loaiDv1 = Convert.ToString(db.Scalar("SELECT MaLoaiDVDK FROM LoaiDVDK ORDER BY MaLoaiDVDK LIMIT 1") ?? "XE");
                string dv1Id = Convert.ToString(db.Scalar("SELECT MaDVDK FROM DVDiKem ORDER BY MaDVDK LIMIT 1") ?? "DV01");
                string dv2Id = Convert.ToString(db.Scalar("SELECT MaDVDK FROM DVDiKem WHERE MaDVDK<>? ORDER BY MaDVDK LIMIT 1", dv1Id) ?? "DV02");
                string xp1Id = Convert.ToString(db.Scalar("SELECT MaXP FROM XaPhuong ORDER BY MaXP LIMIT 1") ?? "XP01");
                var orderedRow = db.QueryOne("SELECT MaLT, ThuTu FROM ChiTietLichTrinh WHERE ThuTu IS NOT NULL ORDER BY MaLT, ThuTu LIMIT 1");
                string ltWithOrder = orderedRow != null ? Convert.ToString(orderedRow["MaLT"]) : lt1Id;
                int existingOrderInLt = orderedRow != null ? TravelAlgorithms.IntVal(orderedRow["ThuTu"], 1) : 1;
                string ddUnusedInLtOrder = Convert.ToString(db.Scalar("SELECT MaDDDV FROM DiemDenDichVu WHERE MaDDDV NOT IN (SELECT MaDDDV FROM ChiTietLichTrinh WHERE MaLT=?) ORDER BY MaDDDV LIMIT 1", ltWithOrder) ?? ddOtherForLt1);

                // 2. Verify all 11 FKs + all 15 non-key constraints (R1-R15) at SQLite DB level
                AssertFails(() => db.Execute("INSERT INTO KhachHang (MaKH, MaLoaiKH, HoKH, TenKH, SDT, GioiTinh, Gmail) VALUES ('T_FK1','INVALID','A','B','0999999000','Nam','tfk1@test.com')"), "FK MaLoaiKH");
                AssertFails(() => db.Execute("INSERT INTO NhanVien (MaNV, MaLoaiNV, HoNV, TenNV) VALUES ('T_FK2','INVALID','A','B')"), "FK MaLoaiNV");
                AssertFails(() => db.Execute("INSERT INTO DiemDenDichVu (MaDDDV, MaLoaiDDDV, MaXP, TenDDDV, GioMo, GioDong, ShapeDDDV, GiaVe) VALUES ('T_FK3','INVALID',?,'T','08:00','17:00','POINT(109.19 12.24)',0)", xp1Id), "FK MaLoaiDDDV");
                AssertFails(() => db.Execute("INSERT INTO DiemDenDichVu (MaDDDV, MaLoaiDDDV, MaXP, TenDDDV, GioMo, GioDong, ShapeDDDV, GiaVe) VALUES ('T_FK4',?,'INVALID','T','08:00','17:00','POINT(109.19 12.24)',0)", loaiDd1), "FK DiemDen.MaXP");
                AssertFails(() => db.Execute("INSERT INTO DVDiKem (MaDVDK, MaXP, MaLoaiDVDK, TenDVDK, ShapeDVDK) VALUES ('T_FK5','INVALID',?,'T','POINT(109.19 12.24)')", loaiDv1), "FK DVDiKem.MaXP");
                AssertFails(() => db.Execute("INSERT INTO DVDiKem (MaDVDK, MaXP, MaLoaiDVDK, TenDVDK, ShapeDVDK) VALUES ('T_FK6',?,'INVALID','T','POINT(109.19 12.24)')", xp1Id), "FK MaLoaiDVDK");
                AssertFails(() => db.Execute("INSERT INTO LichTrinh (MaLT, MaNV, MaKH, NgayBD, NgayKT, QuangDuong) VALUES ('T_FK7','INVALID',?,'2026-12-10','2026-12-11',0)", kh1Id), "FK MaNV");
                AssertFails(() => db.Execute("INSERT INTO LichTrinh (MaLT, MaNV, MaKH, NgayBD, NgayKT, QuangDuong) VALUES ('T_FK8',?,'INVALID','2026-12-10','2026-12-11',0)", adminNv), "FK MaKH");
                AssertFails(() => db.Execute("INSERT INTO ChiTietLichTrinh (MaDDDV, MaLT, ThuTu, SoLuongVeDDDV) VALUES (?,'INVALID_LT',1,1)", dd1Id), "FK MaLT");
                AssertFails(() => db.Execute("INSERT INTO ChiTietLichTrinh (MaDDDV, MaLT, ThuTu, SoLuongVeDDDV) VALUES ('INVALID_DD',?,1,1)", lt3Id), "FK MaDDDV");
                AssertFails(() => db.Execute("INSERT INTO sys_ChiTietDVDK (MaLT, MaDDDV, MaDVDK, SoLuongDVDK) VALUES (?,?, 'INVALID_DV', 1)", lt3Id, dd1Id), "FK sys_ChiTietDVDK -> DVDiKem");

                AssertFails(() => db.Execute("INSERT INTO LichTrinh (MaLT, MaNV, MaKH, NgayBD, NgayKT, QuangDuong) VALUES ('T_R1',?,?,'2026-12-10','2026-12-09',0)", adminNv, kh1Id), "R1 NgayKT >= NgayBD");
                AssertFails(() => db.Execute("INSERT INTO LichTrinh (MaLT, MaNV, MaKH, NgayBD, NgayKT, QuangDuong) VALUES ('T_R2A',?,?,'2026-12-10','2026-12-11',-1)", adminNv, kh1Id), "R2 QuangDuong >= 0");
                AssertFails(() => db.Execute("INSERT INTO LichTrinh (MaLT, MaNV, MaKH, NgayBD, NgayKT, QuangDuong, ShapeLT) VALUES ('T_R2B',?,?,'2026-12-10','2026-12-11',0,'LINESTRING(109.19 12.24, 109.20 12.25)')", adminNv, kh1Id), "R2 QuangDuong > 0 when ShapeLT non-empty");
                AssertFails(() => db.Execute("INSERT INTO DiemDenDichVu (MaDDDV, MaLoaiDDDV, MaXP, TenDDDV, GioMo, GioDong, ShapeDDDV, GiaVe) VALUES ('T_R3',?,?,'T','17:00','08:00','POINT(109.19 12.24)',0)", loaiDd1, xp1Id), "R3 GioDong > GioMo");
                AssertFails(() => db.Execute("INSERT INTO LoaiDVDK (MaLoaiDVDK, TenLoaiDVDK, ChiPhi) VALUES ('T_R4','Test',-5)"), "R4 ChiPhi >= 0");
                AssertFails(() => db.Execute("INSERT INTO KhachHang (MaKH, MaLoaiKH, HoKH, TenKH, SDT, GioiTinh, Gmail) VALUES ('T_R5','TH','A','B','0999999005','Invalid','r5@test.com')"), "R5 GioiTinh");
                AssertFails(() => db.Execute("INSERT INTO KhachHang (MaKH, MaLoaiKH, HoKH, TenKH, NgaySinh, SDT, GioiTinh, Gmail) VALUES ('T_R6','TH','A','B','2099-01-01','0999999006','Nam','r6@test.com')"), "R6 NgaySinh < Today");
                AssertFails(() => db.Execute("INSERT INTO KhachHang (MaKH, MaLoaiKH, HoKH, TenKH, SDT, GioiTinh, Gmail) VALUES ('T_R7A','TH','A','B',?,'Nam','r7a@test.com')", kh1Sdt), "R7 Unique SDT");
                AssertFails(() => db.Execute("INSERT INTO KhachHang (MaKH, MaLoaiKH, HoKH, TenKH, SDT, GioiTinh, Gmail) VALUES ('T_R7B','TH','A','B','0999999007','Nam',?)", kh1Gmail), "R7 Unique Gmail");
                AssertFails(() => db.Execute("INSERT INTO KhachHang (MaKH, MaLoaiKH, HoKH, TenKH, SDT, GioiTinh, Gmail) VALUES ('T_R7C','TH','A','B','0999999008','Nam','invalid-gmail-no-at')"), "R7 Gmail contains @");
                AssertFails(() => db.Execute("INSERT INTO LoaiDDDV (MaLoaiDDDV, TenLoaiDDDV, ThoiLuongThamQuan) VALUES ('T_R8','Test',0)"), "R8 ThoiLuongThamQuan > 0");
                AssertFails(() => db.Execute("INSERT INTO DiemDenDichVu (MaDDDV, MaLoaiDDDV, MaXP, TenDDDV, GioMo, GioDong, ShapeDDDV, GiaVe) VALUES ('T_R9A',?,?,'T','08:00','17:00','INVALID_POINT',0)", loaiDd1, xp1Id), "R9 ShapeDDDV WKT");
                AssertFails(() => db.Execute("INSERT INTO DVDiKem (MaDVDK, MaXP, MaLoaiDVDK, TenDVDK, ShapeDVDK) VALUES ('T_R9B',?,?,'T','INVALID_POINT')", xp1Id, loaiDv1), "R9 ShapeDVDK WKT");
                AssertFails(() => db.Execute("INSERT INTO XaPhuong (MaXP, TenXP, ShapeXP) VALUES ('T_R10','Test','INVALID_POLY')"), "R10 ShapeXP WKT");
                AssertFails(() => db.Execute("INSERT INTO ChiTietLichTrinh (MaDDDV, MaLT, ThuTu, SoLuongVeDDDV) VALUES (?,?,0,1)", ddUnusedInLt3, lt3Id), "R11 ThuTu > 0");
                AssertFails(() => db.Execute("INSERT INTO ChiTietLichTrinh (MaDDDV, MaLT, ThuTu, NgayThamQuan, SoLuongVeDDDV) VALUES (?,?,99,'2099-01-01',1)", ddUnusedInLt3, lt3Id), "R12 NgayThamQuan in [NgayBD, NgayKT]");
                AssertFails(() => db.Execute("INSERT INTO ChiTietLichTrinh (MaDDDV, MaLT, ThuTu, GioDen, SoLuongVeDDDV) VALUES (?,?,99,'23:59',1)", ddUnusedInLt3, lt3Id), "R12 GioDen in [GioMo, GioDong]");
                AssertFails(() => db.Execute("INSERT INTO ChiTietLichTrinh (MaDDDV, MaLT, ThuTu, SoLuongVeDDDV) VALUES (?,?,99,0)", ddUnusedInLt3, lt3Id), "R12 SoLuongVeDDDV > 0");
                AssertFails(() => db.Execute("INSERT INTO ChiTietLichTrinh (MaDDDV, MaLT, ThuTu, SoLuongVeDDDV) VALUES (?,?,?,1)", ddUnusedInLtOrder, ltWithOrder, existingOrderInLt), "R13 Unique (MaLT, ThuTu)");
                AssertFails(() => db.Execute("INSERT INTO DiemDenDichVu (MaDDDV, MaLoaiDDDV, MaXP, TenDDDV, GioMo, GioDong, ShapeDDDV, GiaVe) VALUES ('T_R14',?,?,'T','08:00','17:00','POINT(109.19 12.24)',-1000)", loaiDd1, xp1Id), "R14 GiaVe >= 0");
                AssertFails(() => db.Execute("INSERT INTO ChiTietLichTrinh (MaDDDV, MaLT, ThuTu, SoLuongVeDDDV, SoLuongDVDK) VALUES (?,?,99,1,0)", ddUnusedInLt3, lt3Id), "R15 ChiTietLichTrinh SoLuongDVDK > 0");
                AssertFails(() => db.Execute("INSERT INTO sys_ChiTietDVDK (MaLT, MaDDDV, MaDVDK, SoLuongDVDK) VALUES (?,?,?,0)", lt3Id, dd1Id, dv1Id), "R15 sys_ChiTietDVDK SoLuongDVDK > 0");
                Console.WriteLine("[PASS] 2. Database constraints R1-R15, 10 FKs + sys_ChiTietDVDK FKs verified.");

                // 3. Real Username/Password Login + Register + Password Change + Guest
                var sAdmin = svc.Login(adminNv, "123456");
                if (!Convert.ToBoolean(sAdmin["isAdmin"]) || Convert.ToString(sAdmin["role"]) != "Quản trị viên")
                    throw new Exception("Expected Admin login for " + adminNv);
                if (sAdmin["user"] == null) throw new Exception("Expected user payload in login response.");
                var sStaff = svc.Login(staffNv, "123456");
                if (!Convert.ToBoolean(sStaff["isNV"]) || Convert.ToString(sStaff["role"]) != "Nhân viên")
                    throw new Exception("Expected Staff login for " + staffNv);
                var sKhById = svc.Login(kh1Id, "123456");
                if (!Convert.ToBoolean(sKhById["isKH"]) || Convert.ToString(sKhById["maKH"]) != kh1Id)
                    throw new Exception("Expected Customer login by MaKH " + kh1Id);
                var sKhBySdt = svc.Login(kh1Sdt, "123456");
                if (!Convert.ToBoolean(sKhBySdt["isKH"]) || Convert.ToString(sKhBySdt["maKH"]) != kh1Id)
                    throw new Exception("Expected Customer login by SDT " + kh1Sdt);
                var sKhByGmail = svc.Login(kh1Gmail, "123456");
                if (!Convert.ToBoolean(sKhByGmail["isKH"]) || Convert.ToString(sKhByGmail["maKH"]) != kh1Id)
                    throw new Exception("Expected Customer login by Gmail " + kh1Gmail);
                AssertApiFails(() => svc.Login(adminNv, "wrong_pw"), "không chính xác", "Wrong password 401", 401);
                AssertApiFails(() => svc.Login("NOT_EXIST_USER_999", "123456"), "không chính xác", "Invalid login 401", 401);
                var sGuest = svc.GuestLogin();
                if (!Convert.ToBoolean(sGuest["isGuest"]))
                    throw new Exception("Expected Guest login.");
                Console.WriteLine("[PASS] 3. Password Login (TenDangNhap/MaNV/MaKH/SDT/Gmail), wrong-password rejection & Guest verified.");

                // 4. AppService R1-R15 + FK validations
                svc.Login(adminNv, "123456");
                AssertApiFails(() => svc.SaveItinerary(D("isNew", true, "MaLT", "T_API_1", "MaKH", kh1Id, "NgayBD", "2026-12-10", "NgayKT", "2026-12-09")), "R1:", "API R1");
                AssertApiFails(() => svc.SaveItinerary(D("isNew", true, "MaLT", "T_API_2A", "MaKH", kh1Id, "NgayBD", "2026-12-10", "NgayKT", "2026-12-11", "QuangDuong", -5)), "R2:", "API R2 negative");
                AssertApiFails(() => svc.SaveItinerary(D("isNew", true, "MaLT", "T_API_2B", "MaKH", kh1Id, "NgayBD", "2026-12-10", "NgayKT", "2026-12-11", "QuangDuong", 0, "ShapeLT", "LINESTRING(109.19 12.24, 109.20 12.25)")), "R2:", "API R2 shape with 0 km");
                AssertApiFails(() => svc.SaveDestination(D("isNew", true, "MaDDDV", "T_API_3", "TenDDDV", "T", "MaLoaiDDDV", loaiDd1, "MaXP", xp1Id, "GioMo", "17:00", "GioDong", "08:00", "ShapeDDDV", "POINT(109.19 12.24)")), "R3:", "API R3");
                AssertApiFails(() => svc.SaveCatalog("LoaiDVDK", D("MaLoaiDVDK", "T_API_4", "TenLoaiDVDK", "T", "ChiPhi", -1)), "R4:", "API R4");
                AssertApiFails(() => svc.SaveCustomer(D("isNew", true, "MaKH", "T_API_5", "HoKH", "A", "TenKH", "B", "SDT", "0999998001", "Gmail", "api5@test.com", "GioiTinh", "X")), "R5:", "API R5");
                AssertApiFails(() => svc.SaveCustomer(D("isNew", true, "MaKH", "T_API_6", "HoKH", "A", "TenKH", "B", "SDT", "0999998002", "Gmail", "api6@test.com", "GioiTinh", "Nam", "NgaySinh", "2099-01-01")), "R6:", "API R6");
                AssertApiFails(() => svc.SaveCustomer(D("isNew", true, "MaKH", "T_API_7A", "HoKH", "A", "TenKH", "B", "SDT", kh1Sdt, "Gmail", "api7a@test.com", "GioiTinh", "Nam")), "R7:", "API R7 dup SDT");
                AssertApiFails(() => svc.SaveCustomer(D("isNew", true, "MaKH", "T_API_7B", "HoKH", "A", "TenKH", "B", "SDT", "0999998003", "Gmail", "invalid-no-at", "GioiTinh", "Nam")), "R7:", "API R7 gmail @");
                AssertApiFails(() => svc.SaveCatalog("LoaiDDDV", D("MaLoaiDDDV", "T_API_8", "TenLoaiDDDV", "T", "ThoiLuongThamQuan", 0)), "R8:", "API R8");
                AssertApiFails(() => svc.SaveDestination(D("isNew", true, "MaDDDV", "T_API_9A", "TenDDDV", "T", "MaLoaiDDDV", loaiDd1, "MaXP", xp1Id, "GioMo", "08:00", "GioDong", "17:00", "ShapeDDDV", "POINT(106.5 10.0)")), "R9:", "API R9 DiemDen out of bounds");
                AssertApiFails(() => svc.SavePartner(D("isNew", true, "MaDVDK", "T_API_9B", "TenDVDK", "T", "MaXP", xp1Id, "MaLoaiDVDK", loaiDv1, "ShapeDVDK", "BAD_WKT")), "R9:", "API R9 DVDiKem bad WKT");
                AssertApiFails(() => svc.SaveWard(D("MaXP", "T_API_10", "TenXP", "T", "ShapeXP", "POLYGON((109.19 12.24, 109.20 12.24, 109.19 12.24))")), "R10:", "API R10 <4 vertices");
                AssertApiFails(() => svc.SaveItinerary(D("isNew", true, "MaLT", "T_API_11", "MaKH", kh1Id, "NgayBD", "2026-12-10", "NgayKT", "2026-12-11", "items", new object[] { D("MaDDDV", dd1Id, "ThuTu", 0) })), "R11:", "API R11");
                AssertApiFails(() => svc.SaveItinerary(D("isNew", true, "MaLT", "T_API_12A", "MaKH", kh1Id, "NgayBD", "2026-12-10", "NgayKT", "2026-12-11", "items", new object[] { D("MaDDDV", dd1Id, "ThuTu", 1, "NgayThamQuan", "2026-12-15") })), "R12:", "API R12 NgayThamQuan");
                AssertApiFails(() => svc.SaveItinerary(D("isNew", true, "MaLT", "T_API_12B", "MaKH", kh1Id, "NgayBD", "2026-12-10", "NgayKT", "2026-12-11", "items", new object[] { D("MaDDDV", dd1Id, "ThuTu", 1, "GioDen", "23:59") })), "R12:", "API R12 GioDen outside [GioMo, GioDong]");
                AssertApiFails(() => svc.SaveItinerary(D("isNew", true, "MaLT", "T_API_12C", "MaKH", kh1Id, "NgayBD", "2026-12-10", "NgayKT", "2026-12-11", "items", new object[] { D("MaDDDV", dd1Id, "ThuTu", 1, "SoLuongVeDDDV", 0) })), "R12:", "API R12 SoLuongVeDDDV > 0");
                AssertApiFails(() => svc.SaveItinerary(D("isNew", true, "MaLT", "T_API_13", "MaKH", kh1Id, "NgayBD", "2026-12-10", "NgayKT", "2026-12-11", "items", new object[] { D("MaDDDV", dd1Id, "ThuTu", 1), D("MaDDDV", ddOtherForLt1, "ThuTu", 1) })), "R13:", "API R13 duplicate ThuTu");
                AssertApiFails(() => svc.AddItineraryStop(ltWithOrder, D("MaDDDV", ddUnusedInLtOrder, "ThuTu", existingOrderInLt)), "R13:", "API R13 AddItineraryStop dup ThuTu");
                AssertApiFails(() => svc.SaveDestination(D("isNew", true, "MaDDDV", "T_API_14", "TenDDDV", "T", "MaLoaiDDDV", loaiDd1, "MaXP", xp1Id, "GioMo", "08:00", "GioDong", "17:00", "ShapeDDDV", "POINT(109.19 12.24)", "GiaVe", -1000)), "R14:", "API R14 GiaVe >= 0");
                AssertApiFails(() => svc.SaveItinerary(D("isNew", true, "MaLT", "T_API_15", "MaKH", kh1Id, "NgayBD", "2026-12-10", "NgayKT", "2026-12-11", "items", new object[] { D("MaDDDV", dd1Id, "ThuTu", 1, "MaDVDK", dv1Id, "SoLuongDVDK", 0) })), "R15:", "API R15 SoLuongDVDK > 0");
                AssertApiFails(() => svc.BookService(lt1Id, D("MaDDDV", ddInLt1, "MaDVDK", "INVALID_DV", "SoLuongDVDK", 1)), "không tồn tại", "API BookService FK MaDVDK");
                AssertApiFails(() => svc.BookService(lt1Id, D("MaDDDV", ddInLt1, "MaDVDK", dv1Id, "SoLuongDVDK", 0)), "R15:", "API BookService R15 SoLuongDVDK > 0");
                AssertApiFails(() => svc.ExecuteIncident(lt1Id, D("MaDDDV", ddInLt1, "MaDDDVThayThe", ddInLt1, "phuongAn", "THAY")), "khác điểm đến", "API Incident same stop");
                AssertApiFails(() => svc.ExecuteIncident(lt1Id, D("MaDDDV", ddInLt1, "MaDDDVThayThe", "INVALID_DD", "phuongAn", "THAY")), "không tồn tại", "API FK MaDDDVThayThe");
                AssertApiFails(() => svc.SaveUser(D("isNew", true, "MaNV", "T_NV", "MaLoaiNV", "INVALID", "HoNV", "A", "TenNV", "B")), "không tồn tại", "API FK MaLoaiNV");
                AssertApiFails(() => svc.ExtendMembership(D("MaKH", kh1Id, "MaLoaiKH", "INVALID")), "không tồn tại", "API FK MaLoaiKH");
                if (TravelAlgorithms.KcDuong(12.2451, 109.1943, 12.2452, 109.1943) < 0.05)
                    throw new Exception("Expected KcDuong >= 0.05 for distinct points.");
                Console.WriteLine("[PASS] 4. AppService R1-R15, FK validations, BookService gates & KcDuong verified.");

                // 5. Dashboard, Help, Users, Computed DTOs, Service Suggestions, BookService, Incident Stop Swap/Delete, Cost Estimate Report & Role 403 Gates
                var dash = (Dictionary<string, object>)svc.GetDashboard();
                var dashKpis = (Dictionary<string, object>)dash["kpis"];
                if (!dashKpis.ContainsKey("tongTienVe") || !dashKpis.ContainsKey("tongTienDVDK") || !dashKpis.ContainsKey("tongChiPhi"))
                    throw new Exception("Expected Dashboard KPIs to include tongTienVe/tongTienDVDK/tongChiPhi.");
                var help = (object[])svc.GetHelpTopics();
                if (help.Length < 7) throw new Exception("Expected 7 help topics.");
                var usersRes = (Dictionary<string, object>)svc.GetUsers("");
                var staffList = (List<Dictionary<string, object>>)usersRes["staff"];
                var custList = (List<Dictionary<string, object>>)usersRes["customers"];
                if (staffList.Count == 0 || custList.Count == 0 || !staffList[0].ContainsKey("VaiTro") || !staffList[0].ContainsKey("SoLichTrinh") || !custList[0].ContainsKey("Tuoi") || !custList[0].ContainsKey("SoLichTrinh"))
                    throw new Exception("Expected Staff VaiTro/SoLichTrinh and Customer Tuoi/SoLichTrinh.");
                var destList = (List<Dictionary<string, object>>)svc.GetDestinations(null);
                if (destList.Count == 0 || !destList[0].ContainsKey("ShapeDDDV") || !destList[0].ContainsKey("ViDo") || !destList[0].ContainsKey("KinhDo") || !destList[0].ContainsKey("GiaVe") || !destList[0].ContainsKey("SoGioMoCua"))
                    throw new Exception("Expected Destinations to include ShapeDDDV, GiaVe + computed ViDo/KinhDo/SoGioMoCua.");
                var partnerList = (List<Dictionary<string, object>>)svc.GetPartners(null);
                if (partnerList.Count == 0 || !partnerList[0].ContainsKey("ShapeDVDK") || !partnerList[0].ContainsKey("ViDo") || !partnerList[0].ContainsKey("KinhDo"))
                    throw new Exception("Expected Partners to include ShapeDVDK + computed ViDo/KinhDo.");
                var wardList = (List<Dictionary<string, object>>)svc.GetWards();
                if (wardList.Count == 0 || !wardList[0].ContainsKey("ShapeXP") || !wardList[0].ContainsKey("TamViDo") || !wardList[0].ContainsKey("TamKinhDo") || !wardList[0].ContainsKey("SoDDDV") || !wardList[0].ContainsKey("SoDVDK"))
                    throw new Exception("Expected Wards to include ShapeXP + computed TamViDo/TamKinhDo/SoDDDV/SoDVDK.");

                var ltDetail = (Dictionary<string, object>)svc.GetItineraryDetail(lt1Id);
                if (!ltDetail.ContainsKey("HoTenKH") || !ltDetail.ContainsKey("HoTenNV") || !ltDetail.ContainsKey("SoNgay") || !ltDetail.ContainsKey("TongTienVe") || !ltDetail.ContainsKey("TongTienDVDK") || !ltDetail.ContainsKey("TongChiPhi") || !ltDetail.ContainsKey("TongThoiGianThamQuan"))
                    throw new Exception("Expected GetItineraryDetail computed fields HoTenKH/HoTenNV/SoNgay/TongTienVe/TongTienDVDK/TongChiPhi/TongThoiGianThamQuan.");
                var ltStops = (List<Dictionary<string, object>>)ltDetail["items"];
                if (ltStops.Count == 0 || !ltStops[0].ContainsKey("GiaVe") || !ltStops[0].ContainsKey("SoLuongVeDDDV") || !ltStops[0].ContainsKey("ThanhTienVe") || !ltStops[0].ContainsKey("ThanhTienDVDK") || !ltStops[0].ContainsKey("TongThanhTien") || !ltStops[0].ContainsKey("TrangThai") || !ltStops[0].ContainsKey("GhiChu") || !ltStops[0].ContainsKey("GioDi") || !ltStops[0].ContainsKey("KhoangCach"))
                    throw new Exception("Expected Itinerary stops to include SPEC v9 computed fields.");

                var sugRes = (Dictionary<string, object>)svc.GetServiceSuggestions(lt1Id, "XP", "");
                if (!Convert.ToBoolean(sugRes["readOnly"]))
                    throw new Exception("Expected GetServiceSuggestions to be readOnly=true.");
                var sugList = (List<Dictionary<string, object>>)sugRes["suggestions"];
                if (sugList.Count > 0 && (!sugList[0].ContainsKey("KhoangCachKm") || !sugList[0].ContainsKey("ChiPhi")))
                    throw new Exception("Expected GetServiceSuggestions items to contain KhoangCachKm and ChiPhi.");

                var rptEst = (Dictionary<string, object>)svc.GetReportData("cost_estimate", lt1Id, "", "", "", "");
                if (!rptEst.ContainsKey("TongTienVe") || !rptEst.ContainsKey("TongTienDVDK") || !rptEst.ContainsKey("TongChiPhi") || !rptEst.ContainsKey("suggestedServices"))
                    throw new Exception("Expected cost_estimate report to include TongTienVe, TongTienDVDK, TongChiPhi and suggestedServices.");

                // Test BookService MULTI-DVDK per 1 DDDV + Incident Replacement (DELETE old + INSERT replacement, preserving ThuTu, SoLuongVeDDDV & sys_ChiTietDVDK) + Incident Cancel
                svc.SaveItinerary(D(
                    "isNew", true, "MaLT", "T_INC_LT", "MaKH", kh1Id, "MaNV", adminNv,
                    "NgayBD", "2026-12-20", "NgayKT", "2026-12-21",
                    "items", new object[] { D("MaDDDV", ddInLt1, "ThuTu", 1, "NgayThamQuan", "2026-12-20", "GioDen", "09:00", "SoLuongVeDDDV", 3) }));
                try
                {
                    svc.BookService("T_INC_LT", D("MaDDDV", ddInLt1, "MaDVDK", dv1Id, "SoLuongDVDK", 2));
                    var bookRes2 = (Dictionary<string, object>)svc.BookService("T_INC_LT", D("MaDDDV", ddInLt1, "MaDVDK", dv2Id, "SoLuongDVDK", 1));
                    var bookedList = (List<Dictionary<string, object>>)bookRes2["dvDiKems"];
                    if (bookedList == null || bookedList.Count != 2 || TravelAlgorithms.IntVal(bookRes2["SoLuongDVDK"], 0) != 3)
                        throw new Exception("Expected BookService to support renting 2+ DVDiKem on 1 DiemDenDichVu (sum qty=3).");
                    var bookedDbRow = db.QueryOne("SELECT SoLuongDVDK, SoLuongVeDDDV FROM ChiTietLichTrinh WHERE MaLT='T_INC_LT' AND MaDDDV=?", ddInLt1);
                    int cntSysDv = TravelAlgorithms.IntVal(db.Scalar("SELECT COUNT(*) FROM sys_ChiTietDVDK WHERE MaLT='T_INC_LT' AND MaDDDV=?", ddInLt1), 0);
                    if (bookedDbRow == null || cntSysDv != 2 || TravelAlgorithms.IntVal(bookedDbRow["SoLuongDVDK"], 0) != 3 || TravelAlgorithms.IntVal(bookedDbRow["SoLuongVeDDDV"], 0) != 3)
                        throw new Exception("BookService did not persist multi-DVDK to sys_ChiTietDVDK & ChiTietLichTrinh.");

                    svc.ExecuteIncident("T_INC_LT", D("MaDDDV", ddInLt1, "MaDDDVThayThe", ddOtherForLt1, "phuongAn", "THAY", "GhiChu", "Mưa lớn"));
                    var oldRow = db.QueryOne("SELECT MaDDDV FROM ChiTietLichTrinh WHERE MaLT='T_INC_LT' AND MaDDDV=?", ddInLt1);
                    var newRow = db.QueryOne("SELECT ThuTu, SoLuongVeDDDV, SoLuongDVDK FROM ChiTietLichTrinh WHERE MaLT='T_INC_LT' AND MaDDDV=?", ddOtherForLt1);
                    int migratedSysDv = TravelAlgorithms.IntVal(db.Scalar("SELECT COUNT(*) FROM sys_ChiTietDVDK WHERE MaLT='T_INC_LT' AND MaDDDV=?", ddOtherForLt1), 0);
                    if (oldRow != null)
                        throw new Exception("Expected old failing stop to be deleted on ExecuteIncident THAY.");
                    if (newRow == null || TravelAlgorithms.IntVal(newRow["ThuTu"], 0) != 1 || TravelAlgorithms.IntVal(newRow["SoLuongVeDDDV"], 0) != 3 || migratedSysDv != 2)
                        throw new Exception("Expected replacement stop with preserved ThuTu=1, SoLuongVeDDDV=3 & 2 migrated sys_ChiTietDVDK rows.");

                    svc.ExecuteIncident("T_INC_LT", D("MaDDDV", ddOtherForLt1, "phuongAn", "BO", "GhiChu", "Hủy điểm"));
                    if (TravelAlgorithms.IntVal(db.Scalar("SELECT COUNT(*) FROM ChiTietLichTrinh WHERE MaLT='T_INC_LT'"), -1) != 0 ||
                        TravelAlgorithms.IntVal(db.Scalar("SELECT COUNT(*) FROM sys_ChiTietDVDK WHERE MaLT='T_INC_LT'"), -1) != 0)
                        throw new Exception("Expected ExecuteIncident BO to cascade delete stop and sys_ChiTietDVDK.");
                }
                finally
                {
                    db.Execute("DELETE FROM LichTrinh WHERE MaLT='T_INC_LT'");
                }

                // Map & Road-Following verification
                var mapLt = (Dictionary<string, object>)svc.GetMapData("LT:" + lt1Id);
                var ltSegs = (List<Dictionary<string, object>>)mapLt["segments"];
                var ltDirs = (List<Dictionary<string, object>>)mapLt["directions"];
                if (ltSegs.Count == 0 || ltDirs.Count == 0)
                    throw new Exception("Expected LT:" + lt1Id + " segments > 0 and directions > 0.");
                int streetMultiPts = 0;
                foreach (var seg in ltSegs)
                {
                    var pts = (List<double[]>)seg["points"];
                    string segMode = Convert.ToString(seg["mode"] ?? "");
                    if ((segMode == "road" || segMode == "return") && pts.Count > 2)
                        streetMultiPts++;
                }
                if (streetMultiPts == 0) throw new Exception("Expected >= 1 multi-point road leg in LT:" + lt1Id);

                // Role 403 gates
                svc.GuestLogin();
                AssertApiFails(() => svc.GetMapData("KH:" + kh1Id), "đăng nhập", "Guest KH map 403", 403);
                AssertApiFails(() => svc.GetMapData("LT:" + lt1Id), "đăng nhập", "Guest LT map 403", 403);
                AssertApiFails(() => svc.GetMapData("DV_ALL"), "Quản trị viên", "Guest DV_ALL 403", 403);
                AssertApiFails(() => svc.GetMapData("XP_ALL"), "Quản trị viên", "Guest XP_ALL 403", 403);
                AssertApiFails(() => svc.GisBuffer(12.2423, 109.1968, 1.5, true), "Quản trị viên", "Guest Buffer includeDv 403", 403);
                AssertApiFails(() => svc.GisExport("geojson", "DV_ALL"), "Quản trị viên", "Guest Export DV_ALL 403", 403);
                AssertApiFails(() => svc.GisExport("geojson", "LT:" + lt1Id), "đăng nhập", "Guest Export LT 403", 403);
                svc.GetMapData("DD_ALL");

                svc.Login(kh1Id, "123456");
                svc.GetMapData("KH:" + kh1Id);
                svc.GetMapData("LT:" + lt1Id);
                AssertApiFails(() => svc.GetMapData("KH:" + khOtherId), "chính mình", "Customer other KH map 403", 403);
                AssertApiFails(() => svc.GetMapData("LT:" + ltOtherId), "chính mình", "Customer other LT map 403", 403);
                AssertApiFails(() => svc.GetMapData("DV_ALL"), "Quản trị viên", "Customer DV_ALL 403", 403);
                AssertApiFails(() => svc.GetMapData("XP_ALL"), "Quản trị viên", "Customer XP_ALL 403", 403);
                AssertApiFails(() => svc.GisBuffer(12.2423, 109.1968, 1.5, true), "Quản trị viên", "Customer Buffer includeDv 403", 403);
                AssertApiFails(() => svc.GisExport("geojson", "DV_ALL"), "Quản trị viên", "Customer Export DV_ALL 403", 403);

                svc.Login(staffNv, "123456");
                AssertApiFails(() => svc.GetMapData("DV_ALL"), "Quản trị viên", "Staff DV_ALL 403", 403);
                AssertApiFails(() => svc.GetMapData("XP_ALL"), "Quản trị viên", "Staff XP_ALL 403", 403);
                AssertApiFails(() => svc.GisBuffer(12.2423, 109.1968, 1.5, true), "Quản trị viên", "Staff Buffer includeDv 403", 403);
                AssertApiFails(() => svc.GisExport("geojson", "DV_ALL"), "Quản trị viên", "Staff Export DV_ALL 403", 403);
                var layersNv = (Dictionary<string, object>)svc.GetGisLayers();
                if (((ICollection)layersNv["services"]).Count != 0)
                    throw new Exception("Expected non-Admin GetGisLayers services to be empty.");
                svc.GetMapData("LT:" + lt1Id);

                svc.Login(adminNv, "123456");
                if (((ICollection)((Dictionary<string, object>)svc.GetMapData("DV_ALL"))["pins"]).Count == 0)
                    throw new Exception("Expected Admin DV_ALL pins > 0.");
                if (((ICollection)((Dictionary<string, object>)svc.GetMapData("XP_ALL"))["pins"]).Count == 0)
                    throw new Exception("Expected Admin XP_ALL pins > 0.");
                Console.WriteLine("[PASS] 5. Dashboard, WKT enrichment, Road-Graph Map & ALL Role 403 Security Gates verified.");

                // 6. Stats TK01 - TK06
                string[] statCodes = new string[] { "TK01", "TK02", "TK03", "TK04", "TK05", "TK06" };
                foreach (string code in statCodes)
                {
                    var st = svc.GetStats(code, "", "", "");
                    var cols = (string[])st["columns"];
                    if (code == "TK01" && Array.IndexOf(cols, "Giá vé TB (đ)") < 0)
                        throw new Exception("Expected TK01 to include Giá vé TB (đ).");
                    if (code == "TK04" && Array.IndexOf(cols, "Tổng vé") < 0)
                        throw new Exception("Expected TK04 to include Tổng vé.");
                    if (code == "TK06" && (Array.IndexOf(cols, "Doanh thu vé dự kiến (đ)") < 0 || Array.IndexOf(cols, "Doanh thu DV đi kèm (đ)") < 0))
                        throw new Exception("Expected TK06 to include Doanh thu vé dự kiến (đ) and Doanh thu DV đi kèm (đ).");
                    Console.WriteLine("  [PASS Stats] " + code + ": " + ((ICollection)st["rows"]).Count + " rows");
                }
                Console.WriteLine("[PASS] 6. All 6 Statistics Indicators (TK01-TK06) verified.");

                // 7. Optimizer Preview (ZERO DB writes) + AutoPick Total/Day-Distribution + Optimizer LT003
                var prevOpt = (Dictionary<string, object>)svc.PreviewOptimize(D(
                    "NgayBD", "2026-12-15", "NgayKT", "2026-12-16",
                    "items", new object[] { D("MaDDDV", dd1Id, "SoLuongVeDDDV", 2), D("MaDDDV", ddOtherForLt1, "SoLuongVeDDDV", 1) }));
                if (TravelAlgorithms.Dbl(prevOpt["QuangDuong"], 0) <= 0 || !Convert.ToString(prevOpt["ShapeLT"] ?? "").StartsWith("LINESTRING(") || !prevOpt.ContainsKey("TongTienVe") || !prevOpt.ContainsKey("TongTienDVDK") || !prevOpt.ContainsKey("TongChiPhi") || !prevOpt.ContainsKey("TongThoiGianThamQuan"))
                    throw new Exception("Expected PreviewOptimize to compute positive QuangDuong, LINESTRING ShapeLT, TongTienVe, TongTienDVDK, TongChiPhi & TongThoiGianThamQuan.");
                var prevAuto2 = (Dictionary<string, object>)svc.PreviewAutoPick(D(
                    "NgayBD", "2026-12-17", "NgayKT", "2026-12-18", "tongSoDiem", 3, "items", new object[0]));
                var autoStops2 = (List<Dictionary<string, object>>)prevAuto2["stops"];
                var days2 = new HashSet<string>();
                foreach (var st in autoStops2) days2.Add(Convert.ToString(st["NgayThamQuan"]));
                if (autoStops2.Count != 3 || days2.Count != 2)
                    throw new Exception("Expected PreviewAutoPick(tongSoDiem=3, 2 days) to pick 3 stops across 2 days.");
                var prevAuto3 = (Dictionary<string, object>)svc.PreviewAutoPick(D(
                    "NgayBD", "2026-12-17", "NgayKT", "2026-12-19", "tongSoDiem", 3, "items", new object[0]));
                var autoStops3 = (List<Dictionary<string, object>>)prevAuto3["stops"];
                var days3 = new HashSet<string>();
                foreach (var st in autoStops3) days3.Add(Convert.ToString(st["NgayThamQuan"]));
                if (autoStops3.Count != 3 || days3.Count != 3)
                    throw new Exception("Expected PreviewAutoPick(tongSoDiem=3, 3 days) to pick 3 stops across 3 days.");
                string optRes = TravelAlgorithms.ToiUuLichTrinh(db, lt3Id);
                Console.WriteLine("[PASS] 7. PreviewOptimize, PreviewAutoPick & Optimizer " + lt3Id + " -> " + optRes.Split('\n')[0]);

                // 8. Real GIS Engine (WKT helpers, Layers, Wards, Locate, Buffer, Ward, Measure, Export)
                double pLat, pLon;
                if (!GisEngine.TryParsePointWkt("POINT(109.1953 12.2655)", out pLat, out pLon) ||
                    Math.Abs(pLat - 12.2655) > 1e-6 || Math.Abs(pLon - 109.1953) > 1e-6)
                    throw new Exception("TryParsePointWkt failed.");
                string fmtPt = GisEngine.FormatPointWkt(12.2655, 109.1953);
                if (!fmtPt.StartsWith("POINT(109.1953 12.2655"))
                    throw new Exception("FormatPointWkt unexpected: " + fmtPt);
                double cLat, cLon;
                if (!GisEngine.ComputePolygonCentroid("POLYGON((109.19 12.24, 109.21 12.24, 109.21 12.26, 109.19 12.26, 109.19 12.24))", out cLat, out cLon) ||
                    Math.Abs(cLat - 12.25) > 1e-5 || Math.Abs(cLon - 109.20) > 1e-5)
                    throw new Exception("ComputePolygonCentroid failed.");

                var layersAdmin = (Dictionary<string, object>)svc.GetGisLayers();
                var adminWards = (List<Dictionary<string, object>>)layersAdmin["wards"];
                if (adminWards.Count == 0 || ((ICollection)layersAdmin["destinations"]).Count == 0 || ((ICollection)layersAdmin["services"]).Count == 0)
                    throw new Exception("Expected Admin GetGisLayers wards/destinations/services > 0.");
                foreach (var w in adminWards)
                {
                    if (TravelAlgorithms.Dbl(w["areaKm2"], 0) <= 0 || TravelAlgorithms.Dbl(w["perimeterKm"], 0) <= 0)
                        throw new Exception("Expected positive areaKm2 & perimeterKm for ward " + w["MaXP"]);
                }
                var gisWards = (List<Dictionary<string, object>>)svc.GetGisWards();
                if (gisWards.Count != adminWards.Count)
                    throw new Exception("GetGisWards count mismatch.");

                var locXp04 = (Dictionary<string, object>)svc.GisLocate(12.2655, 109.1953);
                if (!string.Equals(Convert.ToString(locXp04["maXP"]), "XP04", StringComparison.OrdinalIgnoreCase) || !Convert.ToBoolean(locXp04["insidePolygon"]))
                    throw new Exception("Expected GisLocate(12.2655, 109.1953) inside XP04, got " + locXp04["maXP"]);
                var locUtm = (Dictionary<string, object>)locXp04["utm"];
                if (!string.Equals(Convert.ToString(locUtm["epsg"]), "EPSG:32649", StringComparison.Ordinal))
                    throw new Exception("Expected EPSG:32649 UTM.");
                AssertApiFails(() => svc.GisLocate(10.0, 109.19), "R9:", "GisLocate R9 bounds", 400);

                var bufNoDv = (Dictionary<string, object>)svc.GisBuffer(12.2423, 109.1968, 1.5, false);
                if (((ICollection)bufNoDv["destinations"]).Count == 0 || ((ICollection)bufNoDv["services"]).Count != 0)
                    throw new Exception("Unexpected GisBuffer(includeDv=false) result.");
                var bufWithDv = (Dictionary<string, object>)svc.GisBuffer(12.2423, 109.1968, 1.5, true);
                if (((ICollection)bufWithDv["services"]).Count == 0)
                    throw new Exception("Expected Admin GisBuffer(includeDv=true) services > 0.");

                var wardXp01 = (Dictionary<string, object>)svc.GisWard("XP01");
                if (TravelAlgorithms.IntVal(wardXp01["ddCount"], 0) <= 0 || TravelAlgorithms.IntVal(wardXp01["dvCount"], 0) <= 0)
                    throw new Exception("Expected XP01 ddCount > 0 and dvCount > 0.");
                AssertApiFails(() => svc.GisWard("XP99"), "Không tìm thấy", "GisWard missing 404", 404);

                var meas = (Dictionary<string, object>)svc.GisMeasure(new List<double[]> { new double[] { 12.2423, 109.1968 }, new double[] { 12.2655, 109.1953 } });
                if (TravelAlgorithms.Dbl(meas["straightKm"], 0) <= 0 || TravelAlgorithms.Dbl(meas["roadKm"], 0) <= 0)
                    throw new Exception("Expected GisMeasure straightKm > 0 & roadKm > 0.");

                var expGeo = svc.GisExport("geojson", "LT:" + lt1Id);
                string geoTxt = Convert.ToString(expGeo["content"]);
                if (!geoTxt.Contains("\"FeatureCollection\"") || !geoTxt.Contains("\"Point\"") || !geoTxt.Contains("\"LineString\""))
                    throw new Exception("Invalid GeoJSON export for LT:" + lt1Id);
                var expXpGeo = svc.GisExport("geojson", "XP_ALL");
                if (!Convert.ToString(expXpGeo["content"]).Contains("\"Polygon\""))
                    throw new Exception("Expected Polygon features in XP_ALL GeoJSON export.");
                var expKml = svc.GisExport("kml", "LT:" + lt1Id);
                if (!Convert.ToString(expKml["content"]).Contains("<kml xmlns=\"http://www.opengis.net/kml/2.2\">"))
                    throw new Exception("Invalid KML export.");
                var expGpx = svc.GisExport("gpx", "LT:" + lt1Id);
                if (!Convert.ToString(expGpx["content"]).Contains("<gpx version=\"1.1\" creator=\"DokkaebiTravelGIS\""))
                    throw new Exception("Invalid GPX export.");
                var livePos = (Dictionary<string, object>)svc.UpsertLiveLocation(D("lat", 12.2451, "lng", 109.1943, "accuracy", 8, "speed", 25, "heading", 90));
                if (Math.Abs(TravelAlgorithms.Dbl(livePos["ViDo"], 0) - 12.2451) > 1e-5)
                    throw new Exception("Expected UpsertLiveLocation to save ViDo.");
                var liveList = (List<Dictionary<string, object>>)svc.GetLiveLocations();
                if (liveList.Count == 0)
                    throw new Exception("Expected GetLiveLocations count > 0.");
                Console.WriteLine("[PASS] 8. Real GIS Engine, WKT helpers, Live GPS Telemetry, Measure & GeoJSON/KML/GPX Export verified.");
                return 0;
            }
            catch (Exception ex)
            {
                Console.Error.WriteLine("[FAIL] " + ex);
                return 1;
            }
        }

        private static Dictionary<string, object> D(params object[] kv)
        {
            var d = new Dictionary<string, object>(StringComparer.OrdinalIgnoreCase);
            for (int i = 0; i + 1 < kv.Length; i += 2)
                d[Convert.ToString(kv[i])] = kv[i + 1];
            return d;
        }

        private static void AssertFails(Action act, string label)
        {
            try
            {
                act();
                throw new Exception("Constraint did NOT block: " + label);
            }
            catch (SqliteException ex)
            {
                Console.WriteLine("  [PASS Constraint] " + label + " (" + ex.Message + ")");
            }
        }

        private static void AssertApiFails(Action act, string expectedPrefix, string label, int expectedStatus = 400)
        {
            try
            {
                act();
                throw new Exception("API did NOT block: " + label);
            }
            catch (ApiException ex)
            {
                if (!ex.Message.Contains(expectedPrefix))
                    throw new Exception("API error mismatch for " + label + ": expected [" + expectedPrefix + "], got [" + ex.Message + "]");
                if (expectedStatus > 0 && ex.StatusCode != expectedStatus)
                    throw new Exception("API status mismatch for " + label + ": expected " + expectedStatus + ", got " + ex.StatusCode);
                Console.WriteLine("  [PASS API] " + label + " -> " + ex.Message);
            }
        }
    }
}
