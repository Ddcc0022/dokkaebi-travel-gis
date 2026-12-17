/**
 * Hybrid Gemini Interactions helper for Dokkaebi Travel.
 * - Calls Google AI Interactions API (`POST /v1/interactions`) with `gemini-4-hydrogen`
 *   (Free Tier & Paid Tier supported, low latency via `thinking_level: "low"`).
 * - Sends ONLY non-PII domain context (role label, active screen, sanitized query,
 *   public 27 destinations + 19 companion services catalog, and RBAC intent catalog).
 * - Automatically falls back on missing API key, daily/minute quota exhaustion (`429` /
 *   `RESOURCE_EXHAUSTED`), auth denial, timeout, or network errors so callers seamlessly
 *   switch to the 4-stage internal NLU engine.
 */

import { loadGisDataset } from "./_gis_engine.mjs";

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
// Public catalog prompt text cache keyed by DB signature
let _catalogPromptCache = { ts: 0, text: "" };

const CHAT_RESPONSE_SCHEMA = {
  type: "object",
  properties: {
    answer: {
      type: "string",
      description: "Câu trả lời tiếng Việt ngắn gọn, tự nhiên, chính xác dựa trên dữ liệu thực tế của Dokkaebi Travel (tối đa 5 câu ngắn hoặc gạch đầu dòng súc tích).",
    },
    intentId: {
      type: "string",
      enum: VALID_INTENT_IDS,
      description: "ID chức năng phù hợp nhất trong danh mục INTENTS nếu người dùng muốn mở/thực hiện tính năng đó, hoặc chuỗi rỗng '' nếu chỉ hỏi kiến thức du lịch / ngoài phân quyền.",
    },
    secondaryIntentId: {
      type: "string",
      enum: VALID_INTENT_IDS,
      description: "ID chức năng bổ trợ thứ hai (hoặc '').",
    },
    suggestedPrompt: {
      type: "string",
      description: "CHỈ điền khi người dùng thật sự yêu cầu gợi ý/lập lịch trình chuyến đi cụ thể (có số ngày, kinh phí hoặc sở thích điểm đến), tóm tắt ngắn dạng prompt (ví dụ: '2 ngày, kinh phí 2 triệu, ẩm thực, biển đảo'). Với câu hỏi hướng dẫn tính năng/xuất file/chia sẻ/QR thì BẮT BUỘC để chuỗi rỗng ''.",
    },
    outOfScopeRole: {
      type: "boolean",
      description: "true nếu người dùng yêu cầu tính năng quản trị/nghiệp vụ vượt quá phân quyền vai trò hiện tại của họ.",
    },
  },
  required: ["answer", "intentId", "secondaryIntentId", "suggestedPrompt", "outOfScopeRole"],
};

const PROMPT_EXTRACT_SCHEMA = {
  type: "object",
  properties: {
    days: { type: "integer", description: "Số ngày tham quan (1-7). Mặc định 2 nếu không nêu." },
    people: { type: "integer", description: "Số người/vé (1-50). Mặc định 1 nếu không nêu." },
    minBudget: { type: "number", description: "Ngân sách tối thiểu tính bằng VND (0 nếu không giới hạn)." },
    maxBudget: { type: "number", description: "Ngân sách tối đa tính bằng VND (0 nếu không giới hạn)." },
    categories: {
      type: "array",
      items: { type: "string", enum: ["AT", "BD", "TB", "DT", "GT", "MS"] },
      description: "Các mã nhóm điểm đến mong muốn: AT=Ẩm thực/Nhà hàng, BD=Biển đảo/Bãi tắm, TB=Tắm bùn/Spa, DT=Văn hóa/Lịch sử/Di tích/Chụp ảnh, GT=Vui chơi/Giải trí/Về đêm, MS=Mua sắm/Chợ đặc sản.",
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

function sanitizeText(raw, maxLen = 500) {
  return String(raw || "")
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLen);
}

async function getPublicCatalogSummary(db) {
  const now = Date.now();
  if (_catalogPromptCache.text && now - _catalogPromptCache.ts < 300000) {
    return _catalogPromptCache.text;
  }
  try {
    const ds = await loadGisDataset(db);
    const ddLines = (ds.destinations || [])
      .slice(0, 35)
      .map((d) => `${d.MaDDDV}: ${d.TenDDDV} [${d.TenLoai || d.MaLoaiDDDV}, ${d.TenXP || d.MaXP}] Ve=${Number(d.GiaVe || 0)}d, ${d.GioMo || "07:00"}-${d.GioDong || "18:00"}`);
    const dvLines = (ds.services || [])
      .slice(0, 30)
      .map((v) => `${v.MaDVDK}: ${v.TenDVDK} [${v.TenLoai || v.MaLoaiDVDK}, ${v.TenXP || v.MaXP}] Phi=${Number(v.ChiPhi || 0)}d`);
    const text = `ĐIỂM ĐẾN NHA TRANG (${ddLines.length}):\n${ddLines.join("\n")}\n\nDỊCH VỤ ĐI KÈM (${dvLines.length}):\n${dvLines.join("\n")}`;
    _catalogPromptCache = { ts: now, text };
    return text;
  } catch {
    return "Dữ liệu 27 điểm đến dịch vụ và 19 đối tác dịch vụ đi kèm tại TP. Nha Trang.";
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
  // Defensive fallback if an upstream gateway returns standard generateContent shape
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
  if (!apiKey) {
    return {
      source: "fallback",
      fallbackReason: "no_api_key",
      model: "",
    };
  }

  const roleKey = mapRoleKey(sess?.role);
  const roleNames = {
    ADMIN: "Quản trị viên (toàn quyền hệ thống)",
    NV: "Nhân viên (lập/tối ưu/in/QR lịch trình, quản lý khách hàng, thống kê TK01-TK06)",
    KH: "Khách hàng (tạo/xem lịch trình cá nhân, đặt DVĐK, in PDF, chia sẻ QR, tra cứu ĐĐDV/GIS)",
    GUEST: "Khách vãng lai (xem bản đồ GIS, tra cứu ĐĐDV/DVĐK, đăng nhập/đăng ký)",
    ANON: "Chưa đăng nhập (cần đăng nhập hoặc dùng Khách vãng lai)",
  };

  let systemInstruction = "";
  let promptText = "";
  let schema = CHAT_RESPONSE_SCHEMA;
  let timeoutMs = 12000;

  if (mode === "prompt_extract") {
    schema = PROMPT_EXTRACT_SCHEMA;
    timeoutMs = 6000;
    systemInstruction =
      "Bạn là bộ trích xuất tham số du lịch Nha Trang cho Dokkaebi Travel. " +
      "Chuyển câu mô tả tự nhiên của người dùng thành JSON đúng schema. " +
      "Chỉ dùng mã nhóm điểm đến: AT (Ẩm thực), BD (Biển đảo), TB (Tắm bùn/Spa), DT (Văn hóa/Di tích), GT (Vui chơi giải trí), MS (Mua sắm).";
    promptText = `Yêu cầu lập lịch trình: "${query}"`;
  } else {
    const catalogText = await getPublicCatalogSummary(db);
    const allowedIntents = getIntentGuideForRole(roleKey);
    const historyArr = Array.isArray(body.history)
      ? body.history
          .slice(-4)
          .map((h) => `${h?.role === "user" ? "Khách" : "AI"}: ${sanitizeText(h?.text, 180)}`)
          .join("\n")
      : "";

    systemInstruction =
      "Bạn là Trợ lý AI Dokkaebi Travel chuyên về du lịch TP. Nha Trang và hướng dẫn sử dụng phần mềm Dokkaebi Travel. " +
      "QUY TẮC BẮT BUỘC:\n" +
      "1. Trả lời bằng tiếng Việt rõ ràng, thân thiện, đúng sự thật theo DANH MỤC CÔNG KHAI được cung cấp (tuyệt đối không bịa giá vé, giờ mở cửa, hay thông tin cá nhân).\n" +
      "2. Tôn trọng PHÂN QUYỀN VAI TRÒ: không hướng dẫn hoặc gắn intentId của chức năng Quản trị viên (sao lưu CSDL, xóa ĐĐDV, quản lý hệ thống, xem toàn bộ đối tác QTV, điểm nghẽn QTV) cho Khách hàng/Khách vãng lai. Nếu họ hỏi tính năng vượt quyền, đặt outOfScopeRole=true và intentId=''.\n" +
      "3. Chọn intentId CHỈ TỪ danh mục ĐƯỢC PHÉP của vai trò hiện tại để giao diện mở đúng nút thao tác.\n" +
      "4. Nếu người dùng hỏi kinh nghiệm/gợi ý đi chơi Nha Trang theo thời tiết, sở thích, ngân sách, món ăn, hãy tư vấn thông minh từ 27 điểm đến & 19 DVĐK, đồng thời điền suggestedPrompt ngắn gọn để họ bấm tạo nháp lịch trình nếu phù hợp.";

    promptText = [
      `VAI TRÒ HIỆN TẠI: ${roleKey} (${roleNames[roleKey]})`,
      `MÀN HÌNH ĐANG MỞ: ${curView || "overview"}`,
      `DANH MỤC INTENT ĐƯỢC PHÉP:\n${allowedIntents}`,
      `DỮ LIỆU CÔNG KHAI:\n${catalogText}`,
      historyArr ? `NGỮ CẢNH HỘI THOẠI GẦN ĐÂY:\n${historyArr}` : "",
      `CÂU HỎI NGƯỜI DÙNG: "${query}"`,
    ]
      .filter(Boolean)
      .join("\n\n");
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

  // If primary model is missing or temporarily overloaded (503 / timeout / api_error), try secondary Flash-Lite once
  // Note: On quota_exceeded (HTTP 429 / RESOURCE_EXHAUSTED) or auth_error, immediately switch to internal NLU fallback.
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
