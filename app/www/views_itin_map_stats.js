/* ============================================================================
   ITINERARIES (11-TABLE ERD PURE DRAFT + TIMELINE), SERVICE/INCIDENT & STATS TK01-TK06
   ============================================================================ */

// ============================================================================
// ITINERARIES & ROUTE OPTIMIZER (LichTrinh + ChiTietLichTrinh — PURE DRAFT UNTIL SAVE)
// Chỉ khi bấm "Lưu lịch trình" mới ghi dữ liệu vào CSDL.
// ============================================================================
registerView("itineraries", async (arg = null) => {
  if (!state.lookups) await refreshLookups();
  else refreshLookups().catch(() => {});
  const lu = state.lookups || { khachHang: [], nhanVien: [], diemDen: [], dvDiKem: [], loaiDVDK: [] };
  let curMa = "";
  let isNew = false;
  let activeTab = 1;
  let stopViewMode = "timeline"; // "timeline" | "table"
  let forceNew = false;
  let forceNewForKH = "";
  let restoreDraft = false;

  // In-memory working draft state
  let draftStops = [];
  let draftQuangDuong = 0;
  let draftShapeLT = "";
  let dirty = false;

  // Lookup maps for dynamic computed fields (GioDi, ThanhTienVe, ThanhTienDVDK, TongThanhTien, TrangThai, GhiChu)
  const ddMap = new Map((lu.diemDen || []).map(d => [d.MaDDDV, d]));
  const dvMap = new Map((lu.dvDiKem || []).map(d => [d.MaDVDK, d]));
  const nvNameMap = new Map((lu.nhanVien || []).map(n => [n.MaNV, n.HoTen || `${n.HoNV || ""} ${n.TenNV || ""}`.trim() || n.MaNV]));

  const sanitizeStopV9 = (s) => deriveStopV9(s, ddMap, dvMap);

  const countLineVertices = (wkt) => {
    if (!wkt || typeof wkt !== "string") return 0;
    const m = wkt.match(/LINESTRING\s*\(([^)]+)\)/i);
    if (!m) return 0;
    return m[1].split(",").map(x => x.trim()).filter(Boolean).length;
  };

  if (arg === "RESTORE_DRAFT" && state.draftItinerary) {
    restoreDraft = true;
  } else if (typeof arg === "string" && arg.startsWith("NEW:")) {
    forceNew = true;
    forceNewForKH = arg.slice(4);
    state.draftItinerary = null;
  } else if (typeof arg === "string" && arg) {
    curMa = arg;
    state.draftItinerary = null;
  } else {
    state.draftItinerary = null;
  }

  renderShell(
    {
      title: "Lập & Tối ưu hóa Lịch trình cá nhân",
      sub: "Thiết kế lộ trình tham quan, tối ưu đường đi, đặt dịch vụ đi kèm và dự toán chi phí"
    },
    `<div class="split-itinerary">
      <div class="card">
        <div class="card-title">
          <span class="card-title-left">${ico("route", 16)} Danh sách lịch trình</span>
          <span class="badge badge-blue tabular" id="ltCountBadge">0 LT</span>
        </div>
        <div class="filter-bar">
          <input id="ltTim" placeholder="Tìm mã LT / khách / nhân viên..." style="flex:1;min-width:130px" />
        </div>
        <div class="table-wrap" style="max-height:470px">
          <table class="data-table">
            <thead><tr><th>Mã LT</th><th>Khách hàng</th><th>Thời gian</th><th>Km</th></tr></thead>
            <tbody id="ltTbody"></tbody>
          </table>
        </div>
        <div class="action-row">
          <button class="btn btn-teal btn-sm" id="ltThem">${ico("plus", 14)} Thêm LT</button>
          <button class="btn btn-primary btn-sm" id="ltLuu">${ico("save", 14)} Lưu lịch trình</button>
          <button class="btn btn-outline btn-sm" id="ltHuy" title="Hủy bỏ form chưa lưu">${ico("x", 14)} Hủy bỏ</button>
          ${(!state.session.isGuest) ? `<button class="btn btn-red btn-sm" id="ltXoa">${ico("trash", 14)} Xóa LT</button>` : ""}
        </div>
      </div>

      <div style="display:flex;flex-direction:column;gap:12px">
        <div class="card">
          <div class="card-title">
            <span class="card-title-left">${ico("sliders", 16)} Thông tin lịch trình</span>
            <div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center">
              <span id="ltDirtyBadge" class="badge badge-orange hidden">Chưa lưu vào hệ thống</span>
              <span id="ltDaysBadge" class="badge badge-blue tabular">1 ngày</span>
              <span id="ltShapeBadge" class="badge badge-gray">Chưa tối ưu tuyến</span>
              <span id="ltCostBadge" class="badge badge-teal tabular">Tổng chi phí: 0 đ</span>
            </div>
          </div>

          <div class="form-grid form-grid-3">
            <div class="field" id="ltMaField">
              <label>Mã lịch trình</label>
              <input id="ltMa" ${state.session.isKH ? "readonly" : ""} placeholder="Tự sinh khi lưu" />
            </div>
            <div class="field" id="ltKHField">
              <label>Khách hàng *</label>
              <select id="ltKH" ${state.session.isKH ? "disabled" : ""}>
                ${state.session.isKH ? "" : `<option value="">Chọn khách hàng</option>`}
                ${(lu.khachHang || []).map(k => `<option value="${esc(k.MaKH)}">${esc(k.MaKH)} — ${esc(k.HoTen || `${k.HoKH || ""} ${k.TenKH || ""}`.trim())}</option>`).join("")}
              </select>
            </div>
            <div class="field">
              <label>Nhân viên phụ trách</label>
              <select id="ltNV" ${state.session.isKH ? "disabled" : ""}>
                <option value="">Tự phân công khi lưu</option>
                ${(lu.nhanVien || []).map(n => `<option value="${esc(n.MaNV)}">${esc(n.MaNV)} — ${esc(n.HoTen || `${n.HoNV || ""} ${n.TenNV || ""}`.trim())}</option>`).join("")}
              </select>
            </div>
            <div class="field"><label>Ngày bắt đầu *</label><input id="ltBD" type="date" /></div>
            <div class="field"><label>Ngày kết thúc *</label><input id="ltKT" type="date" /></div>
            <div class="field"><label>Quãng đường tối ưu</label><input id="ltKm" readonly value="0.00 km" /></div>
            <div class="field"><label>Phương tiện (Vận tốc)</label>
              <select id="ltTransport">
                <option value="car">Ô tô / Xe du lịch (28 km/h)</option>
                <option value="motorbike">Xe máy linh hoạt (32 km/h)</option>
                <option value="taxi">Taxi / Grab nhanh (34 km/h)</option>
                <option value="walk">Đi bộ khám phá (5 km/h)</option>
              </select>
            </div>
            <div class="field"><label>Nhịp độ tham quan</label>
              <select id="ltPacing">
                <option value="balanced">Cân bằng + Đúng giờ ăn</option>
                <option value="relaxed">Thư giãn nghỉ dưỡng (+20p)</option>
                <option value="intensive">Khám phá dày đặc (+4p)</option>
              </select>
            </div>
            <div class="field"><label>Trần ngân sách (đ, 0=Không giới hạn)</label><input id="ltMaxBudget" type="number" min="0" step="50000" value="0" placeholder="VD: 1500000" /></div>
          </div>

          <!-- AI Prompt-to-Itinerary & Real-time Weather Strip -->
          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;background:#F0F9FF;border:1px solid #BAE6FD;padding:8px 10px;border-radius:10px;margin:8px 0">
            <input id="aiPromptInput" type="text" placeholder="Tạo lịch trình bằng câu nói AI (vd: 2 ngày cho 2 người ngân sách 2 triệu đi xe máy thích tắm bùn hải sản)" style="flex:1;min-width:220px" />
            <button type="button" class="btn btn-teal btn-sm" id="btnAiBuildTrip">${ico("sparkles", 13)} Tạo bằng AI</button>
          </div>
          <div id="ltWeatherStrip" style="display:none;flex-wrap:wrap;gap:6px;align-items:center;margin-bottom:8px;font-size:12px"></div>

          <!-- Distance, Duration, Ticket Cost & Stop Progress Summary Strip -->
          <div class="budget-meter-card" id="ltSummaryStrip">
            <div class="budget-meter-head">
              <span style="color:var(--text-muted)" id="ltProgressLabel">Tiến độ: 0 / 0 chặng • 1 ngày • Tổng TG tham quan: 0 phút • Quãng đường: 0.00 km</span>
              <span id="ltTicketCostText" class="tabular" style="color:var(--navy-900)">Tổng tiền vé dự kiến: 0 đ</span>
            </div>
            <div class="budget-track">
              <div class="budget-fill" id="ltProgressFill" style="width:0%"></div>
            </div>
          </div>

          <div class="workflow-bar">
            <button class="btn btn-blue btn-sm" id="btnAutoPick">${ico("sparkles", 13)} 1. Tự chọn điểm</button>
            <button class="btn btn-accent btn-sm" id="btnOptimize">${ico("route", 13)} 2. Tối ưu lịch trình</button>
            <button class="btn btn-primary btn-sm" id="btnSuggestDV">${ico("briefcase", 13)} 3. Đăng ký &amp; Đề xuất DV đi kèm</button>
            <button class="btn btn-blue btn-sm" id="btnConflicts">${ico("check", 13)} 4. Kiểm tra XĐ</button>
            <button class="btn btn-red btn-sm" id="btnIncident">${ico("alert", 13)} 5. Báo sự cố</button>
            <button class="btn btn-teal btn-sm" id="btnMapLT" title="Xem bản đồ GIS lộ trình hiện tại">${ico("map", 13)} Bản đồ GIS</button>
            <button class="btn btn-amber btn-sm" id="btnGpsGuideLT" title="Hướng dẫn di chuyển từ vị trí thiết bị hiện tại tới từng ĐĐDV">${ico("gps", 13)} Dẫn đường GPS</button>
            <button class="btn btn-outline btn-sm" id="btnMapKH" title="Xem toàn bộ điểm đến dịch vụ của khách hàng">${ico("compass", 13)} Bản đồ ĐĐDV KH</button>
            <button class="btn btn-outline btn-sm" id="btnPrintLT">${ico("printer", 13)} In / Xuất PDF</button>
            <button class="btn btn-outline btn-sm" id="btnShareQrLT" title="Tạo mã QR chia sẻ lịch trình 1 chạm">${ico("share", 13)} Chia sẻ QR</button>
            <button class="btn btn-outline btn-sm" id="btnExportIcsLT" title="Lưu lịch trình vào Google/Apple Calendar (.ics)">${ico("calendar", 13)} Lịch .ICS</button>
          </div>
        </div>

        <div class="card">
          <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px">
            <div class="tab-bar" style="margin-bottom:0">
              <button type="button" class="tab-btn active" id="tabBtn1">Chi tiết điểm đến (0)</button>
              <button type="button" class="tab-btn" id="tabBtn2">Đăng ký &amp; Đề xuất DV đi kèm (0)</button>
              <button type="button" class="tab-btn" id="tabBtn3">ShapeLT &amp; Tổng hợp (0)</button>
            </div>
            <div class="tab-bar" id="stopViewToggle" style="margin-bottom:0">
              <button type="button" class="tab-btn active" data-vmode="timeline">Dòng thời gian</button>
              <button type="button" class="tab-btn" data-vmode="table">Bảng chi tiết</button>
            </div>
          </div>

          <div id="tabPane1">
            <div class="filter-bar">
              <select id="addStopDD" style="flex:1;min-width:190px">
                ${(lu.diemDen || []).map(d => `<option value="${esc(d.MaDDDV)}">${esc(d.MaDDDV)} — ${esc(d.TenDDDV)} (${esc((d.GioMo || "").slice(0, 5))}–${esc((d.GioDong || "").slice(0, 5))} • ${esc(d.TenXP || d.MaXP)} • ${esc(fmtGiaVe(d.GiaVe))})</option>`).join("")}
              </select>
              <label style="font-size:12px;font-weight:700;color:var(--text-muted)">SL vé:</label>
              <input id="addStopVe" type="number" min="1" value="1" style="width:68px" title="Số lượng vé (SoLuongVeDDDV)" />
              <button class="btn btn-teal btn-sm" id="btnAddStop">${ico("plus", 14)} Thêm điểm</button>
            </div>
            <div id="stopsTimelineWrap" class="day-timeline-wrap"></div>
            <div id="stopsTableWrap" class="table-wrap hidden" style="max-height:390px">
              <table class="data-table">
                <thead>
                  <tr>
                    <th>TT</th><th>Điểm đến</th><th>Ngày</th><th>Giờ đến–đi</th>
                    <th>SL Vé</th><th>Tiền vé</th><th>DV đi kèm</th><th>Tiền DV</th><th>Tổng cộng</th><th>Trạng thái</th><th>Thao tác</th>
                  </tr>
                </thead>
                <tbody id="stopsTbody"></tbody>
              </table>
            </div>
          </div>

          <div id="tabPane2" class="hidden">
            <div style="font-size:12px;color:var(--azure-700);background:var(--azure-50);border:1px solid #BAE6FD;border-radius:8px;padding:8px 11px;margin-bottom:9px">
              <b>Đăng ký &amp; Đề xuất dịch vụ đi kèm:</b> Chọn chặng điểm đến, chọn dịch vụ đối tác phù hợp, nhập số lượng rồi bấm <b>Đăng ký DV</b>.
            </div>
            <div class="card" style="padding:10px 12px;margin-bottom:10px;background:var(--surface-2);border:1px solid var(--border)">
              <div class="form-grid" style="grid-template-columns:1.25fr 1.45fr 0.45fr auto;gap:8px;align-items:end">
                <div class="field">
                  <label>Chặng tham quan *</label>
                  <select id="tab2Stop"></select>
                </div>
                <div class="field">
                  <label>Dịch vụ đi kèm *</label>
                  <select id="tab2Service"></select>
                </div>
                <div class="field">
                  <label>Số lượng DV *</label>
                  <input id="tab2Qty" type="number" min="1" value="1" />
                </div>
                <div style="display:flex;gap:6px;flex-wrap:wrap">
                  <button type="button" class="btn btn-teal btn-sm" id="tab2BookBtn">${ico("plus", 14)} Thêm / Cập nhật DV</button>
                  <button type="button" class="btn btn-red btn-sm hidden" id="tab2UnbookBtn">${ico("trash", 13)} Xóa hết DV chặng này</button>
                </div>
              </div>
              <div id="tab2BookedChips" style="display:flex;flex-wrap:wrap;gap:6px;margin-top:8px"></div>
            </div>
            <div class="filter-bar" style="margin-bottom:8px">
              <select id="tab2ScopeFilter" style="min-width:220px">
                <option value="XP">Gợi ý cùng Xã/Phường với chặng</option>
                <option value="ALL">Toàn bộ đối tác DV đi kèm tại Nha Trang</option>
              </select>
              <span style="font-size:12px;color:var(--text-subtle)">Bấm <b>Đăng ký DV</b> trực tiếp trên dòng bên dưới để gán nhanh vào chặng đang chọn.</span>
            </div>
            <div class="table-wrap" style="max-height:310px">
              <table class="data-table">
                <thead><tr><th>Điểm tham quan</th><th>Xã/Phường</th><th>Dịch vụ đi kèm</th><th>Loại DV</th><th>Khoảng cách</th><th>Đơn giá</th><th>Thao tác</th></tr></thead>
                <tbody id="dvTbody"></tbody>
              </table>
            </div>
            <div class="action-row">
              <button class="btn btn-primary btn-sm" id="btnAddDvInline">${ico("briefcase", 14)} Mở hộp thoại Đăng ký &amp; Lọc chi tiết</button>
              <button class="btn btn-blue btn-sm" id="btnPrintCostEstimate">${ico("printer", 14)} Xem / In Phiếu dự toán chi phí</button>
              ${state.session.isAdmin ? `<button type="button" class="btn btn-outline btn-sm" id="tab2NewPartnerBtn">${ico("plus", 14)} Thêm đối tác DV mới</button>` : ""}
            </div>
          </div>

          <div id="tabPane3" class="hidden">
            <div class="field" style="margin-bottom:10px">
              <label>Chuỗi hình học tuyến Polyline WKT (ShapeLT — chỉ đọc)</label>
              <input id="ltShape" readonly style="font-family:monospace;font-size:12px" />
            </div>
            <div class="table-wrap" style="max-height:230px">
              <table class="data-table">
                <thead><tr><th>TT</th><th>Chặng (MaDDDV)</th><th>Ngày</th><th>Trạng thái (tính)</th><th>Tóm tắt Vé &amp; DV (GhiChu tính)</th></tr></thead>
                <tbody id="incTbody"></tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>`
  );

  const switchTab = (idx) => {
    activeTab = idx;
    [1, 2, 3].forEach(i => {
      document.getElementById("tabBtn" + i).classList.toggle("active", i === idx);
      document.getElementById("tabPane" + i).classList.toggle("hidden", i !== idx);
    });
    document.getElementById("stopViewToggle").classList.toggle("hidden", idx !== 1);
  };
  [1, 2, 3].forEach(i => { document.getElementById("tabBtn" + i).onclick = () => switchTab(i); });

  document.querySelectorAll("#stopViewToggle [data-vmode]").forEach(btn => {
    btn.onclick = () => {
      stopViewMode = btn.dataset.vmode;
      document.querySelectorAll("#stopViewToggle [data-vmode]").forEach(b => b.classList.toggle("active", b === btn));
      document.getElementById("stopsTimelineWrap").classList.toggle("hidden", stopViewMode !== "timeline");
      document.getElementById("stopsTableWrap").classList.toggle("hidden", stopViewMode !== "table");
    };
  });

  const setCodeVisibility = (showCode) => {
    const maField = document.getElementById("ltMaField");
    const khField = document.getElementById("ltKHField");
    if (maField) maField.classList.toggle("hidden", !showCode);
    if (khField) khField.classList.toggle("col-span-2", !showCode);
  };

  const setDirty = (flag) => {
    dirty = Boolean(flag);
    const dBadge = document.getElementById("ltDirtyBadge");
    if (dBadge) dBadge.classList.toggle("hidden", !dirty);
  };

  const collectHeader = () => ({
    MaLT: document.getElementById("ltMa").value.trim(),
    MaKH: document.getElementById("ltKH").value,
    MaNV: document.getElementById("ltNV").value,
    NgayBD: document.getElementById("ltBD").value,
    NgayKT: document.getElementById("ltKT").value,
    QuangDuong: Number(draftQuangDuong || 0),
    ShapeLT: draftShapeLT || ""
  });

  const computeTongTienVe = () =>
    draftStops.reduce((sum, s) => sum + Number(sanitizeStopV9(s).ThanhTienVe || 0), 0);

  const computeTongTienDVDK = () =>
    draftStops.reduce((sum, s) => sum + Number(sanitizeStopV9(s).ThanhTienDVDK || 0), 0);

  const computeTongChiPhi = () => computeTongTienVe() + computeTongTienDVDK();

  const computeTongThoiGianThamQuan = () =>
    draftStops.reduce((sum, s) => sum + Number(sanitizeStopV9(s).ThoiLuongThamQuan || 60), 0);

  const computeSameWardSuggestions = (stops) => {
    const active = (stops || []);
    const wards = new Set(active.map(s => s.MaXP || ddMap.get(s.MaDDDV)?.MaXP).filter(Boolean));
    if (!wards.size) return [];
    const results = [];
    (lu.dvDiKem || []).forEach(dv => {
      if (!wards.has(dv.MaXP)) return;
      const dvPt = extractPointLatLng(dv, "ShapeDVDK");
      let bestStop = null;
      let bestKm = null;
      active.forEach(st => {
        const stXP = st.MaXP || ddMap.get(st.MaDDDV)?.MaXP;
        if (stXP !== dv.MaXP) return;
        const stPt = extractPointLatLng(st, "ShapeDDDV") || extractPointLatLng(ddMap.get(st.MaDDDV), "ShapeDDDV");
        const km = (dvPt && stPt) ? calcHaversineKm(stPt.lat, stPt.lng, dvPt.lat, dvPt.lng) : 0;
        if (bestKm === null || km < bestKm) {
          bestKm = km;
          bestStop = st;
        }
      });
      results.push({
        MaDDDV: bestStop?.MaDDDV || "",
        TenDDDV: bestStop?.TenDDDV || ddMap.get(bestStop?.MaDDDV)?.TenDDDV || "",
        MaXP: dv.MaXP,
        TenXP: dv.TenXP || "",
        MaDVDK: dv.MaDVDK,
        TenDVDK: dv.TenDVDK,
        MaLoaiDVDK: dv.MaLoaiDVDK,
        TenLoaiDVDK: dv.TenLoaiDVDK || "",
        ChiPhi: Number(dv.ChiPhi || 0),
        KhoangCachKm: bestKm ?? 0
      });
    });
    return results.sort((a, b) => a.KhoangCachKm - b.KhoangCachKm || a.ChiPhi - b.ChiPhi);
  };

  const renderSummaryStrip = () => {
    const totalTicket = computeTongTienVe();
    const totalDv = computeTongTienDVDK();
    const totalCost = totalTicket + totalDv;
    const totalMins = computeTongThoiGianThamQuan();
    const soNgay = calcSoNgay(document.getElementById("ltBD")?.value, document.getElementById("ltKT")?.value);
    const normalized = draftStops.map(sanitizeStopV9);
    const doneStops = normalized.filter(s => s.TrangThai === "Đã tham quan").length;
    const pct = normalized.length > 0 ? Math.round((doneStops / normalized.length) * 100) : 0;

    document.getElementById("ltKm").value = `${Number(draftQuangDuong || 0).toFixed(2)} km`;
    const daysBadge = document.getElementById("ltDaysBadge");
    if (daysBadge) daysBadge.textContent = `${soNgay} ngày`;
    document.getElementById("ltCostBadge").textContent = `Tổng chi phí: ${fmtMoney(totalCost)}`;
    document.getElementById("ltTicketCostText").textContent =
      `Vé: ${fmtMoney(totalTicket)} • DV đi kèm: ${fmtMoney(totalDv)} • Tổng: ${fmtMoney(totalCost)}`;
    document.getElementById("ltProgressLabel").textContent =
      `Tiến độ: ${doneStops} / ${normalized.length} chặng • ${soNgay} ngày • TG tham quan: ${totalMins} phút • Quãng đường: ${Number(draftQuangDuong || 0).toFixed(2)} km`;

    const fillEl = document.getElementById("ltProgressFill");
    if (fillEl) {
      fillEl.style.width = `${normalized.length ? Math.max(pct, draftShapeLT ? 20 : 8) : 0}%`;
    }

    const vCount = countLineVertices(draftShapeLT);
    const shBadge = document.getElementById("ltShapeBadge");
    if (shBadge) {
      if (vCount >= 2) {
        shBadge.textContent = `ShapeLT: LINESTRING (${vCount} đỉnh)`;
        shBadge.className = "badge badge-teal tabular";
      } else {
        shBadge.textContent = "Chưa sinh ShapeLT";
        shBadge.className = "badge badge-gray";
      }
    }
  };

  const openEditStopModal = (maDD) => {
    const rawStop = draftStops.find(x => x.MaDDDV === maDD);
    if (!rawStop) return;
    const st = sanitizeStopV9(rawStop);
    const bd = document.getElementById("ltBD").value || "";
    const kt = document.getElementById("ltKT").value || "";
    const stopXP = st.MaXP || ddMap.get(st.MaDDDV)?.MaXP || "";
    const sortedDvList = [...(lu.dvDiKem || [])].sort((a, b) => {
      const aSame = a.MaXP === stopXP ? 0 : 1;
      const bSame = b.MaXP === stopXP ? 0 : 1;
      return aSame - bSame || Number(a.ChiPhi || 0) - Number(b.ChiPhi || 0);
    });
    let modalDvList = (st.dvDiKems || []).map(x => ({ ...x }));

    showModal({
      title: `Chỉnh sửa chặng [${st.TenDDDV || st.MaDDDV}]`,
      bodyHtml: `
        <div class="form-grid">
          <div class="field"><label>Thứ tự *</label><input id="edStopTT" type="number" min="1" value="${esc(st.ThuTu || 1)}" /></div>
          <div class="field"><label>Số lượng vé *</label><input id="edStopVe" type="number" min="1" value="${esc(st.SoLuongVeDDDV || 1)}" /></div>
          <div class="field"><label>Ngày tham quan</label><input id="edStopDate" type="date" min="${esc(bd)}" max="${esc(kt)}" value="${esc((st.NgayThamQuan || bd || "").slice(0, 10))}" /></div>
          <div class="field"><label>Giờ đến</label><input id="edStopTime" type="time" value="${esc((st.GioDen || "").slice(0, 5))}" /></div>
        </div>
        <div style="margin-top:10px;padding:10px 12px;border-radius:8px;background:var(--surface-2);border:1px solid var(--border)">
          <div style="font-size:12px;font-weight:700;color:var(--navy-900);margin-bottom:6px">Dịch vụ đi kèm cho điểm đến này (có thể thuê nhiều DV):</div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-bottom:8px">
            <select id="edStopAddDV" style="flex:1;min-width:190px">
              ${sortedDvList.map(dv => `<option value="${esc(dv.MaDVDK)}">${dv.MaXP === stopXP ? "★ " : ""}${esc(dv.TenDVDK)} • ${fmtMoney(dv.ChiPhi || 0)}</option>`).join("")}
            </select>
            <input id="edStopAddSL" type="number" min="1" value="1" style="width:72px" title="Số lượng dịch vụ" />
            <button type="button" class="btn btn-teal btn-sm" id="edStopAddDvBtn">${ico("plus", 13)} Thêm DV</button>
          </div>
          <div id="edStopDvList" style="display:flex;flex-direction:column;gap:6px"></div>
        </div>
        <div id="edStopCalcPreview" style="margin-top:10px;padding:10px 12px;border-radius:8px;background:var(--surface-2);border:1px solid var(--border);font-size:12px;line-height:1.55"></div>`,
      footHtml: `
        <button class="btn btn-primary" id="edStopSave">${ico("check", 14)} Cập nhật bản nháp</button>
        <button class="btn btn-outline" onclick="closeModal()">Hủy</button>`
    });

    const syncStopCalcPreview = () => {
      const sim = sanitizeStopV9({
        ...st,
        ThuTu: Number(document.getElementById("edStopTT").value || 1),
        NgayThamQuan: document.getElementById("edStopDate").value,
        GioDen: document.getElementById("edStopTime").value,
        SoLuongVeDDDV: Math.max(1, parseInt(document.getElementById("edStopVe").value || "1", 10) || 1),
        dvDiKems: modalDvList
      });
      document.getElementById("edStopCalcPreview").innerHTML = `
        <div><b>Thuộc tính suy diễn động (Query):</b> ${statusBadge(sim.TrangThai)} &nbsp;•&nbsp; Giờ đi: <b class="tabular">${esc(sim.GioDi || "—")}</b></div>
        <div>Tiền vé (ThanhTienVe): <b class="tabular">${fmtMoney(sim.ThanhTienVe)}</b> &nbsp;|&nbsp; Tiền DV (ThanhTienDVDK): <b class="tabular">${fmtMoney(sim.ThanhTienDVDK)}</b> &nbsp;|&nbsp; Tổng (TongThanhTien): <b class="tabular" style="color:var(--teal-600)">${fmtMoney(sim.TongThanhTien)}</b></div>
        <div style="color:var(--text-subtle)">GhiChu tính: <i>${esc(sim.GhiChu)}</i></div>`;
    };

    const renderModalDvList = () => {
      const host = document.getElementById("edStopDvList");
      if (!host) return;
      host.innerHTML = modalDvList.length === 0
        ? `<div style="font-size:12px;color:var(--text-subtle)">Chưa chọn dịch vụ đi kèm nào.</div>`
        : modalDvList.map(x => {
            const lk = dvMap.get(x.MaDVDK) || {};
            const phi = Number(x.ChiPhi ?? x.DonGiaDVDK ?? lk.ChiPhi ?? 0);
            const q = Math.max(1, parseInt(x.SoLuongDVDK || 1, 10) || 1);
            return `
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 8px;border-radius:6px;background:var(--surface);border:1px solid var(--border)">
                <div style="font-size:12px;min-width:0;flex:1">
                  <b>${esc(x.TenDVDK || lk.TenDVDK || x.MaDVDK)}</b>
                  <span style="color:var(--text-subtle)"> (${fmtMoney(phi)}/đv)</span>
                </div>
                <div style="display:flex;align-items:center;gap:6px">
                  <input type="number" min="1" value="${q}" data-ed-dv-qty="${esc(x.MaDVDK)}" style="width:62px" />
                  <span class="tabular" style="font-size:12px;font-weight:700;color:var(--teal-600);min-width:74px;text-align:right">${fmtMoney(q * phi)}</span>
                  <button type="button" class="btn btn-red btn-xs" data-ed-dv-del="${esc(x.MaDVDK)}">✕</button>
                </div>
              </div>`;
          }).join("");
      host.querySelectorAll("[data-ed-dv-qty]").forEach(inp => {
        inp.oninput = inp.onchange = () => {
          const item = modalDvList.find(d => d.MaDVDK === inp.dataset.edDvQty);
          if (!item) return;
          const v = parseInt(inp.value || "1", 10);
          if (v > 0) { item.SoLuongDVDK = v; renderModalDvList(); syncStopCalcPreview(); }
        };
      });
      host.querySelectorAll("[data-ed-dv-del]").forEach(btn => {
        btn.onclick = () => {
          modalDvList = modalDvList.filter(d => d.MaDVDK !== btn.dataset.edDvDel);
          renderModalDvList();
          syncStopCalcPreview();
        };
      });
    };

    document.getElementById("edStopAddDvBtn").onclick = () => {
      const ma = document.getElementById("edStopAddDV").value;
      const q = parseInt(document.getElementById("edStopAddSL").value || "1", 10);
      if (!ma) return;
      if (!Number.isInteger(q) || q <= 0) { showToast("R15: Số lượng DV đi kèm phải > 0!", "err"); return; }
      const lk = dvMap.get(ma) || {};
      const ex = modalDvList.find(d => d.MaDVDK === ma);
      if (ex) ex.SoLuongDVDK = q;
      else modalDvList.push({ MaDVDK: ma, TenDVDK: lk.TenDVDK || ma, TenLoaiDVDK: lk.TenLoaiDVDK || "", ChiPhi: Number(lk.ChiPhi || 0), DonGiaDVDK: Number(lk.ChiPhi || 0), SoLuongDVDK: q });
      renderModalDvList();
      syncStopCalcPreview();
    };

    ["edStopTT", "edStopVe", "edStopDate", "edStopTime"].forEach(id => {
      const el = document.getElementById(id);
      if (el) {
        el.addEventListener("input", syncStopCalcPreview);
        el.addEventListener("change", syncStopCalcPreview);
      }
    });
    renderModalDvList();
    syncStopCalcPreview();

    document.getElementById("edStopSave").onclick = async () => {
      const nextTT = Number(document.getElementById("edStopTT").value || 0);
      const nextVe = Number(document.getElementById("edStopVe").value || 0);
      if (!Number.isInteger(nextTT) || nextTT <= 0) {
        showToast("R11: Thứ tự (ThuTu) phải là số nguyên > 0!", "err");
        return;
      }
      if (!Number.isInteger(nextVe) || nextVe <= 0) {
        showToast("R12: Số lượng vé (SoLuongVeDDDV) phải là số nguyên > 0!", "err");
        return;
      }
      if (modalDvList.some(d => !Number.isInteger(Number(d.SoLuongDVDK)) || Number(d.SoLuongDVDK) <= 0)) {
        showToast("R15: Số lượng mỗi dịch vụ đi kèm (SoLuongDVDK) phải > 0!", "err");
        return;
      }
      if (draftStops.some(x => x.MaDDDV !== maDD && Number(x.ThuTu) === nextTT)) {
        showToast("R13: Thứ tự (ThuTu) không được trùng với chặng khác trong lịch trình!", "err");
        return;
      }
      rawStop.ThuTu = nextTT;
      rawStop.NgayThamQuan = document.getElementById("edStopDate").value;
      rawStop.GioDen = document.getElementById("edStopTime").value;
      rawStop.SoLuongVeDDDV = nextVe;
      rawStop.dvDiKems = modalDvList.map(d => ({ ...d }));
      Object.assign(rawStop, sanitizeStopV9(rawStop));
      draftStops.sort((a, b) => Number(a.ThuTu || 999) - Number(b.ThuTu || 999));
      closeModal();
      try {
        const rc = await api("POST", "/api/itineraries/preview/recalc", { itinerary: collectHeader(), stops: draftStops });
        draftStops = (rc.stops || draftStops).map(sanitizeStopV9);
        draftQuangDuong = Number(rc.quangDuong ?? draftQuangDuong);
        draftShapeLT = rc.shapeLT ?? draftShapeLT;
      } catch {}
      setDirty(true);
      renderDraftTables();
    };
  };

  const deleteStopDraft = async (maDD) => {
    if (!confirm("Xóa điểm đến này khỏi bản nháp lịch trình?")) return;
    try {
      draftStops = draftStops.filter(x => x.MaDDDV !== maDD);
      try {
        const rc = await api("POST", "/api/itineraries/preview/recalc", { itinerary: collectHeader(), stops: draftStops });
        draftStops = (rc.stops || draftStops).map(sanitizeStopV9);
        draftQuangDuong = Number(rc.quangDuong ?? draftQuangDuong);
        draftShapeLT = rc.shapeLT ?? draftShapeLT;
      } catch {}
      setDirty(true);
      renderDraftTables();
      showToast("Đã bỏ điểm đến trên bản nháp (bấm Lưu lịch trình để lưu vào CSDL).", "ok");
    } catch (e) { showToast(e.message, "err"); }
  };

  const renderDraftTables = () => {
    draftStops = draftStops.map(sanitizeStopV9);
    document.getElementById("ltShape").value = draftShapeLT || "(Chưa sinh LINESTRING — hãy bấm 2. Tối ưu lịch trình)";
    renderSummaryStrip();

    const wardSugs = computeSameWardSuggestions(draftStops);
    const bookedCount = draftStops.reduce((sum, x) => sum + (Array.isArray(x.dvDiKems) ? x.dvDiKems.length : (x.MaDVDK ? 1 : 0)), 0);
    document.getElementById("tabBtn1").textContent = `Chi tiết điểm đến (${draftStops.length})`;
    document.getElementById("tabBtn2").textContent = `Đăng ký & Đề xuất DV đi kèm (${wardSugs.length})`;
    document.getElementById("tabBtn3").textContent = `ShapeLT & Tổng hợp (${bookedCount} DV)`;

    // Visual Day-by-Day Stop Timeline (SPEC v9 ChiTietLichTrinh)
    const tlWrap = document.getElementById("stopsTimelineWrap");
    if (draftStops.length === 0) {
      tlWrap.innerHTML = `<div style="padding:20px;text-align:center;color:var(--text-subtle);border:1px dashed var(--border-strong);border-radius:8px">Chưa có điểm đến nào. Bấm <b>1. Tự chọn điểm</b> hoặc chọn điểm ở trên.</div>`;
    } else {
      const grouped = new Map();
      draftStops.forEach(s => {
        const key = s.NgayThamQuan ? fmtDateVn(s.NgayThamQuan) : "Chưa xếp ngày/giờ (hãy bấm 2. Tối ưu lịch trình)";
        if (!grouped.has(key)) grouped.set(key, []);
        grouped.get(key).push(s);
      });
      let dayCounter = 0;
      tlWrap.innerHTML = [...grouped.entries()].map(([dayLabel, stops]) => {
        dayCounter++;
        const dayKm = stops.reduce((sum, x) => sum + Number(x.KhoangCach || 0), 0).toFixed(2);
        const dayTotal = stops.reduce((sum, x) => sum + Number(x.TongThanhTien || 0), 0);
        return `
          <div class="day-group-card">
            <div class="day-group-head">
              <span>${ico("calendar", 13)} Ngày ${dayCounter}: ${esc(dayLabel)}</span>
              <span class="badge badge-blue tabular">${stops.length} điểm • ${dayKm} km • Tổng: ${fmtMoney(dayTotal)}</span>
            </div>
            <div class="day-stop-list">
              ${stops.map(s => {
                const gioDen = (s.GioDen || "").slice(0, 5);
                return `
                  <div class="stop-timeline-item">
                    <div style="display:flex;align-items:center;gap:10px;min-width:0">
                      <div class="stop-num-badge">${esc(s.ThuTu || "•")}</div>
                      <div style="min-width:0">
                        <div style="font-weight:700;color:var(--navy-900);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">
                          ${esc(s.TenDDDV || s.MaDDDV)}
                          <span style="font-size:11px;font-weight:600;color:var(--text-subtle)">(${esc(s.MaDDDV)})</span>
                        </div>
                        <div style="font-size:11.5px;color:var(--text-subtle)">
                          ${gioDen ? `<b style="color:var(--azure-700)">${esc(gioDen)}${s.GioDi ? `–${esc(s.GioDi)}` : ""}</b> • ` : ""}${esc(s.TenLoaiDDDV || "")} • ${Number(s.KhoangCach || 0).toFixed(2)} km • Vé ×${s.SoLuongVeDDDV}: <b style="color:var(--teal-600)">${fmtMoney(s.ThanhTienVe)}</b>
                          ${(s.dvDiKems && s.dvDiKems.length) ? `<div style="margin-top:2px;color:var(--navy-800)">+ DV (${s.dvDiKems.length}): ${s.dvDiKems.map(x => `<b>${esc(x.TenDVDK)}</b> ×${x.SoLuongDVDK}`).join(", ")} = <b style="color:var(--azure-700)">${fmtMoney(s.ThanhTienDVDK)}</b> • Tổng: <b>${fmtMoney(s.TongThanhTien)}</b></div>` : ""}
                        </div>
                      </div>
                    </div>
                    <div style="display:flex;align-items:center;gap:5px;flex-shrink:0">
                      ${statusBadge(s.TrangThai)}
                      <button type="button" class="btn btn-ghost btn-xs" data-tl-edit="${esc(s.MaDDDV)}" title="Sửa ThuTu, NgayThamQuan, GioDen, SoLuongVeDDDV, MaDVDK">${ico("edit", 12)}</button>
                      <button type="button" class="btn btn-outline btn-xs" data-tl-book="${esc(s.MaDDDV)}" title="Đặt dịch vụ đi kèm cho chặng này">Đặt DV</button>
                      <button type="button" class="btn btn-red btn-xs" data-tl-del="${esc(s.MaDDDV)}">✕</button>
                    </div>
                  </div>`;
              }).join("")}
            </div>
          </div>`;
      }).join("");
      tlWrap.querySelectorAll("[data-tl-edit]").forEach(b => b.onclick = () => openEditStopModal(b.dataset.tlEdit));
      tlWrap.querySelectorAll("[data-tl-book]").forEach(b => b.onclick = () => launchDraftServiceModal(b.dataset.tlBook));
      tlWrap.querySelectorAll("[data-tl-del]").forEach(b => b.onclick = () => deleteStopDraft(b.dataset.tlDel));
    }

    // Tab 1 Table (SPEC v9: 8 cols + computed GioDi, ThanhTienVe, ThanhTienDVDK, TongThanhTien, TrangThai)
    const stb = document.getElementById("stopsTbody");
    stb.innerHTML = draftStops.length === 0
      ? `<tr><td colspan="11" style="text-align:center;color:var(--text-subtle);padding:14px">Chưa có điểm đến nào. Bấm "1. Tự chọn điểm" hoặc chọn thêm điểm ở trên.</td></tr>`
      : draftStops.map(s => `
            <tr>
              <td><b>${esc(s.ThuTu || "")}</b></td>
              <td><b>${esc(s.TenDDDV || s.MaDDDV)}</b><div style="font-size:11px;color:var(--text-subtle)">${esc(s.MaDDDV)} • ${esc(s.TenXP || "")}</div></td>
              <td class="tabular">${fmtDateVn(s.NgayThamQuan)}</td>
              <td class="tabular">${esc((s.GioDen || "").slice(0, 5))}${s.GioDi ? `–${esc(s.GioDi)}` : ""}</td>
              <td class="tabular"><b>${esc(s.SoLuongVeDDDV)}</b><div style="font-size:10.5px;color:var(--text-subtle)">×${esc(fmtGiaVe(s.GiaVe))}</div></td>
              <td class="tabular"><b>${fmtMoney(s.ThanhTienVe)}</b></td>
              <td style="font-size:12px">${(s.dvDiKems && s.dvDiKems.length) ? s.dvDiKems.map(x => `<div><b>${esc(x.TenDVDK)}</b> <span style="font-size:10.5px;color:var(--text-subtle)">×${esc(x.SoLuongDVDK)} (${fmtMoney(x.DonGiaDVDK)})</span></div>`).join("") : "—"}</td>
              <td class="tabular">${(s.dvDiKems && s.dvDiKems.length) ? `<b>${fmtMoney(s.ThanhTienDVDK)}</b>` : "—"}</td>
              <td class="tabular"><b style="color:var(--teal-600)">${fmtMoney(s.TongThanhTien)}</b></td>
              <td>${statusBadge(s.TrangThai)}</td>
              <td style="white-space:nowrap">
                <button class="btn btn-outline btn-xs" data-edit-stop="${esc(s.MaDDDV)}" title="Sửa chặng">Sửa</button>
                <button class="btn btn-blue btn-xs" data-book-stop="${esc(s.MaDDDV)}">Đặt DV</button>
                <button class="btn btn-red btn-xs" data-del-stop="${esc(s.MaDDDV)}">✕</button>
              </td>
            </tr>`).join("");

    stb.querySelectorAll("[data-edit-stop]").forEach(b => b.onclick = () => openEditStopModal(b.dataset.editStop));
    stb.querySelectorAll("[data-book-stop]").forEach(b => b.onclick = () => launchDraftServiceModal(b.dataset.bookStop));
    stb.querySelectorAll("[data-del-stop]").forEach(b => b.onclick = () => deleteStopDraft(b.dataset.delStop));

    // Tab 2 (Inline multi-DVDK registration controls + Same-ward / All DVDiKem table)
    const tab2StopSel = document.getElementById("tab2Stop");
    const tab2SvcSel = document.getElementById("tab2Service");
    const tab2QtyEl = document.getElementById("tab2Qty");
    const tab2UnbookBtn = document.getElementById("tab2UnbookBtn");
    const tab2ChipsEl = document.getElementById("tab2BookedChips");
    const tab2ScopeEl = document.getElementById("tab2ScopeFilter");

    const prevTab2Stop = tab2StopSel ? tab2StopSel.value : "";
    if (tab2StopSel) {
      tab2StopSel.innerHTML = draftStops.length
        ? draftStops.map(s => `<option value="${esc(s.MaDDDV)}">${esc(s.ThuTu || "•")}. ${esc(s.TenDDDV || s.MaDDDV)} (${esc(s.TenXP || s.MaXP)})${s.dvDiKems?.length ? ` • ${s.dvDiKems.length} DV (×${s.SoLuongDVDK || 1})` : ""}</option>`).join("")
        : `<option value="">(Chưa có điểm đến — thêm điểm ở Tab 1 trước)</option>`;
      if (prevTab2Stop && draftStops.some(s => s.MaDDDV === prevTab2Stop)) tab2StopSel.value = prevTab2Stop;
    }

    const syncTab2ServiceSelect = () => {
      if (!tab2StopSel || !tab2SvcSel) return;
      const selStop = draftStops.find(s => s.MaDDDV === tab2StopSel.value) || draftStops[0];
      const stopXP = selStop ? (selStop.MaXP || ddMap.get(selStop.MaDDDV)?.MaXP || "") : "";
      const sortedAll = [...(lu.dvDiKem || [])].sort((a, b) => {
        const sa = stopXP && a.MaXP === stopXP ? 0 : 1;
        const sb = stopXP && b.MaXP === stopXP ? 0 : 1;
        return sa - sb || Number(a.ChiPhi || 0) - Number(b.ChiPhi || 0);
      });
      const prevSvc = tab2SvcSel.value || (selStop?.dvDiKems?.[0]?.MaDVDK || "");
      tab2SvcSel.innerHTML = sortedAll.length
        ? sortedAll.map(dv => `<option value="${esc(dv.MaDVDK)}">${stopXP && dv.MaXP === stopXP ? "★ " : ""}${esc(dv.TenDVDK)} • ${fmtMoney(dv.ChiPhi || 0)}</option>`).join("")
        : `<option value="">(Chưa có đối tác)</option>`;
      if (prevSvc && sortedAll.some(x => x.MaDVDK === prevSvc)) tab2SvcSel.value = prevSvc;
      const matchExisting = selStop?.dvDiKems?.find(x => x.MaDVDK === tab2SvcSel.value);
      if (tab2QtyEl) {
        tab2QtyEl.disabled = !tab2SvcSel.value;
        tab2QtyEl.value = matchExisting?.SoLuongDVDK || 1;
      }
      const hasDvs = Boolean(selStop && selStop.dvDiKems && selStop.dvDiKems.length > 0);
      if (tab2UnbookBtn) tab2UnbookBtn.classList.toggle("hidden", !hasDvs);
      if (tab2ChipsEl) {
        tab2ChipsEl.innerHTML = hasDvs
          ? `<span style="font-size:11.5px;font-weight:700;color:var(--navy-900);align-self:center">Đang thuê tại chặng (${selStop.dvDiKems.length}):</span>` +
            selStop.dvDiKems.map(x => `
              <span class="badge badge-teal" style="display:inline-flex;align-items:center;gap:5px;padding:4px 8px">
                <span>${esc(x.TenDVDK)} ×${x.SoLuongDVDK} (${fmtMoney(x.ThanhTienDVDK)})</span>
                <button type="button" data-tab2-rem="${esc(x.MaDVDK)}" style="border:none;background:transparent;color:inherit;cursor:pointer;font-weight:800;padding:0 2px" title="Bỏ DV này">✕</button>
              </span>`).join("")
          : `<span style="font-size:11.5px;color:var(--text-subtle)">Chặng này chưa đặt dịch vụ đi kèm nào — bạn có thể thêm nhiều DV cùng lúc.</span>`;
        tab2ChipsEl.querySelectorAll("[data-tab2-rem]").forEach(btn => {
          btn.onclick = () => applyTab2Book(selStop.MaDDDV, btn.dataset.tab2Rem, null, "remove");
        });
      }
    };
    syncTab2ServiceSelect();

    const applyTab2Book = async (maDD, maDV, rawQty, action = "upsert") => {
      if (!maDD) { showToast("Vui lòng thêm ít nhất 1 điểm đến vào lịch trình trước khi đăng ký DV đi kèm!", "err"); return; }
      const st = draftStops.find(x => x.MaDDDV === maDD);
      if (!st) { showToast("Không tìm thấy chặng điểm đến trong lịch trình.", "err"); return; }
      const act = String(action || "upsert").toLowerCase();
      const qty = (act === "upsert" && maDV) ? parseInt(rawQty || "1", 10) : null;
      if (act === "upsert" && maDV && (!Number.isInteger(qty) || qty <= 0)) {
        showToast("R15: Số lượng dịch vụ đi kèm (SoLuongDVDK) phải là số nguyên > 0!", "err");
        return;
      }
      const prevSnapshot = {
        dvDiKems: (st.dvDiKems || []).map(x => ({ ...x })),
        MaDVDK: st.MaDVDK || null,
        SoLuongDVDK: st.SoLuongDVDK ?? null
      };
      let nextList = (st.dvDiKems || []).map(x => ({ ...x }));
      if (act === "clear" || (act === "upsert" && !maDV)) {
        nextList = [];
      } else if (act === "remove") {
        nextList = maDV ? nextList.filter(x => x.MaDVDK !== maDV) : [];
      } else if (maDV) {
        const dvObj = dvMap.get(maDV) || {};
        const idx = nextList.findIndex(x => x.MaDVDK === maDV);
        const item = { MaDVDK: maDV, TenDVDK: dvObj.TenDVDK || maDV, TenLoaiDVDK: dvObj.TenLoaiDVDK || "", ChiPhi: Number(dvObj.ChiPhi || 0), DonGiaDVDK: Number(dvObj.ChiPhi || 0), SoLuongDVDK: qty };
        if (idx >= 0) nextList[idx] = item;
        else nextList.push(item);
      }
      st.dvDiKems = nextList;
      Object.assign(st, sanitizeStopV9(st));
      const persistDirect = Boolean(!isNew && curMa && !dirty);
      if (!persistDirect) setDirty(true);
      renderDraftTables();
      const dvObj = maDV ? dvMap.get(maDV) : null;

      if (persistDirect) {
        showToast(
          act === "clear" ? `Đã xóa toàn bộ DV đi kèm khỏi chặng ${maDD}.`
            : act === "remove" ? `Đã bỏ [${dvObj?.TenDVDK || maDV}] khỏi chặng ${maDD}.`
              : `Đã thêm/cập nhật [${dvObj?.TenDVDK || maDV}] ×${qty} — tổng chi phí cập nhật ngay.`,
          "ok"
        );
        try {
          await api("POST", `/api/itineraries/${encodeURIComponent(curMa)}/book-service`, {
            action: act,
            maDDDV: maDD, MaDDDV: maDD,
            maDVDK: maDV || null, MaDVDK: maDV || null,
            soLuongDVDK: qty, SoLuongDVDK: qty
          });
        } catch (err) {
          st.dvDiKems = prevSnapshot.dvDiKems;
          st.MaDVDK = prevSnapshot.MaDVDK;
          st.SoLuongDVDK = prevSnapshot.SoLuongDVDK;
          Object.assign(st, sanitizeStopV9(st));
          renderDraftTables();
          showToast(err.message, "err");
        }
        return;
      }
      showToast(
        act === "clear" || act === "remove" ? `Đã gỡ dịch vụ trên bản nháp (bấm Lưu lịch trình để ghi CSDL).`
          : `Đã thêm [${dvObj?.TenDVDK || maDV}] ×${qty} (bấm Lưu lịch trình để ghi CSDL).`,
        "ok"
      );
    };

    if (tab2StopSel) tab2StopSel.onchange = () => { syncTab2ServiceSelect(); renderTab2Rows(); };
    if (tab2SvcSel) tab2SvcSel.onchange = () => {
      const selStop = draftStops.find(s => s.MaDDDV === tab2StopSel.value);
      const ex = selStop?.dvDiKems?.find(x => x.MaDVDK === tab2SvcSel.value);
      if (tab2QtyEl) {
        tab2QtyEl.disabled = !tab2SvcSel.value;
        if (ex) tab2QtyEl.value = ex.SoLuongDVDK;
      }
    };
    const tab2BookBtn = document.getElementById("tab2BookBtn");
    if (tab2BookBtn) tab2BookBtn.onclick = () => applyTab2Book(tab2StopSel.value, tab2SvcSel.value, tab2QtyEl?.value || 1, "upsert");
    if (tab2UnbookBtn) tab2UnbookBtn.onclick = () => applyTab2Book(tab2StopSel.value, null, null, "clear");

    const renderTab2Rows = () => {
      const scopeVal = tab2ScopeEl ? tab2ScopeEl.value : "XP";
      const selStop = draftStops.find(s => s.MaDDDV === tab2StopSel?.value) || draftStops[0];
      const rows = scopeVal === "ALL"
        ? (lu.dvDiKem || []).map(dv => ({
            MaDDDV: tab2StopSel?.value || (draftStops[0]?.MaDDDV || ""),
            TenDDDV: (draftStops.find(s => s.MaDDDV === (tab2StopSel?.value || ""))?.TenDDDV) || "Áp dụng chặng đang chọn",
            MaXP: dv.MaXP, TenXP: dv.TenXP || dv.MaXP,
            MaDVDK: dv.MaDVDK, TenDVDK: dv.TenDVDK,
            TenLoaiDVDK: dv.TenLoaiDVDK || dv.MaLoaiDVDK,
            ChiPhi: Number(dv.ChiPhi || 0), KhoangCachKm: null
          }))
        : wardSugs;

      const dtb = document.getElementById("dvTbody");
      dtb.innerHTML = rows.length === 0
        ? `<tr><td colspan="7" style="text-align:center;color:var(--text-subtle);padding:14px">${draftStops.length ? "Không có đối tác cùng Xã/Phường. Hãy chuyển bộ lọc sang 'Toàn bộ đối tác DV đi kèm tại Nha Trang'." : "Chưa có gợi ý cùng Xã/Phường (hãy thêm điểm đến ở Tab 1 hoặc chuyển sang 'Toàn bộ đối tác DV')."}</td></tr>`
        : rows.map(dv => {
            const targetStopObj = draftStops.find(s => s.MaDDDV === (dv.MaDDDV || selStop?.MaDDDV));
            const booked = targetStopObj?.dvDiKems?.find(x => x.MaDVDK === dv.MaDVDK);
            return `
            <tr class="${booked ? "selected" : ""}">
              <td><b>${esc(dv.TenDDDV || dv.MaDDDV || "Cùng khu vực")}</b></td>
              <td>${esc(dv.TenXP || dv.MaXP)}</td>
              <td><b>${esc(dv.TenDVDK)}</b> <span style="font-size:11px;color:var(--text-subtle)">(${esc(dv.MaDVDK)})</span></td>
              <td>${esc(dv.TenLoaiDVDK || dv.MaLoaiDVDK)}</td>
              <td class="tabular">${dv.KhoangCachKm !== null && dv.KhoangCachKm !== undefined ? `${Number(dv.KhoangCachKm).toFixed(2)} km` : "—"}</td>
              <td class="tabular"><b style="color:var(--teal-600)">${fmtMoney(dv.ChiPhi || 0)}</b></td>
              <td><button type="button" class="btn ${booked ? "btn-blue" : "btn-teal"} btn-xs" data-inline-book="${esc(dv.MaDVDK)}" data-inline-stop="${esc(dv.MaDDDV)}">${ico("check", 12)} ${booked ? `Cập nhật (×${booked.SoLuongDVDK})` : "Thêm DV"}</button></td>
            </tr>`;
          }).join("");
      dtb.querySelectorAll("[data-inline-book]").forEach(b => {
        b.onclick = () => {
          const targetStop = b.dataset.inlineStop || tab2StopSel?.value || (draftStops[0]?.MaDDDV || "");
          if (tab2StopSel && targetStop) tab2StopSel.value = targetStop;
          if (tab2SvcSel) tab2SvcSel.value = b.dataset.inlineBook;
          applyTab2Book(targetStop, b.dataset.inlineBook, tab2QtyEl?.value || 1, "upsert");
        };
      });
    };
    if (tab2ScopeEl) tab2ScopeEl.onchange = renderTab2Rows;
    renderTab2Rows();

    // Tab 3 (ShapeLT & Computed ChiTietLichTrinh Summary)
    const itb = document.getElementById("incTbody");
    itb.innerHTML = draftStops.length === 0
      ? `<tr><td colspan="5" style="text-align:center;color:var(--text-subtle);padding:12px">Chưa có chặng nào trong lịch trình.</td></tr>`
      : draftStops.map(s => `
          <tr>
            <td class="tabular"><b>${esc(s.ThuTu || "")}</b></td>
            <td><b>${esc(s.MaDDDV)}</b> — ${esc(s.TenDDDV)}</td>
            <td class="tabular">${fmtDateVn(s.NgayThamQuan)}</td>
            <td>${statusBadge(s.TrangThai)}</td>
            <td style="font-size:12px">${esc(s.GhiChu)}</td>
          </tr>`).join("");
    if (typeof refreshWeatherStrip === "function") refreshWeatherStrip();
  };

  let latestWeatherData = null;
  const refreshWeatherStrip = async () => {
    const strip = document.getElementById("ltWeatherStrip");
    if (!strip || typeof window.getWeatherAdvisory !== "function") return;
    const bd = document.getElementById("ltBD")?.value;
    const kt = document.getElementById("ltKT")?.value || bd;
    if (!bd) { strip.style.display = "none"; return; }
    try {
      const w = await window.getWeatherAdvisory(bd, kt);
      latestWeatherData = w;
      const days = Object.values(w?.days || {});
      if (!days.length || !document.getElementById("ltWeatherStrip")) return;
      const seaAtRisk = draftStops.filter(st => {
        const dObj = ddMap.get(st.MaDDDV) || st;
        const wDay = w.days?.[String(st.NgayThamQuan || bd).slice(0, 10)];
        return wDay && wDay.rainRisk >= 55 && typeof window.isOutdoorSeaDest === "function" && window.isOutdoorSeaDest(dObj);
      });
      strip.style.display = "flex";
      strip.innerHTML = `
        <span style="font-weight:700;color:#0B2545">Thời tiết Nha Trang:</span>
        ${days.slice(0, 5).map(d => `<span class="badge ${d.rainRisk >= 55 ? "badge-orange" : "badge-teal"}">${esc(d.date.slice(5))}: ${d.tempMin}–${d.tempMax}°C • Mưa ${d.rainProb}%</span>`).join("")}
        ${seaAtRisk.length ? `<span class="badge badge-red">Cảnh báo biển/mưa (${seaAtRisk.length} điểm ngoài trời)</span> <button type="button" class="btn btn-amber btn-xs" id="btnWeatherSwap">Đổi điểm mưa → Trong nhà</button>` : ""}
      `;
      const swBtn = document.getElementById("btnWeatherSwap");
      if (swBtn) swBtn.onclick = async () => {
        const usedIds = new Set(draftStops.map(x => x.MaDDDV));
        const indoorPool = (lu.diemDen || []).filter(d => !usedIds.has(d.MaDDDV) && (typeof window.isOutdoorSeaDest !== "function" || !window.isOutdoorSeaDest(d)));
        let swapped = 0;
        draftStops = draftStops.map(st => {
          const dObj = ddMap.get(st.MaDDDV) || st;
          const wDay = w.days?.[String(st.NgayThamQuan || bd).slice(0, 10)];
          if (wDay && wDay.rainRisk >= 55 && typeof window.isOutdoorSeaDest === "function" && window.isOutdoorSeaDest(dObj) && indoorPool.length) {
            const repl = indoorPool.shift();
            swapped++;
            return sanitizeStopV9({ ...st, MaDDDV: repl.MaDDDV, TenDDDV: repl.TenDDDV, GiaVe: repl.GiaVe, GioMo: repl.GioMo, GioDong: repl.GioDong });
          }
          return st;
        });
        if (swapped) {
          setDirty(true);
          document.getElementById("btnOptimize")?.click();
          showToast(`Đã tự động đổi ${swapped} điểm biển/ngoài trời sang điểm trong nhà phù hợp thời tiết!`, "ok");
        }
      };
    } catch {}
  };

  // Watch exact LichTrinh header fields for dirty state & refresh summary days
  ["ltMa", "ltKH", "ltNV", "ltBD", "ltKT"].forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;
    const onMod = () => {
      setDirty(true);
      if (id === "ltBD" || id === "ltKT") renderSummaryStrip();
    };
    el.addEventListener("input", onMod);
    el.addEventListener("change", onMod);
  });

  const confirmDiscardIfDirty = () => {
    if (!dirty) return true;
    return confirm("Lịch trình hiện tại có thay đổi chưa lưu vào hệ thống.\nBạn có muốn hủy các thay đổi chưa lưu và chuyển sang mục khác không?");
  };

  const applyHeaderToForm = (lt) => {
    document.getElementById("ltMa").value = lt.MaLT || "";
    document.getElementById("ltKH").value = lt.MaKH || "";
    document.getElementById("ltNV").value = lt.MaNV || "";
    document.getElementById("ltBD").value = (lt.NgayBD || "").slice(0, 10);
    document.getElementById("ltKT").value = (lt.NgayKT || "").slice(0, 10);
  };

  const renderDetail = async (maLT) => {
    if (!maLT) return;
    isNew = false;
    curMa = maLT;
    setCodeVisibility(true);
    document.querySelectorAll("#ltTbody tr").forEach(tr => tr.classList.toggle("selected", tr.dataset.id === curMa));

    const detail = await api("GET", `/api/itineraries/${encodeURIComponent(maLT)}`);
    const lt = detail.itinerary || {};
    draftStops = (detail.stops || []).map(sanitizeStopV9);
    draftQuangDuong = Number(lt.QuangDuong || 0);
    draftShapeLT = lt.ShapeLT || "";

    document.getElementById("ltMa").readOnly = true;
    applyHeaderToForm(lt);
    setDirty(false);
    renderDraftTables();
  };

  const startNew = (prefKH = "", silent = false) => {
    isNew = true;
    curMa = "";
    draftStops = [];
    draftQuangDuong = 0;
    draftShapeLT = "";
    // CRITICAL RULE: Hide MaLT when Customer clicks "+ Thêm LT" until Save succeeds!
    const hideCode = Boolean(state.session.isKH);
    setCodeVisibility(!hideCode);
    document.querySelectorAll("#ltTbody tr").forEach(tr => tr.classList.remove("selected"));
    const maEl = document.getElementById("ltMa");
    maEl.value = "";
    maEl.readOnly = hideCode;
    const today = new Date().toISOString().slice(0, 10);
    const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
    applyHeaderToForm({
      MaLT: "",
      MaKH: prefKH || (state.session.isKH && state.session.maKH ? state.session.maKH : ""),
      MaNV: state.session.isNV && state.session.maNV ? state.session.maNV : "",
      NgayBD: today,
      NgayKT: tomorrow
    });
    setDirty(false);
    renderDraftTables();
    if (!silent) {
      showToast("Đã mở bản nháp lịch trình mới. Hãy thêm điểm, bấm Tối ưu lịch trình để xem trước và chỉ bấm Lưu lịch trình khi muốn ghi vào CSDL.", "ok");
    }
  };

  const restoreFromDraftSnapshot = () => {
    const snap = state.draftItinerary;
    if (!snap) return false;
    isNew = Boolean(snap.isNew);
    curMa = snap.curMa || "";
    draftStops = (snap.stops || []).map(sanitizeStopV9);
    draftQuangDuong = Number(snap.quangDuong || 0);
    draftShapeLT = snap.shapeLT || "";
    const hideCode = Boolean(isNew && state.session.isKH);
    setCodeVisibility(!hideCode);
    document.getElementById("ltMa").readOnly = !isNew || hideCode;
    applyHeaderToForm(snap.header || {});
    if (snap.smartMeta) {
      if (snap.smartMeta.transportMode && document.getElementById("ltTransport")) document.getElementById("ltTransport").value = snap.smartMeta.transportMode;
      if (snap.smartMeta.pacing && document.getElementById("ltPacing")) document.getElementById("ltPacing").value = snap.smartMeta.pacing;
      if (snap.smartMeta.maxBudget && document.getElementById("ltMaxBudget")) document.getElementById("ltMaxBudget").value = snap.smartMeta.maxBudget;
    }
    setDirty(Boolean(snap.dirty));
    document.querySelectorAll("#ltTbody tr").forEach(tr => tr.classList.toggle("selected", !isNew && tr.dataset.id === curMa));
    renderDraftTables();
    return true;
  };

  const syncListRows = async () => {
    const kw = document.getElementById("ltTim").value;
    const list = await api("GET", `/api/itineraries?kw=${encodeURIComponent(kw)}`);
    document.getElementById("ltCountBadge").textContent = `${list.length} LT`;
    const tb = document.getElementById("ltTbody");
    tb.innerHTML = list.length === 0
      ? `<tr><td colspan="4" style="text-align:center;color:var(--text-subtle);padding:16px">Chưa có lịch trình nào.</td></tr>`
      : list.map(lt => `
        <tr data-id="${esc(lt.MaLT)}" class="${!isNew && lt.MaLT === curMa ? "selected" : ""}">
          <td><b>${esc(lt.MaLT)}</b></td>
          <td>${esc(lt.TenKhach || lt.TenKH || lt.MaKH)}</td>
          <td class="tabular" style="font-size:11.5px">${fmtDateVn(lt.NgayBD)}<br/><span style="color:var(--text-subtle)">→ ${fmtDateVn(lt.NgayKT)}</span></td>
          <td class="tabular"><b>${Number(lt.QuangDuong || 0).toFixed(1)}</b></td>
        </tr>`).join("");
    tb.querySelectorAll("tr[data-id]").forEach(tr => tr.onclick = () => {
      if (!isNew && tr.dataset.id === curMa) return;
      if (!confirmDiscardIfDirty()) return;
      state.draftItinerary = null;
      renderDetail(tr.dataset.id);
    });
    return list;
  };

  const loadList = async () => {
    if (restoreDraft && state.draftItinerary) {
      restoreDraft = false;
      restoreFromDraftSnapshot();
      syncListRows().catch(() => {});
      return;
    }
    const list = await syncListRows();
    if (forceNew) {
      forceNew = false;
      const k = forceNewForKH; forceNewForKH = "";
      startNew(k);
    } else if (curMa && list.some(x => x.MaLT === curMa)) {
      await renderDetail(curMa);
    } else if (list.length) {
      await renderDetail(list[0].MaLT);
    } else {
      startNew("", true);
    }
  };

  const buildDraftPrintPayload = (type) => {
    const hdr = collectHeader();
    const khObj = (lu.khachHang || []).find(k => k.MaKH === hdr.MaKH);
    const enrichedStops = draftStops.map(sanitizeStopV9);
    const tongTienVe = computeTongTienVe();
    const tongTienDVDK = computeTongTienDVDK();
    const tongChiPhi = tongTienVe + tongTienDVDK;
    const tongPhut = computeTongThoiGianThamQuan();
    const soNgay = calcSoNgay(hdr.NgayBD, hdr.NgayKT);
    const ltInfo = {
      ...hdr,
      MaLT: curMa || (hdr.MaLT || "Bản nháp chưa lưu"),
      TenKhach: khObj ? (khObj.HoTen || `${khObj.HoKH || ""} ${khObj.TenKH || ""}`.trim()) : "(Chưa chọn khách hàng)",
      HoTenKH: khObj ? (khObj.HoTen || `${khObj.HoKH || ""} ${khObj.TenKH || ""}`.trim()) : "(Chưa chọn khách hàng)",
      SDTKhach: khObj ? (khObj.SDT || "") : "",
      TenNV: nvNameMap.get(hdr.MaNV) || hdr.MaNV || "—",
      HoTenNV: nvNameMap.get(hdr.MaNV) || hdr.MaNV || "—",
      SoNgay: soNgay,
      TongTienVe: tongTienVe,
      TongTienDVDK: tongTienDVDK,
      TongChiPhi: tongChiPhi,
      TongThoiGianThamQuan: tongPhut,
      QuangDuong: Number(draftQuangDuong || 0)
    };
    if (type === "cost_estimate") {
      return {
        reportType: "cost_estimate",
        itinerary: ltInfo,
        stops: enrichedStops,
        suggestions: computeSameWardSuggestions(enrichedStops)
      };
    }
    return { reportType: "itinerary", itinerary: ltInfo, stops: enrichedStops };
  };

  document.getElementById("ltTim").oninput = () => syncListRows();

  document.getElementById("ltThem").onclick = () => {
    if (!confirmDiscardIfDirty()) return;
    state.draftItinerary = null;
    startNew();
  };

  // ONLY THIS BUTTON PERSISTS LichTrinh + ChiTietLichTrinh TO THE DATABASE!
  document.getElementById("ltLuu").onclick = async () => {
    try {
      const hdr = collectHeader();
      const stopsPayload = draftStops.map(s => {
        const clean = sanitizeStopV9(s);
        return {
          MaDDDV: clean.MaDDDV,
          ThuTu: clean.ThuTu,
          NgayThamQuan: clean.NgayThamQuan || null,
          GioDen: clean.GioDen || null,
          SoLuongVeDDDV: clean.SoLuongVeDDDV,
          dvDiKems: clean.dvDiKems.map(x => ({ MaDVDK: x.MaDVDK, SoLuongDVDK: x.SoLuongDVDK })),
          MaDVDK: clean.MaDVDK || null,
          SoLuongDVDK: clean.MaDVDK ? clean.SoLuongDVDK : null
        };
      });
      const res = await api("POST", "/api/itineraries/save", {
        isNew,
        ...hdr,
        QuangDuong: Number(draftQuangDuong || 0),
        ShapeLT: draftShapeLT || "",
        stops: stopsPayload
      });
      curMa = res.maLT || res.MaLT || curMa;
      isNew = false;
      setDirty(false);
      state.draftItinerary = null;
      showToast(res.message || `Đã lưu lịch trình ${curMa} thành công.`, "ok");
      await loadList();
    } catch (e) { showToast(e.message, "err"); }
  };

  const btnHuy = document.getElementById("ltHuy");
  if (btnHuy) btnHuy.onclick = async () => {
    state.draftItinerary = null;
    setDirty(false);
    isNew = false;
    await loadList();
    if (window.setMobileDetailMode) window.setMobileDetailMode(false);
    showToast("Đã hủy form lịch trình chưa lưu.", "info");
  };

  const btnXoa = document.getElementById("ltXoa");
  if (btnXoa) btnXoa.onclick = async () => {
    if (!curMa || isNew) return;
    if (!confirm("Xóa lịch trình [" + curMa + "] và toàn bộ điểm dừng bên trong?")) return;
    try {
      const res = await api("POST", "/api/itineraries/delete", { maLT: curMa });
      curMa = "";
      setDirty(false);
      state.draftItinerary = null;
      showToast(res.message || "Đã xóa lịch trình.", "ok");
      await loadList();
    } catch (e) { showToast(e.message, "err"); }
  };

  // Add Stop to In-Memory Draft Only
  document.getElementById("btnAddStop").onclick = () => {
    const ddCode = document.getElementById("addStopDD").value;
    if (!ddCode) { showToast("Vui lòng chọn điểm đến cần thêm!", "err"); return; }
    if (draftStops.some(s => s.MaDDDV === ddCode)) {
      showToast("Điểm đến này đã có trong lịch trình!", "err");
      return;
    }
    const dd = ddMap.get(ddCode);
    if (!dd) { showToast("Không tìm thấy thông tin điểm đến!", "err"); return; }
    const pt = extractPointLatLng(dd, "ShapeDDDV");
    const nextTT = draftStops.reduce((m, s) => Math.max(m, Number(s.ThuTu || 0)), 0) + 1;
    const veQty = Math.max(1, parseInt(document.getElementById("addStopVe")?.value || "1", 10) || 1);
    draftStops.push(sanitizeStopV9({
      MaDDDV: dd.MaDDDV,
      TenDDDV: dd.TenDDDV,
      GioMo: dd.GioMo,
      GioDong: dd.GioDong,
      ShapeDDDV: dd.ShapeDDDV || (pt ? formatWktPoint(pt.lng, pt.lat) : ""),
      ViDo: pt ? pt.lat : undefined,
      KinhDo: pt ? pt.lng : undefined,
      TenLoaiDDDV: dd.TenLoaiDDDV || "",
      ThoiLuongThamQuan: dd.ThoiLuongThamQuan || 60,
      GiaVe: dd.GiaVe ?? 0,
      MaXP: dd.MaXP || "",
      TenXP: dd.TenXP || "",
      ThuTu: nextTT,
      NgayThamQuan: document.getElementById("ltBD").value || "",
      GioDen: "",
      SoLuongVeDDDV: veQty,
      MaDVDK: null,
      SoLuongDVDK: null
    }));
    setDirty(true);
    renderDraftTables();
    showToast("Đã thêm điểm đến [" + dd.TenDDDV + "] vào bản nháp (bấm Lưu lịch trình để ghi vào CSDL).", "ok");
  };

  const readSmartOptParams = () => ({
    transportMode: document.getElementById("ltTransport")?.value || "car",
    pacing: document.getElementById("ltPacing")?.value || "balanced",
    maxBudget: Number(document.getElementById("ltMaxBudget")?.value || 0),
    preferMealsInWindow: true,
    weatherByDate: latestWeatherData?.days || null
  });

  // 0. Tạo bản nháp bằng AI Prompt tự nhiên
  const aiBuildBtn = document.getElementById("btnAiBuildTrip");
  if (aiBuildBtn) aiBuildBtn.onclick = async () => {
    const promptTxt = (document.getElementById("aiPromptInput")?.value || "").trim();
    if (!promptTxt) { showToast("Hãy nhập mô tả nhu cầu chuyến đi (vd: 2 ngày cho 2 người thích tắm bùn hải sản)!", "warn"); return; }
    if (typeof window.generateSmartDraftFromPrompt !== "function") return;
    aiBuildBtn.disabled = true;
    try {
      const { parsed, resData } = await window.generateSmartDraftFromPrompt(promptTxt);
      restoreFromDraftSnapshot();
      switchTab(1);
      showToast(resData.message || `AI đã dựng lịch trình ${parsed.days} ngày cho ${parsed.people} người!`, "ok");
    } catch (e) {
      showToast(e.message || "Không thể tạo lịch trình từ câu lệnh AI.", "err");
    } finally {
      aiBuildBtn.disabled = false;
    }
  };

  // 1. Tự chọn điểm (Preview only — NO DB write)
  document.getElementById("btnAutoPick").onclick = () => {
    const hdr = collectHeader();
    const soNgay = calcSoNgay(hdr.NgayBD, hdr.NgayKT);
    const ddCount = (lu.diemDen || []).length || 27;
    const defaultTotal = Math.min(ddCount, Math.max(soNgay, soNgay * 3));
    const cats = lu.loaiDDDV || [];
    const curTransport = document.getElementById("ltTransport")?.value || "car";
    const curPacing = document.getElementById("ltPacing")?.value || "balanced";
    const curBudget = Number(document.getElementById("ltMaxBudget")?.value || 0);
    const curVe = Math.max(1, Number(document.getElementById("addStopVe")?.value || 1));
    const autoDayEstimate = (n, pacing = curPacing) => {
      const maxPer = pacing === "relaxed" ? 3 : pacing === "intensive" ? 6 : 4;
      return Math.max(1, Math.ceil(n / maxPer));
    };
    showModal({
      title: `Tự động chọn điểm & Sắp xếp số ngày phù hợp`,
      bodyHtml: `
        <div style="font-size:12.5px;color:var(--text-muted);background:#F0F9FF;border:1px solid #BAE6FD;border-radius:8px;padding:8px 11px;margin-bottom:10px">
          Hệ thống tự động chọn đủ số điểm mong muốn, ưu tiên nhóm bạn chọn, rồi <b>tự tính số ngày đi phù hợp</b> theo số lượng điểm đến, thời lượng tham quan và giờ mở/đóng cửa (mỗi ngày tối đa ${curPacing === "relaxed" ? 3 : curPacing === "intensive" ? 6 : 4} điểm).
        </div>
        <div class="form-grid">
          <div class="field">
            <label>Tổng số điểm đến muốn có *</label>
            <input id="apTotal" type="number" min="1" max="${ddCount}" value="${defaultTotal}" />
            <div id="apDistPreview" style="font-size:11.5px;color:var(--teal-600);margin-top:4px;font-weight:600"></div>
          </div>
          <div class="field">
            <label>Số lượng vé mỗi điểm</label>
            <input id="apVe" type="number" min="1" max="50" value="${curVe}" />
          </div>
          <div class="field">
            <label>Phương tiện di chuyển</label>
            <select id="apTransport">
              <option value="car" ${curTransport === "car" ? "selected" : ""}>Ô tô / Xe du lịch (28 km/h)</option>
              <option value="motorbike" ${curTransport === "motorbike" ? "selected" : ""}>Xe máy linh hoạt (32 km/h)</option>
              <option value="taxi" ${curTransport === "taxi" ? "selected" : ""}>Taxi / Grab nhanh (34 km/h)</option>
              <option value="walk" ${curTransport === "walk" ? "selected" : ""}>Đi bộ khám phá (5 km/h)</option>
            </select>
          </div>
          <div class="field">
            <label>Nhịp độ tham quan</label>
            <select id="apPacing">
              <option value="balanced" ${curPacing === "balanced" ? "selected" : ""}>Cân bằng + Đúng giờ ăn</option>
              <option value="relaxed" ${curPacing === "relaxed" ? "selected" : ""}>Thư giãn nghỉ dưỡng (+20p)</option>
              <option value="intensive" ${curPacing === "intensive" ? "selected" : ""}>Khám phá dày đặc (+4p)</option>
            </select>
          </div>
          <div class="field">
            <label>Trần ngân sách (đ, 0 = Không giới hạn)</label>
            <input id="apBudget" type="number" min="0" step="50000" value="${curBudget}" />
          </div>
          <div class="field">
            <label>Ngày bắt đầu</label>
            <input type="text" readonly value="${esc(hdr.NgayBD || new Date().toISOString().slice(0, 10))}" />
          </div>
        </div>
        <div class="field" style="margin-top:10px">
          <label>Ưu tiên nhóm điểm đến (không chọn = đa dạng tất cả nhóm)</label>
          <div id="apCats" style="display:flex;flex-wrap:wrap;gap:8px;margin-top:4px">
            ${cats.map(c => `<label style="display:inline-flex;align-items:center;gap:5px;font-size:12.5px;font-weight:600;cursor:pointer"><input type="checkbox" value="${esc(c.MaLoaiDDDV)}" /> ${esc(c.TenLoaiDDDV || c.MaLoaiDDDV)}</label>`).join("")}
          </div>
        </div>
        <div style="display:flex;gap:12px;flex-wrap:wrap;margin-top:10px;font-size:12.5px">
          <label style="display:inline-flex;align-items:center;gap:5px;cursor:pointer"><input type="checkbox" id="apNoServices" /> Không thuê dịch vụ đi kèm</label>
          <label style="display:inline-flex;align-items:center;gap:5px;cursor:pointer"><input type="checkbox" id="apAutoOptimize" checked /> Tự tính số ngày phù hợp &amp; sắp xếp lộ trình ngắn nhất</label>
        </div>`,
      footHtml: `<button class="btn btn-teal" id="apRunBtn">${ico("sparkles", 14)} Tự chọn &amp; Phân chia ngày</button><button class="btn btn-outline" onclick="closeModal()">Hủy</button>`
    });
    const totalEl = document.getElementById("apTotal");
    const prevEl = document.getElementById("apDistPreview");
    const pacingEl = document.getElementById("apPacing");
    const updPreview = () => {
      const n = Math.max(1, Math.min(ddCount, parseInt(totalEl.value, 10) || defaultTotal));
      const estDays = autoDayEstimate(n, pacingEl?.value || curPacing);
      prevEl.textContent = `Dự kiến tự sắp xếp: ${n} điểm → khoảng ${estDays} ngày (tự tính theo thời lượng tham quan & giờ đóng cửa)`;
    };
    totalEl.oninput = updPreview;
    if (pacingEl) pacingEl.onchange = updPreview;
    updPreview();
    document.getElementById("apRunBtn").onclick = async () => {
      const tongSoDiem = Math.max(1, Math.min(ddCount, parseInt(totalEl.value, 10) || defaultTotal));
      const selectedCats = [...document.querySelectorAll("#apCats input:checked")].map(x => x.value);
      const soLuongVe = Math.max(1, parseInt(document.getElementById("apVe").value, 10) || 1);
      const transportMode = document.getElementById("apTransport").value;
      const pacing = document.getElementById("apPacing").value;
      const maxBudget = Math.max(0, Number(document.getElementById("apBudget").value || 0));
      const noServices = Boolean(document.getElementById("apNoServices")?.checked);
      const autoOpt = Boolean(document.getElementById("apAutoOptimize")?.checked);
      closeModal();
      try {
        const res = await api("POST", "/api/itineraries/preview/auto-pick", {
          itinerary: collectHeader(),
          stops: draftStops,
          autoDays: autoOpt,
          tongSoDiem,
          soDiemNgay: Math.max(1, Math.ceil(tongSoDiem / Math.max(1, soNgay))),
          soLuongVe,
          transportMode,
          pacing,
          maxBudget,
          categories: selectedCats,
          noServices,
          autoOptimize: autoOpt,
          preferMealsInWindow: true,
          weatherByDate: latestWeatherData?.days || null
        });
        if (res.NgayKT && autoOpt) {
          document.getElementById("ltKT").value = res.NgayKT;
        }
        draftStops = (res.stops || draftStops).map(sanitizeStopV9);
        draftQuangDuong = Number(res.quangDuong ?? draftQuangDuong);
        draftShapeLT = res.shapeLT ?? draftShapeLT;
        if ((res.added || 0) > 0 || (res.stops || []).length) setDirty(true);
        switchTab(1);
        renderDraftTables();
        const dist = res.dayDistribution || {};
        const distTxt = Object.entries(dist).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `${fmtDateVn(k)}: ${v} điểm`).join(" • ");
        const finalDays = res.SoNgay || res.soNgay || calcSoNgay(document.getElementById("ltBD")?.value, document.getElementById("ltKT")?.value);
        showToast((res.message || `Đã tự chọn ${draftStops.length} điểm và sắp xếp ${finalDays} ngày.`) + (distTxt ? ` (${distTxt})` : ""), "ok");
      } catch (e) { showToast(e.message, "err"); }
    };
  };

  // 2. Tối ưu lịch trình (ALNS + Simulated Annealing — PREVIEW ONLY!)
  document.getElementById("btnOptimize").onclick = async () => {
    try {
      const res = await api("POST", "/api/itineraries/preview/optimize", {
        itinerary: collectHeader(),
        stops: draftStops,
        ...readSmartOptParams()
      });
      draftStops = (res.stops || draftStops).map(sanitizeStopV9);
      draftQuangDuong = Number(res.quangDuong ?? 0);
      draftShapeLT = res.shapeLT || "";
      setDirty(true);
      switchTab(1);
      renderDraftTables();
      showInfoDialog(
        "Kết quả tối ưu hóa ALNS + Simulated Annealing (Xem trước — Chưa lưu)",
        res.message || `Đã tối ưu ${draftStops.length} điểm tham quan.\nTổng quãng đường: ${draftQuangDuong.toFixed(2)} km.\nTổng tiền vé: ${fmtMoney(computeTongTienVe())}\nTổng tiền DV đi kèm: ${fmtMoney(computeTongTienDVDK())}\nTổng chi phí dự kiến: ${fmtMoney(computeTongChiPhi())}.\nHãy bấm "Lưu lịch trình" nếu bạn muốn ghi vào hệ thống.`
      );
    } catch (e) { showToast(e.message, "err"); }
  };

  // 3. Gợi ý & Đặt DV đi kèm (book-service cho LT đã lưu hoặc gắn vào bản nháp)
  const launchDraftServiceModal = (preStopMa = null, preDvMa = null) => {
    const draftCtx = {
      label: curMa || "Bản nháp chưa lưu",
      maLT: (!isNew && curMa && !dirty) ? curMa : "",
      preStopMa: preStopMa || "",
      preDvMa: preDvMa || "",
      itinerary: collectHeader(),
      getStops: () => draftStops,
      computeSameWard: () => computeSameWardSuggestions(draftStops),
      onApplyBook: ({ maDDDV, dvDiKems, maDVDK, soLuongDVDK, savedServer }) => {
        const st = draftStops.find(x => x.MaDDDV === maDDDV);
        if (st) {
          st.dvDiKems = Array.isArray(dvDiKems) ? dvDiKems.map(x => ({ ...x })) : (maDVDK ? [{ MaDVDK: maDVDK, SoLuongDVDK: Math.max(1, Number(soLuongDVDK || 1)) }] : []);
          Object.assign(st, sanitizeStopV9(st));
        }
        if (!savedServer && (!curMa || isNew || dirty)) {
          setDirty(true);
        }
        renderDraftTables();
      },
      onPrintCostEstimate: () => openPrintReport("cost_estimate", curMa || "Bản nháp", {}, buildDraftPrintPayload("cost_estimate"))
    };
    openServiceSuggestionModal(curMa, null, draftCtx);
  };
  const newPartnerBtn = document.getElementById("tab2NewPartnerBtn");
  if (newPartnerBtn) {
    newPartnerBtn.onclick = () => {
      const xpOpts = (lu.xaPhuong || []).map(x => `<option value="${esc(x.MaXP)}">${esc(x.TenXP)} (${esc(x.MaXP)})</option>`).join("");
      const loaiOpts = (lu.loaiDVDK || []).map(l => `<option value="${esc(l.MaLoaiDVDK)}">${esc(l.TenLoaiDVDK)} (${fmtMoney(l.ChiPhi)})</option>`).join("");
      showModal({
        title: "Đăng ký thêm Đối tác Dịch vụ đi kèm mới (DVDiKem)",
        bodyHtml: `
          <div class="form-grid">
            <div class="field col-span-2"><label>Tên dịch vụ đi kèm (*)</label><input id="npTen" placeholder="Ví dụ: Thuê cano tham quan đảo Hòn Mun" /></div>
            <div class="field"><label>Loại dịch vụ (*)</label><select id="npLoai">${loaiOpts}</select></div>
            <div class="field"><label>Xã / Phường (*)</label><select id="npXP">${xpOpts}</select></div>
            <div class="field"><label>Vĩ độ (ViDo *)</label><input id="npLat" type="number" step="0.0001" value="12.2451" /></div>
            <div class="field"><label>Kinh độ (KinhDo *)</label><input id="npLng" type="number" step="0.0001" value="109.1943" /></div>
          </div>`,
        footHtml: `<button class="btn btn-teal" id="npSave">${ico("check", 14)} Lưu đối tác mới</button><button class="btn btn-outline" onclick="closeModal()">Hủy</button>`
      });
      document.getElementById("npSave").onclick = async () => {
        try {
          const res = await api("POST", "/api/partners/save", {
            isNew: true,
            TenDVDK: document.getElementById("npTen").value.trim(),
            MaLoaiDVDK: document.getElementById("npLoai").value,
            MaXP: document.getElementById("npXP").value,
            ViDo: Number(document.getElementById("npLat").value),
            KinhDo: Number(document.getElementById("npLng").value)
          });
          closeModal();
          await refreshLookups();
          dvMap.clear();
          (state.lookups.dvDiKem || []).forEach(d => dvMap.set(d.MaDVDK, d));
          renderDraftTables();
          showToast(res.message || "Đã thêm đối tác dịch vụ đi kèm mới.", "ok");
        } catch (err) { showToast(err.message, "err"); }
      };
    };
  }

  document.getElementById("btnSuggestDV").onclick = () => launchDraftServiceModal();
  document.getElementById("btnAddDvInline").onclick = () => launchDraftServiceModal();

  // 4. Kiểm tra xung đột (Preview only)
  document.getElementById("btnConflicts").onclick = async () => {
    try {
      const res = await api("POST", "/api/itineraries/preview/conflicts", {
        itinerary: collectHeader(),
        stops: draftStops
      });
      const label = curMa || "Bản nháp chưa lưu";
      if (res.valid) {
        showInfoDialog(
          "Kiểm tra xung đột lịch trình",
          `Lịch trình [${label}] HỢP LỆ HOÀN TOÀN!\n• Không xung đột khung giờ mở/đóng cửa (GioMo–GioDong).\n• Không chồng lấn giờ di chuyển giữa các chặng.\n• Tổng tiền vé: ${fmtMoney(computeTongTienVe())}\n• Tổng tiền DV đi kèm: ${fmtMoney(computeTongTienDVDK())}\n• Tổng chi phí dự kiến: ${fmtMoney(computeTongChiPhi())}`
        );
      } else {
        showInfoDialog(
          "Cảnh báo xung đột lịch trình",
          `PHÁT HIỆN CẢNH BÁO TRONG LỊCH TRÌNH [${label}]:\n\n• ` + (res.warnings || []).join("\n• ")
        );
      }
    } catch (e) { showToast(e.message, "err"); }
  };

  // 5. Báo sự cố (Hoán đổi / Hủy chặng trong ChiTietLichTrinh & tái tối ưu)
  document.getElementById("btnIncident").onclick = () => {
    const draftCtx = {
      label: curMa || "Bản nháp chưa lưu",
      maLT: (!isNew && curMa) ? curMa : "",
      itinerary: collectHeader(),
      stops: draftStops,
      onApplyDraft: (res) => {
        draftStops = (res.stops || draftStops).map(sanitizeStopV9);
        draftQuangDuong = Number(res.quangDuong ?? draftQuangDuong);
        draftShapeLT = res.shapeLT ?? draftShapeLT;
        setDirty(true);
        renderDraftTables();
      }
    };
    openIncidentModal(curMa, () => (!isNew && curMa ? renderDetail(curMa) : loadList()), draftCtx);
  };

  const saveDraftSnapshot = () => {
    state.draftItinerary = {
      isNew,
      curMa,
      dirty,
      header: collectHeader(),
      stops: draftStops,
      quangDuong: draftQuangDuong,
      shapeLT: draftShapeLT
    };
  };

  document.getElementById("btnMapLT").onclick = () => {
    saveDraftSnapshot();
    navigate("map", "DRAFT_PREVIEW");
  };

  document.getElementById("btnGpsGuideLT").onclick = () => {
    if (!draftStops.length && !curMa) {
      showToast("Hãy chọn lịch trình hoặc thêm ít nhất 1 điểm đến trước!", "warn");
      return;
    }
    saveDraftSnapshot();
    navigate("map", dirty || isNew || !curMa ? "GPS_DRAFT" : `GPS_LT:${curMa}`);
  };

  document.getElementById("btnMapKH").onclick = () => {
    const selKH = document.getElementById("ltKH")?.value || (state.session.isKH ? state.session.maKH : "");
    if (!selKH) {
      showToast("Vui lòng chọn khách hàng trước!", "warn");
      return;
    }
    navigate("map", "KH:" + selKH);
  };

  document.getElementById("btnPrintLT").onclick = () => {
    openPrintReport("itinerary", curMa || "Bản nháp", {}, buildDraftPrintPayload("itinerary"));
  };
  document.getElementById("btnPrintCostEstimate").onclick = () => {
    openPrintReport("cost_estimate", curMa || "Bản nháp", {}, buildDraftPrintPayload("cost_estimate"));
  };
  document.getElementById("btnShareQrLT").onclick = () => {
    const hdr = collectHeader();
    const khObj = (lu.khachHang || []).find(k => k.MaKH === hdr.MaKH);
    const nvObj = (lu.nhanVien || []).find(n => n.MaNV === hdr.MaNV);
    window.openShareQrModal?.(
      {
        ...hdr,
        MaLT: curMa || "BanNhap",
        HoTenKH: khObj?.HoTen || khObj?.TenKH || "Du khách",
        TenNV: nvObj?.HoTen || nvObj?.TenNV || "",
        QuangDuong: Number(draftQuangDuong || 0)
      },
      draftStops.map(sanitizeStopV9)
    );
  };
  document.getElementById("btnExportIcsLT").onclick = () => {
    const hdr = collectHeader();
    window.exportItineraryIcs?.({ ...hdr, MaLT: curMa || "BanNhap" }, draftStops.map(sanitizeStopV9));
  };

  await loadList();
});

// ============================================================================
// SERVICE SUGGESTION & BOOKING MODAL (qryGoiYDVDK + POST .../book-service)
// ============================================================================
async function openServiceSuggestionLauncher() {
  const list = await api("GET", "/api/itineraries");
  if (!list.length) { showToast("Chưa có lịch trình nào!", "err"); return; }
  openServiceSuggestionModal(list[0].MaLT);
}

async function openServiceSuggestionModal(maLT, onUpdated = null, draftCtx = null) {
  if (!state.lookups) await refreshLookups();
  const lts = draftCtx ? [] : await api("GET", "/api/itineraries");
  const types = state.lookups.loaiDVDK || [];
  const ddMap = new Map((state.lookups.diemDen || []).map(d => [d.MaDDDV, d]));
  const dvMap = new Map((state.lookups.dvDiKem || []).map(d => [d.MaDVDK, d]));
  let allSuggestions = [];
  let visibleSuggestions = [];
  let currentStops = [];

  showModal({
    title: "Đăng ký & Đề xuất Dịch vụ đi kèm",
    large: true,
    bodyHtml: `
      <div class="filter-bar">
        ${draftCtx
          ? `<input id="sdLT" readonly value="${esc(draftCtx.label)}" style="flex:1;font-weight:700" />`
          : `<select id="sdLT" style="flex:1">${lts.map(x => `<option value="${esc(x.MaLT)}" ${x.MaLT === maLT ? "selected" : ""}>${esc(x.MaLT)} — ${esc(x.TenKhach || x.MaKH)}</option>`).join("")}</select>`}
        <select id="sdScope">
          <option value="STOP_XP">Cùng Xã/Phường với chặng đang chọn</option>
          <option value="XP">Cùng Xã/Phường với các chặng trong lịch trình</option>
          <option value="ALL">Toàn bộ đối tác DV đi kèm tại Nha Trang</option>
        </select>
        <select id="sdType">
          <option value="">Tất cả loại dịch vụ</option>
          ${types.map(t => `<option value="${esc(t.MaLoaiDVDK)}">${esc(t.TenLoaiDVDK)}</option>`).join("")}
        </select>
      </div>
      <div class="form-grid" style="grid-template-columns:1.6fr 0.7fr;margin-bottom:10px">
        <div class="field"><label>Chặng điểm tham quan *</label><select id="sdStop"></select></div>
        <div class="field"><label>Số lượng dịch vụ *</label><input id="sdQty" type="number" min="1" value="1" /></div>
      </div>
      <div id="sdBookedBanner" class="hidden" style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 11px;border-radius:8px;background:var(--teal-50);border:1px solid #99F6E4;font-size:12px;margin-bottom:8px"></div>
      <div id="sdCostSummary" style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;padding:8px 11px;border-radius:8px;background:#EFF6FF;border:1px solid #BFDBFE;font-size:12px;margin-bottom:8px"></div>
      <div id="sdWards" style="font-size:12px;font-weight:700;color:var(--azure-700);margin-bottom:8px"></div>
      <div class="table-wrap" style="max-height:260px;margin-bottom:10px">
        <table class="data-table">
          <thead><tr><th>Mã DV</th><th>Tên dịch vụ đi kèm</th><th>Loại DV</th><th>Xã/Phường</th><th>Khoảng cách</th><th>Đơn giá</th><th>Thao tác</th></tr></thead>
          <tbody id="sdTbody"></tbody>
        </table>
      </div>`,
    footHtml: `
      <button class="btn btn-blue" id="sdPrintEstimateBtn">${ico("printer", 14)} Xem / In Phiếu dự toán chi phí</button>
      <button class="btn btn-outline" onclick="closeModal()">Đóng</button>`
  });

  const enrichSuggestionDist = (dv) => {
    if (dv.KhoangCachKm !== undefined && dv.KhoangCachKm !== null) return Number(dv.KhoangCachKm);
    const dvPt = extractPointLatLng(dv, "ShapeDVDK");
    const stopId = document.getElementById("sdStop")?.value;
    const targetStop = currentStops.find(s => s.MaDDDV === stopId)
      || currentStops.find(s => (s.MaXP || ddMap.get(s.MaDDDV)?.MaXP) === dv.MaXP)
      || currentStops[0];
    const stPt = targetStop ? (extractPointLatLng(targetStop, "ShapeDDDV") || extractPointLatLng(ddMap.get(targetStop.MaDDDV), "ShapeDDDV")) : null;
    if (dvPt && stPt) return calcHaversineKm(stPt.lat, stPt.lng, dvPt.lat, dvPt.lng);
    return null;
  };

  const executeBookService = async (maDDDV, maDVDK, soLuongDVDK, action = "upsert") => {
    const act = String(action || "upsert").toLowerCase();
    const qty = (act === "upsert" && maDVDK) ? Math.max(1, parseInt(soLuongDVDK || "1", 10) || 1) : null;
    if (!maDDDV) { showToast("Vui lòng chọn một chặng điểm đến trong lịch trình!", "err"); return; }
    if (act === "upsert" && maDVDK && (!Number.isInteger(qty) || qty <= 0)) {
      showToast("R15: Số lượng dịch vụ đi kèm (SoLuongDVDK) phải > 0!", "err");
      return;
    }

    const tgt = currentStops.find(s => s.MaDDDV === maDDDV);
    const prevState = tgt ? {
      dvDiKems: (tgt.dvDiKems || []).map(x => ({ ...x })),
      MaDVDK: tgt.MaDVDK || null,
      SoLuongDVDK: tgt.SoLuongDVDK ?? null,
      TenDVDK: tgt.TenDVDK || "",
      DonGiaDVDK: tgt.DonGiaDVDK ?? 0,
      ThanhTienDVDK: tgt.ThanhTienDVDK ?? 0,
      TongThanhTien: tgt.TongThanhTien ?? 0
    } : null;

    const dvObj = maDVDK ? dvMap.get(maDVDK) : null;
    if (tgt) {
      let nextList = Array.isArray(tgt.dvDiKems)
        ? tgt.dvDiKems.map(x => ({ ...x }))
        : (tgt.MaDVDK ? [{ MaDVDK: tgt.MaDVDK, TenDVDK: tgt.TenDVDK || "", ChiPhi: Number(tgt.DonGiaDVDK || 0), DonGiaDVDK: Number(tgt.DonGiaDVDK || 0), SoLuongDVDK: Number(tgt.SoLuongDVDK || 1) }] : []);
      if (act === "clear" || (act === "upsert" && !maDVDK)) nextList = [];
      else if (act === "remove") nextList = maDVDK ? nextList.filter(x => x.MaDVDK !== maDVDK) : [];
      else if (maDVDK) {
        const item = {
          MaDVDK: maDVDK,
          TenDVDK: dvObj?.TenDVDK || maDVDK,
          TenLoaiDVDK: dvObj?.TenLoaiDVDK || "",
          ChiPhi: Number(dvObj?.ChiPhi || 0),
          DonGiaDVDK: Number(dvObj?.ChiPhi || 0),
          SoLuongDVDK: qty,
          ThanhTienDVDK: Math.round(qty * Number(dvObj?.ChiPhi || 0))
        };
        const idx = nextList.findIndex(x => x.MaDVDK === maDVDK);
        if (idx >= 0) nextList[idx] = item;
        else nextList.push(item);
      }
      const norm = deriveStopV9({ ...tgt, dvDiKems: nextList }, ddMap, dvMap);
      Object.assign(tgt, norm);
    }

    const savedId = draftCtx ? draftCtx.maLT : document.getElementById("sdLT").value;
    if (draftCtx && typeof draftCtx.onApplyBook === "function") {
      draftCtx.onApplyBook({
        maDDDV,
        dvDiKems: tgt ? tgt.dvDiKems : [],
        maDVDK: tgt?.MaDVDK || null,
        soLuongDVDK: tgt?.SoLuongDVDK ?? null,
        savedServer: Boolean(savedId)
      });
    }
    const stopSel = document.getElementById("sdStop");
    if (stopSel) {
      const prevSel = stopSel.value;
      stopSel.innerHTML = currentStops.map(s => {
        const cnt = s.dvDiKems?.length || (s.MaDVDK ? 1 : 0);
        return `<option value="${esc(s.MaDDDV)}">${esc(s.TenDDDV || ddMap.get(s.MaDDDV)?.TenDDDV || s.MaDDDV)} (${esc(s.TenXP || ddMap.get(s.MaDDDV)?.TenXP || s.MaXP || "")})${cnt ? ` • ${cnt} DV (×${s.SoLuongDVDK || 1})` : ""}</option>`;
      }).join("");
      stopSel.value = prevSel;
    }
    renderSuggestionsTable();

    showToast(
      act === "clear" ? `Đã xóa toàn bộ dịch vụ đi kèm cho chặng ${maDDDV}.`
        : act === "remove" ? `Đã bỏ [${dvObj?.TenDVDK || maDVDK}] khỏi chặng ${maDDDV}.`
          : `Đã thêm/cập nhật [${dvObj?.TenDVDK || maDVDK}] ×${qty} — tổng chi phí cập nhật ngay!`,
      "ok"
    );

    if (savedId) {
      const payload = { action: act, maDDDV, MaDDDV: maDDDV, maDVDK: maDVDK || null, MaDVDK: maDVDK || null, soLuongDVDK: qty, SoLuongDVDK: qty };
      try {
        try {
          await api("POST", `/api/itineraries/${encodeURIComponent(savedId)}/book-service`, payload);
        } catch (err) {
          if (String(err.message || "").includes("404") || String(err.message || "").includes("Không tìm thấy")) {
            await api("POST", `/api/itineraries/${encodeURIComponent(savedId)}/services/book`, payload);
          } else {
            throw err;
          }
        }
        if (!draftCtx && onUpdated) await onUpdated();
      } catch (err) {
        if (tgt && prevState) Object.assign(tgt, prevState);
        if (draftCtx && typeof draftCtx.onApplyBook === "function") {
          draftCtx.onApplyBook({ maDDDV, dvDiKems: prevState?.dvDiKems || [], maDVDK: prevState?.MaDVDK || null, soLuongDVDK: prevState?.SoLuongDVDK ?? null, savedServer: false });
        }
        renderSuggestionsTable();
        showToast(err.message, "err");
      }
    } else if (onUpdated && !draftCtx) {
      await onUpdated();
    }
  };

  const renderBookedBanner = () => {
    const costEl = document.getElementById("sdCostSummary");
    if (costEl) {
      let sumVe = 0;
      let sumDv = 0;
      for (const s of currentStops) {
        const d = deriveStopV9(s, ddMap, dvMap);
        sumVe += d.ThanhTienVe;
        sumDv += d.ThanhTienDVDK;
      }
      costEl.innerHTML = `
        <span>Tiền vé (${currentStops.length} chặng): <b class="tabular">${fmtMoney(sumVe)}</b> &nbsp;•&nbsp; DV đi kèm: <b class="tabular" style="color:var(--teal-600)">${fmtMoney(sumDv)}</b></span>
        <span class="badge badge-teal tabular" style="font-size:12.5px">Tổng chi phí: ${fmtMoney(sumVe + sumDv)}</span>`;
    }
    const banner = document.getElementById("sdBookedBanner");
    if (!banner) return;
    const stopId = document.getElementById("sdStop").value;
    const rawStop = currentStops.find(s => s.MaDDDV === stopId);
    const selStop = rawStop ? deriveStopV9(rawStop, ddMap, dvMap) : null;
    if (!selStop || !selStop.dvDiKems.length) {
      banner.classList.add("hidden");
      banner.innerHTML = "";
      return;
    }
    banner.classList.remove("hidden");
    banner.innerHTML = `
      <div style="flex:1;min-width:0">
        <div style="margin-bottom:4px">Đang đặt cho <b>${esc(selStop.TenDDDV || selStop.MaDDDV)}</b> (${selStop.dvDiKems.length} DV = <b class="tabular" style="color:var(--teal-600)">${fmtMoney(selStop.ThanhTienDVDK)}</b>):</div>
        <div style="display:flex;flex-wrap:wrap;gap:5px">
          ${selStop.dvDiKems.map(x => `
            <span class="badge badge-teal" style="display:inline-flex;align-items:center;gap:4px">
              <span>${esc(x.TenDVDK)} ×${x.SoLuongDVDK} (${fmtMoney(x.ThanhTienDVDK)})</span>
              <button type="button" data-sd-rem-dv="${esc(x.MaDVDK)}" style="border:none;background:transparent;color:inherit;cursor:pointer;font-weight:800;padding:0 2px" title="Gỡ DV này">✕</button>
            </span>`).join("")}
        </div>
      </div>
      <button type="button" class="btn btn-red btn-xs" id="sdUnbookBtn" style="flex-shrink:0">${ico("trash", 12)} Xóa hết DV</button>`;
    banner.querySelectorAll("[data-sd-rem-dv]").forEach(btn => {
      btn.onclick = async () => {
        try { await executeBookService(stopId, btn.dataset.sdRemDv, null, "remove"); } catch (e) { showToast(e.message, "err"); }
      };
    });
    document.getElementById("sdUnbookBtn").onclick = async () => {
      try { await executeBookService(stopId, null, null, "clear"); } catch (e) { showToast(e.message, "err"); }
    };
  };

  const renderSuggestionsTable = () => {
    const scope = document.getElementById("sdScope").value;
    const stopId = document.getElementById("sdStop").value;
    const rawStop = currentStops.find(s => s.MaDDDV === stopId);
    const selStop = rawStop ? deriveStopV9(rawStop, ddMap, dvMap) : null;
    const selStopXP = selStop ? (selStop.MaXP || ddMap.get(selStop.MaDDDV)?.MaXP) : "";
    renderBookedBanner();

    visibleSuggestions = scope === "STOP_XP" && selStopXP
      ? allSuggestions.filter(dv => dv.MaXP === selStopXP && (!dv.MaDDDV || dv.MaDDDV === stopId))
      : allSuggestions;

    if (scope === "STOP_XP" && selStopXP && !visibleSuggestions.length) {
      visibleSuggestions = allSuggestions.filter(dv => dv.MaXP === selStopXP);
    }

    const tb = document.getElementById("sdTbody");
    tb.innerHTML = visibleSuggestions.length === 0
      ? `<tr><td colspan="7" style="text-align:center;color:var(--text-subtle);padding:16px">Không có đối tác dịch vụ đi kèm cùng Xã/Phường này. Hãy mở rộng phạm vi lọc.</td></tr>`
      : visibleSuggestions.map(dv => {
          const distKm = enrichSuggestionDist(dv);
          const bookedItem = selStop ? selStop.dvDiKems.find(x => x.MaDVDK === dv.MaDVDK) : null;
          const isPre = draftCtx && draftCtx.preDvMa === dv.MaDVDK;
          return `
            <tr class="${bookedItem || isPre ? "selected" : ""}">
              <td><b>${esc(dv.MaDVDK)}</b></td>
              <td>${esc(dv.TenDVDK)}</td>
              <td>${esc(dv.TenLoaiDVDK || dv.MaLoaiDVDK)}</td>
              <td>${esc(dv.TenXP || dv.MaXP)}</td>
              <td class="tabular">${distKm !== null ? `${distKm.toFixed(2)} km` : "—"}</td>
              <td class="tabular"><b style="color:var(--teal-600)">${fmtMoney(dv.ChiPhi || 0)}</b></td>
              <td>
                <button type="button" class="btn ${bookedItem ? "btn-blue" : "btn-teal"} btn-xs" data-book-dv="${esc(dv.MaDVDK)}">
                  ${ico("check", 12)} ${bookedItem ? `Cập nhật (×${bookedItem.SoLuongDVDK})` : "Thêm DV"}
                </button>
              </td>
            </tr>`;
        }).join("");

    tb.querySelectorAll("[data-book-dv]").forEach(btn => {
      btn.onclick = async () => {
        try {
          const qty = document.getElementById("sdQty").value;
          await executeBookService(document.getElementById("sdStop").value, btn.dataset.bookDv, qty, "upsert");
        } catch (e) { showToast(e.message, "err"); }
      };
    });
  };

  const refreshSuggestions = async () => {
    const rawScope = document.getElementById("sdScope").value;
    const apiScope = rawScope === "STOP_XP" ? "XP" : rawScope;
    const type = document.getElementById("sdType").value;

    let res = null;
    if (draftCtx) {
      const stops = draftCtx.getStops();
      const baseList = (apiScope === "ALL" ? (state.lookups.dvDiKem || []) : draftCtx.computeSameWard());
      const suggestions = baseList.filter(dv => !type || dv.MaLoaiDVDK === type);
      res = { suggestions, stops, wards: [] };
    } else {
      const id = document.getElementById("sdLT").value;
      try {
        res = await api("GET", `/api/itineraries/${encodeURIComponent(id)}/suggest-services?scope=${encodeURIComponent(apiScope)}&type=${encodeURIComponent(type)}`);
      } catch {
        res = await api("GET", `/api/itineraries/${encodeURIComponent(id)}/service-suggestions?scope=${encodeURIComponent(apiScope)}&type=${encodeURIComponent(type)}`);
      }
      if (!res.stops) {
        try {
          const det = await api("GET", `/api/itineraries/${encodeURIComponent(id)}`);
          res.stops = det.stops || [];
        } catch {}
      }
    }

    allSuggestions = res.suggestions || [];
    currentStops = res.stops || (draftCtx ? draftCtx.getStops() : []);
    const wardsText = (res.wards || []).map(w => w.TenXP || w.MaXP).join(", ")
      || [...new Set(currentStops.map(s => s.TenXP || ddMap.get(s.MaDDDV)?.TenXP).filter(Boolean))].join(", ");
    document.getElementById("sdWards").textContent = "Các Xã/Phường trong lộ trình: " + (wardsText || "(Chưa có điểm đến)");

    const prevStop = document.getElementById("sdStop").value || (draftCtx?.preStopMa || "");
    const stopSel = document.getElementById("sdStop");
    stopSel.innerHTML = currentStops.length
      ? currentStops.map(s => `<option value="${esc(s.MaDDDV)}">${esc(s.TenDDDV || ddMap.get(s.MaDDDV)?.TenDDDV || s.MaDDDV)} (${esc(s.TenXP || ddMap.get(s.MaDDDV)?.TenXP || s.MaXP || "")})${s.MaDVDK ? ` • Đã đặt ×${s.SoLuongDVDK || 1}` : ""}</option>`).join("")
      : `<option value="">(Chưa có chặng nào)</option>`;
    if (prevStop && currentStops.some(s => s.MaDDDV === prevStop)) stopSel.value = prevStop;
    const selObj = currentStops.find(s => s.MaDDDV === stopSel.value);
    if (selObj && selObj.SoLuongDVDK) {
      document.getElementById("sdQty").value = selObj.SoLuongDVDK;
    }

    renderSuggestionsTable();
  };

  if (!draftCtx) document.getElementById("sdLT").onchange = refreshSuggestions;
  document.getElementById("sdScope").onchange = refreshSuggestions;
  document.getElementById("sdType").onchange = refreshSuggestions;
  document.getElementById("sdStop").onchange = () => {
    const selObj = currentStops.find(s => s.MaDDDV === document.getElementById("sdStop").value);
    if (selObj && selObj.SoLuongDVDK) document.getElementById("sdQty").value = selObj.SoLuongDVDK;
    renderSuggestionsTable();
  };
  document.getElementById("sdPrintEstimateBtn").onclick = () => {
    if (draftCtx && typeof draftCtx.onPrintCostEstimate === "function") {
      closeModal();
      draftCtx.onPrintCostEstimate();
      return;
    }
    const id = document.getElementById("sdLT").value;
    closeModal();
    openPrintReport("cost_estimate", id);
  };

  await refreshSuggestions();
}

// ============================================================================
// REAL-TIME INCIDENT HANDLER MODAL (SPEC v9: Swap or Cancel stops in ChiTietLichTrinh)
// ============================================================================
async function openIncidentLauncher() {
  const list = await api("GET", "/api/itineraries");
  if (!list.length) { showToast("Chưa có lịch trình nào!", "err"); return; }
  openIncidentModal(list[0].MaLT);
}

async function openIncidentModal(maLT, onUpdated = null, draftCtx = null) {
  if (!state.lookups) await refreshLookups();
  const lts = draftCtx ? [] : await api("GET", "/api/itineraries");
  const ddMap = new Map((state.lookups?.diemDen || []).map(d => [d.MaDDDV, d]));
  let selectedReplacement = "";
  let currentCandList = [];

  showModal({
    title: "Xử lý sự cố & Tái tối ưu lộ trình",
    large: true,
    bodyHtml: `
      <div class="split-2" style="grid-template-columns:1fr 1.15fr">
        <div>
          <div class="form-grid" style="grid-template-columns:1fr">
            <div class="field"><label>Lịch trình *</label>
              ${draftCtx
                ? `<input id="incLT" readonly value="${esc(draftCtx.label)}" />`
                : `<select id="incLT">${lts.map(x => `<option value="${esc(x.MaLT)}" ${x.MaLT === maLT ? "selected" : ""}>${esc(x.MaLT)} — ${esc(x.TenKhach || x.MaKH)}</option>`).join("")}</select>`}
            </div>
            <div class="field"><label>Điểm đến gặp sự cố *</label><select id="incStop"></select></div>
            <div class="field"><label>Phương án xử lý *</label>
              <select id="incAction">
                <option value="THAY">Đổi sang điểm thay thế &amp; tái tối ưu</option>
                <option value="BO">Hủy / Bỏ chặng khỏi lịch trình</option>
              </select>
            </div>
            <div class="field">
              <label>Lý do sự cố</label>
              <input id="incNote" placeholder="VD: Thời tiết xấu / Điểm đến đóng cửa đột xuất..." />
              <div class="pill-filter-row" id="incReasonChips" style="margin-top:6px">
                ${["Thời tiết xấu", "Điểm đến đóng cửa", "Ùn tắc giao thông", "Khách đổi lịch trình"].map(r => `<button type="button" class="cat-pill" data-reason="${esc(r)}">${esc(r)}</button>`).join("")}
              </div>
            </div>
          </div>
        </div>
        <div>
          <div id="incHint" style="font-size:12.5px;font-weight:700;color:var(--amber-600);margin-bottom:8px">Chọn điểm đến thay thế phù hợp:</div>
          <div class="table-wrap" style="max-height:310px">
            <table class="data-table">
              <thead><tr><th>Mã</th><th>Điểm thay thế đề xuất</th><th>Loại hình</th><th>Giá vé</th><th>Khoảng cách</th><th>Khung giờ</th></tr></thead>
              <tbody id="incCandTb"></tbody>
            </table>
          </div>
        </div>
      </div>`,
    footHtml: `
      <button class="btn btn-red" id="incExecBtn">${ico("check", 14)} Xác nhận xử lý sự cố</button>
      <button class="btn btn-outline" onclick="closeModal()">Đóng</button>`
  });

  document.querySelectorAll("#incReasonChips [data-reason]").forEach(btn => {
    btn.onclick = () => {
      document.getElementById("incNote").value = btn.dataset.reason;
      loadCandidates();
    };
  });

  const loadCandidates = async () => {
    const stopId = document.getElementById("incStop").value;
    const actionVal = document.getElementById("incAction").value;
    const reason = document.getElementById("incNote").value.trim();
    const isReplace = actionVal === "THAY";
    document.getElementById("incHint").textContent = isReplace
      ? "Chọn điểm đến thay thế (chưa có trong lịch trình — ưu tiên cùng loại/trong nhà khi mưa):"
      : "Chế độ Hủy / Bỏ chặng: điểm gặp sự cố sẽ bị loại khỏi ChiTietLichTrinh.";

    const data = draftCtx
      ? await api("POST", "/api/itineraries/preview/incident-candidates", {
          itinerary: draftCtx.itinerary, stops: draftCtx.stops, maDDDV: stopId, loaiSuCo: reason, ghiChu: reason
        })
      : await api("GET", `/api/itineraries/${encodeURIComponent(document.getElementById("incLT").value)}/incident-candidates?maDDDV=${encodeURIComponent(stopId)}&loaiSuCo=${encodeURIComponent(reason)}`);

    const cands = data.candidates || [];
    currentCandList = cands;
    const tb = document.getElementById("incCandTb");
    tb.innerHTML = cands.length === 0
      ? `<tr><td colspan="6" style="text-align:center;color:var(--text-subtle);padding:14px">Không có điểm thay thế khả dụng.</td></tr>`
      : cands.map(c => {
          const gv = c.GiaVe ?? ddMap.get(c.MaDDDV)?.GiaVe ?? 0;
          return `
          <tr data-id="${esc(c.MaDDDV)}">
            <td><b>${esc(c.MaDDDV)}</b></td>
            <td>${esc(c.TenDDDV)}</td>
            <td>${esc(c.TenLoaiDDDV || c.MaLoaiDDDV)}</td>
            <td class="tabular">${esc(fmtGiaVe(gv))}</td>
            <td class="tabular">${Number(c.KhoangCach || 0).toFixed(2)} km</td>
            <td class="tabular">${esc((c.GioMo || "").slice(0, 5))}–${esc((c.GioDong || "").slice(0, 5))}</td>
          </tr>`;
        }).join("");

    tb.querySelectorAll("tr[data-id]").forEach(tr => tr.onclick = () => {
      selectedReplacement = selectedReplacement === tr.dataset.id ? "" : tr.dataset.id;
      tb.querySelectorAll("tr").forEach(x => x.classList.toggle("selected", x.dataset.id === selectedReplacement));
    });
    if (isReplace && cands.length) {
      selectedReplacement = cands[0].MaDDDV;
      const first = tb.querySelector("tr[data-id]");
      if (first) first.classList.add("selected");
    } else {
      selectedReplacement = "";
    }
  };

  const loadStops = async () => {
    let stops = [];
    if (draftCtx) {
      stops = draftCtx.stops || [];
    } else {
      const id = document.getElementById("incLT").value;
      const detail = await api("GET", `/api/itineraries/${encodeURIComponent(id)}`);
      stops = detail.stops || [];
    }
    document.getElementById("incStop").innerHTML = stops.map(s => `<option value="${esc(s.MaDDDV)}">${esc(s.ThuTu || "-")}. ${esc(s.TenDDDV || s.MaDDDV)}${s.GioDen ? ` (${esc(String(s.GioDen).slice(0, 5))})` : ""}</option>`).join("");
    await loadCandidates();
  };

  if (!draftCtx) document.getElementById("incLT").onchange = loadStops;
  document.getElementById("incStop").onchange = loadCandidates;
  document.getElementById("incAction").onchange = loadCandidates;

  document.getElementById("incExecBtn").onclick = async () => {
    try {
      const stopId = document.getElementById("incStop").value;
      const phuongAn = document.getElementById("incAction").value;
      const lyDo = document.getElementById("incNote").value.trim() || (phuongAn === "THAY" ? "Đổi điểm sự cố" : "Hủy chặng sự cố");
      if (!stopId) throw new Error("Vui lòng chọn điểm đến gặp sự cố!");

      const useRep = phuongAn === "THAY" ? selectedReplacement : "";
      if (phuongAn === "THAY" && !useRep) {
        throw new Error("Vui lòng chọn một điểm thay thế trong bảng bên phải!");
      }
      const payload = {
        maDDDV: stopId,
        MaDDDV: stopId,
        phuongAn,
        maDDDVThayThe: useRep || null,
        MaDDDVThayThe: useRep || null,
        lyDo,
        loaiSuCo: lyDo,
        ghiChu: lyDo,
        reoptimize: true
      };

      if (draftCtx) {
        let res = null;
        try {
          res = await api("POST", "/api/itineraries/preview/incident", {
            itinerary: draftCtx.itinerary,
            stops: draftCtx.stops,
            ...payload
          });
        } catch {
          const oldStop = (draftCtx.stops || []).find(x => x.MaDDDV === stopId);
          let nextStops = (draftCtx.stops || []).filter(x => x.MaDDDV !== stopId).map(x => ({ ...x }));
          if (phuongAn === "THAY" && useRep) {
            const cand = currentCandList.find(c => c.MaDDDV === useRep) || ddMap.get(useRep) || { MaDDDV: useRep };
            nextStops.push({
              MaDDDV: cand.MaDDDV,
              TenDDDV: cand.TenDDDV || cand.MaDDDV,
              TenLoaiDDDV: cand.TenLoaiDDDV || "",
              TenXP: cand.TenXP || "",
              GiaVe: cand.GiaVe ?? ddMap.get(cand.MaDDDV)?.GiaVe ?? 0,
              GioMo: cand.GioMo || "",
              GioDong: cand.GioDong || "",
              ShapeDDDV: cand.ShapeDDDV || "",
              ThuTu: oldStop?.ThuTu || (nextStops.length + 1),
              NgayThamQuan: oldStop?.NgayThamQuan || draftCtx.itinerary?.NgayBD || "",
              GioDen: "",
              SoLuongVeDDDV: oldStop?.SoLuongVeDDDV || 1,
              dvDiKems: [],
              MaDVDK: null,
              SoLuongDVDK: null
            });
          }
          nextStops.sort((a, b) => Number(a.ThuTu || 999) - Number(b.ThuTu || 999));
          nextStops.forEach((s, idx) => { s.ThuTu = idx + 1; });
          const rc = await api("POST", "/api/itineraries/preview/recalc", { itinerary: draftCtx.itinerary, stops: nextStops });
          res = {
            ...rc,
            message: phuongAn === "THAY"
              ? `Đã hoán đổi chặng [${stopId}] -> [${useRep}] trên bản nháp (${lyDo}).`
              : `Đã hủy/loại bỏ chặng [${stopId}] khỏi bản nháp (${lyDo}).`
          };
        }
        closeModal();
        draftCtx.onApplyDraft(res);
        showInfoDialog("Xử lý sự cố & Tái tối ưu (Xem trước — Chưa lưu)", res.message || "Đã áp dụng xử lý sự cố trên bản nháp.");
        return;
      }

      const id = document.getElementById("incLT").value;
      const res = await api("POST", `/api/itineraries/${encodeURIComponent(id)}/incident`, payload);
      closeModal();
      showInfoDialog("Xử lý sự cố & Tái tối ưu lộ trình", res.message || "Đã xử lý sự cố và tái tối ưu lịch trình.");
      if (onUpdated) await onUpdated();
    } catch (e) { showToast(e.message, "err"); }
  };

  await loadStops();
}

// ============================================================================
// CUSTOMER-ITINERARY MAP PICKER (QTV / NV DASHBOARD)
// ============================================================================
async function openCustomerMapPicker() {
  if (!state.lookups) await refreshLookups();
  const khs = state.lookups?.khachHang || [];
  if (!khs.length) { showToast("Chưa có khách hàng nào trên hệ thống!", "err"); return; }

  showModal({
    title: "Bản đồ Điểm đến dịch vụ trong lịch trình Khách hàng",
    bodyHtml: `
      <div class="form-grid" style="grid-template-columns:1fr">
        <div class="field">
          <label>Chọn khách hàng (*)</label>
          <select id="pickKhMapSel">${khs.map(k => `<option value="${esc(k.MaKH)}">${esc(k.MaKH)} — ${esc(k.HoTen || `${k.HoKH || ""} ${k.TenKH || ""}`.trim())}${k.SDT ? " (" + esc(k.SDT) + ")" : ""}</option>`).join("")}</select>
        </div>
      </div>`,
    footHtml: `
      <button class="btn btn-teal" id="pickKhMapGo">${ico("map", 15)} Mở bản đồ ĐĐDV của KH</button>
      <button class="btn btn-outline" onclick="closeModal()">Đóng</button>`
  });
  document.getElementById("pickKhMapGo").onclick = () => {
    const ma = document.getElementById("pickKhMapSel").value;
    if (!ma) { showToast("Vui lòng chọn khách hàng!", "warn"); return; }
    closeModal();
    navigate("map", "KH:" + ma);
  };
}

// ============================================================================
// GIS WORKBENCH ROUTE
// ============================================================================
registerView("map", async (arg = "DD_ALL") => {
  await window.renderGisWorkbenchView(document.getElementById("root"), arg);
});

// ============================================================================
// STATISTICS & REPORTING CENTER — 6 INDICATORS (TK01–TK06) + INTERACTIVE SVG CHARTS
// ============================================================================
registerView("stats", async () => {
  const indicators = [
    ["TK01", "Điểm đến dịch vụ theo Loại điểm đến & Xã/Phường (kèm Giá vé TB)"],
    ["TK02", "Đối tác dịch vụ đi kèm theo Loại dịch vụ & Xã/Phường"],
    ["TK03", "Lượt lập Lịch trình & tổng quãng đường theo Nhân viên / thời gian"],
    ["TK04", "Tần suất ghé thăm Điểm đến & Tổng vé dự kiến (TongVeDuKien)"],
    ["TK05", "Cơ cấu Khách hàng theo Hạng thành viên & Giới tính"],
    ["TK06", "Doanh thu dự kiến Vé (DoanhThuVe) & DV đi kèm (DoanhThuDVDK) theo Loại điểm đến"]
  ];

  let chartMode = "vertical"; // "vertical" | "horizontal" | "donut"
  let lastData = null;

  renderShell(
    {
      title: "Trung tâm Báo cáo – Thống kê quản trị",
      sub: "6 chỉ tiêu phân tích kết hợp biểu đồ trực quan, xuất tệp CSV và in ấn"
    },
    `<div class="dash-container">
      <div class="card" style="margin-bottom:14px">
        <div class="card-title">
          <span class="card-title-left">${ico("sliders", 16)} Chọn chỉ tiêu thống kê &amp; bộ lọc thời gian</span>
        </div>
        <div class="pill-filter-row" id="stCodePills" style="margin-bottom:10px">
          ${indicators.map(([c, t], idx) => `<button type="button" class="cat-pill ${idx === 0 ? "active" : ""}" data-code="${c}" title="${esc(t)}">${c}</button>`).join("")}
        </div>
        <div class="filter-bar" style="margin-bottom:0">
          <label style="font-weight:700">Chỉ tiêu:</label>
          <select id="stCode" style="flex:1;min-width:260px">${indicators.map(([c, t]) => `<option value="${c}">${esc(c)} — ${esc(t)}</option>`).join("")}</select>
          <label style="font-weight:600">Từ ngày:</label><input id="stFrom" type="date" value="2024-01-01" />
          <label style="font-weight:600">Đến:</label><input id="stTo" type="date" value="2026-12-31" />
          <label style="font-weight:600">Năm:</label>
          <select id="stYear"><option value="">(Tất cả)</option><option>2024</option><option>2025</option><option>2026</option></select>
          <button class="btn btn-primary" id="stRun">${ico("search", 14)} Xem</button>
        </div>
      </div>

      <!-- Summary KPI Strip -->
      <div class="kpi-row kpi-row-4" id="stSummaryKpis" style="margin-bottom:14px"></div>

      <!-- Interactive SVG Chart Panel -->
      <div class="card" style="margin-bottom:14px">
        <div class="card-title">
          <span class="card-title-left">${ico("chart", 16)} Biểu đồ phân tích trực quan</span>
          <div class="tab-bar" id="stChartToggle" style="margin-bottom:0">
            <button type="button" class="tab-btn active" data-orient="vertical">Cột dọc</button>
            <button type="button" class="tab-btn" data-orient="horizontal">Thanh ngang</button>
            <button type="button" class="tab-btn" data-orient="donut">Donut tỉ lệ</button>
          </div>
        </div>
        <div id="stChartBox" style="width:100%;overflow-x:auto"></div>
      </div>

      <div class="card">
        <div class="card-title">
          <span class="card-title-left" id="stTitle">Kết quả phân tích</span>
          <span id="stCount" class="badge badge-blue tabular">0 dòng</span>
        </div>
        <div class="table-wrap" style="max-height:380px">
          <table class="data-table">
            <thead id="stThead"></thead>
            <tbody id="stTbody"></tbody>
          </table>
        </div>
        <div class="action-row">
          <button class="btn btn-blue" id="stPrint">${ico("printer", 15)} Xem / In Báo cáo tổng hợp</button>
          <button class="btn btn-teal" id="stCsv">${ico("download", 15)} Xuất dữ liệu ra CSV (Excel)</button>
        </div>
      </div>
    </div>`
  );

  const findCol = (cols, candidates, regex) => {
    for (const c of candidates) {
      if (cols.includes(c)) return c;
    }
    return cols.find(c => regex.test(c)) || null;
  };

  const buildChartSeries = (data) => {
    const cols = data.columns || [];
    const rows = data.rows || [];
    if (!rows.length || !cols.length) return [];

    // Explicit primary label & metric mapping for TK01-TK06 (SPEC v9)
    const codeUpper = String(data.code || "").toUpperCase();
    let resolvedLabel = null;
    let resolvedMetric = null;

    if (codeUpper === "TK01") {
      resolvedLabel = findCol(cols, ["Loại điểm đến", "TenLoaiDDDV"], /loại điểm đến|loại/i);
      resolvedMetric = findCol(cols, ["Số điểm đến", "SoDiemDen"], /số điểm|count/i);
    } else if (codeUpper === "TK02") {
      resolvedLabel = findCol(cols, ["Loại dịch vụ đi kèm", "TenLoaiDVDK"], /loại dịch vụ|loại dv/i);
      resolvedMetric = findCol(cols, ["Số đối tác", "SoDoiTac"], /số đối tác|count/i);
    } else if (codeUpper === "TK03") {
      resolvedLabel = findCol(cols, ["Nhân viên phụ trách", "HoTenNV", "TenNV"], /nhân viên|hotennv/i);
      resolvedMetric = findCol(cols, ["Tổng quãng đường (km)", "TongQuangDuong"], /quãng đường|km/i);
    } else if (codeUpper === "TK04") {
      resolvedLabel = findCol(cols, ["Tên điểm đến", "TenDDDV"], /tên điểm đến|tendddv/i);
      resolvedMetric = findCol(cols, ["TongVeDuKien", "Tổng vé dự kiến", "Tổng số vé dự kiến", "Tổng lượt ghé"], /tongvedukien|tổng vé|số vé|lượt ghé/i);
    } else if (codeUpper === "TK05") {
      resolvedLabel = findCol(cols, ["Hạng thành viên", "TenLoaiKH"], /hạng thành viên|tenloaikh/i);
      resolvedMetric = findCol(cols, ["Số khách hàng", "SoKhachHang"], /số khách|khách hàng/i);
    } else if (codeUpper === "TK06") {
      resolvedLabel = findCol(cols, ["Loại điểm đến", "TenLoaiDDDV"], /loại điểm đến|loại/i);
      const colTong = findCol(cols, ["TongDoanhThu", "Tổng doanh thu (đ)", "Tổng doanh thu dự kiến (VNĐ)"], /tổng doanh thu|tongdoanhthu/i);
      const colVe = findCol(cols, ["DoanhThuVe", "Doanh thu vé (đ)", "Doanh thu vé tham quan dự kiến (VNĐ)", "Doanh thu vé dự kiến (đ)"], /doanhthuve|doanh thu vé/i);
      const colDv = findCol(cols, ["DoanhThuDVDK", "Doanh thu DV đi kèm (đ)", "Doanh thu DV (đ)"], /doanhthudvdk|doanh thu dv/i);
      if (colVe && colDv && !colTong) {
        const agg = new Map();
        rows.forEach(r => {
          const k = String(r[resolvedLabel || cols[1] || cols[0]] || "Khác");
          const v = Number(r[colVe] || 0) + Number(r[colDv] || 0);
          agg.set(k, (agg.get(k) || 0) + v);
        });
        return [...agg.entries()]
          .map(([label, value]) => ({ label, value: Number(value.toFixed(2)) }))
          .sort((a, b) => b.value - a.value);
      }
      resolvedMetric = colTong || colVe || findCol(cols, [], /doanh thu|tổng tiền|giá vé/i) || cols[cols.length - 1];
    }

    if (resolvedLabel && resolvedMetric) {
      const agg = new Map();
      rows.forEach(r => {
        const k = String(r[resolvedLabel] || "Khác");
        agg.set(k, (agg.get(k) || 0) + Number(r[resolvedMetric] || 0));
      });
      return [...agg.entries()]
        .map(([label, value]) => ({ label, value: Number(value.toFixed(2)) }))
        .sort((a, b) => b.value - a.value);
    }

    // Generic fallback: prefer the last numeric column as primary metric
    let numCol = null;
    for (let i = cols.length - 1; i >= 0; i--) {
      const c = cols[i];
      if (rows.every(r => r[c] !== "" && r[c] !== null && r[c] !== undefined && !Number.isNaN(Number(r[c])))) {
        numCol = c;
        break;
      }
    }

    if (numCol) {
      const labelCol = cols.find(c => c !== numCol) || cols[0];
      const agg = new Map();
      rows.forEach(r => {
        const k = String(r[labelCol] || "Khác");
        agg.set(k, (agg.get(k) || 0) + Number(r[numCol] || 0));
      });
      return [...agg.entries()].map(([label, value]) => ({ label, value }));
    }

    // Fallback: group count by categorical column
    let grpCol = cols.length > 2 ? cols[2] : (cols.length > 1 ? cols[1] : cols[0]);
    for (let i = 1; i < cols.length; i++) {
      const uniq = new Set(rows.map(r => String(r[cols[i]] || "")));
      if (uniq.size >= 2 && uniq.size < rows.length) { grpCol = cols[i]; break; }
    }
    const agg = new Map();
    rows.forEach(r => {
      const k = String(r[grpCol] || "Khác");
      agg.set(k, (agg.get(k) || 0) + 1);
    });
    return [...agg.entries()].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value);
  };

  const renderStatsChart = () => {
    const kpiBox = document.getElementById("stSummaryKpis");
    const chartBox = document.getElementById("stChartBox");
    if (!lastData) return;

    const cols = lastData.columns || [];
    const rows = lastData.rows || [];
    const codeUpper = String(lastData.code || "").toUpperCase();
    const series = buildChartSeries(lastData).slice(0, 12);
    const totalVal = series.reduce((s, x) => s + x.value, 0);
    const maxItem = series.reduce((best, x) => (!best || x.value > best.value ? x : best), null);
    const avgVal = series.length ? (totalVal / series.length).toFixed(1) : "0";

    if (codeUpper === "TK06") {
      const colVe = findCol(cols, ["DoanhThuVe", "Doanh thu vé (đ)", "Doanh thu vé tham quan dự kiến (VNĐ)", "Doanh thu vé dự kiến (đ)"], /doanhthuve|doanh thu vé/i);
      const colDv = findCol(cols, ["DoanhThuDVDK", "Doanh thu DV đi kèm (đ)", "Doanh thu DV (đ)"], /doanhthudvdk|doanh thu dv/i);
      const sumVe = colVe ? rows.reduce((s, r) => s + Number(r[colVe] || 0), 0) : totalVal;
      const sumDv = colDv ? rows.reduce((s, r) => s + Number(r[colDv] || 0), 0) : 0;
      const sumAll = colVe && colDv ? (sumVe + sumDv) : totalVal;
      kpiBox.innerHTML = `
        ${kpiCard("TỔNG DOANH THU (TK06)", fmtMoney(sumAll), "#0B2545", "#E0F2FE", "wallet")}
        ${kpiCard("DOANH THU VÉ (DoanhThuVe)", fmtMoney(sumVe), "#0284C7", "#F0F9FF", "tag")}
        ${kpiCard("DOANH THU DV (DoanhThuDVDK)", fmtMoney(sumDv), "#0D9488", "#F0FDFA", "briefcase")}
        ${kpiCard("NHÓM CAO NHẤT", maxItem ? fmtMoney(maxItem.value) : "0 đ", "#D97706", "#FFFBEB", "award", "", maxItem?.label || "")}
      `;
    } else if (codeUpper === "TK04") {
      const colVeQty = findCol(cols, ["TongVeDuKien", "Tổng vé dự kiến", "Tổng số vé dự kiến"], /tongvedukien|tổng vé|số vé/i);
      const colLuot = findCol(cols, ["Tổng lượt ghé", "SoLuotGhe"], /lượt ghé/i);
      const sumVeQty = colVeQty ? rows.reduce((s, r) => s + Number(r[colVeQty] || 0), 0) : totalVal;
      const sumLuot = colLuot ? rows.reduce((s, r) => s + Number(r[colLuot] || 0), 0) : rows.length;
      kpiBox.innerHTML = `
        ${kpiCard("ĐIỂM ĐẾN THỐNG KÊ", rows.length, "#0B2545", "#E0F2FE", "pin")}
        ${kpiCard("TỔNG VÉ DỰ KIẾN (TongVeDuKien)", sumVeQty.toLocaleString("vi-VN"), "#0284C7", "#F0F9FF", "chart")}
        ${kpiCard("TỔNG LƯỢT GHÉ", sumLuot.toLocaleString("vi-VN"), "#0D9488", "#F0FDFA", "route")}
        ${kpiCard("ĐIỂM HOT NHẤT", maxItem ? maxItem.value.toLocaleString("vi-VN") : "0", "#D97706", "#FFFBEB", "award", "", maxItem?.label || "")}
      `;
    } else {
      kpiBox.innerHTML = `
        ${kpiCard("SỐ DÒNG BÁO CÁO", rows.length, "#0B2545", "#E0F2FE", "layers")}
        ${kpiCard("TỔNG CHỈ SỐ", totalVal.toLocaleString("vi-VN"), "#0284C7", "#F0F9FF", "chart")}
        ${kpiCard("NHÓM CAO NHẤT", maxItem ? maxItem.value.toLocaleString("vi-VN") : "0", "#0D9488", "#F0FDFA", "award")}
        ${kpiCard("TRUNG BÌNH / NHÓM", avgVal, "#D97706", "#FFFBEB", "compass")}
      `;
    }

    if (!series.length) {
      chartBox.innerHTML = `<div style="text-align:center;color:var(--text-subtle);padding:26px">Không có dữ liệu để vẽ biểu đồ cho bộ lọc này.</div>`;
      return;
    }

    const palette = ["#0284C7", "#0D9488", "#F59E0B", "#133C68", "#E11D48", "#6366F1", "#059669", "#0EA5E9"];
    const maxV = Math.max(1, ...series.map(s => s.value));

    if (chartMode === "donut") {
      const r = 68;
      const c = 2 * Math.PI * r;
      let offset = 0;
      const arcs = totalVal > 0 ? series.map((it, idx) => {
        const len = (it.value / totalVal) * c;
        const col = palette[idx % palette.length];
        const pct = Math.round((it.value / totalVal) * 100);
        const arc = `<circle cx="95" cy="95" r="${r}" fill="none" stroke="${col}" stroke-width="24"
          stroke-dasharray="${len.toFixed(2)} ${(c - len).toFixed(2)}"
          stroke-dashoffset="${(-offset).toFixed(2)}" transform="rotate(-90 95 95)">
          <title>${esc(it.label)}: ${it.value.toLocaleString("vi-VN")} (${pct}%)</title>
        </circle>`;
        offset += len;
        return arc;
      }).join("") : "";

      const legendHtml = series.map((it, idx) => {
        const col = palette[idx % palette.length];
        const pct = totalVal > 0 ? Math.round((it.value / totalVal) * 100) : 0;
        return `
          <div class="donut-legend-item">
            <span class="donut-legend-left">
              <span class="legend-dot" style="background:${col}"></span>
              <span style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(it.label)}</span>
            </span>
            <span class="tabular" style="font-weight:700;color:var(--navy-900)">${it.value.toLocaleString("vi-VN")} <span style="color:var(--text-subtle);font-weight:600">(${pct}%)</span></span>
          </div>`;
      }).join("");

      chartBox.innerHTML = `
        <div class="donut-wrap" style="padding:8px 12px">
          <svg width="190" height="190" viewBox="0 0 190 190" style="flex-shrink:0">
            <circle cx="95" cy="95" r="${r}" fill="none" stroke="#E2E8F0" stroke-width="24"/>
            ${arcs}
            <text x="95" y="92" text-anchor="middle" font-size="20" font-weight="800" fill="#0B2545">${totalVal.toLocaleString("vi-VN")}</text>
            <text x="95" y="110" text-anchor="middle" font-size="10.5" font-weight="700" fill="#64748B">TỔNG CỘNG</text>
          </svg>
          <div class="donut-legend" style="max-width:560px">${legendHtml}</div>
        </div>`;
      return;
    }

    if (chartMode === "horizontal") {
      const barH = 26;
      const gap = 10;
      const padL = 185;
      const padR = 95;
      const padT = 14;
      const width = 840;
      const plotW = width - padL - padR;
      const height = padT + series.length * (barH + gap) + 14;

      const bars = series.map((it, idx) => {
        const y = padT + idx * (barH + gap);
        const w = Math.max(4, Math.round((it.value / maxV) * plotW));
        const col = palette[idx % palette.length];
        const shortLbl = it.label.length > 26 ? it.label.slice(0, 24) + "…" : it.label;
        const pct = totalVal > 0 ? Math.round(it.value / totalVal * 100) : 0;
        return `
          <g>
            <text x="${padL - 10}" y="${y + 17}" text-anchor="end" font-size="11.5" font-weight="600" fill="#334155">${esc(shortLbl)}</text>
            <rect x="${padL}" y="${y}" width="${plotW}" height="${barH}" rx="6" fill="#F1F5F9"/>
            <rect x="${padL}" y="${y}" width="${w}" height="${barH}" rx="6" fill="${col}">
              <title>${esc(it.label)}: ${it.value.toLocaleString("vi-VN")} (${pct}%)</title>
            </rect>
            <text x="${padL + w + 8}" y="${y + 17}" font-size="11.5" font-weight="700" fill="#0B2545">${it.value.toLocaleString("vi-VN")} (${pct}%)</text>
          </g>`;
      }).join("");

      chartBox.innerHTML = `<svg viewBox="0 0 ${width} ${height}" width="100%" style="max-height:360px;display:block">${bars}</svg>`;
      return;
    }

    // Vertical Bar Chart
    const width = 860;
    const height = 250;
    const padL = 56;
    const padR = 20;
    const padT = 24;
    const padB = 54;
    const plotW = width - padL - padR;
    const plotH = height - padT - padB;
    const slotW = plotW / series.length;
    const barW = Math.min(48, Math.max(18, slotW * 0.56));

    const tickFracs = maxV <= 5
      ? Array.from({ length: maxV + 1 }, (_, k) => k / maxV)
      : [0, 0.25, 0.5, 0.75, 1];
    const grid = tickFracs.map(t => {
      const y = padT + plotH * (1 - t);
      const val = Math.round(maxV * t);
      return `
        <line x1="${padL}" y1="${y}" x2="${width - padR}" y2="${y}" stroke="#E2E8F0" stroke-dasharray="3,3"/>
        <text x="${padL - 8}" y="${y + 4}" text-anchor="end" font-size="10.5" fill="#64748B">${val.toLocaleString("vi-VN")}</text>`;
    }).join("");

    const bars = series.map((it, idx) => {
      const h = Math.max(3, Math.round((it.value / maxV) * plotH));
      const x = padL + idx * slotW + (slotW - barW) / 2;
      const y = padT + plotH - h;
      const col = palette[idx % palette.length];
      const shortLbl = it.label.length > 14 ? it.label.slice(0, 12) + "…" : it.label;
      const pct = totalVal > 0 ? Math.round(it.value / totalVal * 100) : 0;
      return `
        <g>
          <rect x="${x}" y="${y}" width="${barW}" height="${h}" rx="6" fill="${col}">
            <title>${esc(it.label)}: ${it.value.toLocaleString("vi-VN")} (${pct}%)</title>
          </rect>
          <text x="${x + barW / 2}" y="${y - 6}" text-anchor="middle" font-size="11" font-weight="700" fill="#0B2545">${it.value.toLocaleString("vi-VN")}</text>
          <text x="${x + barW / 2}" y="${padT + plotH + 18}" text-anchor="middle" font-size="10.5" font-weight="600" fill="#475569">${esc(shortLbl)}</text>
        </g>`;
    }).join("");

    chartBox.innerHTML = `<svg viewBox="0 0 ${width} ${height}" width="100%" style="max-height:260px;display:block">${grid}${bars}</svg>`;
  };

  const syncCodePills = (code) => {
    document.querySelectorAll("#stCodePills [data-code]").forEach(b => {
      b.classList.toggle("active", b.dataset.code === code);
    });
  };

  const runQuery = async () => {
    const code = document.getElementById("stCode").value;
    const from = document.getElementById("stFrom").value;
    const to = document.getElementById("stTo").value;
    const year = document.getElementById("stYear").value;
    syncCodePills(code);
    try {
      const data = await api("GET", `/api/stats?code=${encodeURIComponent(code)}&from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}&year=${encodeURIComponent(year)}`);
      lastData = data;
      document.getElementById("stTitle").textContent = data.title || code;
      document.getElementById("stCount").textContent = `${(data.rows || []).length} dòng dữ liệu`;
      document.getElementById("stThead").innerHTML = `<tr>${(data.columns || []).map(c => `<th>${esc(c)}</th>`).join("")}</tr>`;
      document.getElementById("stTbody").innerHTML = (data.rows || []).length === 0
        ? `<tr><td colspan="${Math.max(1, (data.columns || []).length)}" style="text-align:center;color:var(--text-subtle);padding:16px">Không có dữ liệu phù hợp bộ lọc.</td></tr>`
        : data.rows.map(r => `<tr>${data.columns.map(c => `<td>${esc(r[c] ?? "")}</td>`).join("")}</tr>`).join("");
      renderStatsChart();
    } catch (e) {
      showToast(e.message, "err");
    }
  };

  document.querySelectorAll("#stCodePills [data-code]").forEach(btn => {
    btn.onclick = () => {
      document.getElementById("stCode").value = btn.dataset.code;
      runQuery();
    };
  });

  document.querySelectorAll("#stChartToggle [data-orient]").forEach(btn => {
    btn.onclick = () => {
      chartMode = btn.dataset.orient;
      document.querySelectorAll("#stChartToggle [data-orient]").forEach(b => b.classList.toggle("active", b === btn));
      renderStatsChart();
    };
  });

  document.getElementById("stCode").onchange = runQuery;
  document.getElementById("stYear").onchange = runQuery;
  document.getElementById("stRun").onclick = runQuery;
  document.getElementById("stPrint").onclick = () => openPrintReport("summary", "", {
    code: document.getElementById("stCode").value,
    from: document.getElementById("stFrom").value,
    to: document.getElementById("stTo").value,
    year: document.getElementById("stYear").value
  });
  document.getElementById("stCsv").onclick = async () => {
    const params = {
      code: document.getElementById("stCode").value,
      from: document.getElementById("stFrom").value,
      to: document.getElementById("stTo").value,
      year: document.getElementById("stYear").value
    };
    try {
      const res = await api("POST", "/api/native/save-csv", params);
      if (res && res.path) {
        showToast("Đã xuất tệp CSV thành công:\n" + res.path, "ok");
      } else {
        window.location.href = `/api/stats/csv?code=${encodeURIComponent(params.code)}&from=${encodeURIComponent(params.from)}&to=${encodeURIComponent(params.to)}&year=${encodeURIComponent(params.year)}`;
      }
    } catch (e) { showToast(e.message, "err"); }
  };

  await runQuery();
});
