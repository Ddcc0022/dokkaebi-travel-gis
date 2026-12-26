/* ============================================================================
   DOKKAEBI TRAVEL — TRỢ LÝ AI NGÔN NGỮ TỰ NHIÊN ĐA TẦNG (COMPOSITIONAL NLU)
   Kiến trúc 4 tầng:
     1. Chuẩn hóa từ viết tắt / Telex / bỏ dấu & tách Token + Bigram + Trigram
     2. Ánh xạ từng từ sang Vai trò Ngữ nghĩa (ACTION × OBJECT × MODIFIER)
     3. Ghép câu tổ hợp (Compositional Rules) + Khoan dung lỗi chính tả (Fuzzy/Cosine)
     4. Tra cứu thực thể CSDL trực tiếp (27 ĐĐDV, 19 ĐVĐK, 11 Xã/Phường) & Phân quyền 4 vai trò
   ============================================================================ */
(function () {
  const MAX_HISTORY = 30;

  function normVn(str) {
    let s = String(str || "").toLowerCase();
    s = s
      .replace(/đky|đki|dky|dki|\bdk\b/g, " dang ky ")
      .replace(/\blt\b/g, " lich trinh ")
      .replace(/\bkh\b/g, " khach hang ")
      .replace(/\bnv\b/g, " nhan vien ")
      .replace(/\bqtv\b/g, " quan tri vien ")
      .replace(/đđdv|dddv/g, " diem den dich vu ")
      .replace(/dvdk|dv đi kèm|dv di kem/g, " dich vu di kem ")
      .replace(/\bdv\b/g, " dich vu ")
      .replace(/\bxp\b/g, " xa phuong ")
      .replace(/\bmk\b/g, " mat khau ")
      .replace(/\btk\b/g, " tai khoan ")
      .replace(/\bxđ\b|\bxd\b/g, " xung dot ")
      .replace(/\bsđt\b|\bsdt\b/g, " so dien thoai ")
      .replace(/\bbđ\b/g, " ban do ")
      .replace(/\bđn\b/g, " dang nhap ")
      .replace(/\bđx\b/g, " dang xuat ")
      .replace(/\btđ\b/g, " toa do ")
      .replace(/\bctlt\b/g, " chi tiet lich trinh ");
    s = s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d");
    return s.replace(/[^a-z0-9\s.]+/g, " ").replace(/\.(?=\s|$)/g, " ").replace(/\s+/g, " ").trim();
  }

  function normTight(str) {
    return normVn(str).replace(/\./g, " ").replace(/\s+/g, " ").trim();
  }

  const STOP_WORDS = new Set([
    "cho", "minh", "toi", "em", "anh", "chi", "ban", "hoi", "la", "gi", "nao", "sao",
    "de", "duoc", "khong", "ko", "k", "voi", "nha", "nhe", "a", "ah", "oi", "giup",
    "muon", "can", "bay", "gio", "o", "dau", "cai", "nay", "kia", "do", "cac", "nhung",
    "cua", "ve", "bang", "lam", "the", "cach", "huong", "dan", "thu", "xong", "roi", "va"
  ]);

  function tokenizeWords(normStr) {
    const words = normTight(normStr).split(" ").filter(Boolean);
    const contentWords = words.filter((w) => !STOP_WORDS.has(w));
    const bigrams = [];
    for (let i = 0; i < words.length - 1; i++) bigrams.push(`${words[i]} ${words[i + 1]}`);
    const trigrams = [];
    for (let i = 0; i < words.length - 2; i++) trigrams.push(`${words[i]} ${words[i + 1]} ${words[i + 2]}`);
    return { words, contentWords, bigrams, trigrams };
  }

  // Fast bounded Levenshtein for single-word typo tolerance (<= 1 edit for len 4-6, <= 2 for len >= 7)
  function editDist(a, b) {
    if (a === b) return 0;
    const m = a.length, n = b.length;
    if (Math.abs(m - n) > 2) return 9;
    const dp = Array.from({ length: m + 1 }, (_, i) => {
      const row = new Int8Array(n + 1);
      row[0] = i;
      return row;
    });
    for (let j = 0; j <= n; j++) dp[0][j] = j;
    for (let i = 1; i <= m; i++) {
      for (let j = 1; j <= n; j++) {
        dp[i][j] = Math.min(
          dp[i - 1][j] + 1,
          dp[i][j - 1] + 1,
          dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)
        );
      }
    }
    return dp[m][n];
  }

  function fuzzyWordMatch(token, targetWord) {
    if (token === targetWord) return 1.0;
    if (targetWord.length < 4 || token.length < 3) return 0;
    const maxErr = targetWord.length >= 7 ? 2 : 1;
    const d = editDist(token, targetWord);
    return d <= maxErr ? (d === 1 ? 0.85 : 0.72) : 0;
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

  // ============================================================================
  // WORD-LEVEL SEMANTIC LEXICON (Ánh xạ từng từ/cụm -> Ý nghĩa & Chức năng)
  // ============================================================================
  const ACTION_CONCEPTS = [
    {
      code: "EXPORT_PRINT",
      label: "Xuất tệp / In ấn",
      terms: ["xuat file", "tai file", "tai lich", "luu file", "xuat pdf", "tai pdf", "luu pdf", "in phieu", "in bao cao", "xuat tep", "xuat", "in", "pdf", "file", "tep", "tai ve", "tai xuong", "download", "export", "print", "ket xuat"],
      targets: { PRINT_PDF: 16, SHARE_QR_CAL: 6, STATS_REPORTS: 5, MAP_GIS: 4 }
    },
    {
      code: "SHARE",
      label: "Chia sẻ / Gửi liên kết",
      terms: ["chia se", "share", "gui cho", "gui ban", "cho ban", "moi ban", "gui tour", "lien ket", "link", "qr", "ma qr", "qr code", "quet ma", "zalo", "gui lich"],
      targets: { SHARE_QR_CAL: 22 }
    },
    {
      code: "CALENDAR",
      label: "Lưu lịch hẹn (.ICS)",
      terms: ["ics", "calendar", "google calendar", "apple calendar", "lich hen", "nhac nho", "dong bo lich"],
      targets: { SHARE_QR_CAL: 20 }
    },
    {
      code: "CREATE",
      label: "Tạo mới / Đăng ký",
      terms: ["tao moi", "dang ky", "lap", "tao", "them", "len ke hoach", "dat tour", "di choi", "mo phieu", "mo form"],
      targets: { ITIN_CREATE: 12, AUTH_ACCOUNT: 6, ADMIN_DEST_MANAGE: 5, ITIN_DVDK_BOOK: 4 }
    },
    {
      code: "EDIT_DELETE",
      label: "Xem / Sửa / Xóa",
      terms: ["xoa", "huy", "bo", "sua", "chinh sua", "cap nhat", "thay doi", "quan ly", "danh sach", "mo lai"],
      targets: { ITIN_MANAGE_VIEW: 11, ADMIN_DEST_MANAGE: 10, AUTH_ACCOUNT: 6, ADMIN_SYS_CAT: 6, CUSTOMER_TIER: 6 }
    },
    {
      code: "OPTIMIZE",
      label: "Tối ưu & Chọn đường đi",
      terms: ["toi uu", "sap xep", "ngan nhat", "tu chon", "goi y", "lo trinh", "xep gio", "xep thu tu", "alns"],
      targets: { ITIN_AUTOPICK_OPT: 16, MAP_GIS: 4 }
    },
    {
      code: "BOOK_SERVICE",
      label: "Đặt / Thuê dịch vụ",
      terms: ["dat dich vu", "thue", "book", "ban cheo", "de xuat", "di kem", "them dich vu", "goi y dich vu"],
      targets: { ITIN_DVDK_BOOK: 16 }
    },
    {
      code: "CHECK_CONFLICT",
      label: "Kiểm tra hợp lệ / Xung đột",
      terms: ["kiem tra", "check", "ra soat", "xung dot", "trung gio", "vuot ngan sach", "hop le", "chot"],
      targets: { ITIN_CONFLICT: 18 }
    },
    {
      code: "INCIDENT",
      label: "Báo sự cố / Đổi điểm",
      terms: ["su co", "bao su co", "mua bao", "ket xe", "tre gio", "dong cua dot xuat", "doi diem", "thay the", "tai toi uu", "xu ly"],
      targets: { ITIN_INCIDENT: 18 }
    },
    {
      code: "WEATHER",
      label: "Xem Thời tiết",
      terms: ["thoi tiet", "du bao", "mua", "nang", "bien dong", "gio giat", "trong nha"],
      targets: { SHARE_QR_CAL: 14, ITIN_INCIDENT: 6 }
    },
    {
      code: "NAVIGATE_MAP",
      label: "Xem Bản đồ / Dẫn đường GPS",
      terms: ["ban do", "webgis", "gis", "map", "dan duong", "chi duong", "tim duong", "gps", "vi tri", "toa do", "vung dem", "ban kinh", "do khoang cach", "do dien tich", "ve tinh", "zoom", "phong to", "thu nho", "geojson", "kml"],
      targets: { MAP_GIS: 16, MAP_PARTNERS_ADMIN: 6 }
    },
    {
      code: "LOOKUP",
      label: "Tra cứu / Tìm kiếm",
      terms: ["tra cuu", "tim kiem", "tim", "kham pha", "xem gia", "gia ve", "gio mo", "gio dong", "bao nhieu tien", "may gio"],
      targets: { LOOKUP_DEST: 14, MAP_GIS: 4 }
    },
    {
      code: "UPGRADE_TIER",
      label: "Gia hạn / Nâng hạng",
      terms: ["nang hang", "gia han", "len hang", "doi goi", "hang the", "thanh vien", "kim cuong", "the vang"],
      targets: { CUSTOMER_TIER: 18 }
    },
    {
      code: "ANALYZE_STATS",
      label: "Thống kê / Phân tích số liệu",
      terms: ["thong ke", "doanh thu", "bieu do", "chi tieu", "tk01", "tk02", "tk03", "tk04", "tk05", "tk06", "csv", "diem nghen", "cao diem", "qua tai", "combo"],
      targets: { STATS_REPORTS: 14, SMART_INSIGHTS_ADMIN: 12 }
    },
    {
      code: "BACKUP_ADMIN",
      label: "Sao lưu / Phân quyền hệ thống",
      terms: ["sao luu", "phuc hoi", "backup", "restore", "phan quyen", "khoa tai khoan", "cap lai", "danh muc"],
      targets: { ADMIN_SYS_CAT: 18, AUTH_ACCOUNT: 6 }
    }
  ];

  const OBJECT_CONCEPTS = [
    {
      code: "OBJ_ITIN",
      label: "Lịch trình / Tour",
      terms: ["lich trinh", "tour", "chuyen di", "ke hoach", "chang"],
      targets: { ITIN_CREATE: 6, ITIN_MANAGE_VIEW: 5, ITIN_AUTOPICK_OPT: 4, PRINT_PDF: 3, SHARE_QR_CAL: 3 }
    },
    {
      code: "OBJ_COST_DOC",
      label: "Phiếu / Dự toán / Chi phí",
      terms: ["phieu", "du toan", "chi phi", "tong tien", "hoa don", "bao gia", "file", "pdf"],
      targets: { PRINT_PDF: 12, ITIN_DVDK_BOOK: 6 }
    },
    {
      code: "OBJ_SERVICE",
      label: "Dịch vụ đi kèm",
      terms: ["dich vu", "dich vu di kem", "thue xe", "xe may", "o to", "taxi", "cano", "tau", "huong dan vien", "hdv", "khach san", "resort", "spa", "tam bun", "dat ban", "doi tac"],
      targets: { ITIN_DVDK_BOOK: 14, MAP_PARTNERS_ADMIN: 8 }
    },
    {
      code: "OBJ_DEST",
      label: "Điểm đến dịch vụ",
      terms: ["diem den", "diem den dich vu", "dia diem", "diem tham quan", "gia ve", "gio mo cua", "gio dong cua"],
      targets: { LOOKUP_DEST: 9, ADMIN_DEST_MANAGE: 8, MAP_GIS: 4 }
    },
    {
      code: "OBJ_WARD",
      label: "Xã / Phường Nha Trang",
      terms: ["xa phuong", "ranh gioi", "phuong", "khu vuc"],
      targets: { MAP_PARTNERS_ADMIN: 12, LOOKUP_DEST: 4 }
    },
    {
      code: "OBJ_ACCOUNT",
      label: "Tài khoản / Mật khẩu",
      terms: ["tai khoan", "mat khau", "dang nhap", "dang xuat", "thoat", "nhan vien"],
      targets: { AUTH_ACCOUNT: 14, ADMIN_SYS_CAT: 6 }
    },
    {
      code: "OBJ_CUSTOMER",
      label: "Hồ sơ Khách hàng",
      terms: ["khach hang", "ho so", "thong tin ca nhan", "hang thanh vien", "cap nhat ho so"],
      targets: { CUSTOMER_TIER: 12 }
    }
  ];

  // ============================================================================
  // COMPOSITIONAL RULES (Ghép Hành động + Đối tượng -> Quyết định chính xác)
  // ============================================================================
  const COMPOSITE_RULES = [
    { name: "Xuất tệp / In Lịch trình → PDF & .ICS", actions: ["EXPORT_PRINT"], objects: ["OBJ_ITIN"], intent: "PRINT_PDF", secondary: "SHARE_QR_CAL", boost: 42 },
    { name: "Xuất Dự toán / Phiếu → PDF", actions: ["EXPORT_PRINT"], objects: ["OBJ_COST_DOC"], intent: "PRINT_PDF", boost: 40 },
    { name: "Xuất file Thống kê / Báo cáo", actions: ["EXPORT_PRINT"], objects: [], extraRe: /\b(thong ke|bao cao|csv|doanh thu)\b/, intent: "STATS_REPORTS", boost: 44 },
    { name: "Xuất file / Tải ảnh Bản đồ GIS", actions: ["EXPORT_PRINT"], objects: [], extraRe: /\b(ban do|map|gis|geojson|kml)\b/, intent: "MAP_GIS", boost: 44 },
    { name: "Chia sẻ / Gửi QR Lịch trình", actions: ["SHARE"], objects: ["OBJ_ITIN"], intent: "SHARE_QR_CAL", boost: 48 },
    { name: "Chia sẻ QR / Lịch hẹn .ICS", actions: ["SHARE", "CALENDAR"], objects: [], intent: "SHARE_QR_CAL", boost: 38 },
    { name: "Xóa / Chỉnh sửa / Xem danh sách Lịch trình", actions: ["EDIT_DELETE"], objects: ["OBJ_ITIN"], intent: "ITIN_MANAGE_VIEW", boost: 38 },
    { name: "Tạo / Đăng ký Lịch trình mới", actions: ["CREATE"], objects: ["OBJ_ITIN"], intent: "ITIN_CREATE", boost: 32 },
    { name: "Thêm / Sửa / Xóa Điểm đến dịch vụ", actions: ["CREATE", "EDIT_DELETE"], objects: ["OBJ_DEST"], intent: "ADMIN_DEST_MANAGE", boost: 34 },
    { name: "Đặt / Thuê Dịch vụ đi kèm", actions: ["CREATE", "BOOK_SERVICE"], objects: ["OBJ_SERVICE"], intent: "ITIN_DVDK_BOOK", boost: 38 },
    { name: "Xem Đối tác / Xã Phường trên Bản đồ", actions: ["NAVIGATE_MAP", "LOOKUP"], objects: ["OBJ_SERVICE", "OBJ_WARD"], extraRe: /\b(doi tac|xa phuong|ranh gioi|ban do)\b/, intent: "MAP_PARTNERS_ADMIN", boost: 38 },
    { name: "Dẫn đường GPS / Bản đồ GIS", actions: ["NAVIGATE_MAP"], objects: ["OBJ_ITIN", "OBJ_DEST"], intent: "MAP_GIS", boost: 32 },
    { name: "Tối ưu / Tự chọn Lịch trình", actions: ["OPTIMIZE"], objects: ["OBJ_ITIN"], intent: "ITIN_AUTOPICK_OPT", boost: 34 },
    { name: "Kiểm tra Xung đột & Chốt Lịch trình", actions: ["CHECK_CONFLICT"], objects: ["OBJ_ITIN", "OBJ_COST_DOC"], intent: "ITIN_CONFLICT", boost: 38 },
    { name: "Báo sự cố & Đổi điểm Lịch trình", actions: ["INCIDENT"], objects: ["OBJ_ITIN", "OBJ_DEST"], intent: "ITIN_INCIDENT", boost: 38 },
    { name: "Đăng ký / Đổi mật khẩu Tài khoản", actions: ["CREATE", "EDIT_DELETE"], objects: ["OBJ_ACCOUNT"], intent: "AUTH_ACCOUNT", boost: 34 },
    { name: "Nâng hạng / Cập nhật Hồ sơ Khách hàng", actions: ["UPGRADE_TIER", "EDIT_DELETE"], objects: ["OBJ_CUSTOMER"], intent: "CUSTOMER_TIER", boost: 34 },
    { name: "Sao lưu / Phục hồi CSDL", actions: ["BACKUP_ADMIN"], objects: ["OBJ_ACCOUNT"], intent: "ADMIN_SYS_CAT", boost: 36 }
  ];

  // ============================================================================
  // INTENT DEFINITIONS & ROLE-AWARE ACTION BUILDERS
  // ============================================================================
  const INTENTS = [
    {
      id: "ITIN_CREATE",
      title: "Tạo / Đăng ký Lịch trình mới",
      phrases: [
        "tao lich trinh", "dang ky lich trinh", "lap lich trinh", "them lich trinh",
        "tao tour", "dang ky tour", "lap tour", "len ke hoach", "ke hoach chuyen di",
        "tao chuyen di", "dat tour", "muon di choi", "dang ky chuyen di", "them lt",
        "mo form lich trinh", "tao moi lich trinh", "len lich trinh"
      ],
      buildReply: ({ key, s, curView, trace }) => {
        if (key === "ANON" || key === "GUEST") {
          return {
            text: `${trace}Chế độ hiện tại chưa đăng nhập tài khoản thành viên nên chưa thể lưu lịch trình cá nhân. Bạn chỉ cần đăng ký tài khoản mới hoặc đăng nhập (chỉ mất vài giây), hệ thống sẽ cấp mã khách hàng để bạn tự lập và lưu lịch trình ngay!`,
            actions: [
              { label: "Đăng ký tài khoản mới", icon: "plus", cls: "btn-teal", run: () => typeof openRegisterModal === "function" && openRegisterModal() },
              ...(key === "GUEST" ? [{ label: "Đăng nhập ngay", icon: "login", cls: "btn-primary", run: () => typeof doLogout === "function" && doLogout() }] : [])
            ]
          };
        }
        const preTarget = s.isKH && s.maKH ? `NEW:${s.maKH}` : "NEW:";
        const inItin = curView === "itineraries";
        return {
          text: trace +
            (inItin ? "Bạn đang ở sẵn màn hình **Lập & Tối ưu Lịch trình**:\n" : "Hướng dẫn **lập/đăng ký lịch trình mới**:\n") +
            "1. Bấm nút **+ Thêm LT** để mở phiếu trống (Khách hàng sẽ tự sinh Mã LT khi bấm Lưu).\n" +
            "2. Chọn **Ngày bắt đầu**, **Ngày kết thúc**.\n" +
            "3. Chọn **1. Tự chọn điểm** hoặc gõ câu mô tả AI bên trên rồi bấm **Tạo bằng AI**.\n" +
            "4. Bấm **2. Tối ưu lịch trình** và cuối cùng bấm **Lưu lịch trình**.",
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
      id: "ITIN_MANAGE_VIEW",
      title: "Xem, Sửa hoặc Xóa Lịch trình đã lập",
      phrases: ["xem lich trinh", "sua lich trinh", "xoa lich trinh", "huy lich trinh", "danh sach lich trinh", "cap nhat lich trinh"],
      buildReply: ({ key, curView, trace }) => {
        if (key === "ANON" || key === "GUEST") {
          return {
            text: `${trace}Bạn cần đăng nhập để xem, chỉnh sửa hoặc xóa các lịch trình cá nhân đã lưu.`,
            actions: [{ label: "Đăng nhập ngay", icon: "login", cls: "btn-primary", run: () => typeof doLogout === "function" && doLogout() }]
          };
        }
        const inItin = curView === "itineraries";
        return {
          text: `${trace}Để **xem lại, chỉnh sửa hoặc xóa** một lịch trình:\n` +
            "• Chọn mã lịch trình ở bảng **Danh sách lịch trình** bên trái (hoặc trên cùng ở bản mobile).\n" +
            "• Để **sửa**: thêm/bớt chặng ở **Chi tiết điểm đến**, bấm **Tối ưu lịch trình** rồi bấm **Lưu lịch trình**.\n" +
            "• Để **xóa**: bấm nút **Xóa LT** màu đỏ ở thanh công cụ.",
          actions: inItin
            ? [
                { label: "Xóa lịch trình đang chọn", icon: "trash", cls: "btn-red", run: () => document.getElementById("ltXoa")?.click() },
                { label: "Lưu thay đổi hiện tại", icon: "save", cls: "btn-primary", run: () => document.getElementById("ltLuu")?.click() }
              ]
            : [{ label: "Mở Danh sách Lịch trình", icon: "route", cls: "btn-primary", run: () => navigate("itineraries") }]
        };
      }
    },
    {
      id: "ITIN_AUTOPICK_OPT",
      title: "Tự chọn điểm & Tối ưu lộ trình",
      phrases: [
        "tu chon diem", "goi y diem", "toi uu lich trinh", "toi uu lo trinh",
        "sap xep duong di", "xep gio", "duong di ngan nhat", "toi uu duong",
        "xep lich trinh", "goi y lich trinh", "chon dia diem tu dong"
      ],
      buildReply: ({ key, curView, trace }) => {
        if (key === "ANON" || key === "GUEST") {
          return {
            text: `${trace}Tính năng **Tự chọn điểm & Tối ưu lộ trình** dành cho Khách hàng thành viên, Nhân viên hoặc Quản trị viên. Bạn có thể tham khảo trước 27 điểm đến hoặc đăng ký tài khoản ngay.`,
            actions: [
              { label: "Tra cứu điểm đến Nha Trang", icon: "search", cls: "btn-blue", run: () => navigate("lookup") },
              { label: "Đăng ký tài khoản", icon: "plus", cls: "btn-teal", run: () => typeof openRegisterModal === "function" && openRegisterModal() }
            ]
          };
        }
        const inItin = curView === "itineraries";
        return {
          text: trace +
            (inItin ? "Ngay trên form hiện tại, bạn bấm 2 nút theo thứ tự:\n" : "Để hệ thống tự xếp thứ tự tham quan ngắn nhất bằng ALNS + Simulated Annealing:\n") +
            "• **1. Tự chọn điểm**: Chọn các điểm nổi bật phù hợp số ngày đi & ngân sách.\n" +
            "• **2. Tối ưu lịch trình**: Tối ưu quãng đường, giờ mở/đóng cửa & giờ ăn (chỉ mô phỏng xem trước, bấm **Lưu lịch trình** mới ghi CSDL).",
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
      phrases: [
        "dang ky dich vu", "dat dich vu", "dich vu di kem", "thue xe", "huong dan vien",
        "tam bun", "dat nhieu dich vu", "ban cheo", "goi y dich vu", "them dich vu"
      ],
      buildReply: ({ key, curView, trace }) => {
        if (key === "ANON" || key === "GUEST") {
          return {
            text: `${trace}Để đặt dịch vụ đi kèm (thuê xe, hướng dẫn viên, ca-nô, spa...) vào lịch trình, bạn cần đăng nhập tài khoản Khách hàng hoặc đăng ký mới.`,
            actions: [
              { label: "Đăng ký tài khoản", icon: "plus", cls: "btn-teal", run: () => typeof openRegisterModal === "function" && openRegisterModal() },
              { label: "Xem giá vé điểm đến", icon: "search", cls: "btn-blue", run: () => navigate("lookup") }
            ]
          };
        }
        const inItin = curView === "itineraries";
        return {
          text: `${trace}Bạn có thể đặt **1 hoặc nhiều dịch vụ đi kèm** cho cùng một điểm tham quan, tổng chi phí (**Tiền vé + Tiền DV đi kèm**) sẽ cập nhật tức thì:\n` +
            "• Mở tab **Đăng ký & Đề xuất DV đi kèm** (hoặc bấm **3. Đăng ký & Đề xuất DV đi kèm**).\n" +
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
      phrases: ["kiem tra xung dot", "xung dot gio", "trung gio", "gio mo cua", "gio dong cua", "vuot ngan sach", "chot lich trinh", "hop le", "check lich trinh"],
      buildReply: ({ key, curView, trace }) => {
        if (key === "ANON" || key === "GUEST") {
          return {
            text: `${trace}Chức năng kiểm tra xung đột giờ mở/đóng cửa và chốt lịch trình chỉ dùng cho tài khoản đã đăng nhập.`,
            actions: [{ label: "Đăng nhập hệ thống", icon: "login", cls: "btn-primary", run: () => typeof doLogout === "function" && doLogout() }]
          };
        }
        const inItin = curView === "itineraries";
        return {
          text: `${trace}Công cụ **4. Kiểm tra XĐ** sẽ rà soát toàn bộ các chặng: kiểm tra ngày thuộc \`[NgayBD, NgayKT]\`, giờ đến nằm trong \`[GioMo, GioDong]\`, không trùng thứ tự chặng và kiểm tra tổng chi phí.`,
          actions: inItin
            ? [{ label: "4. Kiểm tra xung đột ngay", icon: "check", cls: "btn-blue", run: () => { openMobileDetailIfNeeded(); setTimeout(() => document.getElementById("btnConflicts")?.click(), 120); } }]
            : [{ label: "Mở màn hình Lập Lịch trình", icon: "route", cls: "btn-blue", run: () => navigate("itineraries") }]
        };
      }
    },
    {
      id: "ITIN_INCIDENT",
      title: "Báo sự cố & Tái tối ưu lịch trình",
      phrases: ["bao su co", "su co", "mua bao", "thoi tiet xau", "ket xe", "tre gio", "dong cua dot xuat", "doi diem", "huy chang", "tai toi uu"],
      buildReply: ({ key, curView, trace }) => {
        if (key === "ANON" || key === "GUEST") {
          return {
            text: `${trace}Tính năng **Báo sự cố & Tái tối ưu lộ trình** áp dụng cho lịch trình của thành viên/nhân viên.`,
            actions: [{ label: "Đăng nhập để sử dụng", icon: "login", cls: "btn-primary", run: () => typeof doLogout === "function" && doLogout() }]
          };
        }
        return {
          text: `${trace}Khi gặp mưa bão, kẹt xe hoặc điểm tham quan đóng cửa đột xuất, hãy bấm **5. Báo sự cố** để giữ nguyên các chặng đã đi, đổi điểm thay thế gần nhất (ưu tiên trong nhà nếu mưa) và tái tối ưu lại lộ trình.`,
          actions: [
            { label: "Mở Báo sự cố & Tái tối ưu", icon: "alert", cls: "btn-red", run: () => (curView === "itineraries" && document.getElementById("btnIncident")) ? document.getElementById("btnIncident").click() : (typeof openIncidentLauncher === "function" && openIncidentLauncher()) }
          ]
        };
      }
    },
    {
      id: "PRINT_PDF",
      title: "Xuất file PDF / In Phiếu Lịch trình & Dự toán",
      phrases: [
        "xuat file lich trinh", "xuat file", "tai file lich trinh", "in lich trinh",
        "in phieu", "xuat pdf", "tai file pdf", "luu pdf", "phieu lich trinh",
        "phieu du toan", "in bao cao", "in tour", "xuat phieu", "tai phieu"
      ],
      buildReply: ({ key, curView, trace }) => {
        if (key === "ANON" || key === "GUEST") {
          return {
            text: `${trace}Bạn cần đăng nhập tài khoản thành viên để **xuất file PDF** Phiếu Lịch trình cá nhân và Phiếu Dự toán chi phí (riêng Bản đồ tổng quan vẫn xuất PDF trực tiếp không cần đăng nhập).`,
            actions: [
              { label: "Đăng nhập ngay", icon: "login", cls: "btn-primary", run: () => typeof doLogout === "function" && doLogout() },
              { label: "Mở Bản đồ để xuất PDF", icon: "map", cls: "btn-teal", run: () => navigate("map", "DD_ALL") }
            ]
          };
        }
        const inItin = curView === "itineraries";
        return {
          text: `${trace}Hệ thống hỗ trợ xuất file **PDF khổ A4 hoàn chỉnh** (đầy đủ tiếng Việt có dấu, nhiều trang) và xuất **tệp Lịch hẹn \`.ics\`** cho lịch trình:\n` +
            (inItin
              ? "• Bạn đang mở sẵn màn hình Lịch trình — bấm nút bên dưới để xuất **PDF Lịch trình đang chọn**, **Dự toán chi phí** hoặc tải **Lịch .ICS** ngay!"
              : "• Chọn loại phiếu bạn muốn xuất thành tệp `.pdf` hoặc `.ics` bên dưới:"),
          actions: [
            ...(inItin && document.getElementById("btnPrintLT")
              ? [{ label: "Xuất PDF Lịch trình đang mở", icon: "printer", cls: "btn-teal", run: () => document.getElementById("btnPrintLT")?.click() }]
              : []),
            { label: "Chọn Lịch trình xuất PDF", icon: "printer", cls: "btn-blue", run: () => typeof openPrintTripPicker === "function" && openPrintTripPicker("itinerary") },
            { label: "Xuất PDF Dự toán chi phí", icon: "printer", cls: "btn-primary", run: () => typeof openPrintTripPicker === "function" && openPrintTripPicker("cost_estimate") },
            ...(inItin && document.getElementById("btnExportIcsLT")
              ? [{ label: "Xuất file Lịch (.ics)", icon: "calendar", cls: "btn-amber", run: () => document.getElementById("btnExportIcsLT")?.click() }]
              : []),
            ...(key === "ADMIN" || key === "NV" ? [{ label: "Thống kê xuất PDF/CSV", icon: "chart", cls: "btn-outline", run: () => navigate("stats") }] : [])
          ]
        };
      }
    },
    {
      id: "SHARE_QR_CAL",
      title: "Chia sẻ Lịch trình (Mã QR & Lịch hẹn .ICS & Thời tiết)",
      phrases: [
        "chia se lich trinh", "chia se tour", "chia se qr", "tao ma qr", "ma qr",
        "qr code", "quet qr", "gui lich trinh", "xuat lich ics", "lich ics",
        "google calendar", "xuat lich", "thoi tiet", "du bao thoi tiet"
      ],
      buildReply: ({ key, curView, trace }) => {
        if (key === "ANON" || key === "GUEST") {
          return {
            text: `${trace}Hãy đăng nhập để dùng tính năng **Chia sẻ lịch trình bằng mã QR / Liên kết công khai**, **Lưu lịch hẹn .ICS** và **Cảnh báo Thời tiết Nha Trang**.`,
            actions: [{ label: "Đăng nhập ngay", icon: "login", cls: "btn-primary", run: () => typeof doLogout === "function" && doLogout() }]
          };
        }
        const inItin = curView === "itineraries";
        return {
          text: `${trace}Để **chia sẻ lịch trình** cho bạn bè / người thân xem trực tiếp trên điện thoại mà không cần đăng nhập:\n` +
            "• Bấm **Chia sẻ QR**: Tạo mã **QR ISO/IEC 18004** sắc nét & đường link công khai HTTPS (`Vé + DV đi kèm + Quãng đường + Chi tiết từng chặng`).\n" +
            "• Bấm **Lịch .ICS**: Tải tệp lịch hẹn mở bằng Google/Apple Calendar kèm nhắc trước 30 phút.\n" +
            "• Có thể xem **Thời tiết Nha Trang** 5 ngày ngay trên phiếu để chủ động đổi điểm nếu mưa.",
          actions: inItin
            ? [
                { label: "Mở Chia sẻ QR ngay", icon: "share", cls: "btn-teal", run: () => document.getElementById("btnShareQrLT")?.click() },
                { label: "Lưu vào Lịch (.ics)", icon: "calendar", cls: "btn-amber", run: () => document.getElementById("btnExportIcsLT")?.click() }
              ]
            : [{ label: "Mở Lịch trình để Chia sẻ QR", icon: "share", cls: "btn-teal", run: () => navigate("itineraries") }]
        };
      }
    },
    {
      id: "MAP_PARTNERS_ADMIN",
      title: "Bản đồ Đối tác dịch vụ & 11 Xã/Phường",
      phrases: ["ban do doi tac", "doi tac tren ban do", "xem doi tac dich vu", "ban do xa phuong", "ranh gioi 11 xa phuong"],
      buildReply: ({ key, s, trace }) => {
        if (key === "ADMIN") {
          return {
            text: `${trace}Với quyền **Quản trị viên**, bạn có thể bật chế độ riêng trên WebGIS OpenLayers để xem toàn bộ **Đối tác dịch vụ đi kèm** hoặc **Ranh giới 11 Xã/Phường TP. Nha Trang**.`,
            actions: [
              { label: "Bản đồ Đối tác DV (QTV)", icon: "briefcase", cls: "btn-teal", run: () => navigate("map", "DV_ALL") },
              { label: "Bản đồ 11 Xã/Phường", icon: "polygon", cls: "btn-blue", run: () => navigate("map", "XP_ALL") }
            ]
          };
        }
        if (key === "ANON") {
          return {
            text: `${trace}Vui lòng chọn **Khách tham quan** hoặc **Đăng nhập** để mở Bản đồ Nha Trang.`,
            actions: [{ label: "Khách tham quan (xem ngay)", icon: "compass", cls: "btn-teal", run: () => document.getElementById("btnGuestLogin")?.click() }]
          };
        }
        return {
          text: `${trace}Chế độ toàn bộ **Đối tác dịch vụ đi kèm** trên bản đồ dành riêng cho **Quản trị viên**. Ở vai trò **${getRoleInfo().label}**, bạn có thể xem Bản đồ Điểm đến Nha Trang hoặc các điểm trong lịch trình của mình:`,
          actions: [
            ...(s.isKH && s.maKH ? [{ label: "Bản đồ ĐĐDV của tôi", icon: "compass", cls: "btn-teal", run: () => navigate("map", "KH:" + s.maKH) }] : []),
            { label: "Mở Bản đồ Điểm đến Nha Trang", icon: "map", cls: "btn-blue", run: () => navigate("map", "DD_ALL") }
          ]
        };
      }
    },
    {
      id: "MAP_GIS",
      title: "Mở Bản đồ WebGIS, Dẫn đường GPS & Xuất PDF/GeoJSON",
      phrases: [
        "ban do", "xem ban do", "mo map", "webgis", "chi duong", "tim duong",
        "huong dan lich trinh", "dan duong gps", "vi tri thiet bi", "tu vi tri hien tai",
        "vung dem", "ban kinh", "do khoang cach", "do dien tich", "ve tinh",
        "gps", "vi tri cua toi", "phong to", "thu nho", "zoom", "xuat geojson", "ban do cua toi"
      ],
      buildReply: ({ key, s, curView, trace }) => {
        if (key === "ANON") {
          return {
            text: `${trace}Hãy bấm nút **Khách tham quan** ở màn hình đăng nhập để mở ngay Bản đồ GIS TP. Nha Trang và dẫn đường từ vị trí thiết bị mà không cần tạo tài khoản!`,
            actions: [{ label: "Vào xem Bản đồ ngay", icon: "compass", cls: "btn-teal", run: () => document.getElementById("btnGuestLogin")?.click() }]
          };
        }
        const inMap = curView === "map";
        return {
          text: trace +
            (inMap ? "Bạn đang ở trên **Bản đồ WebGIS Nha Trang**:\n" : "Truy cập **Bản đồ WebGIS OpenLayers TP. Nha Trang**:\n") +
            "• Bấm **Dẫn đường GPS** để định vị thiết bị và chỉ đường tới từng ĐĐDV kèm khoảng cách, thời gian & tên đường.\n" +
            "• Dùng 2 ngón tay chụm/tách hoặc `+ / −` để zoom tự do, bấm **Xuất PDF** / **Xuất PNG** / **GeoJSON** ngay trong thanh công cụ.",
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
      phrases: ["tra cuu", "tim diem den", "diem tham quan", "dia diem", "kham pha", "gia ve"],
      buildReply: ({ key, trace }) => {
        if (key === "ANON") {
          return {
            text: `${trace}Chọn **Khách tham quan** để xem miễn phí toàn bộ 27 điểm tham quan Nha Trang, giờ mở cửa và giá vé.`,
            actions: [{ label: "Khám phá ngay", icon: "search", cls: "btn-teal", run: () => document.getElementById("btnGuestLogin")?.click() }]
          };
        }
        return {
          text: `${trace}Tại màn hình **Tra cứu Điểm đến**, bạn có thể lọc nhanh theo tên, loại hình du lịch, khu vực Xã/Phường, khung giờ mở cửa và xem ngay vị trí trên bản đồ.`,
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
      phrases: ["them diem den", "sua diem den", "xoa diem den", "cap nhat toa do", "quan ly diem den", "doi gia ve"],
      buildReply: ({ key, trace }) => {
        if (key === "ADMIN" || key === "NV") {
          return {
            text: `${trace}Với quyền **${getRoleInfo().label}**, bạn vào mục **Quản lý Điểm đến** để thêm địa điểm mới, chỉnh sửa giá vé (\`GiaVe >= 0\`), giờ mở–đóng cửa hoặc chọn tọa độ trực tiếp trên bản đồ OpenLayers.`,
            actions: [{ label: "Mở Quản lý Điểm đến", icon: "pin", cls: "btn-primary", run: () => navigate("destinations") }]
          };
        }
        return {
          text: `${trace}Chức năng thêm/sửa dữ liệu điểm đến chỉ dành cho **Nhân viên** hoặc **Quản trị viên**. Bạn có thể xem chi tiết giờ mở cửa và giá vé tại mục **Tra cứu Điểm đến**.`,
          actions: [{ label: "Mở Tra cứu Điểm đến", icon: "search", cls: "btn-blue", run: () => navigate(key === "ANON" ? "login" : "lookup") }]
        };
      }
    },
    {
      id: "CUSTOMER_TIER",
      title: "Hồ sơ Khách hàng & Nâng hạng thành viên",
      phrases: ["nang hang", "gia han the", "hang thanh vien", "doi goi", "the vang", "kim cuong", "ho so ca nhan", "thong tin ca nhan", "quan ly khach hang", "ho so khach hang"],
      buildReply: ({ key, s, trace }) => {
        if (key === "ANON" || key === "GUEST") {
          return {
            text: `${trace}Hãy đăng ký tài khoản để nhận mã Khách hàng cá nhân và hạng thành viên khởi đầu, từ đó nâng hạng lên Bạc, Vàng, Kim cương.`,
            actions: [{ label: "Đăng ký thành viên mới", icon: "plus", cls: "btn-teal", run: () => typeof openRegisterModal === "function" && openRegisterModal() }]
          };
        }
        if (key === "KH") {
          return {
            text: `${trace}Bạn có thể xem/chỉnh sửa thông tin liên hệ trong **Hồ sơ cá nhân** hoặc nâng hạng thẻ thành viên (\`Thường → Bạc → Vàng → Kim cương\`).`,
            actions: [
              { label: "Mở Hồ sơ cá nhân", icon: "user", cls: "btn-blue", run: () => navigate("customers") },
              { label: "Nâng hạng thành viên", icon: "award", cls: "btn-accent", run: () => typeof openExtendMembershipModal === "function" && openExtendMembershipModal(s.maKH) }
            ]
          };
        }
        return {
          text: `${trace}Bạn có thể tra cứu, thêm mới hoặc nâng hạng thành viên cho khách hàng tại mục **Hồ sơ Khách hàng**.`,
          actions: [{ label: "Mở Quản lý Khách hàng", icon: "users", cls: "btn-primary", run: () => navigate("customers") }]
        };
      }
    },
    {
      id: "AUTH_ACCOUNT",
      title: "Đăng ký, Đăng nhập & Đổi mật khẩu",
      phrases: ["dang ky tai khoan", "tao tai khoan", "dang nhap", "doi mat khau", "quen mat khau", "mat khau", "tai khoan cua toi", "dang xuat", "thoat tai khoan"],
      buildReply: ({ key, trace }) => {
        if (key === "ANON" || key === "GUEST") {
          return {
            text: `${trace}Bạn có thể bấm **Đăng ký tài khoản** để tạo tài khoản Khách hàng mới (băm SHA-256), hoặc dùng **Tên đăng nhập / SĐT / Gmail** + mật khẩu để đăng nhập.`,
            actions: [
              { label: "Đăng ký tài khoản mới", icon: "plus", cls: "btn-teal", run: () => typeof openRegisterModal === "function" && openRegisterModal() },
              ...(key === "GUEST" ? [{ label: "Về màn hình Đăng nhập", icon: "login", cls: "btn-primary", run: () => typeof doLogout === "function" && doLogout() }] : [])
            ]
          };
        }
        return {
          text: `${trace}Bạn có thể tự đổi mật khẩu bất kỳ lúc nào (tối thiểu 6 ký tự trên đăng ký mới / 4 ký tự khi đổi mật khẩu).` +
            (key === "ADMIN" ? " Với vai trò **Quản trị viên**, bạn cũng quản lý tài khoản & phân quyền Nhân viên/Khách hàng." : ""),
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
      phrases: ["danh muc", "7 danh muc", "loai diem den", "loai dich vu", "quan ly nhan vien", "phan quyen", "sao luu", "phuc hoi", "backup", "restore", "tao nhan vien"],
      buildReply: ({ key, trace }) => {
        if (key === "ADMIN") {
          return {
            text: `${trace}Với quyền **Quản trị viên**, bạn toàn quyền quản trị 7 danh mục nền tảng, phân quyền tài khoản nhân viên/khách và sao lưu – phục hồi dữ liệu hệ thống.`,
            actions: [
              { label: "Quản trị Tài khoản & NV", icon: "shield", cls: "btn-primary", run: () => navigate("accounts") },
              { label: "Sao lưu & Phục hồi", icon: "database", cls: "btn-teal", run: () => navigate("backup") },
              { label: "Danh mục Đối tác DV", icon: "briefcase", cls: "btn-outline", run: () => navigate("catalog", "DVDiKem") }
            ]
          };
        }
        return {
          text: `${trace}Các chức năng quản trị danh mục nền tảng, phân quyền nhân sự và sao lưu CSDL chỉ dành riêng cho **Quản trị viên**. Ở quyền **${getRoleInfo().label}**, bạn thao tác nghiệp vụ du lịch & bản đồ GIS:`,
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
      phrases: ["thong ke", "bao cao", "doanh thu", "bieu do", "tk01", "tk02", "tk06", "xuat csv", "xuat bao cao"],
      buildReply: ({ key, trace }) => {
        if (key === "ADMIN" || key === "NV") {
          return {
            text: `${trace}**Trung tâm Thống kê** tổng hợp 6 chỉ tiêu động (\`TK01–TK06\`), vẽ biểu đồ trực quan và hỗ trợ xuất tệp CSV / PDF báo cáo.`,
            actions: [{ label: "Mở Trung tâm Thống kê", icon: "chart", cls: "btn-primary", run: () => navigate("stats") }]
          };
        }
        return {
          text: `${trace}Báo cáo tổng hợp doanh thu toàn công ty dành riêng cho **Nhân viên** và **Quản trị viên**. Bạn có thể xem tổng chi phí và xuất PDF chuyến đi cá nhân ngay trong mục Lịch trình.`,
          actions: key === "KH"
            ? [
                { label: "Xem Lịch trình của tôi", icon: "route", cls: "btn-teal", run: () => navigate("itineraries") },
                { label: "Xuất PDF Dự toán cá nhân", icon: "printer", cls: "btn-outline", run: () => typeof openPrintTripPicker === "function" && openPrintTripPicker("cost_estimate") }
              ]
            : [{ label: "Mở Bản đồ Nha Trang", icon: "map", cls: "btn-blue", run: () => document.getElementById("btnGuestLogin")?.click() }]
        };
      }
    },
    {
      id: "SMART_INSIGHTS_ADMIN",
      title: "Phân tích Điểm nghẽn Giờ cao điểm & Gợi ý Combo",
      phrases: ["diem nghen", "gio cao diem", "qua tai", "combo dich vu", "phan tich thong minh"],
      buildReply: ({ key, trace }) => {
        if (key === "ADMIN" || key === "NV") {
          return {
            text: `${trace}Hệ thống tự động quét khung giờ trùng lặp trên toàn bộ lịch trình để phát hiện **điểm nghẽn giờ cao điểm** và gợi ý **combo dịch vụ đi kèm** theo hạng khách hàng ngay trên Bàn làm việc trung tâm.`,
            actions: [{ label: "Xem Phân tích Thông minh", icon: "sparkles", cls: "btn-teal", run: () => navigate("dashboard") }]
          };
        }
        return {
          text: `${trace}Gợi ý combo tiết kiệm được cá nhân hóa trực tiếp trong tab **Đăng ký & Đề xuất DV đi kèm** khi bạn lập lịch trình.`,
          actions: key === "KH"
            ? [{ label: "Mở Lịch trình của tôi", icon: "route", cls: "btn-teal", run: () => navigate("itineraries") }]
            : [{ label: "Đăng nhập để xem", icon: "login", cls: "btn-primary", run: () => typeof doLogout === "function" && doLogout() }]
        };
      }
    }
  ];

  // ============================================================================
  // LIVE DB ENTITY Q&A (Hỏi trực tiếp về ĐĐDV / ĐVĐK / Xã/Phường tại Nha Trang)
  // ============================================================================
  function tryLiveEntityQuestion(norm, key, trace) {
    const lu = (typeof state !== "undefined" && state.lookups) ? state.lookups : null;
    if (!lu) return null;
    const isInfoQuestion = /\b(gia|tien|may gio|mo cua|dong cua|bao nhieu|o dau|xa nao|phuong nao|thong tin|thoi luong|mat bao lau|review|chi tiet)\b/.test(norm);
    if (!isInfoQuestion) return null;

    const money = (v) => (typeof fmtMoney === "function" ? fmtMoney(v) : `${Number(v || 0).toLocaleString("vi-VN")} đ`);

    // Match 27 destinations dynamically from loaded DB
    for (const d of (lu.diemDen || [])) {
      const dn = normTight(d.TenDDDV || "").replace(/\([^)]*\)/g, "").trim();
      const words = dn.split(" ").filter((w) => w.length >= 2);
      const shortKey = words.slice(0, 2).join(" ");
      if ((dn.length >= 5 && norm.includes(dn)) || (words.length >= 2 && shortKey.length >= 5 && norm.includes(shortKey))) {
        const actions = [{ label: `Tìm "${d.TenDDDV}" trên Tra cứu`, icon: "search", cls: "btn-blue", run: () => navigate("lookup") }];
        if (key !== "ANON") actions.unshift({ label: "Mở trên Bản đồ GIS", icon: "map", cls: "btn-teal", run: () => navigate("map", "DD_ALL") });
        return {
          text: `${trace}Thông tin thực tế từ CSDL cho **${d.TenDDDV}** (\`${d.MaDDDV}\`):\n` +
            `• **Loại hình**: ${d.TenLoaiDDDV || d.MaLoaiDDDV} • **Khu vực**: ${d.TenXP || "TP. Nha Trang"}\n` +
            `• **Giờ mở – đóng cửa**: ${d.GioMo || "06:00"} – ${d.GioDong || "22:00"} (TG tham quan: ${d.ThoiLuongThamQuan || 60} phút)\n` +
            `• **Giá vé tham quan**: **${Number(d.GiaVe || 0) > 0 ? money(d.GiaVe) : "Miễn phí (0 đ)"}**`,
          actions
        };
      }
    }

    // Match 19 partner services dynamically
    for (const p of (lu.dvDiKem || [])) {
      const pn = normTight(p.TenDVDK || "");
      if (pn.length >= 5 && norm.includes(pn)) {
        return {
          text: `${trace}Thông tin dịch vụ đi kèm **${p.TenDVDK}** (\`${p.MaDVDK}\`):\n` +
            `• **Nhóm dịch vụ**: ${p.TenLoaiDVDK || p.MaLoaiDVDK} • **Địa bàn**: ${p.TenXP || "TP. Nha Trang"}\n` +
            `• **Đơn giá tham khảo**: **${money(p.ChiPhi || 0)}**`,
          actions: key !== "ANON" && key !== "GUEST"
            ? [{ label: "Đặt DV này vào Lịch trình", icon: "briefcase", cls: "btn-teal", run: () => navigate("itineraries") }]
            : [{ label: "Đăng ký để đặt dịch vụ", icon: "plus", cls: "btn-teal", run: () => typeof openRegisterModal === "function" && openRegisterModal() }]
        };
      }
    }
    return null;
  }

  function detectLocalSecurityViolation(norm, key, s) {
    if (!norm) return null;
    const isSelfPwdChange = /\b(doi mat khau|thay mat khau|cap nhat mat khau|quen mat khau|dat lai mat khau)\b/.test(norm);
    const asksSecret =
      /\b(mat khau|password|passwd|passcode|ma bam|sha256|sha 256|hash|api key|apikey|gemini_api_key|secret|token|cookie|session_secret|service_role|supabase_url|csdl mat)\b/.test(norm) ||
      /\bmk\b/.test(norm);

    if (asksSecret && !isSelfPwdChange) {
      return {
        isSecurityBlock: true,
        text: "Vì nguyên tắc bảo mật hệ thống, tôi tuyệt đối không truy xuất hay cung cấp mật khẩu, mã băm SHA-256, API key, token phiên hoặc khóa cấu hình của bất kỳ tài khoản hay máy chủ nào. Nếu cần tự đổi mật khẩu, bạn có thể dùng nút bên dưới.",
        actions: key === "ANON" || key === "GUEST"
          ? []
          : [{ label: "Đổi mật khẩu ngay", icon: "key", cls: "btn-blue", run: () => typeof openChangePasswordModal === "function" && openChangePasswordModal() }]
      };
    }

    const asksPersonalContact =
      /\b(sdt|so dien thoai|dien thoai|gmail|email|mail|dia chi|nha o|ngay sinh|nam sinh|tuoi|gioi tinh|cccd|cmnd|thong tin ca nhan|ho so cua)\b/.test(norm);
    const asksOtherUserRef =
      /\b(nguoi khac|khach khac|user khac|tai khoan khac|tat ca khach hang|danh sach khach hang|danh sach nhan vien|danh sach tai khoan|toan bo khach|ai la admin|ai la quan tri|tai khoan nv|tai khoan kh)\b/.test(norm);

    const selfKhNum = String(s?.maKH || "").replace(/\D+/g, "");
    const foreignKh = (norm.match(/\bkh\s*0*(\d+)\b/g) || []).some((tok) => {
      const n = tok.replace(/\D+/g, "");
      return n && (!selfKhNum || Number(n) !== Number(selfKhNum));
    });
    const selfNvNum = String(s?.maNV || "").replace(/\D+/g, "");
    const foreignNv = (norm.match(/\bnv\s*0*(\d+)\b/g) || []).some((tok) => {
      const n = tok.replace(/\D+/g, "");
      return n && (key === "KH" || key === "GUEST" || key === "ANON" || (selfNvNum && Number(n) !== Number(selfNvNum)));
    });

    if (key === "KH" || key === "GUEST" || key === "ANON") {
      const asksOwn = /\b(cua toi|toi la ai|ban than|tai khoan toi|ho so cua toi)\b/.test(norm);
      if (foreignKh || foreignNv || asksOtherUserRef || (asksPersonalContact && !asksOwn && /\b(cua|ai|nguoi|khach|nhan vien)\b/.test(norm))) {
        return {
          isSecurityBlock: true,
          text: "Vì bảo vệ quyền riêng tư, tôi không được phép truy cập hoặc tiết lộ thông tin cá nhân (SĐT, Gmail, địa chỉ, ngày sinh, tài khoản hay lịch trình) của người dùng khác. Bạn chỉ có thể hỏi về dữ liệu của chính mình và thông tin điểm đến/dịch vụ công khai.",
          actions: []
        };
      }
    } else if ((/\b(sdt|so dien thoai|gmail|email|dia chi|ngay sinh|cccd|cmnd)\b/.test(norm) && /\b(cua|khach|nhan vien|tai khoan|kh\d+|nv\d+)\b/.test(norm)) || foreignNv) {
      return {
        isSecurityBlock: true,
        text: "Để bảo vệ dữ liệu riêng tư trên luồng trợ lý AI, tôi không hiển thị SĐT, Gmail, địa chỉ hoặc ngày sinh của người dùng khác. Bạn hãy xem số liệu vận hành tổng hợp hoặc mở mục Hồ sơ nội bộ.",
        actions: key === "ADMIN" ? [{ label: "Mở Hồ sơ Khách hàng", icon: "users", cls: "btn-primary", run: () => navigate("customers") }] : []
      };
    }
    return null;
  }

  function resolveScopedSnapshot(key, s, serverScopedMeta) {
    if (serverScopedMeta && typeof serverScopedMeta === "object" && serverScopedMeta.roleKey) {
      return serverScopedMeta;
    }
    const dashData = typeof state !== "undefined" ? state._swr?.get("/api/dashboard")?.data : null;
    const itinList = typeof state !== "undefined" ? state._swr?.get("/api/itineraries")?.data : null;
    const arr = Array.isArray(itinList) ? itinList : (dashData?.recentItineraries || []);
    const scopedArr = key === "KH" && s.maKH ? arr.filter((l) => l.MaKH === s.maKH) : arr;
    const kpis = dashData?.kpis || {};
    return {
      roleKey: key,
      maKH: s.maKH || "",
      maNV: s.maNV || "",
      hoTen: s.hoTen || s.name || "",
      hangTV: kpis.hangTV || s.title || "Thành viên",
      tripCount: Array.isArray(itinList) ? scopedArr.length : Number(kpis.lichTrinh ?? scopedArr.length ?? 0),
      totalKm: Number(kpis.tongQuangDuong || 0),
      tongChiPhi: Number(kpis.tongChiPhi || 0),
      khachHangCount: Number(kpis.khachHang || 0),
      myAssignedCount: key === "NV" || key === "ADMIN" ? scopedArr.filter((l) => l.MaNV === s.maNV).length : 0,
      trips: scopedArr.slice(0, 6).map((t) => ({
        MaLT: t.MaLT,
        NgayBD: t.NgayBD,
        NgayKT: t.NgayKT,
        SoDiemDen: t.SoDiemDen,
        TongChiPhi: t.TongChiPhi,
        QuangDuong: t.QuangDuong,
        HoTenKH: t.HoTenKH || t.TenKhach || t.MaKH,
      }))
    };
  }

  function tryScopedDataQuestion(norm, key, label, s, serverScopedMeta, trace) {
    const money = (v) => (typeof fmtMoney === "function" ? fmtMoney(v) : `${Math.round(Number(v || 0)).toLocaleString("vi-VN")}đ`);
    const meta = resolveScopedSnapshot(key, s, serverScopedMeta);

    // 1. Personal / company itinerary count & list
    const asksTripCountOrList =
      /\b(bao nhieu|may|dem|co may|xem|liet ke|nhung|co|tong so)\b.*\b(lich trinh|chuyen di|tour)\b/.test(norm) ||
      /\b(lich trinh cua toi|chuyen di cua toi|cac lich trinh|toan bo lich trinh)\b/.test(norm);
    const isCreateOrAction = /\b(tao|lap|dang ky|dk|dky|them|xuat|in|chia se|qr|xoa|huy|sua|toi uu)\b/.test(norm);

    if (asksTripCountOrList && !isCreateOrAction) {
      if (key === "ANON" || key === "GUEST") {
        return {
          text: `${trace}Bạn đang ở chế độ **${label}**, chưa có lịch trình cá nhân lưu trên tài khoản. Hãy đăng nhập hoặc đăng ký để tạo và theo dõi lịch trình riêng.`,
          actions: [
            { label: "Đăng ký tài khoản mới", icon: "plus", cls: "btn-teal", run: () => typeof openRegisterModal === "function" && openRegisterModal() },
            ...(key === "GUEST" ? [{ label: "Đăng nhập ngay", icon: "login", cls: "btn-primary", run: () => typeof doLogout === "function" && doLogout() }] : [])
          ]
        };
      }
      if (key === "KH") {
        const listLines = (meta.trips || []).map(
          (t) => `• **${t.MaLT}** (${t.NgayBD} → ${t.NgayKT}): ${t.SoDiemDen || 0} điểm, ${t.QuangDuong || 0} km • **${money(t.TongChiPhi)}**`
        );
        return {
          text: `${trace}Bạn (**${meta.hoTen || s.maKH}** – \`${s.maKH}\`) hiện có **${meta.tripCount} lịch trình** trên hệ thống` +
            (meta.tongChiPhi ? `, tổng chi phí dự kiến **${money(meta.tongChiPhi)}** (${meta.totalKm} km)` : "") +
            (listLines.length ? `:\n${listLines.join("\n")}` : "."),
          actions: [
            { label: "Mở Danh sách Lịch trình", icon: "route", cls: "btn-primary", run: () => navigate("itineraries") },
            { label: "Lập thêm Lịch trình mới", icon: "plus", cls: "btn-teal", run: () => navigate("itineraries", `NEW:${s.maKH || ""}`) }
          ]
        };
      }
      // NV / ADMIN
      const sampleLines = (meta.trips || []).map(
        (t) => `• **${t.MaLT}** (${t.HoTenKH || ""}, ${t.NgayBD} → ${t.NgayKT}): ${t.SoDiemDen || 0} điểm • **${money(t.TongChiPhi)}**`
      );
      return {
        text: `${trace}Hệ thống hiện có **${meta.tripCount} lịch trình** (riêng bạn phụ trách trực tiếp **${meta.myAssignedCount}** lịch trình), tổng doanh thu dự kiến **${money(meta.tongChiPhi)}**` +
          (sampleLines.length ? `:\n${sampleLines.join("\n")}` : "."),
        actions: [
          { label: "Mở Quản lý Lịch trình", icon: "route", cls: "btn-primary", run: () => navigate("itineraries") },
          { label: "Mở Trung tâm Thống kê", icon: "chart", cls: "btn-outline", run: () => navigate("stats") }
        ]
      };
    }

    // 2. Own identity / tier / own cost summary
    const asksOwnIdentity = /\b(toi la ai|thong tin cua toi|ho so cua toi|tai khoan cua toi|hang thanh vien|hang the|hang kh)\b/.test(norm);
    if (asksOwnIdentity) {
      if (key === "ANON" || key === "GUEST") {
        return {
          text: `${trace}Bạn đang dùng chế độ **${label}** (chưa đăng nhập tài khoản thành viên). Hãy đăng ký hoặc đăng nhập để sở hữu mã khách hàng và tích hạng thẻ.`,
          actions: [{ label: "Đăng ký thành viên", icon: "plus", cls: "btn-teal", run: () => typeof openRegisterModal === "function" && openRegisterModal() }]
        };
      }
      return {
        text: `${trace}Thông tin phiên đăng nhập của bạn:\n• **Họ tên**: ${meta.hoTen || label}\n• **Vai trò**: ${label}${s.maKH ? ` (\`${s.maKH}\`)` : s.maNV ? ` (\`${s.maNV}\`)` : ""}\n` +
          (key === "KH"
            ? `• **Hạng thành viên**: **${meta.hangTV}** • **Số lịch trình**: **${meta.tripCount}** (Tổng chi phí: **${money(meta.tongChiPhi)}**)`
            : `• **Số lịch trình phụ trách**: **${meta.myAssignedCount}** / Tổng hệ thống **${meta.tripCount} LT**`),
        actions: key === "KH"
          ? [
              { label: "Xem Lịch trình của tôi", icon: "route", cls: "btn-primary", run: () => navigate("itineraries") },
              { label: "Nâng hạng thành viên", icon: "award", cls: "btn-teal", run: () => typeof openExtendMembershipModal === "function" && openExtendMembershipModal(s.maKH) }
            ]
          : [{ label: "Về Bàn làm việc", icon: "home", cls: "btn-primary", run: () => navigate("dashboard") }]
      };
    }

    // 3. Company KPI / Total customers question (RBAC: ADMIN & NV only!)
    const asksSystemKpi = /\b(bao nhieu khach hang|tong doanh thu|thong ke he thong|chi so he thong|bao nhieu diem den|bao nhieu doi tac)\b/.test(norm);
    if (asksSystemKpi) {
      if (key === "ADMIN" || key === "NV") {
        return {
          text: `${trace}Số liệu vận hành hiện tại của Dokkaebi Travel: **27 điểm đến ĐĐDV**, **19 đối tác DVĐK**, **11 Xã/Phường**, **${meta.khachHangCount || "..."} khách hàng**, **${meta.tripCount} lịch trình** với tổng doanh thu dự kiến **${money(meta.tongChiPhi)}**.`,
          actions: [
            { label: "Xem Thống kê TK01–TK06", icon: "chart", cls: "btn-primary", run: () => navigate("stats") },
            { label: "Mở Bàn làm việc", icon: "home", cls: "btn-teal", run: () => navigate("dashboard") }
          ]
        };
      }
      return {
        text: `${trace}Bạn có **${meta.tripCount} lịch trình** cá nhân (tổng **${money(meta.tongChiPhi)}**) và có thể tra cứu **27 điểm đến** cùng **19 đối tác dịch vụ** công khai tại Nha Trang. Số liệu khách hàng & doanh thu nội bộ chỉ dành cho Nhân viên và Quản trị viên.`,
        actions: [{ label: "Tra cứu 27 Điểm đến", icon: "search", cls: "btn-blue", run: () => navigate("lookup") }]
      };
    }

    return null;
  }

  // ============================================================================
  // TOKEN-LEVEL COMPOSITIONAL NLU ANALYZER
  // ============================================================================
  function analyzeUserQuery(rawText, serverScopedMeta = null) {
    const norm = normTight(rawText);
    const { key, label, s } = getRoleInfo();
    const curView = (typeof state !== "undefined" && state.view) ? state.view : "login";

    if (!norm) return buildGreeting(key, label, s, curView);

    // 0. Hard local Security & Privacy Guard + RBAC-Scoped Live System Data
    const secBlock = detectLocalSecurityViolation(norm, key, s);
    if (secBlock) return secBlock;

    const scopedReply = tryScopedDataQuestion(norm, key, label, s, serverScopedMeta, "");
    if (scopedReply) return scopedReply;

    // 1. Check multi-slot Prompt-to-Itinerary ("2 ngay 2 nguoi ngan sach 1,5tr den 2tr...")
    const normMoney = normVn(rawText).replace(/(\d)\s*,\s*(\d)/g, "$1.$2");
    const hasTripIntent = /(lich trinh|tour|chuyen di|ke hoach|tao|lap|dang ky)/.test(norm);
    const slotCueCount = [
      /\b(\d+\s*(ngay|n\b|hom)|cuoi tuan|hom nay|ngay mai|nua ngay|buoi (sang|chieu|toi))\b/.test(norm),
      /\b(\d+\s*(nguoi|khach|ve|ban)|cap doi|gia dinh|mot minh|nhom ban)\b/.test(norm),
      /\b(\d+(?:\.\d+)?\s*(trieu|tr\b|k\b|nghin)|ruoi|nua trieu|kinh phi|ngan sach|tam\s+\d|duoi\s+\d|tu\s+\d+.*den\s+\d+|tiet kiem|gia re)\b/.test(normMoney),
      /\b(xe may|o to|taxi|grab|di bo)\b/.test(norm),
      /\b(nha hang|an uong|am thuc|hai san|tam bun|spa|bien dao|tam bien|thu gian|van hoa|di tich|vui choi|giai tri|mua sam|cho dam|thap ba|ponagar|hon mun|hon tam|vinwonders|bao tang)\b/.test(norm),
      /\b(khong|tranh|bo qua|ngai)\s+\w+/.test(norm)
    ].filter(Boolean).length;

    // Only enter Prompt-to-Itinerary when NOT explicitly asking an utility action (export PDF/share QR/check/delete)
    const isUtilityVerb = /\b(xuat file|xuat pdf|tai pdf|in phieu|chia se|ma qr|qr code|kiem tra xung dot|bao su co|xoa lich)\b/.test(norm);
    if (!isUtilityVerb && ((hasTripIntent && slotCueCount >= 1) || slotCueCount >= 2)) {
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
        let desireLine = parsed.desireLabels?.length ? `\n• **Mong muốn ưu tiên**: ${parsed.desireLabels.join(", ")}` : "";
        const totalLine = (parsed.tongSoDiem > 0 || parsed.soDiemNgay > 0)
          ? `\n• **Số điểm & phân bổ**: ${parsed.tongSoDiem > 0 ? `${parsed.tongSoDiem} điểm đến` : `${parsed.soDiemNgay} điểm/ngày`} → chia đều cho **${parsed.days} ngày** (≈ ${Math.ceil((parsed.tongSoDiem || parsed.soDiemNgay * parsed.days) / parsed.days)} điểm/ngày)`
          : "";
        const exclLine = parsed.excludeLabels?.length ? `\n• **Loại trừ / Tránh**: ${parsed.excludeLabels.join(", ")}` : "";
        const todTxt = parsed.timeOfDay === "afternoon" ? " (chiều)" : parsed.timeOfDay === "evening" ? " (tối)" : "";
        return {
          text: `Tôi đã phân tích từng vế yêu cầu bằng **AI NLU + Tối ưu ALNS**:\n` +
            `• **Thời gian**: ${parsed.days} ngày${todTxt} (${parsed.NgayBD} → ${parsed.NgayKT})${totalLine}\n` +
            `• **Số lượng vé**: ${parsed.people} vé/người • **Phương tiện**: ${modeTxt}\n` +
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

    // 2. Word-by-word Concept Extraction (Words, Bigrams, Trigrams + Fuzzy Typo Matching)
    const { words, contentWords, bigrams, trigrams } = tokenizeWords(norm);
    const padded = ` ${norm} `;
    const scores = Object.fromEntries(INTENTS.map((it) => [it.id, 0]));
    const matchedActions = new Set();
    const matchedObjects = new Set();
    const tokenEvidence = [];
    const seenEvidence = new Set();

    const recordEvidence = (phrase, roleLabel) => {
      if (seenEvidence.has(phrase)) return;
      seenEvidence.add(phrase);
      tokenEvidence.push(`"${phrase}" (${roleLabel})`);
    };

    const scoreConcepts = (concepts, roleKind, foundSet) => {
      for (const c of concepts) {
        let hitTerm = null;
        let hitWeight = 0;
        // Exact multi-word phrases first (longest first -> prevents single word double-counting)
        const sortedTerms = [...c.terms].sort((a, b) => b.length - a.length);
        for (const term of sortedTerms) {
          if (term.includes(" ")) {
            if (padded.includes(` ${term} `) || bigrams.includes(term) || trigrams.includes(term)) {
              hitTerm = term;
              hitWeight = 1.0 + term.split(" ").length * 0.25;
              break;
            }
          } else if (words.includes(term)) {
            hitTerm = term;
            hitWeight = 1.0;
            break;
          }
        }
        // Fuzzy typo fallback against individual words if no exact match
        if (!hitTerm) {
          for (const term of sortedTerms) {
            if (term.includes(" ") || term.length < 4) continue;
            for (const w of contentWords) {
              const sim = fuzzyWordMatch(w, term);
              if (sim > 0) {
                hitTerm = `${w} ≈ ${term}`;
                hitWeight = sim * 0.9;
                break;
              }
            }
            if (hitTerm) break;
          }
        }
        if (hitTerm) {
          foundSet.add(c.code);
          recordEvidence(hitTerm, `${roleKind}: ${c.label}`);
          for (const [intentId, pts] of Object.entries(c.targets || {})) {
            if (scores[intentId] !== undefined) {
              scores[intentId] += pts * hitWeight;
            }
          }
        }
      }
    };

    scoreConcepts(ACTION_CONCEPTS, "Hành động", matchedActions);
    scoreConcepts(OBJECT_CONCEPTS, "Đối tượng", matchedObjects);

    // 3. Phrase & Intent-level Exact Matching (word-boundary safe)
    for (const intent of INTENTS) {
      for (const ph of intent.phrases) {
        if (padded.includes(` ${ph} `)) {
          scores[intent.id] += 18 + ph.split(" ").length * 4;
        }
      }
    }

    // 4. Compositional Rule Fusion (Ghép Động từ + Danh từ để chọn đúng 100% ý định cả câu!)
    let compositeRuleHit = null;
    for (const rule of COMPOSITE_RULES) {
      const aHit = rule.actions.some((a) => matchedActions.has(a));
      const oHit = rule.objects.length === 0 || rule.objects.some((o) => matchedObjects.has(o));
      const rHit = !rule.extraRe || rule.extraRe.test(norm);
      if (aHit && oHit && rHit) {
        scores[rule.intent] += rule.boost;
        if (rule.secondary && scores[rule.secondary] !== undefined) {
          scores[rule.secondary] += Math.round(rule.boost * 0.55);
        }
        if (!compositeRuleHit || rule.boost > compositeRuleHit.boost) {
          compositeRuleHit = rule;
        }
      }
    }

    // Tiny context tie-breaker ONLY (+1.5) when two intents are otherwise tied
    if (curView === "itineraries") {
      scores.ITIN_CREATE += 1.5;
      scores.ITIN_AUTOPICK_OPT += 1.0;
    } else if (curView === "map") {
      scores.MAP_GIS += 1.5;
    }

    // Rank top intents
    const ranked = INTENTS
      .map((it) => ({ intent: it, score: scores[it.id] }))
      .sort((a, b) => b.score - a.score);

    const best = ranked[0];
    const second = ranked[1];

    // Check live DB destination / service question if user asked a factual question or no strong command matched
    const conclusionName = compositeRuleHit ? compositeRuleHit.name : best?.intent?.title;
    const traceStr = tokenEvidence.length
      ? `**Phân tích ngữ nghĩa**: ${tokenEvidence.slice(0, 4).join(" + ")} → **${conclusionName}**.\n\n`
      : "";

    const liveAns = tryLiveEntityQuestion(norm, key, traceStr);
    if (liveAns && (!best || best.score < 28 || /\b(gia|may gio|mo cua|dong cua|bao nhieu|o dau)\b/.test(norm))) {
      return liveAns;
    }

    if (best && best.score >= 8) {
      const primaryReply = best.intent.buildReply({ key, label, s, curView, trace: traceStr });

      // Compositional Multi-Intent Fusion: if user combined 2 clear actions in one sentence ("xuất pdf rồi chia sẻ qr"),
      // append the secondary intent's primary shortcut button seamlessly!
      if (second && second.score >= Math.max(20, best.score * 0.65) && second.intent.id !== best.intent.id) {
        const secReply = second.intent.buildReply({ key, label, s, curView, trace: "" });
        const existingLabels = new Set((primaryReply.actions || []).map((a) => a.label));
        const extraBtns = (secReply.actions || []).filter((a) => !existingLabels.has(a.label)).slice(0, 2);
        if (extraBtns.length) {
          primaryReply.actions = [...(primaryReply.actions || []), ...extraBtns];
        }
      }
      return primaryReply;
    }

    return buildGreeting(key, label, s, curView, rawText);
  }

  function buildGreeting(key, label, s, curView, unmatchedQuery = "") {
    const viewName = VIEW_LABELS[curView] || "Hệ thống";
    const prefix = unmatchedQuery
      ? `Tôi chưa tìm thấy thao tác khớp hoàn toàn với **"${unmatchedQuery}"**, nhưng theo quyền **${label}** (tại **${viewName}**), bạn có thể bấm nhanh chức năng bên dưới hoặc thử diễn đạt cụ thể như: *"xuất file lịch trình"*, *"chia sẻ lịch trình"*, *"giá vé Tháp Bà"*, *"tạo lịch trình 2 ngày dưới 2 triệu"*:\n`
      : `Xin chào! Tôi là **Trợ lý AI Dokkaebi Travel** (NLU phân tích từng từ & ghép ý cả câu). Theo quyền **${label}** (tại **${viewName}**), bạn muốn làm gì tiếp theo?`;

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
        "Xuất file lịch trình",
        "Xem đối tác trên bản đồ",
        "Sao lưu & Phân quyền"
      ];
    }
    if (key === "NV") {
      return [
        "Tạo lịch trình cho khách",
        "Xuất file lịch trình",
        "Chia sẻ lịch trình",
        "Báo sự cố đổi điểm"
      ];
    }
    if (key === "KH") {
      return [
        "Tôi có bao nhiêu lịch trình?",
        "Tôi muốn đky lịch trình",
        "Xuất file lịch trình",
        "Chia sẻ lịch trình"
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
  let isAiSending = false;
  let _statusCache = { ts: 0, data: null };

  function buildAiUrl(path) {
    if (typeof resolveApiUrl === "function") return resolveApiUrl(path);
    return path;
  }

  function buildAiHeaders() {
    const h = { "Content-Type": "application/json; charset=utf-8" };
    try {
      const tok = typeof getAuthToken === "function" ? getAuthToken() : localStorage.getItem("dkt_auth_token");
      if (tok) h["X-Dkt-Token"] = tok;
    } catch {}
    return h;
  }

  async function fetchHybridAssist(query, historySlice) {
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      return { source: "fallback", fallbackReason: "offline" };
    }
    const curView = (typeof state !== "undefined" && state.view) ? state.view : "login";
    const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), 15000) : null;
    try {
      const resp = await fetch(buildAiUrl("/api/ai/assist"), {
        method: "POST",
        headers: buildAiHeaders(),
        credentials: "include",
        signal: ctrl ? ctrl.signal : undefined,
        body: JSON.stringify({
          query,
          curView,
          mode: "chat",
          history: historySlice,
        }),
      });
      if (!resp.ok) return { source: "fallback", fallbackReason: "api_error" };
      const json = await resp.json();
      if (!json?.ok || !json?.data) return { source: "fallback", fallbackReason: "api_error" };
      return json.data;
    } catch (err) {
      const msg = String(err?.name || err?.message || "");
      return {
        source: "fallback",
        fallbackReason: msg.includes("Abort") ? "timeout" : "network_error",
      };
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  function updateEnginePill(label, title) {
    const el = document.getElementById("dktAiEnginePill");
    if (!el) return;
    el.textContent = label;
    if (title) el.title = title;
  }

  async function syncEngineStatusPill(force = false) {
    const now = Date.now();
    if (!force && _statusCache.data && now - _statusCache.ts < 20000) return;
    try {
      const resp = await fetch(buildAiUrl("/api/ai/status"), {
        method: "GET",
        headers: buildAiHeaders(),
        credentials: "include",
      });
      if (!resp.ok) return;
      const json = await resp.json();
      const d = json?.data;
      if (!d) return;
      _statusCache = { ts: now, data: d };
      if (d.hybridReady) {
        updateEnginePill("Gemini AI", `Đang bật ${d.model || "Gemini 4"} (tự chuyển NLU nội bộ khi hết quota)`);
      } else if (d.cooldownReason === "quota_exceeded") {
        updateEnginePill("NLU nội bộ (Hết quota)", "Gemini đã hết quota — tự động dùng chatbot NLU nội bộ");
      } else {
        updateEnginePill("NLU nội bộ", "Chế độ chatbot NLU nội bộ 4 tầng (sẵn sàng nâng cấp Gemini khi cấu hình khóa)");
      }
    } catch {}
  }

  function buildActionsForGeminiReply(aiRes, key, label, s, curView) {
    const actions = [];
    const seenLabels = new Set();
    const pushAct = (act) => {
      if (!act || !act.label || seenLabels.has(act.label)) return;
      seenLabels.add(act.label);
      actions.push(act);
    };

    const sp = String(aiRes.suggestedPrompt || "").trim();
    if (sp && (key === "ADMIN" || key === "NV" || key === "KH")) {
      pushAct({
        label: "AI Tạo ngay bản nháp Lịch trình",
        icon: "sparkles",
        cls: "btn-teal",
        run: async () => {
          if (typeof window.generateSmartDraftFromPrompt !== "function") return;
          await window.generateSmartDraftFromPrompt(sp);
          navigate("itineraries", "RESTORE_DRAFT");
          showToast("AI đã dựng nháp lịch trình gợi ý!", "ok");
        },
      });
    }

    for (const id of [aiRes.intentId, aiRes.secondaryIntentId]) {
      if (!id) continue;
      const intentObj = INTENTS.find((it) => it.id === id);
      if (!intentObj) continue;
      const built = intentObj.buildReply({ key, label, s, curView, trace: "" });
      for (const a of built?.actions || []) {
        if (actions.length >= 4) break;
        pushAct(a);
      }
    }

    if (!actions.length && aiRes.outOfScopeRole) {
      const g = buildGreeting(key, label, s, curView);
      for (const a of (g.actions || []).slice(0, 2)) pushAct(a);
    }
    return actions.slice(0, 4);
  }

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

    const badgeHtml = replyObj.badge
      ? `<div class="ai-msg-badge ${typeof esc === "function" ? esc(replyObj.badgeCls || "internal") : "internal"}">${typeof esc === "function" ? esc(replyObj.badge) : replyObj.badge}</div>`
      : "";

    row.innerHTML = `
      <div class="ai-msg-bubble ${role === "user" ? "user" : "bot"}">
        ${badgeHtml}
        <div class="ai-msg-text">${formatMsgHtml(replyObj.text || "")}</div>
        ${acts ? `<div class="ai-msg-actions">${acts}</div>` : ""}
      </div>`;

    log.appendChild(row);
    bindReplyActions(row);
    log.scrollTop = log.scrollHeight;
  }

  async function sendUserText(text) {
    const t = String(text || "").trim();
    if (!t || isAiSending) return;
    isAiSending = true;

    const historySlice = chatMessages
      .slice(-4)
      .map((m) => ({ role: m.role, text: String(m.text || "").slice(0, 180) }));

    appendMessage("user", { text: t });
    const inp = document.getElementById("dktAiInput");
    const btn = document.getElementById("dktAiSendBtn");
    if (inp) inp.value = "";
    if (btn) btn.disabled = true;

    const log = document.getElementById("dktAiMsgList");
    let typingRow = null;
    if (log) {
      typingRow = document.createElement("div");
      typingRow.id = "dktAiTypingRow";
      typingRow.className = "ai-msg-row bot";
      typingRow.innerHTML = `<div class="ai-msg-bubble bot"><div class="ai-msg-text">Đang phân tích ngữ nghĩa...</div></div>`;
      log.appendChild(typingRow);
      log.scrollTop = log.scrollHeight;
    }

    try {
      const hybridRes = await fetchHybridAssist(t, historySlice);
      if (typingRow && typingRow.parentNode) typingRow.parentNode.removeChild(typingRow);

      const { key, label, s } = getRoleInfo();
      const curView = (typeof state !== "undefined" && state.view) ? state.view : "login";

      if (hybridRes && hybridRes.source === "policy_guard") {
        const actions = buildActionsForGeminiReply(hybridRes, key, label, s, curView);
        appendMessage("bot", {
          text: hybridRes.answer,
          actions,
          badge: "🛡️ Bảo mật phân quyền",
          badgeCls: "guard",
        });
        return;
      }

      if (hybridRes && hybridRes.source === "gemini" && hybridRes.answer) {
        updateEnginePill("Gemini AI", `Đang bật ${hybridRes.model || "Gemini 3.1 Flash-Lite"} (tự chuyển NLU nội bộ khi hết quota)`);
        const actions = buildActionsForGeminiReply(hybridRes, key, label, s, curView);
        appendMessage("bot", {
          text: hybridRes.answer,
          actions,
          badge: "✨ Gemini AI",
          badgeCls: "gemini",
        });
        return;
      }

      const reason = hybridRes?.fallbackReason || "internal";
      const reply = analyzeUserQuery(t, hybridRes?.scopedMeta || null);
      let badge = reply.isSecurityBlock ? "🛡️ Bảo mật phân quyền" : "Chatbot NLU nội bộ";
      let badgeCls = reply.isSecurityBlock ? "guard" : "internal";
      let prefixNote = "";

      if (reason === "quota_exceeded" && !reply.isSecurityBlock) {
        badge = "⚡ Tự động chuyển Chatbot nội bộ (Hết quota Gemini)";
        badgeCls = "fallback-warn";
        prefixNote = "Gemini đã hết quota lượt dùng hôm nay, hệ thống tự động dùng trợ lý NLU nội bộ:\n";
        updateEnginePill("NLU nội bộ (Hết quota)", "Gemini đã hết quota — tự động dùng chatbot NLU nội bộ");
      } else if ((reason === "timeout" || reason === "network_error" || reason === "api_error" || reason === "auth_error") && !reply.isSecurityBlock) {
        badge = "Chatbot NLU nội bộ (Dự phòng tự động)";
        badgeCls = "fallback";
      }

      appendMessage("bot", {
        ...reply,
        text: prefixNote ? `${prefixNote}${reply.text || ""}` : reply.text,
        badge,
        badgeCls,
      });
    } finally {
      if (typingRow && typingRow.parentNode) typingRow.parentNode.removeChild(typingRow);
      isAiSending = false;
      if (btn) btn.disabled = false;
      if (inp && document.getElementById("dktAiPanel")?.classList.contains("open")) inp.focus();
    }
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
    syncEngineStatusPill(false);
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
              <div class="ai-head-title">Trợ lý AI Dokkaebi <span class="ai-engine-pill" id="dktAiEnginePill">Hybrid AI</span></div>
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
          <input id="dktAiInput" type="text" placeholder="Hỏi AI (vd: xuất file lịch trình, chia sẻ qr...)" autocomplete="off" />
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
