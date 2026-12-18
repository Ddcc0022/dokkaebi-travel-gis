# -*- coding: utf-8 -*-
r"""
Dong goi phan mem Windows doc lap hoan toan (KHONG CAN MICROSOFT ACCESS) thanh 1 file cai dat duy nhat:
    d:\prjBtnhom\DokkaebiTravel_Setup.exe
kem ban nen .zip tien chia se qua Zalo / Gmail / Drive:
    d:\prjBtnhom\DokkaebiTravel_Setup.zip
"""
import glob
import os
import shutil
import subprocess
import zipfile

BASE_DIR = r"d:\prjBtnhom"
APP_DIR = os.path.join(BASE_DIR, "app")
SRC_DIR = os.path.join(APP_DIR, "src")
WWW_DIR = os.path.join(APP_DIR, "www")
VENDOR_WV2 = os.path.join(APP_DIR, "vendor", "webview2")
INST_DIR = os.path.join(BASE_DIR, "installer")
STAGE_DIR = os.path.join(INST_DIR, "_stage")
ASSET_DIR = os.path.join(BASE_DIR, "assets")
CSC = r"C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe"

OUT_SETUP_EXE = os.path.join(BASE_DIR, "DokkaebiTravel_Setup.exe")


def run_csc(args, desc):
    print(f"  [Compile] {desc} ...", flush=True)
    cmd = [CSC, "/nologo", "/optimize+"] + args
    res = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace")
    if res.returncode != 0:
        print("STDOUT:", res.stdout)
        print("STDERR:", res.stderr)
        raise RuntimeError(f"Loi bien dich {desc} (code={res.returncode})")
    if res.stdout.strip():
        print("   ", res.stdout.strip())


def build_all_packages():
    if not os.path.exists(CSC):
        raise FileNotFoundError(f"Khong tim thay trinh bien dich .NET: {CSC}")

    db_path = os.path.join(APP_DIR, "DokkaebiTravel.db")
    ico_path = os.path.join(ASSET_DIR, "dokkaebi.ico")
    logo_path = os.path.join(ASSET_DIR, "logo.png")
    wv2_core = os.path.join(VENDOR_WV2, "Microsoft.Web.WebView2.Core.dll")
    wv2_winforms = os.path.join(VENDOR_WV2, "Microsoft.Web.WebView2.WinForms.dll")
    wv2_loader = os.path.join(VENDOR_WV2, "WebView2Loader.dll")

    for req in [db_path, ico_path, logo_path, wv2_core, wv2_winforms, wv2_loader]:
        if not os.path.exists(req):
            raise FileNotFoundError(f"Thieu tep bat buoc: {req}")

    if os.path.exists(STAGE_DIR):
        shutil.rmtree(STAGE_DIR)
    os.makedirs(STAGE_DIR, exist_ok=True)

    app_exe = os.path.join(STAGE_DIR, "DokkaebiTravel.exe")
    uninst_exe = os.path.join(STAGE_DIR, "Uninstall.exe")
    payload_zip = os.path.join(STAGE_DIR, "payload.zip")
    cs_files = sorted(glob.glob(os.path.join(SRC_DIR, "*.cs")))

    print("1. Bien dich phan mem Windows doc lap DokkaebiTravel.exe (SQLite + WebView2)...")
    run_csc([
        "/platform:x64",
        "/target:winexe",
        f"/out:{app_exe}",
        f"/win32icon:{ico_path}",
        "/r:System.dll",
        "/r:System.Core.dll",
        "/r:System.Drawing.dll",
        "/r:System.Windows.Forms.dll",
        "/r:System.Web.Extensions.dll",
        f"/r:{wv2_core}",
        f"/r:{wv2_winforms}",
    ] + cs_files, "DokkaebiTravel.exe")

    print("2. Bien dich Uninstall.exe (Trinh go cai dat sach se)...")
    run_csc([
        "/platform:x64",
        "/target:winexe",
        f"/out:{uninst_exe}",
        f"/win32icon:{ico_path}",
        "/r:System.dll",
        "/r:System.Drawing.dll",
        "/r:System.Windows.Forms.dll",
        os.path.join(INST_DIR, "Uninstaller.cs"),
    ], "Uninstall.exe")

    print("3. Dong goi Payload (App EXE + WebView2 + SQLite 11 bang + Giao dien + Ban do Offline GIS)...")
    file_count = 0
    with zipfile.ZipFile(payload_zip, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=9) as zf:
        zf.write(app_exe, "DokkaebiTravel.exe")
        zf.write(uninst_exe, "Uninstall.exe")
        zf.write(db_path, "DokkaebiTravel.db")
        zf.write(wv2_core, "Microsoft.Web.WebView2.Core.dll")
        zf.write(wv2_winforms, "Microsoft.Web.WebView2.WinForms.dll")
        zf.write(wv2_loader, "WebView2Loader.dll")
        file_count += 6

        guide_md = os.path.join(BASE_DIR, "HUONG_DAN_SU_DUNG.md")
        if os.path.exists(guide_md):
            zf.write(guide_md, "HUONG_DAN_SU_DUNG.md")
            file_count += 1

        # Dong goi giao dien www/
        for root, _, files in os.walk(WWW_DIR):
            for fn in files:
                full_p = os.path.join(root, fn)
                rel_p = os.path.relpath(full_p, APP_DIR).replace("\\", "/")
                zf.write(full_p, rel_p)
                file_count += 1

        # Dong goi thu muc assets/ (logo, icon, banner, ban do tinh, Leaflet & 149 tile offline)
        for root, _, files in os.walk(ASSET_DIR):
            for fn in files:
                full_p = os.path.join(root, fn)
                rel_p = os.path.relpath(full_p, BASE_DIR).replace("\\", "/")
                zf.write(full_p, rel_p)
                file_count += 1

        zf.writestr("Backup/", "")

    print(f"   -> Da nen {file_count} tep vao payload.zip ({os.path.getsize(payload_zip):,} bytes)")

    print("4. Bien dich bo cai doc lap 1 file duy nhat: DokkaebiTravel_Setup.exe ...")
    run_csc([
        "/platform:x64",
        "/target:winexe",
        f"/out:{OUT_SETUP_EXE}",
        f"/win32icon:{ico_path}",
        f"/resource:{payload_zip},PayloadZip",
        f"/resource:{logo_path},LogoPng",
        "/r:System.dll",
        "/r:System.Drawing.dll",
        "/r:System.Windows.Forms.dll",
        "/r:System.IO.Compression.dll",
        "/r:System.IO.Compression.FileSystem.dll",
        os.path.join(INST_DIR, "SetupWizard.cs"),
    ], "DokkaebiTravel_Setup.exe")

    shutil.rmtree(STAGE_DIR, ignore_errors=True)

    sz_mb = os.path.getsize(OUT_SETUP_EXE) / (1024 * 1024)
    print(f"HOAN TAT DONG GOI BO CAI DAT: {OUT_SETUP_EXE} ({sz_mb:.2f} MB)")

    out_zip = os.path.join(BASE_DIR, "DokkaebiTravel_Setup.zip")
    readme_txt = (
        "HƯỚNG DẪN CÀI ĐẶT PHẦN MỀM DOKKAEBI TRAVEL (BẢN ĐỘC LẬP)\r\n"
        "=============================================================\r\n\r\n"
        "• Không cần cài đặt Microsoft Access, Office hay Python.\r\n"
        "• Chạy trực tiếp trên Windows 10 / Windows 11 (64-bit).\r\n\r\n"
        "Cách cài đặt:\r\n"
        "1. Nháy đúp chạy tệp: DokkaebiTravel_Setup.exe\r\n"
        "   (Nếu Windows SmartScreen hỏi, bấm 'More info' -> 'Run anyway').\r\n"
        "2. Bấm nút 'Cài đặt ngay' để tự động cài đặt phần mềm và tạo biểu tượng ngoài Desktop.\r\n"
        "3. Mở biểu tượng 'Dokkaebi Travel' ngoài màn hình Desktop để sử dụng!\r\n"
        "4. Đăng nhập bằng tài khoản mẫu (mật khẩu 123456):\r\n"
        "   - Quản trị viên : nv01 / 123456\r\n"
        "   - Nhân viên     : nv02 / 123456\r\n"
        "   - Khách hàng    : kh001 / 123456 (hoặc đăng ký tài khoản mới)\r\n"
        "5. Kiểm chứng bản Web PWA / Cloud API: https://dokkaebi-travel-gis.vercel.app\r\n"
        "   Kho mã nguồn GitHub: https://github.com/Ddcc0022/dokkaebi-travel-gis\r\n"
    )
    with zipfile.ZipFile(out_zip, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=6) as zf:
        zf.write(OUT_SETUP_EXE, "DokkaebiTravel_Setup.exe")
        zf.writestr("HUONG_DAN_CAI_DAT.txt", readme_txt.encode("utf-8-sig"))
    print(f"HOAN TAT GOI ZIP CHIA SE   : {out_zip} ({os.path.getsize(out_zip)/(1024*1024):.2f} MB)")


if __name__ == "__main__":
    build_all_packages()
