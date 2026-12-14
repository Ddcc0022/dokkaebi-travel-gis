# -*- coding: utf-8 -*-
"""Script tong hop: Xay dung hoan chinh he thong DokkaebiTravel.accdb tren MS Access."""
import gc, os, sys, time, threading, subprocess
import win32com.client as w

BASE_DIR = r"d:\prjBtnhom"
BUILD_DIR = os.path.join(BASE_DIR, "build")
ASSET_DIR = os.path.join(BASE_DIR, "assets")
ACCDB_PATH = os.path.join(BASE_DIR, "DokkaebiTravel.accdb")

sys.path.insert(0, BUILD_DIR)

from common import acModule, acForm, acReport, vba_unicode, hide_access_window
import assets
import map_assets
import schema
import road_vba_data
import vba_modules
import forms_auth_admin as f_auth
import forms_catalog_crm as f_cat
import forms_itinerary_stats as f_itin
import forms_map as f_map
import reports as rpts


def set_db_prop(db, name, prop_type, value):
    try:
        db.Properties(name).Value = value
    except Exception:
        p = db.CreateProperty(name, prop_type, value)
        db.Properties.Append(p)


def load_std_module(app, mod_name, raw_code):
    tmp_bas = os.path.join(BUILD_DIR, "_tmp_" + mod_name + ".bas")
    with open(tmp_bas, "w", encoding="ascii") as f:
        f.write(vba_unicode(raw_code.strip()) + "\n")
    app.LoadFromText(acModule, mod_name, tmp_bas)
    os.remove(tmp_bas)


def assert_compiled(app, stage):
    app.RunCommand(126)  # acCmdCompileAndSaveAllModules
    ok = bool(app.IsCompiled)
    print("  [Compile %s] IsCompiled = %s" % (stage, ok), flush=True)
    if not ok:
        raise RuntimeError("Loi bien dich VBA o giai doan: " + stage)


def main():
    # Watchdog phong treo MSACCESS
    done_flag = {"done": False}

    def watchdog():
        time.sleep(150)
        if not done_flag["done"]:
            print("WATCHDOG TIMEOUT -> killing MSACCESS.EXE", flush=True)
            subprocess.call("taskkill /f /im MSACCESS.EXE", shell=True)

    threading.Thread(target=watchdog, daemon=True).start()

    subprocess.call("taskkill /f /im MSACCESS.EXE >nul 2>&1", shell=True)
    time.sleep(0.5)

    print("1. Sinh tai nguyen hinh anh (logo, login banner & ban do Nha Trang)...", flush=True)
    logo_path, banner_path = assets.make_assets(ASSET_DIR)
    full_info, center_info = map_assets.prepare_all_map_assets(ASSET_DIR)

    for ext in ("", ".laccdb"):
        if os.path.exists(ACCDB_PATH + ext if ext else ACCDB_PATH):
            os.remove(ACCDB_PATH + ext if ext else ACCDB_PATH)

    print("2. Khoi tao MS Access & tao CSDL DokkaebiTravel.accdb...", flush=True)
    app = w.Dispatch("Access.Application")
    hide_access_window(app)
    app.NewCurrentDatabase(ACCDB_PATH)
    hide_access_window(app)

    print("3. Tao DUNG 11 bang ERD (54 cot), 11 quan he R1-R11 & 15 RBTV R1-R15...", flush=True)
    schema.create_schema(app)

    print("4. Nap 4 module VBA nghiep vu (modCommon, modCRUD, modRoad, modToiUu)...", flush=True)
    load_std_module(app, "modCommon", vba_modules.MOD_COMMON)
    load_std_module(app, "modCRUD", vba_modules.MOD_CRUD)
    load_std_module(app, "modRoad", road_vba_data.MOD_ROAD)
    load_std_module(app, "modToiUu", vba_modules.MOD_TOIUU)
    assert_compiled(app, "Standard Modules")

    print("5. Tao 14 QueryDefs & nap du lieu mau (chay toi uu hoa mau)...", flush=True)
    schema.create_queries(app)
    schema.load_data(app)
    schema.post_data(app)

    print("6. Xay dung Phan he 1.1 & Dang nhap / Menu chinh (7 forms)...", flush=True)
    for fn_name, builder in [
        ("frmDangNhap", lambda: f_auth.build_frmDangNhap(app, banner_path)),
        ("frmDangKy", lambda: f_auth.build_frmDangKy(app)),
        ("frmDoiMatKhau", lambda: f_auth.build_frmDoiMatKhau(app)),
        ("frmMenuChinh", lambda: f_auth.build_frmMenuChinh(app, logo_path)),
        ("frmTaiKhoan", lambda: f_auth.build_frmTaiKhoan(app)),
        ("frmSaoLuu", lambda: f_auth.build_frmSaoLuu(app)),
        ("frmTroGiup", lambda: f_auth.build_frmTroGiup(app)),
    ]:
        builder()
        assert_compiled(app, fn_name)

    print("7. Xay dung Phan he 1.2 Diem den, 1.3 Khach hang, 1.4 Danh muc (11 forms)...", flush=True)
    for fn_name, builder in [
        ("frmDiemDen", lambda: f_cat.build_frmDiemDen(app)),
        ("frmTraCuuDiemDen", lambda: f_cat.build_frmTraCuuDiemDen(app)),
        ("frmKhachHang", lambda: f_cat.build_frmKhachHang(app)),
        ("frmGiaHanTV", lambda: f_cat.build_frmGiaHanTV(app)),
        ("frmLoaiDDDV", lambda: f_cat.build_frmLoaiDDDV(app)),
        ("frmXaPhuong", lambda: f_cat.build_frmXaPhuong(app)),
        ("frmDVDiKem", lambda: f_cat.build_frmDVDiKem(app)),
        ("frmNhanVien", lambda: f_cat.build_frmNhanVien(app)),
        ("frmLoaiDVDK", lambda: f_cat.build_frmLoaiDVDK(app)),
        ("frmLoaiNV", lambda: f_cat.build_frmLoaiNV(app)),
        ("frmLoaiKH", lambda: f_cat.build_frmLoaiKH(app)),
    ]:
        builder()
        assert_compiled(app, fn_name)

    print("8. Xay dung Phan he 1.5 Lich trinh, Ban do GIS & 1.6 Thong ke (1 subform + 5 forms)...", flush=True)
    for fn_name, builder in [
        ("subChiTietLichTrinh", lambda: f_itin.build_subChiTietLichTrinh(app)),
        ("frmLichTrinh", lambda: f_itin.build_frmLichTrinh(app)),
        ("frmDeXuatDVDK", lambda: f_itin.build_frmDeXuatDVDK(app)),
        ("frmXuLySuCo", lambda: f_itin.build_frmXuLySuCo(app)),
        ("frmThongKe", lambda: f_itin.build_frmThongKe(app)),
        ("frmBanDo", lambda: f_map.build_frmBanDo(app, ASSET_DIR, full_info, center_info)),
    ]:
        builder()
        assert_compiled(app, fn_name)

    print("9. Xay dung 3 Bao cao in an (rptLichTrinh, rptChiPhiLichTrinh, rptThongKeTongHop)...", flush=True)
    rpts.build_rptLichTrinh(app, logo_path)
    rpts.build_rptChiPhiLichTrinh(app, logo_path)
    rpts.build_rptThongKeTongHop(app, logo_path)
    assert_compiled(app, "All Objects Final")

    print("10. Cau hinh StartupForm = frmDangNhap, Icon & Tieu de ung dung...", flush=True)
    db = app.CurrentDb()
    ico_path = os.path.join(ASSET_DIR, "dokkaebi.ico")
    set_db_prop(db, "AppTitle", 10, "Hệ thống tối ưu hóa lịch trình cá nhân - Công ty Dokkaebi Travel")
    set_db_prop(db, "StartupForm", 10, "frmDangNhap")
    set_db_prop(db, "AppIcon", 10, ico_path)
    set_db_prop(db, "UseAppIconForFrmRpt", 1, True)
    set_db_prop(db, "StartupShowDBWindow", 1, True)
    set_db_prop(db, "StartupShowStatusBar", 1, True)
    set_db_prop(db, "ShowDocumentTabs", 1, True)
    try:
        set_db_prop(db, "UseMDIMode", 2, 0)  # 0 = Tabbed Documents
    except Exception:
        pass

    app.CloseCurrentDatabase()
    app.Quit()
    del db, app
    gc.collect()
    done_flag["done"] = True
    print("HOAN TAT XAY DUNG:", ACCDB_PATH, "Size:", os.path.getsize(ACCDB_PATH), "bytes", flush=True)


if __name__ == "__main__":
    main()
