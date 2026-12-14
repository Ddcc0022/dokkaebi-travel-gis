# -*- coding: utf-8 -*-
"""Ma nguon cac module VBA chuan (standard modules) cho 11 bang ERD (54 cot, 11 FK) & 15 RBTV R1-R15."""

MOD_COMMON = r'''
Option Compare Database
Option Explicit

#If VBA7 Then
Private Declare PtrSafe Function MessageBoxW Lib "user32" (ByVal hWnd As LongPtr, ByVal lpText As LongPtr, ByVal lpCaption As LongPtr, ByVal uType As Long) As Long
Private Declare PtrSafe Function CryptAcquireContextW Lib "advapi32.dll" (ByRef phProv As LongPtr, ByVal pszContainer As LongPtr, ByVal pszProvider As LongPtr, ByVal dwProvType As Long, ByVal dwFlags As Long) As Long
Private Declare PtrSafe Function CryptReleaseContext Lib "advapi32.dll" (ByVal hProv As LongPtr, ByVal dwFlags As Long) As Long
Private Declare PtrSafe Function CryptCreateHash Lib "advapi32.dll" (ByVal hProv As LongPtr, ByVal Algid As Long, ByVal hKey As LongPtr, ByVal dwFlags As Long, ByRef phHash As LongPtr) As Long
Private Declare PtrSafe Function CryptHashData Lib "advapi32.dll" (ByVal hHash As LongPtr, ByVal pbData As LongPtr, ByVal dwDataLen As Long, ByVal dwFlags As Long) As Long
Private Declare PtrSafe Function CryptGetHashParam Lib "advapi32.dll" (ByVal hHash As LongPtr, ByVal dwParam As Long, ByVal pbData As LongPtr, ByRef pdwDataLen As Long, ByVal dwFlags As Long) As Long
Private Declare PtrSafe Function CryptDestroyHash Lib "advapi32.dll" (ByVal hHash As LongPtr) As Long
Private Declare PtrSafe Function WideCharToMultiByte Lib "kernel32.dll" (ByVal CodePage As Long, ByVal dwFlags As Long, ByVal lpWideCharStr As LongPtr, ByVal cchWideChar As Long, ByVal lpMultiByteStr As LongPtr, ByVal cbMultiByte As Long, ByVal lpDefaultChar As LongPtr, ByVal lpUsedDefaultChar As LongPtr) As Long
#Else
Private Declare Function MessageBoxW Lib "user32" (ByVal hWnd As Long, ByVal lpText As Long, ByVal lpCaption As Long, ByVal uType As Long) As Long
Private Declare Function CryptAcquireContextW Lib "advapi32.dll" (ByRef phProv As Long, ByVal pszContainer As Long, ByVal pszProvider As Long, ByVal dwProvType As Long, ByVal dwFlags As Long) As Long
Private Declare Function CryptReleaseContext Lib "advapi32.dll" (ByVal hProv As Long, ByVal dwFlags As Long) As Long
Private Declare Function CryptCreateHash Lib "advapi32.dll" (ByVal hProv As Long, ByVal Algid As Long, ByVal hKey As Long, ByVal dwFlags As Long, ByRef phHash As Long) As Long
Private Declare Function CryptHashData Lib "advapi32.dll" (ByVal hHash As Long, ByVal pbData As Long, ByVal dwDataLen As Long, ByVal dwFlags As Long) As Long
Private Declare Function CryptGetHashParam Lib "advapi32.dll" (ByVal hHash As Long, ByVal dwParam As Long, ByVal pbData As Long, ByRef pdwDataLen As Long, ByVal dwFlags As Long) As Long
Private Declare Function CryptDestroyHash Lib "advapi32.dll" (ByVal hHash As Long) As Long
Private Declare Function WideCharToMultiByte Lib "kernel32.dll" (ByVal CodePage As Long, ByVal dwFlags As Long, ByVal lpWideCharStr As Long, ByVal cchWideChar As Long, ByVal lpMultiByteStr As Long, ByVal cbMultiByte As Long, ByVal lpDefaultChar As Long, ByVal lpUsedDefaultChar As Long) As Long
#End If

Public Const START_LAT As Double = 12.2451
Public Const START_LNG As Double = 109.1943
Public Const DS_BANG As String = "XaPhuong,LoaiDDDV,LoaiDVDK,LoaiNV,LoaiKH,DiemDenDichVu,DVDiKem,NhanVien,KhachHang,LichTrinh,ChiTietLichTrinh"
Public gDaBaoLoi As Boolean

' Giai ma chuoi \uXXXX -> Unicode (VBA editor chi ho tro ANSI)
Public Function UVN(ByVal s As String) As String
    Dim i As Long, r As String, c As String
    i = 1
    Do While i <= Len(s)
        c = Mid$(s, i, 1)
        If c = "\" Then
            If Mid$(s, i + 1, 1) = "u" And i + 5 <= Len(s) Then
                r = r & ChrW$(CLng("&H0" & Mid$(s, i + 2, 4)))
                i = i + 6
            Else
                r = r & c
                i = i + 1
            End If
        Else
            r = r & c
            i = i + 1
        End If
    Loop
    UVN = r
End Function

' MsgBox ho tro Unicode tieng Viet
Public Function MsgW(ByVal txt As String, Optional ByVal style As Long = vbInformation, Optional ByVal title As String = "") As Long
    If title = "" Then title = "Dokkaebi Travel"
    MsgW = MessageBoxW(Application.hWndAccessApp, StrPtr(txt), StrPtr(title), style Or &H2000&)
End Function

Public Function SQ(ByVal v As Variant) As String
    SQ = "'" & Replace(Nz(v, ""), "'", "''") & "'"
End Function

Public Function SqlDate(ByVal d As Variant) As String
    If IsNull(d) Or IsEmpty(d) Then
        SqlDate = "Null"
    Else
        SqlDate = Format(d, "\#mm\/dd\/yyyy\#")
    End If
End Function

Public Function SqlDateTime(ByVal d As Variant) As String
    If IsNull(d) Then
        SqlDateTime = "Null"
    Else
        SqlDateTime = Format(d, "\#mm\/dd\/yyyy hh\:nn\:ss\#")
    End If
End Function

Public Function SqlNum(ByVal v As Variant) As String
    Dim s As String
    If IsNull(v) Or IsEmpty(v) Then
        SqlNum = "Null"
    Else
        s = Trim$(Str$(CDbl(v)))
        If Left$(s, 1) = "." Then s = "0" & s
        If Left$(s, 2) = "-." Then s = "-0" & Mid$(s, 2)
        SqlNum = s
    End If
End Function

Public Function FmtTien(ByVal v As Variant) As String
    FmtTien = Format(Nz(v, 0), "#,##0") & " đ"
End Function

' ---------------- WKT GIS Coordinate Helpers ----------------
Public Function MakePointWkt(ByVal lat As Double, ByVal lon As Double) As String
    MakePointWkt = "POINT(" & SqlNum(Round(lon, 4)) & " " & SqlNum(Round(lat, 4)) & ")"
End Function

Public Function GetPointLon(ByVal wkt As Variant) As Double
    Dim s As String, p1 As Long, p2 As Long, arr() As String
    s = UCase$(Trim$(Nz(wkt, "")))
    If Left$(s, 6) <> "POINT(" Then Exit Function
    p1 = InStr(s, "(")
    p2 = InStr(p1 + 1, s, ")")
    If p1 = 0 Or p2 <= p1 + 1 Then Exit Function
    s = Trim$(Mid$(s, p1 + 1, p2 - p1 - 1))
    Do While InStr(s, "  ") > 0
        s = Replace(s, "  ", " ")
    Loop
    arr = Split(s, " ")
    If UBound(arr) >= 1 Then GetPointLon = Val(arr(0))
End Function

Public Function GetPointLat(ByVal wkt As Variant) As Double
    Dim s As String, p1 As Long, p2 As Long, arr() As String
    s = UCase$(Trim$(Nz(wkt, "")))
    If Left$(s, 6) <> "POINT(" Then Exit Function
    p1 = InStr(s, "(")
    p2 = InStr(p1 + 1, s, ")")
    If p1 = 0 Or p2 <= p1 + 1 Then Exit Function
    s = Trim$(Mid$(s, p1 + 1, p2 - p1 - 1))
    Do While InStr(s, "  ") > 0
        s = Replace(s, "  ", " ")
    Loop
    arr = Split(s, " ")
    If UBound(arr) >= 1 Then GetPointLat = Val(arr(1))
End Function

Public Function KiemTraToaDoPointWKT(ByVal wkt As Variant) As Boolean
    Dim s As String, la As Double, lo As Double
    s = UCase$(Trim$(Nz(wkt, "")))
    If Not (s Like "POINT(* *)") Then Exit Function
    la = GetPointLat(s)
    lo = GetPointLon(s)
    KiemTraToaDoPointWKT = (la >= 11.5 And la <= 12.6 And lo >= 108.8 And lo <= 109.6)
End Function

Public Function GetPolygonCentroidLat(ByVal wkt As Variant) As Double
    Dim s As String, p1 As Long, p2 As Long, arr() As String, i As Long, tok As String, xy() As String
    Dim sumLat As Double, cnt As Long, firstLon As Double, firstLat As Double, lastLon As Double, lastLat As Double
    s = UCase$(Trim$(Nz(wkt, "")))
    p1 = InStr(s, "((")
    If p1 = 0 Then
        GetPolygonCentroidLat = START_LAT
        Exit Function
    End If
    s = Mid$(s, p1 + 2)
    p2 = InStr(s, ")")
    If p2 > 0 Then s = Left$(s, p2 - 1)
    arr = Split(s, ",")
    For i = 0 To UBound(arr)
        tok = Trim$(arr(i))
        Do While InStr(tok, "  ") > 0
            tok = Replace(tok, "  ", " ")
        Loop
        If tok <> "" Then
            xy = Split(tok, " ")
            If UBound(xy) >= 1 Then
                lastLon = Val(xy(0)): lastLat = Val(xy(1))
                If cnt = 0 Then firstLon = lastLon: firstLat = lastLat
                sumLat = sumLat + lastLat
                cnt = cnt + 1
            End If
        End If
    Next
    If cnt > 1 And Abs(firstLon - lastLon) < 0.000001 And Abs(firstLat - lastLat) < 0.000001 Then
        sumLat = sumLat - lastLat
        cnt = cnt - 1
    End If
    If cnt > 0 Then GetPolygonCentroidLat = Round(sumLat / cnt, 4) Else GetPolygonCentroidLat = START_LAT
End Function

Public Function GetPolygonCentroidLon(ByVal wkt As Variant) As Double
    Dim s As String, p1 As Long, p2 As Long, arr() As String, i As Long, tok As String, xy() As String
    Dim sumLon As Double, cnt As Long, firstLon As Double, firstLat As Double, lastLon As Double, lastLat As Double
    s = UCase$(Trim$(Nz(wkt, "")))
    p1 = InStr(s, "((")
    If p1 = 0 Then
        GetPolygonCentroidLon = START_LNG
        Exit Function
    End If
    s = Mid$(s, p1 + 2)
    p2 = InStr(s, ")")
    If p2 > 0 Then s = Left$(s, p2 - 1)
    arr = Split(s, ",")
    For i = 0 To UBound(arr)
        tok = Trim$(arr(i))
        Do While InStr(tok, "  ") > 0
            tok = Replace(tok, "  ", " ")
        Loop
        If tok <> "" Then
            xy = Split(tok, " ")
            If UBound(xy) >= 1 Then
                lastLon = Val(xy(0)): lastLat = Val(xy(1))
                If cnt = 0 Then firstLon = lastLon: firstLat = lastLat
                sumLon = sumLon + lastLon
                cnt = cnt + 1
            End If
        End If
    Next
    If cnt > 1 And Abs(firstLon - lastLon) < 0.000001 And Abs(firstLat - lastLat) < 0.000001 Then
        sumLon = sumLon - lastLon
        cnt = cnt - 1
    End If
    If cnt > 0 Then GetPolygonCentroidLon = Round(sumLon / cnt, 4) Else GetPolygonCentroidLon = START_LNG
End Function

' ---------------- Phien dang nhap ----------------
Public Sub DatPhien(ByVal user As String, ByVal role As String, ByVal maNV As Variant, ByVal maKH As Variant, ByVal hoTen As String)
    TempVars("User") = user
    TempVars("Role") = role
    TempVars("MaNV") = Nz(maNV, "")
    TempVars("MaKH") = Nz(maKH, "")
    TempVars("HoTen") = hoTen
End Sub

Public Function XacDinhVaiTroNV(ByVal maLoaiNV As String) As String
    Dim tenLoai As String
    tenLoai = Nz(DLookup("TenLoaiNV", "LoaiNV", "MaLoaiNV=" & SQ(maLoaiNV)), "")
    If UCase$(Trim$(maLoaiNV)) = "LNV01" Or InStr(1, tenLoai, "Quản trị", vbTextCompare) > 0 Then
        XacDinhVaiTroNV = "Quản trị viên"
    Else
        XacDinhVaiTroNV = "Nhân viên"
    End If
End Function

Public Function CurUser() As String
    CurUser = Nz(TempVars("User"), "")
End Function

' ---------------- Bao mat mat khau SHA-256 (dong bo Web / Desktop / Supabase) ----------------
Public Function HashSHA256Hex(ByVal s As String) As String
#If VBA7 Then
    Dim hProv As LongPtr, hHash As LongPtr
#Else
    Dim hProv As Long, hHash As Long
#End If
    Dim buf() As Byte, nBytes As Long, outBytes(0 To 31) As Byte, outLen As Long, i As Long, res As String
    Const PROV_RSA_AES As Long = 24
    Const CRYPT_VERIFYCONTEXT As Long = &HF0000000
    Const CALG_SHA_256 As Long = &H800C&
    Const HP_HASHVAL As Long = 2

    If CryptAcquireContextW(hProv, 0, 0, PROV_RSA_AES, CRYPT_VERIFYCONTEXT) = 0 Then Exit Function
    If CryptCreateHash(hProv, CALG_SHA_256, 0, 0, hHash) <> 0 Then
        If Len(s) > 0 Then
            nBytes = WideCharToMultiByte(65001, 0, StrPtr(s), Len(s), 0, 0, 0, 0)
            If nBytes > 0 Then
                ReDim buf(0 To nBytes - 1)
                WideCharToMultiByte 65001, 0, StrPtr(s), Len(s), VarPtr(buf(0)), nBytes, 0, 0
                CryptHashData hHash, VarPtr(buf(0)), nBytes, 0
            End If
        Else
            CryptHashData hHash, 0, 0, 0
        End If
        outLen = 32
        If CryptGetHashParam(hHash, HP_HASHVAL, VarPtr(outBytes(0)), outLen, 0) <> 0 Then
            For i = 0 To outLen - 1
                res = res & Right$("0" & LCase$(Hex$(outBytes(i))), 2)
            Next
        End If
        CryptDestroyHash hHash
    End If
    CryptReleaseContext hProv, 0
    HashSHA256Hex = res
End Function

Public Function TaoSaltNgauNhien() As String
    Randomize
    TaoSaltNgauNhien = LCase$(Hex$(CLng(Rnd() * &H7FFFFFFF))) & LCase$(Hex$(CLng(Rnd() * &H7FFFFFFF)))
End Function

Public Function HashMatKhau(ByVal matKhau As String, Optional ByVal salt As String = "") As String
    If salt = "" Then salt = TaoSaltNgauNhien()
    HashMatKhau = "sha256:" & salt & ":" & HashSHA256Hex(salt & ":" & matKhau)
End Function

Public Function KiemTraMatKhau(ByVal matKhau As String, ByVal storedHash As Variant) As Boolean
    Dim raw As String, parts() As String, actual As String
    raw = Trim$(Nz(storedHash, ""))
    If matKhau = "" Or raw = "" Then Exit Function
    parts = Split(raw, ":")
    If UBound(parts) <> 2 Then Exit Function
    If parts(0) <> "sha256" Then Exit Function
    actual = HashSHA256Hex(parts(1) & ":" & matKhau)
    KiemTraMatKhau = (LCase$(actual) = LCase$(parts(2)) And actual <> "")
End Function

Public Function DoiMatKhauTK(ByVal tenDangNhap As String, ByVal matKhauCu As String, ByVal matKhauMoi As String) As String
    Dim u As String, stored As String
    u = LCase$(Trim$(tenDangNhap))
    If u = "" Or matKhauCu = "" Or matKhauMoi = "" Then
        DoiMatKhauTK = "Vui lòng nhập đầy đủ thông tin."
        Exit Function
    End If
    If Len(matKhauMoi) < 6 Then
        DoiMatKhauTK = "Mật khẩu mới phải có tối thiểu 6 ký tự."
        Exit Function
    End If
    stored = Nz(DLookup("MatKhauHash", "sys_TaiKhoan", "LCase(TenDangNhap)=" & SQ(u)), "")
    If Not KiemTraMatKhau(matKhauCu, stored) Then
        DoiMatKhauTK = "Mật khẩu hiện tại không chính xác."
        Exit Function
    End If
    CurrentDb.Execute "UPDATE sys_TaiKhoan SET MatKhauHash=" & SQ(HashMatKhau(matKhauMoi)) & " WHERE LCase(TenDangNhap)=" & SQ(u), dbFailOnError
    DoiMatKhauTK = "OK"
End Function
Public Function CurRole() As String
    CurRole = Nz(TempVars("Role"), "")
End Function
Public Function CurMaNV() As String
    CurMaNV = Nz(TempVars("MaNV"), "")
End Function
Public Function CurMaKH() As String
    CurMaKH = Nz(TempVars("MaKH"), "")
End Function
Public Function CurHoTen() As String
    CurHoTen = Nz(TempVars("HoTen"), "")
End Function
Public Function IsAdmin() As Boolean
    IsAdmin = (CurRole() = "Quản trị viên")
End Function
Public Function IsNV() As Boolean
    IsNV = (CurRole() = "Nhân viên")
End Function
Public Function IsKH() As Boolean
    IsKH = (CurRole() = "Khách hàng")
End Function
Public Function IsGuest() As Boolean
    IsGuest = (CurRole() = "" Or CurRole() = "Khách vãng lai")
End Function

' ---------------- Tien ich du lieu ----------------
Public Function NextMa(ByVal tbl As String, ByVal fld As String, ByVal prefix As String, ByVal digits As Integer) As String
    Dim rs As DAO.Recordset, n As Long, v As String
    Set rs = CurrentDb.OpenRecordset("SELECT [" & fld & "] FROM [" & tbl & "] WHERE [" & fld & "] Like '" & prefix & "*'", dbOpenSnapshot)
    Do While Not rs.EOF
        v = Mid$(rs(0), Len(prefix) + 1)
        If IsNumeric(v) Then
            If CLng(v) > n Then n = CLng(v)
        End If
        rs.MoveNext
    Loop
    rs.Close
    NextMa = prefix & Format(n + 1, String(digits, "0"))
End Function

Public Function KiemTraGmailHopLe(ByVal gm As String) As Boolean
    Dim pAt As Long
    gm = Trim$(gm)
    pAt = InStr(gm, "@")
    KiemTraGmailHopLe = (pAt > 1 And pAt < Len(gm))
End Function

' Khoang cach duong chim bay (km) - cong thuc Haversine
Public Function KC(ByVal lat1 As Variant, ByVal lng1 As Variant, ByVal lat2 As Variant, ByVal lng2 As Variant) As Double
    Const R As Double = 6371
    Const PI As Double = 3.14159265358979
    Dim dLat As Double, dLng As Double, a As Double
    If IsNull(lat1) Or IsNull(lng1) Or IsNull(lat2) Or IsNull(lng2) Then
        KC = 0
        Exit Function
    End If
    dLat = (lat2 - lat1) * PI / 180
    dLng = (lng2 - lng1) * PI / 180
    a = Sin(dLat / 2) ^ 2 + Cos(lat1 * PI / 180) * Cos(lat2 * PI / 180) * Sin(dLng / 2) ^ 2
    If a >= 1 Then a = 0.999999999
    KC = 2 * R * Atn(Sqr(a) / Sqr(1 - a))
End Function

Public Function KhoangCachKm(ByVal lat1 As Variant, ByVal lng1 As Variant, ByVal lat2 As Variant, ByVal lng2 As Variant) As Double
    KhoangCachKm = KC(lat1, lng1, lat2, lng2)
End Function

Public Function XuLyLoiDuLieu(ByVal DataErr As Integer) As Integer
    Select Case DataErr
        Case 3022
            MsgW "Dữ liệu bị trùng lặp: khóa chính, SĐT/Gmail (R7) hoặc thứ tự chặng trong cùng lịch trình (R13) đã tồn tại.", vbExclamation
        Case 3201
            MsgW "Không thể lưu: giá trị liên kết khóa ngoại không tồn tại trong bảng danh mục liên quan.", vbExclamation
        Case 3200
            MsgW "Không thể xóa/sửa: bản ghi đang được tham chiếu bởi dữ liệu khác.", vbExclamation
        Case 3314, 3162
            MsgW "Vui lòng nhập đầy đủ các trường bắt buộc.", vbExclamation
        Case 2113, 2279, 2237
            MsgW "Giá trị nhập vào không đúng kiểu dữ liệu, định dạng hoặc không có trong danh sách.", vbExclamation
        Case Else
            XuLyLoiDuLieu = acDataErrDisplay
            Exit Function
    End Select
    gDaBaoLoi = True
    XuLyLoiDuLieu = acDataErrContinue
End Function

Public Sub GhiFileUTF8(ByVal path As String, ByVal txt As String)
    Dim st As Object
    Set st = CreateObject("ADODB.Stream")
    st.Type = 2
    st.Charset = "utf-8"
    st.Open
    st.WriteText txt
    st.SaveToFile path, 2
    st.Close
End Sub

Public Function ChonFile(ByVal title As String, ByVal moTa As String, ByVal duoi As String) As String
    Dim fd As Object
    On Error GoTo EH
    Set fd = Application.FileDialog(3)
    fd.title = title
    fd.AllowMultiSelect = False
    fd.Filters.Clear
    fd.Filters.Add moTa, duoi
    If fd.Show = -1 Then ChonFile = fd.SelectedItems(1)
    Exit Function
EH:
    ChonFile = ""
End Function

Public Function ThuMucSaoLuu() As String
    Dim p As String
    p = CurrentProject.path & "\Backup"
    If Dir(p, vbDirectory) = "" Then MkDir p
    ThuMucSaoLuu = p
End Function

Public Function SaoLuuDuLieu(ByVal path As String) As Boolean
    Dim arr As Variant, i As Integer, dbB As DAO.Database
    On Error GoTo EH
    If Dir(path) <> "" Then Kill path
    Set dbB = DBEngine.CreateDatabase(path, dbLangGeneral)
    dbB.Close
    arr = Split(DS_BANG, ",")
    For i = 0 To UBound(arr)
        CurrentDb.Execute "SELECT * INTO [" & arr(i) & "] IN '" & path & "' FROM [" & arr(i) & "]", dbFailOnError
    Next
    SaoLuuDuLieu = True
    Exit Function
EH:
    MsgW "Lỗi khi sao lưu dữ liệu: " & Err.Description, vbCritical
End Function

Public Function PhucHoiDuLieu(ByVal path As String) As Boolean
    Dim arr As Variant, i As Integer, ws As DAO.Workspace, db As DAO.Database
    On Error GoTo EH
    Set ws = DBEngine.Workspaces(0)
    Set db = CurrentDb
    arr = Split(DS_BANG, ",")
    ws.BeginTrans
    For i = UBound(arr) To 0 Step -1
        db.Execute "DELETE FROM [" & arr(i) & "]", dbFailOnError
    Next
    For i = 0 To UBound(arr)
        db.Execute "INSERT INTO [" & arr(i) & "] SELECT * FROM [" & arr(i) & "] IN '" & path & "'", dbFailOnError
    Next
    ws.CommitTrans
    PhucHoiDuLieu = True
    Exit Function
EH:
    Dim m As String
    m = Err.Description
    On Error Resume Next
    ws.Rollback
    MsgW "Lỗi khi phục hồi dữ liệu (đã hoàn tác): " & m, vbCritical
End Function

Public Sub DongTatCaForm(Optional ByVal ngoaiTru As String = "")
    Dim i As Integer
    For i = Forms.Count - 1 To 0 Step -1
        If Forms(i).Name <> ngoaiTru Then DoCmd.Close acForm, Forms(i).Name
    Next
End Sub

Public Function MoForm(ByVal ten As String, Optional ByVal dieuKien As String = "", Optional ByVal thamSo As String = "", Optional ByVal hopThoai As Boolean = False) As Boolean
    On Error GoTo EH
    If CurrentProject.AllForms(ten).IsLoaded And dieuKien = "" And thamSo = "" Then
        DoCmd.SelectObject acForm, ten
        MoForm = True
        Exit Function
    End If
    If CurrentProject.AllForms(ten).IsLoaded Then DoCmd.Close acForm, ten
    If dieuKien = "" Then
        DoCmd.OpenForm ten, acNormal, , , , acWindowNormal, thamSo
    Else
        DoCmd.OpenForm ten, acNormal, , dieuKien, , acWindowNormal, thamSo
    End If
    MoForm = True
    Exit Function
EH:
    If Err.Number <> 2501 Then MsgW "Không mở được form " & ten & ": " & Err.Description, vbExclamation
End Function

Public Sub LamMoiMenu()
    On Error Resume Next
    If CurrentProject.AllForms("frmMenuChinh").IsLoaded Then Forms("frmMenuChinh").CapNhatThongKe
End Sub

Public Function LayNoiDungTroGiup(ByVal ma As Long) As String
    Select Case ma
        Case 1
            LayNoiDungTroGiup = "HỆ THỐNG TỐI ƯU HÓA LỊCH TRÌNH CÁ NHÂN – DOKKAEBI TRAVEL" & vbCrLf & _
                "Địa chỉ: 37 Tô Hiến Thành, P. Tân Lập, TP. Nha Trang | MST: 0108646416" & vbCrLf & vbCrLf & _
                "Hệ thống được chuẩn hóa theo mô hình cơ sở dữ liệu quan hệ kết hợp không gian GIS (POLYGON, POINT, LINESTRING) hỗ trợ quản lý điểm đến, đối tác dịch vụ đi kèm, khách hàng và tối ưu lộ trình du lịch tại TP. Nha Trang." & vbCrLf & vbCrLf & _
                "Người dùng đăng nhập bằng Tên đăng nhập và Mật khẩu cá nhân đã được cấp hoặc tự đăng ký tài khoản khách hàng mới."
        Case 2
            LayNoiDungTroGiup = "ĐĂNG NHẬP & PHÂN QUYỀN 4 NHÓM TÁC NHÂN:" & vbCrLf & vbCrLf & _
                "• Quản trị viên (LNV01): Quản lý hồ sơ nhân sự, sao lưu/phục hồi dữ liệu, cập nhật 7 danh mục nền tảng, quản lý điểm đến, lịch trình, xem đầy đủ 5 chế độ bản đồ GIS (Điểm đến, Lịch trình, Khách hàng, Đối tác dịch vụ & 11 Xã/Phường) và 6 chỉ tiêu thống kê." & vbCrLf & _
                "• Nhân viên (LNV02–LNV04): Quản lý hồ sơ khách hàng, nâng hạng thành viên, lập & tối ưu hóa lộ trình, xem bản đồ GIS, tra cứu gợi ý dịch vụ đi kèm, xử lý sự cố và xem báo cáo." & vbCrLf & _
                "• Khách hàng (MaKH / SĐT / Gmail): Quản lý hồ sơ cá nhân, đổi hạng thành viên, tra cứu điểm đến & xem bản đồ GIS cá nhân, tạo lịch trình mới (ẩn Mã LT đến khi lưu), tối ưu hóa và xử lý sự cố." & vbCrLf & _
                "• Người dùng vãng lai: Tra cứu điểm đến dịch vụ, xem bản đồ tổng quan TP. Nha Trang và đăng ký hồ sơ khách hàng mới."
        Case 3
            LayNoiDungTroGiup = "QUY TRÌNH LẬP & TỐI ƯU HÓA LỊCH TRÌNH:" & vbCrLf & vbCrLf & _
                "1. Mở 'Lập & Tối ưu hóa lịch trình', bấm '+ Thêm LT' để mở biểu mẫu trống (với Khách hàng, ô Mã LT ẩn hoàn toàn cho đến khi bấm Lưu), nhập Ngày bắt đầu & Ngày kết thúc (R1), bấm '✓ Lưu' để hệ thống tự cấp mã LTxxx." & vbCrLf & _
                "2. Bấm '1. Tự chọn điểm' (hoặc thêm thủ công tại bảng Chi tiết lộ trình, nhập SoLuongVeDDDV > 0 theo R12)." & vbCrLf & _
                "3. Bấm '2. TỐI ƯU LỘ TRÌNH': Thuật toán Nearest-Neighbor có khung giờ mở/đóng cửa + cải thiện 2-opt trên mạng lưới đường bộ/đường thủy thực tế Nha Trang sẽ xếp Thứ tự (R11, R13), Ngày tham quan & Giờ đến (R12), cập nhật QuangDuong & ShapeLT (R2)." & vbCrLf & _
                "4. Bấm '3. Đề xuất DV đi kèm' để chọn đối tác DVDiKem cùng Xã/Phường từ qryGoiYDVDK, nhập số lượng và lưu MaDVDK + SoLuongDVDK vào ChiTietLichTrinh (R15)." & vbCrLf & _
                "5. Bấm '4. Kiểm tra XĐ' để kiểm tra xung đột giờ và in phiếu lịch trình / Phiếu dự toán chi phí vé & DV đi kèm."
        Case 4
            LayNoiDungTroGiup = "XỬ LÝ SỰ CỐ & TÁI TỐI ƯU THỜI GIAN THỰC:" & vbCrLf & vbCrLf & _
                "Khi xảy ra thời tiết xấu, ùn tắc, điểm đến đóng cửa, trễ giờ hoặc khách đổi ý:" & vbCrLf & _
                "• Bấm '5. Báo sự cố', chọn chặng bị ảnh hưởng (MaDDDV) và phương án xử lý." & vbCrLf & _
                "• Nếu chọn điểm thay thế (cùng loại/Xã-Phường, khác điểm cũ, chưa có trong lịch trình): hệ thống thay thế điểm bị sự cố bằng điểm mới trong ChiTietLichTrinh (hoặc xóa bỏ chặng bị sự cố) rồi tùy chọn tái tối ưu lộ trình." & vbCrLf & _
                "• Toàn bộ thao tác tuân thủ R12 (ngày trong kỳ, giờ mở cửa, số vé > 0), R13 (không trùng ThuTu) và R15 (số lượng DV đi kèm > 0)."
        Case 5
            LayNoiDungTroGiup = "15 RÀNG BUỘC TOÀN VẸN PHI KHÓA (R1 – R15):" & vbCrLf & vbCrLf & _
                "• R1 (LichTrinh): NgayKT >= NgayBD." & vbCrLf & _
                "• R2 (LichTrinh): QuangDuong >= 0; khi có ShapeLT (LINESTRING) thì QuangDuong > 0." & vbCrLf & _
                "• R3 (DiemDenDichVu): GioDong > GioMo." & vbCrLf & _
                "• R4 (LoaiDVDK): ChiPhi >= 0 (kiểu CURRENCY)." & vbCrLf & _
                "• R5 (KhachHang): GioiTinh thuộc {Nam, Nữ, Khác}." & vbCrLf & _
                "• R6 (KhachHang): NgaySinh < Date()." & vbCrLf & _
                "• R7 (KhachHang): SDT duy nhất, Gmail duy nhất và chứa '@'." & vbCrLf & _
                "• R8 (LoaiDDDV): ThoiLuongThamQuan > 0 (phút)." & vbCrLf & _
                "• R9 (DiemDenDichVu, DVDiKem): ShapeDDDV / ShapeDVDK dạng POINT(KinhDo ViDo) trong TP. Nha Trang [108.8..109.6 ; 11.5..12.6]." & vbCrLf & _
                "• R10 (XaPhuong): ShapeXP dạng POLYGON có >= 4 đỉnh." & vbCrLf & _
                "• R11 (ChiTietLichTrinh): ThuTu > 0 (hoặc Null)." & vbCrLf & _
                "• R12 (ChiTietLichTrinh): NgayThamQuan trong [NgayBD, NgayKT]; GioDen trong [GioMo, GioDong]; SoLuongVeDDDV > 0 (hoặc Null)." & vbCrLf & _
                "• R13 (ChiTietLichTrinh): Cặp (MaLT, ThuTu) duy nhất (khi ThuTu khác rỗng)." & vbCrLf & _
                "• R14 (DiemDenDichVu): GiaVe >= 0 (kiểu CURRENCY)." & vbCrLf & _
                "• R15 (ChiTietLichTrinh): Khi đặt dịch vụ đi kèm (MaDVDK <> Null) thì SoLuongDVDK > 0."
        Case 6
            LayNoiDungTroGiup = "SAO LƯU & KHÔI PHỤC DỮ LIỆU:" & vbCrLf & vbCrLf & _
                "Quản trị viên mở 'Sao lưu & Khôi phục dữ liệu'. Bấm 'Sao lưu ngay' để xuất toàn bộ 11 bảng ERD ra tệp .accdb độc lập trong thư mục Backup. Khi phục hồi, hệ thống dùng Transaction tự động Rollback nếu có lỗi."
        Case Else
            LayNoiDungTroGiup = "BÁO CÁO – 6 CHỈ TIÊU THỐNG KÊ (TK01 – TK06) & IN ẤN:" & vbCrLf & vbCrLf & _
                "• TK01: Điểm đến dịch vụ theo Loại điểm đến & Xã/Phường (kèm giá vé TB)." & vbCrLf & _
                "• TK02: Đối tác dịch vụ đi kèm theo Loại dịch vụ & Xã/Phường." & vbCrLf & _
                "• TK03: Lượt lập Lịch trình & tổng quãng đường theo Nhân viên / thời gian." & vbCrLf & _
                "• TK04: Tần suất ghé thăm Điểm đến & tổng vé dự kiến (Sum(SoLuongVeDDDV))." & vbCrLf & _
                "• TK05: Cơ cấu Khách hàng theo Hạng thành viên & Giới tính." & vbCrLf & _
                "• TK06: Doanh thu dự kiến Vé tham quan & DV đi kèm theo Loại điểm đến."
    End Select
End Function
'''

MOD_CRUD = r'''
Option Compare Database
Option Explicit

' Luu ban ghi hien tai cua form; tra ve False neu khong luu duoc
Public Function CRUD_Save(frm As Form) As Boolean
    On Error GoTo EH
    gDaBaoLoi = False
    If frm.Dirty Then frm.Dirty = False
    CRUD_Save = True
    Exit Function
EH:
    CRUD_Save = False
    Select Case Err.Number
        Case 2101, 2115, 2169, 3020, 2001
        Case Else
            If Not gDaBaoLoi Then
                If XuLyLoiDuLieu(Err.Number) = acDataErrDisplay Then MsgW "Không lưu được dữ liệu: " & Err.Description, vbExclamation
            End If
    End Select
    gDaBaoLoi = False
End Function

Public Sub CRUD_Them(frm As Form, ByVal tbl As String, ByVal pk As String, ByVal prefix As String, ByVal digits As Integer, ByVal oFocus As String)
    On Error GoTo EH
    If Not CRUD_Save(frm) Then Exit Sub
    DoCmd.GoToRecord acDataForm, frm.Name, acNewRec
    If prefix <> "" Then frm(pk) = NextMa(tbl, pk, prefix, digits)
    If oFocus <> "" Then frm(oFocus).SetFocus
    Exit Sub
EH:
    MsgW "Không thể thêm mới: " & Err.Description, vbExclamation
End Sub

Public Function CRUD_Xoa(frm As Form, ByVal tbl As String, ByVal pk As String, Optional ByVal laSo As Boolean = False) As Boolean
    Dim v As Variant, w As String
    On Error GoTo EH
    If frm.NewRecord Then
        frm.Undo
        Exit Function
    End If
    v = frm(pk)
    If IsNull(v) Then Exit Function
    If MsgW("Bạn có chắc chắn muốn xóa bản ghi [" & v & "] không?" & vbCrLf & "Thao tác này không thể hoàn tác.", vbYesNo + vbQuestion + vbDefaultButton2) <> vbYes Then Exit Function
    If frm.Dirty Then frm.Undo
    If laSo Then
        w = "[" & pk & "]=" & v
    Else
        w = "[" & pk & "]=" & SQ(v)
    End If
    CurrentDb.Execute "DELETE FROM [" & tbl & "] WHERE " & w, dbFailOnError
    frm.Requery
    CRUD_Xoa = True
    MsgW "Đã xóa bản ghi [" & v & "].", vbInformation
    Exit Function
EH:
    If Err.Number = 3200 Then
        MsgW "Không thể xóa [" & v & "] vì đang có dữ liệu liên quan tham chiếu tới." & vbCrLf & "Hãy xóa hoặc chuyển các dữ liệu liên quan trước.", vbExclamation
    Else
        MsgW "Không thể xóa: " & Err.Description, vbExclamation
    End If
End Function

Public Sub CRUD_TimBanGhi(frm As Form, ByVal pk As String, ByVal v As Variant, Optional ByVal laSo As Boolean = False)
    On Error Resume Next
    If IsNull(v) Then Exit Sub
    If Not CRUD_Save(frm) Then Exit Sub
    If laSo Then
        frm.Recordset.FindFirst "[" & pk & "]=" & v
    Else
        frm.Recordset.FindFirst "[" & pk & "]=" & SQ(v)
    End If
End Sub
'''

MOD_TOIUU = r'''
Option Compare Database
Option Explicit

Public Const HE_SO_DUONG As Double = 1.3     ' he so quy doi duong chim bay -> duong bo
Public Const TOC_DO As Double = 25           ' km/h trung binh trong thanh pho
Public Const GIO_KET_THUC As Long = 1320     ' 22:00 (phut)

Private Type DiemTQ
    Ma As String
    Ten As String
    Lat As Double
    Lng As Double
    Mo As Long
    Dong As Long
    TL As Long
    Ngay As Date
    Den As Long
    Di As Long
    ThuTu As Long
    Xep As Boolean
End Type

Private Function Phut(ByVal t As Variant) As Long
    If IsNull(t) Then
        Phut = 0
    Else
        Phut = Hour(t) * 60 + Minute(t)
    End If
End Function

Private Function SqlGio(ByVal m As Long) As String
    If m > 1439 Then m = 1439
    If m < 0 Then m = 0
    SqlGio = "#" & Format(TimeSerial(m \ 60, m Mod 60, 0), "hh:nn:ss") & "#"
End Function

Public Function KCDuong(ByVal lat1 As Variant, ByVal lng1 As Variant, ByVal lat2 As Variant, ByVal lng2 As Variant) As Double
    Dim la1 As Double, ln1 As Double, la2 As Double, ln2 As Double
    If IsNull(lat1) Or IsNull(lng1) Or IsNull(lat2) Or IsNull(lng2) Or _
       IsEmpty(lat1) Or IsEmpty(lng1) Or IsEmpty(lat2) Or IsEmpty(lng2) Then
        KCDuong = 0
        Exit Function
    End If
    la1 = CDbl(lat1): ln1 = CDbl(lng1): la2 = CDbl(lat2): ln2 = CDbl(lng2)
    If la1 >= 12.1 And la1 <= 12.4 And ln1 >= 109.12 And ln1 <= 109.36 And _
       la2 >= 12.1 And la2 <= 12.4 And ln2 >= 109.12 And ln2 <= 109.36 Then
        KCDuong = RoadLegDistanceKm(la1, ln1, la2, ln2)
    Else
        KCDuong = Round(KC(la1, ln1, la2, ln2) * HE_SO_DUONG, 2)
    End If
End Function

Public Function PhutDiChuyen(ByVal km As Double) As Long
    If km <= 0 Then
        PhutDiChuyen = 0
    Else
        PhutDiChuyen = CLng(km / TOC_DO * 60 + 0.5)
        If PhutDiChuyen < 5 Then PhutDiChuyen = 5
    End If
End Function

' Mo phong 1 ngay theo trinh tu s(); tra ve False neu vi pham khung gio
Private Function MoPhong(p() As DiemTQ, s() As Long, ByVal m As Long, ByVal sLat As Double, ByVal sLng As Double, ByVal sT As Long, _
                         ByVal hLat As Double, ByVal hLng As Double, ByRef tongKm As Double, ByVal ghi As Boolean) As Boolean
    Dim j As Long, la As Double, ln As Double, t As Long, km As Double, den As Long, ok As Boolean
    la = sLat: ln = sLng: t = sT: tongKm = 0: ok = True
    For j = 0 To m - 1
        km = KCDuong(la, ln, p(s(j)).Lat, p(s(j)).Lng)
        den = t + PhutDiChuyen(km)
        If den < p(s(j)).Mo Then den = p(s(j)).Mo
        If den + p(s(j)).TL > p(s(j)).Dong Or den + p(s(j)).TL > GIO_KET_THUC Then ok = False
        If ghi Then
            p(s(j)).Den = den
            p(s(j)).Di = den + p(s(j)).TL
        End If
        tongKm = tongKm + km
        t = den + p(s(j)).TL
        la = p(s(j)).Lat: ln = p(s(j)).Lng
    Next
    tongKm = tongKm + KCDuong(la, ln, hLat, hLng)
    MoPhong = ok
End Function

' ===================================================================
' TOI UU HOA LO TRINH (Nearest-Neighbor + 2-opt, dung ShapeDDDV WKT)
' ===================================================================
Public Function ToiUuLichTrinh(ByVal maLT As String, Optional ByVal tuThoiDiem As Variant) As String
    Dim db As DAO.Database, rs As DAO.Recordset, sql As String
    Dim ngayBD As Date, ngayKT As Date, gioBD As Long, hLat As Double, hLng As Double
    Dim p() As DiemTQ, n As Long, i As Long, j As Long, k As Long
    Dim ngay As Date, t As Long, curLat As Double, curLng As Double
    Dim ngay0 As Date, t0 As Long, lat0 As Double, lng0 As Double
    Dim canhBao As String, coTD As Boolean, thuTu As Long
    Dim conLai As Long, best As Long, bestCost As Double, km As Double, den As Long, kt As Long, cost As Double, ngayMoi As Boolean
    On Error GoTo EH

    Set db = CurrentDb
    Set rs = db.OpenRecordset("SELECT NgayBD, NgayKT FROM LichTrinh WHERE MaLT=" & SQ(maLT), dbOpenSnapshot)
    If rs.EOF Then
        ToiUuLichTrinh = "Không tìm thấy lịch trình " & maLT
        Exit Function
    End If
    ngayBD = rs!NgayBD: ngayKT = rs!NgayKT
    gioBD = 480 ' 08:00
    hLat = START_LAT: hLng = START_LNG
    rs.Close

    Dim condReopt As String, condReoptNoAlias As String
    ngay = ngayBD: t = gioBD: curLat = hLat: curLng = hLng
    coTD = Not IsMissing(tuThoiDiem)
    If coTD Then coTD = Not IsNull(tuThoiDiem)
    If coTD Then
        If DateValue(tuThoiDiem) >= ngayBD Then
            ngay = DateValue(tuThoiDiem)
            If Phut(tuThoiDiem) > gioBD Then t = Phut(tuThoiDiem)
            Set rs = db.OpenRecordset("SELECT TOP 1 d.ShapeDDDV FROM ChiTietLichTrinh c INNER JOIN DiemDenDichVu d ON c.MaDDDV=d.MaDDDV " & _
                "WHERE c.MaLT=" & SQ(maLT) & " AND c.GioDen Is Not Null AND c.NgayThamQuan=" & SqlDate(ngay) & " AND c.GioDen < " & SqlGio(t) & " ORDER BY c.GioDen DESC", dbOpenSnapshot)
            If Not rs.EOF Then
                curLat = GetPointLat(rs!ShapeDDDV)
                curLng = GetPointLon(rs!ShapeDDDV)
            End If
            rs.Close
        Else
            coTD = False
        End If
    End If
    ngay0 = ngay: t0 = t: lat0 = curLat: lng0 = curLng

    If coTD Then
        condReopt = " AND (c.GioDen Is Null Or c.NgayThamQuan Is Null Or c.NgayThamQuan > " & SqlDate(ngay) & " Or (c.NgayThamQuan = " & SqlDate(ngay) & " AND c.GioDen >= " & SqlGio(t) & "))"
        condReoptNoAlias = " AND (GioDen Is Null Or NgayThamQuan Is Null Or NgayThamQuan > " & SqlDate(ngay) & " Or (NgayThamQuan = " & SqlDate(ngay) & " AND GioDen >= " & SqlGio(t) & "))"
        thuTu = Nz(DMax("ThuTu", "ChiTietLichTrinh", "MaLT=" & SQ(maLT) & " AND GioDen Is Not Null AND (NgayThamQuan < " & SqlDate(ngay) & " Or (NgayThamQuan = " & SqlDate(ngay) & " AND GioDen < " & SqlGio(t) & "))"), 0)
    Else
        condReopt = ""
        condReoptNoAlias = ""
        thuTu = 0
    End If

    sql = "SELECT c.MaDDDV, d.TenDDDV, d.ShapeDDDV, d.GioMo, d.GioDong, l.ThoiLuongThamQuan " & _
          "FROM (ChiTietLichTrinh c INNER JOIN DiemDenDichVu d ON c.MaDDDV=d.MaDDDV) INNER JOIN LoaiDDDV l ON d.MaLoaiDDDV=l.MaLoaiDDDV " & _
          "WHERE c.MaLT=" & SQ(maLT) & condReopt
    Set rs = db.OpenRecordset(sql, dbOpenSnapshot)
    n = 0
    Do While Not rs.EOF
        ReDim Preserve p(n)
        p(n).Ma = rs!MaDDDV
        p(n).Ten = rs!TenDDDV
        p(n).Lat = GetPointLat(rs!ShapeDDDV)
        p(n).Lng = GetPointLon(rs!ShapeDDDV)
        p(n).Mo = Phut(rs!GioMo)
        p(n).Dong = Phut(rs!GioDong)
        If p(n).Dong <= p(n).Mo Then p(n).Dong = 1439
        p(n).TL = Nz(rs!ThoiLuongThamQuan, 60)
        n = n + 1
        rs.MoveNext
    Loop
    rs.Close
    If n = 0 Then
        ToiUuLichTrinh = "Lịch trình chưa có điểm đến nào cần sắp xếp."
        Exit Function
    End If

    ' ---- Buoc 1: lang gieng gan nhat co khung gio ----
    conLai = n
    ngayMoi = (t = gioBD And curLat = hLat And curLng = hLng)
    Do While conLai > 0
        best = -1: bestCost = 1E+30
        For i = 0 To n - 1
            If Not p(i).Xep Then
                km = KCDuong(curLat, curLng, p(i).Lat, p(i).Lng)
                den = t + PhutDiChuyen(km)
                If den < p(i).Mo Then den = p(i).Mo
                kt = den + p(i).TL
                If kt <= p(i).Dong And kt <= GIO_KET_THUC Then
                    cost = (den - t) + km * 1.5 + IIf(p(i).Dong > kt, (p(i).Dong - kt) * 0.08, 0)
                    If cost < bestCost Then
                        bestCost = cost
                        best = i
                    End If
                End If
            End If
        Next
        If best < 0 And ngayMoi Then
            For i = 0 To n - 1
                If Not p(i).Xep Then
                    km = KCDuong(curLat, curLng, p(i).Lat, p(i).Lng)
                    If km < bestCost Then
                        bestCost = km
                        best = i
                    End If
                End If
            Next
            canhBao = canhBao & "  - " & p(best).Ten & ": khung giờ mở cửa không đủ cho thời lượng tham quan." & vbCrLf
        End If
        If best >= 0 Then
            km = KCDuong(curLat, curLng, p(best).Lat, p(best).Lng)
            den = t + PhutDiChuyen(km)
            If den < p(best).Mo Then den = p(best).Mo
            If den > p(best).Dong Then den = p(best).Mo
            thuTu = thuTu + 1
            p(best).Xep = True
            p(best).Ngay = ngay
            p(best).Den = den
            p(best).Di = den + p(best).TL
            p(best).ThuTu = thuTu
            t = p(best).Di: curLat = p(best).Lat: curLng = p(best).Lng
            conLai = conLai - 1
            ngayMoi = False
        Else
            ngay = ngay + 1: t = gioBD: curLat = hLat: curLng = hLng
            ngayMoi = True
        End If
    Loop

    ' ---- Buoc 2: cai thien tung ngay bang 2-opt ----
    Dim dd As Date, s() As Long, s2() As Long, m As Long, a As Long, b As Long, baseKm As Double, kmMoi As Double, coCaiThien As Boolean
    Dim sLat As Double, sLng As Double, sT As Long, ord() As Long, minTT As Long
    dd = ngay0
    Do While dd <= ngay
        m = 0
        ReDim s(n)
        ReDim s2(n)
        ReDim ord(n)
        For k = thuTu - n + 1 To thuTu
            For i = 0 To n - 1
                If p(i).ThuTu = k And p(i).Ngay = dd Then
                    s(m) = i
                    m = m + 1
                End If
            Next
        Next
        If m >= 3 Then
            If dd = ngay0 Then
                sLat = lat0: sLng = lng0: sT = t0
            Else
                sLat = hLat: sLng = hLng: sT = gioBD
            End If
            If MoPhong(p, s, m, sLat, sLng, sT, hLat, hLng, baseKm, False) Then
                coCaiThien = True
                Do While coCaiThien
                    coCaiThien = False
                    For a = 0 To m - 2
                        For b = a + 1 To m - 1
                            For j = 0 To m - 1
                                s2(j) = s(j)
                            Next
                            For j = 0 To b - a
                                s2(a + j) = s(b - j)
                            Next
                            If MoPhong(p, s2, m, sLat, sLng, sT, hLat, hLng, kmMoi, False) Then
                                If kmMoi < baseKm - 0.01 Then
                                    For j = 0 To m - 1
                                        s(j) = s2(j)
                                    Next
                                    baseKm = kmMoi
                                    coCaiThien = True
                                End If
                            End If
                        Next
                    Next
                Loop
                Call MoPhong(p, s, m, sLat, sLng, sT, hLat, hLng, baseKm, True)
                minTT = p(s(0)).ThuTu
                For j = 0 To m - 1
                    If p(s(j)).ThuTu < minTT Then minTT = p(s(j)).ThuTu
                Next
                For j = 0 To m - 1
                    p(s(j)).ThuTu = minTT + j
                Next
            End If
        End If
        dd = dd + 1
    Loop

    ' ---- Ghi ket qua (xoa ThuTu tam thoi de tranh trung lap R13 khi hoan doi) ----
    db.Execute "UPDATE ChiTietLichTrinh SET ThuTu=Null WHERE MaLT=" & SQ(maLT) & condReoptNoAlias, dbFailOnError
    For i = 0 To n - 1
        db.Execute "UPDATE ChiTietLichTrinh SET ThuTu=" & p(i).ThuTu & ", NgayThamQuan=" & SqlDate(p(i).Ngay) & _
            ", GioDen=" & SqlGio(p(i).Den) & _
            " WHERE MaLT=" & SQ(maLT) & " AND MaDDDV=" & SQ(p(i).Ma), dbFailOnError
        If p(i).Ngay > ngayKT Then canhBao = canhBao & "  - " & p(i).Ten & ": vượt quá ngày kết thúc (" & Format(p(i).Ngay, "dd/mm/yyyy") & ")." & vbCrLf
    Next
    Dim tong As Double
    tong = CapNhatQuangDuong(maLT)

    Dim kq As String
    kq = "Đã tối ưu hóa " & n & " điểm đến (" & (ngay - ngay0 + 1) & " ngày)." & vbCrLf & _
         "Tổng quãng đường tối ưu: " & Format(tong, "0.00") & " km." & vbCrLf
    If coTD Then kq = "TÁI TỐI ƯU từ " & Format(ngay0, "dd/mm/yyyy") & " " & Format(TimeSerial(t0 \ 60, t0 Mod 60, 0), "hh:nn") & vbCrLf & kq
    If canhBao <> "" Then kq = kq & vbCrLf & "CẢNH BÁO:" & vbCrLf & canhBao
    ToiUuLichTrinh = kq
    Exit Function
EH:
    ToiUuLichTrinh = "Lỗi tối ưu hóa: " & Err.Description
End Function

' Tinh lai tong quang duong (LichTrinh.QuangDuong) & Polyline (LichTrinh.ShapeLT) - R2
Public Function CapNhatQuangDuong(ByVal maLT As String) As Double
    Dim db As DAO.Database, rs As DAO.Recordset, hLat As Double, hLng As Double
    Dim la As Double, ln As Double, ptLat As Double, ptLng As Double, ng As Variant
    Dim km As Double, tong As Double, shp As String, cnt As Long
    Set db = CurrentDb
    hLat = START_LAT: hLng = START_LNG
    la = hLat: ln = hLng: ng = Null: cnt = 0
    shp = SqlNum(hLng) & " " & SqlNum(hLat)
    Set rs = db.OpenRecordset("SELECT c.MaDDDV, c.NgayThamQuan, d.ShapeDDDV FROM ChiTietLichTrinh c INNER JOIN DiemDenDichVu d ON c.MaDDDV=d.MaDDDV " & _
        "WHERE c.MaLT=" & SQ(maLT) & " AND c.NgayThamQuan Is Not Null ORDER BY c.NgayThamQuan, c.GioDen, c.ThuTu", dbOpenSnapshot)
    Do While Not rs.EOF
        ptLat = GetPointLat(rs!ShapeDDDV)
        ptLng = GetPointLon(rs!ShapeDDDV)
        If Not IsNull(ng) Then
            If ng <> rs!NgayThamQuan Then
                tong = tong + KCDuong(la, ln, hLat, hLng)
                la = hLat: ln = hLng
                shp = shp & ", " & SqlNum(hLng) & " " & SqlNum(hLat)
            End If
        End If
        km = KCDuong(la, ln, ptLat, ptLng)
        tong = tong + km
        la = ptLat: ln = ptLng: ng = rs!NgayThamQuan
        shp = shp & ", " & SqlNum(ln) & " " & SqlNum(la)
        cnt = cnt + 1
        rs.MoveNext
    Loop
    rs.Close
    If cnt > 0 Then
        tong = tong + KCDuong(la, ln, hLat, hLng)
        tong = Round(tong, 2)
        If tong <= 0 Then tong = 0.01
        shp = "LINESTRING(" & shp & ", " & SqlNum(hLng) & " " & SqlNum(hLat) & ")"
        db.Execute "UPDATE LichTrinh SET QuangDuong=" & SqlNum(tong) & ", ShapeLT=" & SQ(shp) & " WHERE MaLT=" & SQ(maLT), dbFailOnError
    Else
        tong = 0
        db.Execute "UPDATE LichTrinh SET QuangDuong=0, ShapeLT=Null WHERE MaLT=" & SQ(maLT), dbFailOnError
    End If
    CapNhatQuangDuong = tong
End Function

Public Function TongTienVe(ByVal maLT As Variant) As Currency
    Dim rs As DAO.Recordset
    If IsNull(maLT) Or Trim$(Nz(maLT, "")) = "" Then Exit Function
    Set rs = CurrentDb.OpenRecordset( _
        "SELECT Sum(Nz(c.SoLuongVeDDDV, 1) * Nz(d.GiaVe, 0)) AS T " & _
        "FROM ChiTietLichTrinh c INNER JOIN DiemDenDichVu d ON c.MaDDDV=d.MaDDDV " & _
        "WHERE c.MaLT=" & SQ(maLT), dbOpenSnapshot)
    If Not rs.EOF Then TongTienVe = Nz(rs!T, 0)
    rs.Close
End Function

Public Function TongTienDVDK(ByVal maLT As Variant) As Currency
    Dim rs As DAO.Recordset
    If IsNull(maLT) Or Trim$(Nz(maLT, "")) = "" Then Exit Function
    Set rs = CurrentDb.OpenRecordset( _
        "SELECT Sum(IIf(IsNull(c.MaDVDK), 0, Nz(c.SoLuongDVDK, 0) * Nz(l.ChiPhi, 0))) AS T " & _
        "FROM (ChiTietLichTrinh c INNER JOIN DVDiKem dv ON c.MaDVDK=dv.MaDVDK) INNER JOIN LoaiDVDK l ON dv.MaLoaiDVDK=l.MaLoaiDVDK " & _
        "WHERE c.MaLT=" & SQ(maLT), dbOpenSnapshot)
    If Not rs.EOF Then TongTienDVDK = Nz(rs!T, 0)
    rs.Close
End Function

Public Function TongChiPhi(ByVal maLT As Variant) As Currency
    TongChiPhi = TongTienVe(maLT) + TongTienDVDK(maLT)
End Function

Public Function TongThoiGianLT(ByVal maLT As Variant) As Long
    Dim rs As DAO.Recordset
    If IsNull(maLT) Or Trim$(Nz(maLT, "")) = "" Then Exit Function
    Set rs = CurrentDb.OpenRecordset( _
        "SELECT Sum(Nz(l.ThoiLuongThamQuan, 0)) AS T " & _
        "FROM (ChiTietLichTrinh c INNER JOIN DiemDenDichVu d ON c.MaDDDV=d.MaDDDV) " & _
        "INNER JOIN LoaiDDDV l ON d.MaLoaiDDDV=l.MaLoaiDDDV " & _
        "WHERE c.MaLT=" & SQ(maLT), dbOpenSnapshot)
    If Not rs.EOF Then TongThoiGianLT = Nz(rs!T, 0)
    rs.Close
End Function

Public Function GoiYDVDKText(ByVal maLT As Variant) As String
    Dim rs As DAO.Recordset, out As String, cnt As Long
    If IsNull(maLT) Or Trim$(Nz(maLT, "")) = "" Then Exit Function
    Set rs = CurrentDb.OpenRecordset( _
        "SELECT TOP 10 TenDDDV, TenDVDK, TenLoaiDVDK, TenXP, ChiPhi, KhoangCachKm " & _
        "FROM qryGoiYDVDK WHERE MaLT=" & SQ(maLT) & " ORDER BY KhoangCachKm, ChiPhi", dbOpenSnapshot)
    Do While Not rs.EOF
        cnt = cnt + 1
        out = out & cnt & ". " & rs!TenDVDK & " [" & rs!TenLoaiDVDK & " - " & rs!TenXP & "]  |  " & _
              "Gần: " & rs!TenDDDV & " (" & Format(Nz(rs!KhoangCachKm, 0), "0.00") & " km)  |  " & _
              "Giá tham khảo: " & FmtTien(rs!ChiPhi) & vbCrLf
        rs.MoveNext
    Loop
    rs.Close
    If cnt = 0 Then
        GoiYDVDKText = "(Chưa có gợi ý dịch vụ đi kèm cùng Xã/Phường cho lịch trình này.)"
    Else
        GoiYDVDKText = out
    End If
End Function

Public Function GiaDVDK(ByVal maDV As Variant) As Currency
    Dim rs As DAO.Recordset
    If IsNull(maDV) Or Trim$(Nz(maDV, "")) = "" Then Exit Function
    Set rs = CurrentDb.OpenRecordset("SELECT l.ChiPhi FROM DVDiKem d INNER JOIN LoaiDVDK l ON d.MaLoaiDVDK=l.MaLoaiDVDK WHERE d.MaDVDK=" & SQ(maDV), dbOpenSnapshot)
    If Not rs.EOF Then GiaDVDK = Nz(rs!ChiPhi, 0)
    rs.Close
End Function

' R12 helper: kiem tra ngay tham quan nam trong khoang [NgayBD, NgayKT] cua LichTrinh
Public Function KiemTraNgayTrongKyLT(ByVal maLT As String, ByVal ngayTQ As Variant) As Boolean
    Dim bd As Variant, kt As Variant
    If IsNull(ngayTQ) Or Trim$(maLT) = "" Then
        KiemTraNgayTrongKyLT = True
        Exit Function
    End If
    bd = DLookup("NgayBD", "LichTrinh", "MaLT=" & SQ(maLT))
    kt = DLookup("NgayKT", "LichTrinh", "MaLT=" & SQ(maLT))
    If IsNull(bd) Or IsNull(kt) Then
        KiemTraNgayTrongKyLT = True
    Else
        KiemTraNgayTrongKyLT = (DateValue(ngayTQ) >= DateValue(bd) And DateValue(ngayTQ) <= DateValue(kt))
    End If
End Function

' R12 helper: kiem tra gio den nam trong khung gio mo/dong cua [GioMo, GioDong]
Public Function KiemTraGioDenTrongGioMo(ByVal maDDDV As String, ByVal gioDen As Variant) As Boolean
    Dim gm As Variant, gd As Variant
    If IsNull(gioDen) Or Trim$(maDDDV) = "" Then
        KiemTraGioDenTrongGioMo = True
        Exit Function
    End If
    gm = DLookup("GioMo", "DiemDenDichVu", "MaDDDV=" & SQ(maDDDV))
    gd = DLookup("GioDong", "DiemDenDichVu", "MaDDDV=" & SQ(maDDDV))
    If IsNull(gm) Or IsNull(gd) Then
        KiemTraGioDenTrongGioMo = True
    Else
        KiemTraGioDenTrongGioMo = (TimeValue(gioDen) >= TimeValue(gm) And TimeValue(gioDen) <= TimeValue(gd))
    End If
End Function

' ===================================================================
' CANH BAO XUNG DOT GIO & RANG BUOC R11 - R15
' ===================================================================
Public Function KiemTraXungDot(ByVal maLT As String) As String
    Dim rs As DAO.Recordset, kq As String, ngayBD As Date, ngayKT As Date
    Dim prevNgay As Variant, prevDi As Variant, ten As String
    ngayBD = DLookup("NgayBD", "LichTrinh", "MaLT=" & SQ(maLT))
    ngayKT = DLookup("NgayKT", "LichTrinh", "MaLT=" & SQ(maLT))
    prevNgay = Null
    Set rs = CurrentDb.OpenRecordset( _
        "SELECT c.*, d.TenDDDV, d.GioMo, d.GioDong, l.ThoiLuongThamQuan " & _
        "FROM (ChiTietLichTrinh c INNER JOIN DiemDenDichVu d ON c.MaDDDV=d.MaDDDV) " & _
        "INNER JOIN LoaiDDDV l ON d.MaLoaiDDDV=l.MaLoaiDDDV " & _
        "WHERE c.MaLT=" & SQ(maLT) & " ORDER BY c.NgayThamQuan, c.GioDen, c.ThuTu", dbOpenSnapshot)
    Do While Not rs.EOF
        ten = rs!TenDDDV
        If Not IsNull(rs!SoLuongVeDDDV) And Nz(rs!SoLuongVeDDDV, 0) <= 0 Then
            kq = kq & "  - R12 (" & ten & "): số lượng vé điểm đến phải > 0." & vbCrLf
        End If
        If Not IsNull(rs!MaDVDK) And Nz(rs!SoLuongDVDK, 0) <= 0 Then
            kq = kq & "  - R15 (" & ten & "): đã chọn dịch vụ đi kèm nên số lượng DV đi kèm phải > 0." & vbCrLf
        End If
        If IsNull(rs!NgayThamQuan) Or IsNull(rs!GioDen) Then
            kq = kq & "  - " & ten & ": chưa được xếp lịch (hãy bấm Tối ưu hóa lộ trình)." & vbCrLf
        Else
            Dim gDi As Variant
            gDi = DateAdd("n", Nz(rs!ThoiLuongThamQuan, 60), rs!GioDen)
            If Not IsNull(rs!GioMo) And Not IsNull(rs!GioDong) Then
                If rs!GioDen < rs!GioMo Or gDi > rs!GioDong Then
                    kq = kq & "  - R12 (" & ten & "): thời gian " & Format(rs!GioDen, "hh:nn") & "-" & Format(gDi, "hh:nn") & _
                         " nằm ngoài giờ mở cửa (" & Format(rs!GioMo, "hh:nn") & "-" & Format(rs!GioDong, "hh:nn") & ")." & vbCrLf
                End If
            End If
            If rs!NgayThamQuan < ngayBD Or rs!NgayThamQuan > ngayKT Then
                kq = kq & "  - R12 (" & ten & "): ngày tham quan " & Format(rs!NgayThamQuan, "dd/mm/yyyy") & " nằm ngoài thời gian chuyến đi." & vbCrLf
            End If
            If Not IsNull(prevNgay) Then
                If prevNgay = rs!NgayThamQuan And rs!GioDen < prevDi Then
                    kq = kq & "  - " & ten & ": trùng giờ với điểm đến trước đó." & vbCrLf
                End If
            End If
            If gDi > TimeSerial(GIO_KET_THUC \ 60, 0, 0) Then kq = kq & "  - " & ten & ": kết thúc quá muộn (sau 22:00)." & vbCrLf
            prevNgay = rs!NgayThamQuan: prevDi = gDi
        End If
        rs.MoveNext
    Loop
    rs.Close
    KiemTraXungDot = kq
End Function

' ===================================================================
' Tu dong chon diem den da dang theo loai & gan trung tam Nha Trang nhat
' ===================================================================
Public Function TuDongChonDiemDen(ByVal maLT As String, ByVal soDiemNgay As Integer) As Long
    Dim db As DAO.Database, rs As DAO.Recordset, soNgay As Long, can As Long
    Dim hLat As Double, hLng As Double, ma() As String, loai() As String, distArr() As Double, dung() As Boolean, n As Long
    Dim types() As String, nt As Long, i As Long, j As Long, r As Long, them As Long, vong As Long, best As Long
    Set db = CurrentDb
    Set rs = db.OpenRecordset("SELECT NgayBD, NgayKT FROM LichTrinh WHERE MaLT=" & SQ(maLT), dbOpenSnapshot)
    If rs.EOF Then Exit Function
    soNgay = rs!NgayKT - rs!NgayBD + 1
    rs.Close
    hLat = START_LAT: hLng = START_LNG
    can = soNgay * soDiemNgay - DCount("*", "ChiTietLichTrinh", "MaLT=" & SQ(maLT))
    If can <= 0 Then Exit Function
    Set rs = db.OpenRecordset("SELECT MaDDDV, MaLoaiDDDV, ShapeDDDV FROM DiemDenDichVu WHERE MaDDDV NOT IN (SELECT MaDDDV FROM ChiTietLichTrinh WHERE MaLT=" & SQ(maLT) & ")", dbOpenSnapshot)
    n = 0
    Do While Not rs.EOF
        ReDim Preserve ma(n): ReDim Preserve loai(n): ReDim Preserve distArr(n): ReDim Preserve dung(n)
        ma(n) = rs!MaDDDV: loai(n) = rs!MaLoaiDDDV
        distArr(n) = KC(hLat, hLng, GetPointLat(rs!ShapeDDDV), GetPointLon(rs!ShapeDDDV))
        dung(n) = False
        n = n + 1
        rs.MoveNext
    Loop
    rs.Close
    If n = 0 Then Exit Function
    nt = 0
    Set rs = db.OpenRecordset("SELECT MaLoaiDDDV FROM LoaiDDDV ORDER BY MaLoaiDDDV", dbOpenSnapshot)
    Do While Not rs.EOF
        ReDim Preserve types(nt): types(nt) = rs!MaLoaiDDDV: nt = nt + 1
        rs.MoveNext
    Loop
    rs.Close
    them = 0
    For vong = 1 To 50
        For r = 0 To nt - 1
            If them >= can Then Exit For
            best = -1
            For i = 0 To n - 1
                If Not dung(i) And loai(i) = types(r) Then
                    If best < 0 Then
                        best = i
                    ElseIf distArr(i) < distArr(best) Then
                        best = i
                    End If
                End If
            Next
            If best >= 0 Then
                dung(best) = True
                db.Execute "INSERT INTO ChiTietLichTrinh (MaDDDV, MaLT, SoLuongVeDDDV) VALUES (" & SQ(ma(best)) & "," & SQ(maLT) & ",1)", dbFailOnError
                them = them + 1
            End If
        Next
        If them >= can Then Exit For
        j = 0
        For i = 0 To n - 1
            If Not dung(i) Then j = j + 1
        Next
        If j = 0 Then Exit For
    Next
    TuDongChonDiemDen = them
End Function

' ===================================================================
' Ban do truc quan (Leaflet + 5 lop GIS)
' ===================================================================
Private Function JsS(ByVal s As Variant) As String
    JsS = "'" & Replace(Replace(Replace(Nz(s, ""), "\", "\\"), "'", "\'"), vbCrLf, " ") & "'"
End Function

Private Function JsStrLines(ByVal s As Variant) As String
    Dim t As String
    t = Replace(Nz(s, ""), "\", "\\")
    t = Replace(t, "'", "\'")
    t = Replace(t, vbCrLf, "\n")
    t = Replace(t, vbCr, "\n")
    t = Replace(t, vbLf, "\n")
    JsStrLines = "'" & t & "'"
End Function

Private Function DayHexColor(ByVal idx As Integer) As String
    Select Case idx Mod 7
        Case 0: DayHexColor = "#e6194b"
        Case 1: DayHexColor = "#3cb44b"
        Case 2: DayHexColor = "#4363d8"
        Case 3: DayHexColor = "#f58231"
        Case 4: DayHexColor = "#911eb4"
        Case 5: DayHexColor = "#008080"
        Case Else: DayHexColor = "#f032e6"
    End Select
End Function

Private Function TripHexColor(ByVal idx As Integer) As String
    Select Case idx Mod 6
        Case 0: TripHexColor = "#E11D48"
        Case 1: TripHexColor = "#0284C7"
        Case 2: TripHexColor = "#0D9488"
        Case 3: TripHexColor = "#F59E0B"
        Case 4: TripHexColor = "#8E44AD"
        Case Else: TripHexColor = "#0B2545"
    End Select
End Function

' ===================================================================
' Phan tich khong gian GIS thuc te (Point-in-Polygon, Buffer, GeoJSON, KML)
' ===================================================================
Private Function WktRingToPoints(ByVal wkt As String, ByRef xs() As Double, ByRef ys() As Double) As Long
    Dim s As String, p1 As Long, p2 As Long, arr() As String, i As Long, tok As String, xy() As String, n As Long
    s = UCase$(Trim$(wkt))
    p1 = InStr(s, "((")
    If p1 = 0 Then Exit Function
    s = Mid$(s, p1 + 2)
    p2 = InStr(s, ")")
    If p2 > 0 Then s = Left$(s, p2 - 1)
    arr = Split(s, ",")
    n = 0
    For i = 0 To UBound(arr)
        tok = Trim$(arr(i))
        Do While InStr(tok, "  ") > 0
            tok = Replace(tok, "  ", " ")
        Loop
        If tok <> "" Then
            xy = Split(tok, " ")
            If UBound(xy) >= 1 Then
                ReDim Preserve xs(n)
                ReDim Preserve ys(n)
                xs(n) = Val(xy(0)) ' KinhDo (lng)
                ys(n) = Val(xy(1)) ' ViDo (lat)
                n = n + 1
            End If
        End If
    Next
    WktRingToPoints = n
End Function

Public Function DiemTrongDaGiacWKT(ByVal lat As Double, ByVal lng As Double, ByVal wkt As String) As Boolean
    Dim xs() As Double, ys() As Double, n As Long, i As Long, j As Long, inside As Boolean, dy As Double
    n = WktRingToPoints(wkt, xs, ys)
    If n < 3 Then Exit Function
    inside = False
    j = n - 1
    For i = 0 To n - 1
        If ((ys(i) > lat) <> (ys(j) > lat)) Then
            dy = ys(j) - ys(i)
            If Abs(dy) < 0.000000000001# Then dy = 0.000000000001#
            If lng < (xs(j) - xs(i)) * (lat - ys(i)) / dy + xs(i) Then
                inside = Not inside
            End If
        End If
        j = i
    Next
    DiemTrongDaGiacWKT = inside
End Function

Public Function TimXaPhuongTheoToaDo(ByVal lat As Double, ByVal lng As Double) As String
    Dim rs As DAO.Recordset
    Set rs = CurrentDb.OpenRecordset("SELECT MaXP, ShapeXP FROM XaPhuong ORDER BY MaXP", dbOpenSnapshot)
    Do While Not rs.EOF
        If DiemTrongDaGiacWKT(lat, lng, Nz(rs!ShapeXP, "")) Then
            TimXaPhuongTheoToaDo = Nz(rs!MaXP, "")
            rs.Close
            Exit Function
        End If
        rs.MoveNext
    Loop
    rs.Close
    TimXaPhuongTheoToaDo = ""
End Function

Public Function PhanTichVungDemText(ByVal lat As Double, ByVal lng As Double, ByVal banKinhKm As Double, ByVal gomDV As Boolean) As String
    Dim rs As DAO.Recordset, dKm As Double, ptLat As Double, ptLng As Double
    Dim distArr() As Double, lineArr() As String, kindArr() As String
    Dim n As Long, i As Long, j As Long, tmpD As Double, tmpL As String, tmpK As String
    Dim cntDD As Long, cntDV As Long, xpMa As String, xpTen As String, xpTxt As String, out As String

    If banKinhKm <= 0 Then Exit Function
    n = 0
    Set rs = CurrentDb.OpenRecordset( _
        "SELECT d.MaDDDV, d.TenDDDV, d.ShapeDDDV, l.TenLoaiDDDV, x.TenXP " & _
        "FROM (DiemDenDichVu d INNER JOIN LoaiDDDV l ON d.MaLoaiDDDV=l.MaLoaiDDDV) INNER JOIN XaPhuong x ON d.MaXP=x.MaXP ORDER BY d.MaDDDV", dbOpenSnapshot)
    Do While Not rs.EOF
        ptLat = GetPointLat(rs!ShapeDDDV): ptLng = GetPointLon(rs!ShapeDDDV)
        dKm = KC(lat, lng, ptLat, ptLng)
        If dKm <= banKinhKm Then
            ReDim Preserve distArr(n): ReDim Preserve lineArr(n): ReDim Preserve kindArr(n)
            distArr(n) = dKm
            kindArr(n) = "DD"
            lineArr(n) = "[" & rs!MaDDDV & "] " & rs!TenDDDV & " (" & Format(dKm, "0.00") & " km | " & rs!TenLoaiDDDV & " | " & rs!TenXP & ")"
            n = n + 1
            cntDD = cntDD + 1
        End If
        rs.MoveNext
    Loop
    rs.Close

    If gomDV And IsAdmin() Then
        Set rs = CurrentDb.OpenRecordset( _
            "SELECT dv.MaDVDK, dv.TenDVDK, dv.ShapeDVDK, l.TenLoaiDVDK, x.TenXP " & _
            "FROM (DVDiKem dv INNER JOIN LoaiDVDK l ON dv.MaLoaiDVDK=l.MaLoaiDVDK) INNER JOIN XaPhuong x ON dv.MaXP=x.MaXP ORDER BY dv.MaDVDK", dbOpenSnapshot)
        Do While Not rs.EOF
            ptLat = GetPointLat(rs!ShapeDVDK): ptLng = GetPointLon(rs!ShapeDVDK)
            dKm = KC(lat, lng, ptLat, ptLng)
            If dKm <= banKinhKm Then
                ReDim Preserve distArr(n): ReDim Preserve lineArr(n): ReDim Preserve kindArr(n)
                distArr(n) = dKm
                kindArr(n) = "DV"
                lineArr(n) = "[DV:" & rs!MaDVDK & "] " & rs!TenDVDK & " (" & Format(dKm, "0.00") & " km | " & rs!TenLoaiDVDK & " | " & rs!TenXP & ")"
                n = n + 1
                cntDV = cntDV + 1
            End If
            rs.MoveNext
        Loop
        rs.Close
    End If

    For i = 0 To n - 2
        For j = i + 1 To n - 1
            If distArr(j) < distArr(i) Then
                tmpD = distArr(i): distArr(i) = distArr(j): distArr(j) = tmpD
                tmpL = lineArr(i): lineArr(i) = lineArr(j): lineArr(j) = tmpL
                tmpK = kindArr(i): kindArr(i) = kindArr(j): kindArr(j) = tmpK
            End If
        Next
    Next

    xpMa = TimXaPhuongTheoToaDo(lat, lng)
    If xpMa <> "" Then
        xpTen = Nz(DLookup("TenXP", "XaPhuong", "MaXP=" & SQ(xpMa)), xpMa)
        xpTxt = xpMa & " - " & xpTen
    Else
        xpTxt = "Ngoài ranh giới 11 Xã/Phường"
    End If

    out = "[PHÂN TÍCH VÙNG ĐỆM GIS - BÁN KÍNH " & SqlNum(banKinhKm) & " km]" & vbCrLf & _
          "• Đơn vị hành chính chứa tọa độ: " & xpTxt & vbCrLf & _
          "• Số đối tượng trong bán kính: " & n & " (" & cntDD & " ĐĐDV" & IIf(gomDV And IsAdmin(), ", " & cntDV & " ĐT DV", "") & ")" & vbCrLf
    If n = 0 Then
        out = out & "  (Không có đối tượng nào trong vùng đệm này.)"
    Else
        For i = 0 To n - 1
            out = out & "  " & (i + 1) & ". " & lineArr(i) & vbCrLf
        Next
    End If
    PhanTichVungDemText = out
End Function

Private Sub GhiFileUTF8NoBOM(ByVal path As String, ByVal txt As String)
    Dim st As Object, bin As Object
    Set st = CreateObject("ADODB.Stream")
    st.Type = 2
    st.Charset = "utf-8"
    st.Open
    st.WriteText txt
    st.Position = 0
    st.Type = 1
    If st.Size > 3 Then st.Position = 3
    Set bin = CreateObject("ADODB.Stream")
    bin.Type = 1
    bin.Open
    st.CopyTo bin
    bin.SaveToFile path, 2
    bin.Close
    st.Close
End Sub

Private Function JsonEsc(ByVal s As Variant) As String
    Dim t As String
    t = Replace(Nz(s, ""), "\", "\\")
    t = Replace(t, """", "\""")
    t = Replace(t, vbCrLf, "\n")
    t = Replace(t, vbCr, "\n")
    t = Replace(t, vbLf, "\n")
    t = Replace(t, vbTab, " ")
    JsonEsc = """" & t & """"
End Function

Private Function XmlEsc(ByVal s As Variant) As String
    Dim t As String
    t = Nz(s, "")
    t = Replace(t, "&", "&amp;")
    t = Replace(t, "<", "&lt;")
    t = Replace(t, ">", "&gt;")
    t = Replace(t, """", "&quot;")
    t = Replace(t, "'", "&apos;")
    XmlEsc = t
End Function

Private Function ChuanHoaCheDoGIS(ByRef cheDo As String, ByRef maThamSo As String) As Boolean
    Dim ownerKH As String
    cheDo = Trim$(cheDo)
    maThamSo = Trim$(maThamSo)
    If cheDo = "" Then cheDo = "DD_ALL"
    If Left$(cheDo, 3) = "LT:" Then
        maThamSo = Mid$(cheDo, 4)
        cheDo = "LT_MODE"
    ElseIf Left$(cheDo, 3) = "KH:" Then
        maThamSo = Mid$(cheDo, 4)
        cheDo = "KH_MODE"
    End If

    If (cheDo = "DV_ALL" Or cheDo = "XP_ALL") And Not IsAdmin() Then
        MsgW "Chỉ Quản trị viên mới được xuất lớp dữ liệu GIS này!", vbExclamation
        Exit Function
    End If
    If IsGuest() And cheDo <> "DD_ALL" Then
        MsgW "Khách vãng lai chỉ được phép xuất dữ liệu Điểm đến công khai (DD_ALL)!", vbExclamation
        Exit Function
    End If
    If IsKH() And CurMaKH() <> "" Then
        If cheDo = "KH_MODE" Then maThamSo = CurMaKH()
        If cheDo = "LT_MODE" And maThamSo <> "" Then
            ownerKH = Nz(DLookup("MaKH", "LichTrinh", "MaLT=" & SQ(maThamSo)), "")
            If ownerKH <> CurMaKH() Then
                MsgW "Bạn chỉ được xuất dữ liệu lịch trình của chính mình!", vbExclamation
                Exit Function
            End If
        End If
    End If
    ChuanHoaCheDoGIS = True
End Function

Private Function WktPolygonToGeoJsonCoords(ByVal wkt As String) As String
    Dim xs() As Double, ys() As Double, n As Long, i As Long, out As String
    n = WktRingToPoints(wkt, xs, ys)
    If n < 3 Then
        WktPolygonToGeoJsonCoords = "[]"
        Exit Function
    End If
    out = "[["
    For i = 0 To n - 1
        If i > 0 Then out = out & ","
        out = out & "[" & SqlNum(xs(i)) & "," & SqlNum(ys(i)) & "]"
    Next
    WktPolygonToGeoJsonCoords = out & "]]"
End Function

Private Function WktPolygonToKmlCoords(ByVal wkt As String) As String
    Dim xs() As Double, ys() As Double, n As Long, i As Long, out As String
    n = WktRingToPoints(wkt, xs, ys)
    For i = 0 To n - 1
        If i > 0 Then out = out & " "
        out = out & SqlNum(xs(i)) & "," & SqlNum(ys(i)) & ",0"
    Next
    WktPolygonToKmlCoords = out
End Function

Private Function PtsToGeoJsonLine(ByVal semiPts As String) As String
    Dim arr() As String, i As Long, item As String, xy() As String, out As String
    arr = Split(semiPts, ";")
    out = "["
    For i = 0 To UBound(arr)
        item = Trim$(arr(i))
        If InStr(item, ",") > 0 Then
            xy = Split(item, ",")
            If UBound(xy) >= 1 Then
                If out <> "[" Then out = out & ","
                out = out & "[" & SqlNum(Val(Trim$(xy(1)))) & "," & SqlNum(Val(Trim$(xy(0)))) & "]"
            End If
        End If
    Next
    PtsToGeoJsonLine = out & "]"
End Function

Private Function PtsToKmlLine(ByVal semiPts As String) As String
    Dim arr() As String, i As Long, item As String, xy() As String, out As String
    arr = Split(semiPts, ";")
    For i = 0 To UBound(arr)
        item = Trim$(arr(i))
        If InStr(item, ",") > 0 Then
            xy = Split(item, ",")
            If UBound(xy) >= 1 Then
                If out <> "" Then out = out & " "
                out = out & SqlNum(Val(Trim$(xy(1)))) & "," & SqlNum(Val(Trim$(xy(0)))) & ",0"
            End If
        End If
    Next
    PtsToKmlLine = out
End Function

Private Sub AppendRoadLegGeoJSON(ByVal lat1 As Double, ByVal lng1 As Double, ByVal lat2 As Double, ByVal lng2 As Double, _
                                 ByVal mau As String, ByVal isRet As Boolean, ByVal legLbl As String, ByVal dayLbl As String, _
                                 ByRef feats As String, ByRef hasFeat As Boolean)
    Dim rPts As String, rModes As String, rSteps As String, rKm As Double
    Dim subArr() As String, modeArr() As String, si As Long, subMode As String, lineCoords As String, f As String
    RoadRouteLeg lat1, lng1, lat2, lng2, rPts, rModes, rSteps, rKm
    subArr = Split(rPts, "|")
    modeArr = Split(rModes, "|")
    For si = 0 To UBound(subArr)
        If Trim$(subArr(si)) <> "" Then
            lineCoords = PtsToGeoJsonLine(subArr(si))
            If lineCoords <> "[]" And InStr(lineCoords, "],[") > 0 Then
                subMode = "road"
                If si <= UBound(modeArr) Then
                    If Trim$(modeArr(si)) <> "" Then subMode = LCase$(Trim$(modeArr(si)))
                End If
                f = "{""type"":""Feature"",""geometry"":{""type"":""LineString"",""coordinates"":" & lineCoords & "}," & _
                    """properties"":{""layer"":""TuyenDuong"",""name"":" & JsonEsc(legLbl) & ",""day"":" & JsonEsc(dayLbl) & _
                    ",""mode"":" & JsonEsc(subMode) & ",""km"":" & SqlNum(Round(rKm, 2)) & ",""return"":" & IIf(isRet, "true", "false") & _
                    ",""color"":" & JsonEsc(mau) & "}}"
                feats = feats & IIf(hasFeat, "," & vbLf, "") & f
                hasFeat = True
            End If
        End If
    Next
End Sub

Private Sub AppendRoadLegKML(ByVal lat1 As Double, ByVal lng1 As Double, ByVal lat2 As Double, ByVal lng2 As Double, _
                             ByVal isRet As Boolean, ByVal legLbl As String, ByVal dayLbl As String, ByRef routePm As String)
    Dim rPts As String, rModes As String, rSteps As String, rKm As Double
    Dim subArr() As String, modeArr() As String, si As Long, subMode As String, kCoords As String
    RoadRouteLeg lat1, lng1, lat2, lng2, rPts, rModes, rSteps, rKm
    subArr = Split(rPts, "|")
    modeArr = Split(rModes, "|")
    For si = 0 To UBound(subArr)
        If Trim$(subArr(si)) <> "" Then
            kCoords = PtsToKmlLine(subArr(si))
            If InStr(kCoords, " ") > 0 Then
                subMode = "road"
                If si <= UBound(modeArr) Then
                    If Trim$(modeArr(si)) <> "" Then subMode = LCase$(Trim$(modeArr(si)))
                End If
                routePm = routePm & "      <Placemark><name>" & XmlEsc(legLbl) & "</name>" & _
                          "<description>" & XmlEsc(dayLbl & " | " & subMode & " | " & Format(rKm, "0.00") & " km" & IIf(isRet, " (Quay về)", "")) & "</description>" & _
                          "<styleUrl>#routeStyle</styleUrl><LineString><tessellate>1</tessellate><coordinates>" & kCoords & "</coordinates></LineString></Placemark>" & vbLf
            End If
        End If
    Next
End Sub

Public Function XuatGeoJSON(ByVal cheDo As String, Optional ByVal maThamSo As String = "") As String
    Dim rs As DAO.Recordset, feats As String, hasFeat As Boolean, f As String, coords As String
    Dim outPath As String, safeMode As String, hLat As Double, hLng As Double, hName As String
    Dim ptLat As Double, ptLng As Double, centLat As Double, centLng As Double
    Dim prevLat As Double, prevLng As Double, prevName As String, curDay As String, dStr As String, dayIdx As Integer
    Dim curLT As String, curStartLat As Double, curStartLng As Double, curStartName As String, tripIdx As Integer
    On Error GoTo EH

    If Not ChuanHoaCheDoGIS(cheDo, maThamSo) Then Exit Function
    feats = ""
    hasFeat = False

    ' 1. Lop 11 Xa/Phuong (Polygon thuc te)
    Set rs = CurrentDb.OpenRecordset("SELECT MaXP, TenXP, ShapeXP FROM XaPhuong ORDER BY MaXP", dbOpenSnapshot)
    Do While Not rs.EOF
        coords = WktPolygonToGeoJsonCoords(Nz(rs!ShapeXP, ""))
        centLat = GetPolygonCentroidLat(rs!ShapeXP): centLng = GetPolygonCentroidLon(rs!ShapeXP)
        If coords <> "[]" Then
            f = "{""type"":""Feature"",""geometry"":{""type"":""Polygon"",""coordinates"":" & coords & "}," & _
                """properties"":{""layer"":""XaPhuong"",""ma"":" & JsonEsc(rs!MaXP) & ",""ten"":" & JsonEsc(rs!TenXP) & _
                ",""lat"":" & SqlNum(centLat) & ",""lng"":" & SqlNum(centLng) & "}}"
            feats = feats & IIf(hasFeat, "," & vbLf, "") & f
            hasFeat = True
        End If
        If cheDo = "XP_ALL" Then
            f = "{""type"":""Feature"",""geometry"":{""type"":""Point"",""coordinates"":[" & SqlNum(centLng) & "," & SqlNum(centLat) & "]}," & _
                """properties"":{""layer"":""TamXaPhuong"",""ma"":" & JsonEsc(rs!MaXP) & ",""ten"":" & JsonEsc(rs!TenXP) & "}}"
            feats = feats & IIf(hasFeat, "," & vbLf, "") & f
            hasFeat = True
        End If
        rs.MoveNext
    Loop
    rs.Close

    ' 2. Cac lop Point & LineString theo che do
    If cheDo = "LT_MODE" And maThamSo <> "" Then
        Set rs = CurrentDb.OpenRecordset("SELECT lt.*, k.HoKH & ' ' & k.TenKH AS TenKhach FROM LichTrinh lt INNER JOIN KhachHang k ON lt.MaKH=k.MaKH WHERE lt.MaLT=" & SQ(maThamSo), dbOpenSnapshot)
        If Not rs.EOF Then
            hLat = START_LAT: hLng = START_LNG: hName = "Trung tâm Nha Trang - Dokkaebi Travel"
            f = "{""type"":""Feature"",""geometry"":{""type"":""Point"",""coordinates"":[" & SqlNum(hLng) & "," & SqlNum(hLat) & "]}," & _
                """properties"":{""layer"":""DiemXuatPhat"",""ma"":" & JsonEsc(maThamSo) & ",""ten"":" & JsonEsc(hName) & ",""khach"":" & JsonEsc(rs!TenKhach) & "}}"
            feats = feats & IIf(hasFeat, "," & vbLf, "") & f
            hasFeat = True
        Else
            rs.Close
            Exit Function
        End If
        rs.Close

        prevLat = hLat: prevLng = hLng: prevName = hName: curDay = "": dayIdx = -1
        Set rs = CurrentDb.OpenRecordset("SELECT c.*, IIf(c.GioDen Is Null,'Chờ tối ưu',IIf(c.NgayThamQuan<Date(),'Đã tham quan','Chưa đi')) AS TrangThai, d.TenDDDV, d.ShapeDDDV, l.TenLoaiDDDV, x.TenXP FROM ((ChiTietLichTrinh c INNER JOIN DiemDenDichVu d ON c.MaDDDV=d.MaDDDV) INNER JOIN LoaiDDDV l ON d.MaLoaiDDDV=l.MaLoaiDDDV) INNER JOIN XaPhuong x ON d.MaXP=x.MaXP WHERE c.MaLT=" & SQ(maThamSo) & " ORDER BY c.NgayThamQuan, c.GioDen, c.ThuTu", dbOpenSnapshot)
        Do While Not rs.EOF
            dStr = Nz(Format(rs!NgayThamQuan, "dd/mm/yyyy"), "")
            ptLat = GetPointLat(rs!ShapeDDDV): ptLng = GetPointLon(rs!ShapeDDDV)
            f = "{""type"":""Feature"",""geometry"":{""type"":""Point"",""coordinates"":[" & SqlNum(ptLng) & "," & SqlNum(ptLat) & "]}," & _
                """properties"":{""layer"":""DiemDen"",""ma"":" & JsonEsc(rs!MaDDDV) & ",""ten"":" & JsonEsc(rs!TenDDDV) & _
                ",""thuTu"":" & Nz(rs!ThuTu, 0) & ",""ngay"":" & JsonEsc(dStr) & ",""loai"":" & JsonEsc(rs!TenLoaiDDDV) & _
                ",""xaPhuong"":" & JsonEsc(rs!TenXP) & ",""trangThai"":" & JsonEsc(rs!TrangThai) & "}}"
            feats = feats & IIf(hasFeat, "," & vbLf, "") & f
            hasFeat = True
            If Not IsNull(rs!NgayThamQuan) Then
                If dStr <> curDay Then
                    If curDay <> "" And (prevLat <> hLat Or prevLng <> hLng) Then
                        AppendRoadLegGeoJSON prevLat, prevLng, hLat, hLng, DayHexColor(dayIdx), True, prevName & " -> Về trung tâm", "Ngày " & curDay, feats, hasFeat
                        prevLat = hLat: prevLng = hLng: prevName = hName
                    End If
                    curDay = dStr
                    dayIdx = dayIdx + 1
                End If
                AppendRoadLegGeoJSON prevLat, prevLng, ptLat, ptLng, DayHexColor(dayIdx), False, prevName & " -> #" & Nz(rs!ThuTu, 0) & " " & rs!TenDDDV, "Ngày " & dStr, feats, hasFeat
                prevLat = ptLat: prevLng = ptLng: prevName = rs!TenDDDV
            End If
            rs.MoveNext
        Loop
        rs.Close
        If dayIdx >= 0 And (prevLat <> hLat Or prevLng <> hLng) Then
            AppendRoadLegGeoJSON prevLat, prevLng, hLat, hLng, DayHexColor(dayIdx), True, prevName & " -> Về trung tâm", "Ngày " & curDay, feats, hasFeat
        End If

    ElseIf cheDo = "KH_MODE" And maThamSo <> "" Then
        Set rs = CurrentDb.OpenRecordset( _
            "SELECT c.MaLT, c.ThuTu, c.NgayThamQuan, d.MaDDDV, d.TenDDDV, d.ShapeDDDV, l.TenLoaiDDDV, x.TenXP " & _
            "FROM (((ChiTietLichTrinh c INNER JOIN LichTrinh lt ON c.MaLT=lt.MaLT) INNER JOIN DiemDenDichVu d ON c.MaDDDV=d.MaDDDV) " & _
            "INNER JOIN LoaiDDDV l ON d.MaLoaiDDDV=l.MaLoaiDDDV) INNER JOIN XaPhuong x ON d.MaXP=x.MaXP " & _
            "WHERE lt.MaKH=" & SQ(maThamSo) & " " & _
            "ORDER BY lt.NgayBD DESC, c.MaLT, Nz(c.ThuTu,999), c.NgayThamQuan, c.GioDen", dbOpenSnapshot)
        curLT = "": tripIdx = -1
        Do While Not rs.EOF
            ptLat = GetPointLat(rs!ShapeDDDV): ptLng = GetPointLon(rs!ShapeDDDV)
            If rs!MaLT <> curLT Then
                If curLT <> "" And (prevLat <> curStartLat Or prevLng <> curStartLng) Then
                    AppendRoadLegGeoJSON prevLat, prevLng, curStartLat, curStartLng, TripHexColor(tripIdx), True, "[" & curLT & "] " & prevName & " -> Về trung tâm", curLT, feats, hasFeat
                End If
                curLT = rs!MaLT: tripIdx = tripIdx + 1
                curStartLat = START_LAT: curStartLng = START_LNG
                curStartName = "Trung tâm Nha Trang (" & curLT & ")"
                prevLat = curStartLat: prevLng = curStartLng: prevName = curStartName
                f = "{""type"":""Feature"",""geometry"":{""type"":""Point"",""coordinates"":[" & SqlNum(curStartLng) & "," & SqlNum(curStartLat) & "]}," & _
                    """properties"":{""layer"":""DiemXuatPhat"",""ma"":" & JsonEsc(curLT) & ",""ten"":" & JsonEsc(curStartName) & "}}"
                feats = feats & IIf(hasFeat, "," & vbLf, "") & f
                hasFeat = True
            End If
            f = "{""type"":""Feature"",""geometry"":{""type"":""Point"",""coordinates"":[" & SqlNum(ptLng) & "," & SqlNum(ptLat) & "]}," & _
                """properties"":{""layer"":""DiemDen"",""ma"":" & JsonEsc(rs!MaDDDV) & ",""ten"":" & JsonEsc(rs!TenDDDV) & _
                ",""maLT"":" & JsonEsc(rs!MaLT) & ",""loai"":" & JsonEsc(rs!TenLoaiDDDV) & ",""xaPhuong"":" & JsonEsc(rs!TenXP) & "}}"
            feats = feats & IIf(hasFeat, "," & vbLf, "") & f
            hasFeat = True
            AppendRoadLegGeoJSON prevLat, prevLng, ptLat, ptLng, TripHexColor(tripIdx), False, "[" & curLT & "] " & prevName & " -> " & rs!TenDDDV, curLT, feats, hasFeat
            prevLat = ptLat: prevLng = ptLng: prevName = rs!TenDDDV
            rs.MoveNext
        Loop
        rs.Close
        If curLT <> "" And (prevLat <> curStartLat Or prevLng <> curStartLng) Then
            AppendRoadLegGeoJSON prevLat, prevLng, curStartLat, curStartLng, TripHexColor(tripIdx), True, "[" & curLT & "] " & prevName & " -> Về trung tâm", curLT, feats, hasFeat
        End If

    ElseIf cheDo = "DV_ALL" Then
        Set rs = CurrentDb.OpenRecordset("SELECT dv.*, l.TenLoaiDVDK, l.ChiPhi, x.TenXP FROM (DVDiKem dv INNER JOIN LoaiDVDK l ON dv.MaLoaiDVDK=l.MaLoaiDVDK) INNER JOIN XaPhuong x ON dv.MaXP=x.MaXP ORDER BY dv.MaDVDK", dbOpenSnapshot)
        Do While Not rs.EOF
            ptLat = GetPointLat(rs!ShapeDVDK): ptLng = GetPointLon(rs!ShapeDVDK)
            f = "{""type"":""Feature"",""geometry"":{""type"":""Point"",""coordinates"":[" & SqlNum(ptLng) & "," & SqlNum(ptLat) & "]}," & _
                """properties"":{""layer"":""DVDiKem"",""ma"":" & JsonEsc(rs!MaDVDK) & ",""ten"":" & JsonEsc(rs!TenDVDK) & _
                ",""loai"":" & JsonEsc(rs!TenLoaiDVDK) & ",""xaPhuong"":" & JsonEsc(rs!TenXP) & ",""chiPhi"":" & SqlNum(Nz(rs!ChiPhi, 0)) & "}}"
            feats = feats & IIf(hasFeat, "," & vbLf, "") & f
            hasFeat = True
            rs.MoveNext
        Loop
        rs.Close

    ElseIf cheDo <> "XP_ALL" Then
        Set rs = CurrentDb.OpenRecordset("SELECT d.*, l.TenLoaiDDDV, x.TenXP FROM (DiemDenDichVu d INNER JOIN LoaiDDDV l ON d.MaLoaiDDDV=l.MaLoaiDDDV) INNER JOIN XaPhuong x ON d.MaXP=x.MaXP ORDER BY d.MaDDDV", dbOpenSnapshot)
        Do While Not rs.EOF
            ptLat = GetPointLat(rs!ShapeDDDV): ptLng = GetPointLon(rs!ShapeDDDV)
            f = "{""type"":""Feature"",""geometry"":{""type"":""Point"",""coordinates"":[" & SqlNum(ptLng) & "," & SqlNum(ptLat) & "]}," & _
                """properties"":{""layer"":""DiemDen"",""ma"":" & JsonEsc(rs!MaDDDV) & ",""ten"":" & JsonEsc(rs!TenDDDV) & _
                ",""loai"":" & JsonEsc(rs!TenLoaiDDDV) & ",""xaPhuong"":" & JsonEsc(rs!TenXP) & "}}"
            feats = feats & IIf(hasFeat, "," & vbLf, "") & f
            hasFeat = True
            rs.MoveNext
        Loop
        rs.Close
    End If

    safeMode = Replace(cheDo, ":", "_")
    outPath = CurrentProject.path & "\DokkaebiGIS_" & safeMode & ".geojson"
    GhiFileUTF8NoBOM outPath, "{""type"":""FeatureCollection"",""name"":" & JsonEsc("DokkaebiGIS_" & safeMode) & ",""features"":[" & vbLf & feats & vbLf & "]}"
    XuatGeoJSON = outPath
    Exit Function
EH:
    MsgW "Lỗi xuất GeoJSON: " & Err.Description, vbExclamation
End Function

Public Function XuatKML(ByVal cheDo As String, Optional ByVal maThamSo As String = "") As String
    Dim rs As DAO.Recordset, wardPm As String, ptPm As String, routePm As String, kCoords As String
    Dim outPath As String, safeMode As String, hLat As Double, hLng As Double, hName As String
    Dim ptLat As Double, ptLng As Double, centLat As Double, centLng As Double
    Dim prevLat As Double, prevLng As Double, prevName As String, curDay As String, dStr As String, dayIdx As Integer
    Dim curLT As String, curStartLat As Double, curStartLng As Double, curStartName As String, tripIdx As Integer
    Dim kml As String
    On Error GoTo EH

    If Not ChuanHoaCheDoGIS(cheDo, maThamSo) Then Exit Function
    wardPm = "": ptPm = "": routePm = ""

    Set rs = CurrentDb.OpenRecordset("SELECT MaXP, TenXP, ShapeXP FROM XaPhuong ORDER BY MaXP", dbOpenSnapshot)
    Do While Not rs.EOF
        kCoords = WktPolygonToKmlCoords(Nz(rs!ShapeXP, ""))
        If kCoords <> "" Then
            wardPm = wardPm & "      <Placemark><name>" & XmlEsc(rs!MaXP & " - " & rs!TenXP) & "</name>" & _
                     "<styleUrl>#wardStyle</styleUrl><Polygon><outerBoundaryIs><LinearRing><coordinates>" & kCoords & "</coordinates></LinearRing></outerBoundaryIs></Polygon></Placemark>" & vbLf
        End If
        If cheDo = "XP_ALL" Then
            centLat = GetPolygonCentroidLat(rs!ShapeXP): centLng = GetPolygonCentroidLon(rs!ShapeXP)
            ptPm = ptPm & "      <Placemark><name>" & XmlEsc(rs!MaXP & " - " & rs!TenXP) & "</name>" & _
                   "<styleUrl>#ptStyle</styleUrl><Point><coordinates>" & SqlNum(centLng) & "," & SqlNum(centLat) & ",0</coordinates></Point></Placemark>" & vbLf
        End If
        rs.MoveNext
    Loop
    rs.Close

    If cheDo = "LT_MODE" And maThamSo <> "" Then
        Set rs = CurrentDb.OpenRecordset("SELECT lt.*, k.HoKH & ' ' & k.TenKH AS TenKhach FROM LichTrinh lt INNER JOIN KhachHang k ON lt.MaKH=k.MaKH WHERE lt.MaLT=" & SQ(maThamSo), dbOpenSnapshot)
        If Not rs.EOF Then
            hLat = START_LAT: hLng = START_LNG: hName = "Trung tâm Nha Trang - Dokkaebi Travel"
            ptPm = ptPm & "      <Placemark><name>" & XmlEsc("H - " & hName) & "</name><description>" & XmlEsc("Lịch trình " & maThamSo & " - " & rs!TenKhach) & "</description>" & _
                   "<styleUrl>#ptStyle</styleUrl><Point><coordinates>" & SqlNum(hLng) & "," & SqlNum(hLat) & ",0</coordinates></Point></Placemark>" & vbLf
        Else
            rs.Close
            Exit Function
        End If
        rs.Close

        prevLat = hLat: prevLng = hLng: prevName = hName: curDay = "": dayIdx = -1
        Set rs = CurrentDb.OpenRecordset("SELECT c.*, IIf(c.GioDen Is Null,'Chờ tối ưu',IIf(c.NgayThamQuan<Date(),'Đã tham quan','Chưa đi')) AS TrangThai, d.TenDDDV, d.ShapeDDDV, l.TenLoaiDDDV, x.TenXP FROM ((ChiTietLichTrinh c INNER JOIN DiemDenDichVu d ON c.MaDDDV=d.MaDDDV) INNER JOIN LoaiDDDV l ON d.MaLoaiDDDV=l.MaLoaiDDDV) INNER JOIN XaPhuong x ON d.MaXP=x.MaXP WHERE c.MaLT=" & SQ(maThamSo) & " ORDER BY c.NgayThamQuan, c.GioDen, c.ThuTu", dbOpenSnapshot)
        Do While Not rs.EOF
            dStr = Nz(Format(rs!NgayThamQuan, "dd/mm/yyyy"), "")
            ptLat = GetPointLat(rs!ShapeDDDV): ptLng = GetPointLon(rs!ShapeDDDV)
            ptPm = ptPm & "      <Placemark><name>" & XmlEsc("#" & Nz(rs!ThuTu, 0) & " " & rs!TenDDDV) & "</name>" & _
                   "<description>" & XmlEsc(rs!TenLoaiDDDV & " | " & rs!TenXP & " | " & dStr & " | " & Nz(rs!TrangThai, "")) & "</description>" & _
                   "<styleUrl>#ptStyle</styleUrl><Point><coordinates>" & SqlNum(ptLng) & "," & SqlNum(ptLat) & ",0</coordinates></Point></Placemark>" & vbLf
            If Not IsNull(rs!NgayThamQuan) Then
                If dStr <> curDay Then
                    If curDay <> "" And (prevLat <> hLat Or prevLng <> hLng) Then
                        AppendRoadLegKML prevLat, prevLng, hLat, hLng, True, prevName & " -> Về trung tâm", "Ngày " & curDay, routePm
                        prevLat = hLat: prevLng = hLng: prevName = hName
                    End If
                    curDay = dStr
                    dayIdx = dayIdx + 1
                End If
                AppendRoadLegKML prevLat, prevLng, ptLat, ptLng, False, prevName & " -> #" & Nz(rs!ThuTu, 0) & " " & rs!TenDDDV, "Ngày " & dStr, routePm
                prevLat = ptLat: prevLng = ptLng: prevName = rs!TenDDDV
            End If
            rs.MoveNext
        Loop
        rs.Close
        If dayIdx >= 0 And (prevLat <> hLat Or prevLng <> hLng) Then
            AppendRoadLegKML prevLat, prevLng, hLat, hLng, True, prevName & " -> Về trung tâm", "Ngày " & curDay, routePm
        End If

    ElseIf cheDo = "KH_MODE" And maThamSo <> "" Then
        Set rs = CurrentDb.OpenRecordset( _
            "SELECT c.MaLT, c.ThuTu, d.MaDDDV, d.TenDDDV, d.ShapeDDDV, l.TenLoaiDDDV, x.TenXP " & _
            "FROM (((ChiTietLichTrinh c INNER JOIN LichTrinh lt ON c.MaLT=lt.MaLT) INNER JOIN DiemDenDichVu d ON c.MaDDDV=d.MaDDDV) " & _
            "INNER JOIN LoaiDDDV l ON d.MaLoaiDDDV=l.MaLoaiDDDV) INNER JOIN XaPhuong x ON d.MaXP=x.MaXP " & _
            "WHERE lt.MaKH=" & SQ(maThamSo) & " " & _
            "ORDER BY lt.NgayBD DESC, c.MaLT, Nz(c.ThuTu,999), c.NgayThamQuan, c.GioDen", dbOpenSnapshot)
        curLT = "": tripIdx = -1
        Do While Not rs.EOF
            ptLat = GetPointLat(rs!ShapeDDDV): ptLng = GetPointLon(rs!ShapeDDDV)
            If rs!MaLT <> curLT Then
                If curLT <> "" And (prevLat <> curStartLat Or prevLng <> curStartLng) Then
                    AppendRoadLegKML prevLat, prevLng, curStartLat, curStartLng, True, "[" & curLT & "] " & prevName & " -> Về trung tâm", curLT, routePm
                End If
                curLT = rs!MaLT: tripIdx = tripIdx + 1
                curStartLat = START_LAT: curStartLng = START_LNG
                curStartName = "Trung tâm Nha Trang (" & curLT & ")"
                prevLat = curStartLat: prevLng = curStartLng: prevName = curStartName
                ptPm = ptPm & "      <Placemark><name>" & XmlEsc(curLT & " - " & curStartName) & "</name>" & _
                       "<styleUrl>#ptStyle</styleUrl><Point><coordinates>" & SqlNum(curStartLng) & "," & SqlNum(curStartLat) & ",0</coordinates></Point></Placemark>" & vbLf
            End If
            ptPm = ptPm & "      <Placemark><name>" & XmlEsc(rs!MaDDDV & " - " & rs!TenDDDV) & "</name>" & _
                   "<description>" & XmlEsc(rs!MaLT & " | " & rs!TenLoaiDDDV & " | " & rs!TenXP) & "</description>" & _
                   "<styleUrl>#ptStyle</styleUrl><Point><coordinates>" & SqlNum(ptLng) & "," & SqlNum(ptLat) & ",0</coordinates></Point></Placemark>" & vbLf
            AppendRoadLegKML prevLat, prevLng, ptLat, ptLng, False, "[" & curLT & "] " & prevName & " -> " & rs!TenDDDV, curLT, routePm
            prevLat = ptLat: prevLng = ptLng: prevName = rs!TenDDDV
            rs.MoveNext
        Loop
        rs.Close
        If curLT <> "" And (prevLat <> curStartLat Or prevLng <> curStartLng) Then
            AppendRoadLegKML prevLat, prevLng, curStartLat, curStartLng, True, "[" & curLT & "] " & prevName & " -> Về trung tâm", curLT, routePm
        End If

    ElseIf cheDo = "DV_ALL" Then
        Set rs = CurrentDb.OpenRecordset("SELECT dv.*, l.TenLoaiDVDK, l.ChiPhi, x.TenXP FROM (DVDiKem dv INNER JOIN LoaiDVDK l ON dv.MaLoaiDVDK=l.MaLoaiDVDK) INNER JOIN XaPhuong x ON dv.MaXP=x.MaXP ORDER BY dv.MaDVDK", dbOpenSnapshot)
        Do While Not rs.EOF
            ptLat = GetPointLat(rs!ShapeDVDK): ptLng = GetPointLon(rs!ShapeDVDK)
            ptPm = ptPm & "      <Placemark><name>" & XmlEsc(rs!MaDVDK & " - " & rs!TenDVDK) & "</name>" & _
                   "<description>" & XmlEsc(rs!TenLoaiDVDK & " | " & rs!TenXP & " | " & FmtTien(rs!ChiPhi)) & "</description>" & _
                   "<styleUrl>#ptStyle</styleUrl><Point><coordinates>" & SqlNum(ptLng) & "," & SqlNum(ptLat) & ",0</coordinates></Point></Placemark>" & vbLf
            rs.MoveNext
        Loop
        rs.Close

    ElseIf cheDo <> "XP_ALL" Then
        Set rs = CurrentDb.OpenRecordset("SELECT d.*, l.TenLoaiDDDV, x.TenXP FROM (DiemDenDichVu d INNER JOIN LoaiDDDV l ON d.MaLoaiDDDV=l.MaLoaiDDDV) INNER JOIN XaPhuong x ON d.MaXP=x.MaXP ORDER BY d.MaDDDV", dbOpenSnapshot)
        Do While Not rs.EOF
            ptLat = GetPointLat(rs!ShapeDDDV): ptLng = GetPointLon(rs!ShapeDDDV)
            ptPm = ptPm & "      <Placemark><name>" & XmlEsc(rs!MaDDDV & " - " & rs!TenDDDV) & "</name>" & _
                   "<description>" & XmlEsc(rs!TenLoaiDDDV & " | " & rs!TenXP) & "</description>" & _
                   "<styleUrl>#ptStyle</styleUrl><Point><coordinates>" & SqlNum(ptLng) & "," & SqlNum(ptLat) & ",0</coordinates></Point></Placemark>" & vbLf
            rs.MoveNext
        Loop
        rs.Close
    End If

    safeMode = Replace(cheDo, ":", "_")
    kml = "<?xml version=""1.0"" encoding=""UTF-8""?>" & vbLf & _
          "<kml xmlns=""http://www.opengis.net/kml/2.2"">" & vbLf & _
          "  <Document>" & vbLf & _
          "    <name>" & XmlEsc("Dokkaebi Travel GIS - " & safeMode) & "</name>" & vbLf & _
          "    <Style id=""wardStyle""><LineStyle><color>ffC78402</color><width>2</width></LineStyle><PolyStyle><color>3388940D</color></PolyStyle></Style>" & vbLf & _
          "    <Style id=""ptStyle""><IconStyle><color>ff0B9EF5</color><scale>1.1</scale></IconStyle></Style>" & vbLf & _
          "    <Style id=""routeStyle""><LineStyle><color>ff0B9EF5</color><width>3.5</width></LineStyle></Style>" & vbLf & _
          "    <Folder><name>11 Xa/Phuong TP. Nha Trang (Polygon)</name>" & vbLf & wardPm & "    </Folder>" & vbLf
    If ptPm <> "" Then kml = kml & "    <Folder><name>Diem danh dau (Point)</name>" & vbLf & ptPm & "    </Folder>" & vbLf
    If routePm <> "" Then kml = kml & "    <Folder><name>Tuyen duong thuc te (LineString)</name>" & vbLf & routePm & "    </Folder>" & vbLf
    kml = kml & "  </Document>" & vbLf & "</kml>"

    outPath = CurrentProject.path & "\DokkaebiGIS_" & safeMode & ".kml"
    GhiFileUTF8NoBOM outPath, kml
    XuatKML = outPath
    Exit Function
EH:
    MsgW "Lỗi xuất KML: " & Err.Description, vbExclamation
End Function

Private Function PtsToJsArray(ByVal semiPts As String) As String
    Dim arr() As String, i As Long, out As String, item As String
    arr = Split(semiPts, ";")
    out = "["
    For i = 0 To UBound(arr)
        item = Trim$(arr(i))
        If InStr(item, ",") > 0 Then
            If out <> "[" Then out = out & ","
            out = out & "[" & item & "]"
        End If
    Next
    PtsToJsArray = out & "]"
End Function

Private Sub AppendRoadLegJs(ByVal lat1 As Double, ByVal lng1 As Double, ByVal lat2 As Double, ByVal lng2 As Double, _
                            ByVal mau As String, ByVal isRet As Boolean, ByVal legLbl As String, ByVal dayLbl As String, _
                            ByRef segJs As String, ByRef dirJs As String)
    Dim rPts As String, rModes As String, rSteps As String, rKm As Double
    Dim subArr() As String, modeArr() As String, si As Long, subMode As String, ptsArrJs As String, allPtsFlat As String
    RoadRouteLeg lat1, lng1, lat2, lng2, rPts, rModes, rSteps, rKm
    subArr = Split(rPts, "|")
    modeArr = Split(rModes, "|")
    For si = 0 To UBound(subArr)
        If Trim$(subArr(si)) <> "" Then
            ptsArrJs = PtsToJsArray(subArr(si))
            If ptsArrJs <> "[]" Then
                subMode = "road"
                If si <= UBound(modeArr) Then
                    If Trim$(modeArr(si)) <> "" Then subMode = LCase$(Trim$(modeArr(si)))
                End If
                segJs = segJs & "{pts:" & ptsArrJs & ",mode:" & JsS(subMode) & ",color:" & JsS(mau) & _
                        ",ret:" & IIf(isRet, "true", "false") & ",km:" & SqlNum(rKm) & ",lbl:" & JsS(legLbl) & "},"
            End If
        End If
    Next
    allPtsFlat = PtsToJsArray(Replace(rPts, "|", ";"))
    dirJs = dirJs & "{lbl:" & JsS(legLbl) & ",day:" & JsS(dayLbl) & ",color:" & JsS(mau) & _
            ",ret:" & IIf(isRet, "true", "false") & ",km:" & SqlNum(rKm) & ",mode:" & JsS(rModes) & _
            ",steps:" & JsStrLines(rSteps) & ",pts:" & allPtsFlat & "},"
End Sub

Private Function HtmlDau(ByVal tieuDe As String) As String
    Dim h As String, localCss As String, localJs As String
    localCss = CurrentProject.path & "\assets\leaflet\leaflet.css"
    localJs = CurrentProject.path & "\assets\leaflet\leaflet.js"
    h = "<!DOCTYPE html><html><head><meta charset='utf-8'><meta name='viewport' content='width=device-width,initial-scale=1'><title>" & tieuDe & "</title>" & vbLf
    If Dir(localCss) <> "" And Dir(localJs) <> "" Then
        h = h & "<link rel='stylesheet' href='assets/leaflet/leaflet.css'/>" & vbLf
        h = h & "<script src='assets/leaflet/leaflet.js'></script>" & vbLf
    Else
        h = h & "<link rel='stylesheet' href='https://unpkg.com/leaflet@1.9.4/dist/leaflet.css'/>" & vbLf
        h = h & "<script src='https://unpkg.com/leaflet@1.9.4/dist/leaflet.js'></script>" & vbLf
    End If
    h = h & "<style>html,body,#map{height:100%;margin:0;font-family:Segoe UI,Arial;background:#F1F5F9}" & _
            ".panel{position:absolute;top:12px;left:54px;z-index:999;background:rgba(255,255,255,.97);padding:12px 14px;border-radius:10px;" & _
            "box-shadow:0 4px 16px rgba(11,37,69,.22);max-width:360px;max-height:calc(100vh - 28px);overflow-y:auto;font-size:12.5px;border-left:4px solid #0B2545}.panel h3{margin:0 0 6px;color:#0B2545}" & _
            ".dot{display:inline-block;width:11px;height:11px;border-radius:50%;margin-right:6px;vertical-align:middle}" & _
            ".dirs{margin-top:8px;max-height:250px;overflow-y:auto;display:flex;flex-direction:column;gap:6px}" & _
            ".dir-item{background:#F8FAFC;border:1px solid #CBD5E1;border-left:4px solid #0B2545;border-radius:6px;padding:6px 8px;cursor:pointer;font-size:11.8px}" & _
            ".dir-item:hover,.dir-item.act{background:#E0F2FE;border-color:#0284C7}" & _
            ".dir-item ul{margin:4px 0 0;padding-left:16px;line-height:1.4}" & _
            ".arr-mk{width:16px;height:16px;border-radius:50%;color:#fff;border:1.5px solid #fff;font-size:11px;font-weight:900;line-height:14px;text-align:center;box-shadow:0 1px 4px rgba(0,0,0,.35)}" & _
            ".gis-bar{position:absolute;bottom:12px;right:12px;z-index:999;background:rgba(11,37,69,.94);color:#F1F5F9;padding:8px 12px;border-radius:8px;font-size:12px;box-shadow:0 3px 12px rgba(0,0,0,.3);border:1px solid #0284C7;display:flex;align-items:center;gap:10px;flex-wrap:wrap;max-width:520px}" & _
            ".gis-btn{background:#0284C7;color:#fff;border:none;border-radius:5px;padding:4px 9px;font-size:11.5px;font-weight:600;cursor:pointer}" & _
            ".gis-btn.act{background:#F59E0B;color:#0B2545}.gis-btn.clr{background:#E11D48}</style></head><body><div id='map'></div>" & vbLf
    HtmlDau = h
End Function

Private Function JsRenderRoadRoute() As String
    Dim s As String
    s = "var hl=L.layerGroup().addTo(map);" & vbLf
    s = s & "function midPt(pts){if(!pts||pts.length<2)return null;var c=Math.cos(pts[0][0]*Math.PI/180),ls=[],tot=0;" & _
            "for(var i=1;i<pts.length;i++){var l=Math.hypot((pts[i][1]-pts[i-1][1])*c,pts[i][0]-pts[i-1][0]);ls.push(l);tot+=l;}" & _
            "if(tot<1e-4)return null;var t=tot*0.5;for(var j=0;j<ls.length;j++){if(t<=ls[j]||j===ls.length-1){var r=ls[j]>0?Math.min(1,Math.max(0,t/ls[j])):0.5;" & _
            "var a=pts[j],b=pts[j+1];return{pos:[a[0]+(b[0]-a[0])*r,a[1]+(b[1]-a[1])*r],deg:-Math.atan2(b[0]-a[0],(b[1]-a[1])*c)*180/Math.PI};}t-=ls[j];}return null;}" & vbLf
    s = s & "segs.forEach(function(sg){if(!sg.pts||sg.pts.length<2)return;var isW=(sg.mode==='sea'||sg.mode==='cable');" & _
            "var opt=isW?{color:sg.color,weight:3.5,opacity:0.9,dashArray:'7,6'}:(sg.ret?{color:sg.color,weight:2.5,opacity:0.6,dashArray:'4,6'}:{color:sg.color,weight:4.5,opacity:0.92});" & _
            "var mTxt=sg.mode==='sea'?'&#128674; T\u00e0u th\u1ee7y / Cano':(sg.mode==='cable'?'&#128672; C\u00e1p treo Vinpearl':(sg.ret?'&#8617; Quay v\u1ec1':'&#128663; \u0110\u01b0\u1eddng b\u1ed9'));" & _
            "var tip='<b>'+sg.lbl+'</b><br>'+mTxt+' \u2022 '+sg.km.toFixed(2)+' km';" & _
            "L.polyline(sg.pts,opt).addTo(map).bindTooltip(tip,{sticky:true});" & _
            "if(!isW&&!sg.ret){var m=midPt(sg.pts);if(m){var ic=L.divIcon({className:'',iconSize:[16,16],iconAnchor:[8,8],html:'<div class=arr-mk style=background:'+sg.color+';transform:rotate('+m.deg.toFixed(1)+'deg)>&gt;</div>'});" & _
            "L.marker(m.pos,{icon:ic}).addTo(map).bindTooltip(tip);}}});" & vbLf
    s = s & "function buildDirsHtml(){if(!dirs||!dirs.length)return '';var h='<div style=""font-weight:700;color:#0B2545;margin-top:8px"">&#129517; H\u01b0\u1edbng d\u1eabn l\u1ed1i \u0111i theo tuy\u1ebfn \u0111\u01b0\u1eddng:</div><div class=dirs>';" & _
            "dirs.forEach(function(d,i){var ic=d.mode.indexOf('sea')>=0?'&#128674;':(d.mode.indexOf('cable')>=0?'&#128672;':(d.ret?'&#8617;':'&#128663;'));" & _
            "var lis=d.steps.split('\n').filter(Boolean).map(function(x){return '<li>'+x.replace(/^\u2022\s*/,'')+'</li>';}).join('');" & _
            "h+='<div class=dir-item data-di='+i+' style=border-left-color:'+d.color+'><div><b>'+ic+' '+d.lbl+'</b> <span style=color:#0284C7>('+d.km.toFixed(2)+' km)</span></div><ul>'+lis+'</ul></div>';});" & _
            "return h+'</div>';}" & vbLf
    s = s & "function wireDirsClick(){document.querySelectorAll('.dir-item[data-di]').forEach(function(el){el.onclick=function(){var d=dirs[Number(el.getAttribute('data-di'))];" & _
            "document.querySelectorAll('.dir-item').forEach(function(x){x.classList.remove('act');});el.classList.add('act');hl.clearLayers();" & _
            "if(d&&d.pts&&d.pts.length>=2){L.polyline(d.pts,{color:'#F59E0B',weight:8,opacity:0.45}).addTo(hl);L.polyline(d.pts,{color:d.color,weight:4.5,opacity:0.98}).addTo(hl);map.fitBounds(d.pts,{padding:[50,50],maxZoom:16});}};});}" & vbLf
    JsRenderRoadRoute = s
End Function

Private Function JsWardPolygons() As String
    Dim rs As DAO.Recordset, xs() As Double, ys() As Double, n As Long, i As Long, polyStr As String, out As String
    out = "var wardsPoly=["
    Set rs = CurrentDb.OpenRecordset("SELECT MaXP, TenXP, ShapeXP FROM XaPhuong ORDER BY MaXP", dbOpenSnapshot)
    Do While Not rs.EOF
        n = WktRingToPoints(Nz(rs!ShapeXP, ""), xs, ys)
        If n >= 3 Then
            polyStr = "["
            For i = 0 To n - 1
                If i > 0 Then polyStr = polyStr & ","
                polyStr = polyStr & "[" & SqlNum(ys(i)) & "," & SqlNum(xs(i)) & "]"
            Next
            polyStr = polyStr & "]"
            out = out & "{ma:" & JsS(rs!MaXP) & ",ten:" & JsS(rs!TenXP) & ",coords:" & polyStr & "},"
        End If
        rs.MoveNext
    Loop
    rs.Close
    JsWardPolygons = out & "];" & vbLf
End Function

Private Function JsBaseLayers(Optional ByVal showWardsDefault As Boolean = False) As String
    Dim s As String
    s = JsWardPolygons()
    s = s & "var gRoad=L.tileLayer('https://mt{s}.google.com/vt/lyrs=m&hl=vi&x={x}&y={y}&z={z}',{subdomains:'0123',maxZoom:20,attribution:'Google Maps'});" & vbLf
    s = s & "var gSat=L.tileLayer('https://mt{s}.google.com/vt/lyrs=y&hl=vi&x={x}&y={y}&z={z}',{subdomains:'0123',maxZoom:20,attribution:'Google Satellite'});" & vbLf
    s = s & "var esri=L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',{maxZoom:18,attribution:'&copy; Esri'});" & vbLf
    s = s & "var osm=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'&copy; OpenStreetMap'});" & vbLf
    s = s & "var offline=L.tileLayer('assets/tiles/{z}/{x}/{y}.png',{minZoom:11,maxNativeZoom:14,maxZoom:18,bounds:[[12.13,109.12],[12.36,109.33]],attribution:'Dokkaebi Offline Nha Trang'});" & vbLf
    s = s & "var wardLayer=L.layerGroup();" & vbLf
    s = s & "wardsPoly.forEach(function(w){L.polygon(w.coords,{color:'#0284C7',weight:1.8,fillColor:'#0D9488',fillOpacity:0.14}).addTo(wardLayer).bindTooltip('<b>'+w.ma+' - '+w.ten+'</b>',{sticky:true});});" & vbLf
    s = s & "var initLayer=(navigator.onLine===false)?offline:gRoad;" & vbLf
    If showWardsDefault Then
        s = s & "var map=L.map('map',{layers:[initLayer,wardLayer]});" & vbLf
    Else
        s = s & "var map=L.map('map',{layers:[initLayer]});" & vbLf
    End If
    s = s & "var errCnt=0;[gRoad,gSat,esri,osm].forEach(function(ly){ly.on('tileerror',function(){if(!map.hasLayer(ly))return;errCnt++;if(errCnt>=3&&!map.hasLayer(offline)){map.removeLayer(ly);offline.addTo(map);errCnt=0;}});});" & vbLf
    s = s & "L.control.layers({'Google Maps (Tiếng Việt)':gRoad,'Google Vệ tinh (Hybrid)':gSat,'Esri Street Map':esri,'OpenStreetMap':osm,'Bản đồ Offline Nha Trang':offline},{'Ranh giới 11 Xã/Phường (Polygon)':wardLayer},{collapsed:false}).addTo(map);" & vbLf
    s = s & "function pipWard(lat,lng){for(var k=0;k<wardsPoly.length;k++){var c=wardsPoly[k].coords,ins=false;for(var i=0,j=c.length-1;i<c.length;j=i++){var yi=c[i][0],xi=c[i][1],yj=c[j][0],xj=c[j][1];if(((yi>lat)!==(yj>lat))&&(lng<(xj-xi)*(lat-yi)/((yj-yi)||1e-12)+xi))ins=!ins;}if(ins)return wardsPoly[k].ma+' - '+wardsPoly[k].ten;}return 'Ngoài 11 Xã/Phường';}" & vbLf
    s = s & "var gisBar=document.createElement('div');gisBar.className='gis-bar';gisBar.innerHTML='<span id=gisCoord>&#129517; Di chuột để xem tọa độ &amp; Xã/Phường</span><button class=gis-btn id=btnMeas>&#128207; Đo khoảng cách</button><button class=""gis-btn clr"" id=btnClr style=display:none>Xóa đo</button><span id=measVal></span>';document.body.appendChild(gisBar);" & vbLf
    s = s & "var measOn=false,measPts=[],measLayer=L.layerGroup().addTo(map);" & vbLf
    s = s & "document.getElementById('btnMeas').onclick=function(){measOn=!measOn;this.classList.toggle('act',measOn);map.getContainer().style.cursor=measOn?'crosshair':'';document.getElementById('btnClr').style.display=(measOn||measPts.length)?'inline-block':'none';};" & vbLf
    s = s & "document.getElementById('btnClr').onclick=function(){measPts=[];measLayer.clearLayers();document.getElementById('measVal').textContent='';if(!measOn)this.style.display='none';};" & vbLf
    s = s & "map.on('mousemove',function(e){var lt=e.latlng.lat,ln=e.latlng.lng;document.getElementById('gisCoord').innerHTML='<b>'+lt.toFixed(4)+', '+ln.toFixed(4)+'</b> | '+pipWard(lt,ln);});" & vbLf
    s = s & "map.on('click',function(e){if(!measOn)return;measPts.push(e.latlng);measLayer.clearLayers();if(measPts.length>1)L.polyline(measPts,{color:'#F59E0B',weight:3.5,dashArray:'6,4'}).addTo(measLayer);var tot=0;for(var i=0;i<measPts.length;i++){L.circleMarker(measPts[i],{radius:5,color:'#0B2545',weight:2,fillColor:'#F59E0B',fillOpacity:1}).addTo(measLayer);if(i>0)tot+=map.distance(measPts[i-1],measPts[i]);}document.getElementById('measVal').textContent='| '+(tot/1000).toFixed(2)+' km ('+measPts.length+' điểm)';document.getElementById('btnClr').style.display='inline-block';});" & vbLf
    JsBaseLayers = s
End Function

Public Function XuatBanDo(ByVal maLT As String, Optional ByVal moWeb As Boolean = True) As Boolean
    Dim rs As DAO.Recordset, h As String, js As String, f As String, info As String
    Dim hLat As Double, hLng As Double, hName As String, prevLat As Double, prevLng As Double, prevName As String
    Dim ptLat As Double, ptLng As Double
    Dim curDay As String, dayIdx As Integer, dStr As String, segJs As String, dirJs As String, colHex As String
    On Error GoTo EH
    Set rs = CurrentDb.OpenRecordset("SELECT lt.*, k.HoKH & ' ' & k.TenKH AS TenKhach FROM LichTrinh lt INNER JOIN KhachHang k ON lt.MaKH=k.MaKH WHERE lt.MaLT=" & SQ(maLT), dbOpenSnapshot)
    If rs.EOF Then Exit Function
    hLat = START_LAT: hLng = START_LNG: hName = "Trung tâm Nha Trang - Dokkaebi Travel"
    js = "var home={lat:" & SqlNum(hLat) & ",lng:" & SqlNum(hLng) & ",name:" & JsS(hName) & "};" & vbLf
    info = "<h3>Lịch trình " & maLT & "</h3><b>Khách hàng:</b> " & rs!TenKhach & "<br><b>Thời gian:</b> " & Format(rs!NgayBD, "dd/mm/yyyy") & " - " & Format(rs!NgayKT, "dd/mm/yyyy") & _
           "<br><b>Quãng đường:</b> " & Format(CapNhatQuangDuong(maLT), "0.00") & " km"
    rs.Close
    js = js & "var info=" & JsS(info) & ";" & vbLf & "var pts=["
    prevLat = hLat: prevLng = hLng: prevName = hName
    curDay = "": dayIdx = -1: segJs = "var segs=[": dirJs = "var dirs=["
    Set rs = CurrentDb.OpenRecordset("SELECT c.*, IIf(c.GioDen Is Null,'Chờ tối ưu',IIf(c.NgayThamQuan<Date(),'Đã tham quan','Chưa đi')) AS TrangThai, d.TenDDDV, d.ShapeDDDV, l.TenLoaiDDDV, l.ThoiLuongThamQuan FROM (ChiTietLichTrinh c INNER JOIN DiemDenDichVu d ON c.MaDDDV=d.MaDDDV) " & _
        "INNER JOIN LoaiDDDV l ON d.MaLoaiDDDV=l.MaLoaiDDDV WHERE c.MaLT=" & SQ(maLT) & " ORDER BY c.NgayThamQuan, c.GioDen, c.ThuTu", dbOpenSnapshot)
    Do While Not rs.EOF
        dStr = Nz(Format(rs!NgayThamQuan, "dd/mm/yyyy"), "")
        ptLat = GetPointLat(rs!ShapeDDDV): ptLng = GetPointLon(rs!ShapeDDDV)
        js = js & "{o:" & Nz(rs!ThuTu, 0) & ",n:" & JsS(rs!TenDDDV) & ",lat:" & SqlNum(ptLat) & ",lng:" & SqlNum(ptLng) & _
             ",day:" & JsS(dStr) & ",t:" & JsS(Format(rs!GioDen, "hh:nn") & " - " & Format(IIf(IsNull(rs!GioDen), Null, DateAdd("n", Nz(rs!ThoiLuongThamQuan, 60), rs!GioDen)), "hh:nn")) & _
             ",type:" & JsS(rs!TenLoaiDDDV) & ",st:" & JsS(Nz(rs!TrangThai, "Chưa đi")) & "},"
        If Not IsNull(rs!NgayThamQuan) Then
            If dStr <> curDay Then
                If curDay <> "" And (prevLat <> hLat Or prevLng <> hLng) Then
                    AppendRoadLegJs prevLat, prevLng, hLat, hLng, DayHexColor(dayIdx), True, _
                        prevName & " -> Về trung tâm", "Ngày " & curDay, segJs, dirJs
                    prevLat = hLat: prevLng = hLng: prevName = hName
                End If
                curDay = dStr
                dayIdx = dayIdx + 1
            End If
            colHex = DayHexColor(dayIdx)
            AppendRoadLegJs prevLat, prevLng, ptLat, ptLng, colHex, False, _
                prevName & " -> #" & Nz(rs!ThuTu, 0) & " " & rs!TenDDDV, "Ngày " & dStr, segJs, dirJs
            prevLat = ptLat: prevLng = ptLng: prevName = rs!TenDDDV
        End If
        rs.MoveNext
    Loop
    rs.Close
    If dayIdx >= 0 And (prevLat <> hLat Or prevLng <> hLng) Then
        AppendRoadLegJs prevLat, prevLng, hLat, hLng, DayHexColor(dayIdx), True, _
            prevName & " -> Về trung tâm", "Ngày " & curDay, segJs, dirJs
    End If
    js = js & "];" & vbLf & segJs & "];" & vbLf & dirJs & "];" & vbLf
    js = js & JsBaseLayers()
    js = js & "var colors=['#e6194b','#3cb44b','#4363d8','#f58231','#911eb4','#008080','#f032e6'];var days=[];" & vbLf
    js = js & "pts.forEach(function(p){if(p.st!='Chờ tối ưu'&&days.indexOf(p.day)<0)days.push(p.day);});" & vbLf
    js = js & "var bounds=[[home.lat,home.lng]];" & _
              "var hIcon=L.divIcon({className:'',iconSize:[28,28],html:'<div style=""background:#0B2545;color:#fff;border-radius:6px;width:28px;height:28px;line-height:28px;text-align:center;font-weight:bold;border:2px solid #fff;box-shadow:0 0 5px #000"">H</div>'});" & _
              "L.marker([home.lat,home.lng],{icon:hIcon}).addTo(map).bindPopup('<b>Điểm xuất phát trung tâm</b><br>'+home.name);" & vbLf
    js = js & JsRenderRoadRoute()
    js = js & "var leg='';days.forEach(function(dd,i){leg+='<div><span class=dot style=background:'+colors[i%7]+'></span>Ngày '+dd+'</div>';});" & vbLf
    js = js & "pts.forEach(function(p){var c=p.st=='Chờ tối ưu'?'#999':colors[days.indexOf(p.day)%7];" & _
              "var ic=L.divIcon({className:'',iconSize:[28,28],html:'<div style=""background:'+c+';color:#fff;border-radius:50%;width:28px;height:28px;line-height:28px;text-align:center;font-weight:bold;border:2px solid #fff;box-shadow:0 0 4px #333"">'+p.o+'</div>'});" & _
              "L.marker([p.lat,p.lng],{icon:ic}).addTo(map).bindPopup('<b>'+p.o+'. '+p.n+'</b><br>'+p.type+'<br>Ngày '+p.day+': '+p.t+'<br>Trạng thái: '+p.st);bounds.push([p.lat,p.lng]);});" & vbLf
    js = js & "map.fitBounds(bounds,{padding:[50,50],maxZoom:15});" & vbLf
    js = js & "var pn=document.createElement('div');pn.className='panel';pn.innerHTML=info+'<hr>'+leg+'<div><span class=dot style=background:#999></span>Chờ tối ưu</div>'+buildDirsHtml();document.body.appendChild(pn);wireDirsClick();" & vbLf
    h = HtmlDau("Bản đồ lịch trình " & maLT) & "<script>" & vbLf & js & "</script></body></html>"
    f = CurrentProject.path & "\BanDo_" & maLT & ".html"
    GhiFileUTF8 f, h
    If moWeb Then Application.FollowHyperlink f
    XuatBanDo = True
    Exit Function
EH:
    MsgW "Không tạo được bản đồ: " & Err.Description, vbExclamation
End Function

Public Function XuatBanDoDiemDen(ByVal dieuKien As String, Optional ByVal moWeb As Boolean = True) As Boolean
    Dim rs As DAO.Recordset, h As String, js As String, f As String, sql As String, dem As Long
    Dim ptLat As Double, ptLng As Double
    On Error GoTo EH
    sql = "SELECT d.*, l.TenLoaiDDDV, l.ThoiLuongThamQuan, x.TenXP FROM (DiemDenDichVu d INNER JOIN LoaiDDDV l ON d.MaLoaiDDDV=l.MaLoaiDDDV) INNER JOIN XaPhuong x ON d.MaXP=x.MaXP"
    If dieuKien <> "" Then sql = sql & " WHERE " & dieuKien
    Set rs = CurrentDb.OpenRecordset(sql, dbOpenSnapshot)
    js = "var pts=["
    Do While Not rs.EOF
        ptLat = GetPointLat(rs!ShapeDDDV): ptLng = GetPointLon(rs!ShapeDDDV)
        js = js & "{n:" & JsS(rs!TenDDDV) & ",lat:" & SqlNum(ptLat) & ",lng:" & SqlNum(ptLng) & ",type:" & JsS(rs!TenLoaiDDDV) & _
             ",xp:" & JsS(rs!TenXP) & ",gio:" & JsS(Format(rs!GioMo, "hh:nn") & " - " & Format(rs!GioDong, "hh:nn")) & ",tl:" & Nz(rs!ThoiLuongThamQuan, 60) & ",ma:" & JsS(rs!MaDDDV) & "},"
        dem = dem + 1
        rs.MoveNext
    Loop
    rs.Close
    If dem = 0 Then
        MsgW "Không có điểm đến nào để hiển thị.", vbInformation
        Exit Function
    End If
    js = js & "];" & vbLf
    js = js & JsBaseLayers() & "var b=[];" & vbLf
    js = js & "pts.forEach(function(p){L.circleMarker([p.lat,p.lng],{radius:9,color:'#fff',weight:2,fillColor:'#0B2545',fillOpacity:.92}).addTo(map)" & _
              ".bindPopup('<b>'+p.ma+' - '+p.n+'</b><br>'+p.type+' ('+p.tl+' phút)<br>Phường: '+p.xp+'<br>Giờ mở cửa: '+p.gio);b.push([p.lat,p.lng]);});map.fitBounds(b,{padding:[50,50],maxZoom:15});" & vbLf
    js = js & "var pn=document.createElement('div');pn.className='panel';pn.innerHTML='<h3>Điểm đến dịch vụ - Nha Trang</h3>'+pts.length+' địa điểm (chọn 5 lớp bản đồ ở góc phải)';document.body.appendChild(pn);" & vbLf
    h = HtmlDau("Bản đồ điểm đến") & "<script>" & vbLf & js & "</script></body></html>"
    f = CurrentProject.path & "\BanDo_DiemDen.html"
    GhiFileUTF8 f, h
    If moWeb Then Application.FollowHyperlink f
    XuatBanDoDiemDen = True
    Exit Function
EH:
    MsgW "Không tạo được bản đồ: " & Err.Description, vbExclamation
End Function

Public Function XuatBanDoDVDiKem(Optional ByVal moWeb As Boolean = True) As Boolean
    Dim rs As DAO.Recordset, h As String, js As String, f As String, dem As Long
    Dim ptLat As Double, ptLng As Double
    On Error GoTo EH
    Set rs = CurrentDb.OpenRecordset("SELECT d.*, l.TenLoaiDVDK, l.ChiPhi, x.TenXP FROM (DVDiKem d INNER JOIN LoaiDVDK l ON d.MaLoaiDVDK=l.MaLoaiDVDK) INNER JOIN XaPhuong x ON d.MaXP=x.MaXP ORDER BY d.MaDVDK", dbOpenSnapshot)
    js = "var pts=["
    Do While Not rs.EOF
        ptLat = GetPointLat(rs!ShapeDVDK): ptLng = GetPointLon(rs!ShapeDVDK)
        js = js & "{ma:" & JsS(rs!MaDVDK) & ",n:" & JsS(rs!TenDVDK) & ",lat:" & SqlNum(ptLat) & ",lng:" & SqlNum(ptLng) & _
             ",type:" & JsS(rs!TenLoaiDVDK) & ",xp:" & JsS(rs!TenXP) & ",gia:" & JsS(FmtTien(rs!ChiPhi)) & "},"
        dem = dem + 1
        rs.MoveNext
    Loop
    rs.Close
    If dem = 0 Then Exit Function
    js = js & "];" & vbLf
    js = js & JsBaseLayers() & "var b=[];" & vbLf
    js = js & "pts.forEach(function(p){L.circleMarker([p.lat,p.lng],{radius:9,color:'#fff',weight:2,fillColor:'#0284C7',fillOpacity:.92}).addTo(map)" & _
              ".bindPopup('<b>'+p.ma+' - '+p.n+'</b><br>'+p.type+' ('+p.gia+')<br>Phường: '+p.xp);b.push([p.lat,p.lng]);});map.fitBounds(b,{padding:[50,50],maxZoom:15});" & vbLf
    js = js & "var pn=document.createElement('div');pn.className='panel';pn.innerHTML='<h3>Đối tác Dịch vụ đi kèm - Nha Trang</h3>'+pts.length+' đối tác (chọn 5 lớp bản đồ ở góc phải)';document.body.appendChild(pn);" & vbLf
    h = HtmlDau("Bản đồ đối tác dịch vụ đi kèm") & "<script>" & vbLf & js & "</script></body></html>"
    f = CurrentProject.path & "\BanDo_DVDiKem.html"
    GhiFileUTF8 f, h
    If moWeb Then Application.FollowHyperlink f
    XuatBanDoDVDiKem = True
    Exit Function
EH:
    MsgW "Không tạo được bản đồ: " & Err.Description, vbExclamation
End Function

Public Function XuatBanDoXaPhuong(Optional ByVal moWeb As Boolean = True) As Boolean
    Dim rs As DAO.Recordset, h As String, js As String, f As String, dem As Long
    Dim centLat As Double, centLng As Double
    On Error GoTo EH
    Set rs = CurrentDb.OpenRecordset("SELECT MaXP, TenXP, ShapeXP FROM XaPhuong ORDER BY MaXP", dbOpenSnapshot)
    js = "var pts=["
    Do While Not rs.EOF
        centLat = GetPolygonCentroidLat(rs!ShapeXP): centLng = GetPolygonCentroidLon(rs!ShapeXP)
        js = js & "{ma:" & JsS(rs!MaXP) & ",n:" & JsS(rs!TenXP) & ",lat:" & SqlNum(centLat) & ",lng:" & SqlNum(centLng) & "},"
        dem = dem + 1
        rs.MoveNext
    Loop
    rs.Close
    If dem = 0 Then Exit Function
    js = js & "];" & vbLf
    js = js & JsBaseLayers(True) & "var b=[];" & vbLf
    js = js & "pts.forEach(function(p){L.circleMarker([p.lat,p.lng],{radius:10,color:'#fff',weight:2,fillColor:'#0D9488',fillOpacity:.92}).addTo(map)" & _
              ".bindPopup('<b>'+p.ma+' - '+p.n+'</b><br>Tâm đa giác: '+p.lat.toFixed(4)+', '+p.lng.toFixed(4));b.push([p.lat,p.lng]);});map.fitBounds(b,{padding:[50,50],maxZoom:14});" & vbLf
    js = js & "var pn=document.createElement('div');pn.className='panel';pn.innerHTML='<h3>11 Xã / Phường TP. Nha Trang</h3>'+pts.length+' đơn vị hành chính (Polygon WKT)';document.body.appendChild(pn);" & vbLf
    h = HtmlDau("Bản đồ Xã/Phường TP. Nha Trang") & "<script>" & vbLf & js & "</script></body></html>"
    f = CurrentProject.path & "\BanDo_XaPhuong.html"
    GhiFileUTF8 f, h
    If moWeb Then Application.FollowHyperlink f
    XuatBanDoXaPhuong = True
    Exit Function
EH:
    MsgW "Không tạo được bản đồ: " & Err.Description, vbExclamation
End Function

Public Sub MoGoogleMaps(ByVal lat As Variant, ByVal lng As Variant)
    If IsNull(lat) Or IsNull(lng) Then
        MsgW "Chưa có tọa độ.", vbExclamation
        Exit Sub
    End If
    Application.FollowHyperlink "https://www.google.com/maps/search/?api=1&query=" & SqlNum(lat) & "," & SqlNum(lng)
End Sub

Public Function XuatBanDoKhachHang(ByVal maKH As String, Optional ByVal moWeb As Boolean = True) As Boolean
    Dim rs As DAO.Recordset, h As String, js As String, f As String, info As String, tenKH As String, dem As Long, cntLT As Long
    Dim curLT As String, tripIdx As Integer, curStartLat As Double, curStartLng As Double, curStartName As String
    Dim prevLat As Double, prevLng As Double, prevName As String, ptLat As Double, ptLng As Double, colHex As String
    Dim segJs As String, dirJs As String, homesJs As String
    On Error GoTo EH
    tenKH = Nz(DLookup("HoKH & ' ' & TenKH", "KhachHang", "MaKH=" & SQ(maKH)), maKH)
    cntLT = DCount("*", "LichTrinh", "MaKH=" & SQ(maKH))
    Set rs = CurrentDb.OpenRecordset( _
        "SELECT c.MaLT, c.ThuTu, c.NgayThamQuan, c.GioDen, IIf(c.GioDen Is Null,'Chờ tối ưu',IIf(c.NgayThamQuan<Date(),'Đã tham quan','Chưa đi')) AS TrangThai, " & _
        "d.MaDDDV, d.TenDDDV, d.ShapeDDDV, l.TenLoaiDDDV, x.TenXP " & _
        "FROM (((ChiTietLichTrinh c INNER JOIN LichTrinh lt ON c.MaLT=lt.MaLT) " & _
        "INNER JOIN DiemDenDichVu d ON c.MaDDDV=d.MaDDDV) " & _
        "INNER JOIN LoaiDDDV l ON d.MaLoaiDDDV=l.MaLoaiDDDV) " & _
        "INNER JOIN XaPhuong x ON d.MaXP=x.MaXP " & _
        "WHERE lt.MaKH=" & SQ(maKH) & " " & _
        "ORDER BY lt.NgayBD DESC, c.MaLT, Nz(c.ThuTu,999), c.NgayThamQuan, c.GioDen", dbOpenSnapshot)
    js = "var pts=["
    segJs = "var segs=[": dirJs = "var dirs=[": homesJs = "var homes=["
    curLT = "": tripIdx = -1
    Do While Not rs.EOF
        dem = dem + 1
        ptLat = GetPointLat(rs!ShapeDDDV): ptLng = GetPointLon(rs!ShapeDDDV)
        If rs!MaLT <> curLT Then
            If curLT <> "" And (prevLat <> curStartLat Or prevLng <> curStartLng) Then
                AppendRoadLegJs prevLat, prevLng, curStartLat, curStartLng, TripHexColor(tripIdx), True, _
                    "[" & curLT & "] " & prevName & " -> Về trung tâm", curLT, segJs, dirJs
            End If
            curLT = rs!MaLT
            tripIdx = tripIdx + 1
            curStartLat = START_LAT: curStartLng = START_LNG
            curStartName = "Trung tâm Nha Trang (" & curLT & ")"
            prevLat = curStartLat: prevLng = curStartLng: prevName = curStartName
            homesJs = homesJs & "{lt:" & JsS(curLT) & ",name:" & JsS(curStartName) & ",lat:" & SqlNum(curStartLat) & ",lng:" & SqlNum(curStartLng) & ",c:" & JsS(TripHexColor(tripIdx)) & "},"
        End If
        colHex = TripHexColor(tripIdx)
        AppendRoadLegJs prevLat, prevLng, ptLat, ptLng, colHex, False, _
            "[" & curLT & "] " & prevName & " -> #" & dem & " " & rs!TenDDDV, curLT, segJs, dirJs
        prevLat = ptLat: prevLng = ptLng: prevName = rs!TenDDDV
        js = js & "{o:" & dem & ",lt:" & JsS(rs!MaLT) & ",ma:" & JsS(rs!MaDDDV) & ",n:" & JsS(rs!TenDDDV) & _
             ",lat:" & SqlNum(ptLat) & ",lng:" & SqlNum(ptLng) & ",xp:" & JsS(rs!TenXP) & _
             ",type:" & JsS(rs!TenLoaiDDDV) & ",ng:" & JsS(IIf(IsNull(rs!NgayThamQuan), "(Chưa tối ưu)", Format(rs!NgayThamQuan, "dd/mm/yyyy"))) & "},"
        rs.MoveNext
    Loop
    rs.Close
    If curLT <> "" And (prevLat <> curStartLat Or prevLng <> curStartLng) Then
        AppendRoadLegJs prevLat, prevLng, curStartLat, curStartLng, TripHexColor(tripIdx), True, _
            "[" & curLT & "] " & prevName & " -> Về trung tâm", curLT, segJs, dirJs
    End If
    If dem = 0 Then
        MsgW "Khách hàng [" & tenKH & "] chưa có điểm đến dịch vụ nào trong các lịch trình.", vbInformation
        Exit Function
    End If
    js = js & "];" & vbLf & segJs & "];" & vbLf & dirJs & "];" & vbLf & homesJs & "];" & vbLf & JsBaseLayers()
    info = "<h3>ĐĐDV theo lịch trình KH</h3><b>Khách hàng:</b> " & tenKH & " (" & maKH & ")<br><b>Số lịch trình:</b> " & cntLT & " | <b>Số lượt điểm đến:</b> " & dem
    js = js & "var colors=['#E11D48','#0284C7','#0D9488','#F59E0B','#8E44AD','#0B2545'];var lts=[];var b=[];" & vbLf
    js = js & JsRenderRoadRoute()
    js = js & "pts.forEach(function(p){if(lts.indexOf(p.lt)<0)lts.push(p.lt);});" & vbLf
    js = js & "homes.forEach(function(hm){var hi=L.divIcon({className:'',iconSize:[24,24],html:'<div style=""background:'+hm.c+';color:#fff;border-radius:6px;width:24px;height:24px;line-height:24px;text-align:center;font-weight:bold;border:2px solid #fff;box-shadow:0 0 4px #000"">H</div>'});" & _
              "L.marker([hm.lat,hm.lng],{icon:hi}).addTo(map).bindPopup('<b>'+hm.lt+' — Xuất phát</b><br>'+hm.name);b.push([hm.lat,hm.lng]);});" & vbLf
    js = js & "pts.forEach(function(p){var c=colors[lts.indexOf(p.lt)%6];" & _
              "var ic=L.divIcon({className:'',iconSize:[26,26],html:'<div style=""background:'+c+';color:#fff;border-radius:50%;width:26px;height:26px;line-height:26px;text-align:center;font-weight:bold;border:2px solid #fff;box-shadow:0 0 4px #333"">'+p.o+'</div>'});" & _
              "L.marker([p.lat,p.lng],{icon:ic}).addTo(map).bindPopup('<b>'+p.ma+' - '+p.n+'</b><br>Lịch trình: '+p.lt+' ('+p.ng+')<br>'+p.type+' | '+p.xp);b.push([p.lat,p.lng]);});" & vbLf
    js = js & "var leg='';lts.forEach(function(id,i){leg+='<div><span class=dot style=background:'+colors[i%6]+'></span>'+id+'</div>';});" & vbLf
    js = js & "map.fitBounds(b,{padding:[50,50],maxZoom:15});var pn=document.createElement('div');pn.className='panel';pn.innerHTML=" & JsS(info) & "+'<hr>'+leg+buildDirsHtml();document.body.appendChild(pn);wireDirsClick();" & vbLf
    h = HtmlDau("Bản đồ ĐĐDV theo lịch trình - " & maKH) & "<script>" & vbLf & js & "</script></body></html>"
    f = CurrentProject.path & "\BanDo_KH_" & maKH & ".html"
    GhiFileUTF8 f, h
    If moWeb Then Application.FollowHyperlink f
    XuatBanDoKhachHang = True
    Exit Function
EH:
    MsgW "Không tạo được bản đồ khách hàng: " & Err.Description, vbExclamation
End Function
'''
