/* ============================================================================
   CRM, DESTINATIONS, LOOKUP & 7 CATALOGS — 11-TABLE ERD + MAP PICKER (WKT)
   ============================================================================ */

// ============================================================================
// DESTINATIONS (DiemDenDichVu: MaDDDV, MaLoaiDDDV, MaXP, TenDDDV, GioMo, GioDong, ShapeDDDV, GiaVe)
// ============================================================================
registerView("destinations", async (openMa = null) => {
  await refreshLookups();
  let isNew = false;
  let curMa = openMa || "";
  const lu = state.lookups || { loaiDDDV: [], xaPhuong: [] };

  renderShell(
    {
      title: "Quản lý Điểm đến dịch vụ (DiemDenDichVu)",
      sub: "Quản trị điểm tham quan TP. Nha Trang: MaDDDV, TenDDDV, MaLoaiDDDV, MaXP, GioMo–GioDong, GiaVe (>=0) và WKT ShapeDDDV"
    },
    `<div class="split-2">
      <div class="card">
        <div class="card-title">
          <span class="card-title-left">${ico("pin", 16)} Danh sách điểm đến dịch vụ</span>
          <span class="badge badge-blue tabular" id="ddCountBadge">0 điểm</span>
        </div>
        <div class="filter-bar">
          <input id="ddTim" placeholder="Tìm mã / tên điểm đến..." style="flex:1;min-width:130px" />
          <select id="ddLocXP">
            <option value="">(Tất cả Xã/Phường)</option>
            ${(lu.xaPhuong || []).map(x => `<option value="${esc(x.MaXP)}">${esc(x.TenXP)}</option>`).join("")}
          </select>
        </div>
        <div class="pill-filter-row" id="ddCatPills" style="margin-bottom:9px">
          <button type="button" class="cat-pill active" data-loai="">Tất cả</button>
          ${(lu.loaiDDDV || []).map(l => `<button type="button" class="cat-pill" data-loai="${esc(l.MaLoaiDDDV)}">${esc(l.MaLoaiDDDV)} • ${esc(l.TenLoaiDDDV)}</button>`).join("")}
        </div>
        <div class="table-wrap" style="max-height:430px">
          <table class="data-table">
            <thead><tr><th>Mã</th><th>Tên điểm đến</th><th>Loại / TL</th><th>Phường/Xã</th><th>Giờ mở–đóng</th><th>Giá vé</th><th>Tọa độ (Point)</th></tr></thead>
            <tbody id="ddTbody"></tbody>
          </table>
        </div>
        <div class="action-row">
          <button class="btn btn-outline btn-sm" id="ddResetLoc">${ico("refresh", 13)} Xóa bộ lọc</button>
          <button class="btn btn-teal btn-sm" onclick="navigate('map','DD_ALL')">${ico("map", 13)} Bản đồ GIS</button>
          <button class="btn btn-blue btn-sm" onclick="navigate('lookup')">${ico("search", 13)} Tra cứu điểm đến</button>
        </div>
      </div>

      <div class="card">
        <div class="card-title">
          <span class="card-title-left">${ico("edit", 16)} Chi tiết Điểm đến &amp; Hình học WKT (ShapeDDDV)</span>
          <span class="badge badge-teal tabular" id="ddCoordBadge">Chưa có tọa độ</span>
        </div>
        <div class="form-grid">
          <div class="field"><label>Mã điểm đến (MaDDDV *)</label><input id="ddMa" placeholder="VD: DD028" /></div>
          <div class="field"><label>Loại hình (MaLoaiDDDV *)</label>
            <select id="ddLoai">${(lu.loaiDDDV || []).map(l => `<option value="${esc(l.MaLoaiDDDV)}">${esc(l.TenLoaiDDDV)} (${l.ThoiLuongThamQuan || 60}p)</option>`).join("")}</select>
          </div>
          <div class="field col-span-2"><label>Tên điểm đến (TenDDDV *)</label><input id="ddTen" placeholder="Nhập tên điểm tham quan / dịch vụ..." /></div>
          <div class="field"><label>Xã / Phường (MaXP *)</label>
            <select id="ddXP">${(lu.xaPhuong || []).map(x => `<option value="${esc(x.MaXP)}">${esc(x.MaXP)} — ${esc(x.TenXP)}</option>`).join("")}</select>
          </div>
          <div class="field"><label>Giá vé tham quan (GiaVe VNĐ &gt;= 0 *)</label><input id="ddGiaVe" type="number" min="0" step="1000" value="0" placeholder="0 = Miễn phí" /></div>
          <div class="field"><label>Giờ mở cửa (GioMo *)</label><input id="ddGioMo" type="time" /></div>
          <div class="field"><label>Giờ đóng cửa (GioDong *)</label><input id="ddGioDong" type="time" /></div>
          <div class="field col-span-2">
            <label>Hình học điểm WKT — ShapeDDDV: <code>POINT(KinhDo ViDo)</code> (*)</label>
            <input id="ddShape" placeholder="POINT(109.1925 12.2405)" />
          </div>
          <div class="field col-span-2">
            <div style="display:flex;flex-wrap:wrap;gap:7px">
              <button type="button" class="btn btn-teal btn-sm" id="ddPickGis">${ico("target", 14)} Chọn trên Bản đồ GIS</button>
              <button type="button" class="btn btn-outline btn-sm" id="ddTamXP">${ico("pin", 14)} Lấy tâm Xã/Phường</button>
              <button type="button" class="btn btn-blue btn-sm" id="ddGMap">${ico("external", 14)} Xem Google Maps</button>
            </div>
          </div>
        </div>
        <div id="ddCalcInfo" style="margin-top:10px;padding:9px 12px;border-radius:8px;background:var(--surface-2);border:1px solid var(--border);font-size:12px;color:var(--text-muted);line-height:1.55"></div>
        <div class="action-row">
          <button class="btn btn-teal" id="ddThem">${ico("plus", 15)} Thêm mới</button>
          <button class="btn btn-primary" id="ddLuu">${ico("save", 15)} Lưu</button>
          <button class="btn btn-red" id="ddXoa">${ico("trash", 14)} Xóa</button>
        </div>
      </div>
    </div>`
  );

  let rows = [];
  let selectedLoaiFilter = "";

  const updateCoordPreview = () => {
    const raw = document.getElementById("ddShape").value.trim();
    const pt = parseWktPoint(raw);
    const badge = document.getElementById("ddCoordBadge");
    if (pt) {
      badge.textContent = `Lat ${pt.lat.toFixed(4)}° • Lon ${pt.lng.toFixed(4)}°`;
      badge.className = "badge badge-teal tabular";
    } else {
      badge.textContent = "Định dạng POINT(lon lat)";
      badge.className = "badge badge-orange";
    }
    const loaiObj = (lu.loaiDDDV || []).find(l => l.MaLoaiDDDV === document.getElementById("ddLoai").value);
    const xpObj = (lu.xaPhuong || []).find(x => x.MaXP === document.getElementById("ddXP").value);
    const gioMo = document.getElementById("ddGioMo").value;
    const gioDong = document.getElementById("ddGioDong").value;
    const soGio = calcSoGioMoCua(gioMo, gioDong);
    const giaVeVal = Number(document.getElementById("ddGiaVe").value || 0);
    const calcBox = document.getElementById("ddCalcInfo");
    if (calcBox) {
      calcBox.innerHTML = `
        <b>Thuộc tính suy diễn (Query):</b>
        Loại: <b>${esc(loaiObj?.TenLoaiDDDV || "—")}</b> (Thời lượng: <b class="tabular">${esc(loaiObj?.ThoiLuongThamQuan || 60)} phút</b>) •
        Phường: <b>${esc(xpObj?.TenXP || "—")}</b> •
        Số giờ mở cửa (<code>SoGioMoCua</code>): <b class="tabular">${soGio} giờ</b> •
        Giá vé: <b class="tabular" style="color:var(--teal-600)">${esc(fmtGiaVe(giaVeVal))}</b> •
        Tọa độ: <span class="tabular">${pt ? `ViDo ${pt.lat.toFixed(4)}, KinhDo ${pt.lng.toFixed(4)}` : "—"}</span>`;
    }
  };

  const getWardCentroid = (maXP) => {
    const w = (lu.xaPhuong || []).find(x => x.MaXP === maXP);
    if (!w) return null;
    const met = computePolygonMetrics(w.ShapeXP || "");
    if (met) return { lat: met.centroidLat, lng: met.centroidLng };
    const lat = Number(w.ViDo ?? w.lat);
    const lng = Number(w.KinhDo ?? w.lng);
    if (Number.isFinite(lat) && Number.isFinite(lng) && (lat !== 0 || lng !== 0)) return { lat, lng };
    return { lat: 12.2405, lng: 109.1925 };
  };

  const fillForm = (d) => {
    isNew = !d;
    if (!d) {
      document.getElementById("ddMa").value = "";
      document.getElementById("ddMa").readOnly = false;
      document.getElementById("ddTen").value = "";
      document.getElementById("ddGiaVe").value = "0";
      document.getElementById("ddGioMo").value = "07:30";
      document.getElementById("ddGioDong").value = "17:30";
      document.getElementById("ddShape").value = "POINT(109.1925 12.2405)";
      updateCoordPreview();
      document.querySelectorAll("#ddTbody tr").forEach(tr => tr.classList.remove("selected"));
      return;
    }
    curMa = d.MaDDDV;
    document.getElementById("ddMa").value = d.MaDDDV || "";
    document.getElementById("ddMa").readOnly = true;
    document.getElementById("ddTen").value = d.TenDDDV || "";
    document.getElementById("ddLoai").value = d.MaLoaiDDDV || "";
    document.getElementById("ddXP").value = d.MaXP || "";
    document.getElementById("ddGiaVe").value = Number(d.GiaVe ?? 0);
    document.getElementById("ddGioMo").value = (d.GioMo || "07:30").slice(0, 5);
    document.getElementById("ddGioDong").value = (d.GioDong || "17:30").slice(0, 5);
    const pt = extractPointLatLng(d, "ShapeDDDV");
    document.getElementById("ddShape").value = d.ShapeDDDV || (pt ? formatWktPoint(pt.lng, pt.lat) : "");
    updateCoordPreview();
    document.querySelectorAll("#ddTbody tr").forEach(tr => tr.classList.toggle("selected", tr.dataset.id === curMa));
  };

  const loadList = async () => {
    const kw = document.getElementById("ddTim").value;
    const xp = document.getElementById("ddLocXP").value;
    rows = await api("GET", `/api/destinations?kw=${encodeURIComponent(kw)}&loai=${encodeURIComponent(selectedLoaiFilter)}&xp=${encodeURIComponent(xp)}`);
    document.getElementById("ddCountBadge").textContent = `${rows.length} điểm`;
    const tb = document.getElementById("ddTbody");
    tb.innerHTML = rows.length === 0
      ? `<tr><td colspan="7" style="text-align:center;color:var(--text-subtle);padding:18px">Không tìm thấy điểm đến nào.</td></tr>`
      : rows.map(r => {
          const pt = extractPointLatLng(r, "ShapeDDDV");
          const coordText = pt ? `${pt.lat.toFixed(4)}, ${pt.lng.toFixed(4)}` : (r.ShapeDDDV || "—");
          const soGio = r.SoGioMoCua ?? calcSoGioMoCua(r.GioMo, r.GioDong);
          const gv = Number(r.GiaVe ?? 0);
          return `
            <tr data-id="${esc(r.MaDDDV)}" class="${r.MaDDDV === curMa ? "selected" : ""}">
              <td><b>${esc(r.MaDDDV)}</b></td>
              <td>${esc(r.TenDDDV)}</td>
              <td style="font-size:11.5px">${esc(r.TenLoaiDDDV || r.MaLoaiDDDV)}<div style="color:var(--text-subtle)">${esc(r.ThoiLuongThamQuan || 60)}p</div></td>
              <td>${esc(r.TenXP || r.MaXP)}</td>
              <td class="tabular">${esc((r.GioMo || "").slice(0, 5))}–${esc((r.GioDong || "").slice(0, 5))}<div style="font-size:11px;color:var(--text-subtle)">${soGio} giờ</div></td>
              <td class="tabular"><span class="badge ${gv <= 0 ? "badge-teal" : "badge-blue"}">${esc(fmtGiaVe(gv))}</span></td>
              <td class="tabular" style="font-size:11.5px;color:var(--text-subtle)">${esc(coordText)}</td>
            </tr>`;
        }).join("");
    tb.querySelectorAll("tr[data-id]").forEach(tr => tr.onclick = () => fillForm(rows.find(x => x.MaDDDV === tr.dataset.id)));
    if (curMa) {
      const m = rows.find(x => x.MaDDDV === curMa);
      if (m) fillForm(m);
    } else if (rows.length) {
      fillForm(rows[0]);
    }
  };

  ["ddShape", "ddLoai", "ddXP", "ddGioMo", "ddGioDong", "ddGiaVe"].forEach(id => {
    const el = document.getElementById(id);
    if (el) {
      el.addEventListener("input", updateCoordPreview);
      el.addEventListener("change", updateCoordPreview);
    }
  });
  document.querySelectorAll("#ddCatPills .cat-pill").forEach(btn => {
    btn.onclick = () => {
      selectedLoaiFilter = btn.dataset.loai;
      document.querySelectorAll("#ddCatPills .cat-pill").forEach(b => b.classList.toggle("active", b === btn));
      loadList();
    };
  });
  document.getElementById("ddTim").oninput = loadList;
  document.getElementById("ddLocXP").onchange = loadList;
  document.getElementById("ddResetLoc").onclick = () => {
    document.getElementById("ddTim").value = "";
    document.getElementById("ddLocXP").value = "";
    selectedLoaiFilter = "";
    document.querySelectorAll("#ddCatPills .cat-pill").forEach((b, i) => b.classList.toggle("active", i === 0));
    loadList();
  };
  document.getElementById("ddTamXP").onclick = () => {
    const cen = getWardCentroid(document.getElementById("ddXP").value);
    if (cen) {
      document.getElementById("ddShape").value = formatWktPoint(cen.lng, cen.lat);
      updateCoordPreview();
    }
  };
  document.getElementById("ddPickGis").onclick = () => {
    const curPt = parseWktPoint(document.getElementById("ddShape").value);
    openMapPickerModal({
      lat: curPt ? curPt.lat : 12.2405,
      lng: curPt ? curPt.lng : 109.1925,
      title: "Chọn tọa độ Điểm đến dịch vụ (ShapeDDDV) trên Bản đồ GIS",
      onPick: ({ lat, lng, wkt, maXP, tenXP }) => {
        document.getElementById("ddShape").value = wkt || formatWktPoint(lng, lat);
        updateCoordPreview();
        const xpSel = document.getElementById("ddXP");
        if (maXP && [...xpSel.options].some(o => o.value === maXP)) {
          xpSel.value = maXP;
          showToast(`Đã điền ${formatWktPoint(lng, lat)} — tự nhận diện ${tenXP} (${maXP}).`, "ok");
        } else {
          showToast(`Đã điền tọa độ ${formatWktPoint(lng, lat)}.`, "ok");
        }
      }
    });
  };
  document.getElementById("ddGMap").onclick = () => {
    const pt = parseWktPoint(document.getElementById("ddShape").value);
    if (!pt) { showToast("ShapeDDDV chưa đúng định dạng POINT(lon lat)!", "warn"); return; }
    api("POST", "/api/native/open-url", { url: `https://www.google.com/maps?q=${pt.lat},${pt.lng}` });
  };
  document.getElementById("ddThem").onclick = () => {
    fillForm(null);
    document.getElementById("ddTen").focus();
  };
  document.getElementById("ddLuu").onclick = async () => {
    try {
      const shapeStr = document.getElementById("ddShape").value.trim();
      const pt = parseWktPoint(shapeStr);
      if (!pt) throw new Error("ShapeDDDV phải có định dạng hợp lệ POINT(KinhDo ViDo), ví dụ: POINT(109.1925 12.2405).");
      const giaVe = Number(document.getElementById("ddGiaVe").value || 0);
      if (!Number.isFinite(giaVe) || giaVe < 0) throw new Error("R14: Giá vé tham quan (GiaVe) phải >= 0!");
      const res = await api("POST", "/api/destinations/save", {
        isNew,
        MaDDDV: document.getElementById("ddMa").value.trim(),
        TenDDDV: document.getElementById("ddTen").value.trim(),
        MaLoaiDDDV: document.getElementById("ddLoai").value,
        MaXP: document.getElementById("ddXP").value,
        GioMo: document.getElementById("ddGioMo").value,
        GioDong: document.getElementById("ddGioDong").value,
        GiaVe: giaVe,
        ShapeDDDV: formatWktPoint(pt.lng, pt.lat)
      });
      curMa = res.maDDDV || res.MaDDDV || document.getElementById("ddMa").value.trim();
      invalidateGisCache();
      showToast(res.message || "Đã lưu điểm đến dịch vụ.", "ok");
      await refreshLookups();
      await loadList();
    } catch (e) { showToast(e.message, "err"); }
  };
  document.getElementById("ddXoa").onclick = async () => {
    if (!curMa || isNew) return;
    if (!confirm("Xóa điểm đến [" + curMa + "]?")) return;
    try {
      const res = await api("POST", "/api/destinations/delete", { maDDDV: curMa });
      curMa = "";
      invalidateGisCache();
      showToast(res.message || "Đã xóa điểm đến.", "ok");
      await refreshLookups();
      await loadList();
    } catch (e) { showToast(e.message, "err"); }
  };

  await loadList();
});

// ============================================================================
// DESTINATION LOOKUP & HISTORY (TraCuuDiemDen)
// ============================================================================
registerView("lookup", async (openMa = null) => {
  await refreshLookups();
  const lu = state.lookups || { loaiDDDV: [], xaPhuong: [] };
  let curItem = null;
  let myLtIds = null;
  if (state.session.isKH) {
    try {
      const myLts = await api("GET", "/api/itineraries");
      myLtIds = new Set(myLts.map(x => x.MaLT));
    } catch { myLtIds = new Set(); }
  }

  renderShell(
    {
      title: "Tra cứu Điểm đến dịch vụ & Bản đồ GIS",
      sub: "Lọc theo từ khóa, Loại điểm đến (MaLoaiDDDV), Xã/Phường (MaXP), khung giờ mở cửa và mở nhanh trên Bản đồ GIS"
    },
    `<div class="card" style="margin-bottom:14px">
      <div class="card-title">
        <span class="card-title-left">${ico("search", 16)} Bộ lọc tra cứu điểm đến</span>
      </div>
      <div class="filter-bar" style="margin-bottom:0">
        <input id="tcKw" placeholder="Từ khóa (tên hoặc mã điểm đến)..." style="flex:1;min-width:190px" />
        <select id="tcLoai"><option value="">(Tất cả loại hình)</option>${(lu.loaiDDDV || []).map(l => `<option value="${esc(l.MaLoaiDDDV)}">${esc(l.TenLoaiDDDV)} (${l.ThoiLuongThamQuan || 60}p)</option>`).join("")}</select>
        <select id="tcXP"><option value="">(Tất cả Xã/Phường)</option>${(lu.xaPhuong || []).map(x => `<option value="${esc(x.MaXP)}">${esc(x.TenXP)}</option>`).join("")}</select>
        <label style="font-size:12px;font-weight:700;color:var(--text-muted)">Mở lúc:</label><input id="tcGio" type="time" />
        <button class="btn btn-primary" id="tcTim">${ico("search", 14)} Tìm</button>
        <button class="btn btn-outline" id="tcXoa">${ico("refresh", 14)} Xóa</button>
      </div>
    </div>
    <div class="split-2" style="grid-template-columns:1.2fr 1fr">
      <div class="card">
        <div class="card-title">
          <span class="card-title-left">${ico("pin", 16)} Kết quả điểm đến phù hợp</span>
          <span id="tcCount" class="badge badge-blue tabular">0 điểm đến</span>
        </div>
        <div class="table-wrap" style="max-height:420px">
          <table class="data-table">
            <thead><tr><th>Mã</th><th>Tên điểm đến</th><th>Loại hình</th><th>Xã/Phường</th><th>Giờ mở – đóng</th><th>Thời lượng</th><th>Giá vé</th><th>ShapeDDDV</th></tr></thead>
            <tbody id="tcTbody"></tbody>
          </table>
        </div>
        <div class="action-row">
          <button class="btn btn-teal" onclick="navigate('map','DD_ALL')">${ico("map", 15)} Bản đồ GIS tổng quan</button>
          ${state.session.isGuest ? "" : `<button class="btn btn-accent" id="tcAddLT">${ico("plus", 15)} Đưa vào Lịch trình</button>`}
        </div>
      </div>

      <div class="card">
        <div class="card-title">
          <span class="card-title-left">${ico("compass", 16)} Chi tiết điểm đến &amp; Định vị GIS</span>
        </div>
        <div id="tcDetailCard" style="background:var(--surface-2);padding:12px 14px;border:1px solid var(--border);border-radius:9px;margin:0 0 12px;min-height:112px;line-height:1.55;font-size:13px"></div>
        ${state.session.isGuest ? "" : `
        <div style="font-weight:700;color:var(--navy-900);margin-bottom:6px;font-size:12.5px">Lịch sử phục vụ trong các lịch trình (Nháy đúp để mở lịch trình):</div>
        <div class="table-wrap" style="max-height:235px">
          <table class="data-table">
            <thead><tr><th>Mã LT</th><th>Khách hàng</th><th>Ngày đi</th><th>Khung giờ</th><th>Trạng thái</th></tr></thead>
            <tbody id="tcHistTbody"></tbody>
          </table>
        </div>`}
        <div class="action-row">
          <button class="btn btn-teal" id="tcViewGis">${ico("map", 14)} Xem trên Bản đồ GIS</button>
          <button class="btn btn-blue" id="tcGMap">${ico("external", 14)} Google Maps</button>
          ${(state.session.isAdmin || state.session.isNV) ? `<button class="btn btn-primary" id="tcEditBtn">${ico("edit", 14)} Mở form Quản lý</button>` : ""}
        </div>
      </div>
    </div>`
  );

  const selectItem = async (d) => {
    curItem = d;
    if (!d) return;
    document.querySelectorAll("#tcTbody tr").forEach(tr => tr.classList.toggle("selected", tr.dataset.id === d.MaDDDV));
    const pt = extractPointLatLng(d, "ShapeDDDV");
    const shapeTxt = d.ShapeDDDV || (pt ? formatWktPoint(pt.lng, pt.lat) : "—");
    const soGio = d.SoGioMoCua ?? calcSoGioMoCua(d.GioMo, d.GioDong);
    const gv = Number(d.GiaVe ?? 0);
    document.getElementById("tcDetailCard").innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;margin-bottom:8px">
        <b style="font-size:14.5px;color:var(--navy-900)">${esc(d.TenDDDV)} (${esc(d.MaDDDV)})</b>
        <div style="display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end">
          <span class="badge badge-blue">${esc(d.TenLoaiDDDV || d.MaLoaiDDDV)}</span>
          <span class="badge ${gv <= 0 ? "badge-teal" : "badge-orange"} tabular">${esc(fmtGiaVe(gv))}</span>
        </div>
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px 12px;font-size:12.5px;color:var(--text-muted);margin-bottom:8px">
        <span><b>Xã / Phường:</b> ${esc(d.TenXP || d.MaXP)}</span>
        <span><b>Thời lượng:</b> <b class="tabular">${esc(d.ThoiLuongThamQuan || 60)} phút</b></span>
        <span><b>Giờ mở – đóng:</b> <b class="tabular">${esc((d.GioMo || "").slice(0, 5))} – ${esc((d.GioDong || "").slice(0, 5))}</b> (${soGio} giờ)</span>
        <span><b>Tọa độ WGS84:</b> <span class="tabular">${pt ? `${pt.lat.toFixed(4)}°N, ${pt.lng.toFixed(4)}°E` : "—"}</span></span>
      </div>
      <div style="font-size:12px;color:var(--text-subtle);background:var(--surface);border:1px solid var(--border);border-radius:6px;padding:5px 8px;font-family:monospace">
        ShapeDDDV: ${esc(shapeTxt)}
      </div>`;

    const hb = document.getElementById("tcHistTbody");
    if (hb) {
      try {
        const hist = await api("GET", `/api/destinations/${encodeURIComponent(d.MaDDDV)}/history`);
        hb.innerHTML = hist.length === 0
          ? `<tr><td colspan="5" style="text-align:center;color:var(--text-subtle);padding:12px">Điểm đến chưa xuất hiện trong lịch trình nào.</td></tr>`
          : hist.map(h => {
              const gDi = h.GioDi || (h.GioDen ? addMinutesToTime(h.GioDen, d.ThoiLuongThamQuan || 60) : "");
              const stLabel = computeDynamicStopStatus(h.GioDen, h.NgayThamQuan);
              return `<tr data-lt="${esc(h.MaLT)}"><td><b>${esc(h.MaLT)}</b></td><td>${esc(h.TenKhach || h.MaKH || "")}</td><td>${fmtDateVn(h.NgayThamQuan)}</td><td class="tabular">${esc(h.GioDen || "")}${gDi ? `–${esc(gDi)}` : ""}</td><td>${statusBadge(stLabel)}</td></tr>`;
            }).join("");
        hb.querySelectorAll("tr[data-lt]").forEach(tr => {
          tr.ondblclick = () => {
            if (myLtIds && !myLtIds.has(tr.dataset.lt)) {
              showToast("Lịch trình này thuộc khách hàng khác — bạn chỉ có thể mở lịch trình của mình.", "warn");
              return;
            }
            navigate("itineraries", tr.dataset.lt);
          };
        });
      } catch {
        hb.innerHTML = `<tr><td colspan="5" style="text-align:center;color:var(--text-subtle);padding:12px">Không tải được lịch sử phục vụ.</td></tr>`;
      }
    }
  };

  const search = async (preferredMa = null) => {
    const rows = await api("GET",
      `/api/destinations?kw=${encodeURIComponent(document.getElementById("tcKw").value)}&loai=${encodeURIComponent(document.getElementById("tcLoai").value)}&xp=${encodeURIComponent(document.getElementById("tcXP").value)}&gio=${encodeURIComponent(document.getElementById("tcGio").value)}`);
    document.getElementById("tcCount").textContent = `${rows.length} điểm đến`;
    const tb = document.getElementById("tcTbody");
    tb.innerHTML = rows.length === 0
      ? `<tr><td colspan="8" style="text-align:center;color:var(--text-subtle);padding:16px">Không tìm thấy điểm đến phù hợp.</td></tr>`
      : rows.map(r => {
          const pt = extractPointLatLng(r, "ShapeDDDV");
          const wktShort = r.ShapeDDDV || (pt ? formatWktPoint(pt.lng, pt.lat) : "—");
          const soGio = r.SoGioMoCua ?? calcSoGioMoCua(r.GioMo, r.GioDong);
          const gv = Number(r.GiaVe ?? 0);
          return `
            <tr data-id="${esc(r.MaDDDV)}">
              <td><b>${esc(r.MaDDDV)}</b></td>
              <td>${esc(r.TenDDDV)}</td>
              <td>${esc(r.TenLoaiDDDV || r.MaLoaiDDDV)}</td>
              <td>${esc(r.TenXP || r.MaXP)}</td>
              <td class="tabular">${esc((r.GioMo || "").slice(0, 5))}–${esc((r.GioDong || "").slice(0, 5))}<div style="font-size:11px;color:var(--text-subtle)">${soGio} giờ</div></td>
              <td class="tabular">${esc(r.ThoiLuongThamQuan || 60)} phút</td>
              <td class="tabular"><span class="badge ${gv <= 0 ? "badge-teal" : "badge-blue"}">${esc(fmtGiaVe(gv))}</span></td>
              <td class="tabular" style="font-size:11px;color:var(--text-subtle)">${esc(wktShort)}</td>
            </tr>`;
        }).join("");
    tb.querySelectorAll("tr[data-id]").forEach(tr => tr.onclick = () => selectItem(rows.find(x => x.MaDDDV === tr.dataset.id)));
    const target = preferredMa ? rows.find(x => x.MaDDDV === preferredMa) : null;
    if (target) {
      await selectItem(target);
      const selTr = tb.querySelector("tr.selected");
      if (selTr) selTr.scrollIntoView({ block: "nearest" });
    } else if (rows.length) {
      await selectItem(rows[0]);
    } else {
      document.getElementById("tcDetailCard").innerHTML = `<div style="color:var(--text-subtle);text-align:center;padding:18px">Chưa có điểm đến nào được chọn.</div>`;
    }
  };

  document.getElementById("tcTim").onclick = () => search();
  document.getElementById("tcKw").onkeydown = (ev) => { if (ev.key === "Enter") search(); };
  document.getElementById("tcLoai").onchange = () => search();
  document.getElementById("tcXP").onchange = () => search();
  document.getElementById("tcXoa").onclick = () => {
    ["tcKw", "tcLoai", "tcXP", "tcGio"].forEach(id => document.getElementById(id).value = "");
    search();
  };
  document.getElementById("tcViewGis").onclick = () => {
    if (curItem) navigate("map", "DD:" + curItem.MaDDDV);
    else navigate("map", "DD_ALL");
  };
  document.getElementById("tcGMap").onclick = () => {
    const pt = extractPointLatLng(curItem, "ShapeDDDV");
    if (pt) api("POST", "/api/native/open-url", { url: `https://www.google.com/maps?q=${pt.lat},${pt.lng}` });
  };
  const editBtn = document.getElementById("tcEditBtn");
  if (editBtn) editBtn.onclick = () => { if (curItem) navigate("destinations", curItem.MaDDDV); };
  const addLtBtn = document.getElementById("tcAddLT");
  if (addLtBtn) addLtBtn.onclick = async () => {
    if (state.session.isGuest) { showToast("Vui lòng đăng nhập để thêm vào lịch trình!", "err"); return; }
    if (!curItem) return;
    const list = await api("GET", "/api/itineraries");
    if (!list.length) { showToast("Chưa có lịch trình nào!", "err"); return; }
    showModal({
      title: "Đưa điểm đến vào lịch trình",
      bodyHtml: `
        <div class="field"><label>Điểm đến</label><input readonly value="${esc(curItem.MaDDDV)} — ${esc(curItem.TenDDDV)}" /></div>
        <div class="field" style="margin-top:10px"><label>Chọn lịch trình</label>
          <select id="pickLtSelect">${list.map(x => `<option value="${esc(x.MaLT)}">${esc(x.MaLT)} — ${esc(x.TenKhach || x.MaKH)} (${fmtDateVn(x.NgayBD)})</option>`).join("")}</select>
        </div>`,
      footHtml: `<button class="btn btn-teal" id="btnConfirmAddStop">${ico("plus", 14)} Thêm vào lịch trình</button><button class="btn btn-outline" onclick="closeModal()">Hủy</button>`
    });
    document.getElementById("btnConfirmAddStop").onclick = async () => {
      try {
        const ltId = document.getElementById("pickLtSelect").value;
        const res = await api("POST", `/api/itineraries/${encodeURIComponent(ltId)}/stops/add`, { maDDDV: curItem.MaDDDV });
        closeModal();
        showToast(res.message || "Đã thêm điểm đến vào lịch trình.", "ok");
      } catch (e) { showToast(e.message, "err"); }
    };
  };

  await search(openMa);
});

// ============================================================================
// CUSTOMERS & MEMBERSHIP TIER (KhachHang: MaKH, MaLoaiKH, HoKH, TenKH, NgaySinh, DiaChi, SDT, GioiTinh, Gmail)
// ============================================================================
registerView("customers", async () => {
  await refreshLookups();
  const lu = state.lookups || { loaiKH: [] };
  let curMa = "";
  let isNew = false;
  const isStaff = state.session.isAdmin || state.session.isNV;

  renderShell(
    {
      title: isStaff ? "Quản lý Hồ sơ Khách hàng & Lịch sử chuyến đi" : "Hồ sơ cá nhân & Hạng thành viên của tôi",
      sub: isStaff
        ? "Quản lý 9 trường chuẩn bảng KhachHang, nâng hạng thành viên (TH / BAC / VANG / KC) và lịch sử chuyến đi"
        : "Cập nhật hồ sơ cá nhân, nâng hạng / đổi gói thành viên và theo dõi lịch sử các chuyến đi của bạn"
    },
    `<div class="${isStaff ? "split-2" : "dash-container"}">
      ${isStaff ? `
      <div class="card">
        <div class="card-title">
          <span class="card-title-left">${ico("users", 16)} Danh sách khách hàng</span>
          <span class="badge badge-blue tabular" id="khCountBadge">0 KH</span>
        </div>
        <div class="filter-bar">
          <input id="khTim" placeholder="Tìm MaKH, họ tên, SĐT, Gmail..." style="flex:1" />
          <select id="khHang"><option value="">(Tất cả hạng)</option>${(lu.loaiKH || []).map(l => `<option value="${esc(l.MaLoaiKH)}">${esc(l.TenLoaiKH)}</option>`).join("")}</select>
        </div>
        <div class="table-wrap" style="max-height:480px">
          <table class="data-table">
            <thead><tr><th>Mã KH</th><th>Họ tên (HoTen)</th><th>Tuổi</th><th>Giới tính</th><th>Hạng TV</th><th>Số LT</th><th>SĐT</th></tr></thead>
            <tbody id="khTbody"></tbody>
          </table>
        </div>
      </div>` : ""}

      <div style="display:flex;flex-direction:column;gap:14px">
        <div class="card">
          <div class="card-title">
            <span class="card-title-left">${ico("user", 16)} ${isStaff ? "Thông tin hồ sơ khách hàng (KhachHang)" : "Thông tin hồ sơ cá nhân"}</span>
          </div>
          <div class="form-grid">
            <div class="field"><label>Mã KH (MaKH *)</label><input id="khMa" placeholder="Tự sinh nếu để trống" /></div>
            <div class="field"><label>Hạng thành viên (MaLoaiKH *)</label>
              <select id="khLoai" ${isStaff ? "" : "disabled"}>${(lu.loaiKH || []).map(l => `<option value="${esc(l.MaLoaiKH)}">${esc(l.MaLoaiKH)} — ${esc(l.TenLoaiKH)}</option>`).join("")}</select>
            </div>
            <div class="field"><label>Họ &amp; đệm (HoKH *)</label><input id="khHo" /></div>
            <div class="field"><label>Tên (TenKH *)</label><input id="khTen" /></div>
            <div class="field"><label>Ngày sinh (NgaySinh)</label><input id="khNS" type="date" /></div>
            <div class="field"><label>Giới tính (GioiTinh *)</label>
              <select id="khGT"><option value="Nam">Nam</option><option value="Nữ">Nữ</option><option value="Khác">Khác</option></select>
            </div>
            <div class="field"><label>Điện thoại (SDT *)</label><input id="khSDT" /></div>
            <div class="field"><label>Gmail (*)</label><input id="khGmail" type="email" /></div>
            <div class="field col-span-2"><label>Địa chỉ (DiaChi)</label><input id="khDC" /></div>
          </div>
          <div class="action-row">
            ${isStaff ? `<button class="btn btn-teal" id="khThem">${ico("plus", 14)} Thêm KH</button>` : ""}
            <button class="btn btn-primary" id="khLuu">${ico("save", 14)} Lưu</button>
            ${isStaff ? `<button class="btn btn-red" id="khXoa">${ico("trash", 14)} Xóa</button>` : ""}
            <button class="btn btn-accent" id="khGiaHan">${ico("award", 14)} Nâng hạng / Đổi gói TV</button>
            <button class="btn btn-blue" id="khLapLT">${ico("route", 14)} Lập lịch trình</button>
            <button class="btn btn-outline" id="khMapBtn">${ico("map", 14)} Bản đồ ĐĐDV trong LT</button>
          </div>
        </div>

        <div class="card">
          <div class="card-title">
            <span class="card-title-left">${ico("calendar", 16)} Dòng thời gian chuyến đi &amp; Hạng thẻ thành viên</span>
            <button class="btn btn-teal btn-sm" id="khTripsMapBtn">${ico("map", 14)} Mở bản đồ ĐĐDV của KH</button>
          </div>
          <div style="display:grid;grid-template-columns:1.45fr 1fr;gap:14px">
            <div id="khCrmTimeline" class="day-timeline-wrap" style="max-height:230px"></div>
            <div id="khTvSummary" style="background:var(--surface-2);border:1px solid var(--border);border-radius:9px;padding:12px;font-size:12.5px;line-height:1.65"></div>
          </div>
        </div>
      </div>
    </div>`
  );

  let rows = [];
  const selectCustomer = async (k) => {
    isNew = !k;
    if (!k) {
      curMa = "";
      document.querySelectorAll("#khTbody tr").forEach(tr => tr.classList.remove("selected"));
      document.getElementById("khMa").value = "";
      document.getElementById("khMa").readOnly = false;
      document.getElementById("khLoai").value = "TH";
      document.getElementById("khHo").value = "";
      document.getElementById("khTen").value = "";
      document.getElementById("khGT").value = "Nam";
      document.getElementById("khNS").value = "1995-05-10";
      document.getElementById("khSDT").value = "";
      document.getElementById("khGmail").value = "";
      document.getElementById("khDC").value = "";
      document.getElementById("khCrmTimeline").innerHTML = `<div style="padding:16px;color:var(--text-subtle);text-align:center">Đang tạo hồ sơ khách hàng mới...</div>`;
      document.getElementById("khTvSummary").innerHTML = "Đang thêm khách hàng mới...";
      return;
    }
    curMa = k.MaKH;
    document.querySelectorAll("#khTbody tr").forEach(tr => tr.classList.toggle("selected", tr.dataset.id === curMa));
    document.getElementById("khMa").value = k.MaKH || "";
    document.getElementById("khMa").readOnly = true;
    document.getElementById("khLoai").value = k.MaLoaiKH || "TH";
    document.getElementById("khHo").value = k.HoKH || "";
    document.getElementById("khTen").value = k.TenKH || "";
    document.getElementById("khGT").value = k.GioiTinh || "Nam";
    document.getElementById("khNS").value = (k.NgaySinh || "").slice(0, 10);
    document.getElementById("khSDT").value = k.SDT || "";
    document.getElementById("khGmail").value = k.Gmail || "";
    document.getElementById("khDC").value = k.DiaChi || "";

    const detail = await api("GET", `/api/customers/${encodeURIComponent(curMa)}/detail`);
    const trips = detail.trips || [];
    const totalKm = trips.reduce((s, t) => s + Number(t.QuangDuong || 0), 0);
    const totalTicketRev = trips.reduce((s, t) => s + Number(t.TongTienVe ?? t.tongTienVe ?? 0), 0);
    const totalDvRev = trips.reduce((s, t) => s + Number(t.TongTienDVDK ?? t.tongTienDVDK ?? 0), 0);
    const totalCostAll = trips.reduce((s, t) => s + Number(t.TongChiPhi ?? t.tongChiPhi ?? (Number(t.TongTienVe ?? 0) + Number(t.TongTienDVDK ?? 0))), 0);
    const tl = document.getElementById("khCrmTimeline");
    tl.innerHTML = trips.length === 0
      ? `<div style="padding:18px;text-align:center;color:var(--text-subtle);border:1px dashed var(--border-strong);border-radius:8px">Chưa có lịch trình nào.</div>`
      : trips.map(t => {
          const soNgay = t.SoNgay ?? calcSoNgay(t.NgayBD, t.NgayKT);
          const tienVe = Number(t.TongTienVe ?? t.tongTienVe ?? 0);
          const tienDv = Number(t.TongTienDVDK ?? t.tongTienDVDK ?? 0);
          const tongCp = Number(t.TongChiPhi ?? t.tongChiPhi ?? (tienVe + tienDv));
          return `
        <div class="stop-timeline-item" data-lt="${esc(t.MaLT)}" style="cursor:pointer" title="Nháy đúp để mở chi tiết lịch trình">
          <div>
            <div style="font-weight:800;color:var(--navy-900)">${esc(t.MaLT)} • ${fmtDateVn(t.NgayBD)} – ${fmtDateVn(t.NgayKT)} (${soNgay} ngày)</div>
            <div style="font-size:11.5px;color:var(--text-subtle)">Quãng đường: ${Number(t.QuangDuong || 0).toFixed(2)} km${tongCp > 0 ? ` • Chi phí: ${fmtMoney(tongCp)}` : ""}${t.TenNV || t.MaNV ? ` • NV: ${esc(t.TenNV || t.MaNV)}` : ""}</div>
          </div>
          <div style="display:flex;align-items:center;gap:6px">
            <button type="button" class="btn btn-outline btn-xs" onclick="navigate('itineraries','${esc(t.MaLT)}')">Mở</button>
          </div>
        </div>`;
        }).join("");
    tl.querySelectorAll("[data-lt]").forEach(el => el.ondblclick = () => navigate("itineraries", el.dataset.lt));

    const c = detail.customer || k;
    const hoTen = c.HoTen || `${c.HoKH || ""} ${c.TenKH || ""}`.trim();
    const tuoi = c.Tuoi ?? calcTuoi(c.NgaySinh);
    const soLT = c.SoLichTrinh ?? k.SoLichTrinh ?? trips.length;
    document.getElementById("khTvSummary").innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px">
        <b style="color:var(--navy-900)">${esc(hoTen || c.MaKH)}</b>
        <span class="badge badge-teal">${esc(c.TenLoaiKH || c.MaLoaiKH)}</span>
      </div>
      <div><b>Mã KH:</b> ${esc(c.MaKH)}${tuoi !== null && tuoi !== undefined ? ` • <b>Tuổi:</b> <span class="tabular">${esc(tuoi)} tuổi</span>` : ""}</div>
      <div><b>Định danh đăng nhập:</b> ${esc(c.Gmail || c.SDT || c.MaKH)}</div>
      <div><b>SĐT:</b> <span class="tabular">${esc(c.SDT || "—")}</span></div>
      <div><b>Địa chỉ:</b> ${esc(c.DiaChi || "—")}</div>
      <div><b>Số lịch trình (SoLichTrinh):</b> <b class="tabular" style="color:var(--azure-700)">${esc(soLT)} chuyến</b></div>
      <div><b>Tổng quãng đường:</b> <b class="tabular" style="color:var(--teal-600)">${totalKm.toFixed(2)} km</b></div>
      ${totalCostAll > 0 ? `<div><b>Tổng chi phí dự kiến:</b> <b class="tabular" style="color:var(--navy-900)">${fmtMoney(totalCostAll)}</b> <span style="font-size:11px;color:var(--text-subtle)">(Vé ${fmtMoney(totalTicketRev)}${totalDvRev > 0 ? ` + DV ${fmtMoney(totalDvRev)}` : ""})</span></div>` : ""}`;
  };

  const loadList = async () => {
    const kwEl = document.getElementById("khTim");
    const hangEl = document.getElementById("khHang");
    rows = await api("GET", `/api/customers?kw=${encodeURIComponent(kwEl ? kwEl.value : "")}&hang=${encodeURIComponent(hangEl ? hangEl.value : "")}`);
    const cntBadge = document.getElementById("khCountBadge");
    if (cntBadge) cntBadge.textContent = `${rows.length} KH`;
    const tb = document.getElementById("khTbody");
    if (tb) {
      tb.innerHTML = rows.length === 0
        ? `<tr><td colspan="7" style="text-align:center;color:var(--text-subtle);padding:18px">Không có khách hàng phù hợp.</td></tr>`
        : rows.map(r => {
          const hoTen = r.HoTen || `${r.HoKH || ""} ${r.TenKH || ""}`.trim();
          const tuoi = r.Tuoi ?? calcTuoi(r.NgaySinh);
          const soLT = r.SoLichTrinh ?? 0;
          return `
          <tr data-id="${esc(r.MaKH)}" class="${r.MaKH === curMa ? "selected" : ""}">
            <td><b>${esc(r.MaKH)}</b></td>
            <td>${esc(hoTen)}</td>
            <td class="tabular">${tuoi !== null && tuoi !== undefined ? esc(tuoi) : "—"}</td>
            <td>${esc(r.GioiTinh || "")}</td>
            <td><span class="badge badge-blue">${esc(r.TenLoaiKH || r.MaLoaiKH)}</span></td>
            <td class="tabular"><b>${esc(soLT)}</b></td>
            <td class="tabular">${esc(r.SDT || "")}</td>
          </tr>`;
        }).join("");
      tb.querySelectorAll("tr[data-id]").forEach(tr => tr.onclick = () => selectCustomer(rows.find(x => x.MaKH === tr.dataset.id)));
    }
    if (curMa && rows.some(x => x.MaKH === curMa)) selectCustomer(rows.find(x => x.MaKH === curMa));
    else if (rows.length) selectCustomer(rows[0]);
  };

  const kwEl = document.getElementById("khTim");
  const hangEl = document.getElementById("khHang");
  if (kwEl) kwEl.oninput = loadList;
  if (hangEl) hangEl.onchange = loadList;
  const btnThem = document.getElementById("khThem");
  if (btnThem) btnThem.onclick = () => { selectCustomer(null); document.getElementById("khHo").focus(); };
  document.getElementById("khLuu").onclick = async () => {
    try {
      const res = await api("POST", "/api/customers/save", {
        isNew,
        MaKH: document.getElementById("khMa").value.trim(),
        MaLoaiKH: document.getElementById("khLoai").value,
        HoKH: document.getElementById("khHo").value.trim(),
        TenKH: document.getElementById("khTen").value.trim(),
        NgaySinh: document.getElementById("khNS").value,
        DiaChi: document.getElementById("khDC").value.trim(),
        SDT: document.getElementById("khSDT").value.trim(),
        GioiTinh: document.getElementById("khGT").value,
        Gmail: document.getElementById("khGmail").value.trim()
      });
      curMa = res.maKH || res.MaKH || document.getElementById("khMa").value.trim();
      showToast(res.message || "Đã lưu hồ sơ khách hàng.", "ok");
      await refreshLookups();
      await loadList();
    } catch (e) { showToast(e.message, "err"); }
  };
  const btnXoa = document.getElementById("khXoa");
  if (btnXoa) btnXoa.onclick = async () => {
    if (!curMa || isNew) return;
    if (!confirm("Xóa khách hàng [" + curMa + "]?")) return;
    try {
      const res = await api("POST", "/api/customers/delete", { maKH: curMa });
      curMa = "";
      showToast(res.message || "Đã xóa khách hàng.", "ok");
      await refreshLookups();
      await loadList();
    } catch (e) { showToast(e.message, "err"); }
  };
  document.getElementById("khGiaHan").onclick = () => openExtendMembershipModal(curMa, loadList);
  document.getElementById("khLapLT").onclick = () => navigate("itineraries", curMa ? "NEW:" + curMa : "NEW:");
  const openCustomerMap = () => {
    if (isNew || !curMa) {
      showToast("Vui lòng chọn hoặc lưu khách hàng trước!", "warn");
      return;
    }
    navigate("map", "KH:" + curMa);
  };
  document.getElementById("khMapBtn").onclick = openCustomerMap;
  document.getElementById("khTripsMapBtn").onclick = openCustomerMap;

  await loadList();
});

// ============================================================================
// UPGRADE / CHANGE MEMBERSHIP TIER MODAL (POST /api/customers/extend)
// ============================================================================
async function openExtendMembershipModal(preMaKH = "", onDone = null) {
  if (!state.lookups) await refreshLookups();
  const customers = await api("GET", "/api/customers");
  const pkgs = (state.lookups.loaiKH && state.lookups.loaiKH.length)
    ? state.lookups.loaiKH
    : [
        { MaLoaiKH: "TH", TenLoaiKH: "Thường" },
        { MaLoaiKH: "BAC", TenLoaiKH: "Bạc" },
        { MaLoaiKH: "VANG", TenLoaiKH: "Vàng" },
        { MaLoaiKH: "KC", TenLoaiKH: "Kim cương" }
      ];
  if (!customers.length) { showToast("Chưa có khách hàng!", "err"); return; }

  const lockedMaKH = state.session.isKH ? state.session.maKH : (preMaKH || customers[0].MaKH);

  showModal({
    title: "Nâng hạng / Đổi gói thành viên (KhachHang.MaLoaiKH)",
    bodyHtml: `
      <div class="form-grid" style="grid-template-columns:1fr">
        <div class="field">
          <label>Khách hàng (MaKH *)</label>
          <select id="ghKH" ${state.session.isKH ? "disabled" : ""}>
            ${customers.map(c => `<option value="${esc(c.MaKH)}" ${c.MaKH === lockedMaKH ? "selected" : ""}>${esc(c.MaKH)} — ${esc(c.HoKH)} ${esc(c.TenKH)} (${esc(c.TenLoaiKH || c.MaLoaiKH)})</option>`).join("")}
          </select>
        </div>
        <div class="field">
          <label>Hạng thành viên mới (MaLoaiKH *)</label>
          <select id="ghGoi">
            ${pkgs.map(p => `<option value="${esc(p.MaLoaiKH)}">${esc(p.MaLoaiKH)} — ${esc(p.TenLoaiKH)}</option>`).join("")}
          </select>
        </div>
        <div id="ghPreviewBox" style="padding:10px 12px;border-radius:8px;background:var(--surface-2);border:1px solid var(--border);font-size:12.5px;display:flex;align-items:center;justify-content:space-between;gap:8px"></div>
      </div>`,
    footHtml: `
      <button class="btn btn-teal" id="ghSave">${ico("check", 15)} Xác nhận đổi hạng</button>
      <button class="btn btn-outline" onclick="closeModal()">Đóng</button>`
  });

  const syncPreview = () => {
    const khId = state.session.isKH ? state.session.maKH : document.getElementById("ghKH").value;
    const c = customers.find(x => x.MaKH === khId);
    const newCode = document.getElementById("ghGoi").value;
    const newPkg = pkgs.find(p => p.MaLoaiKH === newCode);
    document.getElementById("ghPreviewBox").innerHTML = `
      <span>Hạng hiện tại: <span class="badge badge-gray">${esc(c ? (c.TenLoaiKH || c.MaLoaiKH) : "—")}</span></span>
      <span style="color:var(--text-subtle)">→</span>
      <span>Hạng mới: <span class="badge badge-teal">${esc(newPkg ? `${newPkg.MaLoaiKH} • ${newPkg.TenLoaiKH}` : newCode)}</span></span>`;
  };

  // Preselect a higher tier than current if available
  const curCust = customers.find(x => x.MaKH === lockedMaKH);
  if (curCust) {
    const curIdx = pkgs.findIndex(p => p.MaLoaiKH === curCust.MaLoaiKH);
    if (curIdx >= 0 && curIdx + 1 < pkgs.length) {
      document.getElementById("ghGoi").value = pkgs[curIdx + 1].MaLoaiKH;
    } else if (curCust.MaLoaiKH) {
      document.getElementById("ghGoi").value = curCust.MaLoaiKH;
    }
  }
  document.getElementById("ghKH").onchange = syncPreview;
  document.getElementById("ghGoi").onchange = syncPreview;
  syncPreview();

  document.getElementById("ghSave").onclick = async () => {
    const maKH = state.session.isKH ? state.session.maKH : document.getElementById("ghKH").value;
    const maLoaiKH = document.getElementById("ghGoi").value;
    const payload = { MaKH: maKH, MaLoaiKH: maLoaiKH, maKH, maLoaiKH };
    try {
      let res;
      try {
        res = await api("POST", "/api/customers/extend", payload);
      } catch (err) {
        if (String(err.message || "").includes("404") || String(err.message || "").includes("Không tìm thấy endpoint")) {
          res = await api("POST", "/api/customers/extend-membership", payload);
        } else {
          throw err;
        }
      }
      closeModal();
      await refreshLookups();
      showToast(res.message || `Đã cập nhật hạng thành viên [${maLoaiKH}] cho ${maKH}.`, "ok");
      if (onDone) await onDone();
    } catch (e) { showToast(e.message, "err"); }
  };
}

// ============================================================================
// 7 FOUNDATION CATALOG TABLES (11-TABLE ERD EXACT SCHEMA + WKT MAP PICKER)
// ============================================================================
const CATALOG_CONFIG = {
  XaPhuong: {
    title: "Danh mục Xã / Phường & Lớp Polygon (XaPhuong)",
    sub: "11 đơn vị hành chính TP. Nha Trang với ranh giới không gian WKT POLYGON (ShapeXP)",
    pk: "MaXP",
    hasMapPicker: true,
    pickerKind: "polygon",
    cols: [
      { key: "MaXP", label: "Mã XP" },
      { key: "TenXP", label: "Tên Xã / Phường" },
      {
        key: "ShapeXP",
        label: "Diện tích & Tâm (tính từ ShapeXP)",
        render: r => {
          const m = computePolygonMetrics(r.ShapeXP || "");
          if (!m) return `<span class="badge badge-gray">Chưa có Polygon</span>`;
          return `<span class="badge badge-teal tabular">${m.areaKm2} km²</span> <span style="font-size:11.5px;color:var(--text-subtle)" class="tabular">(${m.centroidLat}, ${m.centroidLng} • ${m.vertices} đỉnh)</span>`;
        }
      }
    ],
    fields: [
      { key: "MaXP", label: "Mã Xã/Phường (MaXP *)" },
      { key: "TenXP", label: "Tên Xã / Phường (TenXP *)" },
      { key: "ShapeXP", label: "Hình học ranh giới WKT — ShapeXP: POLYGON((lon lat, ...))", type: "textarea", span2: true }
    ]
  },
  LoaiDDDV: {
    title: "Danh mục Loại điểm đến dịch vụ (LoaiDDDV)",
    sub: "Phân loại điểm tham quan và thời lượng tham quan chuẩn tính theo phút",
    pk: "MaLoaiDDDV",
    cols: [
      { key: "MaLoaiDDDV", label: "Mã loại" },
      { key: "TenLoaiDDDV", label: "Tên loại điểm đến" },
      { key: "ThoiLuongThamQuan", label: "Thời lượng (phút)", render: r => `<span class="badge badge-blue tabular">${esc(r.ThoiLuongThamQuan || 0)} phút</span>` }
    ],
    fields: [
      { key: "MaLoaiDDDV", label: "Mã loại (MaLoaiDDDV *)" },
      { key: "TenLoaiDDDV", label: "Tên loại điểm đến (TenLoaiDDDV *)" },
      { key: "ThoiLuongThamQuan", label: "Thời lượng tham quan (phút *)", type: "number", def: 90, span2: true }
    ]
  },
  DVDiKem: {
    title: "Danh mục Dịch vụ đi kèm (DVDiKem)",
    sub: "Quản lý đối tác dịch vụ đi kèm theo Xã/Phường, Loại dịch vụ và tọa độ không gian POINT (ShapeDVDK)",
    pk: "MaDVDK",
    hasMapPicker: true,
    pickerKind: "point",
    cols: [
      { key: "MaDVDK", label: "Mã DV" },
      { key: "TenDVDK", label: "Tên dịch vụ đi kèm" },
      { key: "TenLoaiDVDK", label: "Loại DV" },
      { key: "ChiPhi", label: "Chi phí", render: r => `<b class="tabular">${fmtMoney(r.ChiPhi || 0)}</b>` },
      { key: "TenXP", label: "Xã/Phường" },
      {
        key: "ShapeDVDK",
        label: "Tọa độ (ShapeDVDK)",
        render: r => {
          const pt = extractPointLatLng(r, "ShapeDVDK");
          return pt
            ? `<span class="tabular" style="font-size:11.5px;color:var(--text-subtle)">${pt.lat.toFixed(4)}, ${pt.lng.toFixed(4)}</span>`
            : esc(r.ShapeDVDK || "—");
        }
      }
    ],
    fields: [
      { key: "MaDVDK", label: "Mã DV đi kèm (MaDVDK *)" },
      { key: "MaLoaiDVDK", label: "Loại DV (MaLoaiDVDK *)", type: "lookup", lookup: "loaiDVDK", valKey: "MaLoaiDVDK", labelKey: "TenLoaiDVDK" },
      { key: "TenDVDK", label: "Tên dịch vụ đi kèm (TenDVDK *)", span2: true },
      { key: "MaXP", label: "Xã / Phường (MaXP *)", type: "lookup", lookup: "xaPhuong", valKey: "MaXP", labelKey: "TenXP", span2: true },
      { key: "ShapeDVDK", label: "Hình học điểm WKT — ShapeDVDK: POINT(KinhDo ViDo) (*)", def: "POINT(109.1925 12.2405)", span2: true }
    ]
  },
  LoaiDVDK: {
    title: "Danh mục Loại dịch vụ đi kèm (LoaiDVDK)",
    sub: "Phân loại dịch vụ đi kèm và đơn giá chi phí chuẩn (VNĐ)",
    pk: "MaLoaiDVDK",
    cols: [
      { key: "MaLoaiDVDK", label: "Mã loại DV" },
      { key: "TenLoaiDVDK", label: "Tên loại dịch vụ đi kèm" },
      { key: "ChiPhi", label: "Chi phí (VNĐ)", render: r => `<b class="tabular">${fmtMoney(r.ChiPhi)}</b>` }
    ],
    fields: [
      { key: "MaLoaiDVDK", label: "Mã loại DV (MaLoaiDVDK *)" },
      { key: "TenLoaiDVDK", label: "Tên loại DV (TenLoaiDVDK *)" },
      { key: "ChiPhi", label: "Chi phí chuẩn (VNĐ *)", type: "number", def: 100000, span2: true }
    ]
  },
  LoaiKH: {
    title: "Danh mục Loại khách hàng / Hạng thành viên (LoaiKH)",
    sub: "Các hạng thành viên khách hàng Dokkaebi Travel (TH, BAC, VANG, KC)",
    pk: "MaLoaiKH",
    cols: [
      { key: "MaLoaiKH", label: "Mã loại KH" },
      { key: "TenLoaiKH", label: "Tên hạng khách hàng" }
    ],
    fields: [
      { key: "MaLoaiKH", label: "Mã loại KH (MaLoaiKH *)" },
      { key: "TenLoaiKH", label: "Tên hạng KH (TenLoaiKH *)" }
    ]
  },
  LoaiNV: {
    title: "Danh mục Loại nhân viên (LoaiNV)",
    sub: "Phân loại vai trò nhân sự (LNV01: Quản trị viên, LNV02+: Nhân viên tư vấn / điều hành)",
    pk: "MaLoaiNV",
    cols: [
      { key: "MaLoaiNV", label: "Mã loại NV" },
      { key: "TenLoaiNV", label: "Tên loại nhân viên" }
    ],
    fields: [
      { key: "MaLoaiNV", label: "Mã loại NV (MaLoaiNV *)" },
      { key: "TenLoaiNV", label: "Tên loại NV (TenLoaiNV *)" }
    ]
  },
  NhanVien: {
    title: "Danh mục Nhân viên (NhanVien)",
    sub: "Quản lý đội ngũ nhân viên tư vấn và quản trị (MaNV dùng trực tiếp để đăng nhập hệ thống)",
    pk: "MaNV",
    cols: [
      { key: "MaNV", label: "Mã NV" },
      { key: "HoTen", label: "Họ tên (HoTen)", render: r => esc(r.HoTen || `${r.HoNV || ""} ${r.TenNV || ""}`.trim()) },
      { key: "TenLoaiNV", label: "Loại nhân viên", render: r => `<span class="badge ${r.MaLoaiNV === "LNV01" ? "badge-orange" : "badge-blue"}">${esc(r.TenLoaiNV || r.MaLoaiNV)}</span>` },
      { key: "VaiTro", label: "Vai trò", render: r => esc(r.VaiTro || (r.MaLoaiNV === "LNV01" ? "Quản trị viên" : "Nhân viên")) },
      { key: "SoLichTrinh", label: "Số LT", render: r => `<b class="tabular">${esc(r.SoLichTrinh ?? 0)}</b>` }
    ],
    fields: [
      { key: "MaNV", label: "Mã nhân viên (MaNV *)" },
      { key: "MaLoaiNV", label: "Loại nhân viên (MaLoaiNV *)", type: "lookup", lookup: "loaiNV", valKey: "MaLoaiNV", labelKey: "TenLoaiNV" },
      { key: "HoNV", label: "Họ & đệm (HoNV *)" },
      { key: "TenNV", label: "Tên (TenNV *)" }
    ]
  }
};

registerView("catalog", async (table) => {
  await refreshLookups();
  const cfg = CATALOG_CONFIG[table];
  if (!cfg) { navigate("dashboard"); return; }

  let curId = "";
  let isNew = false;

  const fieldHtml = (f) => {
    const id = "cat_" + f.key;
    const span = f.span2 ? "col-span-2" : "";
    if (f.type === "textarea") {
      return `<div class="field ${span}"><label>${esc(f.label)}</label><textarea id="${id}" rows="4" style="font-family:monospace;font-size:12px"></textarea></div>`;
    }
    if (f.type === "select") {
      return `<div class="field ${span}"><label>${esc(f.label)}</label><select id="${id}">${f.options.map(o => `<option>${esc(o)}</option>`).join("")}</select></div>`;
    }
    if (f.type === "lookup") {
      const items = state.lookups[f.lookup] || [];
      return `<div class="field ${span}"><label>${esc(f.label)}</label><select id="${id}">${items.map(o => `<option value="${esc(o[f.valKey])}">${esc(o[f.valKey])} — ${esc(o[f.labelKey])}</option>`).join("")}</select></div>`;
    }
    return `<div class="field ${span}"><label>${esc(f.label)}</label><input id="${id}" type="${f.type || "text"}" ${f.step ? `step="${f.step}"` : ""}/></div>`;
  };

  renderShell(
    { title: cfg.title, sub: cfg.sub },
    `<div class="split-2">
      <div class="card">
        <div class="card-title">
          <span class="card-title-left">${ico("layers", 16)} Danh sách</span>
          <span class="badge badge-blue tabular" id="catCountBadge">0 dòng</span>
        </div>
        <div class="table-wrap" style="max-height:460px">
          <table class="data-table">
            <thead><tr>${cfg.cols.map(c => `<th>${esc(c.label)}</th>`).join("")}</tr></thead>
            <tbody id="catTbody"></tbody>
          </table>
        </div>
      </div>
      <div class="card">
        <div class="card-title">
          <span class="card-title-left">${ico("edit", 16)} Chi tiết</span>
          <div style="display:flex;align-items:center;gap:6px">
            ${cfg.hasMapPicker ? `<span id="catGeomBadge" class="badge badge-teal tabular hidden"></span>` : ""}
            ${cfg.hasMapPicker ? `<button type="button" class="btn btn-teal btn-sm" id="catPickGis">${ico("target", 14)} Chọn trên Bản đồ GIS</button>` : ""}
          </div>
        </div>
        <div class="form-grid">${cfg.fields.map(fieldHtml).join("")}</div>
        <div class="action-row">
          <button class="btn btn-teal" id="catThem">${ico("plus", 14)} Thêm mới</button>
          <button class="btn btn-primary" id="catLuu">${ico("save", 14)} Lưu</button>
          <button class="btn btn-red" id="catXoa">${ico("trash", 14)} Xóa</button>
        </div>
      </div>
    </div>`
  );

  let rows = [];

  const updateGeomBadge = () => {
    const badge = document.getElementById("catGeomBadge");
    if (!badge) return;
    if (table === "XaPhuong") {
      const m = computePolygonMetrics(document.getElementById("cat_ShapeXP")?.value || "");
      if (m) {
        badge.textContent = `${m.areaKm2} km² • Tâm (${m.centroidLat}, ${m.centroidLng})`;
        badge.className = "badge badge-teal tabular";
      } else {
        badge.textContent = "Chưa có Polygon hợp lệ";
        badge.className = "badge badge-orange";
      }
      badge.classList.remove("hidden");
    } else if (table === "DVDiKem") {
      const pt = parseWktPoint(document.getElementById("cat_ShapeDVDK")?.value || "");
      if (pt) {
        badge.textContent = `Lat ${pt.lat.toFixed(4)}° • Lon ${pt.lng.toFixed(4)}°`;
        badge.className = "badge badge-teal tabular";
      } else {
        badge.textContent = "Định dạng POINT(lon lat)";
        badge.className = "badge badge-orange";
      }
      badge.classList.remove("hidden");
    }
  };

  if (table === "XaPhuong") {
    document.getElementById("cat_ShapeXP")?.addEventListener("input", updateGeomBadge);
  } else if (table === "DVDiKem") {
    document.getElementById("cat_ShapeDVDK")?.addEventListener("input", updateGeomBadge);
  }

  const fillForm = (r) => {
    isNew = !r;
    cfg.fields.forEach(f => {
      const el = document.getElementById("cat_" + f.key);
      if (!el) return;
      if (!r) {
        if (f.type === "select" || f.type === "lookup") { if (el.options.length) el.selectedIndex = 0; }
        else el.value = f.def !== undefined ? f.def : "";
      } else {
        let val = r[f.key];
        if (f.key === "ShapeDVDK" && !val) {
          const pt = extractPointLatLng(r, "ShapeDVDK");
          if (pt) val = formatWktPoint(pt.lng, pt.lat);
        }
        el.value = val !== null && val !== undefined ? val : "";
      }
      if (f.key === cfg.pk) el.readOnly = !!r;
    });
    if (r) {
      curId = r[cfg.pk];
      document.querySelectorAll("#catTbody tr").forEach(tr => tr.classList.toggle("selected", tr.dataset.id === curId));
    } else {
      document.querySelectorAll("#catTbody tr").forEach(tr => tr.classList.remove("selected"));
    }
    updateGeomBadge();
  };

  const loadList = async () => {
    rows = await api("GET", `/api/catalog/${table}`);
    document.getElementById("catCountBadge").textContent = `${rows.length} dòng`;
    const tb = document.getElementById("catTbody");
    tb.innerHTML = rows.length === 0
      ? `<tr><td colspan="${cfg.cols.length}" style="text-align:center;color:var(--text-subtle);padding:16px">Chưa có dữ liệu.</td></tr>`
      : rows.map(r => `
        <tr data-id="${esc(r[cfg.pk])}" class="${r[cfg.pk] === curId ? "selected" : ""}">
          ${cfg.cols.map(c => `<td>${c.render ? c.render(r) : esc(r[c.key])}</td>`).join("")}
        </tr>`).join("");
    tb.querySelectorAll("tr[data-id]").forEach(tr => tr.onclick = () => fillForm(rows.find(x => x[cfg.pk] === tr.dataset.id)));
    if (curId && rows.some(x => x[cfg.pk] === curId)) fillForm(rows.find(x => x[cfg.pk] === curId));
    else if (rows.length) fillForm(rows[0]);
  };

  const catPickBtn = document.getElementById("catPickGis");
  if (catPickBtn) {
    catPickBtn.onclick = () => {
      if (table === "DVDiKem") {
        const curPt = parseWktPoint(document.getElementById("cat_ShapeDVDK")?.value || "");
        openMapPickerModal({
          lat: curPt ? curPt.lat : 12.2405,
          lng: curPt ? curPt.lng : 109.1925,
          title: "Chọn tọa độ Dịch vụ đi kèm (ShapeDVDK) trên Bản đồ GIS",
          onPick: ({ lat, lng, wkt, maXP, tenXP }) => {
            const shapeEl = document.getElementById("cat_ShapeDVDK");
            if (shapeEl) shapeEl.value = wkt || formatWktPoint(lng, lat);
            updateGeomBadge();
            const xpSel = document.getElementById("cat_MaXP");
            if (xpSel && maXP && [...xpSel.options].some(o => o.value === maXP)) {
              xpSel.value = maXP;
              showToast(`Đã điền ${formatWktPoint(lng, lat)} — tự nhận diện ${tenXP} (${maXP}).`, "ok");
            } else {
              showToast(`Đã cập nhật tọa độ ${formatWktPoint(lng, lat)}.`, "ok");
            }
          }
        });
      } else if (table === "XaPhuong") {
        const curMet = computePolygonMetrics(document.getElementById("cat_ShapeXP")?.value || "");
        openMapPickerModal({
          lat: curMet ? curMet.centroidLat : 12.2405,
          lng: curMet ? curMet.centroidLng : 109.1925,
          title: "Chọn vị trí tâm Xã/Phường trên Bản đồ GIS để sinh khung Polygon",
          onPick: ({ lat, lng }) => {
            const polyEl = document.getElementById("cat_ShapeXP");
            if (polyEl) {
              const curVal = polyEl.value.trim();
              if (!curVal || confirm("Thay thế chuỗi ShapeXP hiện tại bằng đa giác vuông chuẩn quanh tọa độ vừa chọn?")) {
                polyEl.value = buildDefaultPolygonWkt(lng, lat, 0.006);
                updateGeomBadge();
                showToast(`Đã tạo khung POLYGON quanh tâm (${lat}, ${lng}).`, "ok");
              }
            }
          }
        });
      }
    };
  }

  document.getElementById("catThem").onclick = () => fillForm(null);
  document.getElementById("catLuu").onclick = async () => {
    const payload = { isNew };
    cfg.fields.forEach(f => {
      const el = document.getElementById("cat_" + f.key);
      payload[f.key] = el ? el.value.trim() : "";
    });
    try {
      if (table === "DVDiKem") {
        const pt = parseWktPoint(payload.ShapeDVDK);
        if (!pt) throw new Error("ShapeDVDK phải đúng định dạng POINT(KinhDo ViDo), ví dụ: POINT(109.1925 12.2405).");
        payload.ShapeDVDK = formatWktPoint(pt.lng, pt.lat);
      }
      const res = await api("POST", `/api/catalog/${table}/save`, payload);
      curId = payload[cfg.pk];
      invalidateGisCache();
      showToast(res.message || `Đã lưu bản ghi ${curId}.`, "ok");
      await refreshLookups();
      await loadList();
    } catch (e) { showToast(e.message, "err"); }
  };
  document.getElementById("catXoa").onclick = async () => {
    if (!curId || isNew) return;
    if (!confirm(`Xóa [${curId}] khỏi ${table}?`)) return;
    try {
      const res = await api("POST", `/api/catalog/${table}/delete`, { id: curId });
      curId = "";
      invalidateGisCache();
      showToast(res.message || "Đã xóa bản ghi.", "ok");
      await refreshLookups();
      await loadList();
    } catch (e) { showToast(e.message, "err"); }
  };

  await loadList();
});
