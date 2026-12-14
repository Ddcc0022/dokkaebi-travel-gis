# -*- coding: utf-8 -*-
"""Kiem thu tu dong toan dien CSDL 11 bang ERD (54 cot), 11 FK Lookups, 15 RBTV R1-R15, 23 Forms/Subforms & 3 Reports."""
import datetime
import gc
import json
import os
import subprocess
import sys
import threading
import time
import win32com.client as w

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import hide_access_window

ACCDB_PATH = r"d:\prjBtnhom\DokkaebiTravel.accdb"
dbFailOnError = 128

EXPECTED_SCHEMA = {
    "XaPhuong": ["MaXP", "TenXP", "ShapeXP"],
    "LoaiDDDV": ["MaLoaiDDDV", "TenLoaiDDDV", "ThoiLuongThamQuan"],
    "DiemDenDichVu": ["MaDDDV", "MaLoaiDDDV", "MaXP", "TenDDDV", "GioMo", "GioDong", "ShapeDDDV", "GiaVe"],
    "LoaiDVDK": ["MaLoaiDVDK", "TenLoaiDVDK", "ChiPhi"],
    "DVDiKem": ["MaDVDK", "MaXP", "MaLoaiDVDK", "TenDVDK", "ShapeDVDK"],
    "LoaiNV": ["MaLoaiNV", "TenLoaiNV"],
    "NhanVien": ["MaNV", "MaLoaiNV", "HoNV", "TenNV"],
    "LoaiKH": ["MaLoaiKH", "TenLoaiKH"],
    "KhachHang": ["MaKH", "MaLoaiKH", "HoKH", "TenKH", "NgaySinh", "DiaChi", "SDT", "GioiTinh", "Gmail"],
    "LichTrinh": ["MaLT", "MaNV", "MaKH", "NgayBD", "NgayKT", "QuangDuong", "ShapeLT"],
    "ChiTietLichTrinh": ["MaDDDV", "MaLT", "ThuTu", "NgayThamQuan", "GioDen", "SoLuongVeDDDV", "MaDVDK", "SoLuongDVDK"],
}


def p(*args):
    print(*args, flush=True)


def expect_fail(db, sql, label):
    try:
        db.Execute(sql, dbFailOnError)
    except Exception:
        p("  [PASS Constraint] %s -> chan thanh cong" % label)
        return
    raise AssertionError("Rang buoc %s KHONG chan duoc SQL: %s" % (label, sql))


def main():
    done = {"ok": False}

    def wd():
        time.sleep(90)
        if not done["ok"]:
            p("WATCHDOG TIMEOUT in test_all.py!")
            subprocess.call("taskkill /f /im MSACCESS.EXE >nul 2>&1", shell=True)

    threading.Thread(target=wd, daemon=True).start()
    subprocess.call("taskkill /f /im MSACCESS.EXE >nul 2>&1", shell=True)
    time.sleep(1.0)

    app = w.Dispatch("Access.Application")
    hide_access_window(app)
    app.OpenCurrentDatabase(ACCDB_PATH)
    hide_access_window(app)
    db = app.CurrentDb()

    p("=== 1. KIEM TRA TRANG THAI BIEN DICH VBA ===")
    assert app.IsCompiled, "VBA project chua bien dich!"
    p("  IsCompiled = True")

    p("=== 2. KIEM TRA 11 BANG ERD (54 COT), 11 QUAN HE FK LOOKUP & 14 QUERYDEFS ===")
    tbls = [
        db.TableDefs(i).Name
        for i in range(db.TableDefs.Count)
        if not db.TableDefs(i).Name.startswith("MSys") and not db.TableDefs(i).Name.startswith("sys_")
    ]
    sys_tbls = [db.TableDefs(i).Name for i in range(db.TableDefs.Count) if db.TableDefs(i).Name.startswith("sys_")]
    assert "sys_TaiKhoan" in sys_tbls and "sys_ViTriLive" in sys_tbls, f"Thieu bang van hanh sys_*: {sys_tbls}"
    qrys = [db.QueryDefs(i).Name for i in range(db.QueryDefs.Count) if not db.QueryDefs(i).Name.startswith("~")]
    rels = [db.Relations(i).Name for i in range(db.Relations.Count) if not db.Relations(i).Name.startswith("MSys")]
    p("  So bang:", len(tbls), tbls)
    p("  So QueryDefs:", len(qrys), qrys)
    p("  So Relations:", len(rels), rels)
    assert len(tbls) == 11, f"Phai co DUNG 11 bang ERD, thay {len(tbls)}"
    assert set(tbls) == set(EXPECTED_SCHEMA.keys()), f"Ten bang khong khop: {tbls}"
    total_cols = 0
    for tb_n, exp_cols in EXPECTED_SCHEMA.items():
        td = db.TableDefs(tb_n)
        act_cols = [td.Fields(i).Name for i in range(td.Fields.Count)]
        assert act_cols == exp_cols, f"Cot bang {tb_n} sai: {act_cols} != {exp_cols}"
        total_cols += len(act_cols)
    assert total_cols == 54, f"Tong so cot phai la 54, thay {total_cols}"
    p(f"  [Schema 100% Match] Toan bo 11 bang & {total_cols} cot khop chinh xac SPEC v9!")

    assert len(qrys) == 14, f"Phai co 14 QueryDefs, thay {len(qrys)}"
    assert len(rels) == 11, f"Phai co DUNG 11 quan he R1-R11, thay {len(rels)}"

    # Kiem tra Table Lookup ComboBox (DisplayControl=111, LimitToList=True, AllowZeroLength=False) cho toan bo 11 FK
    fk_cols = [
        ("KhachHang", "MaLoaiKH"), ("NhanVien", "MaLoaiNV"),
        ("DiemDenDichVu", "MaXP"), ("DiemDenDichVu", "MaLoaiDDDV"),
        ("DVDiKem", "MaXP"), ("DVDiKem", "MaLoaiDVDK"),
        ("LichTrinh", "MaNV"), ("LichTrinh", "MaKH"),
        ("ChiTietLichTrinh", "MaLT"), ("ChiTietLichTrinh", "MaDDDV"),
        ("ChiTietLichTrinh", "MaDVDK"),
    ]
    for tb_n, fn_n in fk_cols:
        fld = db.TableDefs(tb_n).Fields(fn_n)
        assert not fld.AllowZeroLength, f"{tb_n}.{fn_n} phai dat AllowZeroLength=False"
        assert int(fld.Properties("DisplayControl").Value) == 111, f"{tb_n}.{fn_n} phai la ComboBox (111)"
        assert bool(fld.Properties("LimitToList").Value) is True, f"{tb_n}.{fn_n} phai dat LimitToList=True"
    p("  [FK Lookup OK] Toan bo 11 khoa ngoai da bat DisplayControl=ComboBox, LimitToList=True & AllowZeroLength=False")

    for qn in qrys:
        rs = db.OpenRecordset(qn)
        cnt = 0
        fnames = [rs.Fields(i).Name for i in range(rs.Fields.Count)]
        while not rs.EOF:
            cnt += 1
            rs.MoveNext()
        rs.Close()
        if qn == "qryChiTietLichTrinhFull":
            for req in ("TrangThai", "GhiChu", "GioDi", "ThanhTienVe", "DonGiaDVDK", "ThanhTienDVDK", "TongThanhTien"):
                assert req in fnames, f"qryChiTietLichTrinhFull thieu cot suy dien {req}"
        elif qn == "qryLichTrinhTongHop":
            for req in ("SoNgay", "SoDiemDen", "TongTienVe", "TongTienDVDK", "TongChiPhi", "TongThoiGianThamQuan"):
                assert req in fnames, f"qryLichTrinhTongHop thieu cot suy dien {req}"
        elif qn == "qryTK_TanSuatDiemDen":
            assert "TongVeDuKien" in fnames
        elif qn == "qryTK_DoanhThuVeTheoLoai":
            assert "DoanhThuVe" in fnames and "DoanhThuDVDK" in fnames
        p("  [Query OK] %-28s -> %d rows" % (qn, cnt))

    p("=== 3. KIEM TRA 15 RANG BUOC TOAN VEN PHI KHOA R1 - R15 ===")
    # R1: LichTrinh NgayKT >= NgayBD
    expect_fail(db, "INSERT INTO LichTrinh (MaLT,MaNV,MaKH,NgayBD,NgayKT,QuangDuong) VALUES ('LTTEST','NV02','KH001',#2026-12-20#,#2026-12-18#,0)", "R1 NgayKT >= NgayBD")
    # R2: QuangDuong >= 0 va ShapeLT -> QuangDuong > 0
    expect_fail(db, "INSERT INTO LichTrinh (MaLT,MaNV,MaKH,NgayBD,NgayKT,QuangDuong) VALUES ('LTTEST','NV02','KH001',#2026-12-20#,#2026-12-21#,-5)", "R2 QuangDuong >= 0")
    expect_fail(db, "INSERT INTO LichTrinh (MaLT,MaNV,MaKH,NgayBD,NgayKT,QuangDuong,ShapeLT) VALUES ('LTTEST','NV02','KH001',#2026-12-20#,#2026-12-21#,0,'LINESTRING(109.19 12.24, 109.20 12.25)')", "R2 ShapeLT => QuangDuong > 0")
    expect_fail(db, "INSERT INTO LichTrinh (MaLT,MaNV,MaKH,NgayBD,NgayKT,QuangDuong,ShapeLT) VALUES ('LTTEST','NV02','KH001',#2026-12-20#,#2026-12-21#,Null,'LINESTRING(109.19 12.24, 109.20 12.25)')", "R2 ShapeLT => QuangDuong Not Null")
    # R3: DiemDenDichVu GioDong > GioMo
    expect_fail(db, "INSERT INTO DiemDenDichVu (MaDDDV,MaLoaiDDDV,MaXP,TenDDDV,GioMo,GioDong,ShapeDDDV,GiaVe) VALUES ('DDTEST','DT','XP01','Test',#18:00:00#,#07:00:00#,'POINT(109.1950 12.2400)',0)", "R3 GioDong > GioMo")
    # R4: LoaiDVDK ChiPhi >= 0
    expect_fail(db, "INSERT INTO LoaiDVDK (MaLoaiDVDK,TenLoaiDVDK,ChiPhi) VALUES ('TEST','Test',-100)", "R4 ChiPhi >= 0")
    # R5: KhachHang GioiTinh IN ('Nam','Nữ','Khác')
    expect_fail(db, "INSERT INTO KhachHang (MaKH,MaLoaiKH,HoKH,TenKH,SDT,GioiTinh,Gmail) VALUES ('KHTEST','TH','A','B','0999888777','ABC','abc888@gmail.com')", "R5 GioiTinh hop le")
    # R6: KhachHang NgaySinh < Date()
    expect_fail(db, "INSERT INTO KhachHang (MaKH,MaLoaiKH,HoKH,TenKH,NgaySinh,SDT,GioiTinh,Gmail) VALUES ('KHTEST','TH','A','B',#2035-01-01#,'0999888777','Nam','abc888@gmail.com')", "R6 NgaySinh < Date()")
    # R7: KhachHang Unique SDT, Unique Gmail & Gmail contains '@'
    expect_fail(db, "INSERT INTO KhachHang (MaKH,MaLoaiKH,HoKH,TenKH,SDT,GioiTinh,Gmail) VALUES ('KHTEST','TH','A','B','01012345001','Nam','khac_email@gmail.com')", "R7 SDT duy nhat")
    expect_fail(db, "INSERT INTO KhachHang (MaKH,MaLoaiKH,HoKH,TenKH,SDT,GioiTinh,Gmail) VALUES ('KHTEST','TH','A','B','0999111222','Nam','jihoon.park@gmail.com')", "R7 Gmail duy nhat")
    expect_fail(db, "INSERT INTO KhachHang (MaKH,MaLoaiKH,HoKH,TenKH,SDT,GioiTinh,Gmail) VALUES ('KHTEST','TH','A','B','0999111333','Nam','invalid_email_no_at')", "R7 Gmail chua @")
    # R8: LoaiDDDV ThoiLuongThamQuan > 0
    expect_fail(db, "INSERT INTO LoaiDDDV (MaLoaiDDDV,TenLoaiDDDV,ThoiLuongThamQuan) VALUES ('TST','Test',0)", "R8 ThoiLuongThamQuan > 0")
    # R9: ShapeDDDV / ShapeDVDK like POINT(*) & within Nha Trang
    expect_fail(db, "INSERT INTO DiemDenDichVu (MaDDDV,MaLoaiDDDV,MaXP,TenDDDV,GioMo,GioDong,ShapeDDDV,GiaVe) VALUES ('DDTEST','DT','XP01','Test',#07:00:00#,#17:00:00#,'NOT_A_POINT',0)", "R9 ShapeDDDV format POINT")
    expect_fail(db, "INSERT INTO DiemDenDichVu (MaDDDV,MaLoaiDDDV,MaXP,TenDDDV,GioMo,GioDong,ShapeDDDV,GiaVe) VALUES ('DDTEST','DT','XP01','Test',#07:00:00#,#17:00:00#,'POINT(105.8000 21.0200)',0)", "R9 ShapeDDDV ngoai Nha Trang")
    expect_fail(db, "INSERT INTO DVDiKem (MaDVDK,MaXP,MaLoaiDVDK,TenDVDK,ShapeDVDK) VALUES ('DVTEST','XP01','XE','Test','POINT(105.8000 21.0200)')", "R9 ShapeDVDK ngoai Nha Trang")
    # R10: XaPhuong ShapeXP like POLYGON >= 4 dinh
    expect_fail(db, "INSERT INTO XaPhuong (MaXP,TenXP,ShapeXP) VALUES ('XP99','Test','POINT(109.19 12.24)')", "R10 ShapeXP format POLYGON")
    expect_fail(db, "INSERT INTO XaPhuong (MaXP,TenXP,ShapeXP) VALUES ('XP99','Test','POLYGON((109.19 12.24, 109.20 12.24))')", "R10 ShapeXP < 4 dinh")
    # R11: ChiTietLichTrinh ThuTu > 0
    expect_fail(db, "INSERT INTO ChiTietLichTrinh (MaDDDV,MaLT,ThuTu,GioDen) VALUES ('DD10','LT003',0,#09:00:00#)", "R11 ThuTu > 0")
    # R12: ChiTietLichTrinh NgayThamQuan in [NgayBD, NgayKT], GioDen in [GioMo, GioDong], SoLuongVeDDDV > 0
    assert not bool(app.Eval('KiemTraNgayTrongKyLT("LT003", #2026-12-25#)')), "R12 NgayThamQuan ngoai ky"
    assert bool(app.Eval('KiemTraNgayTrongKyLT("LT003", #2026-12-15#)')), "R12 NgayThamQuan hop le"
    assert not bool(app.Eval('KiemTraGioDenTrongGioMo("DD13", #09:00:00#)')), "R12 GioDen ngoai [GioMo, GioDong] (Cho dem 17:00-23:00)"
    assert bool(app.Eval('KiemTraGioDenTrongGioMo("DD13", #18:30:00#)')), "R12 GioDen trong [GioMo, GioDong]"
    expect_fail(db, "INSERT INTO ChiTietLichTrinh (MaDDDV,MaLT,SoLuongVeDDDV) VALUES ('DD10','LT003',0)", "R12 SoLuongVeDDDV > 0")
    p("  [PASS Constraint] R12 NgayThamQuan, GioDen & SoLuongVeDDDV > 0 -> OK")
    # R13: (MaLT, ThuTu) duy nhat (cho phep ThuTu Null)
    db.Execute("UPDATE ChiTietLichTrinh SET ThuTu=1 WHERE MaLT='LT003' AND MaDDDV='DD01'", dbFailOnError)
    expect_fail(db, "INSERT INTO ChiTietLichTrinh (MaDDDV,MaLT,ThuTu) VALUES ('DD10','LT003',1)", "R13 (MaLT, ThuTu) duy nhat")
    db.Execute("UPDATE ChiTietLichTrinh SET ThuTu=Null WHERE MaLT='LT003' AND MaDDDV='DD01'", dbFailOnError)
    p("  [PASS Constraint] R13 (MaLT, ThuTu) duy nhat & cho phep nhieu ThuTu Null -> OK")
    # R14: DiemDenDichVu GiaVe >= 0
    expect_fail(db, "INSERT INTO DiemDenDichVu (MaDDDV,MaLoaiDDDV,MaXP,TenDDDV,GioMo,GioDong,ShapeDDDV,GiaVe) VALUES ('DDTEST','DT','XP01','Test',#07:00:00#,#17:00:00#,'POINT(109.1950 12.2400)',-1000)", "R14 GiaVe >= 0")
    # R15: Khi dat MaDVDK <> Null thi SoLuongDVDK > 0 (+ FK R11_DVDiKem_ChiTiet)
    expect_fail(db, "INSERT INTO ChiTietLichTrinh (MaDDDV,MaLT,MaDVDK,SoLuongDVDK) VALUES ('DD10','LT003','DV09',Null)", "R15 MaDVDK <> Null => SoLuongDVDK Not Null")
    expect_fail(db, "INSERT INTO ChiTietLichTrinh (MaDDDV,MaLT,MaDVDK,SoLuongDVDK) VALUES ('DD10','LT003','DV09',0)", "R15 SoLuongDVDK > 0")
    expect_fail(db, "INSERT INTO ChiTietLichTrinh (MaDDDV,MaLT,MaDVDK,SoLuongDVDK) VALUES ('DD10','LT003','DV999',1)", "R15/FK11 MaDVDK ton tai")

    p("=== 4. KIEM TRA DANG NHAP KHONG MAT KHAU, POPUP=NO, NAVPANE & 23 FORMS/SUBFORMS ===")
    assert bool(db.Properties("StartupShowDBWindow").Value) is True, "StartupShowDBWindow phai bat True!"
    total_forms = app.CurrentProject.AllForms.Count
    assert total_forms == 24, f"Phai co DUNG 24 Forms/Subforms, thay {total_forms}"
    p("  [Form Count OK] Tong so Forms/Subforms:", total_forms)

    # Test auth via sys_TaiKhoan + SHA-256 verification
    assert bool(app.Eval('KiemTraMatKhau("123456", DLookup("MatKhauHash","sys_TaiKhoan","TenDangNhap=\'nv01\'"))')), "VBA SHA-256 verify nv01 failed!"
    assert not bool(app.Eval('KiemTraMatKhau("wrongpass", DLookup("MatKhauHash","sys_TaiKhoan","TenDangNhap=\'nv01\'"))')), "VBA SHA-256 reject wrongpass failed!"
    p("  [Auth SHA-256 VBA OK] sys_TaiKhoan & KiemTraMatKhau khop chuan SHA-256")
    app.DoCmd.OpenForm("frmDangNhap")
    f_login = app.Forms("frmDangNhap")
    assert not f_login.PopUp, "frmDangNhap phai dat PopUp=No!"
    f_login.Controls("txtMaHoacEmail").Value = "nv01"
    f_login.Controls("txtMatKhau").Value = "123456"
    f_login.ThucHienDangNhap()
    assert app.CurrentProject.AllForms("frmMenuChinh").IsLoaded, "frmMenuChinh phai mo sau khi dang nhap NV01!"
    assert not app.Forms("frmMenuChinh").PopUp, "frmMenuChinh phai dat PopUp=No!"
    assert app.Eval("CurRole()") == "Quản trị viên", f"NV01 phai la Quan tri vien, thay {app.Eval('CurRole()')}"
    p("  [Login NV01 OK] Vai tro:", app.Eval("CurRole()"), "| Ho ten:", app.Eval("CurHoTen()"))

    # Quick check NV02 -> Nhan vien
    app.DoCmd.Close(2, "frmMenuChinh", 2)
    app.DoCmd.OpenForm("frmDangNhap")
    app.Forms("frmDangNhap").Controls("txtMaHoacEmail").Value = "nv02"
    app.Forms("frmDangNhap").Controls("txtMatKhau").Value = "123456"
    app.Forms("frmDangNhap").ThucHienDangNhap()
    assert app.Eval("CurRole()") == "Nhân viên", f"NV02 phai la Nhan vien, thay {app.Eval('CurRole()')}"
    p("  [Login NV02 OK] Vai tro:", app.Eval("CurRole()"), "| Ho ten:", app.Eval("CurHoTen()"))

    # Back to NV01 Admin
    app.DoCmd.Close(2, "frmMenuChinh", 2)
    app.DoCmd.OpenForm("frmDangNhap")
    app.Forms("frmDangNhap").Controls("txtMaHoacEmail").Value = "nv01"
    app.Forms("frmDangNhap").Controls("txtMatKhau").Value = "123456"
    app.Forms("frmDangNhap").ThucHienDangNhap()

    all_forms = [
        "frmTaiKhoan", "frmSaoLuu", "frmTroGiup",
        "frmDiemDen", "frmTraCuuDiemDen", "frmKhachHang",
        "frmLoaiDDDV", "frmXaPhuong", "frmDVDiKem", "frmNhanVien", "frmLoaiDVDK", "frmLoaiNV", "frmLoaiKH",
        "frmLichTrinh", "frmThongKe", "frmBanDo",
    ]
    for fn in all_forms:
        app.DoCmd.OpenForm(fn)
        assert app.CurrentProject.AllForms(fn).IsLoaded, "Khong mo duoc form " + fn
        assert not app.Forms(fn).PopUp, fn + " chua dat PopUp=No!"
        p("  [Form OK]", fn, "PopUp=No -> Caption:", app.Forms(fn).Caption)
        app.DoCmd.Close(2, fn, 2)

    for fn, arg in [("frmDangKy", ""), ("frmDoiMatKhau", ""), ("frmGiaHanTV", "KH001"), ("frmDeXuatDVDK", "LT001"), ("frmXuLySuCo", "LT006")]:
        app.DoCmd.OpenForm(fn, 0, "", "", -1, 0, arg)
        assert app.CurrentProject.AllForms(fn).IsLoaded, "Khong mo duoc dialog " + fn
        assert not app.Forms(fn).PopUp, fn + " chua dat PopUp=No!"
        if fn == "frmDeXuatDVDK":
            assert app.Forms(fn).Controls("lstGoiY").ListCount > 1, "frmDeXuatDVDK phai doc duoc goi y tu qryGoiYDVDK!"
        p("  [Dialog OK]", fn, "PopUp=No")
        app.DoCmd.Close(2, fn, 2)

    p("=== 4B. KIEM TRA BAN DO GIS TRONG APP (frmBanDo) 5 CHE DO, BUFFER, PIP & WEB 5 LOP ===")
    app.DoCmd.OpenForm("frmBanDo", 0, "", "", -1, 0, "DD_ALL")
    fbd = app.Forms("frmBanDo")
    assert not fbd.PopUp, "frmBanDo phai dat PopUp=False!"
    assert fbd.Controls("cboBanKinh") is not None
    assert fbd.Controls("cmdGeoJSON") is not None
    assert fbd.Controls("cmdKML") is not None
    assert "DV_ALL" in fbd.Controls("cboCheDo").RowSource and "LT_MODE" in fbd.Controls("cboCheDo").RowSource
    assert not fbd.Controls("cboMaLT").Visible
    fbd.Controls("cboCheDo").Value = "LT_MODE"
    fbd.Controls("cboMaLT").Value = "LT001"
    fbd.Controls("cboVung").Value = "FULL"
    fbd.VeBanDo()
    assert fbd.Controls("cboMaLT").Visible and not fbd.Controls("cboKhachHang").Visible
    seg_cnt = sum(1 for i in range(1, 181) if fbd.Controls(f"lnSeg{i}").Visible)
    assert 20 < seg_cnt < 180, f"Lo trinh LT001 phai ve duong pho muot ma (20 < {seg_cnt} < 180)"
    assert "Đường " in fbd.Controls("txtChiTiet").Value or "Cầu " in fbd.Controls("txtChiTiet").Value
    p(f"  [Map Road-Route OK] LT001 -> {seg_cnt} street segments on frmBanDo canvas")
    for mode, val_lt, val_kh, vung in [
        ("DD_ALL", "", "", "FULL"),
        ("LT_MODE", "LT001", "", "CENTER"),
        ("LT_MODE", "LT001", "", "SAT"),
        ("KH_MODE", "", "KH001", "FULL"),
        ("DV_ALL", "", "", "CENTER"),
        ("XP_ALL", "", "", "FULL"),
    ]:
        fbd.Controls("cboCheDo").Value = mode
        if val_lt:
            fbd.Controls("cboMaLT").Value = val_lt
        if val_kh:
            fbd.Controls("cboKhachHang").Value = val_kh
        fbd.Controls("cboVung").Value = vung
        fbd.VeBanDo()
        cnt = fbd.Controls("lstBanDo").ListCount - 1
        assert cnt > 0 and fbd.Controls("cmdPin1").Visible, f"Ban do {mode}/{vung} khong ve duoc pin!"
        p("  [Map In-App OK] %s (%s) -> %d pins | %s" % (mode, vung, cnt, fbd.Controls("lblTomTat").Caption.splitlines()[0]))
    fbd.Controls("cboBanKinh").Value = "2"
    fbd.ChonPin(1)
    assert "VÙNG ĐỆM" in str(fbd.Controls("txtChiTiet").Value), "ChonPin voi cboBanKinh=2 phai hien PhanTichVungDemText!"
    fbd.Controls("cboBanKinh").Value = "0"
    p("  [Map Buffer UI OK] cboBanKinh=2 km -> highlight & report OK")
    app.DoCmd.Close(2, "frmBanDo", 2)

    rs_xp = db.OpenRecordset("SELECT MaXP, ShapeXP FROM XaPhuong ORDER BY MaXP")
    xp_cnt = 0
    while not rs_xp.EOF:
        shp_xp = str(rs_xp.Fields(1).Value or "")
        assert shp_xp.startswith("POLYGON((") and shp_xp.endswith("))")
        coords = [c.strip() for c in shp_xp[9:-2].split(",") if c.strip()]
        assert len(coords) > 6
        xp_cnt += 1
        rs_xp.MoveNext()
    rs_xp.Close()
    assert xp_cnt == 11
    p("  [GIS Polygon OK] 11/11 XaPhuong co da giac thuc te > 6 dinh")

    xp_hit = app.Eval("TimXaPhuongTheoToaDo(12.2655, 109.1953)")
    assert xp_hit == "XP04", f"TimXaPhuongTheoToaDo tra ve {xp_hit}, ky vong XP04"
    p("  [GIS Point-in-Polygon OK] (12.2655, 109.1953) ->", xp_hit)

    buf_txt = app.Eval("PhanTichVungDemText(12.2423, 109.1968, 1.5, False)")
    assert len(buf_txt) > 20 and "XP01" in buf_txt
    p("  [GIS Buffer OK] Vung dem 1.5 km ->", len(buf_txt), "chars")

    gj_path = app.Eval('XuatGeoJSON("LT_MODE", "LT001")')
    assert gj_path and os.path.exists(gj_path) and os.path.getsize(gj_path) > 100
    with open(gj_path, encoding="utf-8") as fp_gj:
        gj_data = json.load(fp_gj)
    assert gj_data.get("type") == "FeatureCollection" and len(gj_data.get("features", [])) >= 11
    os.remove(gj_path)

    kml_path = app.Eval('XuatKML("LT_MODE", "LT001")')
    assert kml_path and os.path.exists(kml_path) and os.path.getsize(kml_path) > 100
    with open(kml_path, encoding="utf-8") as fp_kml:
        kml_txt = fp_kml.read()
    assert "<kml" in kml_txt and "<Polygon>" in kml_txt and "<LineString>" in kml_txt
    os.remove(kml_path)
    p("  [GIS Export OK] GeoJSON & KML hop le va da don dep file tam")

    assert app.Eval('XuatBanDoDiemDen("", False)')
    assert app.Eval('XuatBanDo("LT001", False)')
    assert app.Eval('XuatBanDoKhachHang("KH001", False)')
    assert app.Eval('XuatBanDoDVDiKem(False)')
    assert app.Eval('XuatBanDoXaPhuong(False)')
    for html_f in [
        r"d:\prjBtnhom\BanDo_DiemDen.html",
        r"d:\prjBtnhom\BanDo_LT001.html",
        r"d:\prjBtnhom\BanDo_KH_KH001.html",
        r"d:\prjBtnhom\BanDo_DVDiKem.html",
        r"d:\prjBtnhom\BanDo_XaPhuong.html",
    ]:
        htxt = open(html_f, encoding="utf-8").read()
        assert "cartocdn.com" not in htxt
        assert "google.com/vt/lyrs=m" in htxt and "google.com/vt/lyrs=y" in htxt
        assert "arcgisonline.com" in htxt and "tile.openstreetmap.org" in htxt
        assert "assets/tiles/{z}/{x}/{y}.png" in htxt
        assert "wardsPoly" in htxt and "pipWard" in htxt and "gis-bar" in htxt
        p("  [Map HTML 5-Layer OK]", os.path.basename(html_f), os.path.getsize(html_f), "bytes")

    p("=== 4C. KIEM TRA LUONG KHACH HANG (DANG NHAP GMAIL/SDT/MAKH, + THEM LT AN MA, BAN DO & DOI HANG) ===")
    for kh_ident in ("jihoon.park@gmail.com", "01012345001", "KH001", "kh001"):
        app.DoCmd.Close(2, "frmMenuChinh", 2)
        app.DoCmd.OpenForm("frmDangNhap")
        app.Forms("frmDangNhap").Controls("txtMaHoacEmail").Value = kh_ident
        app.Forms("frmDangNhap").Controls("txtMatKhau").Value = "123456"
        app.Forms("frmDangNhap").ThucHienDangNhap()
        assert app.Eval("CurRole()") == "Khách hàng" and app.Eval("CurMaKH()") == "KH001", f"Dang nhap KH bang {kh_ident} that bai!"
    p("  [Login KH OK] Dang nhap thanh cong bang Gmail, SDT va MaKH -> KH001")

    f_mkh = app.Forms("frmMenuChinh")
    assert f_mkh.Controls("cmdGiaHanTV").Enabled

    app.DoCmd.OpenForm("frmBanDo")
    fbd_kh = app.Forms("frmBanDo")
    assert "DV_ALL" not in fbd_kh.Controls("cboCheDo").RowSource and "XP_ALL" not in fbd_kh.Controls("cboCheDo").RowSource
    assert "KH001" in fbd_kh.Controls("cboKhachHang").RowSource and "KH002" not in fbd_kh.Controls("cboKhachHang").RowSource
    assert "LT001" in fbd_kh.Controls("cboMaLT").RowSource and "LT002" not in fbd_kh.Controls("cboMaLT").RowSource
    fbd_kh.Controls("cboCheDo").Value = "LT_MODE"
    fbd_kh.Controls("cboMaLT").Value = "LT001"
    fbd_kh.VeBanDo()
    assert fbd_kh.Controls("lstBanDo").ListCount - 1 > 0
    app.DoCmd.Close(2, "frmBanDo", 2)
    p("  [KH Map Filter OK] Khong lo DV_ALL/XP_ALL, chi hien thi KH001 va LT001")

    app.DoCmd.OpenForm("frmGiaHanTV", 0, "", "", -1, 0, "KH001")
    fgh_kh = app.Forms("frmGiaHanTV")
    assert fgh_kh.Controls("cboMaKH").Value == "KH001" and fgh_kh.Controls("cboMaKH").Locked
    app.DoCmd.Close(2, "frmGiaHanTV", 2)
    p("  [KH NangHangTV OK] cboMaKH locked = True -> KH001")

    cnt_before = int(app.Eval('DCount("*", "LichTrinh")'))
    app.DoCmd.OpenForm("frmLichTrinh")
    flt = app.Forms("frmLichTrinh")
    assert not flt.Controls("cmdXoa").Visible, "Nut Xoa LT phai an voi Khach hang!"
    assert flt.Controls("MaLT").Visible and flt.Controls("MaLT").Locked
    flt.TaoLichTrinhMoi("")
    assert flt.NewRecord
    assert not flt.Controls("MaLT").Visible, "Khi bam + Them LT, o MaLT phai AN voi Khach hang!"
    assert flt.Controls("MaLT").Locked
    assert not flt.Dirty, "Bam + Them LT KHONG duoc lam dirty!"
    assert int(app.Eval('DCount("*", "LichTrinh")')) == cnt_before, "Bam + Them LT KHONG duoc chen DB!"
    assert not flt.LuuLichTrinh(True), "Luu khi chua nhap ngay phai bi chan!"
    flt.Controls("NgayBD").Value = datetime.datetime(2026, 12, 20)
    flt.Controls("NgayKT").Value = datetime.datetime(2026, 12, 21)
    assert flt.LuuLichTrinh(True), "Luu lich trinh hop le phai thanh cong!"
    new_code = flt.Controls("MaLT").Value
    assert new_code == "LT008", f"Ma LT tu sinh phai la LT008, nhan duoc: {new_code}"
    assert flt.Controls("MaLT").Visible, "Sau khi Luu xong, o MaLT phai HIEN thi ma LT008!"
    assert int(app.Eval('DCount("*", "LichTrinh")')) == cnt_before + 1
    p("  [KH Itinerary OK] + Them LT an ma & khong chen DB -> Luu tu sinh", new_code, "& hien thi ma!")
    app.DoCmd.Close(2, "frmLichTrinh", 2)
    db.Execute("DELETE FROM LichTrinh WHERE MaLT='LT008'", dbFailOnError)

    # Dang nhap lai Admin NV01
    app.DoCmd.Close(2, "frmMenuChinh", 2)
    app.DoCmd.OpenForm("frmDangNhap")
    app.Forms("frmDangNhap").Controls("txtMaHoacEmail").Value = "nv01"
    app.Forms("frmDangNhap").Controls("txtMatKhau").Value = "123456"
    app.Forms("frmDangNhap").ThucHienDangNhap()

    p("=== 5. KIEM TRA TOI UU LO TRINH (LT003) ===")
    res_opt = app.Eval('ToiUuLichTrinh("LT003", Null)')
    p("  Ket qua ToiUuLichTrinh(LT003):", res_opt.replace("\r\n", " | "))
    rs = db.OpenRecordset("SELECT QuangDuong, ShapeLT FROM LichTrinh WHERE MaLT='LT003'")
    qd, shp = rs.Fields(0).Value, rs.Fields(1).Value
    rs.Close()
    p("  LT003 sau toi uu -> QuangDuong:", qd, "km | ShapeLT:", str(shp)[:48] + "...")
    assert qd and qd > 0 and str(shp).startswith("LINESTRING(")

    p("=== 6. KIEM TRA TAT CA 6 CHI TIEU THONG KE TK01 - TK06 ===")
    app.DoCmd.OpenForm("frmThongKe")
    ftk = app.Forms("frmThongKe")
    for code in ["TK01", "TK02", "TK03", "TK04", "TK05", "TK06"]:
        ftk.Controls("cboLoaiBC").Value = code
        ftk.ChayThongKe()
        rows = ftk.Controls("lstKetQua").ListCount - 1
        p("  [Stats %s] -> %d rows | %s" % (code, rows, ftk.Controls("lblMoTaBC").Caption))
        assert rows >= 1, "Thong ke %s khong co du lieu!" % code
    app.DoCmd.Close(2, "frmThongKe", 2)

    p("=== 7. KIEM TRA SAO LUU DU LIEU & 3 BAO CAO IN AN ===")
    bkp_path = r"d:\prjBtnhom\Backup\DokkaebiBackup_Initial.accdb"
    if not os.path.exists(os.path.dirname(bkp_path)):
        os.makedirs(os.path.dirname(bkp_path))
    app.DoCmd.Close(2, "frmMenuChinh", 2)

    assert app.CurrentProject.AllReports.Count == 3, f"Phai co DUNG 3 Reports, thay {app.CurrentProject.AllReports.Count}"
    for rpt, wh in [("rptLichTrinh", "MaLT='LT001'"), ("rptChiPhiLichTrinh", "MaLT='LT001'"), ("rptThongKeTongHop", "")]:
        app.DoCmd.OpenReport(rpt, 2, "", wh)  # acViewPreview = 2
        assert not app.Reports(rpt).PopUp, rpt + " chua dat PopUp=No!"
        p("  [Report OK]", rpt, "PopUp=No")
        app.DoCmd.Close(3, rpt, 2)

    # Reset LT003 ve trang thai ban dau truoc khi sao luu
    db.Execute("UPDATE ChiTietLichTrinh SET ThuTu=Null, NgayThamQuan=Null, GioDen=Null WHERE MaLT='LT003'", dbFailOnError)
    db.Execute("UPDATE LichTrinh SET QuangDuong=0, ShapeLT=Null WHERE MaLT='LT003'", dbFailOnError)

    ok_bkp = app.Eval('SaoLuuDuLieu("' + bkp_path + '")')
    p("  [Backup OK]", ok_bkp, os.path.getsize(bkp_path), "bytes")
    assert ok_bkp

    done["ok"] = True
    app.CloseCurrentDatabase()
    app.Quit()
    del db, app
    gc.collect()
    p("=== TAT CA KIEM THU THANH CONG 100%! ===")


if __name__ == "__main__":
    main()
