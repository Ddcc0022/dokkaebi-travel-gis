using System;
using System.Diagnostics;
using System.IO;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Windows.Forms;
using Microsoft.Win32;

[assembly: AssemblyTitle("Gỡ cài đặt Dokkaebi Travel")]
[assembly: AssemblyDescription("Trình gỡ cài đặt phần mềm Dokkaebi Travel")]
[assembly: AssemblyCompany("Công ty TNHH Dokkaebi Travel")]
[assembly: AssemblyProduct("Dokkaebi Travel")]
[assembly: AssemblyVersion("1.0.0.0")]
[assembly: AssemblyFileVersion("1.0.0.0")]

namespace DokkaebiUninstaller
{
    internal static class Program
    {
        [DllImport("user32.dll")]
        private static extern bool SetProcessDPIAware();

        [STAThread]
        private static int Main(string[] args)
        {
            try { SetProcessDPIAware(); } catch { }
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);

            bool silent = false;
            if (args != null)
            {
                foreach (string a in args)
                {
                    if (string.Equals(a, "/S", StringComparison.OrdinalIgnoreCase) ||
                        string.Equals(a, "/SILENT", StringComparison.OrdinalIgnoreCase) ||
                        string.Equals(a, "/QUIET", StringComparison.OrdinalIgnoreCase))
                    {
                        silent = true;
                    }
                }
            }

            string appDir = AppDomain.CurrentDomain.BaseDirectory.TrimEnd('\\', '/');

            if (!silent)
            {
                DialogResult ans = MessageBox.Show(
                    "Bạn có chắc chắn muốn gỡ cài đặt phần mềm Dokkaebi Travel khỏi máy tính không?\n\nThư mục: " + appDir,
                    "Gỡ cài đặt Dokkaebi Travel",
                    MessageBoxButtons.YesNo,
                    MessageBoxIcon.Question);
                if (ans != DialogResult.Yes) return 0;
            }

            // 1. Xoa shortcut Desktop
            try
            {
                string desktopLnk = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory), "Dokkaebi Travel.lnk");
                if (File.Exists(desktopLnk)) File.Delete(desktopLnk);
            }
            catch { }

            // 2. Xoa thu muc Start Menu
            try
            {
                string startMenuDir = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Programs), "Dokkaebi Travel");
                if (Directory.Exists(startMenuDir)) Directory.Delete(startMenuDir, true);
            }
            catch { }

            // 3. Xoa khoa Registry Uninstall & Du lieu WebView2 cache cuc bo
            try
            {
                Registry.CurrentUser.DeleteSubKeyTree(@"Software\Microsoft\Windows\CurrentVersion\Uninstall\DokkaebiTravel", false);
            }
            catch { }

            try
            {
                string cacheDir = Path.Combine(
                    Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                    @"DokkaebiTravel\WebView2Data");
                if (Directory.Exists(cacheDir)) Directory.Delete(cacheDir, true);
            }
            catch { }

            // 4. Xoa cac tep trong thu muc cai dat va tu xoa chinh thu muc sau khi thoat
            try
            {
                string selfPath = Assembly.GetExecutingAssembly().Location;
                foreach (string f in Directory.GetFiles(appDir, "*", SearchOption.AllDirectories))
                {
                    if (string.Equals(Path.GetFullPath(f), Path.GetFullPath(selfPath), StringComparison.OrdinalIgnoreCase))
                        continue;
                    try
                    {
                        File.SetAttributes(f, FileAttributes.Normal);
                        File.Delete(f);
                    }
                    catch { }
                }

                // Lenh cmd ngam (dat WorkingDirectory ra System32 de khong giu handle thu muc appDir)
                ProcessStartInfo psi = new ProcessStartInfo();
                psi.FileName = "cmd.exe";
                psi.Arguments = "/C ping 127.0.0.1 -n 2 > nul & del /f /q \"" + selfPath + "\" > nul 2>&1 & rmdir /s /q \"" + appDir + "\" > nul 2>&1";
                psi.WorkingDirectory = Environment.SystemDirectory;
                psi.WindowStyle = ProcessWindowStyle.Hidden;
                psi.CreateNoWindow = true;
                psi.UseShellExecute = true;
                Process.Start(psi);
            }
            catch { }

            if (!silent)
            {
                MessageBox.Show(
                    "Đã gỡ cài đặt phần mềm Dokkaebi Travel hoàn tất!",
                    "Dokkaebi Travel",
                    MessageBoxButtons.OK,
                    MessageBoxIcon.Information);
            }
            return 0;
        }
    }
}
