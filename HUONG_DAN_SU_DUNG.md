# HƯỚNG DẪN SỬ DỤNG HỆ THỐNG DOKKAEBI TRAVEL
## ĐỀ TÀI: XÂY DỰNG HỆ THỐNG TỐI ƯU HÓA LỊCH TRÌNH CÁ NHÂN — CÔNG TY DOKKAEBI TRAVEL
*(Nhóm 1 – Lớp 67TTQL – Khoa Công nghệ Thông tin, Trường Đại học Nha Trang)*

---

## 1. Liên kết kiểm chứng trực tuyến & Mã nguồn
- **Ứng dụng Web PWA & Cloud API (Vercel + Supabase)**: https://dokkaebi-travel-gis.vercel.app
- **Kho mã nguồn đầy đủ (GitHub)**: https://github.com/Ddcc0022/dokkaebi-travel-gis
- **Trang phát hành bộ cài Windows & Android APK (v11.0)**: https://github.com/Ddcc0022/dokkaebi-travel-gis/releases/tag/v11.0
- **Quy trình CI/CD đóng gói Android APK (GitHub Actions)**: https://github.com/Ddcc0022/dokkaebi-travel-gis/actions

---

## 2. Cài đặt & Khởi chạy phần mềm

### Cách 1: Tải về & Cài đặt phần mềm Windows độc lập — KHÔNG cần Microsoft Access (Khuyên dùng)
- Tải **`DokkaebiTravel_Setup.exe`** *(hoặc bản nén **`DokkaebiTravel_Setup.zip`**)*.
- Nháy đúp chạy **`DokkaebiTravel_Setup.exe`** → nhấn **`⬇ Cài đặt ngay`**:
  - **Bản đồ GIS Nha Trang thực tế**: Hệ thống GIS đa lớp chuẩn tọa độ WGS84 (`EPSG:4326`) & `UTM Zone 49N` (`EPSG:32649`), gồm **11 đa giác Xã/Phường nhiều đỉnh**, 27 điểm đến, 19 đối tác dịch vụ (chỉ Quản trị viên), 5 chế độ bản đồ + lớp Nhiệt (Heatmap), **phân tích Vùng đệm bán kính (Buffer `0.5–5 km`)**, **truy vấn không gian Point-in-Polygon**, **công cụ đo khoảng cách / diện tích**, chọn tọa độ trực tiếp trên bản đồ (**Map Coordinate Picker**) và **xuất chuẩn `.geojson`, `.kml`, `.gpx`**.
  - **Giao diện Maritime Studio hiện đại**: Chạy **độc lập trên Windows 10/11 (64-bit)** với CSDL SQLite + đồng bộ Cloud Supabase PostgreSQL (**11 bảng nghiệp vụ chuẩn PDM, 52 cột, 10 khóa ngoại, 14 ràng buộc toàn vẹn phi khóa `R1–R14`** + 3 bảng hệ thống `sys_TaiKhoan`, `sys_ViTriLive`, `sys_ChiTietDVDK` ở tầng phần mềm).
  - Tự động giải nén bộ phần mềm & 214 ô bản đồ Nha Trang offline vào `%LOCALAPPDATA%\Programs\DokkaebiTravel`, tạo shortcut **Desktop / Start Menu** và trình gỡ cài đặt chuẩn trong **Windows Settings → Apps**.

### Cách 2: Mở tệp cơ sở dữ liệu Microsoft Access gốc (Kiểm tra thiết kế CSDL & Access)
1. Mở trực tiếp tệp **DokkaebiTravel.accdb** bằng **Microsoft Access (Office 2016 / 2019 / 2021 / Microsoft 365)**.
2. Hệ thống bật sẵn thanh điều hướng bên trái (**Navigation Pane**) để quan sát trực tiếp **ĐÚNG 11 Bảng (`Tables`) chuẩn PDM (52 cột)**, **10 dây liên kết khóa ngoại (`LimitToList = True`)**, **14 Truy vấn (`Queries`)**, **23 Biểu mẫu (`Forms/Subforms`)**, **3 Báo cáo (`Reports`)** và **4 Module VBA**; toàn bộ Form và Report đặt **`Pop Up = No`**.
3. Mở **`Database Tools -> Relationships`** để kiểm tra trực tiếp 10 dây liên kết 11 bảng, hoặc mở màn hình **`frmDangNhap`** để thao tác đầy đủ 4 vai trò.

### Cách 3: Cài đặt trên Điện thoại Android / Web Mobile PWA
- Tải trực tiếp **`DokkaebiTravel.apk`** (Android 8.0 trở lên) từ GitHub Releases v11.0 hoặc mở https://dokkaebi-travel-gis.vercel.app trên Chrome/Safari (**Thêm vào Màn hình chính**).

---

## 3. Tài khoản đăng nhập & Phân quyền (4 nhóm tác nhân)

| Nhóm tác nhân | Tài khoản | Mật khẩu | Quyền hạn trong hệ thống |
| :--- | :--- | :--- | :--- |
| **Quản trị viên (LNV01)** | `nv01` | `123456` | Toàn quyền quản trị: nhân viên/phân quyền, sao lưu/phục hồi, 7 bảng danh mục, điểm đến, khách hàng, lịch trình, **đủ 5 chế độ Bản đồ GIS (kể cả Đối tác DV đi kèm & 11 Xã/Phường)**, thống kê `TK01–TK06` và Trợ lý AI Chatbot. |
| **Nhân viên (LNV02–LNV04)** | `nv02` *(hoặc `nv03`, `nv05`)* | `123456` | Quản lý khách hàng, nâng hạng thành viên, quản lý điểm đến, lập/tối ưu lịch trình, đề xuất & đặt nhiều DV đi kèm, báo sự cố, xem thống kê `TK01–TK06` và **Bản đồ GIS (ĐĐDV, Lịch trình, Theo KH)**. |
| **Khách hàng** | `kh001` *(hoặc SĐT/Gmail/Đăng ký mới)* | `123456` | Cập nhật hồ sơ cá nhân, tự nâng hạng thẻ, tạo lịch trình bằng AI Prompt / tự chọn điểm (ẩn Mã LT tới khi Lưu), tối ưu hóa lộ trình, thuê nhiều DV đi kèm, dẫn đường GPS, chia sẻ mã QR / `.ics` và xem **Bản đồ GIS cá nhân**. |
| **Khách vãng lai** | *(Bấm **`Vào xem không cần đăng nhập`**)* | *(Không cần)* | Tra cứu 27 điểm đến dịch vụ TP. Nha Trang, xem bản đồ tổng quan ĐĐDV, hỏi Trợ lý AI tổng quan hoặc đăng ký tài khoản mới. |

---

## 4. Cấu trúc Cơ sở dữ liệu chuẩn hóa (11 bảng – 52 cột – 10 khóa ngoại – 14 RBTV `R1–R14`)

- **11 bảng chuẩn PDM (khớp tuyệt đối ERD/Access)**: `XaPhuong`, `LoaiDDDV`, `DiemDenDichVu` (kèm `GiaVe`), `LoaiDVDK`, `DVDiKem`, `LoaiNV`, `NhanVien`, `LoaiKH`, `KhachHang`, `LichTrinh`, `ChiTietLichTrinh` (6 cột: `MaDDDV, MaLT, ThuTu, NgayThamQuan, GioDen, SoLuongVeDDDV`). Toàn bộ cột suy diễn (`TrangThai`, `GhiChu`, `GioDi`, `ThanhTienVe`, `ThanhTienDVDK`, `TongThanhTien`, `SoGioMoCua`, `Tuoi`, `KhoangCachKm`...) được tính động trong 14 Query/View.
- **14 Ràng buộc toàn vẹn phi khóa (`R1–R14`)**:
  - **`R1`**: `NgayKT >= NgayBD` trên `LichTrinh`.
  - **`R2`**: `QuangDuong >= 0` và khi có `ShapeLT` thì `QuangDuong > 0` trên `LichTrinh`.
  - **`R3`**: `GioDong > GioMo` trên `DiemDenDichVu`.
  - **`R4`**: `ChiPhi >= 0` trên `LoaiDVDK`.
  - **`R5`**: `GioiTinh ∈ {'Nam', 'Nữ', 'Khác'}` trên `KhachHang`.
  - **`R6`**: `NgaySinh < Date()` trên `KhachHang`.
  - **`R7`**: `SDT` và `Gmail` duy nhất, `Gmail` chứa `@` trên `KhachHang`.
  - **`R8`**: `ThoiLuongThamQuan > 0` trên `LoaiDDDV`.
  - **`R9`**: `ShapeDDDV`, `ShapeDVDK` đúng chuẩn WKT `POINT(KinhDo ViDo)` trong phạm vi Nha Trang (`11.5–12.6°N`, `108.8–109.6°E`).
  - **`R10`**: `ShapeXP` đúng chuẩn WKT `POLYGON(...)` tối thiểu 4 đỉnh trên `XaPhuong`.
  - **`R11`**: `ThuTu > 0` trên `ChiTietLichTrinh`.
  - **`R12`**: `NgayThamQuan ∈ [NgayBD, NgayKT]`, `GioDen ∈ [GioMo, GioDong]`, `SoLuongVeDDDV > 0` trên `ChiTietLichTrinh`.
  - **`R13`**: `(MaLT, ThuTu)` khác rỗng là duy nhất trên `ChiTietLichTrinh`.
  - **`R14`**: `GiaVe >= 0` trên `DiemDenDichVu`.
- **Tầng ứng dụng (Windows/Web/Android)**: Bổ sung 3 bảng hệ thống `sys_TaiKhoan` (mật khẩu SHA-256), `sys_ViTriLive` (GPS thời gian thực), `sys_ChiTietDVDK` (cho phép 1 điểm đến thuê nhiều dịch vụ đi kèm với `SoLuongDVDK > 0`).

---

## 5. Kịch bản Demo nhanh (5 phút)
1. **Đăng nhập Quản trị (`nv01` / `123456`)**: Giới thiệu Dashboard, 6 chỉ tiêu thống kê `TK01–TK06` & biểu đồ trực quan, phân tích điểm nghẽn giờ cao điểm.
2. **Demo Lập & Tối ưu hóa lộ trình**:
   - Chọn ngày đi/ngày về (vd. ngày 17–18), bấm **`1. Tự chọn điểm`** nhập tổng số điểm muốn đi (vd. `3`) → hệ thống chọn đúng tổng 3 điểm và tự phân bổ đều cho các ngày đã chọn.
   - Bấm **`2. Tối ưu lịch trình`** (ALNS + Simulated Annealing trên đồ thị OSRM + tuyến vịnh) và mở **Bản đồ WebGIS 3 vùng**.
3. **Demo Đặt nhiều dịch vụ đi kèm & Xuất PDF / QR / .ICS**:
   - Tại chặng bất kỳ, bấm **`3. Đăng ký & Đề xuất DV đi kèm`** để gắn 2+ dịch vụ đi kèm, quan sát tổng chi phí cập nhật tức thì (`0 ms`), bấm **In / Xuất PDF**, **Chia sẻ QR** hoặc **Lịch .ICS**.
4. **Demo Trợ lý AI Chatbot & Dẫn đường GPS**: Thử tạo lịch trình bằng câu nói tự nhiên (`2 ngày cho 2 người ngân sách 2 triệu...`) và thử cảnh báo thời tiết Open-Meteo / Geofence 200 m.
