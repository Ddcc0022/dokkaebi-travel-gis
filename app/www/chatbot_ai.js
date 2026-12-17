/* ============================================================================
   DOKKAEBI TRAVEL — TRỢ LÝ AI HƯỚNG DẪN NGỮ CẢNH & ĐIỀU HƯỚNG NHANH
   Hỗ trợ phân tích từ đồng nghĩa tiếng Việt (không dấu/viết tắt),
   nhận biết ngữ cảnh màn hình & phân quyền 4 vai trò (QTV / NV / KH / Khách).
   ============================================================================ */
(function () {
  const MAX_HISTORY = 30;

  function normVn(str) {
    let s = String(str || "").toLowerCase();
    // Expand common Vietnamese shorthand BEFORE stripping diacritics
    s = s
      .replace(/đky|đki|đk|dky|dki/g, " dang ky ")
      .replace(/\blt\b/g, " lich trinh ")
      .replace(/\bkh\b/g, " khach hang ")
      .replace(/\bnv\b/g, " nhan vien ")
      .replace(/\bqtv\b/g, " quan tri vien ")
      .replace(/đđdv|dddv/g, " diem den dich vu ")
      .replace(/dvdk|dv đi kèm|dv di kem/g, " dich vu di kem ")
      .replace(/\bxp\b/g, " xa phuong ")
      .replace(/\bmk\b/g, " mat khau ")
      .replace(/\btk\b/g, " tai khoan ")
      .replace(/\bxđ\b|\bxd\b/g, " xung dot ")
      .replace(/\bsđt\b|\bsdt\b/g, " so dien thoai ");
    s = s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d");
    return s.replace(/[^a-z0-9\s]+/g, " ").replace(/\s+/g, " ").trim();
  }

  function getRoleInfo() {
    const s = (typeof state !== "undefined" && state.session) ? state.session : {};
    const authed = Boolean(s.isLoggedIn || s.loggedIn || s.role);
    if (!authed) return { key: "ANON", label: "Chưa đăng nhập", s };
    if (s.isAdmin) return { key: "ADMIN", label: "Quản trị viên", s };
    if (s.isNV) return { key: "NV", label: "Nhân viên", s };
    if (s.isKH) return { key: "KH", label: "Khách hàng", s };
    return { key: "GUEST", label: "Khách vãng lai", s };
  }

  const VIEW_LABELS = {
    login: "Màn hình Đăng nhập",
    dashboard: "Bàn làm việc trung tâm",
    itineraries: "Lập & Tối ưu Lịch trình",
    map: "Bản đồ WebGIS Nha Trang",
    destinations: "Quản lý Điểm đến dịch vụ",
    lookup: "Tra cứu Điểm đến & Giá vé",
    customers: "Hồ sơ Khách hàng",
    catalog: "7 Danh mục nền tảng",
    accounts: "Tài khoản & Phân quyền",
    backup: "Sao lưu & Phục hồi CSDL",
    stats: "Trung tâm Thống kê",
    help: "Hướng dẫn sử dụng"
  };

  function openMobileDetailIfNeeded() {
    if (typeof window.setMobileDetailMode === "function" && window.matchMedia && window.matchMedia("(max-width: 820px)").matches) {
      setTimeout(() => window.setMobileDetailMode(true), 80);
    }
  }

  function runAction(fn) {
    closeAiPanel();
    try { fn(); } catch (e) { if (typeof showToast === "function") showToast(e?.message || "Không thể mở mục này.", "err"); }
  }

  // Action registry (button ID -> handler) per AI reply
  let actionCounter = 0;
  const actionHandlers = new Map();

  function bindReplyActions(container) {
    container.querySelectorAll("[data-ai-act]").forEach((btn) => {
      btn.onclick = () => {
        const fn = actionHandlers.get(btn.dataset.aiAct);
        if (fn) runAction(fn);
      };
    });
  }

  // Knowledge & Intent definitions with synonyms, regex phrases & role-aware handlers
  const INTENTS = [
    {
      id: "ITIN_CREATE",
      title: "Tạo / Đăng ký Lịch trình mới",
      weight: 10,
      phrases: [
        "tao lich trinh", "dang ky lich trinh", "lap lich trinh", "them lich trinh",
        "tao tour", "dang ky tour", "lap tour", "len ke hoach", "ke hoach chuyen di",
        "tao chuyen di", "dat tour", "muon di choi", "di nha trang", "dang ky chuyen di",
        "them lt", "mo form lich trinh", "tao moi lich trinh", "len lich trinh"
      ],
      keywords: ["lich trinh", "tour", "chuyen di", "ke hoach", "tao moi", "dang ky"],
      buildReply: ({ key, s, curView }) => {
        if (key === "ANON" || key === "GUEST") {
          return {
            text: "Chế độ hiện tại chưa đăng nhập tài khoản thành viên nên chưa thể lưu lịch trình cá nhân. Bạn chỉ cần đăng ký tài khoản mới hoặc đăng nhập (chỉ mất vài giây), hệ thống sẽ cấp mã khách hàng để bạn tự lập và lưu lịch trình ngay!",
            actions: [
              { label: "Đăng ký tài khoản mới", icon: "plus", cls: "btn-teal", run: () => typeof openRegisterModal === "function" && openRegisterModal() },
              ...(key === "GUEST" ? [{ label: "Đăng nhập ngay", icon: "login", cls: "btn-primary", run: () => typeof doLogout === "function" && doLogout() }] : [])
            ]
          };
        }
        const preTarget = s.isKH && s.maKH ? `NEW:${s.maKH}` : "NEW:";
        const inItin = curView === "itineraries";
        return {
          text: (inItin
            ? "Bạn đang ở sẵn màn hình Lập & Tối ưu Lịch trình:\n"
            : "Tôi hiểu bạn muốn **lập/đăng ký lịch trình mới**. Hướng dẫn thao tác nhanh:\n") +
            "1. Bấm nút **+ Thêm LT** để mở phiếu trống (với Khách hàng, Mã LT sẽ tự sinh khi bấm Lưu).\n" +
            "2. Chọn **Ngày bắt đầu**, **Ngày kết thúc**.\n" +
            "3. Chọn **1. Tự chọn điểm** hoặc thêm điểm bên dưới, rồi bấm **2. Tối ưu lịch trình**.\n" +
            "4. Cuối cùng bấm **Lưu lịch trình** để lưu chính thức vào hệ thống.",
          actions: [
            {
              label: inItin ? "+ Mở form Thêm LT ngay" : "Mở form Lập lịch trình mới",
              icon: "plus",
              cls: "btn-teal",
              run: () => {
                if (inItin && document.getElementById("ltThem")) {
                  document.getElementById("ltThem").click();
                  openMobileDetailIfNeeded();
                } else {
                  navigate("itineraries", preTarget);
                }
              }
            },
            ...(!inItin ? [{ label: "Xem danh sách Lịch trình", icon: "route", cls: "btn-outline", run: () => navigate("itineraries") }] : [])
          ]
        };
      }
    },
    {
      id: "ITIN_AUTOPICK_OPT",
      title: "Tự chọn điểm & Tối ưu lộ trình",
      weight: 10,
      phrases: [
        "tu chon diem", "goi y diem", "toi uu lich trinh", "toi uu lo trinh",
        "sap xep duong di", "xep gio", "duong di ngan nhat", "toi uu duong",
        "xep lich trinh", "goi y lich trinh", "chon dia diem tu dong"
      ],
      keywords: ["toi uu", "sap xep", "tu chon", "goi y", "lo trinh", "ngan nhat"],
      buildReply: ({ key, s, curView }) => {
        if (key === "ANON" || key === "GUEST") {
          return {
            text: "Tính năng **Tự chọn điểm & Tối ưu lộ trình** dành cho Khách hàng thành viên, Nhân viên hoặc Quản trị viên. Bạn có thể tham khảo trước danh sách 27 điểm đến hoặc đăng ký tài khoản để tối ưu chuyến đi.",
            actions: [
              { label: "Tra cứu điểm đến Nha Trang", icon: "search", cls: "btn-blue", run: () => navigate("lookup") },
              { label: "Đăng ký tài khoản", icon: "plus", cls: "btn-teal", run: () => typeof openRegisterModal === "function" && openRegisterModal() }
            ]
          };
        }
        const inItin = curView === "itineraries";
        return {
          text: (inItin ? "Ngay trên form hiện tại, bạn dùng 2 nút theo thứ tự:\n" : "Để hệ thống tự xếp thứ tự tham quan ngắn nhất và khớp giờ mở/đóng cửa:\n") +
            "• **1. Tự chọn điểm**: Tự động gợi ý các điểm nổi bật theo số ngày đi.\n" +
            "• **2. Tối ưu lịch trình**: Tính đường đi ngắn nhất qua từng ngày, tự xếp giờ đến–đi hợp khung giờ mở cửa (nút này chỉ mô phỏng xem trước, bấm **Lưu lịch trình** mới ghi dữ liệu).",
          actions: inItin
            ? [
                { label: "1. Tự chọn điểm ngay", icon: "sparkles", cls: "btn-blue", run: () => { openMobileDetailIfNeeded(); setTimeout(() => document.getElementById("btnAutoPick")?.click(), 120); } },
                { label: "2. Chạy Tối ưu lịch trình", icon: "route", cls: "btn-accent", run: () => { openMobileDetailIfNeeded(); setTimeout(() => document.getElementById("btnOptimize")?.click(), 120); } },
                { label: "Lưu lịch trình", icon: "save", cls: "btn-primary", run: () => document.getElementById("ltLuu")?.click() }
              ]
            : [{ label: "Mở Lập & Tối ưu Lịch trình", icon: "route", cls: "btn-accent", run: () => navigate("itineraries") }]
        };
      }
    },
    {
      id: "ITIN_DVDK_BOOK",
      title: "Đăng ký & Đề xuất Dịch vụ đi kèm",
      weight: 10,
      phrases: [
        "dang ky dich vu", "dat dich vu", "dich vu di kem", "thue xe", "huong dan vien",
        "tam bun", "chup anh", "dat nhieu dich vu", "ban cheo", "goi y dich vu",
        "tong chi phi", "gia ve", "tien ve", "chi phi dich vu", "them dich vu"
      ],
      keywords: ["dich vu", "thue xe", "hdv", "chi phi", "gia ve", "tien", "du toan"],
      buildReply: ({ key, curView }) => {
        if (key === "ANON" || key === "GUEST") {
          return {
            text: "Để đặt dịch vụ đi kèm (thuê xe, hướng dẫn viên, ca-nô, spa...) vào lịch trình, bạn cần đăng nhập bằng tài khoản Khách hàng hoặc đăng ký mới. Trước đó bạn vẫn có thể xem bảng giá vé các điểm đến.",
            actions: [
              { label: "Đăng ký tài khoản", icon: "plus", cls: "btn-teal", run: () => typeof openRegisterModal === "function" && openRegisterModal() },
              { label: "Xem giá vé điểm đến", icon: "search", cls: "btn-blue", run: () => navigate("lookup") }
            ]
          };
        }
        const inItin = curView === "itineraries";
        return {
          text: "Bạn có thể đặt **1 hoặc nhiều dịch vụ đi kèm** cho cùng một điểm tham quan, tổng chi phí (**Tiền vé + Tiền DV đi kèm**) sẽ tự động cộng dồn tức thì:\n" +
            "• Tại form Lịch trình, mở tab **Đăng ký & Đề xuất DV đi kèm** (hoặc bấm nút **3. Đăng ký & Đề xuất DV đi kèm**).\n" +
            "• Chọn chặng điểm đến, chọn dịch vụ cùng Xã/Phường, nhập số lượng rồi bấm **Thêm / Cập nhật DV**.",
          actions: inItin
            ? [
                { label: "Mở tab Đặt DV đi kèm", icon: "briefcase", cls: "btn-primary", run: () => { openMobileDetailIfNeeded(); setTimeout(() => document.getElementById("tabBtn2")?.click(), 120); } },
                { label: "Mở hộp thoại Đề xuất DV", icon: "sparkles", cls: "btn-teal", run: () => typeof openServiceSuggestionLauncher === "function" && openServiceSuggestionLauncher() }
              ]
            : [
                { label: "Mở Đề xuất & Đặt DV đi kèm", icon: "briefcase", cls: "btn-primary", run: () => typeof openServiceSuggestionLauncher === "function" ? openServiceSuggestionLauncher() : navigate("itineraries") },
                { label: "Mở Lập Lịch trình", icon: "route", cls: "btn-outline", run: () => navigate("itineraries") }
              ]
        };
      }
    },
    {
      id: "ITIN_CONFLICT",
      title: "Kiểm tra xung đột & Chốt lịch trình",
      weight: 9,
      phrases: [
        "kiem tra xung dot", "xung dot gio", "trung gio", "gio mo cua", "gio dong cua",
        "vuot ngan sach", "chot lich trinh", "hop le", "check lich trinh"
      ],
      keywords: ["xung dot", "trung", "chot", "ngan sach"],
      buildReply: ({ key, curView }) => {
        if (key === "ANON" || key === "GUEST") {
          return {
            text: "Chức năng kiểm tra xung đột giờ mở/đóng cửa và chốt lịch trình chỉ dùng cho tài khoản đã đăng nhập.",
            actions: [{ label: "Đăng nhập hệ thống", icon: "login", cls: "btn-primary", run: () => typeof doLogout === "function" && doLogout() }]
          };
        }
        const inItin = curView === "itineraries";
        return {
          text: "Công cụ **4. Kiểm tra XĐ** sẽ rà soát toàn bộ các chặng: kiểm tra ngày thuộc `[NgayBD, NgayKT]`, giờ đến nằm trong `[GioMo, GioDong]`, không trùng thứ tự chặng và cộng tổng chi phí dự kiến.",
          actions: inItin
            ? [{ label: "4. Kiểm tra xung đột ngay", icon: "check", cls: "btn-blue", run: () => { openMobileDetailIfNeeded(); setTimeout(() => document.getElementById("btnConflicts")?.click(), 120); } }]
            : [{ label: "Mở màn hình Lập Lịch trình", icon: "route", cls: "btn-blue", run: () => navigate("itineraries") }]
        };
      }
    },
    {
      id: "ITIN_INCIDENT",
      title: "Báo sự cố & Tái tối ưu lịch trình",
      weight: 10,
      phrases: [
        "bao su co", "su co", "mua bao", "thoi tiet xau", "ket xe", "tre gio",
        "dong cua dot xuat", "doi diem", "huy chang", "tai toi uu"
      ],
      keywords: ["su co", "mua", "bao", "ket xe", "doi diem", "huy"],
      buildReply: ({ key, curView }) => {
        if (key === "ANON" || key === "GUEST") {
          return {
            text: "Tính năng **Báo sự cố & Tái tối ưu lộ trình** áp dụng cho lịch trình của thành viên/nhân viên.",
            actions: [{ label: "Đăng nhập để sử dụng", icon: "login", cls: "btn-primary", run: () => typeof doLogout === "function" && doLogout() }]
          };
        }
        return {
          text: "Khi gặp thời tiết xấu, kẹt xe hoặc điểm tham quan đóng cửa, bạn bấm **5. Báo sự cố** để giữ nguyên chặng đã đi, đổi điểm thay thế (ưu tiên điểm trong nhà gần nhất nếu mưa bão) và tự động sắp xếp lại giờ & đường đi.",
          actions: [
            { label: "Mở Báo sự cố & Tái tối ưu", icon: "alert", cls: "btn-red", run: () => (curView === "itineraries" && document.getElementById("btnIncident")) ? document.getElementById("btnIncident").click() : (typeof openIncidentLauncher === "function" && openIncidentLauncher()) }
          ]
        };
      }
    },
    {
      id: "PRINT_PDF",
      title: "Xem, In & Xuất file PDF (Phiếu lịch trình / Dự toán / Thống kê)",
      weight: 9,
      phrases: ["in phieu", "xuat pdf", "tai file pdf", "luu pdf", "phieu lich trinh", "phieu du toan", "in bao cao", "in tour"],
      keywords: ["in", "pdf", "phieu", "du toan"],
      buildReply: ({ key }) => {
        if (key === "ANON" || key === "GUEST") {
          return {
            text: "Bạn cần đăng nhập tài khoản thành viên để xuất file PDF Phiếu Lịch trình cá nhân và Phiếu Dự toán chi phí (riêng bản đồ tổng quan vẫn xuất PDF trực tiếp trên màn hình Bản đồ GIS).",
            actions: [
              { label: "Đăng nhập ngay", icon: "login", cls: "btn-primary", run: () => typeof doLogout === "function" && doLogout() },
              { label: "Mở Bản đồ để xuất PDF", icon: "map", cls: "btn-teal", run: () => navigate("map", "DD_ALL") }
            ]
          };
        }
        return {
          text: "Mọi mục in của bạn đều có nút **Tải file PDF** (xuất file `.pdf` A4 hoàn chỉnh có dấu tiếng Việt) và **In trực tiếp**! Hãy chọn mẫu bạn muốn mở:",
          actions: [
            { label: "Xuất PDF Lịch trình", icon: "printer", cls: "btn-blue", run: () => typeof openPrintTripPicker === "function" && openPrintTripPicker("itinerary") },
            { label: "Xuất PDF Dự toán", icon: "printer", cls: "btn-primary", run: () => typeof openPrintTripPicker === "function" && openPrintTripPicker("cost_estimate") },
            ...(key === "ADMIN" || key === "NV" ? [{ label: "Mở Thống kê xuất PDF", icon: "chart", cls: "btn-teal", run: () => navigate("stats") }] : [])
          ]
        };
      }
    },
    {
      id: "MAP_PARTNERS_ADMIN",
      title: "Bản đồ Đối tác dịch vụ & 11 Xã/Phường",
      weight: 10,
      phrases: [
        "ban do doi tac", "doi tac tren ban do", "xem doi tac dich vu",
        "ban do xa phuong", "ranh gioi 11 xa phuong"
      ],
      keywords: ["doi tac", "xa phuong"],
      buildReply: ({ key, s }) => {
        if (key === "ADMIN") {
          return {
            text: "Với quyền **Quản trị viên**, bạn có thể bật chế độ riêng trên WebGIS OpenLayers để xem toàn bộ **Đối tác dịch vụ đi kèm** hoặc **Ranh giới 11 Xã/Phường TP. Nha Trang**.",
            actions: [
              { label: "Bản đồ Đối tác DV (QTV)", icon: "briefcase", cls: "btn-teal", run: () => navigate("map", "DV_ALL") },
              { label: "Bản đồ 11 Xã/Phường", icon: "polygon", cls: "btn-blue", run: () => navigate("map", "XP_ALL") }
            ]
          };
        }
        if (key === "ANON") {
          return {
            text: "Vui lòng chọn **Khách tham quan** hoặc **Đăng nhập** để mở Bản đồ Nha Trang.",
            actions: [{ label: "Khách tham quan (xem ngay)", icon: "compass", cls: "btn-teal", run: () => document.getElementById("btnGuestLogin")?.click() }]
          };
        }
        return {
          text: `Chế độ xem toàn bộ **Đối tác dịch vụ đi kèm** trên bản đồ dành riêng cho **Quản trị viên**. Ở vai trò **${getRoleInfo().label}**, bạn có thể xem Bản đồ Điểm đến Nha Trang hoặc các điểm trong lịch trình của bạn!`,
          actions: [
            ...(s.isKH && s.maKH ? [{ label: "Bản đồ ĐĐDV của tôi", icon: "compass", cls: "btn-teal", run: () => navigate("map", "KH:" + s.maKH) }] : []),
            { label: "Mở Bản đồ Điểm đến Nha Trang", icon: "map", cls: "btn-blue", run: () => navigate("map", "DD_ALL") }
          ]
        };
      }
    },
    {
      id: "MAP_GIS",
      title: "Mở Bản đồ GIS, GPS, Zoom & Tìm đường",
      weight: 9,
      phrases: [
        "ban do", "xem ban do", "mo map", "webgis", "chi duong", "tim duong",
        "huong dan lich trinh", "dan duong gps", "vi tri thiet bi", "tu vi tri hien tai",
        "vung dem", "ban kinh", "do khoang cach", "do dien tich", "ve tinh",
        "gps", "vi tri cua toi", "phong to", "thu nho", "zoom", "xuat geojson", "ban do cua toi"
      ],
      keywords: ["ban do", "map", "gis", "duong", "gps", "zoom", "ve tinh", "vung dem", "geojson", "dan duong"],
      buildReply: ({ key, s, curView }) => {
        if (key === "ANON") {
          return {
            text: "Hãy bấm nút **Khách tham quan** ở màn hình đăng nhập để mở ngay Bản đồ GIS TP. Nha Trang và dẫn đường từ vị trí thiết bị mà không cần tạo tài khoản!",
            actions: [{ label: "Vào xem Bản đồ ngay", icon: "compass", cls: "btn-teal", run: () => document.getElementById("btnGuestLogin")?.click() }]
          };
        }
        const inMap = curView === "map";
        return {
          text: (inMap
            ? "Bạn đang ở trên **Bản đồ WebGIS Nha Trang**:\n"
            : "Tôi sẽ đưa bạn tới **Bản đồ WebGIS OpenLayers TP. Nha Trang**:\n") +
            "• Bấm **Dẫn đường GPS** (hoặc mở tab **Chỉ dẫn**) để định vị vị trí thiết bị và chỉ đường tới từng ĐĐDV trong lịch trình kèm khoảng cách, thời gian & tên tuyến đường.\n" +
            "• Dùng **2 ngón tay** chụm/tách hoặc nút **+ / −** để zoom tự do, và bấm **Xuất PDF** để tải bản đồ thành tệp `.pdf`.",
          actions: inMap
            ? [
                { label: "Dẫn đường GPS → ĐĐDV", icon: "route", cls: "btn-amber", run: () => document.getElementById("olBtnGuideGps")?.click() },
                { label: "Bật / Tắt Vị trí GPS", icon: "target", cls: "btn-teal", run: () => document.getElementById("olBtnGps")?.click() }
              ]
            : [
                ...(key === "KH" || key === "NV" || key === "ADMIN" ? [{ label: "Dẫn đường GPS theo Lịch trình", icon: "route", cls: "btn-amber", run: () => navigate("map", "GPS_DRAFT") }] : []),
                ...(s.isKH && s.maKH ? [{ label: "Bản đồ ĐĐDV của tôi", icon: "compass", cls: "btn-teal", run: () => navigate("map", "KH:" + s.maKH) }] : []),
                { label: "Mở Bản đồ GIS Tổng quan", icon: "map", cls: "btn-blue", run: () => navigate("map", "DD_ALL") }
              ]
        };
      }
    },
    {
      id: "LOOKUP_DEST",
      title: "Tra cứu Điểm đến, Giá vé & Giờ mở cửa",
      weight: 9,
      phrases: [
        "tra cuu", "tim diem den", "diem tham quan", "dia diem", "kham pha",
        "thap ba", "hon chong", "cho dam", "nha tho", "tam bun", "hai san", "an uong", "gia ve"
      ],
      keywords: ["tra cuu", "tim kiem", "diem den", "dia diem", "tham quan", "kham pha"],
      buildReply: ({ key }) => {
        if (key === "ANON") {
          return {
            text: "Chọn **Khách tham quan** để xem miễn phí toàn bộ 27+ điểm tham quan Nha Trang, giờ mở cửa và giá vé.",
            actions: [{ label: "Khám phá ngay", icon: "search", cls: "btn-teal", run: () => document.getElementById("btnGuestLogin")?.click() }]
          };
        }
        return {
          text: "Tại màn hình **Tra cứu Điểm đến**, bạn có thể lọc nhanh theo tên, loại hình du lịch (di tích, biển đảo, ẩm thực, giải trí, tắm bùn...), khu vực Xã/Phường, khung giờ mở cửa và xem ngay vị trí trên bản đồ.",
          actions: [
            { label: "Mở Tra cứu Điểm đến", icon: "search", cls: "btn-blue", run: () => navigate("lookup") },
            ...(key === "ADMIN" || key === "NV" ? [{ label: "Quản lý / Sửa Điểm đến", icon: "pin", cls: "btn-outline", run: () => navigate("destinations") }] : [])
          ]
        };
      }
    },
    {
      id: "ADMIN_DEST_MANAGE",
      title: "Thêm, Sửa, Xóa Điểm đến dịch vụ",
      weight: 10,
      phrases: ["them diem den", "sua diem den", "xoa diem den", "cap nhat toa do", "quan ly diem den", "doi gia ve"],
      keywords: ["them diem", "sua diem", "xoa diem", "toa do", "quan ly diem"],
      buildReply: ({ key }) => {
        if (key === "ADMIN" || key === "NV") {
          return {
            text: "Với quyền **" + getRoleInfo().label + "**, bạn vào mục **Quản lý Điểm đến** để thêm địa điểm mới, chỉnh sửa giá vé (`GiaVe ≥ 0`), giờ mở–đóng cửa hoặc bấm chọn lại tọa độ trực tiếp trên bản đồ OpenLayers.",
            actions: [{ label: "Mở Quản lý Điểm đến", icon: "pin", cls: "btn-primary", run: () => navigate("destinations") }]
          };
        }
        return {
          text: "Chức năng thêm/sửa dữ liệu điểm đến chỉ dành cho **Nhân viên** hoặc **Quản trị viên**. Bạn có thể xem chi tiết giờ mở cửa và giá vé tại mục **Tra cứu Điểm đến**.",
          actions: [{ label: "Mở Tra cứu Điểm đến", icon: "search", cls: "btn-blue", run: () => navigate(key === "ANON" ? "login" : "lookup") }]
        };
      }
    },
    {
      id: "CUSTOMER_TIER",
      title: "Hồ sơ Khách hàng & Nâng hạng thành viên",
      weight: 9,
      phrases: [
        "nang hang", "gia han the", "hang thanh vien", "doi goi", "the vang", "kim cuong",
        "ho so ca nhan", "thong tin ca nhan", "quan ly khach hang", "ho so khach hang"
      ],
      keywords: ["nang hang", "gia han", "thanh vien", "ho so", "khach hang"],
      buildReply: ({ key, s }) => {
        if (key === "ANON" || key === "GUEST") {
          return {
            text: "Hãy đăng ký tài khoản để nhận mã Khách hàng cá nhân và hạng thành viên khởi đầu (Phổ thông), từ đó có thể nâng hạng lên Bạc, Vàng, Kim cương.",
            actions: [{ label: "Đăng ký thành viên mới", icon: "plus", cls: "btn-teal", run: () => typeof openRegisterModal === "function" && openRegisterModal() }]
          };
        }
        if (key === "KH") {
          return {
            text: "Bạn có thể xem/chỉnh sửa thông tin liên hệ trong **Hồ sơ cá nhân** hoặc nâng hạng thẻ thành viên (`Thường → Bạc → Vàng → Kim cương`).",
            actions: [
              { label: "Mở Hồ sơ cá nhân", icon: "user", cls: "btn-blue", run: () => navigate("customers") },
              { label: "Nâng hạng thành viên", icon: "award", cls: "btn-accent", run: () => typeof openExtendMembershipModal === "function" && openExtendMembershipModal(s.maKH) }
            ]
          };
        }
        return {
          text: "Bạn có thể tra cứu, thêm mới hoặc nâng hạng thành viên cho khách hàng tại mục **Hồ sơ Khách hàng**.",
          actions: [{ label: "Mở Quản lý Khách hàng", icon: "users", cls: "btn-primary", run: () => navigate("customers") }]
        };
      }
    },
    {
      id: "AUTH_ACCOUNT",
      title: "Đăng ký, Đăng nhập & Đổi mật khẩu",
      weight: 9,
      phrases: [
        "dang ky tai khoan", "tao tai khoan", "dang nhap", "doi mat khau", "quen mat khau",
        "mat khau", "tai khoan cua toi", "dang xuat", "thoat tai khoan"
      ],
      keywords: ["tai khoan", "mat khau", "dang nhap", "dang ky", "dang xuat"],
      buildReply: ({ key }) => {
        if (key === "ANON" || key === "GUEST") {
          return {
            text: "Bạn có thể bấm **Đăng ký tài khoản** để tạo tài khoản Khách hàng mới (mật khẩu được mã hóa an toàn SHA-256), hoặc dùng **Tên đăng nhập / SĐT / Gmail** kèm mật khẩu để đăng nhập.",
            actions: [
              { label: "Đăng ký tài khoản mới", icon: "plus", cls: "btn-teal", run: () => typeof openRegisterModal === "function" && openRegisterModal() },
              ...(key === "GUEST" ? [{ label: "Về màn hình Đăng nhập", icon: "login", cls: "btn-primary", run: () => typeof doLogout === "function" && doLogout() }] : [])
            ]
          };
        }
        return {
          text: "Bạn có thể tự đổi mật khẩu bất kỳ lúc nào (xác nhận đúng mật khẩu cũ và mật khẩu mới từ 4 ký tự trở lên)." +
            (key === "ADMIN" ? " Với vai trò **Quản trị viên**, bạn cũng có thể cấp/khóa tài khoản hoặc đặt lại mật khẩu cho Nhân viên và Khách hàng." : ""),
          actions: [
            { label: "Đổi mật khẩu ngay", icon: "key", cls: "btn-blue", run: () => typeof openChangePasswordModal === "function" && openChangePasswordModal() },
            ...(key === "ADMIN" ? [{ label: "Quản trị Tài khoản & Phân quyền", icon: "shield", cls: "btn-primary", run: () => navigate("accounts") }] : [])
          ]
        };
      }
    },
    {
      id: "ADMIN_SYS_CAT",
      title: "Danh mục nền tảng, Phân quyền & Sao lưu CSDL",
      weight: 10,
      phrases: [
        "danh muc", "7 danh muc", "loai diem den", "loai dich vu", "quan ly nhan vien",
        "phan quyen", "sao luu", "phuc hoi", "backup", "restore", "tao nhan vien"
      ],
      keywords: ["danh muc", "phan quyen", "sao luu", "backup", "phuc hoi", "nhan vien"],
      buildReply: ({ key }) => {
        if (key === "ADMIN") {
          return {
            text: "Với quyền **Quản trị viên**, bạn toàn quyền quản trị 7 danh mục nền tảng, phân quyền tài khoản nhân viên/khách và sao lưu – phục hồi dữ liệu hệ thống.",
            actions: [
              { label: "Quản trị Tài khoản & NV", icon: "shield", cls: "btn-primary", run: () => navigate("accounts") },
              { label: "Sao lưu & Phục hồi", icon: "database", cls: "btn-teal", run: () => navigate("backup") },
              { label: "Danh mục Đối tác DV", icon: "briefcase", cls: "btn-outline", run: () => navigate("catalog", "DVDiKem") }
            ]
          };
        }
        return {
          text: `Các chức năng quản trị danh mục nền tảng, phân quyền nhân sự và sao lưu CSDL chỉ dành riêng cho **Quản trị viên**. Ở quyền **${getRoleInfo().label}**, bạn có thể thao tác nghiệp vụ du lịch & bản đồ GIS.`,
          actions: key === "NV"
            ? [
                { label: "Mở Lập & Tối ưu LT", icon: "route", cls: "btn-primary", run: () => navigate("itineraries") },
                { label: "Mở Quản lý Điểm đến", icon: "pin", cls: "btn-teal", run: () => navigate("destinations") }
              ]
            : (key === "KH"
              ? [{ label: "Mở Lịch trình của tôi", icon: "route", cls: "btn-primary", run: () => navigate("itineraries") }]
              : [{ label: "Khám phá Điểm đến", icon: "search", cls: "btn-blue", run: () => navigate("lookup") }])
        };
      }
    },
    {
      id: "STATS_REPORTS",
      title: "Trung tâm Báo cáo & Thống kê (TK01–TK06)",
      weight: 9,
      phrases: ["thong ke", "bao cao", "doanh thu", "bieu do", "tk01", "tk02", "tk06", "xuat csv"],
      keywords: ["thong ke", "bao cao", "doanh thu", "bieu do", "csv"],
      buildReply: ({ key }) => {
        if (key === "ADMIN" || key === "NV") {
          return {
            text: "**Trung tâm Thống kê** tổng hợp 6 chỉ tiêu động (`TK01–TK06`), vẽ biểu đồ trực quan và hỗ trợ xuất tệp CSV/in báo cáo.",
            actions: [{ label: "Mở Trung tâm Thống kê", icon: "chart", cls: "btn-primary", run: () => navigate("stats") }]
          };
        }
        return {
          text: "Báo cáo tổng hợp doanh thu toàn công ty dành riêng cho **Nhân viên** và **Quản trị viên**. Bạn có thể xem tổng chi phí và số liệu chuyến đi cá nhân ngay trong mục Lịch trình hoặc Bàn làm việc.",
          actions: key === "KH"
            ? [{ label: "Xem Lịch trình của tôi", icon: "route", cls: "btn-teal", run: () => navigate("itineraries") }]
            : [{ label: "Mở Bản đồ Nha Trang", icon: "map", cls: "btn-blue", run: () => document.getElementById("btnGuestLogin")?.click() }]
        };
      }
    },
    {
      id: "SHARE_QR_CAL",
      title: "Chia sẻ mã QR, Lịch .ICS & Dự báo Thời tiết",
      weight: 9,
      phrases: ["chia se qr", "ma qr", "qr code", "lich ics", "google calendar", "xuat lich", "thoi tiet", "du bao thoi tiet"],
      keywords: ["qr", "chia se", "ics", "calendar", "thoi tiet"],
      buildReply: ({ key, curView }) => {
        if (key === "ANON" || key === "GUEST") {
          return {
            text: "Hãy đăng nhập để dùng tính năng **Chia sẻ mã QR 1 chạm**, **Lưu lịch hẹn .ICS** và **Cảnh báo Thời tiết Nha Trang** ngay trên Lịch trình cá nhân.",
            actions: [{ label: "Đăng nhập ngay", icon: "login", cls: "btn-primary", run: () => typeof doLogout === "function" && doLogout() }]
          };
        }
        const inItin = curView === "itineraries";
        return {
          text: "Trong màn hình Lịch trình, bạn có thể:\n" +
            "• Bấm **Chia sẻ QR** để tạo mã QR ISO/IEC 18004 (bạn bè quét xem lịch trình ngay không cần đăng nhập).\n" +
            "• Bấm **Lịch .ICS** để đưa toàn bộ giờ tham quan kèm nhắc nhở trước 30 phút vào Google/Apple Calendar.\n" +
            "• Kiểm tra dải **Thời tiết Nha Trang** để đổi điểm biển ngoài trời nếu dự báo có mưa.",
          actions: inItin
            ? [
                { label: "Mở Chia sẻ QR ngay", icon: "share", cls: "btn-teal", run: () => document.getElementById("btnShareQrLT")?.click() },
                { label: "Lưu vào Lịch .ICS", icon: "calendar", cls: "btn-amber", run: () => document.getElementById("btnExportIcsLT")?.click() }
              ]
            : [{ label: "Mở màn hình Lịch trình", icon: "route", cls: "btn-blue", run: () => navigate("itineraries") }]
        };
      }
    },
    {
      id: "SMART_INSIGHTS_ADMIN",
      title: "Phân tích Điểm nghẽn Giờ cao điểm & Gợi ý Combo",
      weight: 9,
      phrases: ["diem nghen", "gio cao diem", "qua tai", "combo dich vu", "phan tich thong minh"],
      keywords: ["nghen", "cao diem", "qua tai", "combo"],
      buildReply: ({ key }) => {
        if (key === "ADMIN" || key === "NV") {
          return {
            text: "Hệ thống tự động quét khung giờ trùng lặp trên toàn bộ lịch trình để phát hiện **điểm nghẽn giờ cao điểm** và gợi ý **combo dịch vụ đi kèm** phù hợp theo hạng khách hàng ngay trên Bàn làm việc trung tâm.",
            actions: [{ label: "Xem Phân tích Thông minh", icon: "sparkles", cls: "btn-teal", run: () => navigate("dashboard") }]
          };
        }
        return {
          text: "Gợi ý combo tiết kiệm được cá nhân hóa trực tiếp trong tab **Đăng ký & Đề xuất DV đi kèm** khi bạn lập lịch trình.",
          actions: key === "KH"
            ? [{ label: "Mở Lịch trình của tôi", icon: "route", cls: "btn-teal", run: () => navigate("itineraries") }]
            : [{ label: "Đăng nhập để xem", icon: "login", cls: "btn-primary", run: () => typeof doLogout === "function" && doLogout() }]
        };
      }
    }
  ];

  function analyzeUserQuery(rawText) {
    const norm = normVn(rawText);
    const { key, label, s } = getRoleInfo();
    const curView = (typeof state !== "undefined" && state.view) ? state.view : "login";

    if (!norm) return buildGreeting(key, label, s, curView);

    // Smart Prompt-to-Itinerary check when user specifies budget / preferences / dates / places
    const normMoney = norm.replace(/(\d)\s*,\s*(\d)/g, "$1.$2");
    const hasTripIntent = /(lich trinh|tour|chuyen di|ke hoach|tao|lap|dang ky)/.test(norm);
    const slotCueCount = [
      /\b(\d+\s*(ngay|n\b|hom)|cuoi tuan|hom nay|ngay mai|nua ngay|buoi (sang|chieu|toi))\b/.test(norm),
      /\b(\d+\s*(nguoi|khach|ve|ban)|cap doi|gia dinh|mot minh|nhom ban)\b/.test(norm),
      /\b(\d+(?:\.\d+)?\s*(trieu|tr\b|k\b|nghin)|ruoi|nua trieu|kinh phi|ngan sach|tam\s+\d|duoi\s+\d|tu\s+\d+.*den\s+\d+|tiet kiem|gia re)\b/.test(normMoney),
      /\b(xe may|o to|taxi|grab|di bo)\b/.test(norm),
      /\b(nha hang|an uong|am thuc|hai san|tam bun|spa|bien dao|tam bien|thu gian|van hoa|di tich|vui choi|giai tri|mua sam|cho dam|thap ba|ponagar|hon mun|hon tam|vinwonders|bao tang)\b/.test(norm),
      /\b(khong|tranh|bo qua|ngai)\s+\w+/.test(norm)
    ].filter(Boolean).length;

    if ((hasTripIntent && slotCueCount >= 1) || slotCueCount >= 2) {
      if (key === "ANON" || key === "GUEST") {
        return {
          text: "Tôi hiểu bạn muốn nhờ **AI tự thiết kế lịch trình theo yêu cầu**. Hãy đăng nhập hoặc đăng ký tài khoản khách hàng (chỉ vài giây) để AI dựng sẵn toàn bộ lịch trình tối ưu cho bạn!",
          actions: [
            { label: "Đăng ký tài khoản mới", icon: "plus", cls: "btn-teal", run: () => typeof openRegisterModal === "function" && openRegisterModal() },
            ...(key === "GUEST" ? [{ label: "Đăng nhập ngay", icon: "login", cls: "btn-primary", run: () => typeof doLogout === "function" && doLogout() }] : [])
          ]
        };
      }
      if (typeof window.parseItineraryPrompt === "function") {
        const parsed = window.parseItineraryPrompt(rawText, state.lookups || {});
        const modeTxt = parsed.transportMode === "motorbike" ? "Xe máy" : parsed.transportMode === "taxi" ? "Taxi" : parsed.transportMode === "walk" ? "Đi bộ" : "Ô tô";
        let budgetTxt = "Linh hoạt";
        if (parsed.minBudget > 0 && parsed.maxBudget > parsed.minBudget && parsed.budgetMode === "range") {
          budgetTxt = `Từ ${fmtMoney(parsed.minBudget)} → ${fmtMoney(parsed.maxBudget)}`;
        } else if (parsed.maxBudget > 0) {
          budgetTxt = parsed.budgetMode === "approx" ? `Khoảng ${fmtMoney(parsed.maxBudget)} (${fmtMoney(parsed.minBudget)}–${fmtMoney(parsed.maxBudget)})` : `Tối đa ${fmtMoney(parsed.maxBudget)}`;
        }
        const desireLine = parsed.desireLabels?.length ? `\n• **Mong muốn ưu tiên**: ${parsed.desireLabels.join(", ")}` : "";
        const exclLine = parsed.excludeLabels?.length ? `\n• **Loại trừ / Tránh**: ${parsed.excludeLabels.join(", ")}` : "";
        const todTxt = parsed.timeOfDay === "afternoon" ? " (chiều)" : parsed.timeOfDay === "evening" ? " (tối)" : "";
        return {
          text: `Tôi đã phân tích yêu cầu của bạn bằng **AI NLP + Tối ưu ALNS**:\n` +
            `• **Thời gian**: ${parsed.days} ngày${todTxt} (${parsed.NgayBD} → ${parsed.NgayKT})\n` +
            `• **Số lượng**: ${parsed.people} vé/người • **Phương tiện**: ${modeTxt}\n` +
            `• **Ngân sách**: ${budgetTxt}${desireLine}${exclLine}\n` +
            `Bấm nút bên dưới để AI chọn điểm và dựng sẵn lộ trình ngay!`,
          actions: [
            {
              label: "AI Tạo ngay bản nháp Lịch trình",
              icon: "sparkles",
              cls: "btn-teal",
              run: async () => {
                if (typeof window.generateSmartDraftFromPrompt !== "function") return;
                await window.generateSmartDraftFromPrompt(rawText);
                navigate("itineraries", "RESTORE_DRAFT");
                showToast(`AI đã dựng nháp lịch trình ${parsed.days} ngày cho ${parsed.people} người!`, "ok");
              }
            },
            { label: "Mở form Lập lịch trình trống", icon: "plus", cls: "btn-outline", run: () => navigate("itineraries", s.isKH && s.maKH ? `NEW:${s.maKH}` : "NEW:") }
          ]
        };
      }
    }

    let best = null;
    let bestScore = 0;

    for (const intent of INTENTS) {
      let score = 0;
      for (const ph of intent.phrases) {
        if (norm.includes(ph)) {
          score += 12 + ph.split(" ").length * 3;
        }
      }
      for (const kw of intent.keywords) {
        if (norm.includes(kw)) score += 4;
      }
      // Subtle context boost if user is currently on that screen
      if (curView === "itineraries" && intent.id.startsWith("ITIN_")) score += 2;
      if (curView === "map" && intent.id.startsWith("MAP_")) score += 2;
      if (score > bestScore) {
        bestScore = score;
        best = intent;
      }
    }

    if (best && bestScore >= 4) {
      return best.buildReply({ key, label, s, curView });
    }

    return buildGreeting(key, label, s, curView, rawText);
  }

  function buildGreeting(key, label, s, curView, unmatchedQuery = "") {
    const viewName = VIEW_LABELS[curView] || "Hệ thống";
    const prefix = unmatchedQuery
      ? `Tôi chưa nhận rõ thao tác "${unmatchedQuery}", nhưng theo quyền **${label}** (đang ở **${viewName}**), bạn có thể bấm nhanh một trong các tính năng phù hợp dưới đây hoặc nhắn cụ thể hơn (ví dụ: *"tôi muốn đky lịch trình"*, *"đặt thuê xe"*, *"xem bản đồ"*):\n`
      : `Xin chào! Tôi là **Trợ lý AI Dokkaebi Travel**. Theo quyền **${label}** (tại **${viewName}**), hãy nhắn điều bạn muốn làm — tôi sẽ hướng dẫn và mở nút thao tác ngay cho bạn:`;

    if (key === "ADMIN") {
      return {
        text: prefix,
        actions: [
          { label: "Lập & Tối ưu Lịch trình", icon: "route", cls: "btn-primary", run: () => navigate("itineraries") },
          { label: "Bản đồ GIS & Đối tác", icon: "map", cls: "btn-teal", run: () => navigate("map", "DV_ALL") },
          { label: "Thống kê (TK01–TK06)", icon: "chart", cls: "btn-blue", run: () => navigate("stats") },
          { label: "Tài khoản & Danh mục", icon: "shield", cls: "btn-outline", run: () => navigate("accounts") }
        ]
      };
    }
    if (key === "NV") {
      return {
        text: prefix,
        actions: [
          { label: "Tạo / Tối ưu Lịch trình", icon: "route", cls: "btn-primary", run: () => navigate("itineraries") },
          { label: "Quản lý Điểm đến", icon: "pin", cls: "btn-teal", run: () => navigate("destinations") },
          { label: "Hồ sơ Khách hàng", icon: "users", cls: "btn-blue", run: () => navigate("customers") },
          { label: "Bản đồ WebGIS", icon: "map", cls: "btn-outline", run: () => navigate("map", "DD_ALL") }
        ]
      };
    }
    if (key === "KH") {
      return {
        text: prefix,
        actions: [
          { label: "Đăng ký / Lập Lịch trình", icon: "plus", cls: "btn-teal", run: () => navigate("itineraries", s.maKH ? `NEW:${s.maKH}` : "NEW:") },
          { label: "Đặt Dịch vụ đi kèm", icon: "briefcase", cls: "btn-primary", run: () => typeof openServiceSuggestionLauncher === "function" ? openServiceSuggestionLauncher() : navigate("itineraries") },
          { label: "Bản đồ ĐĐDV của tôi", icon: "compass", cls: "btn-blue", run: () => navigate("map", s.maKH ? `KH:${s.maKH}` : "DD_ALL") },
          { label: "Nâng hạng thành viên", icon: "award", cls: "btn-outline", run: () => typeof openExtendMembershipModal === "function" && openExtendMembershipModal(s.maKH) }
        ]
      };
    }
    return {
      text: prefix,
      actions: [
        { label: "Đăng ký tài khoản mới", icon: "plus", cls: "btn-teal", run: () => typeof openRegisterModal === "function" && openRegisterModal() },
        ...(key === "GUEST"
          ? [
              { label: "Tra cứu Điểm đến & Giá vé", icon: "search", cls: "btn-blue", run: () => navigate("lookup") },
              { label: "Mở Bản đồ Nha Trang", icon: "map", cls: "btn-primary", run: () => navigate("map", "DD_ALL") }
            ]
          : [{ label: "Xem ngay (Khách tham quan)", icon: "compass", cls: "btn-blue", run: () => document.getElementById("btnGuestLogin")?.click() }])
      ]
    };
  }

  function getRoleQuickChips() {
    const { key } = getRoleInfo();
    if (key === "ADMIN") {
      return [
        "Tôi muốn đky lịch trình",
        "Xem đối tác trên bản đồ",
        "Thống kê doanh thu",
        "Sao lưu & Phân quyền"
      ];
    }
    if (key === "NV") {
      return [
        "Tạo lịch trình cho khách",
        "Tối ưu lộ trình",
        "Thêm hoặc sửa điểm đến",
        "Báo sự cố đổi điểm"
      ];
    }
    if (key === "KH") {
      return [
        "Tôi muốn đky lịch trình",
        "Đặt dịch vụ đi kèm",
        "Xem bản đồ của tôi",
        "Nâng hạng thành viên"
      ];
    }
    return [
      "Tôi muốn đky lịch trình",
      "Tra cứu giá vé điểm đến",
      "Mở bản đồ Nha Trang",
      "Cách đăng ký tài khoản"
    ];
  }

  const chatMessages = [];

  function formatMsgHtml(text) {
    const safe = (typeof esc === "function") ? esc(text) : String(text).replace(/</g, "&lt;");
    return safe
      .replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>")
      .replace(/`([^`]+)`/g, "<code>$1</code>")
      .replace(/\n/g, "<br/>");
  }

  function appendMessage(role, replyObj) {
    const log = document.getElementById("dktAiMsgList");
    if (!log) return;

    chatMessages.push({ role, ...replyObj });
    if (chatMessages.length > MAX_HISTORY) chatMessages.shift();

    const row = document.createElement("div");
    row.className = `ai-msg-row ${role === "user" ? "user" : "bot"}`;

    const acts = (replyObj.actions || []).map((a) => {
      const id = `act_${++actionCounter}`;
      actionHandlers.set(id, a.run);
      const ic = typeof ico === "function" ? ico(a.icon || "sparkles", 13) : "";
      return `<button type="button" class="btn btn-xs ${a.cls || "btn-primary"} ai-act-btn" data-ai-act="${id}">${ic} ${typeof esc === "function" ? esc(a.label) : a.label}</button>`;
    }).join("");

    row.innerHTML = `
      <div class="ai-msg-bubble ${role === "user" ? "user" : "bot"}">
        <div class="ai-msg-text">${formatMsgHtml(replyObj.text || "")}</div>
        ${acts ? `<div class="ai-msg-actions">${acts}</div>` : ""}
      </div>`;

    log.appendChild(row);
    bindReplyActions(row);
    log.scrollTop = log.scrollHeight;
  }

  function sendUserText(text) {
    const t = String(text || "").trim();
    if (!t) return;
    appendMessage("user", { text: t });
    const inp = document.getElementById("dktAiInput");
    if (inp) inp.value = "";
    const reply = analyzeUserQuery(t);
    appendMessage("bot", reply);
  }

  function closeAiPanel() {
    document.getElementById("dktAiPanel")?.classList.remove("open");
    document.getElementById("dktAiFab")?.classList.remove("active");
  }
  window.closeAiChatbot = closeAiPanel;

  function openAiPanel() {
    const panel = document.getElementById("dktAiPanel");
    const fab = document.getElementById("dktAiFab");
    if (!panel) return;
    refreshAiContextUi();
    panel.classList.add("open");
    fab?.classList.add("active");
    if (chatMessages.length === 0) {
      const { key, label, s } = getRoleInfo();
      const curView = (typeof state !== "undefined" && state.view) ? state.view : "login";
      appendMessage("bot", buildGreeting(key, label, s, curView));
    }
    setTimeout(() => document.getElementById("dktAiInput")?.focus(), 140);
  }

  function refreshAiContextUi() {
    const { label } = getRoleInfo();
    const curView = (typeof state !== "undefined" && state.view) ? state.view : "login";
    const sub = document.getElementById("dktAiContextBadge");
    if (sub) sub.textContent = `${label} • ${VIEW_LABELS[curView] || curView}`;

    const chips = document.getElementById("dktAiChips");
    if (chips) {
      chips.innerHTML = getRoleQuickChips()
        .map((c) => `<button type="button" class="ai-chip-btn">${typeof esc === "function" ? esc(c) : c}</button>`)
        .join("");
      chips.querySelectorAll(".ai-chip-btn").forEach((b) => {
        b.onclick = () => sendUserText(b.textContent);
      });
    }
  }

  function ensureAiWidgetMounted() {
    if (!document.body) return;
    if (!document.getElementById("dktAiFab")) {
      const fab = document.createElement("button");
      fab.id = "dktAiFab";
      fab.type = "button";
      fab.className = "ai-fab";
      fab.title = "Trợ lý AI hướng dẫn nhanh";
      fab.setAttribute("aria-label", "Mở Trợ lý AI hướng dẫn");
      fab.innerHTML = `
        <span class="ai-fab-ico">${typeof ico === "function" ? ico("sparkles", 21) : "AI"}</span>
        <span class="ai-fab-tag">AI</span>`;
      fab.onclick = () => {
        const panel = document.getElementById("dktAiPanel");
        if (panel?.classList.contains("open")) closeAiPanel();
        else openAiPanel();
      };
      document.body.appendChild(fab);
    }

    if (!document.getElementById("dktAiPanel")) {
      const panel = document.createElement("section");
      panel.id = "dktAiPanel";
      panel.className = "ai-panel";
      panel.setAttribute("role", "dialog");
      panel.setAttribute("aria-label", "Trợ lý AI Dokkaebi Travel");
      panel.innerHTML = `
        <header class="ai-panel-head">
          <div style="display:flex;align-items:center;gap:9px;min-width:0">
            <div class="ai-avatar">${typeof ico === "function" ? ico("sparkles", 17) : "AI"}</div>
            <div style="min-width:0">
              <div class="ai-head-title">Trợ lý AI Dokkaebi</div>
              <div class="ai-head-sub" id="dktAiContextBadge">Đang sẵn sàng hỗ trợ</div>
            </div>
          </div>
          <div style="display:flex;align-items:center;gap:4px">
            <button type="button" class="ai-head-btn" id="dktAiResetBtn" title="Làm mới hội thoại">${typeof ico === "function" ? ico("refresh", 14) : "↺"}</button>
            <button type="button" class="ai-head-btn" id="dktAiCloseBtn" title="Thu gọn">${typeof ico === "function" ? ico("x", 16) : "✕"}</button>
          </div>
        </header>
        <div class="ai-chips-bar" id="dktAiChips"></div>
        <div class="ai-msg-list" id="dktAiMsgList"></div>
        <form class="ai-input-bar" id="dktAiForm">
          <input id="dktAiInput" type="text" placeholder="Hỏi AI (vd: tôi muốn đky lịch trình, đặt xe...)" autocomplete="off" />
          <button type="submit" class="btn btn-teal btn-sm ai-send-btn" id="dktAiSendBtn">Gửi</button>
        </form>`;
      document.body.appendChild(panel);

      document.getElementById("dktAiCloseBtn").onclick = closeAiPanel;
      document.getElementById("dktAiResetBtn").onclick = () => {
        chatMessages.length = 0;
        actionHandlers.clear();
        const list = document.getElementById("dktAiMsgList");
        if (list) list.innerHTML = "";
        const { key, label, s } = getRoleInfo();
        const curView = (typeof state !== "undefined" && state.view) ? state.view : "login";
        appendMessage("bot", buildGreeting(key, label, s, curView));
      };
      document.getElementById("dktAiForm").onsubmit = (ev) => {
        ev.preventDefault();
        sendUserText(document.getElementById("dktAiInput")?.value || "");
      };
    }
    refreshAiContextUi();
  }

  window.syncAiChatbot = ensureAiWidgetMounted;
  window.askAiChatbot = (q) => { openAiPanel(); sendUserText(q); };
  window.__dktAiAnalyze = analyzeUserQuery;

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", ensureAiWidgetMounted);
  } else {
    ensureAiWidgetMounted();
  }
})();
