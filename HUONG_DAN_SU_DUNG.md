# HƯỚNG DẪN SỬ DỤNG PHẦN MỀM MICROSOFT ACCESS
## ĐỀ TÀI: XÂY DỰNG HỆ THỐNG TỐI ƯU HÓA LỊCH TRÌNH CÁ NHÂN — CÔNG TY DOKKAEBI TRAVEL
*(Nhóm 1 – Lớp 67TTQL – Khoa Công nghệ Thông tin, Trường Đại học Nha Trang)*

---

## 1. Cài đặt & Khởi chạy phần mềm

### Cách 1: Tải về & Cài đặt phần mềm Windows độc lập — KHÔNG cần Microsoft Access (Khuyên dùng)
- Chỉ cần tải **1 tệp duy nhất**: **`DokkaebiTravel_Setup.exe`** *(hoặc bản nén **`DokkaebiTravel_Setup.zip`** nếu gửi qua Zalo / Gmail / Messenger)*.
- Nháy đúp chạy **`DokkaebiTravel_Setup.exe`** → nhấn **`⬇ Cài đặt ngay`**:
  - **Bản đồ GIS Nha Trang thực tế**: Hệ thống GIS đa lớp chuẩn tọa độ WGS84 (`EPSG:4326`) & `UTM Zone 49N` (`EPSG:32649`), gồm **11 đa giác Xã/Phường nhiều đỉnh**, 27 điểm đến, 19 đối tác dịch vụ (chỉ Quản trị viên), 4 chế độ bản đồ + lớp Nhiệt (Heatmap), **phân tích Vùng đệm bán kính (Buffer `0.5–5 km`)**, **truy vấn không gian Point-in-Polygon**, **công cụ đo khoảng cách / diện tích**, chọn tọa độ trực tiếp trên bản đồ (**Map Coordinate Picker**) và **xuất chuẩn `.geojson`, `.kml`, `.gpx`**.
- **Giao diện Maritime Studio hiện đại**: Thanh điều hướng bên trái có thể thu gọn theo vai trò, biểu đồ SVG thống kê trực quan, chạy **hoàn toàn độc lập (Offline-ready) trên Windows 10/11** với CSDL SQLite (**11 bảng chuẩn PDM**, **13 khóa ngoại**, **18 ràng buộc phi khóa `R1`–`R18`**) — **không cần cài Microsoft Access, Office hay Python**.
  - Tự động giải nén toàn bộ phần mềm & bản đồ Nha Trang offline vào máy (`%LOCALAPPDATA%\Programs\DokkaebiTravel`).
  - Tự động tạo biểu tượng **`Dokkaebi Travel`** ngoài màn hình **Desktop**, trong **Start Menu**, và có trình gỡ cài đặt sạch sẽ trong **Windows Settings → Installed Apps**.

### Cách 2: Mở tệp cơ sở dữ liệu Microsoft Access gốc (Phục vụ kiểm tra thiết kế Access)
1. Mở trực tiếp tệp **DokkaebiTravel.accdb** bằng **Microsoft Access (Office 2016 / 2019 / 2021 / Microsoft 365)**.
2. Hệ thống bật sẵn thanh điều hướng bên trái (**Navigation Pane**) để quan sát trực tiếp **ĐÚNG 11 Bảng (`Tables`) chuẩn PDM**, **11 Truy vấn (`Queries`)**, **25 Biểu mẫu (`Forms`)**, **3 Báo cáo (`Reports`)** và 3 Module VBA; đồng thời toàn bộ Form và Report được đặt **`Pop Up = No`** để hiển thị tích hợp ngay bên trong cửa sổ Microsoft Access theo dạng thẻ (*Tabbed Documents*).
3. Mở **`Database Tools -> Relationships`** để kiểm tra trực tiếp liên kết 11 bảng, hoặc sử dụng màn hình **`frmDangNhap`** mở sẵn trong Access để thao tác đầy đủ 4 vai trò.

---

## 2. Tài khoản đăng nhập & Phân quyền (4 nhóm tác nhân)
Trên màn hình `frmDangNhap`, có thể dùng ô **`Chọn nhanh`** hoặc nhập trực tiếp:

| Nhóm tác nhân | Tài khoản | Mật khẩu | Quyền hạn trong hệ thống |
| :--- | :--- | :--- | :--- |
- **Quản trị viên** | `admin` | `admin123` | Toàn quyền trên cả 6 phân hệ: quản lý tài khoản, sao lưu/khôi phục CSDL, cập nhật 7 bảng danh mục, điểm đến, khách hàng, lập lịch trình, thống kê và **tất cả các chế độ Bản đồ GIS (bao gồm chế độ Đối tác dịch vụ đi kèm & 11 Xã/Phường)**. |
| **Nhân viên** | `nhanvien` *(hoặc `nv03`, `nv05`)* | `123456` | Quản lý khách hàng, gia hạn thành viên, quản lý điểm đến, lập/tối ưu lịch trình, đặt dịch vụ (Booking), xử lý sự cố, xem thống kê và **Bản đồ GIS (Tổng quan ĐĐDV, Theo lịch trình kèm Chọn Mã LT & dẫn đường, Theo KH)**. |
| **Khách hàng** | `khachhang` *(hoặc `seoyeon`, `minho`)* | `123456` | Quản lý hồ sơ cá nhân, tra cứu điểm đến, tự tạo yêu cầu lịch trình mới (ẩn mã LT trước khi lưu), tối ưu hóa lộ trình, báo sự cố và **Bản đồ GIS (Tổng quan ĐĐDV, Xem lộ trình & dẫn đường theo Mã LT của mình, ĐĐDV cá nhân)**. |
| **Người dùng vãng lai** | *(Bấm nút **`Tra cứu vãng lai`**)* | *(Không cần)* | Tìm kiếm, lọc điểm đến theo khung giờ/loại hình/Xã Phường, **xem bản đồ Tổng quan các ĐĐDV TP. Nha Trang**, đăng ký tài khoản khách hàng mới và xem trợ giúp. |

*(Lưu ý: Tài khoản `nv04` đang được để mẫu ở trạng thái `Vô hiệu hóa` để kiểm thử tính năng chặn đăng nhập).*

---

## 3. Cấu trúc Cơ sở dữ liệu & Liên kết Logic

### 3.1. Hệ thống ĐÚNG 11 Bảng dữ liệu chuẩn sơ đồ PDM (Hình 3.12)
Toàn bộ hệ thống sử dụng **đúng 11 bảng vật lý** trùng khớp 100% với sơ đồ PDM của tiểu luận (không phát sinh bảng thừa):
- **4 lớp dữ liệu không gian (GIS WKT)**:
  1. `XaPhuong` (`POLYGON`): 11 xã/phường tại TP. Nha Trang (`MaXP`, `TenXP`, `ViDo`, `KinhDo`, `ShapeXP`).
  2. `DiemDenDichVu` (`POINT`): 27 điểm tham quan/ẩm thực/biển đảo/tắm bùn thực tế tại Nha Trang (`MaDDDV`, `MaLoaiDDDV`, `MaXP`, `GioMo`, `GioDong`, `ViDo`, `KinhDo`, `ShapeDDDV`, `GiaVe`, `TrangThai`...).
  3. `DVDiKem` (`POINT`): 19 đối tác dịch vụ đi kèm theo từng Xã/Phường (`MaDVDK`, `MaXP`, `MaLoaiDVDK`, `TenDVDK`, `ShapeDVDK`...).
  4. `LichTrinh` (`LINESTRING` / Polyline): Lịch trình chuyến đi của du khách (`MaLT`, `MaNV`, `MaKH`, `NgayBD`, `NgayKT`, `QuangDuong`, `ShapeLT`, `NganSach`, `MaLoaiUuTien`, `TenNoiO`...).
- **7 bảng danh mục & chi tiết PDM còn lại**:
  5. `LoaiDDDV`: Danh mục loại hình điểm đến & thời lượng tham quan chuẩn (`R8`).
  6. `LoaiDVDK`: Danh mục loại dịch vụ đi kèm & chi phí cơ sở (`R4`).
  7. `ChiTietLichTrinh`: Chi tiết từng chặng tham quan trong lịch trình, đồng thời lưu thông tin gắn kết dịch vụ đi kèm theo chặng (`MaDVDK`, `SoLuongDV`, `ThanhTienDV`, `TrangThaiDV`) và biến động/sự cố phát sinh trên chặng (`LoaiSuCo`, `ThoiGianSuCo`, `MaDDDVThayThe`, `KetQuaSuCo`).
  8. `NhanVien`: Hồ sơ nhân sự kèm thông tin tài khoản đăng nhập hệ thống (`TenDangNhap`, `MatKhau`, `VaiTro`, `TrangThaiTK`).
  9. `LoaiNV`: Danh mục bộ phận / loại nhân viên.
  10. `KhachHang`: Hồ sơ du khách, thông tin gia hạn gói thành viên (`NgayGiaHanTV`, `NgayHetHanTV`, `SoLanGiaHan`, `PhiDaDong`) và tài khoản đăng nhập du khách.
  11. `LoaiKH`: Danh mục phân hạng khách hàng & gói thành viên.

- **3.2. Hệ thống 13 Khóa ngoại (Lookup ComboBox) & 18 Ràng buộc toàn vẹn phi khóa (`R1` – `R18`)**
  - Toàn bộ **13 cột khóa ngoại** (`DiemDenDichVu.MaLoaiDDDV/MaXP`, `DVDiKem.MaXP/MaLoaiDVDK`, `NhanVien.MaLoaiNV`, `KhachHang.MaLoaiKH`, `LichTrinh.MaNV/MaKH/MaLoaiUuTien`, `ChiTietLichTrinh.MaLT/MaDDDV/MaDVDK/MaDDDVThayThe`) được ràng buộc toàn vẹn tham chiếu ở tầng CSDL (`AllowZeroLength = False`) và cấu hình sẵn **ComboBox chọn từ bảng cha (`DisplayControl = acComboBox`, `LimitToList = True`)** trên cả bảng dữ liệu Access lẫn Form/Subform.
- **`R1`**: `NgayKT >= NgayBD` trên bảng `LichTrinh`.
- **`R2`**: `QuangDuong > 0` (hoặc rỗng khi mới tạo chưa tối ưu) trên bảng `LichTrinh`.
- **`R3`**: `GioDong > GioMo` trên bảng `DiemDenDichVu`.
- **`R4`**: `ChiPhi >= 0` trên bảng `LoaiDVDK`.
- **`R5`**: `GioiTinh In ("Nam", "Nữ", "Khác")` trên bảng `KhachHang` (và `NhanVien`).
- **`R6`**: `NgaySinh < Date()` trên bảng `KhachHang`.
- **`R7`**: `SDT` và `Gmail` là duy nhất trên bảng `KhachHang`.
- **`R8`**: `ThoiLuongThamQuan > 0` trên bảng `LoaiDDDV`.
- **`R9`**: `SoNguoi > 0` và `NganSach >= 0` trên bảng `LichTrinh`.
- **`R10`**: `GiaVe >= 0` và `NgayNgung >= NgayHopTac` (nếu có) trên `DiemDenDichVu`.
- **`R11`**: Tọa độ TP. Nha Trang hợp lệ (`ViDo ∈ [11.5 ; 12.6]`, `KinhDo ∈ [108.8 ; 109.6]`).
- **`R12`**: `PhiThanhVien >= 0` và `ThoiHanThang > 0` trên bảng `LoaiKH`.
- **`R13`**: `SoLanGiaHan >= 0`, `PhiDaDong >= 0` và `NgayHetHanTV >= NgayGiaHanTV` trên `KhachHang`.
- **`R14`**: `NgayVaoLam > NgaySinh` và `VaiTro ∈ {"Quản trị viên", "Nhân viên"}` trên `NhanVien`.
- **`R15`**: `TenDangNhap` duy nhất toàn hệ thống (`NhanVien`/`KhachHang`) và `TrangThaiTK ∈ {"Hoạt động", "Vô hiệu hóa"}`.
- **`R16`**: `ThuTu > 0`, `KhoangCach >= 0` và `GioDi >= GioDen` trên `ChiTietLichTrinh`.
- **`R17`**: Khi đặt dịch vụ đi kèm (`MaDVDK IS NOT NULL`): `SoLuongDV > 0`, `DonGiaDV >= 0` và `ThanhTienDV = SoLuongDV × DonGiaDV`.
- **`R18`**: `NgayThamQuan ∈ [NgayBD, NgayKT]` của lịch trình và `MaDDDVThayThe <> MaDDDV` khi đổi điểm sự cố.

---

## 4. Danh mục 25 Form/Subform & 3 Báo cáo (Pop Up = No, tích hợp Navigation Pane)

| Nhóm chức năng | Tên Form / Report | Chức năng & Liên kết nghiệp vụ |
| :--- | :--- | :--- |
| **Đăng nhập & Điều hướng** | `frmDangNhap`, `frmDangKy`, `frmDoiMatKhau`, `frmMenuChinh` | Đăng nhập phân quyền từ `NhanVien` & `KhachHang`, đăng ký hồ sơ du khách mới, đổi mật khẩu, Bàn làm việc trung tâm hiển thị 6 thẻ KPI thời gian thực (tất cả Form/Report đặt `Pop Up = No`, mở dạng thẻ ngay trong cửa sổ Access cạnh thanh Navigation Pane). |
| **Quản trị hệ thống** | `frmTaiKhoan`<br>`frmSaoLuu`<br>`frmTroGiup` | Cấp/sửa/thu hồi tài khoản nhân viên & khách hàng, phân quyền Admin, khóa/mở khóa, cấp lại mật khẩu `123456`. Sao lưu toàn bộ 11 bảng PDM ra tệp `.accdb` trong thư mục `Backup\` và phục hồi an toàn có Rollback. |
| **Quản lý điểm đến & GIS** | `frmDiemDen`<br>`frmTraCuuDiemDen`<br>`frmBanDo` *(Bản đồ GIS trong App)* | Thêm/sửa điểm đến, tự động tính thời lượng theo loại hình & sinh tọa độ `POINT(lng lat)` (hoặc dùng nút **Chọn trên Bản đồ GIS** ở bản phần mềm Desktop để tự nhận diện `MaXP`), nút **Ngưng / Mở hợp tác**. **Bản đồ `frmBanDo` trên Access & GIS Workbench trên App** phân tách theo vai trò (Tổng quan ĐĐDV, Theo lịch trình kèm Chọn `Mã LT` & dẫn đường OSRM/biển, Theo Khách hàng, và chế độ **Đối tác dịch vụ đi kèm / 11 Xã/Phường** dành riêng cho QTV), tích hợp **đa giác 11 Xã/Phường thực tế, phân tích Vùng đệm `0.5–5 km` (Buffer), truy vấn Point-in-Polygon, đo khoảng cách/diện tích, Heatmap, hiển thị WGS84/UTM 49N và xuất tệp `.geojson` / `.kml` / `.gpx`**. |
| **Quản lý khách hàng** | `frmKhachHang`<br>`frmGiaHanTV` | Quản lý hồ sơ du khách, xem trực tiếp danh sách các lịch trình đã đi (nháy đúp mở thẳng lịch trình) & lịch sử gia hạn, nút **+ Lập lịch trình**, nút **Bản đồ ĐĐDV** mở bản đồ các điểm đến dịch vụ có trong lịch trình của khách hàng đó (cho cả QTV, NV và KH), nâng cấp/gia hạn hạng thẻ Bạc/Vàng/Kim cương. |
| **Quản lý danh mục** | `frmLoaiDDDV`, `frmXaPhuong`, `frmDVDiKem`, `frmNhanVien`, `frmLoaiDVDK`, `frmLoaiNV`, `frmLoaiKH` | Quản lý đầy đủ 7 bảng danh mục nền tảng, tự sinh vùng `POLYGON` cho Xã/Phường và `POINT` cho đối tác dịch vụ đi kèm. |
| **Quản lý & Tối ưu lịch trình** | `frmLichTrinh`<br>`subChiTietLichTrinh`<br>`subDatDichVu`<br>`frmDeXuatDVDK`<br>`frmXuLySuCo` | Bấm **`+ Thêm LT`** để mở form nhập trống (ẩn ô `Mã LT` với Khách hàng, chỉ khi bấm **`✓ Lưu`** mới tự sinh mã `LTxxx` duy nhất và ghi vào CSDL) -> **1. Tự chọn điểm** theo sở thích -> **2. TỐI ƯU LỘ TRÌNH** (Nearest-Neighbor có khung giờ mở/đóng cửa + cải thiện 2-opt, tự tính giờ đến/đi, quãng đường km & `LINESTRING`) -> **3. Đề xuất bán chéo DV đi kèm** cùng Xã/Phường -> **4. Kiểm tra xung đột giờ & lố ngân sách** -> **5. Chốt lịch trình** -> **6. Báo sự cố & Tái tối ưu thời gian thực** (lọc bỏ điểm ngoài trời khi mưa bão) -> **Bản đồ** hiển thị lộ trình trực quan ngay trong Access hoặc mở trình duyệt 5 lớp GIS. |
| **Báo cáo – Thống kê** | `frmThongKe`<br>`rptLichTrinh`<br>`rptPhieuDatDV`<br>`rptThongKeTongHop` | Thống kê động đủ 8 chỉ tiêu quản trị, xuất tệp `.csv` mở bằng Excel, xem/in Phiếu lịch trình cá nhân, Phiếu xác nhận dịch vụ (Booking Voucher) và Báo cáo tổng hợp (mở trực tiếp dạng thẻ trong Microsoft Access). |

---

## 5. Kịch bản Demo nhanh khi thuyết trình / bảo vệ đồ án (5 phút)
1. **Đăng nhập Quản trị (`admin` / `admin123`)**: Giới thiệu Dashboard `frmMenuChinh` với 6 thẻ số liệu thời gian thực và 6 nhóm chức năng trực quan.
2. **Demo Lập & Tối ưu hóa lộ trình**:
   - Mở `frmLichTrinh`, chọn lịch trình mẫu **`LT003`** (đang ở trạng thái *Mới tạo*, có 6 điểm đến chưa xếp giờ).
   - Bấm **`2. TỐI ƯU LỘ TRÌNH`**: Hệ thống tự động xếp thứ tự tối ưu theo khung giờ mở cửa + 2-opt trên mạng lưới đường phố thực tế (`14.99 km`), điền giờ đến/giờ đi và sinh chuỗi không gian `LINESTRING(...)`.
   - Bấm **`Bản đồ`**: Mở ngay **`frmBanDo` trực tiếp trong Access** theo chế độ xem lộ trình (tự động hiện ô chọn `Mã LT`), vẽ lộ trình nhiều đoạn bám sát các tuyến phố & cầu tại Nha Trang kèm bảng hướng dẫn lối đi chi tiết (có thể chuyển giữa Google Maps, Trung tâm và Vệ tinh Hybrid hoặc mở bản đồ Web 5 lớp GIS).
3. **Demo Gợi ý bán chéo theo Xã/Phường**:
   - Bấm **`3. Đề xuất DV đi kèm`**: Hệ thống tự nhận diện các Xã/Phường có trong `LT003` và gợi ý đúng các đối tác cùng khu vực -> chọn một dịch vụ và bấm **`+ Đặt DV này`**.
   - Bấm **`4. Kiểm tra XĐ`** để kiểm tra xung đột khung giờ và cảnh báo ngân sách, sau đó bấm **`5. Chốt LT`**.
4. **Demo Xử lý sự cố thời gian thực**:
   - Chọn lịch trình **`LT006`** (đang thực hiện) -> bấm **`6. Báo sự cố`**.
   - Chọn loại sự cố **`Thời tiết xấu`**: Hệ thống lập tức lọc bỏ các điểm ngoài trời, gợi ý các điểm trong nhà gần vị trí hiện tại nhất -> bấm **`✓ GHI NHẬN SỰ CỐ & TÁI TỐI ƯU LỘ TRÌNH`** (các điểm đã đi giữ nguyên, chỉ khung giờ còn lại được tính lại).
5. **Demo Thống kê & In ấn**:
   - Mở `frmThongKe` (trên App hiển thị thêm biểu đồ SVG trực quan), chuyển đổi qua lại 8 chỉ tiêu thống kê, bấm **`Xuất dữ liệu ra CSV (Excel)`** và xem trước bản in **`rptLichTrinh`**, **`rptPhieuDatDV`**.
6. **Demo Phân tích Không gian GIS (Real GIS Workbench)**:
   - Mở **Bản đồ GIS**, bật/tắt lớp ranh giới **11 Xã/Phường (Choropleth)**, click vào một phường để xem diện tích (`km²`), chu vi và mật độ điểm đến (`Point-in-Polygon`).
   - Kích hoạt **Vùng đệm (Buffer)** `1–2 km` hoặc click **Quét vùng đệm** ngay trên `frmBanDo` để liệt kê điểm đến & dịch vụ gần nhất theo thứ tự khoảng cách thực tế; đo khoảng cách/diện tích trực tiếp và bấm **Xuất GeoJSON / KML / GPX**.
