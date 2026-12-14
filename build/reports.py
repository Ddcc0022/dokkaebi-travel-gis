# -*- coding: utf-8 -*-
"""Xay dung 3 bao cao in an (Report) chuyen nghiep tren MS Access (chuan 11 bang ERD)."""
from common import (
    CM, FONT, acReport, acSaveYes,
    acDetail, acHeader, acFooter, acPageHeader, acPageFooter,
    acLabel, acRectangle, acImage, acTextBox,
    C_PRIMARY, C_PRIMARY2, C_ACCENT, C_GREEN, C_GRAY,
    C_WHITE, C_TEXT, C_BORDER, C_LIGHT,
    get_section,
)


def tw(cm_val):
    return int(round(cm_val * CM))


class ReportBuilder:
    def __init__(self, app, name, caption, record_source, w_cm=18.6):
        self.app = app
        self.name = name
        self.w_cm = w_cm
        r = app.CreateReport()
        self.r = r
        self.tmp_name = r.Name
        app.RunCommand(37)  # acCmdReportHdrFtr -> bat ReportHeader & ReportFooter
        r.Caption = caption
        r.RecordSource = " ".join(record_source.split())
        r.Width = tw(w_cm)
        r.PopUp = False
        r.Modal = False
        r.AutoCenter = True
        r.BorderStyle = 2

    def sec_height(self, sec_idx, h_cm, bg=C_WHITE):
        s = get_section(self.r, sec_idx)
        s.Height = tw(h_cm)
        s.BackColor = bg

    def rect(self, sec, x, y, w, h, bg=C_WHITE, border=C_BORDER):
        c = self.app.CreateReportControl(self.tmp_name, acRectangle, sec, "", "", tw(x), tw(y), tw(w), tw(h))
        c.BackStyle = 1
        c.BackColor = bg
        c.BorderStyle = 1
        c.BorderColor = border
        return c

    def label(self, sec, x, y, w, h, text, size=9, bold=False, color=C_TEXT, align=1):
        c = self.app.CreateReportControl(self.tmp_name, acLabel, sec, "", "", tw(x), tw(y), tw(w), tw(h))
        c.Caption = text
        c.FontName = FONT
        c.FontSize = size
        c.FontWeight = 700 if bold else 400
        c.ForeColor = color
        c.TextAlign = align
        c.BackStyle = 0
        return c

    def textbox(self, sec, x, y, w, h, source, size=9, bold=False, color=C_TEXT, align=1, fmt="", border=False):
        c = self.app.CreateReportControl(self.tmp_name, acTextBox, sec, "", source, tw(x), tw(y), tw(w), tw(h))
        c.FontName = FONT
        c.FontSize = size
        c.FontWeight = 700 if bold else 400
        c.ForeColor = color
        c.TextAlign = align
        c.BackStyle = 0
        c.BorderStyle = 1 if border else 0
        c.BorderColor = C_BORDER
        if fmt:
            c.Format = fmt
        return c

    def image(self, sec, x, y, w, h, path):
        c = self.app.CreateReportControl(self.tmp_name, acImage, sec, "", "", tw(x), tw(y), tw(w), tw(h))
        c.PictureType = 0
        c.SizeMode = 3
        c.BorderStyle = 0
        c.Picture = path
        return c

    def sort_by(self, field_name, descending=False):
        lvl = self.app.CreateGroupLevel(self.tmp_name, field_name, False, False)
        self.r.GroupLevel(lvl).SortOrder = descending

    def letterhead(self, logo_path, doc_title):
        self.image(acHeader, 0.1, 0.15, 1.35, 1.35, logo_path)
        self.label(acHeader, 1.65, 0.15, 12.5, 0.55, "CÔNG TY TNHH DOKKAEBI TRAVEL", size=11, bold=True, color=C_PRIMARY)
        self.label(acHeader, 1.65, 0.72, 14.5, 0.45, "Địa chỉ: 37 Tô Hiến Thành, P. Tân Lập, TP. Nha Trang, Khánh Hòa   |   MST: 0108646416", size=8, color=C_GRAY)
        self.rect(acHeader, 0.1, 1.62, self.w_cm - 0.2, 0.05, bg=C_ACCENT, border=C_ACCENT)
        self.label(acHeader, 0.1, 1.82, self.w_cm - 0.2, 0.75, doc_title, size=14, bold=True, color=C_PRIMARY, align=2)

    def page_footer(self):
        self.sec_height(acPageFooter, 0.85)
        self.rect(acPageFooter, 0.1, 0.08, self.w_cm - 0.2, 0.02, bg=C_BORDER, border=C_BORDER)
        self.textbox(acPageFooter, 0.1, 0.18, 9.0, 0.5, '="Hệ thống Dokkaebi Travel • Ngày in: " & Format(Now(),"dd/mm/yyyy hh:nn")', size=8, color=C_GRAY)
        self.textbox(acPageFooter, self.w_cm - 5.1, 0.18, 5.0, 0.5, '="Trang " & [Page] & " / " & [Pages]', size=8, color=C_GRAY, align=3)

    def finish(self):
        tmp = self.tmp_name
        self.app.DoCmd.Close(acReport, tmp, acSaveYes)
        self.app.DoCmd.Rename(self.name, acReport, tmp)


def build_rptLichTrinh(a, logo_path):
    sql = """SELECT lt.MaLT, k.HoKH & ' ' & k.TenKH AS TenKhach, k.SDT AS SDTKhach, lkh.TenLoaiKH,
        nv.HoNV & ' ' & nv.TenNV AS TenNV, lt.NgayBD, lt.NgayKT, Nz(lt.QuangDuong,0) AS QuangDuong,
        c.ThuTu, c.NgayThamQuan, c.GioDen,
        IIf(IsNull(c.GioDen), Null, DateAdd('n', Nz(l.ThoiLuongThamQuan, 60), c.GioDen)) AS GioDi,
        d.TenDDDV, Nz(c.SoLuongVeDDDV,1) * Nz(d.GiaVe, 0) AS ThanhTienVe,
        IIf(IsNull(c.MaDVDK), 0, Nz(c.SoLuongDVDK, 0) * Nz(ldv.ChiPhi, 0)) AS ThanhTienDVDK,
        l.TenLoaiDDDV, l.ThoiLuongThamQuan, x.TenXP,
        IIf(c.GioDen Is Null, 'Chờ tối ưu', IIf(c.NgayThamQuan < Date(), 'Đã tham quan', 'Chưa đi')) AS TTDiem
        FROM ((((((((LichTrinh AS lt INNER JOIN KhachHang AS k ON lt.MaKH = k.MaKH)
        INNER JOIN LoaiKH AS lkh ON k.MaLoaiKH = lkh.MaLoaiKH)
        LEFT JOIN NhanVien AS nv ON lt.MaNV = nv.MaNV)
        INNER JOIN ChiTietLichTrinh AS c ON lt.MaLT = c.MaLT)
        INNER JOIN DiemDenDichVu AS d ON c.MaDDDV = d.MaDDDV)
        INNER JOIN LoaiDDDV AS l ON d.MaLoaiDDDV = l.MaLoaiDDDV)
        INNER JOIN XaPhuong AS x ON d.MaXP = x.MaXP)
        LEFT JOIN DVDiKem AS dv ON c.MaDVDK = dv.MaDVDK)
        LEFT JOIN LoaiDVDK AS ldv ON dv.MaLoaiDVDK = ldv.MaLoaiDVDK"""

    rb = ReportBuilder(a, "rptLichTrinh", "Phiếu Lịch trình tham quan cá nhân - Dokkaebi Travel", sql, w_cm=18.6)
    rb.sort_by("NgayThamQuan")
    rb.sort_by("GioDen")
    rb.sort_by("ThuTu")

    rb.sec_height(acHeader, 5.05)
    rb.letterhead(logo_path, "LỊCH TRÌNH THAM QUAN CÁ NHÂN TỐI ƯU")

    rb.rect(acHeader, 0.1, 2.7, 18.4, 2.15, bg=C_LIGHT, border=C_BORDER)
    rb.textbox(acHeader, 0.35, 2.86, 17.9, 0.55,
               '="Mã lịch trình: " & [MaLT] & "     |     Nhân viên phụ trách: " & Nz([TenNV],"") & "     |     Tổng quãng đường tối ưu: " & Format(Nz([QuangDuong],0),"0.00") & " km"',
               size=9, bold=True, color=C_PRIMARY)
    rb.textbox(acHeader, 0.35, 3.48, 17.9, 0.55,
               '="Khách hàng: " & [TenKhach] & " (" & Nz([TenLoaiKH],"") & ")     |     Điện thoại: " & Nz([SDTKhach],"-")',
               size=9)
    rb.textbox(acHeader, 0.35, 4.10, 17.9, 0.55,
               '="Thời gian chuyến đi: " & Format([NgayBD],"dd/mm/yyyy") & " đến " & Format([NgayKT],"dd/mm/yyyy") & " (" & (DateDiff("d",[NgayBD],[NgayKT])+1) & " ngày)"',
               size=9)

    rb.sec_height(acPageHeader, 0.85)
    rb.rect(acPageHeader, 0.1, 0.05, 18.4, 0.75, bg=C_PRIMARY, border=C_PRIMARY)
    cols = [
        (0.15, 0.85, "#", 2),
        (1.05, 2.05, "Ngày đi", 2),
        (3.15, 2.2, "Khung giờ", 2),
        (5.40, 4.85, "Điểm đến tham quan", 1),
        (10.30, 2.85, "Loại hình", 1),
        (13.20, 2.0, "Phường/Xã", 1),
        (15.25, 1.25, "Phút", 3),
        (16.55, 1.9, "Trạng thái", 2),
    ]
    for cx, cw, ct, ca in cols:
        rb.label(acPageHeader, cx, 0.18, cw, 0.5, ct, size=8, bold=True, color=C_WHITE, align=ca)

    rb.sec_height(acDetail, 0.75)
    rb.rect(acDetail, 0.1, 0.71, 18.4, 0.02, bg=C_BORDER, border=C_BORDER)
    rb.textbox(acDetail, 0.15, 0.12, 0.85, 0.5, "ThuTu", size=8, align=2)
    rb.textbox(acDetail, 1.05, 0.12, 2.05, 0.5, "NgayThamQuan", size=8, align=2, fmt="dd/mm/yyyy")
    rb.textbox(acDetail, 3.15, 0.12, 2.2, 0.5, '=Format([GioDen],"hh:nn") & " - " & Format([GioDi],"hh:nn")', size=8, align=2)
    rb.textbox(acDetail, 5.40, 0.12, 4.85, 0.5, "TenDDDV", size=8, bold=True)
    rb.textbox(acDetail, 10.30, 0.12, 2.85, 0.5, "TenLoaiDDDV", size=8)
    rb.textbox(acDetail, 13.20, 0.12, 2.0, 0.5, "TenXP", size=8)
    rb.textbox(acDetail, 15.25, 0.12, 1.25, 0.5, "ThoiLuongThamQuan", size=8, align=3)
    rb.textbox(acDetail, 16.55, 0.12, 1.9, 0.5, '=Nz([TTDiem],"Chưa đi")', size=8, align=2)

    rb.sec_height(acFooter, 3.1)
    rb.rect(acFooter, 0.1, 0.15, 18.4, 0.82, bg=C_LIGHT, border=C_BORDER)
    rb.textbox(acFooter, 0.35, 0.3, 17.9, 0.52,
               '="Tổng: " & Count(*) & " điểm  |  Tổng TG: " & Sum(Nz([ThoiLuongThamQuan],0)) & " phút  |  Vé: " & Format(Sum(Nz([ThanhTienVe],0)),"#,##0") & " đ  |  DVĐK: " & Format(Sum(Nz([ThanhTienDVDK],0)),"#,##0") & " đ"',
               size=9, bold=True, color=C_PRIMARY)
    rb.label(acFooter, 1.5, 1.25, 6.0, 0.5, "KHÁCH HÀNG XÁC NHẬN", size=9, bold=True, align=2)
    rb.label(acFooter, 11.0, 1.25, 6.0, 0.5, "ĐẠI DIỆN DOKKAEBI TRAVEL", size=9, bold=True, align=2)
    rb.label(acFooter, 1.5, 1.75, 6.0, 0.45, "(Ký và ghi rõ họ tên)", size=8, color=C_GRAY, align=2)
    rb.label(acFooter, 11.0, 1.75, 6.0, 0.45, "(Nhân viên tư vấn / điều hành)", size=8, color=C_GRAY, align=2)

    rb.page_footer()
    rb.finish()


def build_rptChiPhiLichTrinh(a, logo_path):
    sql = """SELECT c.MaDDDV, lt.MaLT, k.HoKH & ' ' & k.TenKH AS TenKhach, k.SDT AS SDTKhach,
        nv.HoNV & ' ' & nv.TenNV AS TenNV, lt.NgayBD, lt.NgayKT, Nz(lt.QuangDuong,0) AS QuangDuong,
        c.ThuTu, Nz(c.NgayThamQuan, lt.NgayBD) AS NgaySuDung, c.GioDen,
        d.TenDDDV, Nz(d.GiaVe, 0) AS GiaVe, Nz(c.SoLuongVeDDDV, 1) AS SoLuongVeDDDV,
        Nz(c.SoLuongVeDDDV, 1) * Nz(d.GiaVe, 0) AS ThanhTienVe,
        IIf(IsNull(c.MaDVDK), '-', dv.TenDVDK & ' x' & Nz(c.SoLuongDVDK, 0)) AS DVDKMoTa,
        IIf(IsNull(c.MaDVDK), 0, Nz(c.SoLuongDVDK, 0) * Nz(ldv.ChiPhi, 0)) AS ThanhTienDVDK,
        Nz(c.SoLuongVeDDDV, 1) * Nz(d.GiaVe, 0) + IIf(IsNull(c.MaDVDK), 0, Nz(c.SoLuongDVDK, 0) * Nz(ldv.ChiPhi, 0)) AS TongThanhTien,
        IIf(c.GioDen Is Null, 'Chờ tối ưu', IIf(c.NgayThamQuan < Date(), 'Đã tham quan', 'Chưa đi')) AS TrangThai
        FROM (((((((ChiTietLichTrinh AS c INNER JOIN LichTrinh AS lt ON c.MaLT = lt.MaLT)
        INNER JOIN KhachHang AS k ON lt.MaKH = k.MaKH)
        LEFT JOIN NhanVien AS nv ON lt.MaNV = nv.MaNV)
        INNER JOIN DiemDenDichVu AS d ON c.MaDDDV = d.MaDDDV)
        INNER JOIN LoaiDDDV AS l ON d.MaLoaiDDDV = l.MaLoaiDDDV)
        INNER JOIN XaPhuong AS x ON d.MaXP = x.MaXP)
        LEFT JOIN DVDiKem AS dv ON c.MaDVDK = dv.MaDVDK)
        LEFT JOIN LoaiDVDK AS ldv ON dv.MaLoaiDVDK = ldv.MaLoaiDVDK"""

    rb = ReportBuilder(a, "rptChiPhiLichTrinh",
                       "Phiếu dự toán chi phí vé & dịch vụ đi kèm - Dokkaebi Travel",
                       sql, w_cm=18.6)
    rb.sort_by("NgaySuDung")
    rb.sort_by("ThuTu")

    rb.sec_height(acHeader, 4.55)
    rb.letterhead(logo_path, "PHIẾU DỰ TOÁN CHI PHÍ VÉ THAM QUAN & DỊCH VỤ ĐI KÈM")

    rb.rect(acHeader, 0.1, 2.7, 18.4, 1.65, bg=C_LIGHT, border=C_BORDER)
    rb.textbox(acHeader, 0.35, 2.86, 17.9, 0.55,
               '="Lịch trình: " & [MaLT] & "     |     Khách hàng: " & [TenKhach] & "     |     SĐT: " & Nz([SDTKhach],"-")',
               size=9, bold=True, color=C_PRIMARY)
    rb.textbox(acHeader, 0.35, 3.48, 17.9, 0.55,
               '="Thời gian: " & Format([NgayBD],"dd/mm/yyyy") & " - " & Format([NgayKT],"dd/mm/yyyy") & "     |     Điều hành: " & Nz([TenNV],"") & "     |     Quãng đường: " & Format(Nz([QuangDuong],0),"0.00") & " km"',
               size=9)

    rb.sec_height(acPageHeader, 0.85)
    rb.rect(acPageHeader, 0.1, 0.05, 18.4, 0.75, bg=C_PRIMARY, border=C_PRIMARY)
    cols = [
        (0.15, 0.65, "#", 2),
        (0.85, 1.75, "Ngày đi", 2),
        (2.65, 3.75, "Điểm đến tham quan", 1),
        (6.45, 0.85, "SL vé", 2),
        (7.35, 2.00, "Tiền vé (đ)", 3),
        (9.40, 3.55, "DV đi kèm (SL)", 1),
        (13.00, 1.85, "Tiền DV (đ)", 3),
        (14.90, 2.00, "Tổng cộng", 3),
        (16.95, 1.50, "Trạng thái", 2),
    ]
    for cx, cw, ct, ca in cols:
        rb.label(acPageHeader, cx, 0.18, cw, 0.5, ct, size=8, bold=True, color=C_WHITE, align=ca)

    rb.sec_height(acDetail, 0.75)
    rb.rect(acDetail, 0.1, 0.71, 18.4, 0.02, bg=C_BORDER, border=C_BORDER)
    rb.textbox(acDetail, 0.15, 0.12, 0.65, 0.5, "ThuTu", size=8, align=2)
    rb.textbox(acDetail, 0.85, 0.12, 1.75, 0.5, "NgaySuDung", size=8, align=2, fmt="dd/mm/yyyy")
    rb.textbox(acDetail, 2.65, 0.12, 3.75, 0.5, "TenDDDV", size=8, bold=True)
    rb.textbox(acDetail, 6.45, 0.12, 0.85, 0.5, "SoLuongVeDDDV", size=8, align=2)
    rb.textbox(acDetail, 7.35, 0.12, 2.00, 0.5, "ThanhTienVe", size=8, align=3, fmt="#,##0")
    rb.textbox(acDetail, 9.40, 0.12, 3.55, 0.5, "DVDKMoTa", size=8)
    rb.textbox(acDetail, 13.00, 0.12, 1.85, 0.5, "ThanhTienDVDK", size=8, align=3, fmt="#,##0")
    rb.textbox(acDetail, 14.90, 0.12, 2.00, 0.5, "TongThanhTien", size=8, bold=True, align=3, fmt="#,##0")
    rb.textbox(acDetail, 16.95, 0.12, 1.50, 0.5, "TrangThai", size=8, align=2)

    rb.sec_height(acFooter, 6.8)
    rb.rect(acFooter, 0.1, 0.15, 18.4, 0.85, bg=C_LIGHT, border=C_BORDER)
    rb.textbox(acFooter, 0.35, 0.3, 17.9, 0.55,
               '="Số chặng: " & Count(*) & "  |  Tiền vé: " & Format(Sum(Nz([ThanhTienVe],0)),"#,##0") & " đ  |  Tiền DVĐK: " & Format(Sum(Nz([ThanhTienDVDK],0)),"#,##0") & " đ  |  TỔNG CỘNG: " & Format(Sum(Nz([TongThanhTien],0)),"#,##0") & " đ"',
               size=9, bold=True, color=C_GREEN)
    rb.label(acFooter, 0.15, 1.15, 18.3, 0.5,
             "GỢI Ý DỊCH VỤ ĐI KÈM CÙNG XÃ / PHƯỜNG (GIÁ THAM KHẢO TỪ qryGoiYDVDK):",
             size=9, bold=True, color=C_PRIMARY)
    t_gy = rb.textbox(acFooter, 0.15, 1.70, 18.3, 3.65, "=GoiYDVDKText([MaLT])", size=8, color=C_TEXT, border=True)
    t_gy.CanGrow = True
    rb.label(acFooter, 1.5, 5.65, 6.0, 0.5, "KHÁCH HÀNG", size=9, bold=True, align=2)
    rb.label(acFooter, 11.0, 5.65, 6.0, 0.5, "PHÒNG ĐIỀU HÀNH DOKKAEBI TRAVEL", size=9, bold=True, align=2)

    rb.page_footer()
    rb.finish()


def build_rptThongKeTongHop(a, logo_path):
    rb = ReportBuilder(a, "rptThongKeTongHop", "Báo cáo Thống kê tổng hợp lịch trình - Dokkaebi Travel",
                       "SELECT * FROM qryLichTrinhTongHop", w_cm=18.6)
    rb.sort_by("NgayBD", descending=True)

    rb.sec_height(acHeader, 2.8)
    rb.letterhead(logo_path, "BÁO CÁO THỐNG KÊ TỔNG HỢP LỊCH TRÌNH DU LỊCH")

    rb.sec_height(acPageHeader, 0.85)
    rb.rect(acPageHeader, 0.1, 0.05, 18.4, 0.75, bg=C_PRIMARY, border=C_PRIMARY)
    cols = [
        (0.15, 1.35, "Mã LT", 2),
        (1.55, 3.85, "Khách hàng", 1),
        (5.45, 2.35, "Hạng TV", 1),
        (7.85, 2.85, "NV phụ trách", 1),
        (10.75, 3.15, "Thời gian đi", 2),
        (13.95, 0.95, "Ngày", 2),
        (14.95, 1.95, "Tổng CP (đ)", 3),
        (16.95, 1.50, "Km", 3),
    ]
    for cx, cw, ct, ca in cols:
        rb.label(acPageHeader, cx, 0.18, cw, 0.5, ct, size=8, bold=True, color=C_WHITE, align=ca)

    rb.sec_height(acDetail, 0.72)
    rb.rect(acDetail, 0.1, 0.68, 18.4, 0.02, bg=C_BORDER, border=C_BORDER)
    rb.textbox(acDetail, 0.15, 0.1, 1.35, 0.5, "MaLT", size=8, bold=True, align=2)
    rb.textbox(acDetail, 1.55, 0.1, 3.85, 0.5, "HoTenKH", size=8)
    rb.textbox(acDetail, 5.45, 0.1, 2.35, 0.5, "TenLoaiKH", size=8)
    rb.textbox(acDetail, 7.85, 0.1, 2.85, 0.5, "HoTenNV", size=8)
    rb.textbox(acDetail, 10.75, 0.1, 3.15, 0.5, '=Format([NgayBD],"dd/mm/yy") & " - " & Format([NgayKT],"dd/mm/yy")', size=8, align=2)
    rb.textbox(acDetail, 13.95, 0.1, 0.95, 0.5, "SoNgay", size=8, align=2)
    rb.textbox(acDetail, 14.95, 0.1, 1.95, 0.5, "TongChiPhi", size=8, align=3, fmt="#,##0")
    rb.textbox(acDetail, 16.95, 0.1, 1.50, 0.5, "QuangDuong", size=8, align=3, fmt="0.00")

    rb.sec_height(acFooter, 1.4)
    rb.rect(acFooter, 0.1, 0.2, 18.4, 0.9, bg=C_LIGHT, border=C_BORDER)
    rb.textbox(acFooter, 0.35, 0.38, 17.9, 0.55,
               '="TỔNG KẾT: " & Count(*) & " lịch trình  |  Vé: " & Format(Sum(Nz([TongTienVe],0)),"#,##0") & " đ  |  DVĐK: " & Format(Sum(Nz([TongTienDVDK],0)),"#,##0") & " đ  |  Tổng CP: " & Format(Sum(Nz([TongChiPhi],0)),"#,##0") & " đ  |  " & Format(Sum(Nz([QuangDuong],0)),"0.00") & " km"',
               size=8, bold=True, color=C_PRIMARY)

    rb.page_footer()
    rb.finish()
