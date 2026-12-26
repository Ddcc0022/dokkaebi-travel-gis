/* ============================================================================
 * DOKKAEBI TRAVEL — SMART AI, ALNS CLIENT PARITY, WEATHER, QR (ISO 18004) & ICS
 * ============================================================================ */
(function () {
  "use strict";

  function normVnText(str) {
    return String(str || "")
      .replace(/(\d)\s*,\s*(\d)/g, "$1.$2") // preserve decimals like "1,5 triệu" -> "1.5 triệu"
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/đ/g, "d")
      .replace(/Đ/g, "D")
      .toLowerCase()
      .replace(/[^\w\s./-]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function expandMoneyToken(numStr, unitStr, tailFrac = "") {
    const base = parseFloat(String(numStr || "0").replace(",", ".")) || 0;
    const u = String(unitStr || "").toLowerCase();
    if (/^tr/.test(u)) {
      const frac = tailFrac ? parseFloat(`0.${tailFrac}`) : 0;
      return Math.round((base + frac) * 1000000);
    }
    if (/^(k|nghin|ngan)/.test(u)) return Math.round(base * 1000);
    if (base >= 100000) return Math.round(base);
    return Math.round(base * 1000000);
  }

  // Character 3-Gram Cosine Similarity for fuzzy Vietnamese destination/category matching
  function charNgrams(str, n = 3) {
    const padded = ` ${normVnText(str)} `;
    const map = new Map();
    for (let i = 0; i <= padded.length - n; i++) {
      const g = padded.slice(i, i + n);
      map.set(g, (map.get(g) || 0) + 1);
    }
    return map;
  }

  function cosineSim(aStr, bStr) {
    const a = charNgrams(aStr);
    const b = charNgrams(bStr);
    let dot = 0;
    let na = 0;
    let nb = 0;
    for (const v of a.values()) na += v * v;
    for (const v of b.values()) nb += v * v;
    for (const [k, v] of a.entries()) {
      if (b.has(k)) dot += v * b.get(k);
    }
    return na && nb ? dot / Math.sqrt(na * nb) : 0;
  }

  // ============================================================================
  // 1. VIETNAMESE NLP SLOT-FILLING -> PROMPT-TO-ITINERARY COMPILER
  // ============================================================================
  function parseItineraryPrompt(rawPrompt, lookupsArg = {}) {
    const lookups = lookupsArg || {};
    let norm = normVnText(rawPrompt)
      .replace(/\bnua trieu\b/g, "0.5 trieu")
      .replace(/\b(\d+(?:\.\d+)?)\s*trieu\s*ruoi\b/g, (_, n) => `${parseFloat(n) + 0.5} trieu`)
      .replace(/\b(\d+)\s*ngay\s*ruoi\b/g, (_, n) => `${parseInt(n, 10) + 1} ngay`)
      .replace(/\b(\d+)\s*tr\s*(\d+)\b/g, "$1.$2 trieu");

    const pad2 = (n) => String(n).padStart(2, "0");
    const toIso = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
    const tomorrow = new Date(Date.now() + 86400000);

    // 1. Dates & duration ("2 ngay 1 dem", "3n2d", "cuoi tuan", "tu 20/12 den 22/12", "nua ngay", "buoi chieu")
    let days = 2;
    let hasExplicitDays = false;
    let timeOfDay = "all"; // "all" | "morning" | "afternoon" | "evening"
    let startD = new Date(tomorrow.getTime());
    const mDateRange = norm.match(/(?:tu\s*)?(\d{1,2})[/-](\d{1,2})(?:[/-](\d{4}))?\s*(?:den|toi|-)\s*(\d{1,2})[/-](\d{1,2})(?:[/-](\d{4}))?/);
    const mDays = norm.match(/(\d+)\s*(?:ngay|n(?=\s*\d*\s*(?:dem|d\b))|n\b|hom)/);
    if (mDateRange) {
      const yr = parseInt(mDateRange[3] || mDateRange[6] || String(tomorrow.getFullYear()), 10);
      const sd = new Date(yr, parseInt(mDateRange[2], 10) - 1, parseInt(mDateRange[1], 10));
      const ed = new Date(yr, parseInt(mDateRange[5], 10) - 1, parseInt(mDateRange[4], 10));
      if (!Number.isNaN(sd.getTime()) && !Number.isNaN(ed.getTime()) && ed >= sd) {
        startD = sd;
        days = Math.max(1, Math.min(7, Math.round((ed - sd) / 86400000) + 1));
        hasExplicitDays = true;
      }
    } else if (mDays) {
      days = Math.max(1, Math.min(7, parseInt(mDays[1], 10) || 2));
      hasExplicitDays = true;
    } else if (/\bnua ngay\b|\b1 buoi\b/.test(norm)) {
      days = 1;
      hasExplicitDays = true;
    } else if (/\bcuoi tuan\b/.test(norm)) {
      days = 2;
      hasExplicitDays = true;
      const dow = tomorrow.getDay();
      const deltaSat = (6 - dow + 7) % 7;
      startD = new Date(tomorrow.getTime() + deltaSat * 86400000);
    } else if (/\bhom nay\b/.test(norm)) {
      startD = new Date();
      days = 1;
      hasExplicitDays = true;
    } else if (/\bngay mai\b/.test(norm)) {
      days = 1;
      hasExplicitDays = true;
    }

    if (/\bbuoi sang\b|\bsang som\b/.test(norm)) timeOfDay = "morning";
    else if (/\bbuoi chieu\b|\bhoang hon\b/.test(norm)) timeOfDay = "afternoon";
    else if (/\bbuoi toi\b|\bdi dem\b|\bve dem\b/.test(norm)) {
      timeOfDay = "evening";
      if (!mDays && !mDateRange) days = 1;
    }

    // 2. Traveler count & Group Persona ("2 nguoi", "cap doi", "gia dinh co tre em", "nhom ban")
    let people = 1;
    let persona = "standard";
    const mPpl = norm.match(/(\d+)\s*(?:nguoi|khach|ve|ban|thanh vien|anh em|nguoi lon)/);
    if (mPpl) people = Math.max(1, Math.min(30, parseInt(mPpl[1], 10) || 1));
    if (/\bcap doi\b|\bvo chong\b|\bhen ho\b|\btrang mat\b|\bnguoi yeu\b|\bhai nguoi\b/.test(norm)) {
      persona = "couple";
      if (!mPpl) people = 2;
    } else if (/\bgia dinh\b|\btre em\b|\bcon nho\b|\bnguoi lon tuoi\b|\bong ba\b|\bbo me\b/.test(norm)) {
      persona = "family";
      if (!mPpl) people = 4;
    } else if (/\bnhom\b|\bteam\b|\bcong ty\b|\bsinh vien\b/.test(norm)) {
      persona = "group";
      if (!mPpl) people = 4;
    } else if (/\bmot minh\b|\bsolo\b/.test(norm)) {
      persona = "solo";
      if (!mPpl) people = 1;
    }

    // 3. Budget range / target / ceiling parsing ("tu 1.5 trieu den 2 trieu", "tam 2 trieu do lai", "800k")
    let minBudget = 0;
    let maxBudget = 0;
    let budgetMode = "flexible"; // "range" | "ceiling" | "approx" | "cheap" | "flexible"
    const mRange = norm.match(/(?:tu\s+)?(\d+(?:\.\d+)?)\s*(tr(?:ieu)?|k|nghin|ngan)?\s*(?:den|toi|-)\s*(\d+(?:\.\d+)?)\s*(tr(?:ieu)?|k|nghin|ngan|d|vnd|dong)/);
    if (mRange) {
      const unit2 = mRange[4];
      const unit1 = mRange[2] || (/^tr/.test(unit2) ? "trieu" : unit2);
      const a = expandMoneyToken(mRange[1], unit1);
      const b = expandMoneyToken(mRange[3], unit2);
      minBudget = Math.min(a, b);
      maxBudget = Math.max(a, b);
      budgetMode = "range";
    } else {
      const moneyRe = /(\d+(?:\.\d+)?)\s*(tr(?:ieu)?|k|nghin|ngan)\b|\b(\d{6,9})\s*(?:d|vnd|dong)?\b/g;
      const hits = [];
      let m;
      while ((m = moneyRe.exec(norm)) !== null) {
        hits.push(m[1] ? expandMoneyToken(m[1], m[2]) : parseInt(m[3], 10));
      }
      if (hits.length) {
        maxBudget = Math.max(...hits);
        if (/\b(duoi|toi da|do lai|khong qua|tro xuong)\b/.test(norm)) {
          budgetMode = "ceiling";
        } else {
          minBudget = Math.round(maxBudget * 0.65);
          budgetMode = "approx";
        }
      } else if (/\b(tiet kiem|gia re|sinh vien|binh dan|it tien|mien phi)\b/.test(norm)) {
        maxBudget = 400000 * people;
        budgetMode = "cheap";
      }
    }

    // 4. Transport mode, Pacing & Explicit total/day stop counts ("10 điểm", "10 lịch trình", "5 điểm/ngày")
    let transportMode = persona === "solo" ? "motorbike" : "car";
    if (/\bxe may\b|\bmo to\b|\btay ga\b|\bphuot\b/.test(norm)) transportMode = "motorbike";
    else if (/\btaxi\b|\bgrab\b|\bxe om\b/.test(norm)) transportMode = "taxi";
    else if (/\bdi bo\b|\bdao bo\b|\bbo hanh\b/.test(norm)) transportMode = "walk";

    let pacing = persona === "family" ? "relaxed" : "balanced";
    if (/\bthu gian\b|\bthong tha\b|\bnghi duong\b|\bcham\b|\bnhe nhang\b|\bchua lanh\b/.test(norm)) pacing = "relaxed";
    else if (/\bnhieu\b|\bday\b|\bkham pha\b|\bhet\b|\bnhanh\b|\bcheckin het\b/.test(norm)) pacing = "intensive";

    // Parse explicit per-day count first ("5 điểm mỗi ngày", "4 điểm/ngày", "3 điểm 1 ngày")
    let soDiemNgay = /\bnua ngay\b|\b1 buoi\b/.test(norm) || timeOfDay === "evening"
      ? 2
      : (pacing === "relaxed" ? 2 : pacing === "intensive" ? 4 : 3);
    let tongSoDiem = 0;
    const mPerDay = norm.match(/(\d+)\s*(?:diem|cho|noi|dia diem|diem den|lich trinh)\s*(?:moi ngay|tren ngay|\/\s*ngay|1 ngay|mot ngay)/);
    const mTotal = norm.match(/(?:tong\s*(?:cong\s*)?|co\s*|them\s*|chon\s*|lay\s*|can\s*)?(\d{1,2})\s*(?:diem den dich vu|diem tham quan|diem du lich|diem dich vu|diem den|diem|cho|noi|lich trinh|chang|dia diem|dddv)(?![\w]|\s*(?:ngay|nguoi|ve|gio|trieu|tr|k|nghin|phut|dem)\b)/);
    if (mPerDay) {
      const v = parseInt(mPerDay[1], 10);
      if (v >= 1 && v <= 12) {
        soDiemNgay = v;
        tongSoDiem = Math.min(27, v * days);
      }
    } else if (mTotal) {
      const tv = parseInt(mTotal[1], 10);
      if (tv >= 1 && tv <= 27) {
        tongSoDiem = tv;
        soDiemNgay = Math.max(1, Math.ceil(tv / days));
      }
    }

    // 5. Positive desires, Negative exclusions, Specific places & Companion Services
    const types = lookups.loaiDDDV || [];
    const matchedCats = [];
    const excludedCats = [];
    const desireLabels = [];
    const excludeLabels = [];

    const DOMAIN_ONTOLOGY = [
      { id: "AT", label: "Ẩm thực / Nhà hàng", re: /\b(nha hang|an uong|am thuc|hai san|nem nuong|bun|banh can|dac san|quan an|bua toi|bua trua)\b/ },
      { id: "BD", label: "Biển đảo / Bãi tắm", re: /\b(bien dao|bien|dao|lan ngam|san ho|vinh|bai tam|bai bien|tam bien|hoang hon)\b/ },
      { id: "TB", label: "Tắm bùn / Spa", re: /\b(tam bun|bun khoang|spa|massage|khoang nong|nghi duong|chua lanh|suoi khoang)\b/ },
      { id: "DT", label: "Văn hóa / Lịch sử / Chụp ảnh", re: /\b(van hoa|lich su|di tich|tam linh|chua|nha tho|bao tang|kien truc|thap ba|song ao|chup anh)\b/ },
      { id: "GT", label: "Vui chơi / Giải trí / Về đêm", re: /\b(vui choi|giai tri|cam giac manh|cap treo|cong vien|bar|pub|ca nhac|ngam thanh pho)\b/ },
      { id: "MS", label: "Mua sắm / Chợ đặc sản", re: /\b(mua sam|cho dam|cho dem|dac san lam qua|luu niem|qua tang)\b/ }
    ];

    // Check negative clauses first ("khong di bao tang", "tranh nang", "bo tam bun")
    const negMatches = norm.match(/(?:khong|tranh|bo qua|ngai|it|dung)\s+[^,.;]+/g) || [];
    const negText = negMatches.join(" ");
    const posText = negMatches.reduce((acc, seg) => acc.replace(seg, " "), norm);

    for (const rule of DOMAIN_ONTOLOGY) {
      const targetCat = types.find((t) => t.MaLoaiDDDV === rule.id || cosineSim(t.TenLoaiDDDV || "", rule.label) >= 0.45);
      const catCode = targetCat ? targetCat.MaLoaiDDDV : rule.id;
      if (negText && rule.re.test(negText)) {
        if (!excludedCats.includes(catCode)) {
          excludedCats.push(catCode);
          excludeLabels.push(rule.label);
        }
      } else if (rule.re.test(posText) || (targetCat && cosineSim(posText, targetCat.TenLoaiDDDV || "") >= 0.34)) {
        if (!matchedCats.includes(catCode)) {
          matchedCats.push(catCode);
          desireLabels.push(rule.label);
        }
      }
    }

    // Also inspect all 27 destinations for direct name mentions (pin or exclude!)
    const pinnedIds = [];
    const excludedIds = [];
    const destAliases = [
      { id: "DD01", kw: "thap ba ponagar" }, { id: "DD01", kw: "ponagar" },
      { id: "DD01", kw: "thap ba", excludeIf: "tam bun thap ba" },
      { id: "DD02", kw: "nha tho nui" }, { id: "DD02", kw: "nha tho chinh toa" }, { id: "DD02", kw: "nha tho da" },
      { id: "DD03", kw: "chua long son" }, { id: "DD03", kw: "long son" },
      { id: "DD04", kw: "bao tang" }, { id: "DD04", kw: "yersin" },
      { id: "DD05", kw: "bao dai" },
      { id: "DD06", kw: "hai duong hoc" }, { id: "DD07", kw: "hon mun" },
      { id: "DD08", kw: "hon tam" }, { id: "DD09", kw: "bai tam tran phu" },
      { id: "DD10", kw: "hon chong" }, { id: "DD11", kw: "bai tien" },
      { id: "DD12", kw: "vinwonders" }, { id: "DD12", kw: "vinpearl" },
      { id: "DD13", kw: "cho dem" }, { id: "DD14", kw: "cho dam" },
      { id: "DD15", kw: "thap tram huong" }, { id: "DD15", kw: "quang truong 2/4" },
      { id: "DD16", kw: "skylight" }, { id: "DD17", kw: "sailing club" },
      { id: "DD18", kw: "i resort" }, { id: "DD19", kw: "tam bun thap ba" },
      { id: "DD20", kw: "galina" }, { id: "DD21", kw: "dang van quyen" },
      { id: "DD22", kw: "nguyen loan" }, { id: "DD22", kw: "bun sua" },
      { id: "DD23", kw: "thanh suong" }, { id: "DD24", kw: "banh can" },
      { id: "DD25", kw: "lac canh" }, { id: "DD26", kw: "phu dong" }, { id: "DD27", kw: "doc let" }
    ];
    for (const d of (lookups.diemDen || [])) {
      const dn = normVnText(d.TenDDDV || "").replace(/\([^)]*\)/g, "").trim();
      const shortWords = dn.split(" ").filter((w) => w.length >= 2);
      const hitAlias = destAliases.some((a) => a.id === d.MaDDDV && norm.includes(a.kw) && (!a.excludeIf || !norm.includes(a.excludeIf)));
      const hitName = (dn.length >= 6 && norm.includes(dn)) || (shortWords.length >= 2 && norm.includes(shortWords.slice(0, 3).join(" ")));
      if (hitAlias || hitName) {
        const hitNeg = negText && ((dn && negText.includes(dn)) || destAliases.some((a) => a.id === d.MaDDDV && negText.includes(a.kw) && (!a.excludeIf || !negText.includes(a.excludeIf))));
        if (hitNeg) {
          if (!excludedIds.includes(d.MaDDDV)) {
            excludedIds.push(d.MaDDDV);
            excludeLabels.push(d.TenDDDV);
          }
        } else if (!pinnedIds.includes(d.MaDDDV)) {
          pinnedIds.push(d.MaDDDV);
          desireLabels.push(d.TenDDDV);
        }
      }
    }

    // Companion Services ("thue xe", "cano", "hdv", "khach san", "spa") & Negative Service Exclusions ("khong dich vu di kem", "khong spa")
    const noServices = /\b(khong|bo|bo qua|tranh|mien|dung)\s*(?:can|dung|thue|dat|kem|co|di)?\s*(dich vu di kem|dich vu kem|dv di kem|dvdk|dich vu|phu tro)\b|\bchi\s*(?:di\s*)?(?:tham quan|tien ve|ve)\b/.test(norm);
    const SERVICE_RULES = [
      { label: "Thuê xe máy", re: /\bthue xe may\b|\bxe may\b/ },
      { label: "Xe đưa đón", re: /\bxe dua don\b|\bthue xe\b/ },
      { label: "Thuê cano", re: /\bcano\b|\btau\b/ },
      { label: "Hướng dẫn viên", re: /\bhuong dan vien\b|\bhdv\b/ },
      { label: "Phòng khách sạn", re: /\bkhach san\b|\bresort\b|\bluu tru\b/ },
      { label: "Đặt bàn nhà hàng", re: /\bdat ban\b/ },
      { label: "Spa - massage", re: /\bspa\b|\bmassage\b/ }
    ];
    const wantedServiceTypes = [];
    const excludedServiceTypes = [];
    if (noServices) {
      if (!excludeLabels.includes("Dịch vụ đi kèm")) excludeLabels.push("Dịch vụ đi kèm");
    } else {
      for (const sr of SERVICE_RULES) {
        if (negText && sr.re.test(negText)) {
          excludedServiceTypes.push(sr.label);
          if (!excludeLabels.includes(sr.label)) excludeLabels.push(sr.label);
        } else if (sr.re.test(posText) || (sr.label === "Đặt bàn nhà hàng" && /\bnha hang\b/.test(posText))) {
          wantedServiceTypes.push(sr.label);
        }
      }
    }

    const avoidOutdoor = /\b(tranh nang|trong nha|so mua|tranh mua)\b/.test(norm);
    const endD = new Date(startD.getTime() + (days - 1) * 86400000);

    return {
      rawPrompt,
      days,
      hasExplicitDays,
      timeOfDay,
      people,
      persona,
      minBudget,
      maxBudget,
      budgetMode,
      transportMode,
      pacing,
      soDiemNgay,
      tongSoDiem,
      categories: matchedCats,
      excludedCategories: excludedCats,
      pinnedIds,
      excludedIds,
      noServices,
      wantedServiceTypes,
      excludedServiceTypes,
      avoidOutdoor,
      desireLabels,
      excludeLabels,
      preferenceText: posText.trim() || norm,
      NgayBD: toIso(startD),
      NgayKT: toIso(endD)
    };
  }

  function clientOfflineAutoPickAndOptimize(parsed, lookupsArg) {
    const lookups = lookupsArg || {};
    const dds = lookups.diemDen || [];
    const dvs = lookups.dvDiKem || [];
    const ddMap = new Map(dds.map((d) => [d.MaDDDV, d]));
    const exclCats = new Set(parsed.excludedCategories || []);
    const exclIds = new Set(parsed.excludedIds || []);
    const pinned = (parsed.pinnedIds || []).map((id) => ddMap.get(id)).filter((d) => d && !exclIds.has(d.MaDDDV));
    const cats = parsed.categories?.length ? new Set(parsed.categories.filter((c) => !exclCats.has(c))) : null;
    const desired = Math.min(dds.length, Math.max(1, parsed.tongSoDiem > 0 ? parsed.tongSoDiem : (parsed.soDiemNgay * parsed.days)));
    const speedMap = { car: 28, motorbike: 32, taxi: 34, walk: 5.2 };
    const spd = speedMap[parsed.transportMode] || 28;
    const picked = [];
    const used = new Set();
    const catCount = new Map();
    let spend = 0;

    for (const d of pinned) {
      const cost = Number(d.GiaVe || 0) * parsed.people;
      if (parsed.maxBudget > 0 && spend + cost > parsed.maxBudget && picked.length >= 2) continue;
      if (!used.has(d.MaDDDV)) {
        used.add(d.MaDDDV);
        spend += cost;
        catCount.set(d.MaLoaiDDDV || "", (catCount.get(d.MaLoaiDDDV || "") || 0) + 1);
        picked.push(d);
      }
    }

    const eligible = dds.filter((d) => !used.has(d.MaDDDV) && !exclIds.has(d.MaDDDV) && !exclCats.has(d.MaLoaiDDDV));
    const primary = cats ? eligible.filter((d) => cats.has(d.MaLoaiDDDV)) : eligible;
    // Prioritize matched categories first, but always allow all eligible destinations so total desired is reached
    const remPool = cats ? [...primary, ...eligible.filter((d) => !cats.has(d.MaLoaiDDDV))] : [...eligible];

    while (picked.length < desired && remPool.length) {
      let bestI = -1;
      let bestScore = -Infinity;
      const stillHaveMatched = cats && remPool.some((d) => cats.has(d.MaLoaiDDDV));
      for (let i = 0; i < remPool.length; i++) {
        const d = remPool[i];
        if (stillHaveMatched && cats && !cats.has(d.MaLoaiDDDV)) continue;
        const cost = Number(d.GiaVe || 0) * parsed.people;
        if (parsed.maxBudget > 0 && spend + cost > parsed.maxBudget && picked.length >= 2) continue;
        const cc = catCount.get(d.MaLoaiDDDV || "") || 0;
        const sc = (cats?.has(d.MaLoaiDDDV) ? 8 : 0) + (cats?.has(d.MaLoaiDDDV) && cc === 0 ? 6 : 0) + (cats?.has(d.MaLoaiDDDV) ? 3 : 1) / (1 + cc) + cosineSim(parsed.preferenceText, `${d.TenDDDV} ${d.TenLoaiDDDV}`);
        if (sc > bestScore) { bestScore = sc; bestI = i; }
      }
      if (bestI < 0) break;
      const d = remPool.splice(bestI, 1)[0];
      used.add(d.MaDDDV);
      spend += Number(d.GiaVe || 0) * parsed.people;
      catCount.set(d.MaLoaiDDDV || "", (catCount.get(d.MaLoaiDDDV || "") || 0) + 1);
      picked.push(d);
    }

    // Nearest-Neighbor offline routing + budget-range DVDiKem matching
    const hKm = (a, b) => {
      const rad = (x) => (x * Math.PI) / 180;
      const dLat = rad((b.ViDo || 12.2451) - (a.ViDo || 12.2451));
      const dLon = rad((b.KinhDo || 109.1943) - (a.KinhDo || 109.1943));
      const u = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.ViDo || 12.2451)) * Math.cos(rad(b.ViDo || 12.2451)) * Math.sin(dLon / 2) ** 2;
      return 6371 * 2 * Math.atan2(Math.sqrt(u), Math.sqrt(1 - u));
    };

    const items = [];
    let cur = { ViDo: 12.2451, KinhDo: 109.1943 };
    const rem = [...picked];
    const perDay = Math.max(1, Math.ceil(rem.length / parsed.days));
    let totalKm = 0;
    const pts = ["109.1943 12.2451"];
    const startClockMin = parsed.timeOfDay === "afternoon" ? 810 : parsed.timeOfDay === "evening" ? 1050 : 480;
    // Offline parity: when user did not specify number of days, estimate days from stop count & visit durations
    let offlineDays = parsed.days || 2;
    if (!parsed.hasExplicitDays && rem.length) {
      offlineDays = 0;
      const tmp = [...rem];
      let startD = new Date(`${parsed.NgayBD}T00:00:00Z`);
      while (tmp.length && offlineDays < 27) {
        offlineDays++;
        let clock = startClockMin;
        let curL = { ViDo: 12.2451, KinhDo: 109.1943 };
        let placed = 0;
        while (placed < 4 && tmp.length) {
          tmp.sort((x, y) => hKm(curL, x) - hKm(curL, y));
          const dd = tmp[0];
          const km = hKm(curL, dd) * 1.2;
          const arr = Math.max(clock + Math.round((km / spd) * 60), startClockMin);
          const tl = Number(dd.ThoiLuongThamQuan || 60);
          if (arr + tl > 1320 && placed > 0 && offlineDays > 1) break;
          tmp.shift();
          clock = arr + tl + 10;
          curL = dd;
          placed++;
        }
      }
      offlineDays = Math.max(1, offlineDays);
      parsed.days = offlineDays;
      const endOff = new Date(startD.getTime() + (offlineDays - 1) * 86400000);
      parsed.NgayKT = endOff.toISOString().slice(0, 10);
    }

    for (let d = 0; d < offlineDays && rem.length; d++) {
      let clock = startClockMin;
      const dateObj = new Date(`${parsed.NgayBD}T00:00:00Z`);
      dateObj.setUTCDate(dateObj.getUTCDate() + d);
      const dayIso = dateObj.toISOString().slice(0, 10);
      cur = { ViDo: 12.2451, KinhDo: 109.1943 };
      const remainDays = offlineDays - d;
      const dayQuota = Math.ceil(rem.length / remainDays);
      for (let k = 0; k < dayQuota && rem.length; k++) {
        rem.sort((x, y) => hKm(cur, x) - hKm(cur, y));
        const dd = rem.shift();
        const km = hKm(cur, dd) * 1.2;
        totalKm += km;
        const arr = Math.max(clock + Math.round((km / spd) * 60), startClockMin);
        const tl = Number(dd.ThoiLuongThamQuan || 60);
        items.push({
          MaDDDV: dd.MaDDDV,
          ThuTu: items.length + 1,
          NgayThamQuan: dayIso,
          GioDen: `${String(Math.floor(arr / 60)).padStart(2, "0")}:${String(arr % 60).padStart(2, "0")}`,
          SoLuongVeDDDV: parsed.people,
          dvDiKems: []
        });
        pts.push(`${Number(dd.KinhDo || 109.1943).toFixed(4)} ${Number(dd.ViDo || 12.2451).toFixed(4)}`);
        clock = arr + tl + 10;
        cur = dd;
      }
      totalKm += hKm(cur, { ViDo: 12.2451, KinhDo: 109.1943 }) * 1.2;
      pts.push("109.1943 12.2451");
    }

    // Match DVDiKem offline only when user did NOT disable companion services
    if (!parsed.noServices && (parsed.minBudget > spend || (parsed.wantedServiceTypes || []).length) && items.length && dvs.length) {
      const exclSvNorm = (parsed.excludedServiceTypes || []).map((x) => normVnText(x));
      const usedDv = new Set();
      let g = 0;
      while ((spend < parsed.minBudget || g < (parsed.wantedServiceTypes || []).length) && g < 6) {
        g++;
        const candDv = dvs.find((p) => {
          if (usedDv.has(p.MaDVDK) || Number(p.ChiPhi || 0) <= 0) return false;
          if (parsed.maxBudget && spend + Number(p.ChiPhi) > parsed.maxBudget) return false;
          const pt = normVnText(`${p.TenLoaiDVDK || ""} ${p.TenDVDK || ""}`);
          return !exclSvNorm.some((ex) => pt.includes(ex));
        });
        if (!candDv) break;
        usedDv.add(candDv.MaDVDK);
        items[0].dvDiKems.push({ MaDVDK: candDv.MaDVDK, SoLuongDVDK: 1 });
        spend += Number(candDv.ChiPhi || 0);
      }
    }

    return {
      QuangDuong: Math.round(totalKm * 100) / 100,
      ShapeLT: `LINESTRING(${pts.join(", ")})`,
      stops: items,
      NgayBD: parsed.NgayBD,
      NgayKT: parsed.NgayKT,
      SoNgay: offlineDays,
      soNgay: offlineDays,
      message: `AI đã thiết kế nháp lịch trình ${offlineDays} ngày cho ${parsed.people} người (${items.length} điểm đến, phân bổ ${offlineDays} ngày).`
    };
  }

  async function tryGeminiExtractPrompt(rawPrompt, baseParsed) {
    if (typeof navigator !== "undefined" && navigator.onLine === false) return null;
    const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), 6500) : null;
    try {
      const headers = { "Content-Type": "application/json; charset=utf-8" };
      try {
        const tok = typeof getAuthToken === "function" ? getAuthToken() : localStorage.getItem("dkt_auth_token");
        if (tok) headers["X-Dkt-Token"] = tok;
      } catch {}
      const url = typeof resolveApiUrl === "function" ? resolveApiUrl("/api/ai/assist") : "/api/ai/assist";
      const resp = await fetch(url, {
        method: "POST",
        headers,
        credentials: "include",
        signal: ctrl ? ctrl.signal : undefined,
        body: JSON.stringify({ mode: "prompt_extract", query: rawPrompt }),
      });
      if (!resp.ok) return null;
      const json = await resp.json();
      const d = json?.data;
      if (!json?.ok || d?.source !== "gemini" || !d.extracted) return null;
      return d.extracted;
    } catch {
      return null;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  async function generateSmartDraftFromPrompt(rawPrompt) {
    if (!state.lookups && typeof refreshLookups === "function") await refreshLookups();
    const lookups = state.lookups || {};
    const parsed = parseItineraryPrompt(rawPrompt, lookups);

    // Hybrid Gemini enhancement for subtle/open phrasing (auto-falls back to local parser on quota/offline)
    const gem = await tryGeminiExtractPrompt(rawPrompt, parsed);
    if (gem) {
      if (!parsed.categories?.length && Array.isArray(gem.categories) && gem.categories.length) {
        parsed.categories = gem.categories.filter((c) => ["AT", "BD", "TB", "DT", "GT", "MS"].includes(c));
      }
      if (Array.isArray(gem.excludedCategories) && gem.excludedCategories.length) {
        const set = new Set([...(parsed.excludedCategories || []), ...gem.excludedCategories]);
        parsed.excludedCategories = Array.from(set).filter((c) => ["AT", "BD", "TB", "DT", "GT", "MS"].includes(c));
      }
      if (gem.avoidOutdoor) parsed.avoidOutdoor = true;
      if (gem.noServices) parsed.noServices = true;
      if (!parsed.maxBudget && Number(gem.maxBudget) > 0) parsed.maxBudget = Number(gem.maxBudget);
      if (!parsed.minBudget && Number(gem.minBudget) > 0) parsed.minBudget = Number(gem.minBudget);
      if (parsed.tongSoDiem <= 0 && Number(gem.tongSoDiem) > 0) {
        parsed.tongSoDiem = Math.min(27, Math.max(1, parseInt(gem.tongSoDiem, 10)));
        parsed.soDiemNgay = Math.max(1, Math.ceil(parsed.tongSoDiem / parsed.days));
      }
      if (Number(gem.days) > 0 && !parsed.hasExplicitDays && !/\b\d+\s*(?:ngay|n\b|hom)\b|cuoi tuan|hom nay|ngay mai/.test(normVnText(rawPrompt))) {
        parsed.days = Math.max(1, Math.min(7, parseInt(gem.days, 10)));
        const ed = new Date(new Date(`${parsed.NgayBD}T00:00:00Z`).getTime() + (parsed.days - 1) * 86400000);
        parsed.NgayKT = ed.toISOString().slice(0, 10);
        if (parsed.tongSoDiem > 0) parsed.soDiemNgay = Math.max(1, Math.ceil(parsed.tongSoDiem / parsed.days));
      }
      if (gem.transportMode && ["car", "motorbike", "taxi", "walk"].includes(gem.transportMode) && !/\b(o to|xe may|taxi|di bo)\b/.test(normVnText(rawPrompt))) {
        parsed.transportMode = gem.transportMode;
      }
      if (gem.pacing && ["relaxed", "balanced", "packed"].includes(gem.pacing) && !/\b(nhe nhang|thu gian|nhieu diem)\b/.test(normVnText(rawPrompt))) {
        parsed.pacing = gem.pacing;
      }
    }

    const s = state.session || {};
    const maKH = s.isKH && s.maKH ? s.maKH : (lookups.khachHang?.[0]?.MaKH || "");

    let wData = null;
    try {
      wData = await getWeatherAdvisory(parsed.NgayBD, parsed.NgayKT);
    } catch {}

    let resData = null;
    try {
      const autoDays = !parsed.hasExplicitDays;
      resData = await api("POST", "/api/itineraries/preview/auto-pick", {
        NgayBD: parsed.NgayBD,
        NgayKT: parsed.NgayKT,
        autoDays,
        tongSoDiem: parsed.tongSoDiem || Math.min(27, Math.max(1, (parsed.soDiemNgay || 3) * (parsed.days || 1))),
        soDiemNgay: parsed.soDiemNgay,
        soLuongVe: parsed.people,
        minBudget: parsed.minBudget,
        maxBudget: parsed.maxBudget,
        transportMode: parsed.transportMode,
        pacing: parsed.pacing,
        timeOfDay: parsed.timeOfDay,
        persona: parsed.persona,
        categories: parsed.categories,
        excludedCategories: parsed.excludedCategories,
        pinnedIds: parsed.pinnedIds,
        excludedIds: parsed.excludedIds,
        noServices: parsed.noServices,
        wantedServiceTypes: parsed.wantedServiceTypes,
        excludedServiceTypes: parsed.excludedServiceTypes,
        avoidOutdoor: parsed.avoidOutdoor,
        preferenceText: parsed.preferenceText,
        weatherByDate: wData?.days || null,
        stops: []
      });
      if (resData && (resData.SoNgay || resData.soNgay)) {
        parsed.days = Number(resData.SoNgay || resData.soNgay);
        if (resData.NgayKT) parsed.NgayKT = String(resData.NgayKT).slice(0, 10);
        if (parsed.tongSoDiem > 0) parsed.soDiemNgay = Math.max(1, Math.ceil(parsed.tongSoDiem / parsed.days));
        else parsed.soDiemNgay = Math.max(1, Math.ceil((resData.stops || resData.items || []).length / parsed.days));
      }
    } catch {
      resData = clientOfflineAutoPickAndOptimize(parsed, lookups);
    }

    state.draftItinerary = {
      isNew: true,
      curMa: "",
      dirty: true,
      smartMeta: parsed,
      header: {
        MaLT: "",
        MaKH: maKH,
        MaNV: s.maNV || "",
        NgayBD: resData.NgayBD || parsed.NgayBD,
        NgayKT: resData.NgayKT || parsed.NgayKT
      },
      stops: resData.stops || resData.items || [],
      quangDuong: Number(resData.QuangDuong ?? resData.quangDuong ?? 0),
      shapeLT: resData.ShapeLT ?? resData.shapeLT ?? ""
    };
    return { parsed, resData };
  }

  // ============================================================================
  // 2. WEATHER ADVISORY ENGINE (Open-Meteo Real-Time + Nha Trang Fallback)
  // ============================================================================
  const _clientWeatherCache = new Map();
  async function getWeatherAdvisory(fromIso, toIso) {
    const from = String(fromIso || new Date().toISOString().slice(0, 10)).slice(0, 10);
    const to = String(toIso || from).slice(0, 10);
    const key = `${from}..${to}`;
    const hit = _clientWeatherCache.get(key);
    if (hit && Date.now() - hit.ts < 900000) return hit.data;

    try {
      const res = await api("GET", `/api/smart/weather?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`);
      if (res && res.days) {
        _clientWeatherCache.set(key, { ts: Date.now(), data: res });
        return res;
      }
    } catch {}

    // Offline Nha Trang Climatology Fallback
    const days = {};
    const dt0 = new Date(`${from}T00:00:00Z`);
    const dt1 = new Date(`${to}T00:00:00Z`);
    const nDays = Math.min(14, Math.max(1, Math.round((dt1 - dt0) / 86400000) + 1));
    for (let i = 0; i < nDays; i++) {
      const d = new Date(dt0.getTime() + i * 86400000);
      const iso = d.toISOString().slice(0, 10);
      const m = d.getUTCMonth() + 1;
      const rainy = m >= 9 && m <= 12;
      days[iso] = {
        date: iso,
        tempMin: rainy ? 23 : 26,
        tempMax: rainy ? 29 : 33,
        rainProb: rainy ? 42 : 16,
        windKmh: rainy ? 21 : 13,
        rainRisk: rainy ? 42 : 16,
        advisory: rainy ? "Mùa mưa nhẹ ven biển" : "Nắng đẹp, thuận lợi tham quan"
      };
    }
    const out = { source: "offline-climatology", days };
    _clientWeatherCache.set(key, { ts: Date.now(), data: out });
    return out;
  }

  function isOutdoorSeaDest(dd) {
    const txt = normVnText(`${dd?.TenDDDV || ""} ${dd?.TenLoaiDDDV || ""}`);
    const indoor = /\b(bao tang|vien|cho |nha tho|chua |spa|tam bun|thuy cung|nha hang|hai san)\b/.test(txt);
    const seaOutdoor = /\b(hon |dao |vinh |bai |bien |thap ba|ponagar|thac |ghenh|vinwonders|lan|san ho)\b/.test(txt);
    return seaOutdoor && !indoor;
  }

  // ============================================================================
  // 3. REAL ISO/IEC 18004 QR CODE MATRIX ENGINE (Byte Mode, Level L, V1-V12)
  // ============================================================================
  const QR_SPEC_L = [
    null,
    [1, 19, 7, 0, 0],
    [1, 34, 10, 0, 0],
    [1, 55, 15, 0, 0],
    [1, 80, 20, 0, 0],
    [1, 108, 26, 0, 0],
    [2, 68, 18, 0, 0],
    [2, 78, 20, 0, 0],
    [2, 97, 24, 0, 0],
    [2, 116, 30, 0, 0],
    [2, 68, 18, 2, 69],
    [4, 81, 20, 0, 0],
    [2, 92, 24, 2, 93],
    [4, 107, 26, 0, 0],
    [3, 115, 30, 1, 116],
    [5, 87, 22, 1, 88],
    [5, 98, 24, 1, 99],
    [1, 107, 28, 5, 108],
    [5, 120, 30, 1, 121]
  ];
  const QR_ALIGN = {
    2: [6, 18], 3: [6, 22], 4: [6, 26], 5: [6, 30], 6: [6, 34],
    7: [6, 22, 38], 8: [6, 24, 42], 9: [6, 26, 46], 10: [6, 28, 50],
    11: [6, 30, 54], 12: [6, 32, 58], 13: [6, 34, 62], 14: [6, 26, 46, 66],
    15: [6, 26, 48, 70], 16: [6, 26, 50, 74], 17: [6, 30, 54, 78], 18: [6, 30, 56, 82]
  };

  const GF_EXP = new Uint8Array(512);
  const GF_LOG = new Uint8Array(256);
  (() => {
    let x = 1;
    for (let i = 0; i < 255; i++) {
      GF_EXP[i] = x;
      GF_LOG[x] = i;
      x <<= 1;
      if (x & 0x100) x ^= 0x11d;
    }
    for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255];
  })();

  function gfMul(a, b) {
    return a === 0 || b === 0 ? 0 : GF_EXP[GF_LOG[a] + GF_LOG[b]];
  }

  function rsGenerator(degree) {
    let g = [1];
    for (let i = 0; i < degree; i++) {
      const next = new Array(g.length + 1).fill(0);
      for (let j = 0; j < g.length; j++) {
        next[j] ^= g[j];
        next[j + 1] ^= gfMul(g[j], GF_EXP[i]);
      }
      g = next;
    }
    return g;
  }

  function rsEncode(data, ecLen) {
    const gen = rsGenerator(ecLen);
    const res = new Array(data.length + ecLen).fill(0);
    for (let i = 0; i < data.length; i++) res[i] = data[i];
    for (let i = 0; i < data.length; i++) {
      const factor = res[i];
      if (factor !== 0) {
        for (let j = 0; j < gen.length; j++) {
          res[i + j] ^= gfMul(gen[j], factor);
        }
      }
    }
    return res.slice(data.length);
  }

  function bchFormatInfo(maskId) {
    // Level L format indicator = 01, so 5-bit data = (01 << 3) | maskId
    let d = (1 << 3) | (maskId & 7);
    let rem = d << 10;
    const poly = 0x537;
    for (let i = 14; i >= 10; i--) {
      if ((rem >> i) & 1) rem ^= poly << (i - 10);
    }
    return ((d << 10) | rem) ^ 0x5412;
  }

  function bchVersionInfo(ver) {
    let rem = ver << 12;
    const poly = 0x1f25;
    for (let i = 17; i >= 12; i--) {
      if ((rem >> i) & 1) rem ^= poly << (i - 12);
    }
    return (ver << 12) | rem;
  }

  function encodeQrMatrix(text) {
    const utf8 = new TextEncoder().encode(String(text || ""));
    let ver = 1;
    while (ver < QR_SPEC_L.length) {
      const sp = QR_SPEC_L[ver];
      const totalData = sp[0] * sp[1] + sp[3] * sp[4];
      const overheadBits = 4 + (ver >= 10 ? 16 : 8);
      if (overheadBits + utf8.length * 8 <= totalData * 8) break;
      ver++;
    }
    if (ver >= QR_SPEC_L.length) throw new Error("Dữ liệu mã QR vượt quá dung lượng tối đa");

    const sp = QR_SPEC_L[ver];
    const totalData = sp[0] * sp[1] + sp[3] * sp[4];
    const bits = [];
    const pushBits = (val, len) => {
      for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
    };
    pushBits(0b0100, 4); // Byte mode
    pushBits(utf8.length, ver >= 10 ? 16 : 8);
    for (const b of utf8) pushBits(b, 8);
    const capBits = totalData * 8;
    const term = Math.min(4, capBits - bits.length);
    for (let i = 0; i < term; i++) bits.push(0);
    while (bits.length % 8 !== 0) bits.push(0);

    const dataBytes = [];
    for (let i = 0; i < bits.length; i += 8) {
      let byte = 0;
      for (let k = 0; k < 8; k++) byte = (byte << 1) | bits[i + k];
      dataBytes.push(byte);
    }
    let padToggle = 0;
    while (dataBytes.length < totalData) {
      dataBytes.push(padToggle++ % 2 === 0 ? 0xec : 0x11);
    }

    const blocks = [];
    let offset = 0;
    for (let i = 0; i < sp[0]; i++) {
      const blk = dataBytes.slice(offset, offset + sp[1]);
      offset += sp[1];
      blocks.push({ data: blk, ec: rsEncode(blk, sp[2]) });
    }
    for (let i = 0; i < sp[3]; i++) {
      const blk = dataBytes.slice(offset, offset + sp[4]);
      offset += sp[4];
      blocks.push({ data: blk, ec: rsEncode(blk, sp[2]) });
    }

    const codewords = [];
    const maxDataLen = Math.max(sp[1], sp[4] || 0);
    for (let i = 0; i < maxDataLen; i++) {
      for (const b of blocks) if (i < b.data.length) codewords.push(b.data[i]);
    }
    for (let i = 0; i < sp[2]; i++) {
      for (const b of blocks) codewords.push(b.ec[i]);
    }

    const size = ver * 4 + 17;
    const mod = Array.from({ length: size }, () => new Int8Array(size).fill(-1));
    const isFunc = Array.from({ length: size }, () => new Uint8Array(size));

    const setFunc = (r, c, val) => {
      if (r >= 0 && r < size && c >= 0 && c < size) {
        mod[r][c] = val ? 1 : 0;
        isFunc[r][c] = 1;
      }
    };

    const drawFinder = (r0, c0) => {
      for (let dr = -1; dr <= 7; dr++) {
        for (let dc = -1; dc <= 7; dc++) {
          const r = r0 + dr;
          const c = c0 + dc;
          if (r < 0 || r >= size || c < 0 || c >= size) continue;
          const inBox = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
          const isDark = inBox && (dr === 0 || dr === 6 || dc === 0 || dc === 6 || (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4));
          setFunc(r, c, isDark);
        }
      }
    };
    drawFinder(0, 0);
    drawFinder(0, size - 7);
    drawFinder(size - 7, 0);

    // Alignment patterns
    const pos = QR_ALIGN[ver] || [];
    for (const r0 of pos) {
      for (const c0 of pos) {
        if ((r0 === 6 && c0 === 6) || (r0 === 6 && c0 === size - 7) || (r0 === size - 7 && c0 === 6)) continue;
        for (let dr = -2; dr <= 2; dr++) {
          for (let dc = -2; dc <= 2; dc++) {
            setFunc(r0 + dr, c0 + dc, Math.abs(dr) === 2 || Math.abs(dc) === 2 || (dr === 0 && dc === 0));
          }
        }
      }
    }

    // Timing patterns
    for (let i = 8; i < size - 8; i++) {
      setFunc(6, i, i % 2 === 0);
      setFunc(i, 6, i % 2 === 0);
    }
    setFunc(size - 8, 8, true); // Dark module

    // Reserve format strips
    for (let i = 0; i <= 8; i++) {
      if (i !== 6) {
        isFunc[8][i] = 1;
        isFunc[i][8] = 1;
      }
      if (i < 8) {
        isFunc[8][size - 1 - i] = 1;
        if (i < 7) isFunc[size - 1 - i][8] = 1;
      }
    }
    if (ver >= 7) {
      const vBits = bchVersionInfo(ver);
      for (let i = 0; i < 18; i++) {
        const bit = Boolean((vBits >> i) & 1);
        const r = Math.floor(i / 3);
        const c = size - 11 + (i % 3);
        setFunc(r, c, bit);
        setFunc(c, r, bit);
      }
    }

    // Place data codewords zig-zag
    let bitIdx = 0;
    const totalBits = codewords.length * 8;
    let upward = true;
    for (let col = size - 1; col >= 1; col -= 2) {
      if (col === 6) col = 5;
      for (let rowStep = 0; rowStep < size; rowStep++) {
        const r = upward ? size - 1 - rowStep : rowStep;
        for (let dc = 0; dc < 2; dc++) {
          const c = col - dc;
          if (!isFunc[r][c]) {
            let b = 0;
            if (bitIdx < totalBits) {
              b = (codewords[bitIdx >> 3] >> (7 - (bitIdx & 7))) & 1;
              bitIdx++;
            }
            mod[r][c] = b;
          }
        }
      }
      upward = !upward;
    }

    // Evaluate all 8 masks & pick lowest penalty
    const maskCond = [
      (r, c) => (r + c) % 2 === 0,
      (r) => r % 2 === 0,
      (_, c) => c % 3 === 0,
      (r, c) => (r + c) % 3 === 0,
      (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0,
      (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
      (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0,
      (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0
    ];

    const applyMaskAndFormat = (grid, mId) => {
      const g = grid.map((row) => Int8Array.from(row));
      const fn = maskCond[mId];
      for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
          if (!isFunc[r][c] && fn(r, c)) g[r][c] ^= 1;
        }
      }
      const fmt = bchFormatInfo(mId);
      // Copy 1 (top-left finder): bit 14 (MSB) at (8,0) .. bit 0 (LSB) at (0,8)
      for (let i = 0; i <= 5; i++) g[8][i] = (fmt >> (14 - i)) & 1;
      g[8][7] = (fmt >> 8) & 1;
      g[8][8] = (fmt >> 7) & 1;
      g[7][8] = (fmt >> 6) & 1;
      for (let i = 9; i < 15; i++) g[14 - i][8] = (fmt >> (14 - i)) & 1;
      // Copy 2: bottom-left (size-1..size-7, 8) gets bits 14..8; top-right (8, size-8..size-1) gets bits 7..0
      for (let i = 0; i < 8; i++) g[8][size - 1 - i] = (fmt >> i) & 1;
      for (let i = 8; i < 15; i++) g[size - 15 + i][8] = (fmt >> i) & 1;
      return g;
    };

    const scoreGrid = (g) => {
      let pen = 0;
      let darkCount = 0;
      const isFindPat = (arr) =>
        arr === "10111010000" || arr === "00001011101";
      for (let r = 0; r < size; r++) {
        let run = 1;
        let rowBits = "";
        for (let c = 0; c < size; c++) {
          if (g[r][c]) darkCount++;
          rowBits += g[r][c] ? "1" : "0";
          if (c >= 10 && isFindPat(rowBits.slice(c - 10))) pen += 40;
          if (c > 0) {
            if (g[r][c] === g[r][c - 1]) { run++; if (run === 5) pen += 3; else if (run > 5) pen += 1; }
            else run = 1;
          }
        }
      }
      for (let c = 0; c < size; c++) {
        let run = 1;
        let colBits = "";
        for (let r = 0; r < size; r++) {
          colBits += g[r][c] ? "1" : "0";
          if (r >= 10 && isFindPat(colBits.slice(r - 10))) pen += 40;
          if (r > 0) {
            if (g[r][c] === g[r - 1][c]) { run++; if (run === 5) pen += 3; else if (run > 5) pen += 1; }
            else run = 1;
          }
        }
      }
      for (let r = 0; r < size - 1; r++) {
        for (let c = 0; c < size - 1; c++) {
          const v = g[r][c];
          if (v === g[r + 1][c] && v === g[r][c + 1] && v === g[r + 1][c + 1]) pen += 3;
        }
      }
      const pct = (darkCount * 100) / (size * size);
      pen += Math.floor(Math.abs(pct - 50) / 5) * 10;
      return pen;
    };

    let bestGrid = null;
    let bestScore = Infinity;
    for (let mId = 0; mId < 8; mId++) {
      const g = applyMaskAndFormat(mod, mId);
      const sc = scoreGrid(g);
      if (sc < bestScore) { bestScore = sc; bestGrid = g; }
    }
    return bestGrid;
  }

  function renderQrToCanvas(canvas, text, targetCssSize = 312) {
    const grid = encodeQrMatrix(text);
    const n = grid.length;
    const quiet = 5;
    const mods = n + quiet * 2;
    const cssScale = Math.max(3, Math.min(8, Math.floor(targetCssSize / mods)));
    const cssDim = mods * cssScale;
    const scale = cssScale * 2; // Exact 2x integer supersampling for Retina/phone screens & crisp PNG downloads
    const dim = mods * scale;
    canvas.width = dim;
    canvas.height = dim;
    canvas.style.width = `${cssDim}px`;
    canvas.style.height = `${cssDim}px`;
    canvas.style.imageRendering = "pixelated";
    const ctx = canvas.getContext("2d");
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, dim, dim);
    ctx.fillStyle = "#000000";
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (grid[r][c]) {
          ctx.fillRect((c + quiet) * scale, (r + quiet) * scale, scale, scale);
        }
      }
    }
    return canvas;
  }

  // ============================================================================
  // 4. SHARE LINK + QR MODAL + RFC 5545 .ICS CALENDAR EXPORTER
  // ============================================================================
  function buildShareUrl(header = {}, stops = []) {
    // Compact pipe-delimited payload carrying header, stops & accompanying DVDiKem services
    const rawKh = String(header.HoTenKH || header.TenKhach || "").replace(/[|~]/g, "").trim();
    const khShort = (!rawKh || rawKh === "Du khách" || rawKh === "(Chưa chọn khách hàng)") ? "" : rawKh.slice(0, 24);
    const rawNv = String(header.TenNV || "").replace(/[|~]/g, "").trim();
    const nvShort = (!rawNv || rawNv.startsWith("(")) ? "" : rawNv.slice(0, 24);
    const kmStr = Number(header.QuangDuong || 0) > 0 ? Number(header.QuangDuong).toFixed(2) : "";
    const headStr = [
      String(header.MaLT || "TOUR").replace(/[|~]/g, ""),
      String(header.NgayBD || "").slice(0, 10),
      String(header.NgayKT || "").slice(0, 10),
      khShort,
      nvShort,
      kmStr
    ].join("|");
    const stopStr = (stops || []).slice(0, 14).map((x) => {
      const dvList = Array.isArray(x.dvDiKems) && x.dvDiKems.length
        ? x.dvDiKems
        : (x.MaDVDK ? [{ MaDVDK: x.MaDVDK, SoLuongDVDK: x.SoLuongDVDK || 1 }] : []);
      const dvPack = dvList.filter((d) => d && d.MaDVDK).map((d) => `${d.MaDVDK}:${Number(d.SoLuongDVDK || 1)}`).join("+");
      return [
        x.MaDDDV,
        String(x.NgayThamQuan || header.NgayBD || "").slice(5, 10),
        String(x.GioDen || "08:00").slice(0, 5),
        Number(x.SoLuongVeDDDV || 1),
        dvPack
      ].join(",");
    }).join(";");
    const utf8 = new TextEncoder().encode(`${headStr}~${stopStr}`);
    let bin = "";
    for (const b of utf8) bin += String.fromCharCode(b);
    const b64u = btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    const rawOrigin = String(window.location?.origin || "");
    const isPrivateOrLocal = /^https?:\/\/(127\.0\.0\.1|localhost|0\.0\.0\.0|10\.|192\.168\.|172\.(1[6-9]|2\d|3[0-1])\.)/i.test(rawOrigin) || !rawOrigin.startsWith("https://");
    const publicOrigin = isPrivateOrLocal
      ? (window.DOKKAEBI_PUBLIC_URL || "https://dokkaebi-travel-gis.vercel.app")
      : rawOrigin;
    return `${publicOrigin}/?share=${b64u}`;
  }

  function decodeShareToken(token) {
    try {
      let b64 = String(token || "").replace(/-/g, "+").replace(/_/g, "/");
      while (b64.length % 4) b64 += "=";
      const bin = atob(b64);
      const u8 = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
      const raw = new TextDecoder().decode(u8);
      if (raw.startsWith("{")) {
        const obj = JSON.parse(raw);
        return {
          MaLT: obj.m || "TOUR",
          NgayBD: obj.b || "",
          NgayKT: obj.e || "",
          HoTenKH: obj.k || "Du khách",
          TenNV: "",
          QuangDuong: 0,
          stops: Array.isArray(obj.s) ? obj.s.map((row, idx) => ({
            ThuTu: idx + 1, MaDDDV: row[0], NgayThamQuan: row[1], GioDen: row[2], SoLuongVeDDDV: row[3] || 1, dvDiKems: []
          })) : []
        };
      }
      const [headPart, stopPart = ""] = raw.split("~");
      const [ma = "TOUR", bd = "", kt = "", kh = "Du khách", nv = "", km = "0"] = headPart.split("|");
      const yr = bd.slice(0, 4) || String(new Date().getFullYear());
      const stops = stopPart ? stopPart.split(";").filter(Boolean).map((item, idx) => {
        const [dd, md = "", tm = "08:00", qty = "1", dvPack = ""] = item.split(",");
        const dvDiKems = dvPack ? dvPack.split("+").filter(Boolean).map((pair) => {
          const [maDv, slDv = "1"] = pair.split(":");
          return { MaDVDK: maDv, SoLuongDVDK: Number(slDv || 1) };
        }) : [];
        return {
          ThuTu: idx + 1,
          MaDDDV: dd,
          NgayThamQuan: md.length === 5 ? `${yr}-${md}` : (bd || md),
          GioDen: tm,
          SoLuongVeDDDV: Number(qty || 1),
          dvDiKems
        };
      }) : [];
      return {
        MaLT: ma,
        NgayBD: bd,
        NgayKT: kt,
        HoTenKH: kh || "Du khách",
        TenNV: nv || "",
        QuangDuong: Number(km || 0),
        stops
      };
    } catch {
      return null;
    }
  }

  function exportItineraryIcs(header = {}, stops = []) {
    const lu = state.lookups || {};
    const ddMap = new Map((lu.diemDen || []).map((d) => [d.MaDDDV, d]));
    const pad2 = (n) => String(n).padStart(2, "0");
    const fmtDt = (isoDate, hhmm) => {
      const d = String(isoDate || header.NgayBD || new Date().toISOString().slice(0, 10)).slice(0, 10).replace(/-/g, "");
      const m = String(hhmm || "08:00").trim().match(/^(\d{1,2}):(\d{1,2})/);
      const hh = pad2(m ? parseInt(m[1], 10) : 8);
      const mm = pad2(m ? parseInt(m[2], 10) : 0);
      return `${d}T${hh}${mm}00`;
    };
    const escIcs = (t) => String(t || "").replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");

    const lines = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//Dokkaebi Travel//Nha Trang Smart GIS//VI",
      "CALSCALE:GREGORIAN",
      `X-WR-CALNAME:Lịch trình ${escIcs(header.MaLT || "Nha Trang")}`,
      "X-WR-TIMEZONE:Asia/Ho_Chi_Minh"
    ];

    (stops || []).forEach((raw, idx) => {
      const dd = ddMap.get(raw.MaDDDV) || {};
      const tl = Number(raw.ThoiLuongThamQuan || dd.ThoiLuongThamQuan || 60);
      const startIso = raw.NgayThamQuan || header.NgayBD;
      const startTime = raw.GioDen || dd.GioMo || "08:00";
      const sm = startTime.match(/^(\d{1,2}):(\d{1,2})/);
      const startMins = (sm ? parseInt(sm[1], 10) * 60 + parseInt(sm[2], 10) : 480);
      const endMins = Math.min(23 * 60 + 55, startMins + tl);
      const endTime = `${pad2(Math.floor(endMins / 60))}:${pad2(endMins % 60)}`;
      const lat = Number(raw.ViDo ?? dd.ViDo ?? 12.2451);
      const lng = Number(raw.KinhDo ?? dd.KinhDo ?? 109.1943);
      const dvDesc = Array.isArray(raw.dvDiKems) && raw.dvDiKems.length
        ? ` | DV đi kèm: ${raw.dvDiKems.map((x) => `${x.TenDVDK || x.MaDVDK} x${x.SoLuongDVDK}`).join(", ")}`
        : "";

      lines.push(
        "BEGIN:VEVENT",
        `UID:${header.MaLT || "DRAFT"}-${raw.MaDDDV}-${idx + 1}@dokkaebi.vn`,
        `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, "").slice(0, 15)}Z`,
        `DTSTART;TZID=Asia/Ho_Chi_Minh:${fmtDt(startIso, startTime)}`,
        `DTEND;TZID=Asia/Ho_Chi_Minh:${fmtDt(startIso, endTime)}`,
        `SUMMARY:${escIcs(`[#${raw.ThuTu || idx + 1}] ${raw.TenDDDV || dd.TenDDDV || raw.MaDDDV}`)}`,
        `LOCATION:${escIcs(`${dd.TenDDDV || raw.TenDDDV || raw.MaDDDV}, ${dd.TenXP || "TP. Nha Trang"}`)}`,
        `GEO:${lat.toFixed(5)};${lng.toFixed(5)}`,
        `DESCRIPTION:${escIcs(`Số vé: ${raw.SoLuongVeDDDV || 1}${dvDesc}`)}`,
        "BEGIN:VALARM",
        "TRIGGER:-PT30M",
        "ACTION:DISPLAY",
        `DESCRIPTION:Sắp tới giờ tham quan ${escIcs(dd.TenDDDV || raw.MaDDDV)}`,
        "END:VALARM",
        "END:VEVENT"
      );
    });

    lines.push("END:VCALENDAR");
    const blob = new Blob([lines.join("\r\n")], { type: "text/calendar;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Dokkaebi_${String(header.MaLT || "LichTrinh").replace(/[^A-Za-z0-9_-]/g, "")}.ics`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    if (typeof showToast === "function") showToast("Đã tải tệp Lịch .ICS (mở bằng Google/Apple Calendar)!", "ok");
  }

  function openShareQrModal(header = {}, stops = []) {
    if (!stops || !stops.length) {
      if (typeof showToast === "function") showToast("Lịch trình chưa có điểm tham quan nào để chia sẻ!", "warn");
      return;
    }
    const shareUrl = buildShareUrl(header, stops);
    showModal({
      title: `Chia sẻ QR & Lịch hẹn [${header.MaLT || "Bản nháp"}]`,
      bodyHtml: `
        <div style="display:flex;flex-direction:column;align-items:center;gap:12px;text-align:center">
          <div style="background:#FFFFFF;padding:12px;border:1.5px solid #CBD5E1;border-radius:12px;box-shadow:0 4px 14px rgba(11,37,69,0.08)">
            <canvas id="dktShareQrCanvas" style="display:block;max-width:100%;image-rendering:pixelated"></canvas>
          </div>
          <div style="font-size:12.5px;color:#334155;max-width:440px;line-height:1.45">
            Quét mã QR bằng camera điện thoại hoặc Zalo để xem lịch trình <b>${esc(header.MaLT || "Bản nháp")}</b> (${stops.length} điểm tham quan) mà không cần đăng nhập.
            <div style="font-size:11.5px;color:#0369A1;margin-top:4px">Liên kết sử dụng máy chủ công khai HTTPS nên điện thoại quét từ Windows/APK đều mở được trực tiếp.</div>
          </div>
          <div style="display:flex;gap:8px;width:100%;max-width:460px">
            <input id="dktShareUrlInput" readonly value="${esc(shareUrl)}" style="flex:1;font-size:11.5px" />
            <button type="button" class="btn btn-blue btn-sm" id="btnCopyShareUrl">Sao chép</button>
          </div>
        </div>`,
      footHtml: `
        <button type="button" class="btn btn-teal" id="btnDlQrPng">${ico("download", 14)} Tải ảnh QR (.png)</button>
        <button type="button" class="btn btn-amber" id="btnDlIcs">${ico("calendar", 14)} Lưu vào Lịch (.ics)</button>
        <button type="button" class="btn btn-outline" onclick="closeModal()">Đóng</button>`
    });

    setTimeout(() => {
      const cv = document.getElementById("dktShareQrCanvas");
      if (cv) {
        try { renderQrToCanvas(cv, shareUrl, 312); } catch (e) { showToast(e.message, "err"); }
      }
      document.getElementById("btnCopyShareUrl").onclick = async () => {
        try { await navigator.clipboard.writeText(shareUrl); showToast("Đã sao chép liên kết chia sẻ!", "ok"); }
        catch { document.getElementById("dktShareUrlInput").select(); document.execCommand?.("copy"); showToast("Đã chọn/sao chép liên kết!", "ok"); }
      };
      document.getElementById("btnDlQrPng").onclick = () => {
        if (!cv) return;
        const a = document.createElement("a");
        a.href = cv.toDataURL("image/png");
        a.download = `QR_${String(header.MaLT || "LichTrinh").replace(/[^A-Za-z0-9_-]/g, "")}.png`;
        a.click();
      };
      document.getElementById("btnDlIcs").onclick = () => exportItineraryIcs(header, stops);
    }, 30);
  }

  function renderSharedTripLanding(token) {
    const shared = decodeShareToken(token);
    if (!shared) return false;
    const root = document.getElementById("root");
    if (!root) return false;
    const nvLine = shared.TenNV ? ` • NV phụ trách: <b>${esc(shared.TenNV)}</b>` : "";
    const kmLine = shared.QuangDuong > 0 ? ` • Quãng đường: <b>${shared.QuangDuong.toFixed(2)} km</b>` : "";
    root.innerHTML = `
      <div style="min-height:100vh;background:#F1F5F9;padding:18px 12px 90px">
        <div style="max-width:780px;margin:0 auto;background:#fff;border-radius:14px;border:1px solid #CBD5E1;overflow:hidden;box-shadow:0 12px 30px rgba(11,37,69,0.08)">
          <div style="background:linear-gradient(135deg,#0B2545,#0284C7);color:#fff;padding:18px 20px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px">
            <div>
              <div style="font-size:11.5px;opacity:0.85;letter-spacing:0.3px">LỊCH TRÌNH CHIA SẺ • DOKKAEBI TRAVEL NHA TRANG</div>
              <h2 style="margin:3px 0 0;font-size:20px">${esc(shared.MaLT)} — ${esc(shared.HoTenKH)}</h2>
              <div style="font-size:12.5px;margin-top:5px;opacity:0.95">Thời gian: ${esc(shared.NgayBD)} → ${esc(shared.NgayKT)} • ${shared.stops.length} điểm tham quan${nvLine}${kmLine}</div>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap">
              <button class="btn btn-amber btn-sm" id="btnSharedIcs">${ico("calendar", 13)} Lưu Lịch (.ics)</button>
              <button class="btn btn-teal btn-sm" id="btnSharedOpenApp">${ico("compass", 13)} Mở phần mềm</button>
            </div>
          </div>
          <div style="padding:16px 18px" id="sharedBody">Đang tải chi tiết điểm đến &amp; dịch vụ Nha Trang...</div>
        </div>
      </div>`;

    document.getElementById("btnSharedIcs").onclick = () => exportItineraryIcs(shared, shared.stops);
    document.getElementById("btnSharedOpenApp").onclick = () => {
      window.history.replaceState({}, "", "/");
      bootApp();
    };

    const fMoney = (v) => (typeof fmtMoney === "function" ? fmtMoney(v) : `${Number(v || 0).toLocaleString("vi-VN")} đ`);

    (async () => {
      try {
        const lu = await api("GET", "/api/lookups");
        state.lookups = lu;
        const ddMap = new Map((lu.diemDen || []).map((d) => [d.MaDDDV, d]));
        const dvMap = new Map((lu.dvDiKem || []).map((p) => [p.MaDVDK, p]));
        let estTicketCost = 0;
        let estDvCost = 0;
        let totalVisitMin = 0;

        const cardsHtml = shared.stops.map((s) => {
          const dd = ddMap.get(s.MaDDDV) || {};
          const giaVe = Number(dd.GiaVe || 0);
          const slVe = Number(s.SoLuongVeDDDV || 1);
          const subVe = giaVe * slVe;
          const tl = Number(dd.ThoiLuongThamQuan || 60);
          totalVisitMin += tl;
          estTicketCost += subVe;

          let subDv = 0;
          const dvItems = (s.dvDiKems || []).map((item) => {
            const pv = dvMap.get(item.MaDVDK) || {};
            const pCost = Number(pv.ChiPhi || 0);
            const pQty = Number(item.SoLuongDVDK || 1);
            const lineTotal = pCost * pQty;
            subDv += lineTotal;
            return `${esc(pv.TenDVDK || item.MaDVDK)} ×${pQty} (${fMoney(lineTotal)})`;
          });
          estDvCost += subDv;
          const stopTotal = subVe + subDv;

          return `
            <div style="border:1px solid #E2E8F0;border-radius:12px;padding:12px 14px;background:#FFFFFF;box-shadow:0 2px 8px rgba(15,23,42,0.04)">
              <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;flex-wrap:wrap">
                <div style="display:flex;align-items:center;gap:8px">
                  <span style="display:inline-flex;align-items:center;justify-content:center;min-width:26px;height:26px;border-radius:999px;background:#0B2545;color:#fff;font-weight:700;font-size:12px">${s.ThuTu}</span>
                  <div>
                    <div style="font-weight:700;font-size:14.5px;color:#0F172A">${esc(dd.TenDDDV || s.MaDDDV)}</div>
                    <div style="font-size:12px;color:#475569;margin-top:2px">${esc(dd.TenXP || "TP. Nha Trang")} • Mở cửa ${esc(dd.GioMo || "06:00")}–${esc(dd.GioDong || "22:00")} • ${tl} phút</div>
                  </div>
                </div>
                <div style="text-align:right">
                  <div style="font-weight:700;font-size:13px;color:#0284C7">${esc(s.GioDen)} • ${esc(s.NgayThamQuan)}</div>
                  <div style="font-weight:700;font-size:13px;color:#0B2545;margin-top:2px">${fMoney(stopTotal)}</div>
                </div>
              </div>
              <div style="margin-top:8px;padding-top:8px;border-top:1px dashed #E2E8F0;display:flex;flex-direction:column;gap:4px;font-size:12.5px;color:#334155">
                <div>• <b>Vé tham quan</b>: ${slVe} vé × ${fMoney(giaVe)} = <b>${fMoney(subVe)}</b></div>
                ${dvItems.length ? `<div>• <b>DV đi kèm</b>: ${dvItems.join(" | ")}</div>` : ""}
              </div>
            </div>`;
        }).join("");

        const grandTotal = estTicketCost + estDvCost;
        document.getElementById("sharedBody").innerHTML = `
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:8px;background:#F0F9FF;border:1px solid #BAE6FD;padding:12px;border-radius:12px;margin-bottom:14px;font-size:12.5px">
            <div><span style="color:#475569">Số chặng &amp; TG:</span><br/><b>${shared.stops.length} điểm • ${totalVisitMin} phút</b></div>
            <div><span style="color:#475569">Tiền vé:</span><br/><b style="color:#0F172A">${fMoney(estTicketCost)}</b></div>
            <div><span style="color:#475569">DV đi kèm:</span><br/><b style="color:#0369A1">${fMoney(estDvCost)}</b></div>
            <div><span style="color:#475569">Tổng chi phí:</span><br/><b style="color:#B91C1C;font-size:14px">${fMoney(grandTotal)}</b></div>
          </div>
          <div style="display:flex;flex-direction:column;gap:10px">${cardsHtml}</div>`;
      } catch {
        document.getElementById("sharedBody").innerHTML = `<div style="color:#475569">Danh sách mã điểm đến: ${shared.stops.map((x) => `${x.MaDDDV} (${x.GioDen})`).join(", ")}</div>`;
      }
    })();
    return true;
  }

  // Expose cleanly on window
  window.normVnText = normVnText;
  window.parseItineraryPrompt = parseItineraryPrompt;
  window.generateSmartDraftFromPrompt = generateSmartDraftFromPrompt;
  window.getWeatherAdvisory = getWeatherAdvisory;
  window.isOutdoorSeaDest = isOutdoorSeaDest;
  window.encodeQrMatrix = encodeQrMatrix;
  window.renderQrToCanvas = renderQrToCanvas;
  window.buildShareUrl = buildShareUrl;
  window.exportItineraryIcs = exportItineraryIcs;
  window.openShareQrModal = openShareQrModal;
  window.renderSharedTripLanding = renderSharedTripLanding;
})();
