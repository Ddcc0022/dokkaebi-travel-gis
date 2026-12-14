# Hệ thống Tối ưu hóa Lịch trình Cá nhân & Real GIS TP. Nha Trang — Dokkaebi Travel

Ứng dụng quản lý, lập lịch trình du lịch đa ngày, tối ưu lộ trình theo đồ thị đường bộ – biển đảo thực tế (OSRM 35 nút – 46 cạnh + cáp treo/cano Vịnh Nha Trang) và phân tích không gian GIS TP. Nha Trang, đồng bộ hoàn chỉnh across **5 tầng**:

1. **Thiết kế mô hình dữ liệu (`Project_BT_Nhom1/`)**: SAP PowerDesigner `ERD.cdm`, `ERD.ldm`, `ERD.pdm`, ảnh sơ đồ (`ERD.png`, `ERDldm.png`, `ERDpdm.png`) và SQL DDL (`ERD_Export_Access.sql`) — **11 bảng (54 cột), 11 khóa ngoại, 15 ràng buộc toàn vẹn phi khóa (`R1–R15`)**.
   - `DiemDenDichVu` bổ sung `GiaVe` (`Currency >= 0`).
   - `ChiTietLichTrinh` (sinh từ mối kết hợp N-N `co 2`) gồm: `(MaDDDV, MaLT, ThuTu, NgayThamQuan, GioDen, SoLuongVeDDDV, MaDVDK, SoLuongDVDK)`; các thuộc tính suy diễn (`TrangThai`, `GhiChu`, `GioDi`, `ThanhTienVe`, `ThanhTienDVDK`, `TongThanhTien`, `SoGioMoCua`, `Tuoi`, `KhoangCachKm`...) được tính động qua Query/DTO.
2. **CSDL Microsoft Access (`DokkaebiTravel.accdb`, `build/`)**: 11 bảng, 11 FK Lookup ComboBox (`LimitToList=True`, `AllowZeroLength=False`), 15 RBTV `R1–R15`, 14 QueryDefs tính toán, 23 Forms/Subforms (`PopUp=No`, Navigation Pane ON), 3 Reports A4, 4 module VBA + Real GIS 5 chế độ (`frmBanDo`).
3. **Ứng dụng Windows độc lập (`app/`, `DokkaebiTravel_Setup.exe`)**: C# .NET Framework 4.x x64 + SQLite (`app/DokkaebiTravel.db`) + WebView2 + 214 ô bản đồ offline Nha Trang (`assets/tiles/`).
4. **Web & Mobile PWA trực tuyến (`api/`, `public/`, `vercel.json`)**:
   - Backend Node 24 Serverless (`api/index.mjs`) hỗ trợ song song **Supabase PostgreSQL** trên Cloud và **SQLite cục bộ** khi chạy test.
   - Giao diện **Mobile-First PWA** (`public/mobile.css`, `public/mobile.js`, `manifest.webmanifest`, `sw.js`) tự động tối ưu cho màn hình điện thoại (Bottom Navigation, danh sách dạng Card vuốt chạm, chuyển cảnh List ↔ Detail mượt, Bottom Sheet bản đồ GIS) và cài được ra màn hình chính iPhone/Android.
5. **Cloud Database (`supabase/migrations/`)**: Script DDL PostgreSQL đầy đủ 11 bảng, 11 khóa ngoại, Check/Unique/Trigger `R1–R15`, 14 Query Views và dữ liệu mẫu Nha Trang.

## Chạy cục bộ (Web + Mobile PWA trên SQLite)
```bash
node api/local_server.mjs
```
Mở trình duyệt tại `http://127.0.0.1:3080/` (hỗ trợ cả Desktop & giả lập Mobile 390×844).

## Triển khai Cloud (Supabase + Vercel)
1. Chạy lần lượt 2 file trong `supabase/migrations/` (`001_init_dokkaebi_schema.sql` rồi `002_seed_nha_trang_data.sql`) trên Supabase SQL Editor.
2. Cấu hình biến môi trường trên Vercel:
   - `SUPABASE_URL`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `SESSION_SECRET` (chuỗi bí mật ngẫu nhiên ký cookie phiên đăng nhập)
3. Deploy toàn bộ dự án lên Vercel (hỗ trợ cả bản PC lẫn bản Mobile PWA trên cùng 1 domain).
