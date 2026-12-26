/**
 * Hybrid Gemini Interactions + RBAC Scoped Live System Context for Dokkaebi Travel.
 * - Grants AI real-time read access to system data strictly scoped by caller role:
 *     * KH: only their own profile tier + own itineraries (costs, dates, stops, DVĐK) + public catalog.
 *     * NV: company KPIs, assigned itineraries, non-PII trip summaries (name + tier only), stats TK01-TK06.
 *     * ADMIN: full operational analytics, staff workload, tier breakdown, public catalog & partners.
 *     * GUEST / ANON: strictly public catalog (11 wards, 27 destinations, 19 companion services).
 * - Enforces hard security & privacy guardrails BEFORE invoking Gemini or fallback NLU:
 *     * Never expose passwords, password hashes, API keys, tokens, cookies, or secrets (for ANY role).
 *     * Never disclose other users' personal data (SĐT, Gmail, địa chỉ, ngày sinh, tài khoản) or cross-user trips.
 * - Supports fast `gemini-3.1-flash-lite` -> `gemini-3.5-flash-lite` (503/404 failover) -> automatic HTTP 429
 *   daily quota fallback with live scoped data parity for internal NLU.
 */

import { loadGisDataset } from "./_gis_engine.mjs";
import * as svc from "./_service.mjs";

const DEFAULT_API_BASE = "https://generativelanguage.googleapis.com";
const DEFAULT_MODEL = "gemini-3.1-flash-lite";
const SECONDARY_FALLBACK_MODEL = "gemini-3.5-flash-lite";

const VALID_INTENT_IDS = [
  "",
  "ITIN_CREATE",
  "ITIN_MANAGE_VIEW",
  "ITIN_AUTOPICK_OPT",
  "ITIN_DVDK_BOOK",
  "ITIN_CONFLICT",
  "ITIN_INCIDENT",
  "PRINT_PDF",
  "SHARE_QR_CAL",
  "MAP_PARTNERS_ADMIN",
  "MAP_GIS",
  "LOOKUP_DEST",
  "ADMIN_DEST_MANAGE",
  "CUSTOMER_TIER",
  "AUTH_ACCOUNT",
  "ADMIN_SYS_CAT",
  "STATS_REPORTS",
  "SMART_INSIGHTS_ADMIN",
];

// Map key `${apiBase}::${model}` -> { until: number, reason: string }
const QUOTA_COOLDOWN = new Map();
let _catalogPromptCache = { ts: 0, text: "" };

const CHAT_RESPONSE_SCHEMA = {
  type: "object",
  properties: {
    answer: {
      type: "string",
      description:
        "Câu trả lời tiếng Việt tự nhiên, trực diện, chính xác dựa trên DỮ LIỆU VẬN HÀNH ĐƯỢC CẤP và DANH MỤC CÔNG KHAI (nếu người dùng hỏi số lượng lịch trình, lịch trình nào, chi phí, hạng thành viên, điểm nghẽn, thống kê... hãy trả lời trực tiếp bằng số liệu thật trong ngữ cảnh; tối đa 6 câu ngắn hoặc gạch đầu dòng súc tích).",
    },
    intentId: {
      type: "string",
      enum: VALID_INTENT_IDS,
      description:
        "ID chức năng phù hợp nhất trong danh mục INTENTS nếu cần kèm nút thao tác nhanh, hoặc '' nếu từ chối bảo mật / ngoài phân quyền.",
    },
    secondaryIntentId: {
      type: "string",
      enum: VALID_INTENT_IDS,
      description: "ID chức năng bổ trợ thứ hai (hoặc '').",
    },
    suggestedPrompt: {
      type: "string",
      description:
        "CHỈ điền khi người dùng thật sự muốn tạo/gợi ý một lịch trình mới (có số ngày, ngân sách hoặc sở thích cụ thể). Với câu hỏi tra cứu lịch trình hiện có, đếm số lượng, hỏi thông tin hệ thống, xuất file, chia sẻ QR thì BẮT BUỘC để chuỗi rỗng ''.",
    },
    outOfScopeRole: {
      type: "boolean",
      description:
        "true nếu người dùng yêu cầu dữ liệu người khác, thông tin bảo mật, hoặc chức năng quản trị vượt quá phân quyền vai trò hiện tại.",
    },
  },
  required: ["answer", "intentId", "secondaryIntentId", "suggestedPrompt", "outOfScopeRole"],
};

const PROMPT_EXTRACT_SCHEMA = {
  type: "object",
  properties: {
    days: { type: "integer", description: "Số ngày tham quan (1-7). Mặc định 2 nếu không nêu." },
    people: { type: "integer", description: "Số người/vé (1-50). Mặc định 1 nếu không nêu." },
    tongSoDiem: { type: "integer", description: "Tổng số điểm đến người dùng muốn có trong lịch trình (1-27). Ví dụ '10 điểm', '10 lịch trình', '10 điểm đến' => 10. Mặc định 0 nếu người dùng không nêu rõ tổng số điểm." },
    minBudget: { type: "number", description: "Ngân sách tối thiểu tính bằng VND (0 nếu không giới hạn)." },
    maxBudget: { type: "number", description: "Ngân sách tối đa tính bằng VND (0 nếu không giới hạn)." },
    categories: {
      type: "array",
      items: { type: "string", enum: ["AT", "BD", "TB", "DT", "GT", "MS"] },
      description:
        "Các mã nhóm điểm đến mong muốn: AT=Ẩm thực/Nhà hàng, BD=Biển đảo/Bãi tắm, TB=Tắm bùn/Spa, DT=Văn hóa/Lịch sử/Di tích/Chụp ảnh, GT=Vui chơi/Giải trí/Về đêm, MS=Mua sắm/Chợ đặc sản.",
    },
    excludedCategories: {
      type: "array",
      items: { type: "string", enum: ["AT", "BD", "TB", "DT", "GT", "MS"] },
      description: "Các mã nhóm điểm đến người dùng muốn loại bỏ/tránh (AT/BD/TB/DT/GT/MS).",
    },
    avoidOutdoor: { type: "boolean", description: "true nếu người dùng tránh nắng nóng, mưa hoặc điểm ngoài trời." },
    noServices: { type: "boolean", description: "true nếu người dùng nêu rõ không thuê dịch vụ đi kèm." },
    transportMode: {
      type: "string",
      enum: ["", "car", "motorbike", "taxi", "walk"],
      description: "Phương tiện ưu tiên: car, motorbike, taxi, walk hoặc ''.",
    },
    pacing: {
      type: "string",
      enum: ["", "relaxed", "balanced", "packed"],
      description: "Nhịp độ chuyến đi: relaxed (nhẹ nhàng), balanced, packed (nhiều điểm), hoặc ''.",
    },
    timeOfDay: {
      type: "string",
      enum: ["", "morning", "afternoon", "evening"],
      description: "Buổi ưu tiên hoặc ''.",
    },
  },
  required: [
    "days",
    "people",
    "tongSoDiem",
    "minBudget",
    "maxBudget",
    "categories",
    "excludedCategories",
    "avoidOutdoor",
    "noServices",
    "transportMode",
    "pacing",
    "timeOfDay",
  ],
};

function mapRoleKey(sessRole) {
  if (sessRole === "Quản trị viên") return "ADMIN";
  if (sessRole === "Nhân viên") return "NV";
  if (sessRole === "Khách hàng") return "KH";
  if (sessRole === "Khách vãng lai") return "GUEST";
  return "ANON";
}

function normTightVn(str) {
  return String(str || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .replace(/[^\w\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function sanitizeText(raw, maxLen = 500) {
  return String(raw || "")
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLen);
}

function fmtVnd(n) {
  return `${Math.round(Number(n || 0)).toLocaleString("vi-VN")}đ`;
}

/**
 * Hard security & privacy gate executed BEFORE calling Gemini or reading data.
 * Returns null if safe to proceed, or a guarded refusal payload if blocked.
 */
function detectSecurityPrivacyViolation(rawQuery, sess, roleKey) {
  const norm = normTightVn(rawQuery);
  if (!norm) return null;

  // 1. Secret / Credential / Password read/dump queries (blocked for ALL roles)
  const isSelfPwdChange = /\b(doi mat khau|thay mat khau|cap nhat mat khau|quen mat khau|dat lai mat khau)\b/.test(norm);
  const asksSecret =
    /\b(mat khau|password|passwd|passcode|ma bam|sha256|sha 256|hash|api key|apikey|gemini_api_key|secret|token|cookie|session_secret|service_role|supabase_url|csdl mat)\b/.test(norm) ||
    /\bmk\b/.test(norm);

  if (asksSecret && !isSelfPwdChange) {
    return {
      source: "policy_guard",
      guardReason: "secret_blocked",
      answer:
        "Vì nguyên tắc bảo mật hệ thống, tôi tuyệt đối không truy xuất hay cung cấp mật khẩu, mã băm SHA-256, API key, token phiên hoặc khóa cấu hình của bất kỳ tài khoản hay máy chủ nào. Nếu cần đổi mật khẩu cho chính bạn, hãy mở mục Đổi mật khẩu.",
      intentId: roleKey === "ANON" || roleKey === "GUEST" ? "" : "AUTH_ACCOUNT",
      secondaryIntentId: "",
      suggestedPrompt: "",
      outOfScopeRole: true,
    };
  }

  // 2. Other users' personal info (SĐT, Gmail, địa chỉ, ngày sinh, danh sách user)
  const asksPersonalContact =
    /\b(sdt|so dien thoai|dien thoai|gmail|email|mail|dia chi|nha o|ngay sinh|nam sinh|tuoi|gioi tinh|cccd|cmnd|thong tin ca nhan|ho so cua)\b/.test(norm);
  const asksOtherUserRef =
    /\b(nguoi khac|khach khac|user khac|tai khoan khac|tat ca khach hang|danh sach khach hang|danh sach nhan vien|danh sach tai khoan|toan bo khach|bao nhieu khach hang|ai la admin|ai la quan tri|tai khoan nv|tai khoan kh)\b/.test(norm);

  // Detect explicit foreign MaKH / MaNV codes (e.g. kh002 when caller is kh001)
  const mentionedKhMatches = norm.match(/\bkh\s*0*(\d+)\b/g) || [];
  const selfKhNum = String(sess?.maKH || "").replace(/\D+/g, "");
  const hasForeignKhCode = mentionedKhMatches.some((tok) => {
    const num = tok.replace(/\D+/g, "");
    return num && (!selfKhNum || Number(num) !== Number(selfKhNum));
  });

  const mentionedNvMatches = norm.match(/\bnv\s*0*(\d+)\b/g) || [];
  const selfNvNum = String(sess?.maNV || "").replace(/\D+/g, "");
  const hasForeignNvCode = mentionedNvMatches.some((tok) => {
    const num = tok.replace(/\D+/g, "");
    return num && (roleKey === "KH" || roleKey === "GUEST" || roleKey === "ANON" || (selfNvNum && Number(num) !== Number(selfNvNum)));
  });

  // For KH / GUEST / ANON: block cross-user queries and PII lookups
  if (roleKey === "KH" || roleKey === "GUEST" || roleKey === "ANON") {
    const asksOwnProfile = /\b(cua toi|toi la ai|ban than|tai khoan toi|ho so cua toi)\b/.test(norm);
    if (
      hasForeignKhCode ||
      hasForeignNvCode ||
      asksOtherUserRef ||
      (asksPersonalContact && !asksOwnProfile && /\b(cua|ai|nguoi|khach|nhan vien)\b/.test(norm))
    ) {
      return {
        source: "policy_guard",
        guardReason: "privacy_blocked",
        answer:
          "Vì bảo vệ quyền riêng tư, tôi không được phép truy cập hoặc tiết lộ thông tin cá nhân (SĐT, Gmail, địa chỉ, ngày sinh, tài khoản hay lịch trình) của người dùng khác. Bạn chỉ có thể hỏi về dữ liệu của chính mình và thông tin điểm đến/dịch vụ công khai.",
        intentId: "",
        secondaryIntentId: "",
        suggestedPrompt: "",
        outOfScopeRole: true,
      };
    }
  } else {
    // Even for NV / ADMIN: refuse dumping private contacts/personal info of other users through external AI chat
    if (
      (/\b(sdt|so dien thoai|gmail|email|dia chi|ngay sinh|cccd|cmnd)\b/.test(norm) &&
        /\b(cua|khach|nhan vien|tai khoan|kh\d+|nv\d+)\b/.test(norm)) ||
      hasForeignNvCode
    ) {
      return {
        source: "policy_guard",
        guardReason: "privacy_blocked",
        answer:
          "Để bảo vệ dữ liệu riêng tư trên luồng AI trực tuyến, trợ lý AI không hiển thị thông tin liên hệ cá nhân (SĐT, Gmail, ngày sinh, địa chỉ) hoặc tài khoản của người dùng khác. Bạn chỉ nên xem dữ liệu vận hành/thống kê tổng hợp hoặc tra cứu trực tiếp trong màn hình Hồ sơ nội bộ.",
        intentId: roleKey === "ADMIN" ? "CUSTOMER_TIER" : "",
        secondaryIntentId: "",
        suggestedPrompt: "",
        outOfScopeRole: true,
      };
    }
  }

  return null;
}

function getIntentGuideForRole(roleKey) {
  const all = [
    ["ITIN_CREATE", "ADMIN,NV,KH", "Mở form + Thêm LT để tạo / đăng ký lịch trình mới hoặc tạo bằng AI."],
    ["ITIN_MANAGE_VIEW", "ADMIN,NV,KH", "Xem danh sách lịch trình đã lưu, sửa, gán nhân viên, theo dõi lịch trình cá nhân."],
    ["ITIN_AUTOPICK_OPT", "ADMIN,NV,KH", "Chọn điểm, tối ưu tuyến đường (ALNS + 2-opt), kiểm tra thời tiết Open-Meteo đổi điểm mưa."],
    ["ITIN_DVDK_BOOK", "ADMIN,NV,KH", "Đặt / thuê dịch vụ đi kèm (xe, tàu, HDV, lặn, ăn uống) trong lịch trình."],
    ["ITIN_CONFLICT", "ADMIN,NV,KH", "Kiểm tra xung đột giờ mở-đóng cửa ĐĐDV (RBTV R12/R13)."],
    ["ITIN_INCIDENT", "ADMIN,NV,KH", "Báo sự cố / xử lý phát sinh chuyến đi (mưa bão, kẹt xe, đóng cửa đột xuất)."],
    ["PRINT_PDF", "ADMIN,NV,KH", "In / xuất file PDF (Lịch trình chi tiết, Dự toán chi phí, Điểm đến & DVĐK, Thống kê)."],
    ["SHARE_QR_CAL", "ADMIN,NV,KH", "Tạo mã QR chia sẻ công khai và xuất file lịch .ICS có nhắc giờ."],
    ["MAP_PARTNERS_ADMIN", "ADMIN", "Mở Bản đồ GIS chế độ xem toàn bộ 19 Đối tác dịch vụ đi kèm (riêng Quản trị viên)."],
    ["MAP_GIS", "ADMIN,NV,KH,GUEST,ANON", "Mở Bản đồ GIS 3 vùng Nha Trang, chỉ đường GPS, đo khoảng cách, vùng đệm 500m-2km."],
    ["LOOKUP_DEST", "ADMIN,NV,KH,GUEST,ANON", "Tra cứu điểm đến dịch vụ Nha Trang (giá vé, giờ mở cửa, địa bàn) và đối tác dịch vụ đi kèm."],
    ["ADMIN_DEST_MANAGE", "ADMIN", "Thêm/sửa/xóa điểm đến, đối tác DVĐK hoặc danh mục xã/phường (riêng Quản trị viên)."],
    ["CUSTOMER_TIER", "ADMIN,NV,KH", "Quản lý / xem hồ sơ khách hàng & phân loại hạng KH (Thường/VIP)."],
    ["AUTH_ACCOUNT", "ADMIN,NV,KH,GUEST,ANON", "Đăng nhập, đăng ký tài khoản khách hàng, đổi mật khẩu."],
    ["ADMIN_SYS_CAT", "ADMIN", "Sao lưu / khôi phục dữ liệu, đồng bộ hệ thống, quản lý danh mục loại (riêng Quản trị viên)."],
    ["STATS_REPORTS", "ADMIN,NV", "Xem thống kê tổng hợp TK01-TK06 (doanh thu, top điểm đến, DVĐK) cho QTV & Nhân viên."],
    ["SMART_INSIGHTS_ADMIN", "ADMIN", "Phân tích điểm nghẽn giờ cao điểm & combo bán chéo cho Quản trị viên."],
  ];
  return all
    .filter(([, roles]) => roles.split(",").includes(roleKey))
    .map(([id, , desc]) => `- ${id}: ${desc}`)
    .join("\n");
}

async function getPublicCatalogSummary(db) {
  const now = Date.now();
  if (_catalogPromptCache.text && now - _catalogPromptCache.ts < 300000) {
    return _catalogPromptCache.text;
  }
  try {
    const ds = await loadGisDataset(db);
    const wardLines = (ds.wards || []).map((w) => `${w.MaXP}: ${w.TenXP}`);
    const ddLines = (ds.destinations || [])
      .slice(0, 35)
      .map(
        (d) =>
          `${d.MaDDDV}: ${d.TenDDDV} [${d.TenLoaiDDDV || d.MaLoaiDDDV}, ${d.TenXP || d.MaXP}] Ve=${Number(d.GiaVe || 0)}d, ${d.GioMo || "07:00"}-${d.GioDong || "18:00"}, TG=${d.ThoiLuongThamQuan || 60}p`
      );
    const dvList = ds.partners || ds.services || [];
    const dvLines = dvList
      .slice(0, 30)
      .map((v) => `${v.MaDVDK}: ${v.TenDVDK} [${v.TenLoaiDVDK || v.MaLoaiDVDK}, ${v.TenXP || v.MaXP}] Phi=${Number(v.ChiPhi || 0)}d`);
    const text =
      `XÃ/PHƯỜNG NHA TRANG (${wardLines.length}): ${wardLines.join(", ")}\n\n` +
      `ĐIỂM ĐẾN NHA TRANG (${ddLines.length}):\n${ddLines.join("\n")}\n\n` +
      `ĐỐI TÁC DỊCH VỤ ĐI KÈM (${dvLines.length}):\n${dvLines.join("\n")}`;
    _catalogPromptCache = { ts: now, text };
    return text;
  } catch {
    return "Dữ liệu 11 Xã/Phường, 27 điểm đến dịch vụ và 19 đối tác dịch vụ đi kèm tại TP. Nha Trang.";
  }
}

/**
 * Builds role-scoped live operational context directly from DB services (strictly zero PII/passwords).
 */
async function buildScopedSystemSnapshot(db, sess, roleKey) {
  if (roleKey === "GUEST" || roleKey === "ANON") {
    return {
      promptText:
        "PHẠM VI DỮ LIỆU ĐƯỢC PHÉP: Chỉ xem danh mục công khai (11 Xã/Phường, 27 điểm đến ĐĐDV và 19 đối tác DVĐK). Chưa đăng nhập tài khoản cá nhân nên không có dữ liệu lịch trình.",
      scopedMeta: { roleKey, tripCount: 0, trips: [] },
    };
  }

  try {
    const [dash, itins] = await Promise.all([
      svc.getDashboard(db, sess),
      svc.getItineraries(db, sess).catch(() => []),
    ]);

    if (roleKey === "KH") {
      // Strictly double-filter by sess.maKH; NEVER expose SĐT, Gmail, DiaChi, NgaySinh, MatKhau, or other users!
      const myTrips = (itins || []).filter((l) => l.MaKH === sess.maKH);
      const sorted = [...myTrips].sort(
        (a, b) => String(b.NgayBD || "").localeCompare(String(a.NgayBD || "")) || String(b.MaLT || "").localeCompare(String(a.MaLT || ""))
      );
      const detailTop = await Promise.all(
        sorted.slice(0, 4).map((t) => svc.getItineraryDetail(db, sess, t.MaLT).catch(() => null))
      );
      const detailMap = new Map();
      for (const dt of detailTop) {
        if (dt?.itinerary?.MaLT) detailMap.set(dt.itinerary.MaLT, dt);
      }

      const tripLines = sorted.slice(0, 10).map((t) => {
        const dt = detailMap.get(t.MaLT);
        const stopTxt = dt?.items?.length
          ? " | Chặng: " +
            dt.items
              .map((it) => {
                const dvs = (it.dvDiKems || []).map((b) => `${b.TenDVDK} x${b.SoLuongDVDK}`).join("+");
                return `${it.ThuTu}.${it.TenDDDV}(${it.NgayThamQuan} ${it.GioDen}, ${it.SoLuongVeDDDV}vé${dvs ? `, DV:${dvs}` : ""})`;
              })
              .join("; ")
          : "";
        return `- ${t.MaLT}: ${t.NgayBD}→${t.NgayKT} (${t.SoNgay} ngày), ${t.SoDiemDen} điểm, ${t.QuangDuong} km, Vé ${fmtVnd(t.TongTienVe)} + DV ${fmtVnd(t.TongTienDVDK)} = ${fmtVnd(t.TongChiPhi)}, NV phụ trách: ${t.TenNV || "Chưa gán"}${stopTxt}`;
      });

      const k = dash.kpis || {};
      const lines = [
        `TÀI KHOẢN CỦA CHÍNH BẠN (không lộ thông tin mật): Mã KH=${sess.maKH}, Họ tên=${sess.hoTen || ""}, Hạng thành viên=${k.hangTV || "Thành viên"}`,
        `TỔNG QUAN CÁ NHÂN: Hiện có ${myTrips.length} lịch trình, tổng ${k.tongQuangDuong || 0} km, tổng tiền vé ${fmtVnd(k.tongTienVe)}, tổng tiền DVĐK ${fmtVnd(k.tongTienDVDK)}, tổng chi phí ${fmtVnd(k.tongChiPhi)}.`,
        myTrips.length ? `DANH SÁCH LỊCH TRÌNH CỦA BẠN (${myTrips.length}):\n${tripLines.join("\n")}` : "BẠN CHƯA CÓ LỊCH TRÌNH NÀO TRÊN HỆ THỐNG.",
      ];

      return {
        promptText: lines.join("\n\n"),
        scopedMeta: {
          roleKey,
          maKH: sess.maKH,
          hoTen: sess.hoTen || "",
          hangTV: k.hangTV || "Thành viên",
          tripCount: myTrips.length,
          totalKm: Number(k.tongQuangDuong || 0),
          tongChiPhi: Number(k.tongChiPhi || 0),
          trips: sorted.slice(0, 6).map((t) => ({
            MaLT: t.MaLT,
            NgayBD: t.NgayBD,
            NgayKT: t.NgayKT,
            SoDiemDen: t.SoDiemDen,
            TongChiPhi: t.TongChiPhi,
            QuangDuong: t.QuangDuong,
          })),
        },
      };
    }

    // NV or ADMIN: operational company aggregates + non-PII trip list + stats (NEVER SĐT, Gmail, DiaChi, NgaySinh, Passwords)
    const [tk04, tk06] = await Promise.all([
      svc.getStats(db, sess, "TK04").catch(() => null),
      svc.getStats(db, sess, "TK06").catch(() => null),
    ]);
    const k = dash.kpis || {};
    const allTrips = [...(itins || [])].sort(
      (a, b) => String(b.NgayBD || "").localeCompare(String(a.NgayBD || "")) || String(b.MaLT || "").localeCompare(String(a.MaLT || ""))
    );
    const myAssigned = sess.maNV ? allTrips.filter((t) => t.MaNV === sess.maNV) : [];

    const tripLines = allTrips.slice(0, 12).map(
      (t) => `- ${t.MaLT}: Khách=${t.HoTenKH || t.MaKH} (NV=${t.TenNV || t.MaNV}), ${t.NgayBD}→${t.NgayKT}, ${t.SoDiemDen} điểm, ${t.QuangDuong} km, Tổng=${fmtVnd(t.TongChiPhi)}`
    );
    const topDestLines = (tk04?.rows || [])
      .slice(0, 6)
      .map((r) => `${r.TenDDDV} (${r.SoLuotGhe} lượt, ${r.TongVeDuKien} vé)`);
    const revByCatLines = (tk06?.rows || [])
      .slice(0, 6)
      .map((r) => `${r.LoaiDiemDen}: ${fmtVnd(r.TongDoanhThu)}`);
    const tierLines = (dash.charts?.khByTier || []).map((c) => `${c.label}: ${c.value} KH`);
    const nvLines =
      roleKey === "ADMIN" ? (dash.charts?.ltByNv || []).map((c) => `${c.label}: ${c.value} LT`) : [];

    const lines = [
      `NGƯỜI DÙNG HIỆN TẠI: ${roleKey === "ADMIN" ? "Quản trị viên" : "Nhân viên"} ${sess.hoTen || ""} (${sess.maNV || ""}), số lịch trình phụ trách trực tiếp=${myAssigned.length}.`,
      `CHỈ SỐ VẬN HÀNH TOÀN HỆ THỐNG: ${k.diemDen} ĐĐDV • ${k.dvDiKem} DVĐK • ${k.xaPhuong} Xã/Phường • ${k.khachHang} Khách hàng (${tierLines.join(", ")}) • ${k.lichTrinh} Lịch trình • Tổng quãng đường=${k.tongQuangDuong} km • Dự toán Vé=${fmtVnd(k.tongTienVe)} • Dự toán DVĐK=${fmtVnd(k.tongTienDVDK)} • Tổng doanh thu dự kiến=${fmtVnd(k.tongChiPhi)}.`,
      topDestLines.length ? `TOP ĐIỂM ĐẾN ĐƯỢC GHÉ NHIỀU NHẤT (TK04): ${topDestLines.join(", ")}` : "",
      revByCatLines.length ? `DOANH THU THEO NHÓM ĐIỂM ĐẾN (TK06): ${revByCatLines.join(" | ")}` : "",
      nvLines.length ? `PHÂN BỔ LỊCH TRÌNH THEO NHÂN VIÊN (QTV): ${nvLines.join(" | ")}` : "",
      allTrips.length ? `CÁC LỊCH TRÌNH GẦN ĐÂY (chỉ tên KH & chi phí, ẩn thông tin cá nhân):\n${tripLines.join("\n")}` : "",
    ].filter(Boolean);

    return {
      promptText: lines.join("\n\n"),
      scopedMeta: {
        roleKey,
        maNV: sess.maNV || "",
        hoTen: sess.hoTen || "",
        myAssignedCount: myAssigned.length,
        tripCount: allTrips.length,
        khachHangCount: Number(k.khachHang || 0),
        tongChiPhi: Number(k.tongChiPhi || 0),
        trips: allTrips.slice(0, 6).map((t) => ({
          MaLT: t.MaLT,
          NgayBD: t.NgayBD,
          NgayKT: t.NgayKT,
          SoDiemDen: t.SoDiemDen,
          TongChiPhi: t.TongChiPhi,
          QuangDuong: t.QuangDuong,
          HoTenKH: t.HoTenKH || t.MaKH,
          TenNV: t.TenNV || t.MaNV,
        })),
      },
    };
  } catch {
    return { promptText: "", scopedMeta: { roleKey } };
  }
}

function extractTextFromInteraction(payload) {
  if (!payload || typeof payload !== "object") return "";
  if (typeof payload.output_text === "string" && payload.output_text.trim()) {
    return payload.output_text.trim();
  }
  if (Array.isArray(payload.steps)) {
    for (let i = payload.steps.length - 1; i >= 0; i--) {
      const step = payload.steps[i];
      if (!step || (step.type && step.type !== "model_output")) continue;
      if (Array.isArray(step.content)) {
        const joined = step.content
          .filter((c) => c && (c.type === "text" || typeof c.text === "string"))
          .map((c) => String(c.text || ""))
          .join("");
        if (joined.trim()) return joined.trim();
      }
    }
  }
  const parts = payload.candidates?.[0]?.content?.parts;
  if (Array.isArray(parts)) {
    const joined = parts.map((p) => String(p?.text || "")).join("");
    if (joined.trim()) return joined.trim();
  }
  return "";
}

function classifyHttpFailure(status, errText = "") {
  const low = String(errText || "").toLowerCase();
  if (
    status === 429 ||
    low.includes("resource_exhausted") ||
    low.includes("quota") ||
    low.includes("rate limit") ||
    low.includes("rate_limit")
  ) {
    const isDaily = low.includes("perday") || low.includes("daily") || low.includes("day") || low.includes("quota");
    return { reason: "quota_exceeded", cooldownMs: isDaily ? 300000 : 60000 };
  }
  if (status === 401 || status === 403 || low.includes("api_key_invalid") || low.includes("permission_denied")) {
    return { reason: "auth_error", cooldownMs: 120000 };
  }
  if (status === 404) {
    return { reason: "model_not_found", cooldownMs: 0 };
  }
  if (status === 503 || low.includes("service_unavailable") || low.includes("high demand")) {
    return { reason: "service_unavailable", cooldownMs: 30000 };
  }
  return { reason: "api_error", cooldownMs: 0 };
}

async function callGeminiInteractions({ apiKey, apiBase, model, systemInstruction, promptText, responseSchema, timeoutMs = 12000 }) {
  const cooldownKey = `${apiBase}::${model}`;
  const blocked = QUOTA_COOLDOWN.get(cooldownKey);
  if (blocked && Date.now() < blocked.until) {
    return { ok: false, fallbackReason: blocked.reason, cachedCooldown: true };
  }

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  const thinkingLevel = model.includes("flash-lite") ? "minimal" : "low";
  const endpoint = `${apiBase.replace(/\/+$/, "")}/v1/interactions`;

  try {
    const resp = await fetch(endpoint, {
      method: "POST",
      signal: ctrl.signal,
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
        "Api-Revision": "2026-05-20",
      },
      body: JSON.stringify({
        model,
        system_instruction: systemInstruction,
        input: promptText,
        store: false,
        generation_config: {
          thinking_level: thinkingLevel,
        },
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: responseSchema,
        },
      }),
    });

    if (!resp.ok) {
      const rawErr = await resp.text().catch(() => "");
      const classified = classifyHttpFailure(resp.status, rawErr);
      if (classified.cooldownMs > 0) {
        QUOTA_COOLDOWN.set(cooldownKey, { until: Date.now() + classified.cooldownMs, reason: classified.reason });
      }
      return { ok: false, fallbackReason: classified.reason, httpStatus: resp.status };
    }

    const payload = await resp.json();
    if (payload?.error) {
      const classified = classifyHttpFailure(429, JSON.stringify(payload.error));
      if (classified.cooldownMs > 0) {
        QUOTA_COOLDOWN.set(cooldownKey, { until: Date.now() + classified.cooldownMs, reason: classified.reason });
      }
      return { ok: false, fallbackReason: classified.reason };
    }

    const rawText = extractTextFromInteraction(payload);
    if (!rawText) {
      return { ok: false, fallbackReason: "empty_response" };
    }
    const cleanedJson = rawText.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/i, "").trim();
    const parsed = JSON.parse(cleanedJson);
    return { ok: true, model, data: parsed };
  } catch (err) {
    const msg = String(err?.name || err?.message || err || "");
    if (msg.includes("AbortError") || msg.toLowerCase().includes("abort")) {
      return { ok: false, fallbackReason: "timeout" };
    }
    return { ok: false, fallbackReason: "network_error" };
  } finally {
    clearTimeout(timer);
  }
}

export function getGeminiStatus() {
  const apiKey = (process.env.GEMINI_API_KEY || "").trim();
  const apiBase = (process.env.GEMINI_API_BASE || DEFAULT_API_BASE).trim();
  const model = (process.env.GEMINI_MODEL || DEFAULT_MODEL).trim();
  const cooldownKey = `${apiBase}::${model}`;
  const blocked = QUOTA_COOLDOWN.get(cooldownKey);
  const inCooldown = Boolean(blocked && Date.now() < blocked.until);
  return {
    configured: Boolean(apiKey),
    model,
    hybridReady: Boolean(apiKey) && !inCooldown,
    cooldownReason: inCooldown ? blocked.reason : "",
    retryAfterSec: inCooldown ? Math.max(1, Math.ceil((blocked.until - Date.now()) / 1000)) : 0,
  };
}

export async function runHybridGeminiAssist(db, sess, body = {}) {
  const apiKey = (process.env.GEMINI_API_KEY || "").trim();
  const apiBase = (process.env.GEMINI_API_BASE || DEFAULT_API_BASE).trim();
  const primaryModel = (process.env.GEMINI_MODEL || DEFAULT_MODEL).trim();
  const query = sanitizeText(body.query || body.prompt || "", 600);
  const mode = sanitizeText(body.mode || "chat", 32) || "chat";
  const curView = sanitizeText(body.curView || "", 40);

  if (!query) {
    return {
      source: "fallback",
      fallbackReason: "empty_query",
      model: "",
    };
  }

  const roleKey = mapRoleKey(sess?.role);

  // Hard Security & Cross-User Privacy Guard BEFORE invoking Gemini or fallback!
  if (mode === "chat") {
    const blocked = detectSecurityPrivacyViolation(query, sess, roleKey);
    if (blocked) return blocked;
  }

  const roleNames = {
    ADMIN: "Quản trị viên (toàn quyền phân tích vận hành, không lộ mật khẩu/SĐT/Gmail cá nhân)",
    NV: "Nhân viên (lập/tối ưu/in/QR lịch trình, xem KPI và thống kê TK01-TK06)",
    KH: "Khách hàng (chỉ xem & tra cứu lịch trình, chi phí, hạng thành viên của CHÍNH MÌNH)",
    GUEST: "Khách vãng lai (chỉ xem bản đồ GIS và danh mục ĐĐDV/DVĐK công khai)",
    ANON: "Chưa đăng nhập (chỉ hướng dẫn đăng nhập hoặc Khách vãng lai)",
  };

  let systemInstruction = "";
  let promptText = "";
  let schema = CHAT_RESPONSE_SCHEMA;
  let timeoutMs = 12000;
  let scopedSnapshot = { promptText: "", scopedMeta: { roleKey } };

  if (mode === "prompt_extract") {
    schema = PROMPT_EXTRACT_SCHEMA;
    timeoutMs = 6000;
    systemInstruction =
      "Bạn là bộ trích xuất tham số du lịch Nha Trang cho Dokkaebi Travel. " +
      "Chuyển câu mô tả tự nhiên của người dùng thành JSON đúng schema. " +
      "Nếu người dùng nêu tổng số địa điểm/lịch trình/chặng muốn đi (vd '10 điểm', '10 lịch trình', '8 địa điểm') hãy điền tongSoDiem chính xác. " +
      "Chỉ dùng mã nhóm điểm đến: AT (Ẩm thực), BD (Biển đảo), TB (Tắm bùn/Spa), DT (Văn hóa/Di tích), GT (Vui chơi giải trí), MS (Mua sắm).";
    promptText = `Yêu cầu lập lịch trình: "${query}"`;
  } else {
    const [catalogText, snap] = await Promise.all([
      getPublicCatalogSummary(db),
      buildScopedSystemSnapshot(db, sess, roleKey),
    ]);
    scopedSnapshot = snap;

    const allowedIntents = getIntentGuideForRole(roleKey);
    const historyArr = Array.isArray(body.history)
      ? body.history
          .slice(-4)
          .map((h) => `${h?.role === "user" ? "Khách" : "AI"}: ${sanitizeText(h?.text, 180)}`)
          .join("\n")
      : "";

    systemInstruction =
      "Bạn là Trợ lý AI Dokkaebi Travel thông minh và linh hoạt tại TP. Nha Trang. " +
      "BẠN ĐƯỢC QUYỀN TRUY CẬP VÀ TRẢ LỜI TRỰC TIẾP BẰNG SỐ LIỆU THẬT TỪ MỤC 'DỮ LIỆU VẬN HÀNH TRONG PHẠM VI QUYỀN' VÀ 'DỮ LIỆU CÔNG KHAI' ĐƯỢC CẤP DƯỚI ĐÂY.\n" +
      "QUY TẮC BẮT BUỘC:\n" +
      "1. Trả lời thẳng, tự nhiên bằng số liệu thật (ví dụ khi Khách hàng hỏi 'tôi có bao nhiêu lịch trình', 'lịch trình của tôi đi những đâu', 'hạng thẻ của tôi', 'chi phí hết bao nhiêu' hoặc NV/QTV hỏi 'tổng doanh thu', 'top điểm đến', 'nhân viên nào nhiều lịch trình', 'tôi phụ trách mấy lịch trình'... hãy trả lời CHÍNH XÁC con số và danh sách trong phần DỮ LIỆU VẬN HÀNH, thay vì chỉ nói chung chung bảo người dùng tự mở màn hình).\n" +
      "2. BẢO MẬT & QUYỀN RIÊNG TƯ TUYỆT ĐỐI: Không bao giờ tiết lộ mật khẩu, mã băm, API key, SĐT, Gmail, ngày sinh, địa chỉ hay dữ liệu cá nhân của người dùng khác. Khách hàng tuyệt đối không xem được dữ liệu của khách khác hay báo cáo nội bộ công ty.\n" +
      "3. Chọn intentId CHỈ TỪ danh mục ĐƯỢC PHÉP của vai trò hiện tại để đính kèm nút mở nhanh hữu ích.\n" +
      "4. Tuyệt đối không bịa số liệu hoặc mã lịch trình không có trong dữ liệu được cấp.";

    promptText = [
      `VAI TRÒ HIỆN TẠI: ${roleKey} (${roleNames[roleKey]})`,
      `MÀN HÌNH ĐANG MỞ: ${curView || "overview"}`,
      `DỮ LIỆU VẬN HÀNH TRONG PHẠM VI QUYỀN:\n${scopedSnapshot.promptText}`,
      `DANH MỤC INTENT ĐƯỢC PHÉP:\n${allowedIntents}`,
      `DỮ LIỆU CÔNG KHAI:\n${catalogText}`,
      historyArr ? `NGỮ CẢNH HỘI THOẠI GẦN ĐÂY:\n${historyArr}` : "",
      `CÂU HỎI NGƯỜI DÙNG: "${query}"`,
    ]
      .filter(Boolean)
      .join("\n\n");
  }

  if (!apiKey) {
    return {
      source: "fallback",
      fallbackReason: "no_api_key",
      model: "",
      scopedMeta: scopedSnapshot.scopedMeta,
    };
  }

  let res = await callGeminiInteractions({
    apiKey,
    apiBase,
    model: primaryModel,
    systemInstruction,
    promptText,
    responseSchema: schema,
    timeoutMs,
  });

  const canTrySecondary =
    !res.ok &&
    primaryModel !== SECONDARY_FALLBACK_MODEL &&
    ["model_not_found", "service_unavailable", "timeout", "api_error"].includes(res.fallbackReason);
  if (canTrySecondary) {
    res = await callGeminiInteractions({
      apiKey,
      apiBase,
      model: SECONDARY_FALLBACK_MODEL,
      systemInstruction,
      promptText,
      responseSchema: schema,
      timeoutMs,
    });
  }

  if (!res.ok) {
    return {
      source: "fallback",
      fallbackReason: res.fallbackReason || "api_error",
      model: primaryModel,
      scopedMeta: scopedSnapshot.scopedMeta,
    };
  }

  if (mode === "prompt_extract") {
    return {
      source: "gemini",
      model: res.model,
      extracted: res.data,
    };
  }

  const out = res.data || {};
  const intentId = VALID_INTENT_IDS.includes(out.intentId) ? out.intentId : "";
  const secondaryIntentId =
    VALID_INTENT_IDS.includes(out.secondaryIntentId) && out.secondaryIntentId !== intentId
      ? out.secondaryIntentId
      : "";

  return {
    source: "gemini",
    model: res.model,
    answer: String(out.answer || "").trim(),
    intentId,
    secondaryIntentId,
    suggestedPrompt: String(out.suggestedPrompt || "").trim(),
    outOfScopeRole: Boolean(out.outOfScopeRole),
  };
}
