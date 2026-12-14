using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Net;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Windows.Forms;
using Microsoft.Win32;

[assembly: AssemblyTitle("Dokkaebi Travel")]
[assembly: AssemblyDescription("Hệ thống tối ưu hóa lịch trình cá nhân - Công ty TNHH Dokkaebi Travel")]
[assembly: AssemblyCompany("Công ty TNHH Dokkaebi Travel")]
[assembly: AssemblyProduct("Dokkaebi Travel")]
[assembly: AssemblyCopyright("Copyright © Dokkaebi Travel Nha Trang")]
[assembly: AssemblyVersion("1.0.0.0")]
[assembly: AssemblyFileVersion("1.0.0.0")]

namespace DokkaebiLauncher
{
    internal static class Program
    {
        [DllImport("user32.dll")]
        private static extern bool SetProcessDPIAware();

        [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
        private static extern bool DeleteFileW(string lpFileName);

        private const string OfficialSupportUrl =
            "https://support.microsoft.com/vi-vn/office/t%E1%BA%A3i-xu%E1%BB%91ng-v%C3%A0-c%C3%A0i-%C4%91%E1%BA%B7t-microsoft-365-access-runtime-185c5a32-8ba9-491e-ac76-91cbe3ea09c9";

        private const string DirectRuntimeX64Url =
            "https://c2rsetup.officeapps.live.com/c2r/download.aspx?ProductreleaseID=AccessRuntimeRetail&platform=x64&language=vi-vn&version=O16GA";

        [STAThread]
        private static int Main(string[] args)
        {
            try { SetProcessDPIAware(); } catch { }
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);

            string appDir = AppDomain.CurrentDomain.BaseDirectory.TrimEnd('\\', '/');
            string accdbPath = Path.Combine(appDir, "DokkaebiTravel.accdb");

            if (!File.Exists(accdbPath))
            {
                MessageBox.Show(
                    "Không tìm thấy tệp cơ sở dữ liệu:\n" + accdbPath + "\n\nVui lòng cài đặt lại phần mềm Dokkaebi Travel.",
                    "Dokkaebi Travel - Lỗi khởi động",
                    MessageBoxButtons.OK,
                    MessageBoxIcon.Error);
                return 2;
            }

            try
            {
                string backupDir = Path.Combine(appDir, "Backup");
                if (!Directory.Exists(backupDir)) Directory.CreateDirectory(backupDir);
            }
            catch { }

            UnblockMotw(appDir);
            RegisterAccessTrustedLocation(appDir);

            // Neu chi chay che do --check-only (phuc vu kiem thu bo cai)
            if (args != null && args.Length > 0 && string.Equals(args[0], "--check", StringComparison.OrdinalIgnoreCase))
            {
                string found = FindMsAccessExe();
                Console.WriteLine("APP_DIR=" + appDir);
                Console.WriteLine("ACCDB_EXISTS=" + File.Exists(accdbPath));
                Console.WriteLine("MSACCESS=" + (found ?? "NONE"));
                return string.IsNullOrEmpty(found) ? 1 : 0;
            }

            string msaccess = FindMsAccessExe();
            if (!string.IsNullOrEmpty(msaccess) && File.Exists(msaccess))
            {
                try
                {
                    ProcessStartInfo psi = new ProcessStartInfo();
                    psi.FileName = msaccess;
                    psi.Arguments = "\"" + accdbPath + "\"";
                    psi.WorkingDirectory = appDir;
                    psi.UseShellExecute = false;
                    Process.Start(psi);
                    return 0;
                }
                catch (Exception ex)
                {
                    MessageBox.Show(
                        "Không thể khởi chạy Microsoft Access:\n" + ex.Message,
                        "Dokkaebi Travel",
                        MessageBoxButtons.OK,
                        MessageBoxIcon.Error);
                    return 3;
                }
            }

            // Neu may chua co MS Access -> hien hop thoai huong dan tai Microsoft 365 Access Runtime mien phi
            using (Form dlg = BuildMissingAccessDialog(appDir))
            {
                Application.Run(dlg);
            }
            return 1;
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

        public static void RegisterAccessTrustedLocation(string appDir)
        {
            string folderPath = appDir.EndsWith("\\") ? appDir : (appDir + "\\");
            string[] versions = new string[] { "16.0", "15.0", "14.0", "12.0" };
            foreach (string ver in versions)
            {
                try
                {
                    string baseKeyPath = @"Software\Microsoft\Office\" + ver + @"\Access\Security";
                    using (RegistryKey secKey = Registry.CurrentUser.CreateSubKey(baseKeyPath))
                    {
                        if (secKey != null)
                        {
                            // Cho phep VBA chay muot trong Trusted Location
                            if (secKey.GetValue("VBAWarnings") == null)
                                secKey.SetValue("VBAWarnings", 2, RegistryValueKind.DWord);
                        }
                    }

                    string tlRootPath = baseKeyPath + @"\Trusted Locations";
                    using (RegistryKey tlRoot = Registry.CurrentUser.CreateSubKey(tlRootPath))
                    {
                        if (tlRoot != null)
                        {
                            tlRoot.SetValue("AllowNetworkLocations", 1, RegistryValueKind.DWord);
                        }
                    }

                    using (RegistryKey locKey = Registry.CurrentUser.CreateSubKey(tlRootPath + @"\DokkaebiTravel"))
                    {
                        if (locKey != null)
                        {
                            locKey.SetValue("Path", folderPath, RegistryValueKind.String);
                            locKey.SetValue("AllowSubfolders", 1, RegistryValueKind.DWord);
                            locKey.SetValue("Description", "Dokkaebi Travel Nha Trang", RegistryValueKind.String);
                            locKey.SetValue("Date", DateTime.Now.ToString("dd/MM/yyyy HH:mm"), RegistryValueKind.String);
                        }
                    }
                }
                catch { }
            }
        }

        public static string FindMsAccessExe()
        {
            // 1. Tim trong Registry App Paths
            RegistryKey[] roots = new RegistryKey[] { Registry.LocalMachine, Registry.CurrentUser };
            foreach (RegistryKey root in roots)
            {
                try
                {
                    using (RegistryKey k = root.OpenSubKey(@"SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\MSACCESS.EXE"))
                    {
                        if (k != null)
                        {
                            string val = k.GetValue("") as string;
                            if (!string.IsNullOrEmpty(val))
                            {
                                val = val.Trim('"');
                                if (File.Exists(val)) return val;
                            }
                        }
                    }
                }
                catch { }
            }

            // 2. Tim trong cac duong dan Office / Access Runtime pho bien (64-bit & 32-bit)
            string pf64 = Environment.GetEnvironmentVariable("ProgramW6432") ?? Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles);
            string pf86 = Environment.GetEnvironmentVariable("ProgramFiles(x86)") ?? Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86);
            string[] relPaths = new string[]
            {
                @"Microsoft Office\root\Office16\MSACCESS.EXE",
                @"Microsoft Office\Office16\MSACCESS.EXE",
                @"Microsoft Office\root\Office15\MSACCESS.EXE",
                @"Microsoft Office\Office15\MSACCESS.EXE",
                @"Microsoft Office\Office14\MSACCESS.EXE"
            };
            foreach (string baseDir in new string[] { pf64, pf86 })
            {
                if (string.IsNullOrEmpty(baseDir)) continue;
                foreach (string rel in relPaths)
                {
                    string candidate = Path.Combine(baseDir, rel);
                    if (File.Exists(candidate)) return candidate;
                }
            }
            return null;
        }

        private static Form BuildMissingAccessDialog(string appDir)
        {
            Form f = new Form();
            f.Text = "Dokkaebi Travel — Cần cài đặt bộ chạy Microsoft Access Runtime";
            f.ClientSize = new Size(560, 320);
            f.FormBorderStyle = FormBorderStyle.FixedDialog;
            f.MaximizeBox = false;
            f.MinimizeBox = false;
            f.StartPosition = FormStartPosition.CenterScreen;
            f.BackColor = Color.FromArgb(244, 247, 251);
            f.Font = new Font("Segoe UI", 9.5f, FontStyle.Regular);

            string icoPath = Path.Combine(appDir, @"assets\dokkaebi.ico");
            if (File.Exists(icoPath))
            {
                try { f.Icon = new Icon(icoPath); } catch { }
            }

            Panel header = new Panel();
            header.Dock = DockStyle.Top;
            header.Height = 76;
            header.BackColor = Color.FromArgb(31, 78, 121);
            f.Controls.Add(header);

            Label lblTitle = new Label();
            lblTitle.Text = "CẦN BỘ CHẠY MICROSOFT ACCESS RUNTIME";
            lblTitle.ForeColor = Color.White;
            lblTitle.Font = new Font("Segoe UI", 12.5f, FontStyle.Bold);
            lblTitle.AutoSize = false;
            lblTitle.Bounds = new Rectangle(20, 14, 520, 28);
            header.Controls.Add(lblTitle);

            Label lblSub = new Label();
            lblSub.Text = "Hệ thống tối ưu hóa lịch trình cá nhân — Công ty TNHH Dokkaebi Travel";
            lblSub.ForeColor = Color.FromArgb(215, 232, 248);
            lblSub.Font = new Font("Segoe UI", 9f);
            lblSub.AutoSize = false;
            lblSub.Bounds = new Rectangle(20, 44, 520, 22);
            header.Controls.Add(lblSub);

            Label lblMsg = new Label();
            lblMsg.Text =
                "Máy tính này hiện chưa cài đặt Microsoft Access.\r\n\r\n" +
                "Để chạy phần mềm Dokkaebi Travel hoàn toàn miễn phí (không cần mua bản quyền Office), " +
                "bạn chỉ cần tải và cài đặt bộ chạy chính thức Microsoft 365 Access Runtime từ Microsoft, " +
                "sau đó mở lại biểu tượng Dokkaebi Travel trên màn hình.";
            lblMsg.Bounds = new Rectangle(24, 96, 512, 110);
            lblMsg.ForeColor = Color.FromArgb(35, 45, 58);
            f.Controls.Add(lblMsg);

            Label lblStatus = new Label();
            lblStatus.Text = "";
            lblStatus.Bounds = new Rectangle(24, 210, 512, 24);
            lblStatus.ForeColor = Color.FromArgb(31, 78, 121);
            lblStatus.Font = new Font("Segoe UI", 9f, FontStyle.Bold);
            f.Controls.Add(lblStatus);

            Button btnAuto = new Button();
            btnAuto.Text = "⬇ Tải & Cài đặt Access Runtime (Miễn phí)";
            btnAuto.Bounds = new Rectangle(24, 248, 275, 42);
            btnAuto.BackColor = Color.FromArgb(242, 140, 40);
            btnAuto.ForeColor = Color.White;
            btnAuto.FlatStyle = FlatStyle.Flat;
            btnAuto.FlatAppearance.BorderSize = 0;
            btnAuto.Font = new Font("Segoe UI", 9.5f, FontStyle.Bold);
            btnAuto.Cursor = Cursors.Hand;
            btnAuto.Click += delegate
            {
                btnAuto.Enabled = false;
                lblStatus.Text = "Đang tải bộ cài Access Runtime chính thức từ Microsoft...";
                f.Refresh();
                try
                {
                    ServicePointManager.SecurityProtocol = (SecurityProtocolType)3072; // TLS 1.2
                    string tmpExe = Path.Combine(Path.GetTempPath(), "MicrosoftAccessRuntime_x64.exe");
                    using (WebClient wc = new WebClient())
                    {
                        wc.DownloadFile(DirectRuntimeX64Url, tmpExe);
                    }
                    lblStatus.Text = "Đang khởi chạy trình cài đặt Microsoft Access Runtime...";
                    Process.Start(new ProcessStartInfo(tmpExe) { UseShellExecute = true });
                    f.Close();
                }
                catch
                {
                    lblStatus.Text = "Đang mở trang tải chính thức của Microsoft trên trình duyệt...";
                    try { Process.Start(new ProcessStartInfo(OfficialSupportUrl) { UseShellExecute = true }); } catch { }
                    btnAuto.Enabled = true;
                }
            };
            f.Controls.Add(btnAuto);

            Button btnWeb = new Button();
            btnWeb.Text = "Mở trang tải Microsoft";
            btnWeb.Bounds = new Rectangle(310, 248, 150, 42);
            btnWeb.BackColor = Color.FromArgb(31, 78, 121);
            btnWeb.ForeColor = Color.White;
            btnWeb.FlatStyle = FlatStyle.Flat;
            btnWeb.FlatAppearance.BorderSize = 0;
            btnWeb.Cursor = Cursors.Hand;
            btnWeb.Click += delegate
            {
                try { Process.Start(new ProcessStartInfo(OfficialSupportUrl) { UseShellExecute = true }); } catch { }
            };
            f.Controls.Add(btnWeb);

            Button btnClose = new Button();
            btnClose.Text = "Đóng";
            btnClose.Bounds = new Rectangle(470, 248, 66, 42);
            btnClose.BackColor = Color.FromArgb(130, 140, 152);
            btnClose.ForeColor = Color.White;
            btnClose.FlatStyle = FlatStyle.Flat;
            btnClose.FlatAppearance.BorderSize = 0;
            btnClose.Click += delegate { f.Close(); };
            f.Controls.Add(btnClose);

            return f;
        }
    }
}
