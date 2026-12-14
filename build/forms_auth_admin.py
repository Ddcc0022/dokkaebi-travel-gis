# -*- coding: utf-8 -*-
"""Cac form Phan he 1.1 Quan tri he thong, Dang nhap (khong mat khau), Dang ky & Menu chinh (11 bang ERD)."""
from common import (
    C_PRIMARY, C_PRIMARY2, C_ACCENT, C_GREEN, C_RED, C_GRAY,
    C_BG, C_WHITE, C_TEXT, C_BORDER, C_LIGHT,
)
from ui_helpers import FormBuilder


def build_frmDangNhap(a, banner_path):
    fb = FormBuilder(a, "frmDangNhap", "Đăng nhập - Hệ thống Dokkaebi Travel", 18.8, 11.4,
                     allow_add=False, allow_del=False)
    fb.rect(0, 0, 8.8, 11.4, bg=C_PRIMARY, border=C_PRIMARY)
    fb.image("imgBanner", 0, 0, 8.8, 11.4, banner_path, size_mode=1)

    fb.card(9.2, 0.45, 9.15, 10.5)
    fb.label(9.6, 0.85, 8.35, 0.7, "ĐĂNG NHẬP HỆ THỐNG", size=14, bold=True, color=C_PRIMARY, align=2)
    fb.label(9.6, 1.55, 8.35, 0.5, "Công ty TNHH Dokkaebi Travel • Nha Trang", size=9, color=C_GRAY, align=2)
    fb.rect(11.5, 2.12, 4.5, 0.06, bg=C_ACCENT, border=C_ACCENT)

    fb.combo("cboQuick", 9.65, 2.55, 8.25, 0.72,
             row_type="Value List",
             row_source='"NV01";"Quản trị viên (NV01 - Nguyễn Văn An)";'
                        '"NV02";"Nhân viên tư vấn (NV02 - Trần Thị Bích)";'
                        '"NV03";"Nhân viên điều hành (NV03 - Lê Hoàng Cường)";'
                        '"KH001";"Khách hàng mẫu (KH001 - Park Ji-hoon)"',
             col_count=2, widths_cm=[0, 5.8], limit_to_list=True,
             label="Chọn nhanh:", lw=2.35)

    fb.textbox("txtMaHoacEmail", 9.65, 3.65, 8.25, 0.76, label="Mã / SĐT / Gmail:", lw=2.85)
    fb.label(9.65, 4.52, 8.25, 0.46, "Nhập MaNV (NV01..) hoặc MaKH / SĐT / Gmail khách hàng", size=8, color=C_GRAY, align=2)
    fb.label(9.65, 5.05, 8.25, 0.48, "", size=9, bold=True, color=C_RED, align=2, name="lblThongBao")

    btn = fb.button("cmdDangNhap", 9.65, 5.68, 8.25, 0.88, "ĐĂNG NHẬP HỆ THỐNG", bg=C_PRIMARY, size=10)
    btn.Default = True

    fb.button("cmdDangKy", 9.65, 6.80, 8.25, 0.76, "Đăng ký khách hàng", bg=C_GREEN, size=9)
    fb.button("cmdVangLai", 9.65, 7.72, 8.25, 0.76, "Vào xem không cần đăng nhập (Vãng lai)", bg=C_ACCENT, size=9)

    fb.rect(9.65, 8.68, 8.25, 1.15, bg=C_LIGHT, border=C_BORDER)
    fb.label(9.85, 8.76, 7.85, 1.0,
             "Đăng nhập nhanh theo mã hồ sơ:\r\n• QTV: NV01   • NV: NV02 / NV03   • KH: KH001 / 01012345001 / jihoon.park@gmail.com",
             size=8, color=C_TEXT)
    fb.button("cmdThoat", 15.3, 10.02, 2.6, 0.68, "Thoát", bg=C_GRAY, size=9)

    code = r'''
Private Sub Form_Load()
    On Error Resume Next
    Dim ico As String
    ico = CurrentProject.Path & "\assets\dokkaebi.ico"
    If Dir(ico) <> "" Then
        CurrentDb.Properties("AppIcon") = ico
        Application.RefreshTitleBar
    End If
    DatPhien "", "", "", "", ""
    Me!txtMaHoacEmail = "NV01"
End Sub

Private Sub cboQuick_AfterUpdate()
    If Trim$(Nz(Me!cboQuick, "")) <> "" Then
        Me!txtMaHoacEmail = Me!cboQuick
        Me!lblThongBao.Caption = ""
    End If
End Sub

Public Sub ThucHienDangNhap()
    Dim keyVal As String, rs As DAO.Recordset, vaiTro As String
    keyVal = Trim$(Nz(Me!txtMaHoacEmail, ""))
    If keyVal = "" Then
        Me!lblThongBao.Caption = "Vui lòng nhập Mã NV, Mã KH, SĐT hoặc Gmail!"
        Exit Sub
    End If

    ' 1. Kiem tra bang NhanVien theo MaNV
    Set rs = CurrentDb.OpenRecordset( _
        "SELECT nv.MaNV, nv.MaLoaiNV, nv.HoNV, nv.TenNV, l.TenLoaiNV " & _
        "FROM NhanVien nv INNER JOIN LoaiNV l ON nv.MaLoaiNV=l.MaLoaiNV " & _
        "WHERE nv.MaNV=" & SQ(keyVal), dbOpenSnapshot)
    If Not rs.EOF Then
        vaiTro = XacDinhVaiTroNV(rs!MaLoaiNV)
        DatPhien rs!MaNV, vaiTro, rs!MaNV, "", rs!HoNV & " " & rs!TenNV
        rs.Close
        DoCmd.Close acForm, Me.Name
        MoForm "frmMenuChinh"
        Exit Sub
    End If
    rs.Close

    ' 2. Kiem tra bang KhachHang theo MaKH, SDT hoac Gmail
    Set rs = CurrentDb.OpenRecordset( _
        "SELECT MaKH, HoKH, TenKH FROM KhachHang " & _
        "WHERE MaKH=" & SQ(keyVal) & " Or SDT=" & SQ(keyVal) & " Or Gmail=" & SQ(keyVal), dbOpenSnapshot)
    If Not rs.EOF Then
        DatPhien rs!MaKH, "Khách hàng", "", rs!MaKH, rs!HoKH & " " & rs!TenKH
        rs.Close
        DoCmd.Close acForm, Me.Name
        MoForm "frmMenuChinh"
        Exit Sub
    End If
    rs.Close

    Me!lblThongBao.Caption = "Không tìm thấy Nhân viên hoặc Khách hàng phù hợp!"
End Sub

Private Sub cmdDangNhap_Click()
    ThucHienDangNhap
End Sub

Private Sub cmdDangKy_Click()
    MoForm "frmDangKy", , , True
End Sub

Private Sub cmdVangLai_Click()
    DatPhien "guest", "Khách vãng lai", "", "", "Người dùng vãng lai"
    DoCmd.Close acForm, Me.Name
    MoForm "frmMenuChinh"
End Sub

Private Sub cmdThoat_Click()
    Application.Quit
End Sub
'''
    fb.finish(code)


def build_frmDangKy(a):
    fb = FormBuilder(a, "frmDangKy", "Đăng ký hồ sơ khách hàng mới", 15.2, 8.8,
                     popup=False, modal=False, allow_add=False, allow_del=False)
    fb.header("ĐĂNG KÝ HỒ SƠ KHÁCH HÀNG MỚI", "Tạo hồ sơ du khách mới trên hệ thống Dokkaebi Travel (R5, R6, R7)")

    fb.card(0.4, 1.8, 14.4, 5.4, "Thông tin cá nhân khách hàng")
    fb.textbox("txtHoKH", 0.75, 2.75, 6.7, label="Họ & đệm (*):", lw=2.6)
    fb.textbox("txtTenKH", 7.8, 2.75, 6.6, label="Tên (*):", lw=2.3)

    fb.combo("cboGioiTinh", 0.75, 3.65, 6.7, row_type="Value List",
             row_source='"Nam";"Nữ";"Khác"', col_count=1, widths_cm=[3.5],
             label="Giới tính (*):", lw=2.6, default='"Nam"')
    fb.textbox("txtNgaySinh", 7.8, 3.65, 6.6, label="Ngày sinh:", lw=2.3, fmt="dd/mm/yyyy")

    fb.textbox("txtSDT", 0.75, 4.55, 6.7, label="Điện thoại (*):", lw=2.6)
    fb.textbox("txtGmail", 7.8, 4.55, 6.6, label="Gmail (*):", lw=2.3)

    fb.textbox("txtDiaChi", 0.75, 5.45, 13.65, label="Địa chỉ:", lw=2.6)
    fb.label(0.75, 6.32, 13.65, 0.55,
             "Sau khi đăng ký, bạn có thể đăng nhập bằng Mã KH (KHxxx), Số điện thoại hoặc địa chỉ Gmail vừa tạo.",
             size=8, color=C_PRIMARY2)

    fb.button("cmdLuu", 4.5, 7.55, 3.4, 0.85, "✓ Hoàn tất đăng ký", bg=C_GREEN, size=10)
    fb.button("cmdHuy", 8.2, 7.55, 2.6, 0.85, "Hủy bỏ", bg=C_GRAY, size=9)

    code = r'''
Private Sub cmdHuy_Click()
    DoCmd.Close acForm, Me.Name
End Sub

Private Sub cmdLuu_Click()
    Dim ho As String, ten As String, gt As String, sdt As String, gm As String, dc As String
    Dim ns As Variant, maKH As String
    On Error GoTo EH

    ho = Trim$(Nz(Me!txtHoKH, ""))
    ten = Trim$(Nz(Me!txtTenKH, ""))
    gt = Trim$(Nz(Me!cboGioiTinh, "Nam"))
    sdt = Trim$(Nz(Me!txtSDT, ""))
    gm = Trim$(Nz(Me!txtGmail, ""))
    dc = Trim$(Nz(Me!txtDiaChi, ""))
    ns = Me!txtNgaySinh

    If ho = "" Or ten = "" Or sdt = "" Or gm = "" Then
        MsgW "Vui lòng nhập đầy đủ Họ, Tên, Điện thoại và Gmail (*).", vbExclamation
        Exit Sub
    End If
    If gt <> "Nam" And gt <> "Nữ" And gt <> "Khác" Then
        MsgW "R5: Giới tính chỉ nhận Nam, Nữ hoặc Khác.", vbExclamation
        Exit Sub
    End If
    If Not IsNull(ns) And Nz(ns, "") <> "" Then
        If CDate(ns) >= Date Then
            MsgW "R6: Ngày sinh phải nhỏ hơn ngày hiện tại.", vbExclamation
            Exit Sub
        End If
    End If
    If Not KiemTraGmailHopLe(gm) Then
        MsgW "R7: Địa chỉ Gmail phải đúng định dạng (chứa ký tự '@').", vbExclamation
        Exit Sub
    End If
    If DCount("*", "KhachHang", "SDT=" & SQ(sdt)) > 0 Then
        MsgW "R7: Số điện thoại này đã được đăng ký!", vbExclamation
        Exit Sub
    End If
    If DCount("*", "KhachHang", "Gmail=" & SQ(gm)) > 0 Then
        MsgW "R7: Địa chỉ Gmail này đã được đăng ký!", vbExclamation
        Exit Sub
    End If

    maKH = NextMa("KhachHang", "MaKH", "KH", 3)
    CurrentDb.Execute "INSERT INTO KhachHang (MaKH, MaLoaiKH, HoKH, TenKH, NgaySinh, DiaChi, SDT, GioiTinh, Gmail) VALUES (" & _
        SQ(maKH) & ",'TH'," & SQ(ho) & "," & SQ(ten) & "," & SqlDate(ns) & "," & SQ(dc) & "," & SQ(sdt) & "," & SQ(gt) & "," & SQ(gm) & ")", dbFailOnError

    MsgW "Đăng ký thành công!" & vbCrLf & "Mã khách hàng: " & maKH & vbCrLf & "Bạn có thể đăng nhập bằng Mã KH, SĐT hoặc Gmail.", vbInformation
    If CurrentProject.AllForms("frmDangNhap").IsLoaded Then
        Forms("frmDangNhap")!txtMaHoacEmail = maKH
    End If
    LamMoiMenu
    DoCmd.Close acForm, Me.Name
    Exit Sub
EH:
    MsgW "Lỗi khi đăng ký: " & Err.Description, vbCritical
End Sub
'''
    fb.finish(code)


def build_frmMenuChinh(a, logo_path):
    fb = FormBuilder(a, "frmMenuChinh", "Bàn làm việc trung tâm - Dokkaebi Travel Nha Trang", 25.8, 14.8,
                     allow_add=False, allow_del=False)

    fb.rect(0, 0, 25.8, 1.52, bg=C_PRIMARY, border=C_PRIMARY)
    fb.rect(0, 1.52, 25.8, 0.09, bg=C_ACCENT, border=C_ACCENT)
    fb.image("imgLogo", 0.35, 0.16, 1.2, 1.2, logo_path)
    fb.label(1.75, 0.18, 17.5, 0.65, "HỆ THỐNG TỐI ƯU HÓA LỊCH TRÌNH CÁ NHÂN — DOKKAEBI TRAVEL",
             size=12, bold=True, color=C_WHITE)
    fb.label(1.75, 0.86, 17.5, 0.5, "37 Tô Hiến Thành, P. Tân Lập, TP. Nha Trang",
             size=9, color=C_LIGHT, name="lblXinChao")

    fb.button("cmdLamMoi", 19.65, 0.36, 2.7, 0.8, "↻ Làm mới", bg=C_PRIMARY2)
    fb.button("cmdDangXuat", 22.55, 0.36, 2.9, 0.8, "Đăng xuất", bg=C_RED)

    kpis = [
        ("lblK1", "ĐIỂM ĐẾN DỊCH VỤ", C_PRIMARY),
        ("lblK2", "DỊCH VỤ ĐI KÈM", C_PRIMARY2),
        ("lblK3", "KHÁCH HÀNG", C_GREEN),
        ("lblK4", "LỊCH TRÌNH DU LỊCH", C_ACCENT),
        ("lblK5", "CHẶNG THAM QUAN", C_PRIMARY),
        ("lblK6", "CHẶNG CÓ DV ĐI KÈM", C_GREEN),
    ]
    for i, (kn, kt, kc) in enumerate(kpis):
        kx = 0.4 + i * 4.2
        fb.rect(kx, 1.85, 3.98, 1.48, bg=C_WHITE, border=C_BORDER)
        fb.rect(kx, 1.85, 0.14, 1.48, bg=kc, border=kc)
        fb.label(kx + 0.3, 1.96, 3.55, 0.42, kt, size=8, bold=True, color=C_GRAY)
        fb.label(kx + 0.3, 2.42, 3.55, 0.76, "0", size=16, bold=True, color=kc, name=kn)

    cw, ch = 8.15, 5.25
    xs = [0.4, 8.82, 17.25]
    y1, y2 = 3.58, 9.12

    # Quan tri he thong
    fb.card(xs[0], y1, cw, ch, "QUẢN TRỊ HỆ THỐNG", accent=C_PRIMARY)
    fb.button("cmdTaiKhoan", xs[0] + 0.35, y1 + 1.05, cw - 0.7, 1.08, "Quản lý Nhân sự & Hồ sơ truy cập", bg=C_PRIMARY)
    fb.button("cmdSaoLuu", xs[0] + 0.35, y1 + 2.38, cw - 0.7, 1.08, "Sao lưu & Khôi phục dữ liệu", bg=C_PRIMARY2)
    fb.button("cmdTroGiup", xs[0] + 0.35, y1 + 3.71, cw - 0.7, 1.08, "Trợ giúp & 15 RBTV R1–R15", bg=C_GRAY)

    # Quan ly diem den dich vu
    fb.card(xs[1], y1, cw, ch, "QUẢN LÝ ĐIỂM ĐẾN DỊCH VỤ", accent=C_PRIMARY)
    fb.button("cmdDiemDen", xs[1] + 0.35, y1 + 1.05, cw - 0.7, 1.08, "Quản lý Điểm đến dịch vụ (WKT Point)", bg=C_PRIMARY)
    fb.button("cmdTraCuuDD", xs[1] + 0.35, y1 + 2.38, cw - 0.7, 1.08, "Tìm kiếm & Tra cứu quá trình hoạt động", bg=C_PRIMARY2)
    fb.button("cmdBanDoDD", xs[1] + 0.35, y1 + 3.71, cw - 0.7, 1.08, "Bản đồ không gian điểm đến Nha Trang (GIS)", bg=C_GREEN)

    # Quan ly khach hang
    fb.card(xs[2], y1, cw, ch, "QUẢN LÝ KHÁCH HÀNG", accent=C_GREEN)
    fb.button("cmdKhachHang", xs[2] + 0.35, y1 + 1.05, cw - 0.7, 1.08, "Hồ sơ & Lịch sử hoạt động khách hàng", bg=C_GREEN)
    fb.button("cmdGiaHanTV", xs[2] + 0.35, y1 + 2.38, cw - 0.7, 1.08, "Nâng hạng & Đổi gói thành viên", bg=C_PRIMARY2)
    fb.button("cmdDangKyKH", xs[2] + 0.35, y1 + 3.71, cw - 0.7, 1.08, "Đăng ký nhanh hồ sơ khách hàng mới", bg=C_ACCENT)

    # Quan ly danh muc (7 bang)
    fb.card(xs[0], y2, cw, ch, "QUẢN LÝ DANH MỤC HỆ THỐNG", accent=C_PRIMARY)
    bw2 = (cw - 0.9) / 2
    fb.button("cmdLoaiDDDV", xs[0] + 0.35, y2 + 0.95, bw2, 0.88, "Loại điểm đến", bg=C_PRIMARY)
    fb.button("cmdXaPhuong", xs[0] + 0.55 + bw2, y2 + 0.95, bw2, 0.88, "Xã / Phường", bg=C_PRIMARY)
    fb.button("cmdDVDiKem", xs[0] + 0.35, y2 + 1.98, bw2, 0.88, "DV đi kèm", bg=C_PRIMARY2)
    fb.button("cmdNhanVien", xs[0] + 0.55 + bw2, y2 + 1.98, bw2, 0.88, "Nhân viên", bg=C_PRIMARY2)
    fb.button("cmdLoaiDVDK", xs[0] + 0.35, y2 + 3.01, bw2, 0.88, "Loại DV đi kèm", bg=C_PRIMARY)
    fb.button("cmdLoaiNV", xs[0] + 0.55 + bw2, y2 + 3.01, bw2, 0.88, "Loại nhân viên", bg=C_PRIMARY)
    fb.button("cmdLoaiKH", xs[0] + 0.35, y2 + 4.04, cw - 0.7, 0.88, "Danh mục Loại khách hàng & Hạng thành viên", bg=C_PRIMARY2)

    # Quan ly lich trinh
    fb.card(xs[1], y2, cw, ch, "QUẢN LÝ & TỐI ƯU LỊCH TRÌNH", accent=C_ACCENT)
    fb.button("cmdLichTrinh", xs[1] + 0.35, y2 + 1.02, cw - 0.7, 1.14, "LẬP & TỐI ƯU HÓA LỊCH TRÌNH", bg=C_ACCENT, size=10)
    fb.button("cmdDeXuatDV", xs[1] + 0.35, y2 + 2.40, cw - 0.7, 1.06, "Gợi ý dịch vụ đi kèm theo Xã/Phường", bg=C_PRIMARY)
    fb.button("cmdXuLySuCo", xs[1] + 0.35, y2 + 3.70, cw - 0.7, 1.06, "Xử lý sự cố & Tái tối ưu thời gian thực", bg=C_RED)

    # Bao cao - thong ke
    fb.card(xs[2], y2, cw, ch, "BÁO CÁO – THỐNG KÊ & IN ẤN", accent=C_PRIMARY)
    fb.button("cmdThongKe", xs[2] + 0.35, y2 + 1.05, cw - 0.7, 1.08, "Trung tâm Thống kê tổng hợp (6 chỉ tiêu)", bg=C_PRIMARY)
    fb.button("cmdInLT", xs[2] + 0.35, y2 + 2.38, cw - 0.7, 1.08, "Xem / In phiếu Lịch trình du lịch chi tiết", bg=C_PRIMARY2)
    fb.button("cmdInPhieuDV", xs[2] + 0.35, y2 + 3.71, cw - 0.7, 1.08, "Xem / In Phiếu dự toán chi phí vé", bg=C_GREEN)

    code = r'''
Public Sub CapNhatThongKe()
    Dim tenHang As String, infoExtra As String
    On Error Resume Next
    If CurRole() = "" Then DatPhien "NV01", "Quản trị viên", "NV01", "", "Nguyễn Văn An"
    If IsKH() And CurMaKH() <> "" Then
        tenHang = Nz(DLookup("TenLoaiKH", "LoaiKH", "MaLoaiKH=" & SQ(Nz(DLookup("MaLoaiKH", "KhachHang", "MaKH=" & SQ(CurMaKH())), "TH"))), "")
        infoExtra = IIf(tenHang <> "", "  |  Hạng: " & tenHang, "")
    End If
    Me!lblXinChao.Caption = "Người dùng: " & CurHoTen() & " (" & CurUser() & ")  |  Vai trò: " & CurRole() & infoExtra & "  |  37 Tô Hiến Thành, Nha Trang"
    Me!lblK1.Caption = DCount("*", "DiemDenDichVu")
    Me!lblK2.Caption = DCount("*", "DVDiKem")
    Me!lblK3.Caption = DCount("*", "KhachHang")
    If IsKH() And CurMaKH() <> "" Then
        Me!lblK4.Caption = DCount("*", "LichTrinh", "MaKH=" & SQ(CurMaKH()))
        Me!lblK5.Caption = DCount("*", "ChiTietLichTrinh", "MaLT IN (SELECT MaLT FROM LichTrinh WHERE MaKH=" & SQ(CurMaKH()) & ")")
        Me!lblK6.Caption = DCount("*", "ChiTietLichTrinh", "MaLT IN (SELECT MaLT FROM LichTrinh WHERE MaKH=" & SQ(CurMaKH()) & ") AND SoLuongDVDK Is Not Null")
    Else
        Me!lblK4.Caption = DCount("*", "LichTrinh")
        Me!lblK5.Caption = DCount("*", "ChiTietLichTrinh")
        Me!lblK6.Caption = DCount("*", "ChiTietLichTrinh", "SoLuongDVDK Is Not Null")
    End If
    PhanQuyen
End Sub

Private Sub PhanQuyen()
    Me!cmdTaiKhoan.Enabled = IsAdmin()
    Me!cmdSaoLuu.Enabled = IsAdmin()

    Me!cmdDiemDen.Enabled = (IsAdmin() Or IsNV())
    Me!cmdTraCuuDD.Enabled = True
    Me!cmdBanDoDD.Enabled = True

    Me!cmdKhachHang.Enabled = Not IsGuest()
    If IsKH() Then
        Me!cmdKhachHang.Caption = "Hồ sơ cá nhân && Lịch sử chuyến đi của tôi"
        Me!cmdGiaHanTV.Caption = "Nâng hạng && Đổi gói thành viên của tôi"
    Else
        Me!cmdKhachHang.Caption = "Hồ sơ && Lịch sử hoạt động khách hàng"
        Me!cmdGiaHanTV.Caption = "Nâng hạng && Đổi gói thành viên"
    End If
    Me!cmdGiaHanTV.Enabled = Not IsGuest()
    Me!cmdDangKyKH.Enabled = (IsAdmin() Or IsNV() Or IsGuest())

    Me!cmdLoaiDDDV.Enabled = IsAdmin()
    Me!cmdXaPhuong.Enabled = IsAdmin()
    Me!cmdDVDiKem.Enabled = (IsAdmin() Or IsNV())
    Me!cmdNhanVien.Enabled = IsAdmin()
    Me!cmdLoaiDVDK.Enabled = IsAdmin()
    Me!cmdLoaiNV.Enabled = IsAdmin()
    Me!cmdLoaiKH.Enabled = IsAdmin()

    Me!cmdLichTrinh.Enabled = Not IsGuest()
    Me!cmdDeXuatDV.Enabled = Not IsGuest()
    Me!cmdXuLySuCo.Enabled = Not IsGuest()

    Me!cmdThongKe.Enabled = (IsAdmin() Or IsNV())
    Me!cmdInLT.Enabled = Not IsGuest()
    Me!cmdInPhieuDV.Enabled = Not IsGuest()
End Sub

Private Sub Form_Load(): CapNhatThongKe: End Sub
Private Sub Form_Activate(): CapNhatThongKe: End Sub
Private Sub cmdLamMoi_Click(): CapNhatThongKe: End Sub

Private Sub cmdDangXuat_Click()
    DongTatCaForm Me.Name
    DatPhien "", "", "", "", ""
    DoCmd.Close acForm, Me.Name
    MoForm "frmDangNhap"
End Sub

Private Sub cmdTaiKhoan_Click(): MoForm "frmTaiKhoan": End Sub
Private Sub cmdSaoLuu_Click(): MoForm "frmSaoLuu": End Sub
Private Sub cmdTroGiup_Click(): MoForm "frmTroGiup": End Sub

Private Sub cmdDiemDen_Click(): MoForm "frmDiemDen": End Sub
Private Sub cmdTraCuuDD_Click(): MoForm "frmTraCuuDiemDen": End Sub
Private Sub cmdBanDoDD_Click(): MoForm "frmBanDo", , "DD_ALL": End Sub

Private Sub cmdKhachHang_Click()
    If IsKH() And CurMaKH() <> "" Then
        MoForm "frmKhachHang", "MaKH=" & SQ(CurMaKH())
    Else
        MoForm "frmKhachHang"
    End If
End Sub
Private Sub cmdGiaHanTV_Click()
    If IsKH() And CurMaKH() <> "" Then
        MoForm "frmGiaHanTV", , CurMaKH(), True
    Else
        MoForm "frmGiaHanTV", , , True
    End If
    CapNhatThongKe
End Sub
Private Sub cmdDangKyKH_Click(): MoForm "frmDangKy", , , True: End Sub

Private Sub cmdLoaiDDDV_Click(): MoForm "frmLoaiDDDV": End Sub
Private Sub cmdXaPhuong_Click(): MoForm "frmXaPhuong": End Sub
Private Sub cmdDVDiKem_Click(): MoForm "frmDVDiKem": End Sub
Private Sub cmdNhanVien_Click(): MoForm "frmNhanVien": End Sub
Private Sub cmdLoaiDVDK_Click(): MoForm "frmLoaiDVDK": End Sub
Private Sub cmdLoaiNV_Click(): MoForm "frmLoaiNV": End Sub
Private Sub cmdLoaiKH_Click(): MoForm "frmLoaiKH": End Sub

Private Sub cmdLichTrinh_Click()
    If IsKH() And CurMaKH() <> "" Then
        MoForm "frmLichTrinh", "MaKH=" & SQ(CurMaKH())
    Else
        MoForm "frmLichTrinh"
    End If
End Sub

Private Sub cmdDeXuatDV_Click()
    Dim ma As String
    If IsKH() And CurMaKH() <> "" Then
        ma = Nz(DLookup("MaLT", "LichTrinh", "MaKH=" & SQ(CurMaKH())), "")
    Else
        ma = Nz(DLookup("MaLT", "LichTrinh"), "LT001")
    End If
    If ma = "" Then
        MsgW "Chưa có lịch trình nào. Hãy lập lịch trình trước!", vbInformation
        Exit Sub
    End If
    MoForm "frmDeXuatDVDK", , ma, True
End Sub

Private Sub cmdXuLySuCo_Click()
    Dim ma As String
    If IsKH() And CurMaKH() <> "" Then
        ma = Nz(DLookup("MaLT", "LichTrinh", "MaKH=" & SQ(CurMaKH())), "")
    Else
        ma = Nz(DLookup("MaLT", "LichTrinh", "MaLT='LT006'"), Nz(DLookup("MaLT", "LichTrinh"), ""))
    End If
    MoForm "frmXuLySuCo", , ma, True
End Sub

Private Sub cmdThongKe_Click(): MoForm "frmThongKe": End Sub

Private Sub cmdInLT_Click()
    Dim ma As String
    If IsKH() And CurMaKH() <> "" Then
        ma = Nz(DLookup("MaLT", "LichTrinh", "MaKH=" & SQ(CurMaKH())), "")
    Else
        ma = "LT001"
    End If
    If ma = "" Then
        MsgW "Bạn chưa có lịch trình nào để in.", vbInformation
        Exit Sub
    End If
    DoCmd.OpenReport "rptLichTrinh", acViewPreview, , "MaLT=" & SQ(ma)
End Sub

Private Sub cmdInPhieuDV_Click()
    Dim ma As String
    If IsKH() And CurMaKH() <> "" Then
        ma = Nz(DLookup("MaLT", "LichTrinh", "MaKH=" & SQ(CurMaKH())), "")
    Else
        ma = "LT001"
    End If
    If ma = "" Then
        MsgW "Bạn chưa có lịch trình nào để in dự toán.", vbInformation
        Exit Sub
    End If
    DoCmd.OpenReport "rptChiPhiLichTrinh", acViewPreview, , "MaLT=" & SQ(ma)
End Sub
'''
    fb.finish(code)


def build_frmTaiKhoan(a):
    fb = FormBuilder(a, "frmTaiKhoan", "Quản lý Nhân sự & Tài khoản truy cập", 22.0, 12.2,
                     allow_add=False, allow_del=False)
    fb.header("QUẢN LÝ NHÂN SỰ & HỒ SƠ TRUY CẬP HỆ THỐNG",
              "Quản lý nhân viên (MaNV, HoNV, TenNV, MaLoaiNV -> phân quyền QTV/NV) và tra cứu hồ sơ truy cập khách hàng")

    fb.card(0.35, 1.75, 11.1, 10.1, "Danh sách hồ sơ có thể đăng nhập")
    fb.combo("cboLocNhom", 0.65, 2.62, 6.4, row_type="Value List",
             row_source='"";"(Tất cả Nhân viên & Khách hàng)";"NV";"Nhân viên (bảng NhanVien)";"KH";"Khách hàng (bảng KhachHang)"',
             col_count=2, widths_cm=[0, 4.6], limit_to_list=True, label="Nhóm:", lw=1.6)
    fb.button("cmdTaiLai", 7.25, 2.6, 2.2, 0.72, "↻ Tải lại", bg=C_PRIMARY2)

    fb.listbox("lstDS", 0.65, 3.52, 10.5, 8.0,
               row_source="SELECT 'NV:' & nv.MaNV AS Khoa, nv.MaNV AS [Mã ĐN], nv.HoNV & ' ' & nv.TenNV AS [Họ và tên], l.TenLoaiNV AS [Chức vụ / Hạng], IIf(nv.MaLoaiNV='LNV01','Quản trị viên','Nhân viên') AS [Vai trò] FROM NhanVien nv INNER JOIN LoaiNV l ON nv.MaLoaiNV=l.MaLoaiNV ORDER BY nv.MaNV",
               col_count=5, widths_cm=[0, 1.7, 3.4, 3.0, 2.2])

    fb.card(11.7, 1.75, 9.95, 5.45, "Thêm / Hiệu chỉnh Nhân viên (bảng NhanVien)")
    fb.textbox("txtMaNV", 12.05, 2.68, 9.25, label="Mã nhân viên (*):", lw=3.0)
    fb.textbox("txtHoNV", 12.05, 3.56, 9.25, label="Họ & đệm (*):", lw=3.0)
    fb.textbox("txtTenNV", 12.05, 4.44, 9.25, label="Tên nhân viên (*):", lw=3.0)
    fb.combo("cboMaLoaiNV", 12.05, 5.32, 9.25,
             row_source="SELECT MaLoaiNV, TenLoaiNV FROM LoaiNV ORDER BY MaLoaiNV",
             col_count=2, widths_cm=[1.5, 4.5], limit_to_list=True, label="Loại NV / Quyền (*):", lw=3.0)
    fb.button("cmdThemNV", 12.05, 6.22, 2.2, 0.76, "+ Thêm NV", bg=C_GREEN, size=8)
    fb.button("cmdLuuNV", 14.38, 6.22, 2.2, 0.76, "✓ Lưu NV", bg=C_PRIMARY, size=8)
    fb.button("cmdCapAdmin", 16.71, 6.22, 2.45, 0.76, "Cấp QTV", bg=C_ACCENT, size=8)
    fb.button("cmdXoaNV", 19.29, 6.22, 2.0, 0.76, "✕ Xóa", bg=C_RED, size=8)

    fb.card(11.7, 7.4, 9.95, 4.45, "Tra cứu nhanh hồ sơ Khách hàng (Chỉ xem)")
    fb.textbox("txtInfoKH", 12.05, 8.22, 9.25, 2.55, lw=0, locked=True, scroll=True, bg=C_LIGHT)
    fb.button("cmdMoKH", 12.05, 10.92, 9.25, 0.72, "Mở form Quản lý Khách hàng để chỉnh sửa hồ sơ này", bg=C_PRIMARY2)

    code = r'''
Private mSelKH As String

Public Sub LamMoiDS()
    Dim nh As String, s1 As String, s2 As String, sql As String
    nh = Trim$(Nz(Me!cboLocNhom, ""))
    s1 = "SELECT 'NV:' & nv.MaNV AS Khoa, nv.MaNV AS [Mã ĐN], nv.HoNV & ' ' & nv.TenNV AS [Họ và tên], l.TenLoaiNV AS [Chức vụ / Hạng], IIf(nv.MaLoaiNV='LNV01','Quản trị viên','Nhân viên') AS [Vai trò] FROM NhanVien nv INNER JOIN LoaiNV l ON nv.MaLoaiNV=l.MaLoaiNV"
    s2 = "SELECT 'KH:' & k.MaKH AS Khoa, k.MaKH AS [Mã ĐN], k.HoKH & ' ' & k.TenKH AS [Họ và tên], l2.TenLoaiKH AS [Chức vụ / Hạng], 'Khách hàng' AS [Vai trò] FROM KhachHang k INNER JOIN LoaiKH l2 ON k.MaLoaiKH=l2.MaLoaiKH"
    If nh = "NV" Then
        sql = s1 & " ORDER BY 2"
    ElseIf nh = "KH" Then
        sql = s2 & " ORDER BY 2"
    Else
        sql = s1 & " UNION ALL " & s2 & " ORDER BY 5 DESC, 2"
    End If
    Me!lstDS.RowSource = sql
End Sub

Private Sub NapChiTiet(ByVal nhom As String, ByVal ma As String)
    Dim rs As DAO.Recordset
    If nhom = "NV" Then
        Set rs = CurrentDb.OpenRecordset("SELECT * FROM NhanVien WHERE MaNV=" & SQ(ma), dbOpenSnapshot)
        If Not rs.EOF Then
            Me!txtMaNV = rs!MaNV
            Me!txtHoNV = rs!HoNV
            Me!txtTenNV = rs!TenNV
            Me!cboMaLoaiNV = rs!MaLoaiNV
        End If
        rs.Close
        mSelKH = ""
        Me!txtInfoKH = "Đang chọn Nhân viên [" & ma & "]. Đăng nhập hệ thống trực tiếp bằng Mã NV này (LNV01 = Quản trị viên)."
        Me!cmdMoKH.Enabled = False
    Else
        Set rs = CurrentDb.OpenRecordset("SELECT * FROM qryKhachHangChiTiet WHERE MaKH=" & SQ(ma), dbOpenSnapshot)
        If Not rs.EOF Then
            mSelKH = rs!MaKH
            Me!txtInfoKH = "HỒ SƠ KHÁCH HÀNG [" & rs!MaKH & "]" & vbCrLf & _
                "• Họ tên: " & rs!HoTen & " (" & Nz(rs!GioiTinh, "-") & ")" & vbCrLf & _
                "• Hạng thành viên: " & rs!TenLoaiKH & vbCrLf & _
                "• SĐT đăng nhập: " & Nz(rs!SDT, "-") & vbCrLf & _
                "• Gmail đăng nhập: " & Nz(rs!Gmail, "-")
            Me!cmdMoKH.Enabled = True
        End If
        rs.Close
    End If
End Sub

Private Sub Form_Load()
    Me!cboLocNhom = ""
    LamMoiDS
    If Me!lstDS.ListCount > 1 Then
        Me!lstDS = Me!lstDS.ItemData(1)
        lstDS_AfterUpdate
    End If
End Sub

Private Sub lstDS_AfterUpdate()
    Dim k As String
    k = Nz(Me!lstDS, "")
    If Len(k) > 3 Then NapChiTiet Left$(k, 2), Mid$(k, 4)
End Sub

Private Sub cboLocNhom_AfterUpdate(): LamMoiDS: End Sub
Private Sub cmdTaiLai_Click(): LamMoiDS: End Sub

Private Sub cmdThemNV_Click()
    Me!txtMaNV = NextMa("NhanVien", "MaNV", "NV", 2)
    Me!txtHoNV = ""
    Me!txtTenNV = ""
    Me!cboMaLoaiNV = "LNV02"
    Me!txtHoNV.SetFocus
End Sub

Private Sub cmdLuuNV_Click()
    Dim ma As String, ho As String, ten As String, ml As String
    ma = Trim$(Nz(Me!txtMaNV, ""))
    ho = Trim$(Nz(Me!txtHoNV, ""))
    ten = Trim$(Nz(Me!txtTenNV, ""))
    ml = Trim$(Nz(Me!cboMaLoaiNV, ""))
    If ma = "" Or ho = "" Or ten = "" Or ml = "" Then
        MsgW "Vui lòng nhập đầy đủ Mã NV, Họ, Tên và Loại nhân viên!", vbExclamation
        Exit Sub
    End If
    If DCount("*", "NhanVien", "MaNV=" & SQ(ma)) > 0 Then
        CurrentDb.Execute "UPDATE NhanVien SET HoNV=" & SQ(ho) & ", TenNV=" & SQ(ten) & ", MaLoaiNV=" & SQ(ml) & " WHERE MaNV=" & SQ(ma), dbFailOnError
    Else
        CurrentDb.Execute "INSERT INTO NhanVien (MaNV, MaLoaiNV, HoNV, TenNV) VALUES (" & SQ(ma) & "," & SQ(ml) & "," & SQ(ho) & "," & SQ(ten) & ")", dbFailOnError
    End If
    LamMoiDS
    MsgW "Đã lưu nhân viên [" & ma & " - " & ho & " " & ten & "] (" & XacDinhVaiTroNV(ml) & ").", vbInformation
End Sub

Private Sub cmdCapAdmin_Click()
    If Trim$(Nz(Me!txtMaNV, "")) = "" Then Exit Sub
    Me!cboMaLoaiNV = "LNV01"
    cmdLuuNV_Click
End Sub

Private Sub cmdXoaNV_Click()
    Dim ma As String
    On Error GoTo EH
    ma = Trim$(Nz(Me!txtMaNV, ""))
    If ma = "" Then Exit Sub
    If ma = CurMaNV() Then
        MsgW "Không thể xóa hồ sơ nhân viên đang đăng nhập!", vbExclamation
        Exit Sub
    End If
    If MsgW("Xác nhận xóa nhân viên [" & ma & "]?", vbYesNo + vbQuestion) <> vbYes Then Exit Sub
    CurrentDb.Execute "DELETE FROM NhanVien WHERE MaNV=" & SQ(ma), dbFailOnError
    LamMoiDS
    MsgW "Đã xóa nhân viên [" & ma & "].", vbInformation
    Exit Sub
EH:
    MsgW "Không thể xóa nhân viên (đang phụ trách lịch trình): " & Err.Description, vbExclamation
End Sub

Private Sub cmdMoKH_Click()
    If mSelKH <> "" Then MoForm "frmKhachHang", "MaKH=" & SQ(mSelKH)
End Sub
'''
    fb.finish(code)


def build_frmSaoLuu(a):
    fb = FormBuilder(a, "frmSaoLuu", "Sao lưu & Khôi phục dữ liệu hệ thống", 18.4, 11.2,
                     allow_add=False, allow_del=False)
    fb.header("SAO LƯU & KHÔI PHỤC DỮ LIỆU ĐỊNH KỲ",
              "Đảm bảo an toàn cho toàn bộ 11 bảng ERD hệ thống Dokkaebi Travel")

    fb.card(0.4, 1.8, 17.6, 6.8, "Danh sách các bản sao lưu (.accdb) trong thư mục Backup")
    fb.textbox("txtThuMuc", 0.75, 2.65, 16.9, label="Thư mục lưu:", lw=2.3, locked=True)
    fb.listbox("lstFile", 0.75, 3.55, 16.9, 4.75, row_type="Value List",
               row_source='"Tên tệp sao lưu";"Thời gian tạo";"Dung lượng (KB)";"Đường dẫn đầy đủ"',
               col_count=4, widths_cm=[5.6, 3.8, 2.5, 4.8], heads=True)

    fb.card(0.4, 8.85, 17.6, 1.95)
    fb.button("cmdSaoLuu", 0.75, 9.35, 3.8, 0.95, "✓ Sao lưu ngay", bg=C_GREEN, size=10)
    fb.button("cmdPhucHoi", 4.75, 9.35, 4.2, 0.95, "↺ Phục hồi bản đã chọn", bg=C_ACCENT, size=10)
    fb.button("cmdChonFile", 9.15, 9.35, 4.1, 0.95, "Phục hồi từ tệp khác...", bg=C_PRIMARY2)
    fb.button("cmdXoaFile", 13.45, 9.35, 2.2, 0.95, "Xóa bản lưu", bg=C_RED)
    fb.button("cmdTaiLai", 15.85, 9.35, 1.8, 0.95, "↻ Tải lại", bg=C_GRAY)

    code = r'''
Public Sub NapDanhSach()
    Dim tm As String, fn As String, full As String, src As String
    tm = ThuMucSaoLuu()
    Me!txtThuMuc = tm
    src = """Tên tệp sao lưu"";""Thời gian tạo"";""Dung lượng (KB)"";""Đường dẫn đầy đủ"""
    fn = Dir(tm & "\*.accdb")
    Do While fn <> ""
        full = tm & "\" & fn
        src = src & ";""" & fn & """;""" & Format(FileDateTime(full), "dd/mm/yyyy hh:nn:ss") & """;""" & _
              Format(FileLen(full) / 1024, "#,##0") & """;""" & full & """"
        fn = Dir()
    Loop
    Me!lstFile.RowSource = src
End Sub

Private Sub Form_Load(): NapDanhSach: End Sub
Private Sub cmdTaiLai_Click(): NapDanhSach: End Sub

Private Sub cmdSaoLuu_Click()
    Dim p As String
    p = ThuMucSaoLuu() & "\DokkaebiBackup_" & Format(Now(), "yyyymmdd_hhnnss") & ".accdb"
    DoCmd.Hourglass True
    If SaoLuuDuLieu(p) Then
        DoCmd.Hourglass False
        NapDanhSach
        MsgW "Đã sao lưu thành công toàn bộ 11 bảng CSDL!" & vbCrLf & "Tệp: " & p, vbInformation
    Else
        DoCmd.Hourglass False
    End If
End Sub

Private Sub cmdPhucHoi_Click()
    Dim p As String
    If IsNull(Me!lstFile) Or Me!lstFile.ListIndex < 0 Then
        MsgW "Vui lòng chọn một bản sao lưu trong danh sách!", vbExclamation
        Exit Sub
    End If
    p = Me!lstFile.Column(3)
    If p = "" Or Dir(p) = "" Then
        MsgW "Không tìm thấy tệp sao lưu đã chọn.", vbExclamation
        Exit Sub
    End If
    If MsgW("CẢNH BÁO: Phục hồi dữ liệu sẽ thay thế toàn bộ dữ liệu hiện tại bằng bản sao lưu:" & vbCrLf & p & vbCrLf & vbCrLf & "Bạn có chắc chắn thực hiện?", vbYesNo + vbExclamation + vbDefaultButton2) <> vbYes Then Exit Sub
    DongTatCaForm Me.Name
    DoCmd.Hourglass True
    If PhucHoiDuLieu(p) Then
        DoCmd.Hourglass False
        MsgW "Đã phục hồi cơ sở dữ liệu thành công!", vbInformation
        MoForm "frmMenuChinh"
    Else
        DoCmd.Hourglass False
    End If
End Sub

Private Sub cmdChonFile_Click()
    Dim p As String
    p = ChonFile("Chọn tệp sao lưu Access (.accdb)", "Access Database", "*.accdb")
    If p = "" Then Exit Sub
    If StrComp(p, CurrentProject.FullName, vbTextCompare) = 0 Then
        MsgW "Không thể chọn chính tệp CSDL đang chạy!", vbExclamation
        Exit Sub
    End If
    If MsgW("Phục hồi toàn bộ dữ liệu từ tệp:" & vbCrLf & p & " ?", vbYesNo + vbQuestion + vbDefaultButton2) <> vbYes Then Exit Sub
    DongTatCaForm Me.Name
    DoCmd.Hourglass True
    If PhucHoiDuLieu(p) Then
        DoCmd.Hourglass False
        MsgW "Đã phục hồi cơ sở dữ liệu thành công!", vbInformation
        MoForm "frmMenuChinh"
    Else
        DoCmd.Hourglass False
    End If
End Sub

Private Sub cmdXoaFile_Click()
    Dim p As String
    If IsNull(Me!lstFile) Or Me!lstFile.ListIndex < 0 Then
        MsgW "Vui lòng chọn bản sao lưu cần xóa.", vbExclamation
        Exit Sub
    End If
    p = Me!lstFile.Column(3)
    If p <> "" And Dir(p) <> "" Then
        If MsgW("Xóa tệp sao lưu: " & Me!lstFile.Column(0) & " ?", vbYesNo + vbQuestion) = vbYes Then
            Kill p
            NapDanhSach
        End If
    End If
End Sub
'''
    fb.finish(code)


def build_frmTroGiup(a):
    fb = FormBuilder(a, "frmTroGiup", "Trợ giúp & Hướng dẫn sử dụng hệ thống", 20.6, 12.0,
                     allow_add=False, allow_del=False)
    fb.header("TRỢ GIÚP & TÀI LIỆU HƯỚNG DẪN SỬ DỤNG",
              "Tra cứu quy trình vận hành, thuật toán tối ưu hóa lộ trình và 15 ràng buộc toàn vẹn phi khóa R1–R15")

    fb.card(0.4, 1.8, 6.8, 9.8, "Chủ đề hướng dẫn")
    fb.listbox("lstChuDe", 0.7, 2.65, 6.2, 8.65, row_type="Value List",
               row_source='"#";"Chủ đề";'
                          '"1";"1. Giới thiệu tổng quan 11 bảng ERD";'
                          '"2";"2. Đăng nhập & Phân quyền 4 vai trò";'
                          '"3";"3. Lập & Tối ưu hóa lộ trình";'
                          '"4";"4. Xử lý sự cố & Tái tối ưu";'
                          '"5";"5. 15 RBTV phi khóa R1 – R15";'
                          '"6";"6. Sao lưu & Khôi phục dữ liệu";'
                          '"7";"7. 6 chỉ tiêu Thống kê & In ấn"',
               col_count=2, widths_cm=[0, 5.8], heads=True)

    fb.card(7.5, 1.8, 12.7, 9.8, "Nội dung chi tiết")
    fb.textbox("txtTieuDe", 7.85, 2.65, 12.0, 0.75, lw=0, bold=True, fg=C_PRIMARY, locked=True)
    fb.textbox("txtNoiDung", 7.85, 3.55, 12.0, 7.75, lw=0, scroll=True, locked=True, bg=C_WHITE)

    code = r'''
Private Sub HienThi()
    Dim idx As Long
    idx = Val(Nz(Me!lstChuDe, 1))
    If idx <= 0 Then idx = 1
    Me!txtTieuDe = Me!lstChuDe.Column(1)
    Me!txtNoiDung = LayNoiDungTroGiup(idx)
End Sub

Private Sub Form_Load()
    Me!lstChuDe = "1"
    HienThi
End Sub

Private Sub lstChuDe_AfterUpdate()
    HienThi
End Sub
'''
    fb.finish(code)
