# -*- coding: utf-8 -*-
"""Cac form Phan he 1.2 Diem den dich vu, 1.3 Khach hang & Nang hang TV, 1.4 Quan ly 7 bang danh muc (11 bang ERD)."""
from common import (
    C_PRIMARY, C_PRIMARY2, C_ACCENT, C_GREEN, C_RED, C_GRAY,
    C_BG, C_WHITE, C_TEXT, C_BORDER, C_LIGHT,
)
from ui_helpers import FormBuilder


# ==============================================================================
# 1.2.1 - 1.2.3  QUAN LY DIEM DEN DICH VU
# ==============================================================================
def build_frmDiemDen(a):
    fb = FormBuilder(a, "frmDiemDen", "Quản lý Điểm đến dịch vụ", 25.4, 13.6,
                     record_source="DiemDenDichVu")
    fb.header("QUẢN LÝ ĐIỂM ĐẾN DỊCH VỤ (Thêm • Hiệu chỉnh • Xóa)",
              "Quản lý thông tin thuộc tính, giá vé tham quan (R14), khung giờ mở/đóng cửa (R3) và tọa độ WKT POINT (R9)")

    # Ben trai: Tim kiem + Danh sach
    fb.card(0.35, 1.75, 11.4, 11.5, "Danh sách điểm đến dịch vụ")
    fb.textbox("txtTim", 0.65, 2.58, 4.4, label="Tìm:", lw=0.9)
    fb.combo("cboLocLoai", 5.2, 2.58, 3.25,
             row_source="SELECT MaLoaiDDDV, TenLoaiDDDV FROM LoaiDDDV ORDER BY TenLoaiDDDV",
             col_count=2, widths_cm=[0, 3.0], limit_to_list=True)
    fb.combo("cboLocXP", 8.6, 2.58, 2.85,
             row_source="SELECT MaXP, TenXP FROM XaPhuong ORDER BY TenXP",
             col_count=2, widths_cm=[0, 2.6], limit_to_list=True)

    fb.listbox("lstDS", 0.65, 3.45, 10.8, 8.6,
               row_source="SELECT d.MaDDDV AS [Mã], d.TenDDDV AS [Tên điểm đến], l.TenLoaiDDDV AS [Loại hình], x.TenXP AS [Phường/Xã], Format(Nz(d.GiaVe,0),'#,##0') & ' đ' AS [Giá vé] FROM (DiemDenDichVu d INNER JOIN LoaiDDDV l ON d.MaLoaiDDDV=l.MaLoaiDDDV) INNER JOIN XaPhuong x ON d.MaXP=x.MaXP ORDER BY d.MaDDDV",
               col_count=5, widths_cm=[1.15, 3.85, 2.2, 1.8, 1.6])
    fb.button("cmdXoaLoc", 0.65, 12.22, 2.6, 0.76, "Xóa bộ lọc", bg=C_GRAY)
    fb.button("cmdBanDoAll", 3.45, 12.22, 3.95, 0.76, "Bản đồ GIS danh sách", bg=C_GREEN)
    fb.button("cmdMoTraCuu", 7.6, 12.22, 3.85, 0.76, "Quá trình hoạt động", bg=C_PRIMARY2)

    # Ben phai: Chi tiet diem den
    fb.card(12.0, 1.75, 13.05, 9.35, "Thông tin chi tiết, Giá vé (R14) & Lớp không gian POINT WKT")
    fb.textbox("MaDDDV", 12.35, 2.68, 4.75, source="MaDDDV", label="Mã điểm (*):", lw=2.35)
    fb.textbox("GiaVe", 17.25, 2.68, 4.25, source="GiaVe", label="Giá vé (đ *):", lw=1.95, fmt="#,##0", default="0")
    fb.textbox("txtThoiLuong", 21.65, 2.68, 3.05, label="TL:", lw=0.75, locked=True)

    fb.textbox("TenDDDV", 12.35, 3.60, 12.35, source="TenDDDV", label="Tên điểm đến (*):", lw=2.85)

    fb.combo("MaLoaiDDDV", 12.35, 4.52, 12.35, source="MaLoaiDDDV",
             row_source="SELECT MaLoaiDDDV, TenLoaiDDDV, ThoiLuongThamQuan FROM LoaiDDDV ORDER BY TenLoaiDDDV",
             col_count=3, widths_cm=[1.3, 5.2, 1.6], limit_to_list=True, label="Loại điểm đến (*):", lw=2.85)

    fb.combo("MaXP", 12.35, 5.44, 12.35, source="MaXP",
             row_source="SELECT MaXP, TenXP FROM XaPhuong ORDER BY TenXP",
             col_count=2, widths_cm=[1.5, 5.0], limit_to_list=True, label="Xã / Phường (*):", lw=2.85)

    fb.textbox("GioMo", 12.35, 6.36, 4.65, source="GioMo", label="Giờ mở (*):", lw=2.35, fmt="Short Time")
    fb.textbox("GioDong", 17.15, 6.36, 4.25, source="GioDong", label="Đóng (*):", lw=1.75, fmt="Short Time")
    fb.textbox("txtSoGioMoCua", 21.55, 6.36, 3.15, label="Mở:", lw=0.85, locked=True)

    fb.textbox("txtViDo", 12.35, 7.28, 5.0, label="Vĩ độ (Lat):", lw=2.85)
    fb.textbox("txtKinhDo", 17.55, 7.28, 4.5, label="Kinh độ:", lw=1.85)
    fb.button("cmdTamXP", 22.25, 7.26, 2.45, 0.72, "Tâm Xã/P", bg=C_GRAY, size=8)

    fb.textbox("ShapeDDDV", 12.35, 8.20, 12.35, source="ShapeDDDV", label="ShapeDDDV (WKT *):", lw=2.85)
    fb.button("cmdGoogleMap", 12.35, 9.20, 6.1, 0.82, "Xem vị trí trên Google Maps", bg=C_PRIMARY2)
    fb.button("cmdTuDongXP", 18.65, 9.20, 6.05, 0.82, "Tự xác định Xã/Phường (PIP)", bg=C_GREEN)

    # Thanh cong cu CRUD
    fb.card(12.0, 11.3, 13.05, 1.95)
    fb.button("cmdThem", 12.35, 11.82, 3.8, 0.92, "+ Thêm điểm đến", bg=C_GREEN, size=10)
    fb.button("cmdLuu", 16.45, 11.82, 3.9, 0.92, "✓ Lưu thay đổi", bg=C_PRIMARY, size=10)
    fb.button("cmdXoa", 20.65, 11.82, 4.05, 0.92, "✕ Xóa điểm đến", bg=C_RED, size=10)

    code = r'''
Private Function DieuKienLoc() As String
    Dim dk As String, kw As String, ml As String, xp As String
    kw = Trim$(Nz(Me!txtTim, ""))
    ml = Trim$(Nz(Me!cboLocLoai, ""))
    xp = Trim$(Nz(Me!cboLocXP, ""))
    If kw <> "" Then dk = "(d.MaDDDV Like '*" & Replace(kw, "'", "''") & "*' Or d.TenDDDV Like '*" & Replace(kw, "'", "''") & "*')"
    If ml <> "" Then dk = IIf(dk = "", "", dk & " AND ") & "d.MaLoaiDDDV=" & SQ(ml)
    If xp <> "" Then dk = IIf(dk = "", "", dk & " AND ") & "d.MaXP=" & SQ(xp)
    DieuKienLoc = dk
End Function

Private Sub LamMoiDS()
    Dim sql As String, dk As String
    dk = DieuKienLoc()
    sql = "SELECT d.MaDDDV AS [Mã], d.TenDDDV AS [Tên điểm đến], l.TenLoaiDDDV AS [Loại hình], x.TenXP AS [Phường/Xã], Format(Nz(d.GiaVe,0),'#,##0') & ' đ' AS [Giá vé] FROM (DiemDenDichVu d INNER JOIN LoaiDDDV l ON d.MaLoaiDDDV=l.MaLoaiDDDV) INNER JOIN XaPhuong x ON d.MaXP=x.MaXP"
    If dk <> "" Then sql = sql & " WHERE " & dk
    sql = sql & " ORDER BY d.MaDDDV"
    Me!lstDS.RowSource = sql
End Sub

Private Sub CapNhatThoiLuong()
    Dim tl As Variant
    If IsNull(Me!MaLoaiDDDV) Or Nz(Me!MaLoaiDDDV, "") = "" Then
        Me!txtThoiLuong = ""
    Else
        tl = DLookup("ThoiLuongThamQuan", "LoaiDDDV", "MaLoaiDDDV=" & SQ(Me!MaLoaiDDDV))
        Me!txtThoiLuong = Nz(tl, 0) & " p"
    End If
End Sub

Private Sub CapNhatSoGioMoCua()
    If IsDate(Me!GioMo) And IsDate(Me!GioDong) Then
        If Me!GioDong > Me!GioMo Then
            Me!txtSoGioMoCua = Format(Round(DateDiff("n", Me!GioMo, Me!GioDong) / 60, 2), "0.##") & " g"
            Exit Sub
        End If
    End If
    Me!txtSoGioMoCua = ""
End Sub

Private Sub DongBoToaDoTuShape()
    Dim shp As String
    shp = Trim$(Nz(Me!ShapeDDDV, ""))
    If shp <> "" And KiemTraToaDoPointWKT(shp) Then
        Me!txtViDo = GetPointLat(shp)
        Me!txtKinhDo = GetPointLon(shp)
    Else
        Me!txtViDo = Null
        Me!txtKinhDo = Null
    End If
End Sub

Private Sub CapNhatShapeTuToaDo()
    If IsNumeric(Me!txtViDo) And IsNumeric(Me!txtKinhDo) Then
        Me!ShapeDDDV = MakePointWkt(CDbl(Me!txtViDo), CDbl(Me!txtKinhDo))
    End If
End Sub

Private Sub Form_Load()
    LamMoiDS
    CapNhatThoiLuong
    CapNhatSoGioMoCua
    DongBoToaDoTuShape
End Sub

Private Sub Form_Current()
    On Error Resume Next
    Me!MaDDDV.Locked = Not Me.NewRecord
    CapNhatThoiLuong
    CapNhatSoGioMoCua
    DongBoToaDoTuShape
    If Not Me.NewRecord Then Me!lstDS = Me!MaDDDV
End Sub

Private Sub lstDS_AfterUpdate()
    CRUD_TimBanGhi Me, "MaDDDV", Me!lstDS
End Sub

Private Sub txtTim_AfterUpdate(): LamMoiDS: End Sub
Private Sub cboLocLoai_AfterUpdate(): LamMoiDS: End Sub
Private Sub cboLocXP_AfterUpdate(): LamMoiDS: End Sub

Private Sub cmdXoaLoc_Click()
    Me!txtTim = Null
    Me!cboLocLoai = Null
    Me!cboLocXP = Null
    LamMoiDS
End Sub

Private Sub MaLoaiDDDV_AfterUpdate(): CapNhatThoiLuong: End Sub
Private Sub GioMo_AfterUpdate(): CapNhatSoGioMoCua: End Sub
Private Sub GioDong_AfterUpdate(): CapNhatSoGioMoCua: End Sub
Private Sub txtViDo_AfterUpdate(): CapNhatShapeTuToaDo: End Sub
Private Sub txtKinhDo_AfterUpdate(): CapNhatShapeTuToaDo: End Sub
Private Sub ShapeDDDV_AfterUpdate(): DongBoToaDoTuShape: End Sub

Private Sub cmdTamXP_Click()
    Dim shpXP As Variant
    If IsNull(Me!MaXP) Or Nz(Me!MaXP, "") = "" Then
        MsgW "Vui lòng chọn Xã / Phường trước.", vbExclamation
        Exit Sub
    End If
    shpXP = DLookup("ShapeXP", "XaPhuong", "MaXP=" & SQ(Me!MaXP))
    Me!txtViDo = GetPolygonCentroidLat(shpXP)
    Me!txtKinhDo = GetPolygonCentroidLon(shpXP)
    CapNhatShapeTuToaDo
End Sub

Private Sub cmdTuDongXP_Click()
    Dim xpHit As String
    If Not KiemTraToaDoPointWKT(Me!ShapeDDDV) Then
        MsgW "R9: Vui lòng nhập tọa độ hợp lệ trong TP. Nha Trang trước!", vbExclamation
        Exit Sub
    End If
    xpHit = TimXaPhuongTheoToaDo(GetPointLat(Me!ShapeDDDV), GetPointLon(Me!ShapeDDDV))
    If xpHit <> "" Then
        Me!MaXP = xpHit
        MsgW "Tọa độ nằm trong Xã/Phường: " & xpHit & " - " & Nz(DLookup("TenXP", "XaPhuong", "MaXP=" & SQ(xpHit)), ""), vbInformation
    Else
        MsgW "Tọa độ nằm ngoài ranh giới 11 đa giác Xã/Phường TP. Nha Trang.", vbExclamation
    End If
End Sub

Private Sub cmdThem_Click()
    CRUD_Them Me, "DiemDenDichVu", "MaDDDV", "DD", 2, "TenDDDV"
    Me!GioMo = TimeSerial(7, 0, 0)
    Me!GioDong = TimeSerial(18, 0, 0)
    Me!GiaVe = 0
    Me!txtViDo = START_LAT
    Me!txtKinhDo = START_LNG
    CapNhatSoGioMoCua
    CapNhatShapeTuToaDo
End Sub

Private Sub cmdLuu_Click()
    If Trim$(Nz(Me!MaDDDV, "")) = "" Or Trim$(Nz(Me!TenDDDV, "")) = "" Or IsNull(Me!MaLoaiDDDV) Or IsNull(Me!MaXP) Then
        MsgW "Vui lòng nhập đầy đủ Mã, Tên điểm đến, Loại hình và Xã/Phường.", vbExclamation
        Exit Sub
    End If
    If IsNull(Me!GiaVe) Or CCur(Nz(Me!GiaVe, -1)) < 0 Then
        MsgW "R14: Giá vé tham quan của điểm đến phải lớn hơn hoặc bằng 0!", vbExclamation
        Me!GiaVe.SetFocus
        Exit Sub
    End If
    If Not IsNull(Me!GioMo) Or Not IsNull(Me!GioDong) Then
        If IsNull(Me!GioMo) Or IsNull(Me!GioDong) Or Me!GioDong <= Me!GioMo Then
            MsgW "R3: Giờ đóng cửa phải lớn hơn giờ mở cửa!", vbExclamation
            Exit Sub
        End If
    End If
    If Trim$(Nz(Me!ShapeDDDV, "")) = "" Then CapNhatShapeTuToaDo
    If Not KiemTraToaDoPointWKT(Me!ShapeDDDV) Then
        MsgW "R9: ShapeDDDV phải đúng dạng POINT(KinhDo ViDo) trong TP. Nha Trang [108.8..109.6 ; 11.5..12.6]!", vbExclamation
        Exit Sub
    End If
    If CRUD_Save(Me) Then
        LamMoiDS
        CapNhatSoGioMoCua
        MsgW "Đã lưu điểm đến [" & Me!MaDDDV & " - " & Me!TenDDDV & "].", vbInformation
    End If
End Sub

Private Sub cmdXoa_Click()
    If CRUD_Xoa(Me, "DiemDenDichVu", "MaDDDV") Then LamMoiDS
End Sub

Private Sub cmdGoogleMap_Click()
    If KiemTraToaDoPointWKT(Me!ShapeDDDV) Then
        MoGoogleMaps GetPointLat(Me!ShapeDDDV), GetPointLon(Me!ShapeDDDV)
    Else
        MsgW "Chưa có tọa độ WKT hợp lệ.", vbExclamation
    End If
End Sub

Private Sub cmdBanDoAll_Click(): MoForm "frmBanDo", , "DD_ALL": End Sub
Private Sub cmdMoTraCuu_Click(): MoForm "frmTraCuuDiemDen", , Nz(Me!MaDDDV, ""): End Sub
'''
    fb.finish(code)


# ==============================================================================
# 1.2.4 - 1.2.5  TIM KIEM & TRA CUU DIEM DEN + QUA TRINH HOAT DONG
# ==============================================================================
def build_frmTraCuuDiemDen(a):
    fb = FormBuilder(a, "frmTraCuuDiemDen", "Tìm kiếm & Tra cứu điểm đến dịch vụ", 25.4, 14.0,
                     allow_add=False, allow_del=False)
    fb.header("TÌM KIẾM ĐIỂM ĐẾN & TRA CỨU QUÁ TRÌNH HOẠT ĐỘNG",
              "Tra cứu đa tiêu chí theo khu vực Xã/Phường, loại hình, khung giờ mở cửa và lịch sử phục vụ")

    fb.card(0.35, 1.72, 24.7, 1.9, "Bộ lọc tìm kiếm thông minh")
    fb.textbox("txtTuKhoa", 0.65, 2.58, 6.2, label="Từ khóa:", lw=1.55)
    fb.combo("cboLoai", 7.05, 2.58, 5.5,
             row_source="SELECT MaLoaiDDDV, TenLoaiDDDV FROM LoaiDDDV ORDER BY TenLoaiDDDV",
             col_count=2, widths_cm=[0, 3.8], limit_to_list=True, label="Loại hình:", lw=1.65)
    fb.combo("cboXP", 12.75, 2.58, 5.0,
             row_source="SELECT MaXP, TenXP FROM XaPhuong ORDER BY TenXP",
             col_count=2, widths_cm=[0, 3.2], limit_to_list=True, label="Xã/Phường:", lw=1.8)
    fb.textbox("txtGio", 17.95, 2.58, 4.1, label="Mở lúc:", lw=1.45, fmt="Short Time")
    fb.button("cmdTim", 22.25, 2.54, 1.3, 0.76, "Tìm", bg=C_PRIMARY)
    fb.button("cmdMacDinh", 23.65, 2.54, 1.15, 0.76, "Xóa", bg=C_GRAY)

    fb.card(0.35, 3.82, 13.1, 9.85, "Kết quả điểm đến phù hợp")
    fb.listbox("lstKetQua", 0.65, 4.65, 12.5, 7.85,
               row_source="SELECT d.MaDDDV AS [Mã], d.TenDDDV AS [Tên điểm đến], l.TenLoaiDDDV AS [Loại hình], x.TenXP AS [Xã/Phường], Format(d.GioMo,'hh:nn') & '-' & Format(d.GioDong,'hh:nn') AS [Khung giờ], l.ThoiLuongThamQuan & ' p' AS [Thời lượng] FROM (DiemDenDichVu d INNER JOIN LoaiDDDV l ON d.MaLoaiDDDV=l.MaLoaiDDDV) INNER JOIN XaPhuong x ON d.MaXP=x.MaXP ORDER BY d.MaDDDV",
               col_count=6, widths_cm=[1.15, 3.85, 2.55, 1.85, 1.65, 1.25])
    fb.label(0.65, 12.68, 5.2, 0.65, "Tổng: 0 điểm đến", size=9, bold=True, color=C_PRIMARY, name="lblDem")
    fb.button("cmdBanDo", 5.95, 12.62, 3.5, 0.78, "Bản đồ GIS kết quả", bg=C_GREEN)
    fb.button("cmdThemVaoLT", 9.6, 12.62, 3.55, 0.78, "+ Đưa vào Lịch trình", bg=C_ACCENT)

    fb.card(13.7, 3.82, 11.35, 9.85, "Chi tiết điểm đến & Quá trình hoạt động")
    fb.textbox("txtThongTin", 14.0, 4.65, 10.75, 2.55, lw=0, locked=True, scroll=True, bg=C_LIGHT)
    fb.label(14.0, 7.35, 10.75, 0.5, "Lịch sử phục vụ trong các lịch trình (Nháy đúp để mở lịch trình):", size=9, bold=True, color=C_PRIMARY, name="lblThongKeQT")
    fb.listbox("lstQuaTrinh", 14.0, 7.9, 10.75, 4.6,
               row_source="SELECT c.MaLT AS [Mã LT], k.HoKH & ' ' & k.TenKH AS [Khách hàng], Format(c.NgayThamQuan,'dd/mm/yyyy') AS [Ngày đi], Format(c.GioDen,'hh:nn') & '-' & Format(DateAdd('n',Nz(l.ThoiLuongThamQuan,60),c.GioDen),'hh:nn') AS [Khung giờ], IIf(c.GioDen Is Null,'Chờ tối ưu',IIf(c.NgayThamQuan<Date(),'Đã tham quan','Chưa đi')) AS [Trạng thái] FROM (((ChiTietLichTrinh c INNER JOIN LichTrinh lt ON c.MaLT=lt.MaLT) INNER JOIN KhachHang k ON lt.MaKH=k.MaKH) INNER JOIN DiemDenDichVu d ON c.MaDDDV=d.MaDDDV) INNER JOIN LoaiDDDV l ON d.MaLoaiDDDV=l.MaLoaiDDDV WHERE 1=0",
               col_count=5, widths_cm=[1.45, 3.1, 1.95, 1.85, 2.1])
    fb.button("cmdMoGMap", 14.0, 12.62, 4.8, 0.78, "Mở vị trí Google Maps", bg=C_PRIMARY2)
    fb.button("cmdSuaDiem", 19.05, 12.62, 5.7, 0.78, "Mở form Quản lý điểm đến này", bg=C_PRIMARY)

    code = r'''
Private mLat As Variant, mLng As Variant

Private Function TaoDieuKien() As String
    Dim dk As String, kw As String
    kw = Trim$(Nz(Me!txtTuKhoa, ""))
    If kw <> "" Then dk = "(d.MaDDDV Like '*" & Replace(kw, "'", "''") & "*' Or d.TenDDDV Like '*" & Replace(kw, "'", "''") & "*')"
    If Trim$(Nz(Me!cboLoai, "")) <> "" Then dk = IIf(dk = "", "", dk & " AND ") & "d.MaLoaiDDDV=" & SQ(Me!cboLoai)
    If Trim$(Nz(Me!cboXP, "")) <> "" Then dk = IIf(dk = "", "", dk & " AND ") & "d.MaXP=" & SQ(Me!cboXP)
    If Not IsNull(Me!txtGio) And Trim$(Nz(Me!txtGio, "")) <> "" Then
        If IsDate(Me!txtGio) Then
            Dim g As String
            g = "#" & Format(CDate(Me!txtGio), "hh:nn:ss") & "#"
            dk = IIf(dk = "", "", dk & " AND ") & "(d.GioMo<=" & g & " AND d.GioDong>=" & g & ")"
        End If
    End If
    TaoDieuKien = dk
End Function

Public Sub ThucHienTim()
    Dim sql As String, dk As String
    dk = TaoDieuKien()
    sql = "SELECT d.MaDDDV AS [Mã], d.TenDDDV AS [Tên điểm đến], l.TenLoaiDDDV AS [Loại hình], x.TenXP AS [Xã/Phường], Format(d.GioMo,'hh:nn') & '-' & Format(d.GioDong,'hh:nn') AS [Khung giờ], l.ThoiLuongThamQuan & ' p' AS [Thời lượng] " & _
          "FROM (DiemDenDichVu d INNER JOIN LoaiDDDV l ON d.MaLoaiDDDV=l.MaLoaiDDDV) INNER JOIN XaPhuong x ON d.MaXP=x.MaXP"
    If dk <> "" Then sql = sql & " WHERE " & dk
    sql = sql & " ORDER BY d.MaDDDV"
    Me!lstKetQua.RowSource = sql
    Me!lblDem.Caption = "Tìm thấy: " & IIf(Me!lstKetQua.ListCount > 0, Me!lstKetQua.ListCount - 1, 0) & " điểm đến"
    If Me!lstKetQua.ListCount > 1 Then
        Me!lstKetQua = Me!lstKetQua.ItemData(1)
        HienThiChiTiet Nz(Me!lstKetQua, "")
    Else
        Me!txtThongTin = "Không có điểm đến phù hợp bộ lọc."
        Me!lstQuaTrinh.RowSource = ""
    End If
End Sub

Public Sub HienThiChiTiet(ByVal ma As String)
    Dim rs As DAO.Recordset, s As String, tong As Long, daDi As Long, chuaDi As Long, choOpt As Long
    If ma = "" Then Exit Sub
    Set rs = CurrentDb.OpenRecordset("SELECT * FROM qryDiemDenChiTiet WHERE MaDDDV=" & SQ(ma), dbOpenSnapshot)
    If Not rs.EOF Then
        mLat = rs!ViDo: mLng = rs!KinhDo
        s = "[" & rs!MaDDDV & "] " & rs!TenDDDV & vbCrLf & _
            "• Loại hình: " & rs!TenLoaiDDDV & " | Thời lượng: " & rs!ThoiLuongThamQuan & " phút | Giá vé: " & FmtTien(rs!GiaVe) & vbCrLf & _
            "• Khu vực: Phường/Xã " & rs!TenXP & " (" & rs!MaXP & ")" & vbCrLf & _
            "• Giờ mở cửa: " & Format(rs!GioMo, "hh:nn") & " - " & Format(rs!GioDong, "hh:nn") & " (" & Format(Nz(rs!SoGioMoCua, 0), "0.##") & " giờ)" & vbCrLf & _
            "• Tọa độ WKT (R9): " & Nz(rs!ShapeDDDV, "") & "  (Lat=" & Format(mLat, "0.0000") & ", Lon=" & Format(mLng, "0.0000") & ")"
        Me!txtThongTin = s
    End If
    rs.Close

    tong = DCount("*", "ChiTietLichTrinh", "MaDDDV=" & SQ(ma))
    daDi = DCount("*", "qryChiTietLichTrinhFull", "MaDDDV=" & SQ(ma) & " AND TrangThai='Đã tham quan'")
    chuaDi = DCount("*", "qryChiTietLichTrinhFull", "MaDDDV=" & SQ(ma) & " AND TrangThai='Chưa đi'")
    choOpt = DCount("*", "qryChiTietLichTrinhFull", "MaDDDV=" & SQ(ma) & " AND TrangThai='Chờ tối ưu'")
    Me!lblThongKeQT.Caption = "Quá trình hoạt động: " & tong & " lượt chọn (" & daDi & " đã đi, " & chuaDi & " chưa đi, " & choOpt & " chờ tối ưu)"

    Dim dkKH As String
    If IsKH() And CurMaKH() <> "" Then dkKH = " AND lt.MaKH=" & SQ(CurMaKH())
    Me!lstQuaTrinh.RowSource = "SELECT c.MaLT AS [Mã LT], k.HoKH & ' ' & k.TenKH AS [Khách hàng], Format(c.NgayThamQuan,'dd/mm/yyyy') AS [Ngày đi], Format(c.GioDen,'hh:nn') & '-' & Format(DateAdd('n',Nz(l.ThoiLuongThamQuan,60),c.GioDen),'hh:nn') AS [Khung giờ], IIf(c.GioDen Is Null,'Chờ tối ưu',IIf(c.NgayThamQuan<Date(),'Đã tham quan','Chưa đi')) AS [Trạng thái] " & _
        "FROM (((ChiTietLichTrinh c INNER JOIN LichTrinh lt ON c.MaLT=lt.MaLT) INNER JOIN KhachHang k ON lt.MaKH=k.MaKH) INNER JOIN DiemDenDichVu d ON c.MaDDDV=d.MaDDDV) INNER JOIN LoaiDDDV l ON d.MaLoaiDDDV=l.MaLoaiDDDV WHERE c.MaDDDV=" & SQ(ma) & dkKH & " ORDER BY c.NgayThamQuan DESC"
End Sub

Private Sub Form_Load()
    Me!cmdSuaDiem.Enabled = (IsAdmin() Or IsNV())
    Me!cmdThemVaoLT.Enabled = Not IsGuest()
    If IsGuest() Then
        Me!lblThongKeQT.Visible = False
        Me!lstQuaTrinh.Visible = False
    End If
    ThucHienTim
    If Nz(Me.OpenArgs, "") <> "" Then
        Me!lstKetQua = CStr(Me.OpenArgs)
        HienThiChiTiet CStr(Me.OpenArgs)
    End If
End Sub

Private Sub lstKetQua_AfterUpdate(): HienThiChiTiet Nz(Me!lstKetQua, ""): End Sub
Private Sub cmdTim_Click(): ThucHienTim: End Sub
Private Sub txtTuKhoa_AfterUpdate(): ThucHienTim: End Sub
Private Sub cboLoai_AfterUpdate(): ThucHienTim: End Sub
Private Sub cboXP_AfterUpdate(): ThucHienTim: End Sub

Private Sub cmdMacDinh_Click()
    Me!txtTuKhoa = Null: Me!cboLoai = Null: Me!cboXP = Null: Me!txtGio = Null
    ThucHienTim
End Sub

Private Sub cmdBanDo_Click(): MoForm "frmBanDo", , "DD_ALL": End Sub
Private Sub cmdMoGMap_Click(): MoGoogleMaps mLat, mLng: End Sub

Private Sub cmdSuaDiem_Click()
    If IsNull(Me!lstKetQua) Then Exit Sub
    MoForm "frmDiemDen", "MaDDDV=" & SQ(Me!lstKetQua)
End Sub

Private Sub lstQuaTrinh_DblClick(Cancel As Integer)
    If IsGuest() Or IsNull(Me!lstQuaTrinh) Then Exit Sub
    MoForm "frmLichTrinh", "MaLT=" & SQ(Me!lstQuaTrinh)
End Sub

Private Sub cmdThemVaoLT_Click()
    Dim maDD As String, maLT As String
    If IsNull(Me!lstKetQua) Then
        MsgW "Vui lòng chọn một điểm đến trước.", vbExclamation
        Exit Sub
    End If
    maDD = Me!lstKetQua
    If CurrentProject.AllForms("frmLichTrinh").IsLoaded Then
        maLT = Nz(Forms("frmLichTrinh")!MaLT, "")
    End If
    If maLT = "" Then
        If IsKH() And CurMaKH() <> "" Then
            maLT = Nz(DMax("MaLT", "LichTrinh", "MaKH=" & SQ(CurMaKH())), "")
        Else
            maLT = Nz(DMax("MaLT", "LichTrinh"), "")
        End If
    End If
    If maLT = "" Then
        MsgW "Hãy mở form 'Lập & Tối ưu hóa lịch trình' và tạo một lịch trình trước.", vbInformation
        Exit Sub
    End If
    If DCount("*", "ChiTietLichTrinh", "MaLT=" & SQ(maLT) & " AND MaDDDV=" & SQ(maDD)) > 0 Then
        MsgW "Điểm đến [" & maDD & "] đã có trong lịch trình [" & maLT & "]!", vbExclamation
        Exit Sub
    End If
    CurrentDb.Execute "INSERT INTO ChiTietLichTrinh (MaDDDV, MaLT, SoLuongVeDDDV) VALUES (" & SQ(maDD) & "," & SQ(maLT) & ",1)", dbFailOnError
    If CurrentProject.AllForms("frmLichTrinh").IsLoaded Then Forms("frmLichTrinh").LamMoiChiTiet
    MsgW "Đã thêm điểm [" & maDD & "] vào lịch trình [" & maLT & "].", vbInformation
End Sub
'''
    fb.finish(code)


# ==============================================================================
# 1.3  QUAN LY KHACH HANG & NANG HANG THANH VIEN
# ==============================================================================
def build_frmKhachHang(a):
    fb = FormBuilder(a, "frmKhachHang", "Quản lý Khách hàng & Lịch sử hoạt động", 25.4, 14.0,
                     record_source="KhachHang")
    fb.header("QUẢN LÝ HỒ SƠ KHÁCH HÀNG & TRA CỨU QUÁ TRÌNH HOẠT ĐỘNG",
              "Quản lý thông tin du khách (R5, R6, R7), hạng thẻ thành viên và bản đồ ĐĐDV theo lịch trình khách hàng")

    fb.card(0.35, 1.75, 10.65, 11.9, "Tìm kiếm & Danh sách khách hàng")
    fb.textbox("txtTim", 0.65, 2.58, 4.4, label="Tìm:", lw=0.9)
    fb.combo("cboLocHang", 5.2, 2.58, 3.15,
             row_source="SELECT MaLoaiKH, TenLoaiKH FROM LoaiKH ORDER BY MaLoaiKH",
             col_count=2, widths_cm=[0, 2.8], limit_to_list=True)
    fb.button("cmdXoaLoc", 8.5, 2.56, 2.2, 0.72, "Tất cả", bg=C_GRAY)

    fb.listbox("lstDS", 0.65, 3.45, 10.05, 9.85,
               row_source="SELECT k.MaKH AS [Mã KH], k.HoKH & ' ' & k.TenKH AS [Họ và tên], k.GioiTinh AS [GT], l.TenLoaiKH AS [Hạng TV], k.SDT AS [Điện thoại] FROM KhachHang k INNER JOIN LoaiKH l ON k.MaLoaiKH=l.MaLoaiKH ORDER BY k.MaKH",
               col_count=5, widths_cm=[1.35, 3.3, 1.15, 2.15, 2.0])

    fb.card(11.25, 1.75, 13.8, 6.2, "Thông tin hồ sơ khách hàng (9 thuộc tính ERD)")
    fb.textbox("MaKH", 11.6, 2.6, 5.8, source="MaKH", label="Mã KH (*):", lw=2.35)
    fb.combo("MaLoaiKH", 17.7, 2.6, 7.0, source="MaLoaiKH",
             row_source="SELECT MaLoaiKH, TenLoaiKH FROM LoaiKH ORDER BY MaLoaiKH",
             col_count=2, widths_cm=[1.4, 3.8], limit_to_list=True, label="Hạng TV (*):", lw=2.25)

    fb.textbox("HoKH", 11.6, 3.45, 6.7, source="HoKH", label="Họ & đệm (*):", lw=2.35)
    fb.textbox("TenKH", 18.55, 3.45, 6.15, source="TenKH", label="Tên (*):", lw=1.7)

    fb.combo("GioiTinh", 11.6, 4.3, 5.8, source="GioiTinh", row_type="Value List",
             row_source='"Nam";"Nữ";"Khác"', col_count=1, widths_cm=[2.6],
             label="Giới tính:", lw=2.35)
    fb.textbox("NgaySinh", 17.7, 4.3, 7.0, source="NgaySinh", label="Ngày sinh:", lw=2.25, fmt="dd/mm/yyyy")

    fb.textbox("SDT", 11.6, 5.15, 5.8, source="SDT", label="Điện thoại (*):", lw=2.35)
    fb.textbox("Gmail", 17.7, 5.15, 7.0, source="Gmail", label="Gmail (*):", lw=2.25)

    fb.textbox("DiaChi", 11.6, 6.0, 13.1, source="DiaChi", label="Địa chỉ:", lw=2.35)

    fb.button("cmdThem", 11.5, 6.96, 1.95, 0.74, "+ Thêm KH", bg=C_GREEN, size=8)
    fb.button("cmdLuu", 13.55, 6.96, 1.7, 0.74, "✓ Lưu", bg=C_PRIMARY, size=8)
    fb.button("cmdXoa", 15.35, 6.96, 1.65, 0.74, "✕ Xóa", bg=C_RED, size=8)
    fb.button("cmdGiaHan", 17.1, 6.96, 2.55, 0.74, "Đổi hạng TV", bg=C_ACCENT, size=8)
    fb.button("cmdLapLT", 19.75, 6.96, 2.45, 0.74, "+ Lập lịch trình", bg=C_PRIMARY2, size=8)
    fb.button("cmdBanDoKH", 22.3, 6.96, 2.45, 0.74, "Bản đồ ĐĐDV", bg=C_GREEN, size=8)

    fb.card(11.25, 8.15, 13.8, 5.5, "Quá trình hoạt động: Lịch trình chuyến đi & Tổng hợp thành viên")
    fb.listbox("lstLichTrinh", 11.55, 8.95, 8.2, 4.4,
               row_source="SELECT lt.MaLT AS [Mã LT], Format(lt.NgayBD,'dd/mm/yy') & '-' & Format(lt.NgayKT,'dd/mm/yy') AS [Thời gian], Format(Nz(lt.QuangDuong,0),'0.0') & ' km' AS [Quãng đường], nv.HoNV & ' ' & nv.TenNV AS [NV phụ trách] FROM LichTrinh lt INNER JOIN NhanVien nv ON lt.MaNV=nv.MaNV WHERE 1=0",
               col_count=4, widths_cm=[1.45, 2.55, 1.65, 2.35])
    fb.textbox("txtThongTinTV", 19.95, 8.95, 4.8, 4.4, lw=0, locked=True, scroll=True, bg=C_LIGHT)

    code = r'''
Private Sub LamMoiDS()
    Dim sql As String, dk As String, kw As String, mh As String
    kw = Trim$(Nz(Me!txtTim, ""))
    mh = Trim$(Nz(Me!cboLocHang, ""))
    If IsKH() And CurMaKH() <> "" Then
        dk = "k.MaKH=" & SQ(CurMaKH())
    Else
        If kw <> "" Then dk = "(k.MaKH Like '*" & Replace(kw, "'", "''") & "*' Or (k.HoKH & ' ' & k.TenKH) Like '*" & Replace(kw, "'", "''") & "*' Or Nz(k.SDT,'') Like '*" & Replace(kw, "'", "''") & "*' Or Nz(k.Gmail,'') Like '*" & Replace(kw, "'", "''") & "*')"
        If mh <> "" Then dk = IIf(dk = "", "", dk & " AND ") & "k.MaLoaiKH=" & SQ(mh)
    End If
    sql = "SELECT k.MaKH AS [Mã KH], k.HoKH & ' ' & k.TenKH AS [Họ và tên], k.GioiTinh AS [GT], l.TenLoaiKH AS [Hạng TV], k.SDT AS [Điện thoại] FROM KhachHang k INNER JOIN LoaiKH l ON k.MaLoaiKH=l.MaLoaiKH"
    If dk <> "" Then sql = sql & " WHERE " & dk
    sql = sql & " ORDER BY k.MaKH"
    Me!lstDS.RowSource = sql
End Sub

Public Sub NapQuaTrinh()
    Dim m As String, rs As DAO.Recordset, soLT As Long, tongKm As Double, tongVe As Currency
    m = Nz(Me!MaKH, "")
    If Me.NewRecord Or m = "" Then
        Me!lstLichTrinh.RowSource = ""
        Me!txtThongTinTV = ""
        Exit Sub
    End If
    Me!lstLichTrinh.RowSource = "SELECT lt.MaLT AS [Mã LT], Format(lt.NgayBD,'dd/mm/yy') & '-' & Format(lt.NgayKT,'dd/mm/yy') AS [Thời gian], Format(Nz(lt.QuangDuong,0),'0.0') & ' km' AS [Quãng đường], nv.HoNV & ' ' & nv.TenNV AS [NV phụ trách] FROM LichTrinh lt INNER JOIN NhanVien nv ON lt.MaNV=nv.MaNV WHERE lt.MaKH=" & SQ(m) & " ORDER BY lt.NgayBD DESC"
    soLT = DCount("*", "LichTrinh", "MaKH=" & SQ(m))
    tongKm = Nz(DSum("Nz(QuangDuong,0)", "LichTrinh", "MaKH=" & SQ(m)), 0)
    Set rs = CurrentDb.OpenRecordset( _
        "SELECT Sum(Nz(c.SoLuongVeDDDV,1)*Nz(d.GiaVe,0)) AS T FROM (ChiTietLichTrinh c INNER JOIN LichTrinh lt ON c.MaLT=lt.MaLT) INNER JOIN DiemDenDichVu d ON c.MaDDDV=d.MaDDDV WHERE lt.MaKH=" & SQ(m), dbOpenSnapshot)
    If Not rs.EOF Then tongVe = Nz(rs!T, 0)
    rs.Close

    Set rs = CurrentDb.OpenRecordset("SELECT k.* FROM qryKhachHangChiTiet k WHERE k.MaKH=" & SQ(m), dbOpenSnapshot)
    If Not rs.EOF Then
        Me!txtThongTinTV = "THẺ THÀNH VIÊN:" & vbCrLf & _
            "• Mã KH: " & rs!MaKH & " (" & Nz(rs!Tuoi, "-") & " tuổi)" & vbCrLf & _
            "• Hạng: " & rs!TenLoaiKH & vbCrLf & _
            "• Số lịch trình: " & soLT & " chuyến" & vbCrLf & _
            "• Tổng quãng đường: " & Format(tongKm, "0.00") & " km" & vbCrLf & _
            "• Dự toán vé tham quan: " & FmtTien(tongVe) & vbCrLf & _
            "• Đăng nhập nhanh: MaKH / SĐT / Gmail"
    End If
    rs.Close
End Sub

Private Sub Form_Load()
    If IsKH() And CurMaKH() <> "" Then
        Me.RecordSource = "SELECT * FROM KhachHang WHERE MaKH=" & SQ(CurMaKH())
        Me.AllowAdditions = False
        Me.AllowDeletions = False
        Me!cmdThem.Enabled = False
        Me!cmdXoa.Enabled = False
        Me!cmdGiaHan.Enabled = True
        Me!MaLoaiKH.Locked = True
    End If
    LamMoiDS
    NapQuaTrinh
End Sub

Private Sub Form_Current()
    On Error Resume Next
    Me!MaKH.Locked = Not Me.NewRecord
    If Not Me.NewRecord Then Me!lstDS = Me!MaKH
    NapQuaTrinh
End Sub

Private Sub lstDS_AfterUpdate(): CRUD_TimBanGhi Me, "MaKH", Me!lstDS: End Sub
Private Sub txtTim_AfterUpdate(): LamMoiDS: End Sub
Private Sub cboLocHang_AfterUpdate(): LamMoiDS: End Sub

Private Sub cmdXoaLoc_Click()
    Me!txtTim = Null
    Me!cboLocHang = Null
    LamMoiDS
End Sub

Private Sub cmdThem_Click()
    CRUD_Them Me, "KhachHang", "MaKH", "KH", 3, "HoKH"
    Me!MaLoaiKH = "TH"
    Me!GioiTinh = "Nam"
End Sub

Private Sub cmdLuu_Click()
    If Trim$(Nz(Me!MaKH, "")) = "" Or Trim$(Nz(Me!HoKH, "")) = "" Or Trim$(Nz(Me!TenKH, "")) = "" Then
        MsgW "Vui lòng nhập đầy đủ Mã KH, Họ và Tên khách hàng.", vbExclamation
        Exit Sub
    End If
    If Trim$(Nz(Me!Gmail, "")) <> "" Then
        If Not KiemTraGmailHopLe(Me!Gmail) Then
            MsgW "R7: Địa chỉ Gmail phải chứa ký tự '@'.", vbExclamation
            Exit Sub
        End If
    End If
    If Not IsNull(Me!NgaySinh) Then
        If Me!NgaySinh >= Date Then
            MsgW "R6: Ngày sinh của khách hàng phải nhỏ hơn ngày hiện tại!", vbExclamation
            Exit Sub
        End If
    End If
    If CRUD_Save(Me) Then
        LamMoiDS
        NapQuaTrinh
        MsgW "Đã lưu thông tin khách hàng [" & Me!MaKH & " - " & Me!HoKH & " " & Me!TenKH & "].", vbInformation
    End If
End Sub

Private Sub cmdXoa_Click()
    If CRUD_Xoa(Me, "KhachHang", "MaKH") Then LamMoiDS
End Sub

Private Sub cmdGiaHan_Click()
    If Me.NewRecord Or IsNull(Me!MaKH) Then Exit Sub
    If Not CRUD_Save(Me) Then Exit Sub
    MoForm "frmGiaHanTV", , Me!MaKH, True
    Me.Requery
    CRUD_TimBanGhi Me, "MaKH", Me!lstDS
    LamMoiDS
    NapQuaTrinh
End Sub

Private Sub cmdLapLT_Click()
    If Me.NewRecord Or IsNull(Me!MaKH) Then Exit Sub
    If Not CRUD_Save(Me) Then Exit Sub
    MoForm "frmLichTrinh", , "NEW:" & Me!MaKH
End Sub

Private Sub cmdBanDoKH_Click()
    If Me.NewRecord Or Trim$(Nz(Me!MaKH, "")) = "" Then
        MsgW "Vui lòng chọn hoặc lưu khách hàng trước khi mở bản đồ ĐĐDV!", vbExclamation
        Exit Sub
    End If
    MoForm "frmBanDo", , "KH:" & Me!MaKH
End Sub

Private Sub lstLichTrinh_DblClick(Cancel As Integer)
    If IsNull(Me!lstLichTrinh) Then Exit Sub
    MoForm "frmLichTrinh", "MaLT=" & SQ(Me!lstLichTrinh)
End Sub
'''
    fb.finish(code)


def build_frmGiaHanTV(a):
    fb = FormBuilder(a, "frmGiaHanTV", "Nâng hạng & Đổi gói thành viên", 13.6, 8.0,
                     popup=False, modal=False, allow_add=False, allow_del=False)
    fb.header("NÂNG HẠNG & ĐỔI GÓI THÀNH VIÊN", "Cập nhật hạng khách hàng (KhachHang.MaLoaiKH) theo danh mục LoaiKH")

    fb.card(0.4, 1.8, 12.8, 4.4, "Thông tin nâng hạng thành viên")
    fb.combo("cboMaKH", 0.8, 2.7, 12.0,
             row_source="SELECT MaKH, HoKH & ' ' & TenKH AS HoTen, TenLoaiKH FROM qryKhachHangChiTiet ORDER BY MaKH",
             col_count=3, widths_cm=[1.8, 5.2, 3.6], limit_to_list=True, label="Khách hàng (*):", lw=3.2)
    fb.textbox("txtHangCu", 0.8, 3.65, 12.0, label="Hạng hiện tại:", lw=3.2, locked=True)
    fb.combo("cboLoaiKH", 0.8, 4.6, 12.0,
             row_source="SELECT MaLoaiKH, TenLoaiKH FROM LoaiKH ORDER BY MaLoaiKH",
             col_count=2, widths_cm=[1.8, 6.2], limit_to_list=True, label="Hạng thành viên mới (*):", lw=3.2)
    fb.textbox("txtThongTinLT", 0.8, 5.42, 12.0, label="Lịch sử chuyến:", lw=3.2, locked=True)

    fb.button("cmdXacNhan", 3.4, 6.65, 3.8, 0.88, "✓ Xác nhận đổi hạng", bg=C_GREEN, size=10)
    fb.button("cmdHuy", 7.5, 6.65, 2.6, 0.88, "Đóng", bg=C_GRAY)

    code = r'''
Private Sub CapNhatThongTin()
    Dim mKH As String, curMa As String, tenH As String, soLT As Long
    mKH = Trim$(Nz(Me!cboMaKH, ""))
    If mKH = "" Then Exit Sub
    curMa = Nz(DLookup("MaLoaiKH", "KhachHang", "MaKH=" & SQ(mKH)), "TH")
    tenH = Nz(DLookup("TenLoaiKH", "LoaiKH", "MaLoaiKH=" & SQ(curMa)), curMa)
    soLT = DCount("*", "LichTrinh", "MaKH=" & SQ(mKH))
    Me!txtHangCu = curMa & " - " & tenH
    Me!txtThongTinLT = soLT & " lịch trình đã tạo trên hệ thống"
End Sub

Private Sub Form_Load()
    Me!cboLoaiKH = "VANG"
    If IsKH() And CurMaKH() <> "" Then
        Me!cboMaKH.RowSource = "SELECT MaKH, HoKH & ' ' & TenKH AS HoTen, TenLoaiKH FROM qryKhachHangChiTiet WHERE MaKH=" & SQ(CurMaKH())
        Me!cboMaKH = CurMaKH()
        Me!cboMaKH.Locked = True
    ElseIf Nz(Me.OpenArgs, "") <> "" Then
        Me!cboMaKH = CStr(Me.OpenArgs)
    Else
        Me!cboMaKH = "KH001"
    End If
    CapNhatThongTin
End Sub

Private Sub cboMaKH_AfterUpdate(): CapNhatThongTin: End Sub
Private Sub cmdHuy_Click(): DoCmd.Close acForm, Me.Name: End Sub

Private Sub cmdXacNhan_Click()
    Dim mKH As String, mLoai As String, tenMoi As String
    mKH = Trim$(Nz(Me!cboMaKH, ""))
    mLoai = Trim$(Nz(Me!cboLoaiKH, ""))
    If mKH = "" Or mLoai = "" Then
        MsgW "Vui lòng chọn Khách hàng và Hạng thành viên mới!", vbExclamation
        Exit Sub
    End If
    If IsKH() And CurMaKH() <> "" And mKH <> CurMaKH() Then
        MsgW "Bạn chỉ được thay đổi hạng thành viên của chính mình!", vbExclamation
        Exit Sub
    End If
    CurrentDb.Execute "UPDATE KhachHang SET MaLoaiKH=" & SQ(mLoai) & " WHERE MaKH=" & SQ(mKH), dbFailOnError
    tenMoi = Nz(DLookup("TenLoaiKH", "LoaiKH", "MaLoaiKH=" & SQ(mLoai)), mLoai)
    MsgW "Đã cập nhật hạng thành viên cho khách hàng [" & mKH & "] -> " & tenMoi & "!", vbInformation
    LamMoiMenu
    If CurrentProject.AllForms("frmKhachHang").IsLoaded Then
        On Error Resume Next
        Forms("frmKhachHang").Requery
        Forms("frmKhachHang").NapQuaTrinh
    End If
    DoCmd.Close acForm, Me.Name
End Sub
'''
    fb.finish(code)


# ==============================================================================
# 1.4  QUAN LY 7 BANG DANH MUC
# ==============================================================================
def build_frmLoaiDDDV(a):
    fb = FormBuilder(a, "frmLoaiDDDV", "Danh mục Loại điểm đến dịch vụ", 18.8, 9.6,
                     record_source="LoaiDDDV")
    fb.header("DANH MỤC LOẠI ĐIỂM ĐẾN DỊCH VỤ",
              "Quy định thời lượng tham quan tiêu chuẩn (R8: Thời lượng > 0 phút)")

    fb.card(0.35, 1.75, 9.2, 7.5, "Danh sách loại hình điểm đến")
    fb.listbox("lstDS", 0.65, 2.6, 8.6, 6.35,
               row_source="SELECT MaLoaiDDDV AS [Mã], TenLoaiDDDV AS [Tên loại điểm đến], ThoiLuongThamQuan & ' phút' AS [Thời lượng] FROM LoaiDDDV ORDER BY MaLoaiDDDV",
               col_count=3, widths_cm=[1.5, 4.8, 2.1])

    fb.card(9.8, 1.75, 8.65, 5.3, "Chi tiết loại điểm đến")
    fb.textbox("MaLoaiDDDV", 10.15, 2.7, 7.95, source="MaLoaiDDDV", label="Mã loại (*):", lw=3.0)
    fb.textbox("TenLoaiDDDV", 10.15, 3.65, 7.95, source="TenLoaiDDDV", label="Tên loại hình (*):", lw=3.0)
    fb.textbox("ThoiLuongThamQuan", 10.15, 4.6, 7.95, source="ThoiLuongThamQuan", label="Thời lượng (phút *):", lw=3.0)

    fb.card(9.8, 7.25, 8.65, 2.0)
    fb.button("cmdThem", 10.15, 7.8, 2.5, 0.85, "+ Thêm mới", bg=C_GREEN)
    fb.button("cmdLuu", 12.85, 7.8, 2.5, 0.85, "✓ Lưu", bg=C_PRIMARY)
    fb.button("cmdXoa", 15.55, 7.8, 2.5, 0.85, "✕ Xóa", bg=C_RED)

    code = r'''
Private Sub LamMoiDS(): Me!lstDS.Requery: End Sub
Private Sub Form_Current()
    On Error Resume Next
    Me!MaLoaiDDDV.Locked = Not Me.NewRecord
    If Not Me.NewRecord Then Me!lstDS = Me!MaLoaiDDDV
End Sub
Private Sub lstDS_AfterUpdate(): CRUD_TimBanGhi Me, "MaLoaiDDDV", Me!lstDS: End Sub
Private Sub cmdThem_Click()
    CRUD_Them Me, "LoaiDDDV", "MaLoaiDDDV", "", 0, "MaLoaiDDDV"
    Me!ThoiLuongThamQuan = 90
End Sub
Private Sub cmdLuu_Click()
    If Val(Nz(Me!ThoiLuongThamQuan, 0)) <= 0 Then
        MsgW "R8: Thời lượng tham quan tiêu chuẩn phải lớn hơn 0 phút!", vbExclamation
        Exit Sub
    End If
    If CRUD_Save(Me) Then
        LamMoiDS
        MsgW "Đã lưu loại điểm đến [" & Me!MaLoaiDDDV & "].", vbInformation
    End If
End Sub
Private Sub cmdXoa_Click()
    If CRUD_Xoa(Me, "LoaiDDDV", "MaLoaiDDDV") Then LamMoiDS
End Sub
'''
    fb.finish(code)


def build_frmXaPhuong(a):
    fb = FormBuilder(a, "frmXaPhuong", "Danh mục Xã / Phường & Lớp Polygon", 19.6, 11.0,
                     record_source="XaPhuong")
    fb.header("DANH MỤC XÃ / PHƯỜNG TP. NHA TRANG (LỚP KHÔNG GIAN POLYGON)",
              "Đơn vị hành chính cơ sở lưu đa giác WKT (R10: POLYGON) dùng cho truy vấn PIP và gợi ý DV đi kèm")

    fb.card(0.35, 1.75, 9.2, 8.9, "Danh sách Xã / Phường")
    fb.listbox("lstDS", 0.65, 2.6, 8.6, 7.75,
               row_source="SELECT MaXP AS [Mã XP], TenXP AS [Tên Xã / Phường], Left(Nz(ShapeXP,''),32) & '...' AS [Polygon WKT] FROM XaPhuong ORDER BY MaXP",
               col_count=3, widths_cm=[1.5, 3.2, 3.7])

    fb.card(9.8, 1.75, 9.45, 6.7, "Chi tiết Xã / Phường & Hình học Polygon")
    fb.textbox("MaXP", 10.15, 2.65, 8.75, source="MaXP", label="Mã Xã/Phường (*):", lw=3.0)
    fb.textbox("TenXP", 10.15, 3.55, 8.75, source="TenXP", label="Tên Xã/Phường (*):", lw=3.0)
    fb.textbox("txtViDo", 10.15, 4.45, 5.4, label="Vĩ độ tâm (tính):", lw=3.0)
    fb.textbox("txtKinhDo", 15.7, 4.45, 3.2, label="Kinh độ:", lw=1.45)
    fb.textbox("ShapeXP", 10.15, 5.35, 8.75, 1.9, source="ShapeXP", label="ShapeXP (WKT):", lw=3.0, scroll=True)
    fb.button("cmdSinhPoly", 13.15, 7.45, 5.75, 0.72, "Tự sinh vùng Polygon WKT từ tọa độ tâm", bg=C_PRIMARY2, size=8)

    fb.card(9.8, 8.65, 9.45, 2.0)
    fb.button("cmdThem", 10.2, 9.2, 2.7, 0.85, "+ Thêm mới", bg=C_GREEN)
    fb.button("cmdLuu", 13.15, 9.2, 2.7, 0.85, "✓ Lưu", bg=C_PRIMARY)
    fb.button("cmdXoa", 16.1, 9.2, 2.7, 0.85, "✕ Xóa", bg=C_RED)

    code = r'''
Private Sub DongBoTam()
    If Trim$(Nz(Me!ShapeXP, "")) <> "" Then
        Me!txtViDo = GetPolygonCentroidLat(Me!ShapeXP)
        Me!txtKinhDo = GetPolygonCentroidLon(Me!ShapeXP)
    Else
        Me!txtViDo = Null
        Me!txtKinhDo = Null
    End If
End Sub

Private Sub SinhPolygon()
    Dim la As Double, lo As Double, d As Double
    If Not IsNumeric(Me!txtViDo) Or Not IsNumeric(Me!txtKinhDo) Then Exit Sub
    la = CDbl(Me!txtViDo): lo = CDbl(Me!txtKinhDo): d = 0.006
    Me!ShapeXP = "POLYGON((" & SqlNum(Round(lo - d, 4)) & " " & SqlNum(Round(la - d, 4)) & ", " & _
                 SqlNum(Round(lo + d, 4)) & " " & SqlNum(Round(la - d, 4)) & ", " & _
                 SqlNum(Round(lo + d, 4)) & " " & SqlNum(Round(la + d, 4)) & ", " & _
                 SqlNum(Round(lo - d, 4)) & " " & SqlNum(Round(la + d, 4)) & ", " & _
                 SqlNum(Round(lo - d, 4)) & " " & SqlNum(Round(la - d, 4)) & "))"
End Sub

Private Sub Form_Current()
    On Error Resume Next
    Me!MaXP.Locked = Not Me.NewRecord
    If Not Me.NewRecord Then Me!lstDS = Me!MaXP
    DongBoTam
End Sub

Private Sub lstDS_AfterUpdate(): CRUD_TimBanGhi Me, "MaXP", Me!lstDS: End Sub
Private Sub ShapeXP_AfterUpdate(): DongBoTam: End Sub
Private Sub cmdSinhPoly_Click(): SinhPolygon: End Sub

Private Sub cmdThem_Click()
    CRUD_Them Me, "XaPhuong", "MaXP", "XP", 2, "TenXP"
    Me!txtViDo = START_LAT
    Me!txtKinhDo = START_LNG
    SinhPolygon
End Sub

Private Sub cmdLuu_Click()
    If IsNull(Me!ShapeXP) Or Trim$(Nz(Me!ShapeXP, "")) = "" Then SinhPolygon
    If Not (UCase$(Trim$(Nz(Me!ShapeXP, ""))) Like "POLYGON(*)") Then
        MsgW "R10: ShapeXP phải đúng định dạng WKT POLYGON(...)!", vbExclamation
        Exit Sub
    End If
    If CRUD_Save(Me) Then
        Me!lstDS.Requery
        MsgW "Đã lưu Xã/Phường [" & Me!MaXP & " - " & Me!TenXP & "].", vbInformation
    End If
End Sub

Private Sub cmdXoa_Click()
    If CRUD_Xoa(Me, "XaPhuong", "MaXP") Then Me!lstDS.Requery
End Sub
'''
    fb.finish(code)


def build_frmDVDiKem(a):
    fb = FormBuilder(a, "frmDVDiKem", "Quản lý Dịch vụ đi kèm (Đối tác địa phương)", 24.4, 12.6,
                     record_source="DVDiKem")
    fb.header("QUẢN LÝ DỊCH VỤ ĐI KÈM & ĐỐI TÁC CUNG ỨNG (LỚP KHÔNG GIAN POINT)",
              "Quản lý khách sạn, xe đưa đón, cano, nhà hàng, spa, HDV tiếng Hàn theo Xã/Phường (R5, R6, R9)")

    fb.card(0.35, 1.75, 11.2, 10.5, "Danh sách dịch vụ đi kèm")
    fb.textbox("txtTim", 0.65, 2.58, 4.6, label="Tìm:", lw=0.9)
    fb.combo("cboLocXP", 5.4, 2.58, 3.35,
             row_source="SELECT MaXP, TenXP FROM XaPhuong ORDER BY TenXP",
             col_count=2, widths_cm=[0, 2.9], limit_to_list=True)
    fb.button("cmdTatCa", 8.9, 2.56, 2.35, 0.72, "Tất cả", bg=C_GRAY)

    fb.listbox("lstDS", 0.65, 3.45, 10.6, 8.5,
               row_source="SELECT dv.MaDVDK AS [Mã], dv.TenDVDK AS [Tên dịch vụ], l.TenLoaiDVDK AS [Loại DV], x.TenXP AS [Xã/Phường], Format(l.ChiPhi,'#,##0') AS [Đơn giá] FROM (DVDiKem dv INNER JOIN LoaiDVDK l ON dv.MaLoaiDVDK=l.MaLoaiDVDK) INNER JOIN XaPhuong x ON dv.MaXP=x.MaXP ORDER BY dv.MaDVDK",
               col_count=5, widths_cm=[1.15, 3.65, 2.25, 1.85, 1.5])

    fb.card(11.8, 1.75, 12.25, 8.35, "Thông tin chi tiết dịch vụ đi kèm")
    fb.textbox("MaDVDK", 12.15, 2.68, 5.4, source="MaDVDK", label="Mã DV (*):", lw=2.65)
    fb.textbox("txtDonGia", 17.85, 2.68, 5.85, label="Đơn giá chuẩn:", lw=2.45, locked=True)

    fb.textbox("TenDVDK", 12.15, 3.60, 11.55, source="TenDVDK", label="Tên dịch vụ (*):", lw=2.65)

    fb.combo("MaLoaiDVDK", 12.15, 4.52, 11.55, source="MaLoaiDVDK",
             row_source="SELECT MaLoaiDVDK, TenLoaiDVDK, ChiPhi FROM LoaiDVDK ORDER BY TenLoaiDVDK",
             col_count=3, widths_cm=[1.5, 4.5, 2.2], limit_to_list=True, label="Loại DV (*):", lw=2.65)

    fb.combo("MaXP", 12.15, 5.44, 11.55, source="MaXP",
             row_source="SELECT MaXP, TenXP FROM XaPhuong ORDER BY TenXP",
             col_count=2, widths_cm=[1.5, 4.8], limit_to_list=True, label="Xã / Phường (*):", lw=2.65)

    fb.textbox("txtViDo", 12.15, 6.36, 4.9, label="Vĩ độ (Lat):", lw=2.65)
    fb.textbox("txtKinhDo", 17.25, 6.36, 4.35, label="Kinh độ:", lw=1.75)
    fb.button("cmdTamXP", 21.75, 6.34, 1.95, 0.72, "Tâm XP", bg=C_GRAY, size=8)

    fb.textbox("ShapeDVDK", 12.15, 7.28, 11.55, source="ShapeDVDK", label="ShapeDVDK (WKT *):", lw=2.65)
    fb.button("cmdGMap", 12.15, 8.28, 11.55, 0.78, "Xem vị trí đối tác trên Google Maps", bg=C_PRIMARY2)

    fb.card(11.8, 10.3, 12.25, 1.95)
    fb.button("cmdThem", 12.15, 10.82, 3.65, 0.9, "+ Thêm đối tác", bg=C_GREEN)
    fb.button("cmdLuu", 16.05, 10.82, 3.7, 0.9, "✓ Lưu thay đổi", bg=C_PRIMARY)
    fb.button("cmdXoa", 20.0, 10.82, 3.7, 0.9, "✕ Xóa đối tác", bg=C_RED)

    code = r'''
Private Sub LamMoiDS()
    Dim sql As String, dk As String, kw As String, xp As String
    kw = Trim$(Nz(Me!txtTim, ""))
    xp = Trim$(Nz(Me!cboLocXP, ""))
    If kw <> "" Then dk = "(dv.MaDVDK Like '*" & Replace(kw, "'", "''") & "*' Or dv.TenDVDK Like '*" & Replace(kw, "'", "''") & "*')"
    If xp <> "" Then dk = IIf(dk = "", "", dk & " AND ") & "dv.MaXP=" & SQ(xp)
    sql = "SELECT dv.MaDVDK AS [Mã], dv.TenDVDK AS [Tên dịch vụ], l.TenLoaiDVDK AS [Loại DV], x.TenXP AS [Xã/Phường], Format(l.ChiPhi,'#,##0') AS [Đơn giá] FROM (DVDiKem dv INNER JOIN LoaiDVDK l ON dv.MaLoaiDVDK=l.MaLoaiDVDK) INNER JOIN XaPhuong x ON dv.MaXP=x.MaXP"
    If dk <> "" Then sql = sql & " WHERE " & dk
    sql = sql & " ORDER BY dv.MaDVDK"
    Me!lstDS.RowSource = sql
End Sub

Private Sub CapNhatGia()
    If IsNull(Me!MaLoaiDVDK) Or Nz(Me!MaLoaiDVDK, "") = "" Then
        Me!txtDonGia = ""
    Else
        Me!txtDonGia = FmtTien(DLookup("ChiPhi", "LoaiDVDK", "MaLoaiDVDK=" & SQ(Me!MaLoaiDVDK)))
    End If
End Sub

Private Sub DongBoToaDoTuShape()
    Dim shp As String
    shp = Trim$(Nz(Me!ShapeDVDK, ""))
    If shp <> "" And KiemTraToaDoPointWKT(shp) Then
        Me!txtViDo = GetPointLat(shp)
        Me!txtKinhDo = GetPointLon(shp)
    Else
        Me!txtViDo = Null
        Me!txtKinhDo = Null
    End If
End Sub

Private Sub CapNhatShapeTuToaDo()
    If IsNumeric(Me!txtViDo) And IsNumeric(Me!txtKinhDo) Then
        Me!ShapeDVDK = MakePointWkt(CDbl(Me!txtViDo), CDbl(Me!txtKinhDo))
    End If
End Sub

Private Sub Form_Load()
    LamMoiDS
    CapNhatGia
    DongBoToaDoTuShape
End Sub

Private Sub Form_Current()
    On Error Resume Next
    Me!MaDVDK.Locked = Not Me.NewRecord
    CapNhatGia
    DongBoToaDoTuShape
    If Not Me.NewRecord Then Me!lstDS = Me!MaDVDK
End Sub

Private Sub lstDS_AfterUpdate(): CRUD_TimBanGhi Me, "MaDVDK", Me!lstDS: End Sub
Private Sub txtTim_AfterUpdate(): LamMoiDS: End Sub
Private Sub cboLocXP_AfterUpdate(): LamMoiDS: End Sub
Private Sub cmdTatCa_Click(): Me!txtTim = Null: Me!cboLocXP = Null: LamMoiDS: End Sub
Private Sub MaLoaiDVDK_AfterUpdate(): CapNhatGia: End Sub
Private Sub txtViDo_AfterUpdate(): CapNhatShapeTuToaDo: End Sub
Private Sub txtKinhDo_AfterUpdate(): CapNhatShapeTuToaDo: End Sub
Private Sub ShapeDVDK_AfterUpdate(): DongBoToaDoTuShape: End Sub

Private Sub cmdTamXP_Click()
    Dim shpXP As Variant
    If IsNull(Me!MaXP) Then Exit Sub
    shpXP = DLookup("ShapeXP", "XaPhuong", "MaXP=" & SQ(Me!MaXP))
    Me!txtViDo = GetPolygonCentroidLat(shpXP)
    Me!txtKinhDo = GetPolygonCentroidLon(shpXP)
    CapNhatShapeTuToaDo
End Sub

Private Sub cmdThem_Click()
    CRUD_Them Me, "DVDiKem", "MaDVDK", "DV", 2, "TenDVDK"
    Me!txtViDo = START_LAT
    Me!txtKinhDo = START_LNG
    CapNhatShapeTuToaDo
End Sub

Private Sub cmdLuu_Click()
    If Trim$(Nz(Me!MaDVDK, "")) = "" Or Trim$(Nz(Me!TenDVDK, "")) = "" Or IsNull(Me!MaLoaiDVDK) Or IsNull(Me!MaXP) Then
        MsgW "Vui lòng nhập đầy đủ Mã DV, Tên dịch vụ, Loại DV và Xã/Phường.", vbExclamation
        Exit Sub
    End If
    If Trim$(Nz(Me!ShapeDVDK, "")) = "" Then CapNhatShapeTuToaDo
    If Not KiemTraToaDoPointWKT(Me!ShapeDVDK) Then
        MsgW "R9: ShapeDVDK phải đúng dạng POINT(KinhDo ViDo) trong TP. Nha Trang [108.8..109.6 ; 11.5..12.6]!", vbExclamation
        Exit Sub
    End If
    If CRUD_Save(Me) Then
        LamMoiDS
        MsgW "Đã lưu dịch vụ đi kèm [" & Me!MaDVDK & "].", vbInformation
    End If
End Sub

Private Sub cmdXoa_Click()
    If CRUD_Xoa(Me, "DVDiKem", "MaDVDK") Then LamMoiDS
End Sub

Private Sub cmdGMap_Click()
    If KiemTraToaDoPointWKT(Me!ShapeDVDK) Then
        MoGoogleMaps GetPointLat(Me!ShapeDVDK), GetPointLon(Me!ShapeDVDK)
    End If
End Sub
'''
    fb.finish(code)


def build_frmNhanVien(a):
    fb = FormBuilder(a, "frmNhanVien", "Quản lý Nhân viên điều hành & tư vấn", 22.8, 12.0,
                     record_source="NhanVien")
    fb.header("QUẢN LÝ NHÂN VIÊN CÔNG TY DOKKAEBI TRAVEL",
              "Quản lý nhân viên (MaNV, MaLoaiNV, HoNV, TenNV) và danh sách lịch trình phụ trách (R2, R7)")

    fb.card(0.35, 1.75, 10.3, 9.9, "Danh sách nhân viên")
    fb.listbox("lstDS", 0.65, 2.6, 9.7, 8.75,
               row_source="SELECT nv.MaNV AS [Mã NV], nv.HoNV & ' ' & nv.TenNV AS [Họ và tên], l.TenLoaiNV AS [Loại nhân viên] FROM NhanVien nv INNER JOIN LoaiNV l ON nv.MaLoaiNV=l.MaLoaiNV ORDER BY nv.MaNV",
               col_count=3, widths_cm=[1.5, 4.2, 3.8])

    fb.card(10.9, 1.75, 11.55, 5.2, "Hồ sơ nhân viên (4 thuộc tính ERD)")
    fb.textbox("MaNV", 11.25, 2.65, 5.2, source="MaNV", label="Mã NV (*):", lw=2.35)
    fb.combo("MaLoaiNV", 16.65, 2.65, 5.45, source="MaLoaiNV",
             row_source="SELECT MaLoaiNV, TenLoaiNV FROM LoaiNV ORDER BY MaLoaiNV",
             col_count=2, widths_cm=[1.4, 3.4], limit_to_list=True, label="Loại NV (*):", lw=2.0)
    fb.textbox("HoNV", 11.25, 3.60, 10.85, source="HoNV", label="Họ & đệm (*):", lw=2.35)
    fb.textbox("TenNV", 11.25, 4.55, 10.85, source="TenNV", label="Tên nhân viên (*):", lw=2.35)

    fb.button("cmdThem", 11.25, 5.80, 3.3, 0.80, "+ Thêm NV", bg=C_GREEN)
    fb.button("cmdLuu", 14.8, 5.80, 3.3, 0.80, "✓ Lưu", bg=C_PRIMARY)
    fb.button("cmdXoa", 18.35, 5.80, 3.75, 0.80, "✕ Xóa NV", bg=C_RED)

    fb.card(10.9, 7.15, 11.55, 4.5, "Các lịch trình do nhân viên này phụ trách")
    fb.listbox("lstLT", 11.25, 7.95, 10.85, 3.45,
               row_source="SELECT lt.MaLT AS [Mã LT], k.HoKH & ' ' & k.TenKH AS [Khách hàng], Format(lt.NgayBD,'dd/mm/yy') & '-' & Format(lt.NgayKT,'dd/mm/yy') AS [Thời gian], Format(Nz(lt.QuangDuong,0),'0.0') & ' km' AS [Quãng đường] FROM LichTrinh lt INNER JOIN KhachHang k ON lt.MaKH=k.MaKH WHERE 1=0",
               col_count=4, widths_cm=[1.8, 3.6, 3.2, 2.0])

    code = r'''
Private Sub NapLT()
    If Me.NewRecord Or IsNull(Me!MaNV) Then
        Me!lstLT.RowSource = ""
    Else
        Me!lstLT.RowSource = "SELECT lt.MaLT AS [Mã LT], k.HoKH & ' ' & k.TenKH AS [Khách hàng], Format(lt.NgayBD,'dd/mm/yy') & '-' & Format(lt.NgayKT,'dd/mm/yy') AS [Thời gian], Format(Nz(lt.QuangDuong,0),'0.0') & ' km' AS [Quãng đường] FROM LichTrinh lt INNER JOIN KhachHang k ON lt.MaKH=k.MaKH WHERE lt.MaNV=" & SQ(Me!MaNV) & " ORDER BY lt.NgayBD DESC"
    End If
End Sub
Private Sub Form_Current()
    On Error Resume Next
    Me!MaNV.Locked = Not Me.NewRecord
    If Not Me.NewRecord Then Me!lstDS = Me!MaNV
    NapLT
End Sub
Private Sub lstDS_AfterUpdate(): CRUD_TimBanGhi Me, "MaNV", Me!lstDS: End Sub
Private Sub cmdThem_Click()
    CRUD_Them Me, "NhanVien", "MaNV", "NV", 2, "HoNV"
    Me!MaLoaiNV = "LNV02"
End Sub
Private Sub cmdLuu_Click()
    If CRUD_Save(Me) Then
        Me!lstDS.Requery
        MsgW "Đã lưu thông tin nhân viên [" & Me!MaNV & "].", vbInformation
    End If
End Sub
Private Sub cmdXoa_Click()
    If CRUD_Xoa(Me, "NhanVien", "MaNV") Then Me!lstDS.Requery
End Sub
Private Sub lstLT_DblClick(Cancel As Integer)
    If Not IsNull(Me!lstLT) Then MoForm "frmLichTrinh", "MaLT=" & SQ(Me!lstLT)
End Sub
'''
    fb.finish(code)


def build_frmLoaiDVDK(a):
    fb = FormBuilder(a, "frmLoaiDVDK", "Danh mục Loại dịch vụ đi kèm", 18.4, 9.2,
                     record_source="LoaiDVDK")
    fb.header("DANH MỤC LOẠI DỊCH VỤ ĐI KÈM & CHI PHÍ CHUẨN",
              "Quy định chi phí cơ sở kiểu CURRENCY cho từng nhóm dịch vụ đi kèm (R4: ChiPhi >= 0)")

    fb.card(0.35, 1.75, 9.0, 7.1, "Danh sách loại DV đi kèm")
    fb.listbox("lstDS", 0.65, 2.6, 8.4, 5.95,
               row_source="SELECT MaLoaiDVDK AS [Mã], TenLoaiDVDK AS [Tên loại DV], Format(ChiPhi,'#,##0') & ' đ' AS [Chi phí] FROM LoaiDVDK ORDER BY MaLoaiDVDK",
               col_count=3, widths_cm=[1.6, 4.3, 2.3])

    fb.card(9.6, 1.75, 8.45, 4.9, "Chi tiết loại dịch vụ đi kèm")
    fb.textbox("MaLoaiDVDK", 9.95, 2.7, 7.75, source="MaLoaiDVDK", label="Mã loại DV (*):", lw=2.9)
    fb.textbox("TenLoaiDVDK", 9.95, 3.65, 7.75, source="TenLoaiDVDK", label="Tên loại DV (*):", lw=2.9)
    fb.textbox("ChiPhi", 9.95, 4.6, 7.75, source="ChiPhi", label="Chi phí (đ) (*):", lw=2.9, fmt="#,##0")

    fb.card(9.6, 6.85, 8.45, 2.0)
    fb.button("cmdThem", 9.95, 7.4, 2.45, 0.85, "+ Thêm mới", bg=C_GREEN)
    fb.button("cmdLuu", 12.6, 7.4, 2.45, 0.85, "✓ Lưu", bg=C_PRIMARY)
    fb.button("cmdXoa", 15.25, 7.4, 2.45, 0.85, "✕ Xóa", bg=C_RED)

    code = r'''
Private Sub Form_Current()
    On Error Resume Next
    Me!MaLoaiDVDK.Locked = Not Me.NewRecord
    If Not Me.NewRecord Then Me!lstDS = Me!MaLoaiDVDK
End Sub
Private Sub lstDS_AfterUpdate(): CRUD_TimBanGhi Me, "MaLoaiDVDK", Me!lstDS: End Sub
Private Sub cmdThem_Click()
    CRUD_Them Me, "LoaiDVDK", "MaLoaiDVDK", "", 0, "MaLoaiDVDK"
    Me!ChiPhi = 0
End Sub
Private Sub cmdLuu_Click()
    If Nz(Me!ChiPhi, -1) < 0 Then
        MsgW "R4: Chi phí của loại dịch vụ đi kèm phải lớn hơn hoặc bằng 0!", vbExclamation
        Exit Sub
    End If
    If CRUD_Save(Me) Then
        Me!lstDS.Requery
        MsgW "Đã lưu loại dịch vụ đi kèm [" & Me!MaLoaiDVDK & "].", vbInformation
    End If
End Sub
Private Sub cmdXoa_Click()
    If CRUD_Xoa(Me, "LoaiDVDK", "MaLoaiDVDK") Then Me!lstDS.Requery
End Sub
'''
    fb.finish(code)


def build_frmLoaiNV(a):
    fb = FormBuilder(a, "frmLoaiNV", "Danh mục Loại nhân viên", 16.8, 8.8,
                     record_source="LoaiNV")
    fb.header("DANH MỤC LOẠI NHÂN VIÊN / BỘ PHẬN",
              "Phân loại chức danh nghiệp vụ nhân sự tại Dokkaebi Travel (LNV01 = Quản trị viên)")

    fb.card(0.35, 1.75, 7.8, 6.7, "Danh sách loại nhân viên")
    fb.listbox("lstDS", 0.65, 2.6, 7.2, 5.55,
               row_source="SELECT MaLoaiNV AS [Mã loại], TenLoaiNV AS [Tên loại nhân viên] FROM LoaiNV ORDER BY MaLoaiNV",
               col_count=2, widths_cm=[1.8, 5.1])

    fb.card(8.4, 1.75, 8.05, 4.5, "Chi tiết loại nhân viên")
    fb.textbox("MaLoaiNV", 8.75, 2.8, 7.35, source="MaLoaiNV", label="Mã loại NV (*):", lw=2.9)
    fb.textbox("TenLoaiNV", 8.75, 3.85, 7.35, source="TenLoaiNV", label="Tên loại NV (*):", lw=2.9)

    fb.card(8.4, 6.45, 8.05, 2.0)
    fb.button("cmdThem", 8.75, 7.0, 2.3, 0.85, "+ Thêm mới", bg=C_GREEN)
    fb.button("cmdLuu", 11.25, 7.0, 2.3, 0.85, "✓ Lưu", bg=C_PRIMARY)
    fb.button("cmdXoa", 13.75, 7.0, 2.3, 0.85, "✕ Xóa", bg=C_RED)

    code = r'''
Private Sub Form_Current()
    On Error Resume Next
    Me!MaLoaiNV.Locked = Not Me.NewRecord
    If Not Me.NewRecord Then Me!lstDS = Me!MaLoaiNV
End Sub
Private Sub lstDS_AfterUpdate(): CRUD_TimBanGhi Me, "MaLoaiNV", Me!lstDS: End Sub
Private Sub cmdThem_Click(): CRUD_Them Me, "LoaiNV", "MaLoaiNV", "LNV", 2, "TenLoaiNV": End Sub
Private Sub cmdLuu_Click()
    If CRUD_Save(Me) Then
        Me!lstDS.Requery
        MsgW "Đã lưu loại nhân viên [" & Me!MaLoaiNV & "].", vbInformation
    End If
End Sub
Private Sub cmdXoa_Click()
    If CRUD_Xoa(Me, "LoaiNV", "MaLoaiNV") Then Me!lstDS.Requery
End Sub
'''
    fb.finish(code)


def build_frmLoaiKH(a):
    fb = FormBuilder(a, "frmLoaiKH", "Danh mục Loại khách hàng & Hạng thành viên", 16.8, 8.8,
                     record_source="LoaiKH")
    fb.header("DANH MỤC LOẠI KHÁCH HÀNG & HẠNG THÀNH VIÊN",
              "Phân hạng khách hàng trên hệ thống (TH, BAC, VANG, KC - R1)")

    fb.card(0.35, 1.75, 7.8, 6.7, "Danh sách hạng khách hàng")
    fb.listbox("lstDS", 0.65, 2.6, 7.2, 5.55,
               row_source="SELECT MaLoaiKH AS [Mã hạng], TenLoaiKH AS [Tên hạng khách hàng] FROM LoaiKH ORDER BY MaLoaiKH",
               col_count=2, widths_cm=[1.8, 5.1])

    fb.card(8.4, 1.75, 8.05, 4.5, "Chi tiết loại khách hàng")
    fb.textbox("MaLoaiKH", 8.75, 2.8, 7.35, source="MaLoaiKH", label="Mã loại KH (*):", lw=2.9)
    fb.textbox("TenLoaiKH", 8.75, 3.85, 7.35, source="TenLoaiKH", label="Tên hạng (*):", lw=2.9)

    fb.card(8.4, 6.45, 8.05, 2.0)
    fb.button("cmdThem", 8.75, 7.0, 2.3, 0.85, "+ Thêm mới", bg=C_GREEN)
    fb.button("cmdLuu", 11.25, 7.0, 2.3, 0.85, "✓ Lưu", bg=C_PRIMARY)
    fb.button("cmdXoa", 13.75, 7.0, 2.3, 0.85, "✕ Xóa", bg=C_RED)

    code = r'''
Private Sub Form_Current()
    On Error Resume Next
    Me!MaLoaiKH.Locked = Not Me.NewRecord
    If Not Me.NewRecord Then Me!lstDS = Me!MaLoaiKH
End Sub
Private Sub lstDS_AfterUpdate(): CRUD_TimBanGhi Me, "MaLoaiKH", Me!lstDS: End Sub
Private Sub cmdThem_Click(): CRUD_Them Me, "LoaiKH", "MaLoaiKH", "", 0, "MaLoaiKH": End Sub
Private Sub cmdLuu_Click()
    If CRUD_Save(Me) Then
        Me!lstDS.Requery
        MsgW "Đã lưu loại khách hàng [" & Me!MaLoaiKH & "].", vbInformation
    End If
End Sub
Private Sub cmdXoa_Click()
    If CRUD_Xoa(Me, "LoaiKH", "MaLoaiKH") Then Me!lstDS.Requery
End Sub
'''
    fb.finish(code)
