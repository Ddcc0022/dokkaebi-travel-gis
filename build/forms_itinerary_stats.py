# -*- coding: utf-8 -*-
"""Cac form Phan he 1.5 Quan ly & Toi uu hoa Lich trinh, Goi y DV, Su co va 1.6 Thong ke 6 chi tieu (TK01-TK06)."""
from common import (
    C_PRIMARY, C_PRIMARY2, C_ACCENT, C_GREEN, C_RED, C_GRAY,
    C_BG, C_WHITE, C_TEXT, C_BORDER, C_LIGHT,
)
from ui_helpers import FormBuilder, tw


# ==============================================================================
# SUBFORM CHO FORM LICH TRINH (CHI TIET LICH TRINH - 8 COT ERD + COT SUY DIEN)
# ==============================================================================
def build_subChiTietLichTrinh(a):
    fb = FormBuilder(a, "subChiTietLichTrinh", "Chi tiết lộ trình điểm đến", 24.0, 1.2,
                     record_source="SELECT * FROM ChiTietLichTrinh ORDER BY NgayThamQuan, GioDen, ThuTu",
                     default_view=2)
    fb.textbox("ThuTu", 0.2, 0.2, 1.1, source="ThuTu", label="Thứ tự", lw=0, col_width=1.0, align=2)
    fb.combo("MaDDDV", 1.4, 0.2, 4.6, source="MaDDDV",
             row_source="SELECT d.MaDDDV, d.TenDDDV, x.TenXP, Format(d.GioMo,'hh:nn') & '-' & Format(d.GioDong,'hh:nn'), Format(Nz(d.GiaVe,0),'#,##0') FROM DiemDenDichVu d INNER JOIN XaPhuong x ON d.MaXP=x.MaXP ORDER BY d.TenDDDV",
             col_count=5, widths_cm=[0, 4.6, 2.0, 1.8, 1.4], bound_col=1, limit_to_list=True,
             label="Điểm đến dịch vụ", lw=0, col_width=4.2)
    fb.textbox("NgayThamQuan", 6.1, 0.2, 2.1, source="NgayThamQuan", label="Ngày đi", lw=0, fmt="dd/mm/yyyy", col_width=2.0)
    fb.textbox("GioDen", 8.3, 0.2, 1.5, source="GioDen", label="Giờ đến", lw=0, fmt="Short Time", col_width=1.4)
    fb.textbox("GioDi", 9.9, 0.2, 1.5,
               source='=IIf(IsNull([GioDen]) Or IsNull([MaDDDV]),Null,DLookup("GioDi","qryChiTietLichTrinhFull","MaLT=\'" & [MaLT] & "\' AND MaDDDV=\'" & [MaDDDV] & "\'"))',
               label="Giờ đi", lw=0, fmt="Short Time", locked=True, col_width=1.4)
    fb.textbox("SoLuongVeDDDV", 11.5, 0.2, 1.3, source="SoLuongVeDDDV", label="SL vé", lw=0, col_width=1.1, align=2, default="1")
    fb.textbox("ThanhTienVe", 12.9, 0.2, 2.0,
               source='=IIf(IsNull([MaDDDV]),0,Nz([SoLuongVeDDDV],1)*Nz(DLookup("GiaVe","DiemDenDichVu","MaDDDV=\'" & [MaDDDV] & "\'"),0))',
               label="Tiền vé (đ)", lw=0, fmt="#,##0", locked=True, col_width=1.8)
    fb.combo("MaDVDK", 15.0, 0.2, 3.8, source="MaDVDK",
             row_source="SELECT dv.MaDVDK, dv.TenDVDK, l.TenLoaiDVDK, Format(l.ChiPhi,'#,##0') & 'đ' FROM DVDiKem dv INNER JOIN LoaiDVDK l ON dv.MaLoaiDVDK=l.MaLoaiDVDK ORDER BY dv.TenDVDK",
             col_count=4, widths_cm=[0, 4.2, 2.4, 1.6], bound_col=1, limit_to_list=True,
             label="DV đi kèm", lw=0, col_width=3.6)
    fb.textbox("SoLuongDVDK", 18.9, 0.2, 1.2, source="SoLuongDVDK", label="SL DV", lw=0, col_width=1.1, align=2)
    fb.textbox("ThanhTienDVDK", 20.2, 0.2, 2.0,
               source='=IIf(IsNull([MaDVDK]),0,Nz([SoLuongDVDK],0)*Nz(GiaDVDK([MaDVDK]),0))',
               label="Tiền DVĐK (đ)", lw=0, fmt="#,##0", locked=True, col_width=1.9)
    fb.textbox("TrangThai", 22.3, 0.2, 2.3,
               source='=IIf(IsNull([GioDen]),"Chờ tối ưu",IIf([NgayThamQuan]<Date(),"Đã tham quan","Chưa đi"))',
               label="Trạng thái", lw=0, locked=True, col_width=2.1)
    fb.textbox("GhiChu", 24.7, 0.2, 4.0,
               source='="Vé: " & Nz([SoLuongVeDDDV],1) & " (" & Format(Nz([SoLuongVeDDDV],1)*Nz(DLookup("GiaVe","DiemDenDichVu","MaDDDV=\'" & [MaDDDV] & "\'"),0),"#,##0") & "đ)" & IIf(IsNull([MaDVDK]),""," | DV: " & Nz(DLookup("TenDVDK","DVDiKem","MaDVDK=\'" & [MaDVDK] & "\'"),"") & " x" & Nz([SoLuongDVDK],0))',
               label="Ghi chú (tính động)", lw=0, locked=True, col_width=4.2)

    code = r'''
Private Sub MaDDDV_BeforeUpdate(Cancel As Integer)
    If Trim$(Nz(Me!MaLT, "")) = "" Then
        MsgW "Vui lòng lưu thông tin Lịch trình trước khi thêm điểm đến!", vbExclamation
        Cancel = True
        Exit Sub
    End If
End Sub

Private Sub MaDVDK_AfterUpdate()
    If Trim$(Nz(Me!MaDVDK, "")) = "" Then
        Me!SoLuongDVDK = Null
    ElseIf IsNull(Me!SoLuongDVDK) Or Val(Nz(Me!SoLuongDVDK, 0)) <= 0 Then
        Me!SoLuongDVDK = 1
    End If
End Sub

Private Sub Form_BeforeUpdate(Cancel As Integer)
    If Trim$(Nz(Me!MaLT, "")) = "" Then
        MsgW "Vui lòng lưu thông tin Lịch trình trước khi thêm điểm đến!", vbExclamation
        Cancel = True
        Exit Sub
    End If
    If Trim$(Nz(Me!MaDDDV, "")) = "" Then
        MsgW "Vui lòng chọn Điểm đến dịch vụ!", vbExclamation
        Cancel = True
        Exit Sub
    End If
    If Not IsNull(Me!ThuTu) And Val(Nz(Me!ThuTu, 0)) <= 0 Then
        MsgW "R11: Thứ tự ghé thăm phải lớn hơn 0!", vbExclamation
        Cancel = True
        Exit Sub
    End If
    If Not IsNull(Me!ThuTu) Then
        If DCount("*", "ChiTietLichTrinh", "MaLT=" & SQ(Me!MaLT) & " AND ThuTu=" & CLng(Me!ThuTu) & " AND MaDDDV<>" & SQ(Me!MaDDDV)) > 0 Then
            MsgW "R13: Thứ tự chặng [" & Me!ThuTu & "] đã tồn tại trong lịch trình [" & Me!MaLT & "]!", vbExclamation
            Cancel = True
            Exit Sub
        End If
    End If
    If Not IsNull(Me!NgayThamQuan) Then
        If Not KiemTraNgayTrongKyLT(Nz(Me!MaLT, ""), Me!NgayThamQuan) Then
            MsgW "R12: Ngày tham quan phải nằm trong khoảng [NgayBD, NgayKT] của lịch trình!", vbExclamation
            Cancel = True
            Exit Sub
        End If
    End If
    If Not IsNull(Me!GioDen) Then
        If Not KiemTraGioDenTrongGioMo(Nz(Me!MaDDDV, ""), Me!GioDen) Then
            MsgW "R12: Giờ đến phải nằm trong khung giờ mở/đóng cửa [GioMo, GioDong] của điểm đến!", vbExclamation
            Cancel = True
            Exit Sub
        End If
    End If
    If Not IsNull(Me!SoLuongVeDDDV) And Val(Nz(Me!SoLuongVeDDDV, 0)) <= 0 Then
        MsgW "R12: Số lượng vé điểm đến phải lớn hơn 0!", vbExclamation
        Cancel = True
        Exit Sub
    End If
    If Trim$(Nz(Me!MaDVDK, "")) <> "" And Val(Nz(Me!SoLuongDVDK, 0)) <= 0 Then
        MsgW "R15: Khi đã chọn dịch vụ đi kèm thì số lượng DV đi kèm phải lớn hơn 0!", vbExclamation
        Cancel = True
        Exit Sub
    End If
    If Not IsNull(Me!SoLuongDVDK) And Val(Nz(Me!SoLuongDVDK, 0)) <= 0 Then
        MsgW "R15: Số lượng dịch vụ đi kèm phải lớn hơn 0!", vbExclamation
        Cancel = True
        Exit Sub
    End If
End Sub

Private Sub Form_AfterUpdate()
    On Error Resume Next
    Me.Parent.CapNhatTongChiPhi
End Sub

Private Sub Form_AfterDelConfirm(Status As Integer)
    On Error Resume Next
    Me.Parent.CapNhatTongChiPhi
End Sub
'''
    fb.finish(code)


# ==============================================================================
# 1.5  QUAN LY & TOI UU HOA LICH TRINH (FORM CHINH COT LOI)
# ==============================================================================
def build_frmLichTrinh(a):
    fb = FormBuilder(a, "frmLichTrinh", "Quản lý & Tối ưu hóa Lịch trình cá nhân", 26.2, 14.8,
                     record_source="LichTrinh")
    fb.header("LẬP & TỐI ƯU HÓA LỊCH TRÌNH CÁ NHÂN — DOKKAEBI TRAVEL",
              "Lập lịch trình • Tối ưu lộ trình (R1, R2, R11–R15) • Gợi ý DV đi kèm • Xử lý sự cố")

    # Cot trai: Danh sach lich trinh
    fb.card(0.3, 1.72, 6.95, 12.78, "Danh sách lịch trình")
    fb.textbox("txtTim", 0.55, 2.54, 6.45, label="Tìm:", lw=0.9)

    fb.listbox("lstLT", 0.55, 3.38, 6.45, 9.92,
               row_source="SELECT lt.MaLT & '' AS [Mã LT], k.HoKH & ' ' & k.TenKH AS [Khách hàng], Format(lt.NgayBD,'dd/mm/yy') AS [Ngày đi], Format(Nz(lt.QuangDuong,0),'0.0') & ' km' AS [Km] FROM LichTrinh lt INNER JOIN KhachHang k ON lt.MaKH=k.MaKH ORDER BY lt.MaLT DESC",
               col_count=4, widths_cm=[1.2, 2.55, 1.35, 1.3])
    fb.button("cmdThem", 0.55, 13.48, 2.1, 0.78, "+ Thêm LT", bg=C_GREEN)
    fb.button("cmdLuu", 2.75, 13.48, 2.0, 0.78, "✓ Lưu", bg=C_PRIMARY)
    fb.button("cmdXoa", 4.85, 13.48, 2.15, 0.78, "✕ Xóa LT", bg=C_RED)

    # Khung phai tren: Thong tin LichTrinh (7 cot chuan ERD + chi so tinh toan)
    fb.card(7.45, 1.72, 18.45, 4.10, "Thông tin lịch trình du lịch & chỉ số tối ưu (R1, R2)")

    # Dong 1: MaLT, MaKH, MaNV
    tb_malt = fb.textbox("MaLT", 7.75, 2.56, 3.9, source="MaLT", label="Mã LT (*):", lw=1.75, bold=True)
    tb_malt.ControlTipText = "Để trống để hệ thống tự sinh mã LTxxx khi lưu"
    fb.combo("MaKH", 11.85, 2.56, 7.2, source="MaKH",
             row_source="SELECT MaKH, HoKH & ' ' & TenKH AS HoTen, SDT FROM KhachHang ORDER BY MaKH",
             col_count=3, widths_cm=[1.4, 3.8, 2.2], limit_to_list=True, label="Khách (*):", lw=1.75)
    fb.combo("MaNV", 19.25, 2.56, 6.35, source="MaNV",
             row_source="SELECT MaNV, HoNV & ' ' & TenNV AS HoTen FROM NhanVien ORDER BY MaNV",
             col_count=2, widths_cm=[1.3, 3.6], limit_to_list=True, label="NV phụ trách:", lw=2.15, default="Null")

    # Dong 2: NgayBD, NgayKT, QuangDuong, SoNgay
    fb.textbox("NgayBD", 7.75, 3.40, 4.35, source="NgayBD", label="Ngày đi (*):", lw=1.80, fmt="dd/mm/yyyy")
    fb.textbox("NgayKT", 12.25, 3.40, 4.35, source="NgayKT", label="Ngày về (*):", lw=1.80, fmt="dd/mm/yyyy")
    fb.textbox("QuangDuong", 16.75, 3.40, 4.15, source="QuangDuong", label="Quãng đường:", lw=2.20, fmt="0.00", locked=True, bold=True, default="Null")
    fb.textbox("txtSoNgay", 21.05, 3.40, 4.55, label="Số ngày:", lw=1.65, locked=True, bold=True, fg=C_PRIMARY)

    # Dong 3: TongTienVe, TongChiPhi, TongThoiGianThamQuan (tinh toan)
    fb.textbox("txtTongTienVe", 7.75, 4.24, 5.65, label="Tiền vé:", lw=1.85, locked=True, bold=True, fg=C_GREEN)
    fb.textbox("txtTongChiPhi", 13.55, 4.24, 6.20, label="Tổng chi phí:", lw=2.35, locked=True, bold=True, fg=C_ACCENT)
    fb.textbox("txtTongThoiGian", 19.90, 4.24, 5.70, label="Tổng TG:", lw=2.00, locked=True, bold=True, fg=C_PRIMARY)

    # Dong 4: Tom tat nhanh
    fb.label(7.75, 5.08, 17.85, 0.56, "Sẵn sàng lập lịch trình cá nhân Nha Trang.", size=9, bold=True, color=C_PRIMARY2, name="lblTomTatLT")

    # Thanh quy trinh nghiep vu
    fb.card(7.45, 5.95, 18.45, 1.06)
    fb.button("cmdTuChon", 7.62, 6.08, 2.55, 0.80, "1. Tự chọn điểm", bg=C_PRIMARY2, size=8)
    fb.button("cmdToiUu", 10.27, 6.08, 3.15, 0.80, "2. TỐI ƯU LỘ TRÌNH", bg=C_ACCENT, size=8)
    fb.button("cmdDeXuatDV", 13.52, 6.08, 2.85, 0.80, "3. Đăng ký DV đi kèm", bg=C_PRIMARY, size=8)
    fb.button("cmdKiemTra", 16.47, 6.08, 2.55, 0.80, "4. Kiểm tra XĐ", bg=C_PRIMARY2, size=8)
    fb.button("cmdSuCo", 19.12, 6.08, 2.45, 0.80, "5. Báo sự cố", bg=C_RED, size=8)
    fb.button("cmdBanDo", 21.67, 6.08, 2.0, 0.80, "Bản đồ GIS", bg=C_GREEN, size=8)
    fb.button("cmdIn", 23.77, 6.08, 1.95, 0.80, "In / PDF", bg=C_GRAY, size=8)

    # Khung chi tiet 2 Tab
    fb.card(7.45, 7.15, 18.45, 7.35)
    fb.button("cmdTab1", 7.65, 7.32, 5.7, 0.72, "Lộ trình điểm đến tham quan", bg=C_PRIMARY, size=8)
    fb.button("cmdTab2", 13.45, 7.32, 5.8, 0.72, "GIS Polyline & Chi tiết (Query)", bg=C_GRAY, size=8)
    fb.button("cmdBanDoKH", 19.40, 7.32, 3.15, 0.72, "Bản đồ ĐĐDV KH", bg=C_GREEN, size=8)
    fb.button("cmdInChiPhi", 22.65, 7.32, 3.05, 0.72, "Dự toán chi phí", bg=C_PRIMARY2, size=8)

    # Panel 1: Subform ChiTietLichTrinh
    fb.subform("subChiTiet", 7.65, 8.18, 18.05, 6.12, "subChiTietLichTrinh", master="MaLT", child="MaLT")

    # Panel 2: ShapeLT + Lich su bien dong
    t_shp = fb.textbox("ShapeLT", 7.65, 8.18, 18.05, 1.65, source="ShapeLT", lw=0, locked=True, scroll=True)
    t_shp.Visible = False
    l_sc = fb.listbox("lstSuCo", 7.65, 9.98, 18.05, 4.32,
                      row_source="SELECT Format(NgayThamQuan,'dd/mm/yyyy') AS [Ngày], MaDDDV AS [Mã điểm], TenDDDV AS [Điểm đến], TrangThai AS [Trạng thái], GhiChu AS [Chi tiết vé & DV đi kèm] FROM qryChiTietLichTrinhFull WHERE 1=0",
                      col_count=5, widths_cm=[2.0, 1.4, 4.3, 2.2, 7.8])
    l_sc.Visible = False

    code = f'''
Private mTab As Integer
Private mChoPhepLuu As Boolean

Private Const KH_LBL_N As Long = {tw(11.85)}
Private Const KH_BOX_N As Long = {tw(13.60)}
Private Const KH_W_N As Long = {tw(5.45)}
Private Const KH_LBL_E As Long = {tw(7.75)}
Private Const KH_BOX_E As Long = {tw(9.50)}
Private Const KH_W_E As Long = {tw(9.55)}

Public Sub CapNhatHienThiMaLT()
    Dim anMa As Boolean
    On Error Resume Next
    anMa = (IsKH() And Me.NewRecord)
    If anMa Then
        If Me.ActiveControl.Name = "MaLT" Then Me!NgayBD.SetFocus
        Me!MaLT.Visible = False
        Me!MaLT.Controls(0).Visible = False
        Me!MaKH.Controls(0).Left = KH_LBL_E
        Me!MaKH.Left = KH_BOX_E
        Me!MaKH.Width = KH_W_E
    Else
        Me!MaKH.Controls(0).Left = KH_LBL_N
        Me!MaKH.Left = KH_BOX_N
        Me!MaKH.Width = KH_W_N
        Me!MaLT.Visible = True
        Me!MaLT.Controls(0).Visible = True
    End If
    If IsKH() Then
        Me!MaLT.Locked = True
        Me!MaLT.Controls(0).Caption = "Mã LT:"
    Else
        Me!MaLT.Locked = Not Me.NewRecord
        Me!MaLT.Controls(0).Caption = "Mã LT (*):"
    End If
End Sub

Public Sub ChonTab(ByVal idx As Integer)
    mTab = idx
    Me!subChiTiet.Visible = (idx = 1)
    Me!ShapeLT.Visible = (idx = 2)
    Me!lstSuCo.Visible = (idx = 2)

    Me!cmdTab1.BackColor = IIf(idx = 1, &H45250B, &H8B7464)
    Me!cmdTab2.BackColor = IIf(idx = 2, &H45250B, &H8B7464)
End Sub

Private Sub LamMoiDS()
    Dim sql As String, dk As String, kw As String
    kw = Trim$(Nz(Me!txtTim, ""))
    If IsKH() And CurMaKH() <> "" Then dk = "lt.MaKH=" & SQ(CurMaKH())
    If kw <> "" Then
        Dim k2 As String
        k2 = "(lt.MaLT Like '*" & Replace(kw, "'", "''") & "*' Or (k.HoKH & ' ' & k.TenKH) Like '*" & Replace(kw, "'", "''") & "*')"
        dk = IIf(dk = "", k2, dk & " AND " & k2)
    End If
    sql = "SELECT lt.MaLT & '' AS [Mã LT], k.HoKH & ' ' & k.TenKH AS [Khách hàng], Format(lt.NgayBD,'dd/mm/yy') AS [Ngày đi], Format(Nz(lt.QuangDuong,0),'0.0') & ' km' AS [Km] FROM LichTrinh lt INNER JOIN KhachHang k ON lt.MaKH=k.MaKH"
    If dk <> "" Then sql = sql & " WHERE " & dk
    sql = sql & " ORDER BY lt.MaLT DESC"
    Me!lstLT.RowSource = sql
End Sub

Public Sub CapNhatTongChiPhi()
    Dim m As String, tienVe As Currency, tienDV As Currency, tongCP As Currency, tongTG As Long, c1 As Long, c2 As Long, soNgay As Long
    On Error Resume Next
    m = Nz(Me!MaLT, "")
    soNgay = 0
    If IsDate(Me!NgayBD) And IsDate(Me!NgayKT) Then
        If Me!NgayKT >= Me!NgayBD Then soNgay = DateDiff("d", Me!NgayBD, Me!NgayKT) + 1
    End If
    If Me.NewRecord Or m = "" Then
        Me!txtSoNgay = IIf(soNgay > 0, soNgay & " ngày", "")
        Me!txtTongTienVe = "0 đ"
        Me!txtTongChiPhi = "0 đ"
        Me!txtTongThoiGian = "0 phút"
        Me!lblTomTatLT.Caption = "Đang lập lịch trình mới — Nhập Ngày đi & Ngày về rồi bấm '✓ Lưu' để tự động cấp mã LTxxx."
        Me!cmdTab1.Caption = "Lộ trình điểm đến (0)"
        Me!cmdTab2.Caption = "GIS && Chi tiết (0)"
        Me!lstSuCo.RowSource = "SELECT Format(NgayThamQuan,'dd/mm/yyyy') AS [Ngày], MaDDDV AS [Mã điểm], TenDDDV AS [Điểm đến], TrangThai AS [Trạng thái], GhiChu AS [Chi tiết vé & DV đi kèm] FROM qryChiTietLichTrinhFull WHERE 1=0"
        Exit Sub
    End If
    tienVe = TongTienVe(m)
    tienDV = TongTienDVDK(m)
    tongCP = tienVe + tienDV
    tongTG = TongThoiGianLT(m)
    Me!txtSoNgay = IIf(soNgay > 0, soNgay & " ngày", "1 ngày")
    Me!txtTongTienVe = FmtTien(tienVe)
    Me!txtTongChiPhi = FmtTien(tongCP)
    Me!txtTongThoiGian = tongTG & " phút (" & Format(Round(tongTG / 60, 1), "0.#") & " giờ)"
    c1 = DCount("*", "ChiTietLichTrinh", "MaLT=" & SQ(m))
    c2 = DCount("*", "ChiTietLichTrinh", "MaLT=" & SQ(m) & " AND MaDVDK Is Not Null")
    Me!lblTomTatLT.Caption = "Lịch trình " & m & ": " & soNgay & " ngày  |  " & c1 & " điểm (" & c2 & " có DVĐK)  |  Vé: " & FmtTien(tienVe) & "  |  DVĐK: " & FmtTien(tienDV) & "  |  Tổng: " & FmtTien(tongCP) & "  |  " & Format(Nz(Me!QuangDuong, 0), "0.00") & " km"
    Me!cmdTab1.Caption = "Lộ trình điểm đến (" & c1 & ")"
    Me!cmdTab2.Caption = "GIS && Chi tiết (" & c1 & ")"
    Me!lstSuCo.RowSource = "SELECT Format(NgayThamQuan,'dd/mm/yyyy') AS [Ngày], MaDDDV AS [Mã điểm], TenDDDV AS [Điểm đến], TrangThai AS [Trạng thái], GhiChu AS [Chi tiết vé & DV đi kèm] FROM qryChiTietLichTrinhFull WHERE MaLT=" & SQ(m) & " ORDER BY NgayThamQuan, GioDen, ThuTu"
End Sub

Public Sub LamMoiChiTiet()
    Dim curMa As String
    On Error Resume Next
    curMa = Nz(Me!MaLT, "")
    Me.Requery
    If curMa <> "" Then CRUD_TimBanGhi Me, "MaLT", curMa
    Me!subChiTiet.Form.Requery
    LamMoiDS
    CapNhatTongChiPhi
    CapNhatHienThiMaLT
End Sub

Public Sub TaoLichTrinhMoi(Optional ByVal presetKH As String = "")
    On Error GoTo EH
    If Me.NewRecord Then
        If Me.Dirty Then Me.Undo
    ElseIf Me.Dirty Then
        mChoPhepLuu = True
        If Not CRUD_Save(Me) Then
            mChoPhepLuu = False
            Exit Sub
        End If
        mChoPhepLuu = False
    End If

    If presetKH <> "" Then
        Me!MaKH.DefaultValue = """" & Replace(presetKH, """", """""") & """"
    ElseIf IsKH() And CurMaKH() <> "" Then
        Me!MaKH.DefaultValue = """" & Replace(CurMaKH(), """", """""") & """"
    Else
        Me!MaKH.DefaultValue = ""
    End If

    If Not Me.NewRecord Then
        DoCmd.GoToRecord acDataForm, Me.Name, acNewRec
    End If

    Me!lstLT = Null
    If IsKH() Or presetKH <> "" Then
        Me!NgayBD.SetFocus
    Else
        Me!MaKH.SetFocus
    End If
    CapNhatHienThiMaLT
    CapNhatTongChiPhi
    Exit Sub
EH:
    MsgW "Không thể mở biểu mẫu lập lịch trình mới: " & Err.Description, vbExclamation
End Sub

Private Sub Form_Load()
    ChonTab 1
    If IsKH() And CurMaKH() <> "" Then
        Me!MaKH.DefaultValue = """" & Replace(CurMaKH(), """", """""") & """"
        Me.RecordSource = "SELECT * FROM LichTrinh WHERE MaKH=" & SQ(CurMaKH()) & " ORDER BY MaLT DESC"
        Me!MaKH.RowSource = "SELECT MaKH, HoKH & ' ' & TenKH AS HoTen, SDT FROM KhachHang WHERE MaKH=" & SQ(CurMaKH())
        Me!MaKH.Locked = True
        Me!MaNV.Locked = True
        Me!cmdXoa.Enabled = False
        Me!cmdXoa.Visible = False
    End If
    LamMoiDS
    CapNhatTongChiPhi
    CapNhatHienThiMaLT
    If Left$(Nz(Me.OpenArgs, ""), 4) = "NEW:" Then
        TaoLichTrinhMoi Mid$(CStr(Me.OpenArgs), 5)
    End If
End Sub

Private Sub Form_Current()
    On Error Resume Next
    If Not Me.NewRecord Then Me!lstLT = Me!MaLT
    CapNhatHienThiMaLT
    CapNhatTongChiPhi
End Sub

Private Sub Form_BeforeUpdate(Cancel As Integer)
    If Me.NewRecord And Not mChoPhepLuu Then
        Cancel = True
        Me.Undo
        Exit Sub
    End If
End Sub

Private Sub cmdDong_Click()
    On Error Resume Next
    If Me.NewRecord Then
        If Me.Dirty Then Me.Undo
    ElseIf Me.Dirty Then
        mChoPhepLuu = True
        Me.Dirty = False
        mChoPhepLuu = False
    End If
    If Err.Number <> 0 Then Me.Undo
    Err.Clear
    DoCmd.Close acForm, Me.Name
    LamMoiMenu
End Sub

Private Sub lstLT_AfterUpdate()
    If IsNull(Me!lstLT) Then Exit Sub
    If Me.NewRecord Then
        If Me.Dirty Then Me.Undo
        Me.Recordset.FindFirst "MaLT=" & SQ(Me!lstLT)
    Else
        mChoPhepLuu = True
        CRUD_TimBanGhi Me, "MaLT", Me!lstLT
        mChoPhepLuu = False
    End If
    CapNhatHienThiMaLT
End Sub
Private Sub txtTim_AfterUpdate(): LamMoiDS: End Sub
Private Sub NgayBD_AfterUpdate(): CapNhatTongChiPhi: End Sub
Private Sub NgayKT_AfterUpdate(): CapNhatTongChiPhi: End Sub

Private Sub cmdTab1_Click(): ChonTab 1: End Sub
Private Sub cmdTab2_Click(): ChonTab 2: End Sub

Public Function KiemTraHopLeCoBan(Optional ByVal imLang As Boolean = False) As Boolean
    Dim maKHVal As String, maLTVal As String, laMoi As Boolean, ok As Boolean
    laMoi = Me.NewRecord

    If IsKH() And CurMaKH() <> "" Then
        maKHVal = CurMaKH()
    Else
        maKHVal = Trim$(Nz(Me!MaKH, ""))
    End If
    If maKHVal = "" Then
        If Not imLang Then MsgW "Vui lòng chọn Khách hàng (*) cho lịch trình!", vbExclamation
        Me!MaKH.SetFocus
        Exit Function
    End If
    If IsNull(Me!NgayBD) Or IsNull(Me!NgayKT) Then
        If Not imLang Then MsgW "Vui lòng nhập Ngày bắt đầu (*) và Ngày kết thúc (*)!", vbExclamation
        If IsNull(Me!NgayBD) Then Me!NgayBD.SetFocus Else Me!NgayKT.SetFocus
        Exit Function
    End If
    If Me!NgayKT < Me!NgayBD Then
        If Not imLang Then MsgW "R1: Ngày kết thúc của lịch trình phải lớn hơn hoặc bằng ngày bắt đầu!", vbExclamation
        Me!NgayKT.SetFocus
        Exit Function
    End If
    If Not laMoi And IsKH() And CurMaKH() <> "" Then
        If Nz(Me!MaKH, "") <> CurMaKH() Then
            If Not imLang Then MsgW "Bạn chỉ có thể chỉnh sửa lịch trình của chính mình!", vbExclamation
            Exit Function
        End If
    End If

    If laMoi Then
        maLTVal = Trim$(Nz(Me!MaLT, ""))
        If IsKH() Or maLTVal = "" Then
            maLTVal = NextMa("LichTrinh", "MaLT", "LT", 3)
        ElseIf DCount("*", "LichTrinh", "MaLT=" & SQ(maLTVal)) > 0 Then
            If Not imLang Then MsgW "Mã lịch trình [" & maLTVal & "] đã tồn tại! Để trống để hệ thống tự sinh mã.", vbExclamation
            Me!MaLT.SetFocus
            Exit Function
        End If
        Me!MaLT = maLTVal
    End If

    Me!MaKH = maKHVal
    If Trim$(Nz(Me!MaNV, "")) = "" Then
        If CurMaNV() <> "" Then Me!MaNV = CurMaNV() Else Me!MaNV = "NV02"
    End If
    If IsNull(Me!QuangDuong) Then Me!QuangDuong = 0

    mChoPhepLuu = True
    ok = CRUD_Save(Me)
    mChoPhepLuu = False
    If Not ok Then Exit Function

    CapNhatHienThiMaLT
    KiemTraHopLeCoBan = True
End Function

Public Function LuuLichTrinh(Optional ByVal imLang As Boolean = False) As Boolean
    If KiemTraHopLeCoBan(imLang) Then
        LamMoiDS
        Me!lstLT = Me!MaLT
        CapNhatTongChiPhi
        CapNhatHienThiMaLT
        If Not imLang Then MsgW "Đã lưu thông tin lịch trình [" & Me!MaLT & "].", vbInformation
        LuuLichTrinh = True
    End If
End Function

Private Sub cmdThem_Click(): TaoLichTrinhMoi "": End Sub
Private Sub cmdLuu_Click(): LuuLichTrinh False: End Sub

Private Sub cmdXoa_Click()
    If CRUD_Xoa(Me, "LichTrinh", "MaLT") Then
        LamMoiDS
        CapNhatTongChiPhi
    End If
End Sub

Private Sub cmdTuChon_Click()
    Dim them As Long
    If Not KiemTraHopLeCoBan() Then Exit Sub
    them = TuDongChonDiemDen(Me!MaLT, 3)
    LamMoiChiTiet
    ChonTab 1
    If them > 0 Then
        MsgW "Đã tự động chọn thêm " & them & " điểm đến đa dạng gần trung tâm Nha Trang." & vbCrLf & "Hãy bấm '2. TỐI ƯU LỘ TRÌNH' để sắp xếp giờ & quãng đường ngắn nhất!", vbInformation
    Else
        MsgW "Số lượng điểm đến trong lịch trình đã đủ (3 điểm/ngày). Bạn vẫn có thể thêm thủ công ở bảng bên dưới.", vbInformation
    End If
End Sub

Private Sub cmdToiUu_Click()
    Dim kq As String, xd As String
    If Not KiemTraHopLeCoBan() Then Exit Sub
    If DCount("*", "ChiTietLichTrinh", "MaLT=" & SQ(Me!MaLT)) = 0 Then
        If MsgW("Lịch trình chưa có điểm đến nào." & vbCrLf & "Bạn có muốn hệ thống tự động chọn điểm trước không?", vbYesNo + vbQuestion) = vbYes Then
            Call TuDongChonDiemDen(Me!MaLT, 3)
        Else
            Exit Sub
        End If
    End If
    DoCmd.Hourglass True
    kq = ToiUuLichTrinh(Me!MaLT)
    DoCmd.Hourglass False
    LamMoiChiTiet
    ChonTab 1
    xd = KiemTraXungDot(Me!MaLT)
    If xd <> "" Then kq = kq & vbCrLf & "KIỂM TRA RÀNG BUỘC:" & vbCrLf & xd
    MsgW kq, vbInformation, "Kết quả tối ưu hóa lộ trình"
End Sub

Private Sub cmdDeXuatDV_Click()
    If Not KiemTraHopLeCoBan() Then Exit Sub
    MoForm "frmDeXuatDVDK", , Me!MaLT, True
End Sub

Private Sub cmdKiemTra_Click()
    Dim xd As String
    If Not KiemTraHopLeCoBan() Then Exit Sub
    xd = KiemTraXungDot(Me!MaLT)
    If xd = "" Then
        MsgW "Lịch trình [" & Me!MaLT & "] HỢP LỆ HOÀN TOÀN!" & vbCrLf & _
             "• Mọi chặng đều thuộc [NgayBD, NgayKT], [GioMo, GioDong] & SL vé > 0 (R12)." & vbCrLf & _
             "• Không trùng thứ tự chặng (R11, R13) & SL DV đi kèm hợp lệ (R15)." & vbCrLf & _
             "• Dự toán tiền vé: " & FmtTien(TongTienVe(Me!MaLT)) & " | DV đi kèm: " & FmtTien(TongTienDVDK(Me!MaLT)) & " | Tổng: " & FmtTien(TongChiPhi(Me!MaLT)) & ".", vbInformation, "Kiểm tra xung đột"
    Else
        MsgW "PHÁT HIỆN CẢNH BÁO TRONG LỊCH TRÌNH [" & Me!MaLT & "]:" & vbCrLf & vbCrLf & xd, vbExclamation, "Cảnh báo xung đột"
    End If
End Sub

Private Sub cmdSuCo_Click()
    If Not KiemTraHopLeCoBan() Then Exit Sub
    MoForm "frmXuLySuCo", , Me!MaLT, True
    LamMoiChiTiet
End Sub

Private Sub cmdBanDo_Click()
    If Not KiemTraHopLeCoBan() Then Exit Sub
    MoForm "frmBanDo", , "LT:" & Me!MaLT
End Sub

Private Sub cmdBanDoKH_Click()
    Dim kh As String
    kh = Trim$(Nz(Me!MaKH, ""))
    If kh = "" And IsKH() Then kh = CurMaKH()
    If kh = "" Then
        MsgW "Vui lòng chọn Khách hàng trước khi mở bản đồ ĐĐDV!", vbExclamation
        Exit Sub
    End If
    MoForm "frmBanDo", , "KH:" & kh
End Sub

Private Sub cmdIn_Click()
    If Not KiemTraHopLeCoBan() Then Exit Sub
    DoCmd.OpenReport "rptLichTrinh", acViewPreview, , "MaLT=" & SQ(Me!MaLT)
End Sub

Private Sub cmdInChiPhi_Click()
    If Not KiemTraHopLeCoBan() Then Exit Sub
    If DCount("*", "ChiTietLichTrinh", "MaLT=" & SQ(Me!MaLT)) = 0 Then
        MsgW "Lịch trình này chưa có điểm đến nào để in phiếu dự toán chi phí.", vbInformation
        Exit Sub
    End If
    DoCmd.OpenReport "rptChiPhiLichTrinh", acViewPreview, , "MaLT=" & SQ(Me!MaLT)
End Sub
'''
    fb.finish(code)


# ==============================================================================
# 1.5.3  DE XUAT & GAN DICH VU DI KEM (qryGoiYDVDK -> ChiTietLichTrinh, R15)
# ==============================================================================
def build_frmDeXuatDVDK(a):
    fb = FormBuilder(a, "frmDeXuatDVDK", "Đề xuất & Đăng ký Dịch vụ đi kèm cho chặng (R15)", 22.0, 13.0,
                     popup=False, modal=False, allow_add=False, allow_del=False)
    fb.header("ĐĂNG KÝ & ĐỀ XUẤT DỊCH VỤ ĐI KÈM CÙNG XÃ / PHƯỜNG (R15)",
              "Chọn chặng (MaDDDV), duyệt gợi ý hoặc toàn bộ đối tác DVDiKem, nhập SL & bấm Đăng ký DV vào chặng")

    fb.card(0.35, 1.75, 21.3, 2.55, "Chọn lịch trình, chặng điểm đến & bộ lọc gợi ý")
    fb.combo("cboMaLT", 0.65, 2.55, 5.6,
             row_source="SELECT lt.MaLT, k.HoKH & ' ' & k.TenKH AS Khach FROM LichTrinh lt INNER JOIN KhachHang k ON lt.MaKH=k.MaKH ORDER BY lt.MaLT DESC",
             col_count=2, widths_cm=[1.4, 3.8], label="Lịch trình:", lw=1.75)
    fb.combo("cboDiemDen", 6.45, 2.55, 7.2,
             row_source="SELECT c.MaDDDV, Nz(c.ThuTu,0) & '. ' & d.TenDDDV, x.TenXP, c.MaDVDK, c.SoLuongDVDK FROM (ChiTietLichTrinh c INNER JOIN DiemDenDichVu d ON c.MaDDDV=d.MaDDDV) INNER JOIN XaPhuong x ON d.MaXP=x.MaXP WHERE 1=0",
             col_count=5, widths_cm=[0, 4.8, 2.2, 1.2, 0.9], limit_to_list=True, label="Chặng (*):", lw=1.75)
    fb.combo("cboLoaiDV", 13.85, 2.55, 4.95,
             row_source="SELECT MaLoaiDVDK, TenLoaiDVDK FROM LoaiDVDK ORDER BY TenLoaiDVDK",
             col_count=2, widths_cm=[0, 3.4], limit_to_list=True, label="Loại DV:", lw=1.45)
    fb.button("cmdTatCaLoai", 18.95, 2.53, 2.4, 0.72, "Tất cả loại", bg=C_GRAY)

    fb.combo("cboPhamVi", 0.65, 3.38, 9.2, row_type="Value List",
             row_source='"XP";"Gợi ý cùng Xã/Phường với chặng (qryGoiYDVDK)";"ALL";"Đăng ký tự do: Toàn bộ dịch vụ đi kèm tại Nha Trang"',
             col_count=2, widths_cm=[0, 7.3], label="Phạm vi:", lw=1.75)
    fb.label(10.05, 3.46, 11.3, 0.56, "Xã/Phường đang gợi ý: ...", size=8, bold=True, color=C_PRIMARY2, name="lblKhuVuc")

    fb.card(0.35, 4.48, 13.3, 8.2, "Danh sách dịch vụ đi kèm được hệ thống gợi ý")
    fb.listbox("lstGoiY", 0.65, 5.25, 12.7, 7.15,
               row_source="SELECT g.MaDVDK AS [Mã], g.TenDVDK AS [Tên dịch vụ đối tác], g.TenLoaiDVDK AS [Loại DV], g.TenXP AS [Xã/Phường], g.TenDDDV AS [Gần điểm đến], Format(g.ChiPhi,'#,##0') & ' đ' AS [Giá TK], Format(g.KhoangCachKm,'0.00') & ' km' AS [Cách] FROM qryGoiYDVDK g WHERE 1=0",
               col_count=7, widths_cm=[1.0, 3.1, 2.0, 1.75, 2.15, 1.45, 1.05])

    fb.card(13.9, 4.48, 7.75, 8.2, "Chi tiết đối tác & Gán vào chặng (R15)")
    fb.textbox("txtChiTietDV", 14.2, 5.25, 7.15, 3.05, lw=0, locked=True, scroll=True, bg=C_LIGHT)
    fb.textbox("txtSoLuongDVDK", 14.2, 8.45, 3.35, label="SL DVĐK (*):", lw=2.05, default="1", align=2)
    fb.button("cmdLuuDVDK", 17.7, 8.43, 3.65, 0.72, "✓ Đăng ký DV vào chặng", bg=C_GREEN, size=8)
    fb.button("cmdXoaDVDK", 14.2, 9.25, 3.35, 0.68, "✕ Bỏ DV khỏi chặng", bg=C_RED, size=8)
    fb.label(17.7, 9.28, 3.65, 0.65, "Tổng CP: 0 đ", size=8, bold=True, color=C_GREEN, name="lblTongVe")
    fb.label(14.2, 10.02, 7.15, 0.72, "R15: Khi gán dịch vụ đi kèm (MaDVDK), bắt buộc SoLuongDVDK > 0.", size=8, color=C_GRAY, name="lblGhiChu")
    fb.button("cmdGoogleMap", 14.2, 10.88, 3.45, 0.76, "Vị trí Google Maps", bg=C_PRIMARY2, size=8)
    fb.button("cmdInDuToan", 17.85, 10.88, 3.5, 0.76, "In Phiếu dự toán", bg=C_ACCENT, size=8)
    fb.button("cmdBanDoAll", 14.2, 11.74, 3.45, 0.66, "Bản đồ ĐT DV (QTV)", bg=C_GREEN, size=8)
    fb.button("cmdThemDVDiKem", 17.85, 11.74, 3.5, 0.66, "+ Thêm ĐT DV mới", bg=C_PRIMARY, size=8)

    code = r'''
Private mLat As Variant, mLng As Variant

Public Sub NapDiemDen(Optional ByVal giuChon As String = "")
    Dim m As String, curDD As String
    m = Trim$(Nz(Me!cboMaLT, ""))
    If m = "" Then Exit Sub
    curDD = IIf(giuChon <> "", giuChon, Trim$(Nz(Me!cboDiemDen, "")))
    Me!cboDiemDen.RowSource = "SELECT c.MaDDDV, Nz(c.ThuTu,0) & '. ' & d.TenDDDV & IIf(IsNull(c.MaDVDK),'',' [' & c.MaDVDK & ' x' & Nz(c.SoLuongDVDK,0) & ']'), x.TenXP, Nz(c.MaDVDK,''), Nz(c.SoLuongDVDK,1) " & _
        "FROM (ChiTietLichTrinh c INNER JOIN DiemDenDichVu d ON c.MaDDDV=d.MaDDDV) INNER JOIN XaPhuong x ON d.MaXP=x.MaXP " & _
        "WHERE c.MaLT=" & SQ(m) & " ORDER BY c.NgayThamQuan, c.GioDen, c.ThuTu, d.TenDDDV"
    If Me!cboDiemDen.ListCount > 0 Then
        Dim i As Integer, found As Boolean
        For i = 0 To Me!cboDiemDen.ListCount - 1
            If CStr(Me!cboDiemDen.ItemData(i)) = curDD Then
                found = True
                Exit For
            End If
        Next
        If found Then Me!cboDiemDen = curDD Else Me!cboDiemDen = Me!cboDiemDen.ItemData(0)
        Me!txtSoLuongDVDK = Nz(Me!cboDiemDen.Column(4), 1)
    Else
        Me!cboDiemDen = Null
        Me!txtSoLuongDVDK = 1
    End If
End Sub

Public Sub NapGoiY()
    Dim m As String, dd As String, rs As DAO.Recordset, tenXP As String, sql As String, dk As String, pv As String, loai As String
    m = Trim$(Nz(Me!cboMaLT, ""))
    dd = Trim$(Nz(Me!cboDiemDen, ""))
    pv = Nz(Me!cboPhamVi, "XP")
    loai = Trim$(Nz(Me!cboLoaiDV, ""))
    If m = "" Then Exit Sub

    If dd <> "" Then
        tenXP = Nz(DLookup("TenXP", "qryDiemDenChiTiet", "MaDDDV=" & SQ(dd)), "")
    Else
        Set rs = CurrentDb.OpenRecordset("SELECT DISTINCT x.TenXP FROM (ChiTietLichTrinh c INNER JOIN DiemDenDichVu d ON c.MaDDDV=d.MaDDDV) INNER JOIN XaPhuong x ON d.MaXP=x.MaXP WHERE c.MaLT=" & SQ(m), dbOpenSnapshot)
        Do While Not rs.EOF
            tenXP = IIf(tenXP = "", "", tenXP & ", ") & rs!TenXP
            rs.MoveNext
        Loop
        rs.Close
    End If

    If tenXP = "" Then
        Me!lblKhuVuc.Caption = "Lịch trình chưa có chặng -> Hiển thị toàn bộ dịch vụ tại Nha Trang"
    Else
        Me!lblKhuVuc.Caption = "Xã/Phường gợi ý: " & tenXP
    End If

    If pv = "XP" And tenXP <> "" Then
        dk = "g.MaLT=" & SQ(m)
        If dd <> "" Then dk = dk & " AND g.MaDDDV=" & SQ(dd)
        If loai <> "" Then dk = dk & " AND g.TenLoaiDVDK=" & SQ(Nz(DLookup("TenLoaiDVDK", "LoaiDVDK", "MaLoaiDVDK=" & SQ(loai)), ""))
        sql = "SELECT g.MaDVDK AS [Mã], g.TenDVDK AS [Tên dịch vụ đối tác], g.TenLoaiDVDK AS [Loại DV], g.TenXP AS [Xã/Phường], g.TenDDDV AS [Gần điểm đến], Format(g.ChiPhi,'#,##0') & ' đ' AS [Giá TK], Format(g.KhoangCachKm,'0.00') & ' km' AS [Cách] " & _
              "FROM qryGoiYDVDK g WHERE " & dk & " ORDER BY g.KhoangCachKm, g.ChiPhi"
    Else
        dk = "1=1"
        If loai <> "" Then dk = dk & " AND dv.MaLoaiDVDK=" & SQ(loai)
        sql = "SELECT dv.MaDVDK AS [Mã], dv.TenDVDK AS [Tên dịch vụ đối tác], dv.TenLoaiDVDK AS [Loại DV], dv.TenXP AS [Xã/Phường], '(Toàn TP)' AS [Gần điểm đến], Format(dv.ChiPhi,'#,##0') & ' đ' AS [Giá TK], '-' AS [Cách] " & _
              "FROM qryDVDiKemChiTiet dv WHERE " & dk & " ORDER BY dv.TenXP, dv.TenLoaiDVDK"
    End If
    Me!lstGoiY.RowSource = sql
    If Me!lstGoiY.ListCount > 1 Then
        Dim curDV As String
        curDV = Trim$(Nz(Me!cboDiemDen.Column(3), ""))
        If curDV <> "" Then
            Me!lstGoiY = curDV
            If IsNull(Me!lstGoiY) Or Trim$(Nz(Me!lstGoiY, "")) = "" Then Me!lstGoiY = Me!lstGoiY.ItemData(1)
        Else
            Me!lstGoiY = Me!lstGoiY.ItemData(1)
        End If
        HienThiChiTietDV
    Else
        Me!txtChiTietDV = "Không có dịch vụ đi kèm cùng Xã/Phường cho bộ lọc này (hãy thử đổi Phạm vi -> Toàn bộ TP)."
        mLat = Null: mLng = Null
    End If

    Me!lblTongVe.Caption = "Vé: " & FmtTien(TongTienVe(m)) & vbCrLf & "DVĐK: " & FmtTien(TongTienDVDK(m))
End Sub

Private Sub HienThiChiTietDV()
    Dim maDV As String, rs As DAO.Recordset, kcTxt As String, ganTxt As String
    maDV = Trim$(Nz(Me!lstGoiY, ""))
    If maDV = "" Then Exit Sub
    ganTxt = Nz(Me!lstGoiY.Column(4), "")
    kcTxt = Nz(Me!lstGoiY.Column(6), "-")
    Set rs = CurrentDb.OpenRecordset("SELECT * FROM qryDVDiKemChiTiet WHERE MaDVDK=" & SQ(maDV), dbOpenSnapshot)
    If Not rs.EOF Then
        mLat = rs!ViDo: mLng = rs!KinhDo
        Me!txtChiTietDV = "ĐỐI TÁC DỊCH VỤ ĐI KÈM [" & rs!MaDVDK & "]" & vbCrLf & _
            "• Tên đối tác: " & rs!TenDVDK & vbCrLf & _
            "• Loại dịch vụ: " & rs!TenLoaiDVDK & vbCrLf & _
            "• Khu vực: Phường/Xã " & rs!TenXP & vbCrLf & _
            "• Đơn giá (R4): " & FmtTien(rs!ChiPhi) & vbCrLf & _
            "• Gần điểm đến: " & ganTxt & " (cách " & kcTxt & ")" & vbCrLf & _
            "• Tọa độ WKT (R9): " & Nz(rs!ShapeDVDK, "")
    End If
    rs.Close
End Sub

Private Sub Form_Load()
    If IsKH() And CurMaKH() <> "" Then
        Me!cboMaLT.RowSource = "SELECT lt.MaLT, k.HoKH & ' ' & k.TenKH AS Khach FROM LichTrinh lt INNER JOIN KhachHang k ON lt.MaKH=k.MaKH WHERE lt.MaKH=" & SQ(CurMaKH()) & " ORDER BY lt.MaLT DESC"
    End If
    Me!cmdBanDoAll.Enabled = IsAdmin()
    Me!cmdThemDVDiKem.Enabled = IsAdmin()
    Me!cboPhamVi = "XP"
    If Nz(Me.OpenArgs, "") <> "" Then
        Me!cboMaLT = CStr(Me.OpenArgs)
    ElseIf Me!cboMaLT.ListCount > 0 Then
        Me!cboMaLT = Me!cboMaLT.ItemData(0)
    End If
    NapDiemDen
    NapGoiY
End Sub

Private Sub cboMaLT_AfterUpdate()
    NapDiemDen
    NapGoiY
End Sub

Private Sub cboDiemDen_AfterUpdate()
    If Not IsNull(Me!cboDiemDen) Then Me!txtSoLuongDVDK = Nz(Me!cboDiemDen.Column(4), 1)
    NapGoiY
End Sub

Private Sub cboPhamVi_AfterUpdate(): NapGoiY: End Sub
Private Sub cboLoaiDV_AfterUpdate(): NapGoiY: End Sub
Private Sub cmdTatCaLoai_Click(): Me!cboLoaiDV = Null: NapGoiY: End Sub
Private Sub lstGoiY_AfterUpdate(): HienThiChiTietDV: End Sub
Private Sub lstGoiY_DblClick(Cancel As Integer): cmdLuuDVDK_Click: End Sub

Private Sub cmdThemDVDiKem_Click()
    If Not IsAdmin() Then
        MsgW "Chỉ Quản trị viên mới được đăng ký đối tác DV đi kèm mới vào danh mục.", vbExclamation
        Exit Sub
    End If
    MoForm "frmDVDiKem", , , True
    NapGoiY
End Sub

Private Sub cmdLuuDVDK_Click()
    Dim m As String, dd As String, dv As String, sl As Long
    On Error GoTo EH
    m = Trim$(Nz(Me!cboMaLT, ""))
    dd = Trim$(Nz(Me!cboDiemDen, ""))
    dv = Trim$(Nz(Me!lstGoiY, ""))
    If m = "" Or dd = "" Then
        MsgW "Vui lòng chọn Lịch trình và Chặng điểm đến (MaDDDV)!", vbExclamation
        Exit Sub
    End If
    If dv = "" Then
        MsgW "Vui lòng chọn một Dịch vụ đi kèm trong danh sách!", vbExclamation
        Exit Sub
    End If
    If Not IsNumeric(Me!txtSoLuongDVDK) Or Val(Nz(Me!txtSoLuongDVDK, 0)) <= 0 Then
        MsgW "R15: Số lượng dịch vụ đi kèm (SoLuongDVDK) phải là số nguyên lớn hơn 0!", vbExclamation
        Me!txtSoLuongDVDK.SetFocus
        Exit Sub
    End If
    sl = CLng(Me!txtSoLuongDVDK)
    CurrentDb.Execute "UPDATE ChiTietLichTrinh SET MaDVDK=" & SQ(dv) & ", SoLuongDVDK=" & sl & _
                      " WHERE MaLT=" & SQ(m) & " AND MaDDDV=" & SQ(dd), dbFailOnError
    NapDiemDen dd
    NapGoiY
    LamMoiMenu
    If CurrentProject.AllForms("frmLichTrinh").IsLoaded Then Forms("frmLichTrinh").LamMoiChiTiet
    MsgW "Đã gán dịch vụ [" & dv & "] (SL: " & sl & ") cho chặng [" & dd & "] của lịch trình [" & m & "].", vbInformation
    Exit Sub
EH:
    MsgW "Không thể lưu dịch vụ đi kèm: " & Err.Description, vbExclamation
End Sub

Private Sub cmdXoaDVDK_Click()
    Dim m As String, dd As String
    On Error GoTo EH
    m = Trim$(Nz(Me!cboMaLT, ""))
    dd = Trim$(Nz(Me!cboDiemDen, ""))
    If m = "" Or dd = "" Then Exit Sub
    CurrentDb.Execute "UPDATE ChiTietLichTrinh SET MaDVDK=Null, SoLuongDVDK=Null WHERE MaLT=" & SQ(m) & " AND MaDDDV=" & SQ(dd), dbFailOnError
    NapDiemDen dd
    NapGoiY
    LamMoiMenu
    If CurrentProject.AllForms("frmLichTrinh").IsLoaded Then Forms("frmLichTrinh").LamMoiChiTiet
    MsgW "Đã bỏ dịch vụ đi kèm khỏi chặng [" & dd & "].", vbInformation
    Exit Sub
EH:
    MsgW "Không thể xóa dịch vụ đi kèm: " & Err.Description, vbExclamation
End Sub

Private Sub cmdGoogleMap_Click()
    MoGoogleMaps mLat, mLng
End Sub

Private Sub cmdBanDoAll_Click()
    If IsAdmin() Then MoForm "frmBanDo", , "DV_ALL"
End Sub

Private Sub cmdInDuToan_Click()
    Dim m As String
    m = Trim$(Nz(Me!cboMaLT, ""))
    If m = "" Then Exit Sub
    DoCmd.Close acForm, Me.Name
    DoCmd.OpenReport "rptChiPhiLichTrinh", acViewPreview, , "MaLT=" & SQ(m)
End Sub
'''
    fb.finish(code)


# ==============================================================================
# 1.5.6  XU LY SU CO & TAI TOI UU HOA THOI GIAN THUC
# ==============================================================================
def build_frmXuLySuCo(a):
    fb = FormBuilder(a, "frmXuLySuCo", "Xử lý sự cố & Tái tối ưu hóa lịch trình đột xuất", 21.8, 13.4,
                     popup=False, modal=False, allow_add=False, allow_del=False)
    fb.header("XỬ LÝ SỰ CỐ THỜI GIAN THỰC & TÁI TỐI ƯU HÓA LỘ TRÌNH",
              "Thay thế điểm đến (cùng loại/Xã-Phường) hoặc loại bỏ điểm sự cố khỏi ChiTietLichTrinh & tùy chọn tái tối ưu")

    fb.card(0.35, 1.75, 10.45, 7.6, "Khai báo biến động / sự cố phát sinh")
    fb.combo("cboMaLT", 0.65, 2.58, 9.85,
             row_source="SELECT lt.MaLT, k.HoKH & ' ' & k.TenKH AS Khach, Format(lt.NgayBD,'dd/mm/yy') FROM LichTrinh lt INNER JOIN KhachHang k ON lt.MaKH=k.MaKH ORDER BY lt.MaLT DESC",
             col_count=3, widths_cm=[1.5, 4.5, 2.0], label="Lịch trình (*):", lw=2.65)

    fb.combo("cboDiemCu", 0.65, 3.45, 9.85,
             row_source="SELECT c.MaDDDV, Nz(c.ThuTu,0) & '. ' & d.TenDDDV, Format(c.NgayThamQuan,'dd/mm/yyyy'), Format(c.GioDen,'hh:nn'), IIf(c.GioDen Is Null,'Chờ tối ưu',IIf(c.NgayThamQuan<Date(),'Đã tham quan','Chưa đi')) FROM ChiTietLichTrinh c INNER JOIN DiemDenDichVu d ON c.MaDDDV=d.MaDDDV WHERE 1=0",
             col_count=5, widths_cm=[0, 4.2, 1.9, 1.2, 1.8], limit_to_list=True,
             label="Điểm ảnh hưởng:", lw=2.65)

    fb.combo("cboLoaiSuCo", 0.65, 4.32, 9.85, row_type="Value List",
             row_source='"Thời tiết xấu";"Ùn tắc giao thông";"Điểm đến đóng cửa";"Khách đổi ý";"Trễ giờ"',
             col_count=1, widths_cm=[5.2], label="Lý do sự cố:", lw=2.65, default='"Thời tiết xấu"')

    fb.combo("cboPhuongAn", 0.65, 5.19, 9.85, row_type="Value List",
             row_source='"THAY";"Đổi điểm: thay thế bằng điểm đến đề xuất (cùng loại/XP)";"BO";"Loại bỏ điểm bị sự cố khỏi lịch trình";"TRE";"Dời mốc thời gian & Tái tối ưu lộ trình từ mốc mới"',
             col_count=2, widths_cm=[0, 6.8], label="Phương án (*):", lw=2.65, default='"THAY"')

    fb.textbox("txtThoiGian", 0.65, 6.06, 9.85, label="Mốc tái tối ưu:", lw=2.65, fmt="dd/mm/yyyy hh:nn")
    fb.textbox("txtMoTa", 0.65, 6.93, 9.85, 0.72, label="Diễn giải sự cố:", lw=2.65)
    chk_opt = fb.checkbox("chkTaiToiUu", 0.65, 7.72, 9.85, label="Tự động tái tối ưu hóa lộ trình sau khi xử lý")
    chk_opt.DefaultValue = "-1"
    fb.button("cmdTimThayThe", 3.3, 8.35, 7.2, 0.78, "⟳ Tìm điểm thay thế gần nhất phù hợp", bg=C_PRIMARY2)

    fb.card(11.05, 1.75, 10.4, 7.6, "Điểm đến thay thế đề xuất (cùng loại/Xã-P & gần nhất)")
    fb.label(11.35, 2.52, 9.8, 0.5, "Gợi ý thông minh: Thời tiết xấu tự động loại bỏ điểm biển đảo (BD).", size=8, bold=True, color=C_ACCENT, name="lblGoiY")
    fb.listbox("lstThayThe", 11.35, 3.08, 9.8, 5.15, row_type="Value List",
               row_source='"Mã";"Tên điểm thay thế";"Loại hình";"Cách (km)";"Khung giờ"',
               col_count=5, widths_cm=[1.1, 3.6, 2.0, 1.35, 1.55], heads=True)
    fb.button("cmdThucThi", 11.35, 8.35, 9.8, 0.82, "✓ XỬ LÝ SỰ CỐ & CẬP NHẬT LỊCH TRÌNH", bg=C_RED, size=9)

    fb.card(0.35, 9.52, 21.1, 3.55, "Danh sách chặng hiện tại của lịch trình (Trạng thái & Ghi chú tính từ Query)")
    fb.listbox("lstLichSu", 0.65, 10.3, 20.5, 2.52,
               row_source="SELECT Format(NgayThamQuan,'dd/mm/yyyy') AS [Ngày], MaDDDV AS [Mã điểm], TenDDDV AS [Tên điểm đến], Nz(ThuTu,0) AS [Thứ tự], TrangThai AS [Trạng thái], GhiChu AS [Chi tiết vé & DV] FROM qryChiTietLichTrinhFull WHERE 1=0",
               col_count=6, widths_cm=[2.0, 1.5, 4.4, 1.2, 2.2, 8.8])

    code = r'''
Public Sub NapDiemCuaLT()
    Dim m As String
    m = Trim$(Nz(Me!cboMaLT, ""))
    If m = "" Then Exit Sub
    Me!cboDiemCu.RowSource = "SELECT c.MaDDDV, Nz(c.ThuTu,0) & '. ' & d.TenDDDV, Format(c.NgayThamQuan,'dd/mm/yyyy'), Format(c.GioDen,'hh:nn'), IIf(c.GioDen Is Null,'Chờ tối ưu',IIf(c.NgayThamQuan<Date(),'Đã tham quan','Chưa đi')) " & _
        "FROM ChiTietLichTrinh c INNER JOIN DiemDenDichVu d ON c.MaDDDV=d.MaDDDV WHERE c.MaLT=" & SQ(m) & " ORDER BY c.NgayThamQuan, c.GioDen, c.ThuTu"
    If Me!cboDiemCu.ListCount > 0 Then
        Dim i As Integer, chon As String
        chon = Me!cboDiemCu.ItemData(0)
        For i = 0 To Me!cboDiemCu.ListCount - 1
            If Me!cboDiemCu.Column(4, i) = "Chưa đi" Then
                chon = Me!cboDiemCu.ItemData(i)
                Exit For
            End If
        Next
        Me!cboDiemCu = chon
        CapNhatThoiDiemTuDiem
    Else
        Me!cboDiemCu = Null
        CapNhatThoiDiemTuDiem
    End If
    Me!lstLichSu.RowSource = "SELECT Format(NgayThamQuan,'dd/mm/yyyy') AS [Ngày], MaDDDV AS [Mã điểm], TenDDDV AS [Tên điểm đến], Nz(ThuTu,0) AS [Thứ tự], TrangThai AS [Trạng thái], GhiChu AS [Chi tiết vé & DV] FROM qryChiTietLichTrinhFull WHERE MaLT=" & SQ(m) & " ORDER BY NgayThamQuan, GioDen, ThuTu"
    TimDiemThayThe
End Sub

Private Sub CapNhatThoiDiemTuDiem()
    Dim m As String, dd As String, rs As DAO.Recordset
    m = Trim$(Nz(Me!cboMaLT, ""))
    dd = Trim$(Nz(Me!cboDiemCu, ""))
    If m = "" Then Exit Sub
    If dd <> "" Then
        Set rs = CurrentDb.OpenRecordset("SELECT NgayThamQuan, GioDen FROM ChiTietLichTrinh WHERE MaLT=" & SQ(m) & " AND MaDDDV=" & SQ(dd), dbOpenSnapshot)
        If Not rs.EOF Then
            If Not IsNull(rs!NgayThamQuan) Then
                Me!txtThoiGian = DateValue(rs!NgayThamQuan) + TimeValue(Nz(rs!GioDen, TimeSerial(9, 0, 0)))
                rs.Close
                Exit Sub
            End If
        End If
        rs.Close
    End If
    Dim nbd As Variant
    nbd = DLookup("NgayBD", "LichTrinh", "MaLT=" & SQ(m))
    Me!txtThoiGian = Nz(nbd, Date) + TimeSerial(9, 0, 0)
End Sub

Public Sub TimDiemThayThe()
    Dim m As String, ddCu As String, loaiSC As String, lat0 As Double, lng0 As Double, shp0 As Variant
    Dim loaiCu As String, xpCu As String
    Dim rs As DAO.Recordset, sql As String, src As String
    Dim ma() As String, ten() As String, lh() As String, gio() As String, dist() As Double, score() As Double
    Dim n As Long, i As Long, j As Long, bonus As Double
    m = Trim$(Nz(Me!cboMaLT, ""))
    If m = "" Then Exit Sub
    ddCu = Trim$(Nz(Me!cboDiemCu, ""))
    loaiSC = Trim$(Nz(Me!cboLoaiSuCo, ""))

    lat0 = START_LAT: lng0 = START_LNG
    If ddCu <> "" Then
        shp0 = DLookup("ShapeDDDV", "DiemDenDichVu", "MaDDDV=" & SQ(ddCu))
        loaiCu = Nz(DLookup("MaLoaiDDDV", "DiemDenDichVu", "MaDDDV=" & SQ(ddCu)), "")
        xpCu = Nz(DLookup("MaXP", "DiemDenDichVu", "MaDDDV=" & SQ(ddCu)), "")
        If KiemTraToaDoPointWKT(shp0) Then
            lat0 = GetPointLat(shp0): lng0 = GetPointLon(shp0)
        End If
    End If

    sql = "SELECT d.MaDDDV, d.TenDDDV, d.MaLoaiDDDV, d.MaXP, l.TenLoaiDDDV, d.ShapeDDDV, d.GioMo, d.GioDong " & _
          "FROM DiemDenDichVu d INNER JOIN LoaiDDDV l ON d.MaLoaiDDDV=l.MaLoaiDDDV " & _
          "WHERE d.MaDDDV NOT IN (SELECT MaDDDV FROM ChiTietLichTrinh WHERE MaLT=" & SQ(m) & ")"
    If ddCu <> "" Then sql = sql & " AND d.MaDDDV<>" & SQ(ddCu)
    If loaiSC = "Thời tiết xấu" Then
        sql = sql & " AND d.MaLoaiDDDV<>'BD'"
        Me!lblGoiY.Caption = "Thời tiết xấu -> Lọc bỏ biển đảo (BD), ưu tiên cùng loại/Xã-Phường & gần nhất:"
    Else
        Me!lblGoiY.Caption = "Gợi ý điểm thay thế khác điểm cũ, chưa có trong lịch trình:"
    End If

    Set rs = CurrentDb.OpenRecordset(sql, dbOpenSnapshot)
    n = 0
    Do While Not rs.EOF
        ReDim Preserve ma(n): ReDim Preserve ten(n): ReDim Preserve lh(n): ReDim Preserve gio(n): ReDim Preserve dist(n): ReDim Preserve score(n)
        ma(n) = rs!MaDDDV
        ten(n) = Replace(rs!TenDDDV, """", "'")
        lh(n) = rs!TenLoaiDDDV
        gio(n) = Format(rs!GioMo, "hh:nn") & "-" & Format(rs!GioDong, "hh:nn")
        dist(n) = KCDuong(lat0, lng0, GetPointLat(rs!ShapeDDDV), GetPointLon(rs!ShapeDDDV))
        bonus = 0
        If rs!MaXP = xpCu Then bonus = bonus - 1.0
        If rs!MaLoaiDDDV = loaiCu Then bonus = bonus - 0.5
        score(n) = dist(n) + bonus
        n = n + 1
        rs.MoveNext
    Loop
    rs.Close

    Dim tS As String, tD As Double
    For i = 0 To n - 2
        For j = i + 1 To n - 1
            If score(j) < score(i) Then
                tD = score(i): score(i) = score(j): score(j) = tD
                tD = dist(i): dist(i) = dist(j): dist(j) = tD
                tS = ma(i): ma(i) = ma(j): ma(j) = tS
                tS = ten(i): ten(i) = ten(j): ten(j) = tS
                tS = lh(i): lh(i) = lh(j): lh(j) = tS
                tS = gio(i): gio(i) = gio(j): gio(j) = tS
            End If
        Next
    Next

    src = """Mã"";""Tên điểm thay thế"";""Loại hình"";""Cách (km)"";""Khung giờ"""
    For i = 0 To n - 1
        If i >= 12 Then Exit For
        src = src & ";""" & ma(i) & """;""" & ten(i) & """;""" & lh(i) & """;""" & Format(dist(i), "0.00") & """;""" & gio(i) & """"
    Next
    Me!lstThayThe.RowSource = src
    If Me!lstThayThe.ListCount > 1 Then Me!lstThayThe = Me!lstThayThe.ItemData(1)
End Sub

Private Sub Form_Load()
    If IsKH() And CurMaKH() <> "" Then
        Me!cboMaLT.RowSource = "SELECT lt.MaLT, k.HoKH & ' ' & k.TenKH AS Khach, Format(lt.NgayBD,'dd/mm/yy') FROM LichTrinh lt INNER JOIN KhachHang k ON lt.MaKH=k.MaKH WHERE lt.MaKH=" & SQ(CurMaKH()) & " ORDER BY lt.MaLT DESC"
    End If
    Me!cboLoaiSuCo = "Thời tiết xấu"
    Me!cboPhuongAn = "THAY"
    Me!chkTaiToiUu = True
    If Nz(Me.OpenArgs, "") <> "" Then
        Me!cboMaLT = CStr(Me.OpenArgs)
    ElseIf Me!cboMaLT.ListCount > 0 Then
        Me!cboMaLT = Me!cboMaLT.ItemData(0)
    End If
    NapDiemCuaLT
End Sub

Private Sub cboMaLT_AfterUpdate(): NapDiemCuaLT: End Sub
Private Sub cboDiemCu_AfterUpdate(): CapNhatThoiDiemTuDiem: TimDiemThayThe: End Sub
Private Sub cboLoaiSuCo_AfterUpdate(): TimDiemThayThe: End Sub
Private Sub cmdTimThayThe_Click(): TimDiemThayThe: End Sub

Private Sub cmdThucThi_Click()
    Dim m As String, ddCu As String, ddMoi As String, loaiSC As String, pa As String, moTa As String
    Dim lyDo As String, kq As String, kqOpt As String, reOpt As Boolean
    Dim td As Date, db As DAO.Database, rsOld As DAO.Recordset
    Dim ngayCu As Variant, ttCu As Variant, slVe As Long, maDV As Variant, slDV As Variant
    On Error GoTo EH

    m = Trim$(Nz(Me!cboMaLT, ""))
    ddCu = Trim$(Nz(Me!cboDiemCu, ""))
    loaiSC = Trim$(Nz(Me!cboLoaiSuCo, "Thời tiết xấu"))
    pa = Trim$(Nz(Me!cboPhuongAn, "THAY"))
    moTa = Trim$(Nz(Me!txtMoTa, ""))
    lyDo = IIf(moTa <> "", loaiSC & " - " & moTa, loaiSC)
    reOpt = Nz(Me!chkTaiToiUu, True)

    If m = "" Or ddCu = "" Then
        MsgW "Vui lòng chọn Lịch trình và Điểm đến bị ảnh hưởng!", vbExclamation
        Exit Sub
    End If
    If IsDate(Me!txtThoiGian) Then td = CDate(Me!txtThoiGian) Else td = Now()
    Set db = CurrentDb

    If pa = "THAY" Then
        ddMoi = Trim$(Nz(Me!lstThayThe, ""))
        If ddMoi = "" Or ddMoi = ddCu Then
            MsgW "Vui lòng chọn một Điểm đến thay thế khác điểm ban đầu!", vbExclamation
            Exit Sub
        End If
        If DCount("*", "ChiTietLichTrinh", "MaLT=" & SQ(m) & " AND MaDDDV=" & SQ(ddMoi)) > 0 Then
            MsgW "Điểm thay thế [" & ddMoi & "] đã có sẵn trong lịch trình [" & m & "]!", vbExclamation
            Exit Sub
        End If
        Set rsOld = db.OpenRecordset("SELECT ThuTu, NgayThamQuan, SoLuongVeDDDV, MaDVDK, SoLuongDVDK FROM ChiTietLichTrinh WHERE MaLT=" & SQ(m) & " AND MaDDDV=" & SQ(ddCu), dbOpenSnapshot)
        If Not rsOld.EOF Then
            ttCu = rsOld!ThuTu
            ngayCu = rsOld!NgayThamQuan
            slVe = Nz(rsOld!SoLuongVeDDDV, 1)
            maDV = rsOld!MaDVDK
            slDV = rsOld!SoLuongDVDK
        Else
            ttCu = Null: ngayCu = Null: slVe = 1: maDV = Null: slDV = Null
        End If
        rsOld.Close

        db.Execute "DELETE FROM ChiTietLichTrinh WHERE MaLT=" & SQ(m) & " AND MaDDDV=" & SQ(ddCu), dbFailOnError
        db.Execute "INSERT INTO ChiTietLichTrinh (MaDDDV, MaLT, ThuTu, NgayThamQuan, GioDen, SoLuongVeDDDV, MaDVDK, SoLuongDVDK) VALUES (" & _
                   SQ(ddMoi) & "," & SQ(m) & "," & IIf(IsNull(ttCu), "Null", CLng(ttCu)) & "," & SqlDate(ngayCu) & ",Null," & slVe & "," & _
                   IIf(IsNull(maDV), "Null", SQ(maDV)) & "," & IIf(IsNull(maDV), "Null", Nz(slDV, 1)) & ")", dbFailOnError
        kq = "Thay thế " & ddCu & " -> " & ddMoi & " (" & lyDo & ")"
        If reOpt Then kqOpt = ToiUuLichTrinh(m, td) Else Call CapNhatQuangDuong(m)
    ElseIf pa = "BO" Then
        db.Execute "DELETE FROM ChiTietLichTrinh WHERE MaLT=" & SQ(m) & " AND MaDDDV=" & SQ(ddCu), dbFailOnError
        kq = "Loại bỏ điểm " & ddCu & " khỏi lịch trình (" & lyDo & ")"
        If DCount("*", "ChiTietLichTrinh", "MaLT=" & SQ(m)) > 0 And reOpt Then
            kqOpt = ToiUuLichTrinh(m, td)
        Else
            Call CapNhatQuangDuong(m)
        End If
    Else
        kq = "Tái tối ưu từ mốc " & Format(td, "dd/mm hh:nn") & " (" & lyDo & ")"
        kqOpt = ToiUuLichTrinh(m, td)
    End If

    NapDiemCuaLT
    LamMoiMenu
    If CurrentProject.AllForms("frmLichTrinh").IsLoaded Then Forms("frmLichTrinh").LamMoiChiTiet
    MsgW "Đã xử lý sự cố thành công!" & vbCrLf & "• Kết quả: " & kq & IIf(kqOpt <> "", vbCrLf & vbCrLf & kqOpt, ""), vbInformation, "Tái tối ưu hóa lịch trình"
    Exit Sub
EH:
    MsgW "Lỗi xử lý sự cố: " & Err.Description, vbCritical
End Sub
'''
    fb.finish(code)


# ==============================================================================
# 1.6  BAO CAO - THONG KE (6 CHI TIEU CHUAN TK01 -> TK06)
# ==============================================================================
def build_frmThongKe(a):
    fb = FormBuilder(a, "frmThongKe", "Báo cáo – Thống kê tổng hợp (6 chỉ tiêu TK01–TK06)", 24.8, 13.8,
                     allow_add=False, allow_del=False)
    fb.header("TRUNG TÂM BÁO CÁO – THỐNG KÊ QUẢN TRỊ DOKKAEBI TRAVEL",
              "6 chỉ tiêu thống kê chuẩn hóa trên 11 bảng ERD (TK01 – TK06) • Xuất CSV & In báo cáo")

    fb.card(0.35, 1.75, 24.1, 2.05, "Chọn chỉ tiêu thống kê & tham số thời gian")
    fb.combo("cboLoaiBC", 0.65, 2.65, 11.4, row_type="Value List",
             row_source='"TK01";"TK01: Điểm đến dịch vụ theo Loại điểm đến & Xã/Phường (kèm Giá vé TB)";'
                        '"TK02";"TK02: Đối tác dịch vụ đi kèm theo Loại dịch vụ & Xã/Phường";'
                        '"TK03";"TK03: Lượt lập Lịch trình & tổng quãng đường theo Nhân viên / thời gian";'
                        '"TK04";"TK04: Tần suất ghé thăm Điểm đến & Tổng số vé (Sum(SoLuongVeDDDV))";'
                        '"TK05";"TK05: Cơ cấu Khách hàng theo Hạng thành viên & Giới tính";'
                        '"TK06";"TK06: Doanh thu Vé tham quan & DV đi kèm theo Loại điểm đến"',
             col_count=2, widths_cm=[0, 9.6], label="Chỉ tiêu:", lw=1.55)

    fb.textbox("txtTuNgay", 12.25, 2.65, 3.85, label="Từ ngày:", lw=1.5, fmt="dd/mm/yyyy")
    fb.textbox("txtDenNgay", 16.25, 2.65, 3.85, label="Đến:", lw=0.95, fmt="dd/mm/yyyy")
    fb.combo("cboNam", 20.25, 2.65, 2.35, row_type="Value List",
             row_source='"";"(Tất cả)";"2024";"2024";"2025";"2025";"2026";"2026"',
             col_count=2, widths_cm=[0, 1.4], label="Năm:", lw=0.9)
    fb.button("cmdXem", 22.75, 2.61, 1.45, 0.78, "Xem", bg=C_PRIMARY)

    fb.card(0.35, 3.98, 24.1, 9.45, "Bảng dữ liệu kết quả phân tích")
    fb.label(0.65, 4.72, 23.5, 0.5, "", size=10, bold=True, color=C_PRIMARY2, name="lblMoTaBC")
    fb.listbox("lstKetQua", 0.65, 5.3, 23.5, 6.85, row_type="Table/Query", col_count=6, widths_cm=[3, 5, 4, 4, 4, 3])
    fb.label(0.65, 12.35, 13.8, 0.75, "Tổng hợp: ...", size=10, bold=True, color=C_PRIMARY, name="lblTongKet")

    fb.button("cmdInBC", 14.7, 12.28, 4.7, 0.85, "Xem / In Báo cáo tổng hợp", bg=C_PRIMARY2)
    fb.button("cmdXuatCSV", 19.6, 12.28, 4.55, 0.85, "Xuất dữ liệu ra CSV (Excel)", bg=C_GREEN)

    code = r'''
Private mCurSQL As String

Public Sub ChayThongKe()
    Dim bc As String, tu As Date, den As Date, nam As String, sql As String, dkNam As String
    Dim w As String, cols As Integer, tongDong As Long
    bc = Nz(Me!cboLoaiBC, "TK01")
    If IsDate(Me!txtTuNgay) Then tu = CDate(Me!txtTuNgay) Else tu = DateSerial(2024, 1, 1)
    If IsDate(Me!txtDenNgay) Then den = CDate(Me!txtDenNgay) Else den = DateSerial(2026, 12, 31)
    nam = Trim$(Nz(Me!cboNam, ""))
    dkNam = IIf(nam = "", "", " AND Year(lt.NgayBD)=" & Val(nam))

    Select Case bc
        Case "TK01"
            Me!lblMoTaBC.Caption = "TK01: Điểm đến dịch vụ theo Loại điểm đến && Xã/Phường (Count, Avg Giá vé)"
            sql = "SELECT l.MaLoaiDDDV AS [Mã loại], l.TenLoaiDDDV AS [Loại điểm đến], x.TenXP AS [Xã / Phường], Count(d.MaDDDV) AS [Số điểm đến], Format(Avg(Nz(d.GiaVe,0)),'#,##0') & ' đ' AS [Giá vé TB] " & _
                  "FROM (DiemDenDichVu d INNER JOIN LoaiDDDV l ON d.MaLoaiDDDV=l.MaLoaiDDDV) INNER JOIN XaPhuong x ON d.MaXP=x.MaXP " & _
                  "GROUP BY l.MaLoaiDDDV, l.TenLoaiDDDV, x.TenXP ORDER BY Count(d.MaDDDV) DESC, l.TenLoaiDDDV, x.TenXP"
            cols = 5: w = "2.2;6.8;5.0;3.8;4.7"

        Case "TK02"
            Me!lblMoTaBC.Caption = "TK02: Đối tác dịch vụ đi kèm theo Loại dịch vụ && Xã/Phường (Count, Avg ChiPhi)"
            sql = "SELECT l.MaLoaiDVDK AS [Mã loại], l.TenLoaiDVDK AS [Loại dịch vụ đi kèm], x.TenXP AS [Xã / Phường], Count(dv.MaDVDK) AS [Số đối tác], Format(Avg(l.ChiPhi),'#,##0') & ' đ' AS [Đơn giá chuẩn] " & _
                  "FROM (DVDiKem dv INNER JOIN LoaiDVDK l ON dv.MaLoaiDVDK=l.MaLoaiDVDK) INNER JOIN XaPhuong x ON dv.MaXP=x.MaXP " & _
                  "GROUP BY l.MaLoaiDVDK, l.TenLoaiDVDK, x.TenXP ORDER BY Count(dv.MaDVDK) DESC, l.TenLoaiDVDK, x.TenXP"
            cols = 5: w = "2.2;6.8;5.0;3.8;4.7"

        Case "TK03"
            Me!lblMoTaBC.Caption = "TK03: Lượt lập Lịch trình && tổng quãng đường theo Nhân viên (" & Format(tu, "dd/mm/yyyy") & " - " & Format(den, "dd/mm/yyyy") & ")"
            sql = "SELECT Year(lt.NgayBD) AS [Năm], nv.MaNV AS [Mã NV], nv.HoNV & ' ' & nv.TenNV AS [Nhân viên phụ trách], lnv.TenLoaiNV AS [Chức vụ], Count(lt.MaLT) AS [Số lịch trình], Format(Sum(Nz(lt.QuangDuong,0)),'0.00') & ' km' AS [Tổng quãng đường] " & _
                  "FROM (LichTrinh lt INNER JOIN NhanVien nv ON lt.MaNV=nv.MaNV) INNER JOIN LoaiNV lnv ON nv.MaLoaiNV=lnv.MaLoaiNV " & _
                  "WHERE lt.NgayBD Between " & SqlDate(tu) & " And " & SqlDate(den) & dkNam & _
                  " GROUP BY Year(lt.NgayBD), nv.MaNV, nv.HoNV & ' ' & nv.TenNV, lnv.TenLoaiNV ORDER BY Year(lt.NgayBD) DESC, Count(lt.MaLT) DESC"
            cols = 6: w = "2.0;2.0;5.5;4.8;3.5;4.8"

        Case "TK04"
            Me!lblMoTaBC.Caption = "TK04: Tần suất ghé thăm Điểm đến && Tổng số vé dự kiến (Sum(SoLuongVeDDDV))"
            sql = "SELECT d.MaDDDV AS [Mã], d.TenDDDV AS [Tên điểm đến], l.TenLoaiDDDV AS [Loại hình], Count(c.MaLT) AS [Tổng lượt], Sum(Nz(c.SoLuongVeDDDV,1)) AS [Tổng vé], Sum(IIf(c.GioDen Is Not Null And c.NgayThamQuan<Date(),1,0)) AS [Đã đi] " & _
                  "FROM ((ChiTietLichTrinh c INNER JOIN LichTrinh lt ON c.MaLT=lt.MaLT) INNER JOIN DiemDenDichVu d ON c.MaDDDV=d.MaDDDV) INNER JOIN LoaiDDDV l ON d.MaLoaiDDDV=l.MaLoaiDDDV " & _
                  "WHERE lt.NgayBD Between " & SqlDate(tu) & " And " & SqlDate(den) & dkNam & _
                  " GROUP BY d.MaDDDV, d.TenDDDV, l.TenLoaiDDDV ORDER BY Sum(Nz(c.SoLuongVeDDDV,1)) DESC, d.MaDDDV"
            cols = 6: w = "1.8;7.5;4.8;2.8;2.8;3.0"

        Case "TK05"
            Me!lblMoTaBC.Caption = "TK05: Cơ cấu Khách hàng theo Hạng thành viên (LoaiKH) && Giới tính"
            sql = "SELECT l.MaLoaiKH AS [Mã hạng], l.TenLoaiKH AS [Hạng thành viên], Nz(k.GioiTinh,'Chưa rõ') AS [Giới tính], Count(k.MaKH) AS [Số khách hàng] " & _
                  "FROM KhachHang k INNER JOIN LoaiKH l ON k.MaLoaiKH=l.MaLoaiKH " & _
                  "GROUP BY l.MaLoaiKH, l.TenLoaiKH, Nz(k.GioiTinh,'Chưa rõ') ORDER BY Count(k.MaKH) DESC, l.MaLoaiKH"
            cols = 4: w = "3.2;8.2;5.0;5.8"

        Case "TK06"
            Me!lblMoTaBC.Caption = "TK06: Doanh thu Vé tham quan && DV đi kèm dự kiến theo Loại điểm đến"
            sql = "SELECT l.MaLoaiDDDV AS [Mã loại], l.TenLoaiDDDV AS [Loại điểm đến], Count(c.MaLT) AS [Số lượt], Sum(Nz(c.SoLuongVeDDDV,1)) AS [Tổng vé], Format(Sum(Nz(c.SoLuongVeDDDV,1)*Nz(d.GiaVe,0)),'#,##0') & ' đ' AS [Doanh thu vé], Format(Sum(IIf(IsNull(c.MaDVDK),0,Nz(c.SoLuongDVDK,0)*Nz(ldv.ChiPhi,0))),'#,##0') & ' đ' AS [Doanh thu DVĐK] " & _
                  "FROM ((((ChiTietLichTrinh c INNER JOIN LichTrinh lt ON c.MaLT=lt.MaLT) INNER JOIN DiemDenDichVu d ON c.MaDDDV=d.MaDDDV) INNER JOIN LoaiDDDV l ON d.MaLoaiDDDV=l.MaLoaiDDDV) LEFT JOIN DVDiKem dv ON c.MaDVDK=dv.MaDVDK) LEFT JOIN LoaiDVDK ldv ON dv.MaLoaiDVDK=ldv.MaLoaiDVDK " & _
                  "WHERE lt.NgayBD Between " & SqlDate(tu) & " And " & SqlDate(den) & dkNam & _
                  " GROUP BY l.MaLoaiDDDV, l.TenLoaiDDDV ORDER BY Sum(Nz(c.SoLuongVeDDDV,1)*Nz(d.GiaVe,0) + IIf(IsNull(c.MaDVDK),0,Nz(c.SoLuongDVDK,0)*Nz(ldv.ChiPhi,0))) DESC, l.MaLoaiDDDV"
            cols = 6: w = "2.0;6.2;2.2;2.5;5.0;5.0"
    End Select

    Dim parts As Variant, twStr As String, idx As Integer
    parts = Split(w, ";")
    For idx = 0 To UBound(parts)
        twStr = IIf(twStr = "", "", twStr & ";") & CLng(Val(parts(idx)) * 567)
    Next

    mCurSQL = sql
    Me!lstKetQua.ColumnCount = cols
    Me!lstKetQua.ColumnWidths = twStr
    Me!lstKetQua.RowSource = sql
    tongDong = IIf(Me!lstKetQua.ListCount > 0, Me!lstKetQua.ListCount - 1, 0)
    Me!lblTongKet.Caption = "Kết quả: " & tongDong & " dòng thống kê   |   Tổng LT: " & DCount("*", "LichTrinh") & "   |   Tổng KH: " & DCount("*", "KhachHang")
End Sub

Private Sub Form_Load()
    Me!cboLoaiBC = "TK01"
    Me!txtTuNgay = DateSerial(2024, 1, 1)
    Me!txtDenNgay = DateSerial(2026, 12, 31)
    Me!cboNam = ""
    ChayThongKe
End Sub

Private Sub cboLoaiBC_AfterUpdate(): ChayThongKe: End Sub
Private Sub cboNam_AfterUpdate(): ChayThongKe: End Sub
Private Sub cmdXem_Click(): ChayThongKe: End Sub

Private Sub cmdInBC_Click()
    DoCmd.OpenReport "rptThongKeTongHop", acViewPreview
End Sub

Private Sub cmdXuatCSV_Click()
    Dim rs As DAO.Recordset, csv As String, i As Integer, f As String, v As String
    On Error GoTo EH
    If mCurSQL = "" Then Exit Sub
    Set rs = CurrentDb.OpenRecordset(mCurSQL, dbOpenSnapshot)
    For i = 0 To rs.Fields.Count - 1
        csv = csv & IIf(i > 0, ",", "") & """" & Replace(rs.Fields(i).Name, """", """""") & """"
    Next
    csv = csv & vbCrLf
    Do While Not rs.EOF
        For i = 0 To rs.Fields.Count - 1
            v = Nz(rs.Fields(i).Value, "")
            csv = csv & IIf(i > 0, ",", "") & """" & Replace(v, """", """""") & """"
        Next
        csv = csv & vbCrLf
        rs.MoveNext
    Loop
    rs.Close
    f = CurrentProject.path & "\ThongKe_" & Nz(Me!cboLoaiBC, "BC") & "_" & Format(Now(), "yyyymmdd_hhnnss") & ".csv"
    GhiFileUTF8 f, ChrW(&HFEFF) & csv
    MsgW "Đã xuất báo cáo thống kê ra tệp CSV (hỗ trợ mở trực tiếp bằng Microsoft Excel):" & vbCrLf & f, vbInformation
    Exit Sub
EH:
    MsgW "Lỗi khi xuất CSV: " & Err.Description, vbExclamation
End Sub
'''
    fb.finish(code)
