using System;
using System.ComponentModel;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.IO.Compression;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Threading;
using System.Windows.Forms;
using Microsoft.Win32;

[assembly: AssemblyTitle("Trình cài đặt Dokkaebi Travel")]
[assembly: AssemblyDescription("Bộ cài đặt tự động Hệ thống tối ưu hóa lịch trình cá nhân Dokkaebi Travel")]
[assembly: AssemblyCompany("Công ty TNHH Dokkaebi Travel")]
[assembly: AssemblyProduct("Dokkaebi Travel Setup")]
[assembly: AssemblyCopyright("Copyright © Dokkaebi Travel Nha Trang")]
[assembly: AssemblyVersion("1.0.0.0")]
[assembly: AssemblyFileVersion("1.0.0.0")]

namespace DokkaebiSetup
{
    internal static class Program
    {
        [DllImport("user32.dll")]
        private static extern bool SetProcessDPIAware();

        [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
        public static extern bool DeleteFileW(string lpFileName);

        [STAThread]
        private static int Main(string[] args)
        {
            try { SetProcessDPIAware(); } catch { }
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);

            bool silent = false;
            bool createDesktop = true;
            bool createStartMenu = true;
            bool registerUninstall = true;
            bool autoLaunch = true;
            string targetDir = Path.Combine(
                Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                @"Programs\DokkaebiTravel");

            if (args != null)
            {
                foreach (string a in args)
                {
                    if (string.Equals(a, "/S", StringComparison.OrdinalIgnoreCase) ||
                        string.Equals(a, "/SILENT", StringComparison.OrdinalIgnoreCase) ||
                        string.Equals(a, "/QUIET", StringComparison.OrdinalIgnoreCase))
                    {
                        silent = true;
                        autoLaunch = false;
                    }
                    else if (a.StartsWith("/DIR=", StringComparison.OrdinalIgnoreCase))
                    {
                        targetDir = a.Substring(5).Trim('"');
                    }
                    else if (string.Equals(a, "/NODESKTOP", StringComparison.OrdinalIgnoreCase))
                    {
                        createDesktop = false;
                    }
                    else if (string.Equals(a, "/NOSTARTMENU", StringComparison.OrdinalIgnoreCase))
                    {
                        createStartMenu = false;
                    }
                    else if (string.Equals(a, "/NOREG", StringComparison.OrdinalIgnoreCase))
                    {
                        registerUninstall = false;
                    }
                    else if (string.Equals(a, "/NOLAUNCH", StringComparison.OrdinalIgnoreCase))
                    {
                        autoLaunch = false;
                    }
                    else if (string.Equals(a, "/LAUNCH", StringComparison.OrdinalIgnoreCase))
                    {
                        autoLaunch = true;
                    }
                }
            }

            if (silent)
            {
                try
                {
                    InstallEngine.RunInstall(targetDir, createDesktop, createStartMenu, registerUninstall, null);
                    if (autoLaunch)
                    {
                        string exe = Path.Combine(targetDir, "DokkaebiTravel.exe");
                        if (File.Exists(exe))
                            Process.Start(new ProcessStartInfo(exe) { WorkingDirectory = targetDir, UseShellExecute = true });
                    }
                    return 0;
                }
                catch (Exception ex)
                {
                    Console.Error.WriteLine("INSTALL_ERROR: " + ex.Message);
                    return 1;
                }
            }

            Application.Run(new SetupForm(targetDir));
            return 0;
        }
    }

    internal static class InstallEngine
    {
        public static void RunInstall(
            string targetDir,
            bool createDesktop,
            bool createStartMenu,
            bool registerUninstall,
            Action<int, string> onProgress)
        {
            targetDir = Path.GetFullPath(targetDir).TrimEnd('\\', '/');
            if (!Directory.Exists(targetDir))
                Directory.CreateDirectory(targetDir);

            string backupDir = Path.Combine(targetDir, "Backup");
            if (!Directory.Exists(backupDir))
                Directory.CreateDirectory(backupDir);

            if (onProgress != null) onProgress(5, "Đang chuẩn bị giải nén gói phần mềm Dokkaebi Travel...");

            long totalBytes = 0;
            using (Stream res = Assembly.GetExecutingAssembly().GetManifestResourceStream("PayloadZip"))
            {
                if (res == null)
                    throw new InvalidOperationException("Không tìm thấy gói dữ liệu PayloadZip bên trong bộ cài đặt.");

                using (ZipArchive archive = new ZipArchive(res, ZipArchiveMode.Read))
                {
                    int totalEntries = Math.Max(1, archive.Entries.Count);
                    int idx = 0;
                    foreach (ZipArchiveEntry entry in archive.Entries)
                    {
                        idx++;
                        string relPath = entry.FullName.Replace('/', '\\').TrimStart('\\');
                        if (string.IsNullOrEmpty(relPath)) continue;

                        string destPath = Path.Combine(targetDir, relPath);
                        if (string.IsNullOrEmpty(entry.Name))
                        {
                            if (!Directory.Exists(destPath))
                                Directory.CreateDirectory(destPath);
                            continue;
                        }

                        string parent = Path.GetDirectoryName(destPath);
                        if (!string.IsNullOrEmpty(parent) && !Directory.Exists(parent))
                            Directory.CreateDirectory(parent);

                        using (Stream inStream = entry.Open())
                        using (FileStream outStream = new FileStream(destPath, FileMode.Create, FileAccess.Write, FileShare.None))
                        {
                            inStream.CopyTo(outStream);
                            totalBytes += outStream.Length;
                        }

                        try { Program.DeleteFileW(destPath + ":Zone.Identifier"); } catch { }

                        int pct = 8 + (int)((idx * 78.0) / totalEntries);
                        if (onProgress != null && (idx % 5 == 0 || idx == totalEntries))
                        {
                            onProgress(pct, "Đang cài đặt: " + entry.Name);
                        }
                    }
                }
            }

            string exePath = Path.Combine(targetDir, "DokkaebiTravel.exe");
            string uninstPath = Path.Combine(targetDir, "Uninstall.exe");
            string icoPath = Path.Combine(targetDir, @"assets\dokkaebi.ico");

            if (createDesktop)
            {
                if (onProgress != null) onProgress(91, "Đang tạo biểu tượng ngoài màn hình Desktop...");
                string desktopLnk = Path.Combine(
                    Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory),
                    "Dokkaebi Travel.lnk");
                CreateShortcut(
                    desktopLnk,
                    exePath,
                    targetDir,
                    icoPath,
                    "Hệ thống tối ưu hóa lịch trình du lịch cá nhân - Dokkaebi Travel Nha Trang");
            }

            if (createStartMenu)
            {
                if (onProgress != null) onProgress(95, "Đang tạo lối tắt trong Start Menu...");
                string smDir = Path.Combine(
                    Environment.GetFolderPath(Environment.SpecialFolder.Programs),
                    "Dokkaebi Travel");
                if (!Directory.Exists(smDir)) Directory.CreateDirectory(smDir);

                CreateShortcut(
                    Path.Combine(smDir, "Dokkaebi Travel.lnk"),
                    exePath,
                    targetDir,
                    icoPath,
                    "Mở phần mềm Dokkaebi Travel");

                if (File.Exists(uninstPath))
                {
                    CreateShortcut(
                        Path.Combine(smDir, "Gỡ cài đặt Dokkaebi Travel.lnk"),
                        uninstPath,
                        targetDir,
                        icoPath,
                        "Gỡ cài đặt Dokkaebi Travel khỏi máy tính");
                }
            }

            if (registerUninstall)
            {
                if (onProgress != null) onProgress(98, "Đang đăng ký thông tin ứng dụng với Windows...");
                RegisterWindowsUninstall(targetDir, exePath, uninstPath, icoPath, (int)Math.Max(1024, totalBytes / 1024));
            }

            if (onProgress != null) onProgress(100, "✓ Cài đặt phần mềm Dokkaebi Travel hoàn tất!");
        }

        private static void RegisterWindowsUninstall(string targetDir, string exePath, string uninstPath, string icoPath, int sizeKb)
        {
            try
            {
                using (RegistryKey k = Registry.CurrentUser.CreateSubKey(@"Software\Microsoft\Windows\CurrentVersion\Uninstall\DokkaebiTravel"))
                {
                    if (k != null)
                    {
                        k.SetValue("DisplayName", "Dokkaebi Travel — Hệ thống tối ưu hóa lịch trình cá nhân", RegistryValueKind.String);
                        k.SetValue("DisplayIcon", File.Exists(icoPath) ? icoPath : exePath, RegistryValueKind.String);
                        k.SetValue("DisplayVersion", "1.0.0", RegistryValueKind.String);
                        k.SetValue("Publisher", "Công ty TNHH Dokkaebi Travel", RegistryValueKind.String);
                        k.SetValue("InstallLocation", targetDir, RegistryValueKind.String);
                        k.SetValue("UninstallString", "\"" + uninstPath + "\"", RegistryValueKind.String);
                        k.SetValue("QuietUninstallString", "\"" + uninstPath + "\" /S", RegistryValueKind.String);
                        k.SetValue("EstimatedSize", sizeKb, RegistryValueKind.DWord);
                        k.SetValue("NoModify", 1, RegistryValueKind.DWord);
                        k.SetValue("NoRepair", 1, RegistryValueKind.DWord);
                    }
                }
            }
            catch { }
        }

        private static void CreateShortcut(string lnkPath, string targetPath, string workDir, string iconPath, string description)
        {
            try
            {
                Type t = Type.GetTypeFromProgID("WScript.Shell");
                if (t == null) return;
                object shell = Activator.CreateInstance(t);
                object sc = t.InvokeMember("CreateShortcut", BindingFlags.InvokeMethod, null, shell, new object[] { lnkPath });
                Type st = sc.GetType();
                st.InvokeMember("TargetPath", BindingFlags.SetProperty, null, sc, new object[] { targetPath });
                st.InvokeMember("WorkingDirectory", BindingFlags.SetProperty, null, sc, new object[] { workDir });
                if (!string.IsNullOrEmpty(iconPath) && File.Exists(iconPath))
                    st.InvokeMember("IconLocation", BindingFlags.SetProperty, null, sc, new object[] { iconPath + ",0" });
                if (!string.IsNullOrEmpty(description))
                    st.InvokeMember("Description", BindingFlags.SetProperty, null, sc, new object[] { description });
                st.InvokeMember("Save", BindingFlags.InvokeMethod, null, sc, null);
            }
            catch { }
        }
    }

    internal sealed class SetupForm : Form
    {
        private readonly TextBox txtDir;
        private readonly Button btnBrowse;
        private readonly CheckBox chkDesktop;
        private readonly CheckBox chkStartMenu;
        private readonly CheckBox chkLaunch;
        private readonly ProgressBar pb;
        private readonly Label lblStatus;
        private readonly Button btnInstall;
        private readonly Button btnCancel;
        private bool installed = false;
        private bool installing = false;

        public SetupForm(string defaultDir)
        {
            this.Text = "Cài đặt phần mềm Dokkaebi Travel v1.0";
            this.ClientSize = new Size(620, 468);
            this.FormBorderStyle = FormBorderStyle.FixedDialog;
            this.MaximizeBox = false;
            this.StartPosition = FormStartPosition.CenterScreen;
            this.BackColor = Color.FromArgb(242, 246, 251);
            this.Font = new Font("Segoe UI", 9.5f, FontStyle.Regular);

            try
            {
                this.Icon = Icon.ExtractAssociatedIcon(Assembly.GetExecutingAssembly().Location);
            }
            catch { }

            // Header Navy
            Panel header = new Panel();
            header.Bounds = new Rectangle(0, 0, 620, 88);
            header.BackColor = Color.FromArgb(31, 78, 121);
            this.Controls.Add(header);

            Panel accentBar = new Panel();
            accentBar.Bounds = new Rectangle(0, 88, 620, 4);
            accentBar.BackColor = Color.FromArgb(242, 140, 40);
            this.Controls.Add(accentBar);

            PictureBox picLogo = new PictureBox();
            picLogo.Bounds = new Rectangle(20, 14, 60, 60);
            picLogo.SizeMode = PictureBoxSizeMode.Zoom;
            try
            {
                using (Stream s = Assembly.GetExecutingAssembly().GetManifestResourceStream("LogoPng"))
                {
                    if (s != null) picLogo.Image = Image.FromStream(s);
                }
            }
            catch { }
            header.Controls.Add(picLogo);

            Label lblTitle = new Label();
            lblTitle.Text = "CÀI ĐẶT HỆ THỐNG DOKKAEBI TRAVEL";
            lblTitle.ForeColor = Color.White;
            lblTitle.Font = new Font("Segoe UI", 13.5f, FontStyle.Bold);
            lblTitle.Bounds = new Rectangle(94, 16, 505, 30);
            header.Controls.Add(lblTitle);

            Label lblSub = new Label();
            lblSub.Text = "Phần mềm tối ưu hóa lịch trình du lịch cá nhân • 37 Tô Hiến Thành, TP. Nha Trang";
            lblSub.ForeColor = Color.FromArgb(215, 233, 248);
            lblSub.Font = new Font("Segoe UI", 9f, FontStyle.Regular);
            lblSub.Bounds = new Rectangle(96, 48, 505, 22);
            header.Controls.Add(lblSub);

            // Card noi dung chinh
            Panel card = new Panel();
            card.Bounds = new Rectangle(20, 108, 580, 290);
            card.BackColor = Color.White;
            card.BorderStyle = BorderStyle.FixedSingle;
            this.Controls.Add(card);

            // Badge xac nhan phan mem doc lap
            Panel badge = new Panel();
            badge.Bounds = new Rectangle(18, 16, 542, 38);
            badge.BackColor = Color.FromArgb(231, 246, 237);
            Label lblBadge = new Label();
            lblBadge.Bounds = new Rectangle(12, 8, 518, 22);
            lblBadge.Font = new Font("Segoe UI", 9f, FontStyle.Bold);
            lblBadge.ForeColor = Color.FromArgb(30, 118, 68);
            lblBadge.Text = "✓ Phần mềm Windows độc lập — Không cần cài Microsoft Access hoặc Office!";
            badge.Controls.Add(lblBadge);
            card.Controls.Add(badge);

            Label lblDir = new Label();
            lblDir.Text = "Thư mục cài đặt phần mềm:";
            lblDir.Font = new Font("Segoe UI", 9.5f, FontStyle.Bold);
            lblDir.ForeColor = Color.FromArgb(31, 78, 121);
            lblDir.Bounds = new Rectangle(18, 66, 300, 22);
            card.Controls.Add(lblDir);

            txtDir = new TextBox();
            txtDir.Text = defaultDir;
            txtDir.Bounds = new Rectangle(18, 92, 440, 28);
            txtDir.Font = new Font("Segoe UI", 9.5f);
            card.Controls.Add(txtDir);

            btnBrowse = new Button();
            btnBrowse.Text = "Chọn...";
            btnBrowse.Bounds = new Rectangle(466, 90, 94, 30);
            btnBrowse.BackColor = Color.FromArgb(46, 117, 182);
            btnBrowse.ForeColor = Color.White;
            btnBrowse.FlatStyle = FlatStyle.Flat;
            btnBrowse.FlatAppearance.BorderSize = 0;
            btnBrowse.Cursor = Cursors.Hand;
            btnBrowse.Click += delegate
            {
                using (FolderBrowserDialog fbd = new FolderBrowserDialog())
                {
                    fbd.Description = "Chọn thư mục cài đặt phần mềm Dokkaebi Travel:";
                    fbd.SelectedPath = txtDir.Text;
                    if (fbd.ShowDialog(this) == DialogResult.OK)
                    {
                        string sel = fbd.SelectedPath;
                        if (!sel.EndsWith("DokkaebiTravel", StringComparison.OrdinalIgnoreCase))
                            sel = Path.Combine(sel, "DokkaebiTravel");
                        txtDir.Text = sel;
                    }
                }
            };
            card.Controls.Add(btnBrowse);

            chkDesktop = new CheckBox();
            chkDesktop.Text = "Tạo biểu tượng Dokkaebi Travel ngoài màn hình nền (Desktop)";
            chkDesktop.Checked = true;
            chkDesktop.Bounds = new Rectangle(20, 132, 535, 24);
            card.Controls.Add(chkDesktop);

            chkStartMenu = new CheckBox();
            chkStartMenu.Text = "Thêm lối tắt vào Start Menu và danh sách Ứng dụng Windows";
            chkStartMenu.Checked = true;
            chkStartMenu.Bounds = new Rectangle(20, 160, 535, 24);
            card.Controls.Add(chkStartMenu);

            chkLaunch = new CheckBox();
            chkLaunch.Text = "Mở phần mềm Dokkaebi Travel ngay sau khi cài đặt hoàn tất";
            chkLaunch.Checked = true;
            chkLaunch.Bounds = new Rectangle(20, 188, 535, 24);
            card.Controls.Add(chkLaunch);

            pb = new ProgressBar();
            pb.Bounds = new Rectangle(18, 226, 542, 22);
            pb.Minimum = 0;
            pb.Maximum = 100;
            pb.Value = 0;
            card.Controls.Add(pb);

            lblStatus = new Label();
            lblStatus.Text = "Sẵn sàng cài đặt (bao gồm CSDL, giao diện, báo cáo và bản đồ Nha Trang offline).";
            lblStatus.ForeColor = Color.FromArgb(90, 102, 115);
            lblStatus.Font = new Font("Segoe UI", 8.8f);
            lblStatus.Bounds = new Rectangle(18, 254, 542, 22);
            card.Controls.Add(lblStatus);

            // Thanh nut duoi cung
            Label lblFooter = new Label();
            lblFooter.Text = "Dokkaebi Travel Setup v1.0 • Nha Trang GIS";
            lblFooter.ForeColor = Color.FromArgb(120, 132, 145);
            lblFooter.Font = new Font("Segoe UI", 8.5f);
            lblFooter.Bounds = new Rectangle(22, 420, 270, 22);
            this.Controls.Add(lblFooter);

            btnInstall = new Button();
            btnInstall.Text = "⬇  Cài đặt ngay";
            btnInstall.Bounds = new Rectangle(306, 410, 190, 42);
            btnInstall.BackColor = Color.FromArgb(242, 140, 40);
            btnInstall.ForeColor = Color.White;
            btnInstall.Font = new Font("Segoe UI", 10.5f, FontStyle.Bold);
            btnInstall.FlatStyle = FlatStyle.Flat;
            btnInstall.FlatAppearance.BorderSize = 0;
            btnInstall.Cursor = Cursors.Hand;
            btnInstall.Click += OnInstallClick;
            this.Controls.Add(btnInstall);

            btnCancel = new Button();
            btnCancel.Text = "Đóng";
            btnCancel.Bounds = new Rectangle(506, 410, 94, 42);
            btnCancel.BackColor = Color.FromArgb(135, 145, 158);
            btnCancel.ForeColor = Color.White;
            btnCancel.FlatStyle = FlatStyle.Flat;
            btnCancel.FlatAppearance.BorderSize = 0;
            btnCancel.Cursor = Cursors.Hand;
            btnCancel.Click += delegate
            {
                if (!installing) this.Close();
            };
            this.Controls.Add(btnCancel);
        }

        private void OnInstallClick(object sender, EventArgs e)
        {
            if (installed)
            {
                FinishAndClose();
                return;
            }

            string dir = txtDir.Text.Trim();
            if (string.IsNullOrEmpty(dir))
            {
                MessageBox.Show("Vui lòng chọn thư mục cài đặt hợp lệ!", "Dokkaebi Travel", MessageBoxButtons.OK, MessageBoxIcon.Warning);
                return;
            }

            installing = true;
            txtDir.Enabled = false;
            btnBrowse.Enabled = false;
            chkDesktop.Enabled = false;
            chkStartMenu.Enabled = false;
            btnInstall.Enabled = false;
            btnCancel.Enabled = false;

            bool doDesktop = chkDesktop.Checked;
            bool doStart = chkStartMenu.Checked;

            Thread worker = new Thread(delegate()
            {
                try
                {
                    InstallEngine.RunInstall(dir, doDesktop, doStart, true, delegate(int pct, string msg)
                    {
                        try
                        {
                            this.BeginInvoke((MethodInvoker)delegate
                            {
                                pb.Value = Math.Min(100, Math.Max(0, pct));
                                lblStatus.Text = msg;
                            });
                        }
                        catch { }
                    });

                    this.BeginInvoke((MethodInvoker)delegate
                    {
                        installing = false;
                        installed = true;
                        pb.Value = 100;
                        lblStatus.ForeColor = Color.FromArgb(30, 118, 68);
                        lblStatus.Font = new Font("Segoe UI", 9f, FontStyle.Bold);
                        lblStatus.Text = "✓ Cài đặt thành công vào: " + dir;
                        btnInstall.Text = chkLaunch.Checked ? "✓ Hoàn tất & Mở app" : "✓ Hoàn tất";
                        btnInstall.BackColor = Color.FromArgb(46, 139, 87);
                        btnInstall.Enabled = true;
                        btnCancel.Enabled = true;
                    });
                }
                catch (Exception ex)
                {
                    this.BeginInvoke((MethodInvoker)delegate
                    {
                        installing = false;
                        txtDir.Enabled = true;
                        btnBrowse.Enabled = true;
                        chkDesktop.Enabled = true;
                        chkStartMenu.Enabled = true;
                        btnInstall.Enabled = true;
                        btnCancel.Enabled = true;
                        lblStatus.ForeColor = Color.FromArgb(192, 57, 43);
                        lblStatus.Text = "Lỗi cài đặt: " + ex.Message;
                        MessageBox.Show(
                            "Không thể cài đặt vào thư mục đã chọn:\n" + ex.Message,
                            "Dokkaebi Travel Setup",
                            MessageBoxButtons.OK,
                            MessageBoxIcon.Error);
                    });
                }
            });
            worker.IsBackground = true;
            worker.Start();
        }

        private void FinishAndClose()
        {
            if (chkLaunch.Checked)
            {
                try
                {
                    string dir = txtDir.Text.Trim();
                    string exe = Path.Combine(dir, "DokkaebiTravel.exe");
                    if (File.Exists(exe))
                    {
                        Process.Start(new ProcessStartInfo(exe)
                        {
                            WorkingDirectory = dir,
                            UseShellExecute = true
                        });
                    }
                }
                catch { }
            }
            this.Close();
        }
    }
}
