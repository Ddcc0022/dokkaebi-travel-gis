# -*- coding: utf-8 -*-
"""Form Ban do khong gian GIS truc quan ngay ben trong Microsoft Access (frmBanDo)."""
import os
from common import (
    CM, acCommandButton, acLine,
    C_PRIMARY, C_PRIMARY2, C_ACCENT, C_GREEN, C_RED, C_GRAY,
    C_BG, C_WHITE, C_TEXT, C_BORDER, C_LIGHT, hexc,
)
from ui_helpers import FormBuilder, tw

MAX_PINS = 32
MAX_SEGS = 180


def build_frmBanDo(a, asset_dir, full_info, center_info):
    full_img = os.path.join(asset_dir, "nhatrang_full.png")
    center_img = os.path.join(asset_dir, "nhatrang_center.png")
    sat_img = os.path.join(asset_dir, "nhatrang_sat.jpg")

    fb = FormBuilder(a, "frmBanDo", "Bản đồ không gian GIS Nha Trang - Dokkaebi Travel", 25.8, 15.0,
                     popup=False, modal=False, allow_add=False, allow_del=False)
    fb.header("BẢN ĐỒ KHÔNG GIAN GIS TP. NHA TRANG — DOKKAEBI TRAVEL",
              "Trực quan hóa Xã/Phường, Vùng đệm, Lộ trình đường bộ – biển – cáp treo & Định vị thời gian thực")

    # Thanh dieu khien tren cung (Che do + Bo chon ngu canh dong + Lop ban do)
    fb.card(0.35, 1.72, 25.1, 1.15)
    fb.combo("cboCheDo", 0.50, 1.94, 6.45, row_type="Value List",
             row_source='"DD_ALL";"1. Tổng quan các điểm đến"',
             col_count=2, widths_cm=[0, 6.8], limit_to_list=True,
             label="Chế độ:", lw=1.20)
    cbo_lt = fb.combo("cboMaLT", 7.05, 1.94, 6.15, row_type="Value List",
                      row_source="",
                      col_count=2, widths_cm=[0, 6.0], limit_to_list=True,
                      label="Mã LT:", lw=1.15)
    cbo_lt.Visible = False
    cbo_kh = fb.combo("cboKhachHang", 7.05, 1.94, 6.15, row_type="Value List",
                      row_source="",
                      col_count=2, widths_cm=[0, 6.0], limit_to_list=True,
                      label="Khách:", lw=1.15)
    cbo_kh.Visible = False
    fb.combo("cboVung", 13.30, 1.94, 4.45, row_type="Value List",
             row_source='"FULL";"Google Maps - Toàn Vịnh Nha Trang";"CENTER";"Google Maps - Trung tâm";"SAT";"Google Vệ tinh - Toàn Vịnh"',
             col_count=2, widths_cm=[0, 5.4], limit_to_list=True,
             label="Lớp:", lw=0.95)
    fb.button("cmdVeLai", 17.85, 1.92, 1.65, 0.72, "↻ Tải lại", bg=C_PRIMARY2, size=8)
    fb.button("cmdLiveGps", 19.60, 1.92, 2.55, 0.72, "📍 Vị trí thực", bg=C_ACCENT, size=8)
    fb.button("cmdMoTrinhDuyet", 22.25, 1.92, 3.05, 0.72, "🌐 Bản đồ Web", bg=C_GREEN, size=8)

    # Khung ban do ben trai (16.4 x 11.4 cm)
    MX, MY, MW, MH = 0.45, 3.08, 16.4, 11.4
    fb.rect(0.35, 2.98, 16.6, 11.6, bg=C_WHITE, border=C_BORDER)
    im_full = fb.image("imgMapFull", MX, MY, MW, MH, full_img, size_mode=1)
    im_center = fb.image("imgMapCenter", MX, MY, MW, MH, center_img, size_mode=1)
    im_center.Visible = False
    im_sat = fb.image("imgMapSat", MX, MY, MW, MH, sat_img, size_mode=1)
    im_sat.Visible = False

    # 140 doan duong lo trinh bam duong bo/duong bien (nam tren anh, duoi cac pin)
    for i in range(1, MAX_SEGS + 1):
        ln = a.CreateControl(fb.tmp_name, acLine, 0, "", "", tw(MX), tw(MY), tw(0.5), tw(0.5))
        ln.Name = "lnSeg%d" % i
        ln.BorderWidth = 3
        ln.BorderColor = C_ACCENT
        ln.BorderStyle = 1
        ln.Visible = False

    # 32 nut Pin co the click truc tiep tren ban do + Pin vi tri ca nhan thoi gian thuc
    for i in range(1, MAX_PINS + 1):
        b = fb.button("cmdPin%d" % i, MX, MY, 0.62, 0.50, str(i), bg=C_PRIMARY, size=8)
        b.Visible = False
    b_user = fb.button("cmdPinUser", MX, MY, 0.68, 0.52, "★", bg=C_RED, size=9)
    b_user.Visible = False

    # Khung chi tiet ben phai
    fb.card(17.15, 2.98, 8.3, 11.6, "Thông tin tọa độ & phân tích GIS")
    fb.label(17.4, 3.76, 7.8, 0.86, "Đang hiển thị...", size=9, bold=True, color=C_PRIMARY, name="lblTomTat")
    fb.combo("cboBanKinh", 17.4, 4.70, 7.8, 0.64, row_type="Value List",
             row_source='"0";"Vùng đệm: Tắt";"1";"Vùng đệm: 1 km";"2";"Vùng đệm: 2 km";"3";"Vùng đệm: 3 km";"5";"Vùng đệm: 5 km"',
             col_count=2, widths_cm=[0, 5.25], limit_to_list=True,
             label="Vùng đệm GIS:", lw=2.55, default='"0"')
    fb.listbox("lstBanDo", 17.4, 5.42, 7.8, 3.60, row_type="Value List",
               row_source='"#";"Mã";"Tên địa điểm";"Thông tin"',
               col_count=4, widths_cm=[0.75, 1.15, 3.3, 2.3], heads=True)
    fb.textbox("txtChiTiet", 17.4, 9.10, 7.8, 3.76, lw=0, locked=True, scroll=True, bg=C_LIGHT)
    fb.button("cmdGMap", 17.40, 12.96, 3.82, 0.66, "Mở Google Maps", bg=C_PRIMARY2, size=8)
    fb.button("cmdMoChiTiet", 21.38, 12.96, 3.82, 0.66, "Mở Form đối tượng", bg=C_ACCENT, size=8)
    fb.button("cmdGeoJSON", 17.40, 13.72, 3.82, 0.66, "Xuất GeoJSON", bg=C_GREEN, size=8)
    fb.button("cmdKML", 21.38, 13.72, 3.82, 0.66, "Xuất KML", bg=C_PRIMARY, size=8)

    fz, fx0, fx1, fy0, fy1 = full_info
    cz, cx0, cx1, cy0, cy1 = center_info

    pin_handlers = "\n".join(
        "Private Sub cmdPin%d_Click(): ChonPin %d: End Sub" % (i, i)
        for i in range(1, MAX_PINS + 1)
    )

    code = f'''
Private Const MAP_L As Long = {tw(MX)}
Private Const MAP_T As Long = {tw(MY)}
Private Const MAP_W As Long = {tw(MW)}
Private Const MAP_H As Long = {tw(MH)}
Private Const PIN_W As Long = {tw(0.62)}
Private Const PIN_H As Long = {tw(0.50)}

Private Const Z_F As Integer = {fz}
Private Const FX0 As Double = {fx0}
Private Const FX1 As Double = {fx1}
Private Const FY0 As Double = {fy0}
Private Const FY1 As Double = {fy1}

Private Const Z_C As Integer = {cz}
Private Const CX0 As Double = {cx0}
Private Const CX1 As Double = {cx1}
Private Const CY0 As Double = {cy0}
Private Const CY1 As Double = {cy1}

Private mCount As Integer
Private mMa({MAX_PINS}) As String
Private mKind({MAX_PINS}) As String
Private mLat({MAX_PINS}) As Double
Private mLng({MAX_PINS}) As Double
Private mInfo({MAX_PINS}) As String
Private mColor({MAX_PINS}) As Long
Private mSelIdx As Integer
Private mFirstLT As String
Private mFirstKH As String
Private mLiveOn As Boolean
Private mLiveSeg As Integer
Private mLiveFrac As Double
Private mLiveLat As Double
Private mLiveLng As Double

Private Function MauNgay(ByVal idx As Integer) As Long
    Select Case idx Mod 6
        Case 0: MauNgay = {hexc("E6194B")}
        Case 1: MauNgay = {hexc("2E8B57")}
        Case 2: MauNgay = {hexc("2E75B6")}
        Case 3: MauNgay = {hexc("F28C28")}
        Case 4: MauNgay = {hexc("8E44AD")}
        Case Else: MauNgay = {hexc("008080")}
    End Select
End Function

Private Sub ToaDoTrenAnh(ByVal lat As Double, ByVal lng As Double, ByRef px As Long, ByRef py As Long)
    Const PI As Double = 3.14159265358979
    Dim z As Integer, tx0 As Double, tx1 As Double, ty0 As Double, ty1 As Double
    Dim n As Double, tx As Double, ty As Double, r As Double, fx As Double, fy As Double
    If Nz(Me!cboVung, "FULL") = "CENTER" Then
        z = Z_C: tx0 = CX0: tx1 = CX1: ty0 = CY0: ty1 = CY1
    Else
        z = Z_F: tx0 = FX0: tx1 = FX1: ty0 = FY0: ty1 = FY1
    End If
    n = 2 ^ z
    tx = (lng + 180#) / 360# * n
    r = lat * PI / 180#
    ty = (1# - Log(Tan(r) + 1# / Cos(r)) / PI) / 2# * n
    fx = (tx - tx0) / (tx1 - tx0)
    fy = (ty - ty0) / (ty1 - ty0)
    If fx < 0.025 Then fx = 0.025
    If fx > 0.975 Then fx = 0.975
    If fy < 0.03 Then fy = 0.03
    If fy > 0.97 Then fy = 0.97
    px = MAP_L + CLng(fx * MAP_W)
    py = MAP_T + CLng(fy * MAP_H)
End Sub

Private Sub DatPin(ByVal idx As Integer, ByVal lbl As String, ByVal tip As String, ByVal lat As Double, ByVal lng As Double, ByVal bg As Long)
    Dim px As Long, py As Long, btn As CommandButton
    ToaDoTrenAnh lat, lng, px, py
    Set btn = Me.Controls("cmdPin" & idx)
    btn.Left = 0: btn.Top = 0
    btn.Width = PIN_W: btn.Height = PIN_H
    btn.Left = px - PIN_W \\ 2
    btn.Top = py - PIN_H \\ 2
    btn.Caption = lbl
    btn.ControlTipText = tip
    btn.BackColor = bg
    btn.BorderColor = {C_WHITE}
    btn.Visible = True
End Sub

Private Sub VeDoanStyle(ByVal segIdx As Integer, ByVal lat1 As Double, ByVal lng1 As Double, ByVal lat2 As Double, ByVal lng2 As Double, _
                        ByVal mau As Long, ByVal bWidth As Integer, ByVal bStyle As Integer)
    Dim x1 As Long, y1 As Long, x2 As Long, y2 As Long, w As Long, h As Long, ln As Line
    If segIdx < 1 Or segIdx > {MAX_SEGS} Then Exit Sub
    ToaDoTrenAnh lat1, lng1, x1, y1
    ToaDoTrenAnh lat2, lng2, x2, y2
    w = Abs(x2 - x1): h = Abs(y2 - y1)
    Set ln = Me.Controls("lnSeg" & segIdx)
    ln.Left = 0: ln.Top = 0
    ln.Width = w: ln.Height = h
    ln.Left = IIf(x1 < x2, x1, x2)
    ln.Top = IIf(y1 < y2, y1, y2)
    ln.LineSlant = ((x2 - x1) * (y2 - y1) < 0)
    ln.BorderColor = mau
    ln.BorderWidth = bWidth
    ln.BorderStyle = bStyle
    ln.Visible = True
End Sub

Private Sub VeLoTrinhChan(ByRef segIdx As Integer, ByVal lat1 As Double, ByVal lng1 As Double, ByVal lat2 As Double, ByVal lng2 As Double, _
                          ByVal colorRoad As Long, ByVal isReturn As Boolean, ByRef stepOut As String)
    Dim ptsStr As String, modesStr As String, stepsStr As String, km As Double
    Dim subArr() As String, modeArr() As String, si As Long, subMode As String
    Dim ptArr() As String, xy() As String, nPts As Long, remBudget As Long, maxUse As Long, stride As Long
    Dim pi As Long, nextPi As Long, pLat1 As Double, pLng1 As Double, pLat2 As Double, pLng2 As Double
    Dim segColor As Long, bWidth As Integer, bStyle As Integer

    RoadRouteLeg lat1, lng1, lat2, lng2, ptsStr, modesStr, stepsStr, km
    stepOut = stepsStr
    If segIdx >= {MAX_SEGS} Then Exit Sub

    subArr = Split(ptsStr, "|")
    modeArr = Split(modesStr, "|")
    For si = 0 To UBound(subArr)
        If segIdx >= {MAX_SEGS} Then Exit For
        If Trim$(subArr(si)) <> "" Then
            subMode = "road"
            If si <= UBound(modeArr) Then
                If Trim$(modeArr(si)) <> "" Then subMode = LCase$(Trim$(modeArr(si)))
            End If
            If subMode = "sea" Then
                segColor = {hexc("008080")}
                bWidth = 2
                bStyle = 3
            ElseIf subMode = "cable" Then
                segColor = {hexc("8E44AD")}
                bWidth = 2
                bStyle = 3
            ElseIf isReturn Then
                segColor = colorRoad
                bWidth = 1
                bStyle = 3
            Else
                segColor = colorRoad
                bWidth = 3
                bStyle = 1
            End If

            ptArr = Split(subArr(si), ";")
            nPts = UBound(ptArr) + 1
            If nPts >= 2 Then
                remBudget = {MAX_SEGS} - segIdx
                If remBudget <= 0 Then Exit For
                maxUse = IIf(segIdx >= {MAX_SEGS} - 35, 3, 6)
                If maxUse > remBudget Then maxUse = remBudget
                stride = 1
                If (nPts - 1) > maxUse Then
                    stride = Int(((nPts - 1) + maxUse - 1) / maxUse)
                    If stride < 1 Then stride = 1
                End If
                If segIdx >= {MAX_SEGS} - 10 And stride < 2 And nPts > 3 Then stride = 2

                xy = Split(ptArr(0), ",")
                If UBound(xy) >= 1 Then
                    pLat1 = Val(Trim$(xy(0))): pLng1 = Val(Trim$(xy(1)))
                    pi = 0
                    Do While pi < UBound(ptArr)
                        If segIdx >= {MAX_SEGS} Then Exit Do
                        nextPi = pi + stride
                        If nextPi > UBound(ptArr) Then nextPi = UBound(ptArr)
                        xy = Split(ptArr(nextPi), ",")
                        If UBound(xy) >= 1 Then
                            pLat2 = Val(Trim$(xy(0))): pLng2 = Val(Trim$(xy(1)))
                            segIdx = segIdx + 1
                            VeDoanStyle segIdx, pLat1, pLng1, pLat2, pLng2, segColor, bWidth, bStyle
                            pLat1 = pLat2: pLng1 = pLng2
                        End If
                        pi = nextPi
                    Loop
                End If
            End If
        End If
    Next
End Sub

Private Sub AnTatCa()
    Dim i As Integer
    For i = 1 To {MAX_PINS}
        Me.Controls("cmdPin" & i).Visible = False
    Next
    For i = 1 To {MAX_SEGS}
        Me.Controls("lnSeg" & i).Visible = False
    Next
    mCount = 0
    mSelIdx = 0
End Sub

Public Sub ChonPin(ByVal idx As Integer)
    Dim i As Integer, btn As CommandButton, canOpen As Boolean
    Dim bk As Double, infoTxt As String, bufTxt As String
    If idx < 1 Or idx > mCount Then Exit Sub
    bk = Val(Nz(Me!cboBanKinh, "0"))
    For i = 1 To mCount
        Set btn = Me.Controls("cmdPin" & i)
        If i = idx Then
            btn.BorderColor = {C_ACCENT}
            btn.BackColor = {C_ACCENT}
        ElseIf bk > 0 And KC(mLat(idx), mLng(idx), mLat(i), mLng(i)) <= bk Then
            btn.BorderColor = {C_WHITE}
            btn.BackColor = {C_GREEN}
        Else
            btn.BorderColor = {C_WHITE}
            btn.BackColor = mColor(i)
        End If
    Next
    mSelIdx = idx
    infoTxt = mInfo(idx)
    If bk > 0 Then
        bufTxt = PhanTichVungDemText(mLat(idx), mLng(idx), bk, IsAdmin())
        If bufTxt <> "" Then infoTxt = infoTxt & vbCrLf & vbCrLf & bufTxt
    End If
    Me!txtChiTiet = infoTxt
    Me!lstBanDo = CStr(idx)
    Select Case mKind(idx)
        Case "LT": canOpen = Not IsGuest()
        Case "DD": canOpen = True
        Case "DV": canOpen = IsAdmin()
        Case "XP": canOpen = IsAdmin()
        Case Else: canOpen = False
    End Select
    Me!cmdMoChiTiet.Enabled = canOpen
End Sub

Private Sub NapDanhSachCheDo()
    Dim rs As DAO.Recordset, src As String, sqlLT As String, ltSrc As String, khSrc As String
    Dim nDD As Long, nDV As Long, nXP As Long
    nDD = DCount("*", "DiemDenDichVu")
    nDV = DCount("*", "DVDiKem")
    nXP = DCount("*", "XaPhuong")
    mFirstLT = "": mFirstKH = ""

    If IsGuest() Then
        Me!cboCheDo.RowSource = """DD_ALL"";""1. Tổng quan các điểm đến tham quan (" & nDD & " ĐĐDV)"""
        Me!cboMaLT.RowSource = ""
        Me!cboKhachHang.RowSource = ""
        Exit Sub
    End If

    src = """DD_ALL"";""1. Tổng quan các điểm đến (" & nDD & " ĐĐDV)"";" & _
          """LT_MODE"";""2. Xem ĐĐDV theo lịch trình (Chọn Mã LT)"";" & _
          """KH_MODE"";""3. Xem ĐĐDV theo Khách hàng"""
    If IsAdmin() Then
        src = src & ";""DV_ALL"";""4. Đối tác dịch vụ đi kèm (" & nDV & " ĐT - QTV)"";" & _
                    """XP_ALL"";""5. 11 Xã/Phường TP. Nha Trang (" & nXP & " XP - QTV)"""
    End If
    Me!cboCheDo.RowSource = src

    sqlLT = "SELECT lt.MaLT, k.HoKH & ' ' & k.TenKH AS KH, lt.NgayBD FROM LichTrinh lt INNER JOIN KhachHang k ON lt.MaKH=k.MaKH"
    If IsKH() And CurMaKH() <> "" Then
        sqlLT = sqlLT & " WHERE lt.MaKH=" & SQ(CurMaKH())
    End If
    sqlLT = sqlLT & " ORDER BY lt.MaLT DESC"
    ltSrc = ""
    Set rs = CurrentDb.OpenRecordset(sqlLT, dbOpenSnapshot)
    Do While Not rs.EOF
        If mFirstLT = "" Then mFirstLT = rs!MaLT
        ltSrc = IIf(ltSrc = "", "", ltSrc & ";") & """" & rs!MaLT & """;""" & rs!MaLT & " - " & Replace(rs!KH, """", "'") & " (" & Format(rs!NgayBD, "dd/mm/yy") & ")"""
        rs.MoveNext
    Loop
    rs.Close
    Me!cboMaLT.RowSource = ltSrc

    If IsKH() And CurMaKH() <> "" Then
        mFirstKH = CurMaKH()
        Me!cboKhachHang.RowSource = """" & CurMaKH() & """;""Lịch trình của tôi (" & CurMaKH() & ")"""
        Me!cboKhachHang.Locked = True
    Else
        Me!cboKhachHang.Locked = False
        khSrc = ""
        Set rs = CurrentDb.OpenRecordset("SELECT MaKH, HoKH & ' ' & TenKH AS HoTen FROM KhachHang ORDER BY MaKH", dbOpenSnapshot)
        Do While Not rs.EOF
            If mFirstKH = "" Then mFirstKH = rs!MaKH
            khSrc = IIf(khSrc = "", "", khSrc & ";") & """" & rs!MaKH & """;""" & rs!MaKH & " - " & Replace(rs!HoTen, """", "'") & """"
            rs.MoveNext
        Loop
        rs.Close
        Me!cboKhachHang.RowSource = khSrc
    End If
End Sub

Private Sub CapNhatBoChon()
    Dim cheDo As String, showLT As Boolean, showKH As Boolean, curFocus As String
    cheDo = Nz(Me!cboCheDo, "DD_ALL")
    showLT = ((cheDo = "LT_MODE" Or Left$(cheDo, 3) = "LT:") And Not IsGuest())
    showKH = ((cheDo = "KH_MODE" Or Left$(cheDo, 3) = "KH:") And Not IsGuest())

    On Error Resume Next
    curFocus = Screen.ActiveControl.Name
    On Error GoTo 0
    If (Not showLT And curFocus = "cboMaLT") Or (Not showKH And curFocus = "cboKhachHang") Then
        Me!cboCheDo.SetFocus
    End If

    Me!cboMaLT.Visible = showLT
    Me!cboKhachHang.Visible = showKH
    If showLT And Nz(Me!cboMaLT, "") = "" And mFirstLT <> "" Then Me!cboMaLT = mFirstLT
    If showKH And Nz(Me!cboKhachHang, "") = "" And mFirstKH <> "" Then Me!cboKhachHang = mFirstKH
End Sub

Public Sub VeBanDo()
    Dim cheDo As String, rs As DAO.Recordset, srcList As String, seg As Integer
    Dim maLT As String, hLat As Double, hLng As Double, hName As String
    Dim prevLat As Double, prevLng As Double, prevName As String, ptLat As Double, ptLng As Double
    Dim curDay As String, dayIdx As Integer
    Dim bg As Long, lbl As String, idxChon As Integer, vung As String
    Dim legSteps As String, navLog As String

    CapNhatBoChon
    AnTatCa
    vung = Nz(Me!cboVung, "FULL")
    Me!imgMapFull.Visible = (vung = "FULL")
    Me!imgMapCenter.Visible = (vung = "CENTER")
    Me!imgMapSat.Visible = (vung = "SAT")

    cheDo = Nz(Me!cboCheDo, "DD_ALL")
    If (cheDo = "DV_ALL" Or cheDo = "XP_ALL") And Not IsAdmin() Then cheDo = "DD_ALL"
    srcList = """#"";""Mã"";""Tên địa điểm"";""Thông tin"""
    idxChon = 1
    navLog = ""

    If cheDo = "LT_MODE" Or Left$(cheDo, 3) = "LT:" Then
        If IsGuest() Then
            MsgW "Vui lòng đăng nhập để xem bản đồ lộ trình!", vbExclamation
            Exit Sub
        End If
        maLT = IIf(Left$(cheDo, 3) = "LT:", Mid$(cheDo, 4), Nz(Me!cboMaLT, ""))
        If maLT = "" Then
            Me!lblTomTat.Caption = "Chưa có lịch trình nào để hiển thị"
            Me!txtChiTiet = "Hiện chưa có lịch trình phù hợp cho tài khoản này."
            Me!lstBanDo.RowSource = srcList
            Exit Sub
        End If
        Dim qdLT As Double
        qdLT = CapNhatQuangDuong(maLT)
        hLat = START_LAT: hLng = START_LNG: hName = "Trung tâm Nha Trang - Dokkaebi Travel"
        Set rs = CurrentDb.OpenRecordset("SELECT lt.*, k.HoKH & ' ' & k.TenKH AS TenKhach FROM LichTrinh lt INNER JOIN KhachHang k ON lt.MaKH=k.MaKH WHERE lt.MaLT=" & SQ(maLT), dbOpenSnapshot)
        If Not rs.EOF Then
            Me!lblTomTat.Caption = "Lộ trình " & maLT & " (" & rs!TenKhach & ")" & vbCrLf & _
                Format(rs!NgayBD, "dd/mm/yy") & " - " & Format(rs!NgayKT, "dd/mm/yy") & " | " & Format(qdLT, "0.00") & " km"
            mCount = mCount + 1
            mMa(mCount) = maLT: mKind(mCount) = "LT": mLat(mCount) = hLat: mLng(mCount) = hLng: mColor(mCount) = {C_PRIMARY}
            mInfo(mCount) = "ĐIỂM XUẤT PHÁT TRUNG TÂM (H)" & vbCrLf & "• " & hName & vbCrLf & "• Lịch trình: " & maLT & " - " & rs!TenKhach & vbCrLf & "• Quãng đường tối ưu: " & Format(qdLT, "0.00") & " km"
            DatPin mCount, "H", "Xuất phát: " & hName, hLat, hLng, {C_PRIMARY}
            srcList = srcList & ";""" & mCount & """;""H"";""" & Replace(hName, """", "'") & """;""Xuất phát"""
        End If
        rs.Close

        Dim legKm As Double, gioDiVal As Variant
        prevLat = hLat: prevLng = hLng: prevName = hName: curDay = "": dayIdx = -1: seg = 0
        Set rs = CurrentDb.OpenRecordset("SELECT c.*, IIf(c.GioDen Is Null,'Chờ tối ưu',IIf(c.NgayThamQuan<Date(),'Đã tham quan','Chưa đi')) AS TrangThai, d.TenDDDV, d.ShapeDDDV, l.TenLoaiDDDV, l.ThoiLuongThamQuan, x.TenXP FROM ((ChiTietLichTrinh c INNER JOIN DiemDenDichVu d ON c.MaDDDV=d.MaDDDV) INNER JOIN LoaiDDDV l ON d.MaLoaiDDDV=l.MaLoaiDDDV) INNER JOIN XaPhuong x ON d.MaXP=x.MaXP WHERE c.MaLT=" & SQ(maLT) & " ORDER BY c.NgayThamQuan, c.GioDen, c.ThuTu", dbOpenSnapshot)
        Do While Not rs.EOF
            If mCount >= {MAX_PINS} Then Exit Do
            mCount = mCount + 1
            lbl = IIf(IsNull(rs!ThuTu), "-", CStr(rs!ThuTu))
            legSteps = ""
            legKm = 0
            ptLat = GetPointLat(rs!ShapeDDDV): ptLng = GetPointLon(rs!ShapeDDDV)
            gioDiVal = IIf(IsNull(rs!GioDen), Null, DateAdd("n", Nz(rs!ThoiLuongThamQuan, 60), rs!GioDen))
            If IsNull(rs!NgayThamQuan) Then
                bg = {C_GRAY}
            Else
                Dim dStr As String
                dStr = Nz(Format(rs!NgayThamQuan, "dd/mm/yyyy"), "0")
                If dStr <> curDay Then
                    If curDay <> "" And (prevLat <> hLat Or prevLng <> hLng) Then
                        VeLoTrinhChan seg, prevLat, prevLng, hLat, hLng, MauNgay(dayIdx), True, legSteps
                        navLog = navLog & vbCrLf & ">> Ngày " & (dayIdx + 1) & " (Về): " & prevName & " -> " & hName & vbCrLf & legSteps
                        prevLat = hLat: prevLng = hLng: prevName = hName
                    End If
                    curDay = dStr
                    dayIdx = dayIdx + 1
                End If
                bg = MauNgay(dayIdx)
                legKm = KCDuong(prevLat, prevLng, ptLat, ptLng)
                VeLoTrinhChan seg, prevLat, prevLng, ptLat, ptLng, bg, False, legSteps
                navLog = navLog & vbCrLf & ">> Ngày " & (dayIdx + 1) & " (#" & lbl & "): " & prevName & " -> " & rs!TenDDDV & vbCrLf & legSteps
                prevLat = ptLat: prevLng = ptLng: prevName = rs!TenDDDV
            End If
            mMa(mCount) = rs!MaDDDV: mKind(mCount) = "DD": mLat(mCount) = ptLat: mLng(mCount) = ptLng: mColor(mCount) = bg
            mInfo(mCount) = "CHẶNG #" & lbl & ": " & rs!TenDDDV & vbCrLf & _
                "• Ngày: " & IIf(IsNull(rs!NgayThamQuan), "(Chưa tối ưu)", Format(rs!NgayThamQuan, "dd/mm/yyyy") & " (" & Format(rs!GioDen, "hh:nn") & "-" & Format(gioDiVal, "hh:nn") & ")") & vbCrLf & _
                "• Loại: " & rs!TenLoaiDDDV & " | P." & rs!TenXP & vbCrLf & _
                "• Khoảng cách chặng: " & Format(legKm, "0.00") & " km | WKT: " & Nz(rs!ShapeDDDV, "") & vbCrLf & _
                "• Trạng thái: " & Nz(rs!TrangThai, "Chưa đi") & _
                IIf(legSteps <> "", vbCrLf & "[HƯỚNG DẪN LỐI ĐI ĐẾN ĐÂY]" & vbCrLf & legSteps, "")
            DatPin mCount, lbl, rs!TenDDDV & " (" & Format(rs!GioDen, "hh:nn") & "-" & Format(gioDiVal, "hh:nn") & ")", ptLat, ptLng, bg
            srcList = srcList & ";""" & mCount & """;""" & lbl & """;""" & Replace(rs!TenDDDV, """", "'") & """;""" & IIf(IsNull(rs!GioDen), Nz(rs!TrangThai, ""), Format(rs!NgayThamQuan, "dd/mm") & " " & Format(rs!GioDen, "hh:nn")) & """"
            rs.MoveNext
        Loop
        rs.Close
        If dayIdx >= 0 And (prevLat <> hLat Or prevLng <> hLng) Then
            VeLoTrinhChan seg, prevLat, prevLng, hLat, hLng, MauNgay(dayIdx), True, legSteps
            navLog = navLog & vbCrLf & ">> Ngày " & (dayIdx + 1) & " (Về): " & prevName & " -> " & hName & vbCrLf & legSteps
        End If
        If mCount >= 1 And navLog <> "" Then
            mInfo(1) = mInfo(1) & vbCrLf & vbCrLf & "[HƯỚNG DẪN LỐI ĐI THEO TUYẾN ĐƯỜNG]" & navLog
        End If

    ElseIf cheDo = "KH_MODE" Or Left$(cheDo, 3) = "KH:" Then
        If IsGuest() Then
            MsgW "Chế độ khách vãng lai chỉ tra cứu điểm đến chung. Vui lòng đăng nhập để xem bản đồ ĐĐDV theo lịch trình khách hàng!", vbExclamation
            Exit Sub
        End If
        Dim maKHMap As String, tenKHMap As String, cntLTs As Long
        Dim curLT As String, curStartLat As Double, curStartLng As Double, curStartName As String
        maKHMap = IIf(Left$(cheDo, 3) = "KH:", Mid$(cheDo, 4), Nz(Me!cboKhachHang, ""))
        If IsKH() And CurMaKH() <> "" Then maKHMap = CurMaKH()
        If maKHMap = "" Then
            Me!lblTomTat.Caption = "Chưa có khách hàng để hiển thị"
            Me!txtChiTiet = "Vui lòng chọn khách hàng."
            Me!lstBanDo.RowSource = srcList
            Exit Sub
        End If
        tenKHMap = Nz(DLookup("HoKH & ' ' & TenKH", "KhachHang", "MaKH=" & SQ(maKHMap)), maKHMap)
        cntLTs = DCount("*", "LichTrinh", "MaKH=" & SQ(maKHMap))
        Set rs = CurrentDb.OpenRecordset( _
            "SELECT c.MaLT, c.ThuTu, c.NgayThamQuan, c.GioDen, IIf(IsNull(c.GioDen), Null, DateAdd('n', Nz(l.ThoiLuongThamQuan,60), c.GioDen)) AS GioDi, IIf(c.GioDen Is Null,'Chờ tối ưu',IIf(c.NgayThamQuan<Date(),'Đã tham quan','Chưa đi')) AS TrangThai, " & _
            "lt.NgayBD, lt.NgayKT, " & _
            "d.MaDDDV, d.TenDDDV, d.ShapeDDDV, l.TenLoaiDDDV, x.TenXP " & _
            "FROM (((ChiTietLichTrinh c INNER JOIN LichTrinh lt ON c.MaLT=lt.MaLT) " & _
            "INNER JOIN DiemDenDichVu d ON c.MaDDDV=d.MaDDDV) " & _
            "INNER JOIN LoaiDDDV l ON d.MaLoaiDDDV=l.MaLoaiDDDV) " & _
            "INNER JOIN XaPhuong x ON d.MaXP=x.MaXP " & _
            "WHERE lt.MaKH=" & SQ(maKHMap) & " " & _
            "ORDER BY lt.NgayBD DESC, c.MaLT, Nz(c.ThuTu,999), c.NgayThamQuan, c.GioDen", dbOpenSnapshot)
        curLT = "": dayIdx = -1: seg = 0
        Do While Not rs.EOF
            If mCount >= {MAX_PINS} Then Exit Do
            ptLat = GetPointLat(rs!ShapeDDDV): ptLng = GetPointLon(rs!ShapeDDDV)
            If rs!MaLT <> curLT Then
                If curLT <> "" And (prevLat <> curStartLat Or prevLng <> curStartLng) Then
                    VeLoTrinhChan seg, prevLat, prevLng, curStartLat, curStartLng, MauNgay(dayIdx), True, legSteps
                    navLog = navLog & vbCrLf & ">> [" & curLT & "] Về điểm xuất phát:" & vbCrLf & legSteps
                End If
                curLT = rs!MaLT
                dayIdx = dayIdx + 1
                curStartLat = START_LAT: curStartLng = START_LNG
                curStartName = "Trung tâm Nha Trang (" & curLT & ")"
                prevLat = curStartLat: prevLng = curStartLng: prevName = curStartName
            End If
            mCount = mCount + 1
            bg = MauNgay(dayIdx)
            VeLoTrinhChan seg, prevLat, prevLng, ptLat, ptLng, bg, False, legSteps
            navLog = navLog & vbCrLf & ">> [" & curLT & "] " & prevName & " -> " & rs!TenDDDV & vbCrLf & legSteps
            prevLat = ptLat: prevLng = ptLng: prevName = rs!TenDDDV
            lbl = CStr(mCount)
            mMa(mCount) = rs!MaDDDV: mKind(mCount) = "DD": mLat(mCount) = ptLat: mLng(mCount) = ptLng: mColor(mCount) = bg
            mInfo(mCount) = "[" & rs!MaDDDV & "] " & rs!TenDDDV & vbCrLf & _
                "• Thuộc lịch trình: " & rs!MaLT & " (" & Format(rs!NgayBD, "dd/mm/yy") & " - " & Format(rs!NgayKT, "dd/mm/yy") & ")" & vbCrLf & _
                "• Ngày đi: " & IIf(IsNull(rs!NgayThamQuan), "(Chưa tối ưu)", Format(rs!NgayThamQuan, "dd/mm/yyyy") & " (" & Format(rs!GioDen, "hh:nn") & "-" & Format(rs!GioDi, "hh:nn") & ")") & vbCrLf & _
                "• Loại: " & rs!TenLoaiDDDV & " | P." & rs!TenXP & vbCrLf & _
                "• Tọa độ WKT: " & Nz(rs!ShapeDDDV, "") & _
                IIf(legSteps <> "", vbCrLf & "[LỐI ĐI ĐẾN ĐÂY]" & vbCrLf & legSteps, "")
            DatPin mCount, lbl, rs!MaLT & ": " & rs!TenDDDV, ptLat, ptLng, bg
            srcList = srcList & ";""" & mCount & """;""" & rs!MaDDDV & """;""" & Replace(rs!TenDDDV, """", "'") & """;""" & rs!MaLT & " - " & rs!TenXP & """"
            rs.MoveNext
        Loop
        rs.Close
        If curLT <> "" And (prevLat <> curStartLat Or prevLng <> curStartLng) Then
            VeLoTrinhChan seg, prevLat, prevLng, curStartLat, curStartLng, MauNgay(dayIdx), True, legSteps
            navLog = navLog & vbCrLf & ">> [" & curLT & "] Về điểm xuất phát:" & vbCrLf & legSteps
        End If
        If mCount = 0 Then
            Me!lblTomTat.Caption = "ĐĐDV theo lịch trình KH: " & tenKHMap & vbCrLf & "Chưa có điểm đến nào trong lịch trình."
            Me!txtChiTiet = "Khách hàng [" & maKHMap & " - " & tenKHMap & "] hiện chưa có điểm đến dịch vụ nào."
        Else
            Me!lblTomTat.Caption = "ĐĐDV theo lịch trình KH: " & tenKHMap & " (" & mCount & " điểm)" & vbCrLf & _
                "Tổng cộng " & cntLTs & " lịch trình (mỗi màu = 1 lịch trình)"
            If navLog <> "" Then
                mInfo(1) = mInfo(1) & vbCrLf & vbCrLf & "[HƯỚNG DẪN LỐI ĐI CÁC CHẶNG]" & navLog
            End If
        End If

    ElseIf cheDo = "DV_ALL" Then
        Set rs = CurrentDb.OpenRecordset("SELECT dv.*, l.TenLoaiDVDK, l.ChiPhi, x.TenXP FROM (DVDiKem dv INNER JOIN LoaiDVDK l ON dv.MaLoaiDVDK=l.MaLoaiDVDK) INNER JOIN XaPhuong x ON dv.MaXP=x.MaXP ORDER BY dv.MaDVDK", dbOpenSnapshot)
        Do While Not rs.EOF
            If mCount >= {MAX_PINS} Then Exit Do
            mCount = mCount + 1
            bg = {C_GREEN}
            lbl = Mid$(rs!MaDVDK, 3)
            ptLat = GetPointLat(rs!ShapeDVDK): ptLng = GetPointLon(rs!ShapeDVDK)
            mMa(mCount) = rs!MaDVDK: mKind(mCount) = "DV": mLat(mCount) = ptLat: mLng(mCount) = ptLng: mColor(mCount) = bg
            mInfo(mCount) = "[" & rs!MaDVDK & "] " & rs!TenDVDK & vbCrLf & "• Loại: " & rs!TenLoaiDVDK & " (" & FmtTien(rs!ChiPhi) & ")" & vbCrLf & "• Xã/Phường: " & rs!TenXP & vbCrLf & "• Tọa độ WKT: " & Nz(rs!ShapeDVDK, "")
            DatPin mCount, lbl, rs!TenDVDK & " - " & rs!TenXP, ptLat, ptLng, bg
            srcList = srcList & ";""" & mCount & """;""" & rs!MaDVDK & """;""" & Replace(rs!TenDVDK, """", "'") & """;""" & rs!TenXP & """"
            rs.MoveNext
        Loop
        rs.Close
        Me!lblTomTat.Caption = "Bản đồ đối tác Dịch vụ đi kèm (" & mCount & " ĐT)" & vbCrLf & "Dữ liệu không gian POINT WKT (R9)"

    ElseIf cheDo = "XP_ALL" Then
        Set rs = CurrentDb.OpenRecordset("SELECT MaXP, TenXP, ShapeXP FROM XaPhuong ORDER BY MaXP", dbOpenSnapshot)
        Do While Not rs.EOF
            If mCount >= {MAX_PINS} Then Exit Do
            mCount = mCount + 1
            bg = {C_PRIMARY2}
            lbl = Mid$(rs!MaXP, 3)
            ptLat = GetPolygonCentroidLat(rs!ShapeXP): ptLng = GetPolygonCentroidLon(rs!ShapeXP)
            mMa(mCount) = rs!MaXP: mKind(mCount) = "XP": mLat(mCount) = ptLat: mLng(mCount) = ptLng: mColor(mCount) = bg
            mInfo(mCount) = "[" & rs!MaXP & "] Xã/Phường " & rs!TenXP & vbCrLf & "• Tọa độ tâm đa giác: " & Format(ptLat, "0.0000") & ", " & Format(ptLng, "0.0000") & vbCrLf & "• Polygon WKT: " & Nz(rs!ShapeXP, "")
            DatPin mCount, lbl, "Phường/Xã " & rs!TenXP, ptLat, ptLng, bg
            srcList = srcList & ";""" & mCount & """;""" & rs!MaXP & """;""" & Replace(rs!TenXP, """", "'") & """;""Polygon"""
            rs.MoveNext
        Loop
        rs.Close
        Me!lblTomTat.Caption = "Bản đồ 11 Xã / Phường TP. Nha Trang" & vbCrLf & "Lớp dữ liệu không gian Polygon WKT (R10)"

    Else
        Set rs = CurrentDb.OpenRecordset("SELECT d.*, l.TenLoaiDDDV, l.ThoiLuongThamQuan, x.TenXP FROM (DiemDenDichVu d INNER JOIN LoaiDDDV l ON d.MaLoaiDDDV=l.MaLoaiDDDV) INNER JOIN XaPhuong x ON d.MaXP=x.MaXP ORDER BY d.MaDDDV", dbOpenSnapshot)
        Do While Not rs.EOF
            If mCount >= {MAX_PINS} Then Exit Do
            mCount = mCount + 1
            bg = {C_PRIMARY}
            lbl = Mid$(rs!MaDDDV, 3)
            ptLat = GetPointLat(rs!ShapeDDDV): ptLng = GetPointLon(rs!ShapeDDDV)
            mMa(mCount) = rs!MaDDDV: mKind(mCount) = "DD": mLat(mCount) = ptLat: mLng(mCount) = ptLng: mColor(mCount) = bg
            mInfo(mCount) = "[" & rs!MaDDDV & "] " & rs!TenDDDV & vbCrLf & _
                "• Loại: " & rs!TenLoaiDDDV & " (" & rs!ThoiLuongThamQuan & " phút) | Phường: " & rs!TenXP & vbCrLf & _
                "• Giờ mở: " & Format(rs!GioMo, "hh:nn") & " - " & Format(rs!GioDong, "hh:nn") & vbCrLf & _
                "• Tọa độ WKT: " & Nz(rs!ShapeDDDV, "")
            DatPin mCount, lbl, rs!MaDDDV & " - " & rs!TenDDDV, ptLat, ptLng, bg
            srcList = srcList & ";""" & mCount & """;""" & rs!MaDDDV & """;""" & Replace(rs!TenDDDV, """", "'") & """;""" & rs!TenXP & """"
            rs.MoveNext
        Loop
        rs.Close
        Me!lblTomTat.Caption = "Tổng quan Điểm đến dịch vụ TP. Nha Trang (" & mCount & " ĐĐDV)" & vbCrLf & "Xanh dương: Điểm đến | Cam: Đang chọn | Xanh lá: Trong vùng đệm"
    End If

    Me!lstBanDo.RowSource = srcList
    If mCount > 0 Then ChonPin idxChon
End Sub

Private Sub Form_Load()
    Dim arg As String, tgtLT As String, tgtKH As String
    NapDanhSachCheDo
    Me!cboVung = "FULL"
    Me!cboBanKinh = "0"
    arg = Trim$(Nz(Me.OpenArgs, ""))
    If Left$(arg, 3) = "LT:" And Not IsGuest() Then
        tgtLT = Mid$(arg, 4)
        Me!cboCheDo = "LT_MODE"
        If IsKH() And CurMaKH() <> "" Then
            If Nz(DLookup("MaKH", "LichTrinh", "MaLT=" & SQ(tgtLT)), "") <> CurMaKH() Then tgtLT = mFirstLT
        End If
        If tgtLT <> "" Then Me!cboMaLT = tgtLT Else Me!cboMaLT = mFirstLT
    ElseIf Left$(arg, 3) = "KH:" And Not IsGuest() Then
        tgtKH = Mid$(arg, 4)
        Me!cboCheDo = "KH_MODE"
        If IsKH() And CurMaKH() <> "" Then tgtKH = CurMaKH()
        If tgtKH <> "" Then Me!cboKhachHang = tgtKH Else Me!cboKhachHang = mFirstKH
    ElseIf (arg = "DV_ALL" Or arg = "XP_ALL") And IsAdmin() Then
        Me!cboCheDo = arg
    Else
        Me!cboCheDo = "DD_ALL"
    End If
    CapNhatBoChon
    VeBanDo
End Sub

Private Sub cboCheDo_AfterUpdate()
    CapNhatBoChon
    VeBanDo
End Sub
Private Sub cboMaLT_AfterUpdate(): VeBanDo: End Sub
Private Sub cboKhachHang_AfterUpdate(): VeBanDo: End Sub
Private Sub cboVung_AfterUpdate(): VeBanDo: End Sub
Private Sub cboBanKinh_AfterUpdate()
    If mSelIdx >= 1 And mSelIdx <= mCount Then ChonPin mSelIdx
End Sub
Private Sub cmdVeLai_Click(): VeBanDo: End Sub

Private Sub lstBanDo_AfterUpdate()
    If Not IsNull(Me!lstBanDo) Then ChonPin Val(Me!lstBanDo)
End Sub

Private Sub cmdMoTrinhDuyet_Click()
    Dim cheDo As String
    cheDo = Nz(Me!cboCheDo, "DD_ALL")
    If cheDo = "LT_MODE" Then
        If Nz(Me!cboMaLT, "") <> "" Then
            XuatBanDo Me!cboMaLT
        Else
            MsgW "Chưa có lịch trình nào để xuất bản đồ.", vbInformation
        End If
    ElseIf cheDo = "KH_MODE" Then
        If Nz(Me!cboKhachHang, "") <> "" Then
            XuatBanDoKhachHang Me!cboKhachHang
        Else
            MsgW "Chưa có khách hàng nào để xuất bản đồ.", vbInformation
        End If
    ElseIf Left$(cheDo, 3) = "LT:" Then
        XuatBanDo Mid$(cheDo, 4)
    ElseIf Left$(cheDo, 3) = "KH:" Then
        XuatBanDoKhachHang Mid$(cheDo, 4)
    ElseIf cheDo = "DV_ALL" And IsAdmin() Then
        XuatBanDoDVDiKem True
    ElseIf cheDo = "XP_ALL" And IsAdmin() Then
        XuatBanDoXaPhuong True
    Else
        XuatBanDoDiemDen ""
    End If
End Sub

Private Sub cmdGMap_Click()
    If mSelIdx >= 1 And mSelIdx <= mCount Then
        MoGoogleMaps mLat(mSelIdx), mLng(mSelIdx)
    End If
End Sub

Private Sub cmdMoChiTiet_Click()
    If mSelIdx < 1 Or mSelIdx > mCount Then Exit Sub
    Select Case mKind(mSelIdx)
        Case "DD": If IsAdmin() Or IsNV() Then MoForm "frmDiemDen", "MaDDDV=" & SQ(mMa(mSelIdx)) Else MoForm "frmTraCuuDiemDen", , mMa(mSelIdx)
        Case "DV": If IsAdmin() Then MoForm "frmDVDiKem", "MaDVDK=" & SQ(mMa(mSelIdx))
        Case "XP": If IsAdmin() Then MoForm "frmXaPhuong", "MaXP=" & SQ(mMa(mSelIdx))
        Case "LT": If Not IsGuest() Then MoForm "frmLichTrinh", "MaLT=" & SQ(mMa(mSelIdx))
    End Select
End Sub

Private Sub LayThamSoXuatGIS(ByRef cheDoOut As String, ByRef maOut As String)
    cheDoOut = Nz(Me!cboCheDo, "DD_ALL")
    maOut = ""
    If cheDoOut = "LT_MODE" Then
        maOut = Nz(Me!cboMaLT, "")
    ElseIf cheDoOut = "KH_MODE" Then
        maOut = Nz(Me!cboKhachHang, "")
    ElseIf Left$(cheDoOut, 3) = "LT:" Then
        maOut = Mid$(cheDoOut, 4)
        cheDoOut = "LT_MODE"
    ElseIf Left$(cheDoOut, 3) = "KH:" Then
        maOut = Mid$(cheDoOut, 4)
        cheDoOut = "KH_MODE"
    End If
End Sub

Private Sub cmdGeoJSON_Click()
    Dim cd As String, ma As String, outPath As String
    LayThamSoXuatGIS cd, ma
    outPath = XuatGeoJSON(cd, ma)
    If outPath <> "" Then MsgW "Đã xuất tệp GIS: " & outPath, vbInformation
End Sub

Private Sub cmdKML_Click()
    Dim cd As String, ma As String, outPath As String
    LayThamSoXuatGIS cd, ma
    outPath = XuatKML(cd, ma)
    If outPath <> "" Then MsgW "Đã xuất tệp GIS: " & outPath, vbInformation
End Sub

Private Sub CapNhatPinLive(ByVal la As Double, ByVal lo As Double)
    Dim px As Long, py As Long
    ToaDoTrenAnh la, lo, px, py
    With Me!cmdPinUser
        .Left = 0: .Top = 0
        .Width = {tw(0.68)}: .Height = {tw(0.52)}
        .Left = px - {tw(0.34)}
        .Top = py - {tw(0.26)}
        .Visible = True
        .ControlTipText = "Vị trí thực: " & Format(la, "0.0000") & ", " & Format(lo, "0.0000")
    End With
End Sub

Private Sub cmdLiveGps_Click()
    mLiveOn = Not mLiveOn
    If mLiveOn Then
        mLiveSeg = 1
        mLiveFrac = 0#
        If mCount >= 1 Then
            mLiveLat = mLat(1): mLiveLng = mLng(1)
        Else
            mLiveLat = 12.2451: mLiveLng = 109.1943
        End If
        CapNhatPinLive mLiveLat, mLiveLng
        Me!cmdLiveGps.Caption = "⏹ Dừng định vị"
        Me.TimerInterval = 700
    Else
        Me.TimerInterval = 0
        Me!cmdPinUser.Visible = False
        Me!cmdLiveGps.Caption = "📍 Vị trí thực"
    End If
End Sub

Private Sub Form_Timer()
    Dim aLa As Double, aLo As Double, bLa As Double, bLo As Double, nxt As Integer, un As String, mp As String
    If Not mLiveOn Then
        Me.TimerInterval = 0
        Exit Sub
    End If
    If mCount >= 2 Then
        If mLiveSeg < 1 Or mLiveSeg > mCount Then mLiveSeg = 1
        nxt = mLiveSeg + 1
        If nxt > mCount Then nxt = 1
        aLa = mLat(mLiveSeg): aLo = mLng(mLiveSeg)
        bLa = mLat(nxt): bLo = mLng(nxt)
        mLiveFrac = mLiveFrac + 0.15
        If mLiveFrac >= 1# Then
            mLiveFrac = 0#
            mLiveSeg = nxt
        End If
        mLiveLat = aLa + (bLa - aLa) * mLiveFrac
        mLiveLng = aLo + (bLo - aLo) * mLiveFrac
    Else
        mLiveLat = 12.2451 + 0.003 * Sin(Timer)
        mLiveLng = 109.1943 + 0.003 * Cos(Timer)
    End If
    CapNhatPinLive mLiveLat, mLiveLng
    Me!lblTomTat.Caption = "Vị trí thực: " & Format(mLiveLat, "0.0000") & "°N, " & Format(mLiveLng, "0.0000") & "°E"
    On Error Resume Next
    un = IIf(CurUser() <> "", CurUser(), "access")
    mp = IIf(CurMaKH() <> "", "KH:" & CurMaKH(), IIf(CurMaNV() <> "", "NV:" & CurMaNV(), "GUEST:ACCESS"))
    CurrentDb.Execute "DELETE FROM sys_ViTriLive WHERE MaPhien=" & SQ(mp)
    CurrentDb.Execute "INSERT INTO sys_ViTriLive (MaPhien, TenDangNhap, HoTen, VaiTro, ViDo, KinhDo, DoChinhXac, TocDoKmh, HuongDi, CapNhatLuc) VALUES (" & _
        SQ(mp) & "," & SQ(un) & "," & SQ(CurHoTen()) & "," & SQ(CurRole()) & "," & SqlNum(mLiveLat) & "," & SqlNum(mLiveLng) & ",8,28,0,Now())"
End Sub

Private Sub cmdPinUser_Click()
    MsgW "Vị trí hiện tại của bạn: " & Format(mLiveLat, "0.00000") & ", " & Format(mLiveLng, "0.00000"), vbInformation
End Sub

{pin_handlers}
'''
    fb.finish(code)
