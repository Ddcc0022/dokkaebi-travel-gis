/* ============================================================================
   ADMIN VIEWS — STAFF & ROLES (11-TABLE ERD), BACKUP, HELP GUIDE, A4 PRINT
   ============================================================================ */

// ============================================================================
// USERS & ROLES ADMIN (NhanVien + LoaiNV + KhachHang Membership Tiers)
// ============================================================================
registerView("accounts", async () => {
  await refreshLookups();
  const lu = state.lookups || {};
  const loaiNV = lu.loaiNV || [];
  const loaiKH = lu.loaiKH || [];

  let activeTab = "staff"; // "staff" | "customers"
  let roleFilter = "";
  let selectedMaNV = "";
  let isNewNV = false;

  renderShell(
    {
      title: "Quản lý Nhân viên, Phân quyền & Tài khoản",
      sub: "Quản trị tài khoản đăng nhập, phân quyền nhân viên và hạng thành viên khách hàng"
    },
    `<div class="dash-container">
      <div class="tab-bar" id="usrRoleTabs">
        <button type="button" class="tab-btn active" data-utab="staff">${ico("shield", 14)} Nhân viên &amp; Phân quyền</button>
        <button type="button" class="tab-btn" data-utab="customers">${ico("users", 14)} Khách hàng &amp; Hạng thành viên</button>
      </div>

      <!-- TAB 1: NHAN VIEN -->
      <div id="usrPaneStaff" class="split-2">
        <div class="card">
          <div class="card-title">
            <span class="card-title-left">${ico("shield", 16)} Danh sách Nhân viên hệ thống</span>
            <span class="badge badge-blue tabular" id="nvCountBadge">0 NV</span>
          </div>
          <div class="filter-bar">
            <div class="pill-filter-row" id="nvRolePills" style="flex:1">
              <button type="button" class="cat-pill active" data-loai="">Tất cả</button>
              ${loaiNV.map(l => `<button type="button" class="cat-pill" data-loai="${esc(l.MaLoaiNV)}">${esc(l.MaLoaiNV)} • ${esc(l.TenLoaiNV)}</button>`).join("")}
            </div>
            <button class="btn btn-outline btn-sm" id="nvReload">${ico("refresh", 14)} Tải lại</button>
          </div>
          <div class="table-wrap" style="max-height:440px">
            <table class="data-table">
              <thead><tr><th>Mã NV</th><th>Họ tên</th><th>Tên đăng nhập</th><th>Loại NV</th><th>Vai trò</th><th>Trạng thái</th><th>Số LT</th></tr></thead>
              <tbody id="nvTbody"></tbody>
            </table>
          </div>
        </div>

        <div class="card">
          <div class="card-title">
            <span class="card-title-left">${ico("user", 16)} Hồ sơ Nhân viên &amp; Tài khoản</span>
            <span class="badge badge-teal tabular" id="nvCalcBadge">—</span>
          </div>
          <div class="form-grid">
            <div class="field">
              <label>Mã nhân viên *</label>
              <input id="nvMa" placeholder="Tự động khi thêm mới hoặc nhập mã" />
            </div>
            <div class="field">
              <label>Loại nhân viên / Quyền *</label>
              <select id="nvLoai">
                ${loaiNV.map(l => `<option value="${esc(l.MaLoaiNV)}">${esc(l.MaLoaiNV)} — ${esc(l.TenLoaiNV)}</option>`).join("")}
              </select>
            </div>
            <div class="field">
              <label>Họ &amp; đệm *</label>
              <input id="nvHo" placeholder="Nhập họ và đệm" />
            </div>
            <div class="field">
              <label>Tên *</label>
              <input id="nvTen" placeholder="Nhập tên" />
            </div>
            <div class="field">
              <label>Tên đăng nhập *</label>
              <input id="nvUsername" placeholder="Tên đăng nhập hệ thống" />
            </div>
            <div class="field">
              <label>Mật khẩu mới</label>
              <input id="nvPassword" type="password" placeholder="Để trống nếu giữ nguyên mật khẩu cũ" autocomplete="new-password" />
            </div>
          </div>
          <div id="nvCalcSummary" style="margin-top:10px;padding:9px 12px;border-radius:8px;background:var(--surface-2);border:1px solid var(--border);font-size:12px;color:var(--text-muted)"></div>
          <div class="action-row">
            <button class="btn btn-teal" id="nvThem">${ico("plus", 14)} Thêm nhân viên</button>
            <button class="btn btn-primary" id="nvLuu">${ico("save", 14)} Lưu hồ sơ</button>
            <button class="btn btn-accent" id="nvGrantAdmin">${ico("shield", 14)} Cấp quyền Quản trị</button>
            <button class="btn btn-outline" id="nvToggleStatus">${ico("key", 14)} Khóa / Mở khóa</button>
            <button class="btn btn-red" id="nvXoa">${ico("trash", 14)} Xóa</button>
          </div>
        </div>
      </div>

      <!-- TAB 2: KHACH HANG MEMBERSHIP TIERS -->
      <div id="usrPaneCustomers" class="card hidden">
        <div class="card-title">
          <span class="card-title-left">${ico("award", 16)} Danh sách Khách hàng &amp; Hạng thành viên</span>
          <span class="badge badge-teal tabular" id="accKhCountBadge">0 KH</span>
        </div>
        <div class="filter-bar">
          <input id="accKhKw" placeholder="Tìm MaKH, Họ tên, SĐT, Gmail..." style="flex:1;min-width:200px" />
          <select id="accKhTier">
            <option value="">(Tất cả hạng thành viên)</option>
            ${loaiKH.map(l => `<option value="${esc(l.MaLoaiKH)}">${esc(l.MaLoaiKH)} — ${esc(l.TenLoaiKH)}</option>`).join("")}
          </select>
          <button class="btn btn-outline btn-sm" id="accKhReload">${ico("refresh", 14)} Tải lại</button>
        </div>
        <div class="table-wrap" style="max-height:460px">
          <table class="data-table">
            <thead>
              <tr><th>Mã KH</th><th>Họ tên</th><th>Tên đăng nhập</th><th>Tuổi</th><th>SĐT</th><th>Gmail</th><th>Hạng thành viên</th><th>Số LT</th><th>Thao tác</th></tr>
            </thead>
            <tbody id="accKhTbody"></tbody>
          </table>
        </div>
      </div>
    </div>`
  );

  let staffRows = [];
  let custRows = [];

  const roleBadge = (maLoai, tenLoai) => {
    const label = tenLoai || maLoai || "";
    if (maLoai === "LNV01" || label.toLowerCase().includes("quản trị")) {
      return `<span class="badge badge-orange">${esc(label)}</span>`;
    }
    return `<span class="badge badge-blue">${esc(label)}</span>`;
  };

  const tierBadge = (maLoai, tenLoai) => {
    const label = tenLoai || maLoai || "Thành viên";
    if (maLoai === "KC") return `<span class="badge badge-orange">${esc(label)}</span>`;
    if (maLoai === "VANG") return `<span class="badge badge-teal">${esc(label)}</span>`;
    if (maLoai === "BAC") return `<span class="badge badge-blue">${esc(label)}</span>`;
    return `<span class="badge badge-gray">${esc(label)}</span>`;
  };

  const fillStaff = (nv) => {
    isNewNV = !nv;
    const maEl = document.getElementById("nvMa");
    const calcBadge = document.getElementById("nvCalcBadge");
    const calcBox = document.getElementById("nvCalcSummary");
    if (!nv) {
      selectedMaNV = "";
      maEl.value = "";
      maEl.readOnly = false;
      document.getElementById("nvHo").value = "";
      document.getElementById("nvTen").value = "";
      const unEl = document.getElementById("nvUsername"); if (unEl) { unEl.value = ""; unEl.readOnly = false; }
      const pwEl = document.getElementById("nvPassword"); if (pwEl) pwEl.value = "";
      const sel = document.getElementById("nvLoai");
      if (sel.options.length) sel.selectedIndex = Math.min(1, sel.options.length - 1);
      if (calcBadge) calcBadge.textContent = "Tạo mới";
      if (calcBox) calcBox.innerHTML = "Đang nhập hồ sơ nhân viên mới.";
      document.querySelectorAll("#nvTbody tr").forEach(tr => tr.classList.remove("selected"));
      return;
    }
    selectedMaNV = nv.MaNV;
    maEl.value = nv.MaNV || "";
    maEl.readOnly = true;
    document.getElementById("nvHo").value = nv.HoNV || "";
    document.getElementById("nvTen").value = nv.TenNV || "";
    const unEl = document.getElementById("nvUsername"); if (unEl) { unEl.value = nv.TenDangNhap || nv.MaNV?.toLowerCase() || ""; unEl.readOnly = true; }
    const pwEl = document.getElementById("nvPassword"); if (pwEl) pwEl.value = "";
    document.getElementById("nvLoai").value = nv.MaLoaiNV || (loaiNV[0]?.MaLoaiNV || "");
    const hoTen = nv.HoTen || `${nv.HoNV || ""} ${nv.TenNV || ""}`.trim();
    const vaiTro = nv.VaiTro || (nv.MaLoaiNV === "LNV01" ? "Quản trị viên" : "Nhân viên");
    const soLT = nv.SoLichTrinh ?? 0;
    const trThai = nv.TrangThai || "Hoạt động";
    if (calcBadge) calcBadge.textContent = `${vaiTro} • ${trThai}`;
    if (calcBox) {
      calcBox.innerHTML = `Họ tên: <b>${esc(hoTen)}</b> • Vai trò: <b>${esc(vaiTro)}</b> • Trạng thái: <b>${esc(trThai)}</b> • Số lịch trình: <b class="tabular">${esc(soLT)}</b>`;
    }
    document.querySelectorAll("#nvTbody tr").forEach(tr => tr.classList.toggle("selected", tr.dataset.id === selectedMaNV));
  };

  const loadStaff = async () => {
    const res = await api("GET", "/api/users");
    const all = res.staff || [];
    staffRows = roleFilter ? all.filter(x => x.MaLoaiNV === roleFilter) : all;
    document.getElementById("nvCountBadge").textContent = `${staffRows.length} NV`;
    const tb = document.getElementById("nvTbody");
    tb.innerHTML = staffRows.length === 0
      ? `<tr><td colspan="7" style="text-align:center;color:var(--text-subtle);padding:18px">Không có nhân viên thuộc nhóm này.</td></tr>`
      : staffRows.map(nv => {
          const hoTen = nv.HoTen || `${nv.HoNV || ""} ${nv.TenNV || ""}`.trim();
          const vaiTro = nv.VaiTro || (nv.MaLoaiNV === "LNV01" ? "Quản trị viên" : "Nhân viên");
          const soLT = nv.SoLichTrinh ?? 0;
          const trThai = nv.TrangThai || "Hoạt động";
          return `
          <tr data-id="${esc(nv.MaNV)}" class="${nv.MaNV === selectedMaNV ? "selected" : ""}">
            <td><b>${esc(nv.MaNV)}</b></td>
            <td>${esc(hoTen)}</td>
            <td><code>${esc(nv.TenDangNhap || nv.MaNV?.toLowerCase() || "")}</code></td>
            <td>${roleBadge(nv.MaLoaiNV, nv.TenLoaiNV)}</td>
            <td><span class="badge ${nv.MaLoaiNV === "LNV01" ? "badge-orange" : "badge-teal"}">${esc(vaiTro)}</span></td>
            <td><span class="badge ${trThai === "Tạm khóa" ? "badge-red" : "badge-green"}">${esc(trThai)}</span></td>
            <td class="tabular"><b>${esc(soLT)}</b></td>
          </tr>`;
        }).join("");
    tb.querySelectorAll("tr[data-id]").forEach(tr => {
      tr.onclick = () => fillStaff(staffRows.find(x => x.MaNV === tr.dataset.id));
    });
    if (selectedMaNV && staffRows.some(x => x.MaNV === selectedMaNV)) {
      fillStaff(staffRows.find(x => x.MaNV === selectedMaNV));
    } else if (staffRows.length && !isNewNV) {
      fillStaff(staffRows[0]);
    }
  };

  const loadCustomerTiers = async () => {
    const kw = document.getElementById("accKhKw").value.trim().toLowerCase();
    const hang = document.getElementById("accKhTier").value;
    const res = await api("GET", "/api/users");
    const allKh = res.customers || [];
    custRows = allKh.filter(c => {
      if (hang && c.MaLoaiKH !== hang) return false;
      if (kw && !`${c.MaKH} ${c.HoTen || ""} ${c.TenDangNhap || ""} ${c.SDT || ""} ${c.Gmail || ""}`.toLowerCase().includes(kw)) return false;
      return true;
    });
    document.getElementById("accKhCountBadge").textContent = `${custRows.length} KH`;
    const tb = document.getElementById("accKhTbody");
    tb.innerHTML = custRows.length === 0
      ? `<tr><td colspan="9" style="text-align:center;color:var(--text-subtle);padding:18px">Không có khách hàng phù hợp.</td></tr>`
      : custRows.map(c => {
          const hoTen = c.HoTen || `${c.HoKH || ""} ${c.TenKH || ""}`.trim();
          const tuoi = c.Tuoi ?? calcTuoi(c.NgaySinh);
          const soLT = c.SoLichTrinh ?? 0;
          return `
            <tr>
              <td><b>${esc(c.MaKH)}</b></td>
              <td>${esc(hoTen)}</td>
              <td><code>${esc(c.TenDangNhap || "")}</code></td>
              <td class="tabular">${tuoi !== null && tuoi !== undefined ? esc(tuoi) : "—"}</td>
              <td class="tabular">${esc(c.SDT || "")}</td>
              <td>${esc(c.Gmail || "")}</td>
              <td>${tierBadge(c.MaLoaiKH, c.TenLoaiKH)}</td>
              <td class="tabular"><b>${esc(soLT)}</b></td>
              <td style="white-space:nowrap">
                <button type="button" class="btn btn-blue btn-xs" data-upgrade-kh="${esc(c.MaKH)}">${ico("award", 12)} Đổi hạng</button>
              </td>
            </tr>`;
        }).join("");
    tb.querySelectorAll("[data-upgrade-kh]").forEach(btn => {
      btn.onclick = () => openExtendMembershipModal(btn.dataset.upgradeKh, loadCustomerTiers);
    });
  };

  document.querySelectorAll("#usrRoleTabs [data-utab]").forEach(btn => {
    btn.onclick = () => {
      activeTab = btn.dataset.utab;
      document.querySelectorAll("#usrRoleTabs [data-utab]").forEach(b => b.classList.toggle("active", b === btn));
      document.getElementById("usrPaneStaff").classList.toggle("hidden", activeTab !== "staff");
      document.getElementById("usrPaneCustomers").classList.toggle("hidden", activeTab !== "customers");
      if (activeTab === "customers") loadCustomerTiers();
    };
  });

  document.querySelectorAll("#nvRolePills .cat-pill").forEach(btn => {
    btn.onclick = () => {
      roleFilter = btn.dataset.loai;
      document.querySelectorAll("#nvRolePills .cat-pill").forEach(x => x.classList.toggle("active", x === btn));
      loadStaff();
    };
  });
  document.getElementById("nvReload").onclick = loadStaff;
  document.getElementById("nvThem").onclick = () => { fillStaff(null); document.getElementById("nvMa").focus(); };

  const saveStaff = async (overrideLoaiNV = null) => {
    const maNV = document.getElementById("nvMa").value.trim();
    const hoNV = document.getElementById("nvHo").value.trim();
    const tenNV = document.getElementById("nvTen").value.trim();
    const maLoaiNV = overrideLoaiNV || document.getElementById("nvLoai").value;
    const tenDangNhap = (document.getElementById("nvUsername")?.value || "").trim().toLowerCase();
    const matKhau = document.getElementById("nvPassword")?.value || "";
    if (!maNV || !hoNV || !tenNV || !maLoaiNV) {
      showToast("Vui lòng nhập đầy đủ Mã NV, Họ, Tên và Loại nhân viên!", "err");
      return;
    }
    try {
      const res = await api("POST", "/api/users/save", {
        isNew: isNewNV,
        MaNV: maNV,
        HoNV: hoNV,
        TenNV: tenNV,
        MaLoaiNV: maLoaiNV,
        TenDangNhap: tenDangNhap || maNV.toLowerCase(),
        MatKhau: matKhau
      });
      selectedMaNV = maNV;
      isNewNV = false;
      showToast(res.message || `Đã lưu nhân viên ${maNV}.`, "ok");
      await refreshLookups();
      await loadStaff();
    } catch (e) { showToast(e.message, "err"); }
  };

  document.getElementById("nvLuu").onclick = () => saveStaff();
  document.getElementById("nvGrantAdmin").onclick = () => {
    if (isNewNV || !selectedMaNV) {
      showToast("Vui lòng chọn một nhân viên hiện có để cấp quyền Quản trị viên!", "warn");
      return;
    }
    document.getElementById("nvLoai").value = "LNV01";
    saveStaff("LNV01");
  };
  document.getElementById("nvToggleStatus").onclick = async () => {
    if (isNewNV || !selectedMaNV) {
      showToast("Vui lòng chọn nhân viên để khóa hoặc mở khóa tài khoản!", "warn");
      return;
    }
    const un = (document.getElementById("nvUsername")?.value || selectedMaNV).trim().toLowerCase();
    try {
      const res = await api("POST", "/api/users/toggle-status", { TenDangNhap: un });
      showToast(res.message || "Đã cập nhật trạng thái tài khoản.", "ok");
      await loadStaff();
    } catch (e) { showToast(e.message, "err"); }
  };
  document.getElementById("nvXoa").onclick = async () => {
    if (isNewNV || !selectedMaNV) return;
    try {
      const res = await deleteWithCascadePrompt("/api/catalog/NhanVien/delete", { id: selectedMaNV }, `Xóa nhân viên [${selectedMaNV}] khỏi hệ thống?`);
      if (!res) return;
      selectedMaNV = "";
      showToast(res.message || "Đã xóa nhân viên.", "ok");
      await refreshLookups();
      await loadStaff();
    } catch (e) { showToast(e.message, "err"); }
  };

  document.getElementById("accKhKw").oninput = loadCustomerTiers;
  document.getElementById("accKhTier").onchange = loadCustomerTiers;
  document.getElementById("accKhReload").onclick = loadCustomerTiers;

  await loadStaff();
});

// ============================================================================
// BACKUP & RESTORE
// ============================================================================
registerView("backup", async () => {
  let selectedPath = "";
  let currentIsCloud = true;
  const detectClientSource = () => {
    try {
      if (typeof isCapacitorShell === "function" && isCapacitorShell()) return "Android APK";
      if (location.hostname === "127.0.0.1" || location.hostname === "localhost") return "Windows Desktop";
    } catch {}
    return "Web Browser";
  };

  renderShell(
    {
      title: "Sao lưu & Khôi phục dữ liệu định kỳ",
      sub: "Lưu trữ & khôi phục snapshot toàn bộ bảng dữ liệu trong CSDL (Supabase / SQLite)"
    },
    `<div class="dash-container">
      <div class="kpi-row kpi-row-3">
        ${kpiCard("SỐ BẢN SAO LƯU", "0", "#0B2545", "#E0F2FE", "database")}
        ${kpiCard("BẢN GẦN NHẤT", "—", "#0D9488", "#F0FDFA", "clock")}
        ${kpiCard("LƯU TRỮ CSDL", "Đang kiểm tra...", "#0284C7", "#F0F9FF", "shield")}
      </div>

      <div class="card">
        <div class="card-title">
          <span class="card-title-left">${ico("database", 16)} Danh sách bản sao lưu trong CSDL</span>
          <button class="btn btn-teal btn-sm" id="btnBkpNow">${ico("save", 14)} Sao lưu ngay</button>
        </div>
        <div class="field" style="margin-bottom:12px">
          <label>Kho lưu trữ sao lưu</label>
          <input id="bkpFolder" readonly />
        </div>
        <div class="table-wrap" style="max-height:380px">
          <table class="data-table">
            <thead><tr><th>Tên bản sao lưu</th><th>Thời gian tạo</th><th>Quy mô &amp; Nguồn</th><th>Thao tác</th></tr></thead>
            <tbody id="bkpTbody"></tbody>
          </table>
        </div>
        <div class="action-row">
          <button class="btn btn-accent" id="btnRestoreSel">${ico("refresh", 15)} Phục hồi bản đã chọn</button>
          <button class="btn btn-blue" id="btnRestoreFile">${ico("upload", 15)} Phục hồi từ tệp khác...</button>
          <input type="file" id="bkpFilePicker" accept=".json,application/json" style="display:none" />
        </div>
      </div>
    </div>`
  );

  const loadList = async () => {
    const data = await api("GET", "/api/backups");
    currentIsCloud = Boolean(data.isCloud || data.mode === "supabase");
    const files = Array.isArray(data.files) ? data.files : (Array.isArray(data.backups) ? data.backups : []);
    document.getElementById("bkpFolder").value = data.folder || data.mode || "Cloud Database (Supabase)";
    const kpiVals = document.querySelectorAll(".kpi-val");
    if (kpiVals[0]) kpiVals[0].textContent = String(files.length);
    if (kpiVals[1]) kpiVals[1].textContent = files[0]?.modified || "Chưa có";
    if (kpiVals[2]) kpiVals[2].textContent = data.dbStatus || (currentIsCloud ? "Supabase 13 bảng" : "PRAGMA 11 bảng");

    const tb = document.getElementById("bkpTbody");
    tb.innerHTML = files.length === 0
      ? `<tr><td colspan="4" style="text-align:center;color:var(--text-subtle);padding:20px">Chưa có bản sao lưu nào trong CSDL. Bấm "Sao lưu ngay" để lưu bản sao lưu đầu tiên vào database.</td></tr>`
      : files.map(f => `
          <tr data-path="${esc(f.path)}" class="${f.path === selectedPath ? "selected" : ""}">
            <td><b>${esc(f.name)}</b><div style="font-size:11.5px;color:var(--text-subtle)">${esc(f.creator || "")}</div></td>
            <td class="tabular">${esc(f.modified)}</td>
            <td>
              <span class="badge badge-blue tabular">${esc(f.sizeKb)} KB</span>
              ${f.totalRows ? `<span class="badge badge-teal tabular" style="margin-left:4px">${esc(f.totalRows)} dòng</span>` : ""}
              ${f.source ? `<div style="font-size:11.5px;color:var(--text-subtle);margin-top:2px">${esc(f.source)}</div>` : ""}
            </td>
            <td style="white-space:nowrap">
              ${currentIsCloud || String(f.path).startsWith("BKP_")
                ? `<button type="button" class="btn btn-outline btn-xs bkp-dl-btn" data-id="${esc(f.path)}" title="Tải xuống bản sao lưu JSON">${ico("download", 13)} Tải</button>
                   <button type="button" class="btn btn-ghost btn-xs bkp-del-btn" data-id="${esc(f.path)}" title="Xóa bản sao lưu" style="color:var(--danger)">${ico("trash", 13)}</button>`
                : `<span style="font-size:11.5px;color:var(--text-subtle)">Tệp .db</span>`}
            </td>
          </tr>`).join("");
    tb.querySelectorAll("tr[data-path]").forEach(tr => {
      tr.onclick = (ev) => {
        if (ev.target.closest("button")) return;
        selectedPath = tr.dataset.path;
        tb.querySelectorAll("tr").forEach(x => x.classList.toggle("selected", x.dataset.path === selectedPath));
      };
    });
    tb.querySelectorAll(".bkp-dl-btn").forEach(btn => {
      btn.onclick = async (ev) => {
        ev.stopPropagation();
        const id = btn.dataset.id;
        try {
          const headers = {};
          const tok = typeof getAuthToken === "function" ? getAuthToken() : "";
          if (tok) headers["X-Dkt-Token"] = tok;
          const url = typeof resolveApiUrl === "function" ? resolveApiUrl(`/api/backups/export?id=${encodeURIComponent(id)}`) : `/api/backups/export?id=${encodeURIComponent(id)}`;
          const resp = await fetch(url, { headers, credentials: "include" });
          if (!resp.ok) throw new Error("Không tải được tệp sao lưu.");
          const blob = await resp.blob();
          const a = document.createElement("a");
          a.href = URL.createObjectURL(blob);
          a.download = `${id}.json`;
          document.body.appendChild(a);
          a.click();
          setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
          showToast("Đã tải tệp sao lưu JSON về máy!", "ok");
        } catch (e) { showToast(e.message, "err"); }
      };
    });
    tb.querySelectorAll(".bkp-del-btn").forEach(btn => {
      btn.onclick = async (ev) => {
        ev.stopPropagation();
        const id = btn.dataset.id;
        if (!confirm(`Xóa bản sao lưu [${id}] khỏi database?`)) return;
        try {
          const res = await api("DELETE", `/api/backups/${encodeURIComponent(id)}`);
          if (selectedPath === id) selectedPath = "";
          showToast(res.message || "Đã xóa bản sao lưu.", "ok");
          await loadList();
        } catch (e) { showToast(e.message, "err"); }
      };
    });
  };

  document.getElementById("btnBkpNow").onclick = async () => {
    const btn = document.getElementById("btnBkpNow");
    btn.disabled = true;
    try {
      const res = await api("POST", "/api/backup", { source: detectClientSource() });
      showToast(res.message, "ok");
      await loadList();
    } catch (e) { showToast(e.message, "err"); }
    finally { btn.disabled = false; }
  };

  document.getElementById("btnRestoreSel").onclick = async () => {
    if (!selectedPath) { showToast("Vui lòng chọn một bản sao lưu trong danh sách!", "err"); return; }
    if (!confirm("Xác nhận phục hồi dữ liệu từ bản sao lưu này?\n(Hệ thống sẽ tự động tạo 1 bản dự phòng Pre-Restore trong database trước khi ghi đè.)")) return;
    try {
      const res = await api("POST", "/api/restore", { path: selectedPath, id: selectedPath });
      await refreshLookups();
      invalidateGisCache();
      showToast(res.message, "ok");
      await loadList();
    } catch (e) { showToast(e.message, "err"); }
  };

  const fileInput = document.getElementById("bkpFilePicker");
  fileInput.onchange = async () => {
    const f = fileInput.files?.[0];
    fileInput.value = "";
    if (!f) return;
    try {
      const raw = await f.text();
      const snapshot = JSON.parse(raw);
      if (!confirm(`Xác nhận phục hồi toàn bộ CSDL từ tệp:\n${f.name}?\n(Sẽ tự động tạo bản dự phòng Pre-Restore trước khi nạp lại.)`)) return;
      const res = await api("POST", "/api/restore", { snapshot, filename: f.name });
      await refreshLookups();
      invalidateGisCache();
      showToast(res.message, "ok");
      await loadList();
    } catch (e) { showToast(e.message || "Tệp sao lưu JSON không hợp lệ!", "err"); }
  };

  document.getElementById("btnRestoreFile").onclick = async () => {
    if (!currentIsCloud && location.hostname === "127.0.0.1" && !(typeof isCapacitorShell === "function" && isCapacitorShell())) {
      try {
        const picked = await api("POST", "/api/native/pick-backup");
        if (!picked.path) return;
        if (!confirm("Phục hồi CSDL từ tệp:\n" + picked.path + "?")) return;
        const res = await api("POST", "/api/restore", { path: picked.path });
        await refreshLookups();
        invalidateGisCache();
        showToast(res.message, "ok");
        await loadList();
        return;
      } catch {}
    }
    fileInput.click();
  };

  await loadList();
});

// ============================================================================
// TABBED & COLLAPSIBLE HELP GUIDE (SPEC v9: 11 BẢNG – 54 CỘT – 11 FK – 15 RBTV)
// ============================================================================
registerView("help", async () => {
  const topics = [
    {
      id: 98,
      category: "HỆ THỐNG",
      title: "1. Giới thiệu hệ thống & Quản lý tài khoản",
      content:
        "HỆ THỐNG TỐI ƯU HÓA LỊCH TRÌNH CÁ NHÂN — DOKKAEBI TRAVEL\n" +
        "Địa chỉ: 37 Tô Hiến Thành, P. Tân Lập, TP. Nha Trang | MST: 0108646416\n\n" +
        "TÀI KHOẢN & BẢO MẬT:\n" +
        "• Khách hàng mới có thể chọn 'Đăng ký tài khoản' ngay trên màn hình đăng nhập để tạo Tên đăng nhập và Mật khẩu riêng.\n" +
        "• Người dùng đăng nhập bằng Tên đăng nhập, Số điện thoại hoặc Gmail cùng Mật khẩu đã thiết lập.\n" +
        "• Có thể sử dụng chức năng 'Đổi MK' bất kỳ lúc nào hoặc trải nghiệm 'Khách tham quan' để tra cứu địa điểm và bản đồ TP. Nha Trang."
    },
    {
      id: 101,
      category: "NGHIỆP VỤ",
      title: "2. Quy định dữ liệu & Xác thực thông tin",
      content:
        "CÁC QUY TẮC KIỂM TRA DỮ LIỆU CHÍNH:\n" +
        "• Lịch trình: Ngày kết thúc phải lớn hơn hoặc bằng ngày bắt đầu; quãng đường không âm.\n" +
        "• Điểm đến: Giờ đóng cửa lớn hơn giờ mở cửa; tọa độ thuộc phạm vi TP. Nha Trang; giá vé không âm.\n" +
        "• Khách hàng: Ngày sinh nhỏ hơn ngày hiện tại; số điện thoại và Gmail là duy nhất trên hệ thống.\n" +
        "• Chi tiết lộ trình: Thứ tự ghé thăm không trùng lặp; ngày tham quan nằm trong kỳ lịch trình; giờ đến thuộc khung giờ mở cửa; số lượng vé và dịch vụ đi kèm lớn hơn 0."
    },
    {
      id: 102,
      category: "THỐNG KÊ",
      title: "3. Các chỉ tiêu Thống kê quản trị",
      content:
        "6 BÁO CÁO PHÂN TÍCH:\n" +
        "• TK01: Điểm đến theo Loại hình & Xã/Phường kèm Giá vé trung bình.\n" +
        "• TK02: Đối tác dịch vụ đi kèm theo Loại dịch vụ & Xã/Phường.\n" +
        "• TK03: Lịch trình theo Nhân viên và thời gian thực hiện.\n" +
        "• TK04: Tần suất ghé thăm Điểm đến & Tổng vé dự kiến.\n" +
        "• TK05: Cơ cấu Khách hàng theo Hạng thành viên & Giới tính.\n" +
        "• TK06: Doanh thu dự kiến Vé tham quan & Dịch vụ đi kèm."
    },
    {
      id: 103,
      category: "LỊCH TRÌNH",
      title: "4. Lập & Tối ưu lộ trình, Đặt dịch vụ & Xử lý sự cố",
      content:
        "QUY TRÌNH LẬP & TỐI ƯU LỊCH TRÌNH:\n" +
        "• Bấm '+ Thêm LT' để tạo bản nháp mới trước khi chính thức lưu vào hệ thống.\n" +
        "• Bấm '2. Tối ưu lịch trình' để hệ thống tự động sắp xếp thứ tự tham quan tối ưu theo đường thực tế.\n" +
        "• Chọn Đặt dịch vụ đi kèm cùng khu vực Xã/Phường nếu có nhu cầu.\n" +
        "• Chỉ khi bấm 'Lưu lịch trình' dữ liệu mới được ghi chính thức.\n" +
        "• Khi có sự cố: dùng 'Báo sự cố' để hoán đổi điểm thay thế hoặc hủy chặng và tái tối ưu lộ trình."
    },
    {
      id: 99,
      category: "GIS",
      title: "5. Bản đồ GIS Workbench & Công cụ Phân tích không gian",
      content:
        "NHA TRANG MARITIME STUDIO — HƯỚNG DẪN SỬ DỤNG GIS WORKBENCH:\n\n" +
        "1. 5 CHẾ ĐỘ BẢN ĐỒ & PHÂN QUYỀN:\n" +
        "• Chế độ 1 (DD_ALL): Tổng quan Điểm đến dịch vụ (tất cả vai trò, hiển thị GiaVe & SoGioMoCua).\n" +
        "• Chế độ 2 (LT:...): Lộ trình đa chặng theo Mã Lịch trình hoặc Bản nháp chưa lưu (Đăng nhập).\n" +
        "• Chế độ 3 (KH:...): Tổng hợp ĐĐDV theo Khách hàng (Khách hàng bị khóa chỉ xem lịch trình của mình).\n" +
        "• Chế độ 4 (DV_ALL): Bản đồ Dịch vụ đi kèm (Chỉ Quản trị viên).\n" +
        "• Chế độ 5 (XP_ALL): Bản đồ Ranh giới 11 Xã/Phường TP. Nha Trang (Chỉ Quản trị viên).\n\n" +
        "2. BẢNG LỚP BẢN ĐỒ (TOC) & 4 CÔNG CỤ KHÔNG GIAN:\n" +
        "• Choropleth 11 Xã/Phường, Heatmap mật độ Canvas offline, lọc 6 nhóm điểm đến.\n" +
        "• Tra cứu (Identify), Vùng đệm (Buffer 0.5–5 km), Đo độ dài & Đo diện tích (ha / km²).\n" +
        "• Thanh trạng thái đáy hiển thị WGS84, DMS, UTM Zone 49N (EPSG:32649), Xã/Phường & Zoom.\n" +
        "• Xuất dữ liệu chuẩn GeoJSON (.geojson), Google Earth KML (.kml) và GPX (.gpx)."
    }
  ];

  let activeId = topics[0]?.id || 98;
  let activeTab = "all";

  renderShell(
    {
      title: "Trung tâm Trợ giúp & Tài liệu hướng dẫn sử dụng",
      sub: "Hệ thống Quản lý & Tối ưu hóa Lịch trình Cá nhân TP. Nha Trang"
    },
    `<div class="dash-container">
      <!-- Role Permissions Overview Banner -->
      <div class="card" style="margin-bottom:14px;border-left:4px solid var(--azure-600)">
        <div class="card-title">
          <span class="card-title-left">${ico("shield", 16)} Phân quyền sử dụng &amp; Hướng dẫn truy cập</span>
          <span class="badge badge-teal">Dokkaebi Travel</span>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>Vai trò</th><th>Cách đăng nhập</th><th>Phạm vi chức năng</th></tr></thead>
            <tbody>
              <tr><td><span class="badge badge-orange">Quản trị viên</span></td><td>Tên đăng nhập và mật khẩu quản trị</td><td>Toàn quyền quản trị tài khoản, 7 danh mục, bản đồ GIS đa chế độ, thống kê và sao lưu</td></tr>
              <tr><td><span class="badge badge-blue">Nhân viên tư vấn</span></td><td>Tên đăng nhập và mật khẩu do Quản trị viên cấp</td><td>Quản lý điểm đến, hồ sơ khách hàng, lập và tối ưu lịch trình, báo cáo thống kê</td></tr>
              <tr><td><span class="badge badge-teal">Khách hàng thành viên</span></td><td>Tên đăng nhập, SĐT hoặc Gmail kèm mật khẩu</td><td>Lập lịch trình cá nhân, đặt dịch vụ đi kèm, xem bản đồ lộ trình và theo dõi định vị</td></tr>
              <tr><td><span class="badge badge-gray">Khách tham quan</span></td><td>Truy cập chế độ Khách tham quan tại màn hình đăng nhập</td><td>Tra cứu điểm đến, xem bản đồ tổng quan và tự đăng ký tài khoản Khách hàng mới</td></tr>
            </tbody>
          </table>
        </div>
      </div>

      <div class="tab-bar" id="helpTabs">
        <button type="button" class="tab-btn active" data-htab="all">Tất cả chủ đề (${topics.length})</button>
        <button type="button" class="tab-btn" data-htab="erd">Cấu trúc &amp; Bảo mật</button>
        <button type="button" class="tab-btn" data-htab="workflow">Nghiệp vụ &amp; Thống kê</button>
        <button type="button" class="tab-btn" data-htab="gis">Bản đồ &amp; Định vị</button>
      </div>

      <div class="split-2">
        <div class="card">
          <div class="card-title">
            <span class="card-title-left">${ico("help", 16)} Mục lục hướng dẫn</span>
          </div>
          <div class="filter-bar">
            <input id="helpSearch" placeholder="Lọc nhanh chủ đề..." style="flex:1" />
          </div>
          <div class="table-wrap" style="max-height:430px">
            <table class="data-table">
              <thead><tr><th>Chủ đề</th></tr></thead>
              <tbody id="helpTopicsTb"></tbody>
            </table>
          </div>
        </div>

        <div class="card">
          <div class="card-title">
            <span class="card-title-left" id="helpTopicTitle">Nội dung chi tiết</span>
            <button class="btn btn-teal btn-sm" onclick="navigate('map','DD_ALL')">${ico("map", 14)} Thực hành trên GIS</button>
          </div>
          <div id="helpSectionsWrap" style="display:flex;flex-direction:column;gap:10px"></div>
        </div>
      </div>
    </div>`
  );

  const renderTopicDetail = (t) => {
    if (!t) return;
    activeId = t.id;
    document.getElementById("helpTopicTitle").textContent = t.title;
    document.querySelectorAll("#helpTopicsTb tr").forEach(tr => tr.classList.toggle("selected", Number(tr.dataset.id) === activeId));

    const blocks = String(t.content || "").split(/\n\n+/).filter(Boolean);
    const wrap = document.getElementById("helpSectionsWrap");
    wrap.innerHTML = blocks.map(blk => {
      const lines = blk.split("\n");
      const head = lines[0];
      const rest = lines.slice(1).join("\n");
      return `
        <details open style="border:1px solid var(--border);border-radius:9px;background:var(--surface-2);overflow:hidden">
          <summary style="padding:9px 13px;font-weight:700;color:var(--navy-900);cursor:pointer;background:var(--surface);border-bottom:1px solid var(--border)">
            ${esc(head)}
          </summary>
          ${rest ? `<pre style="white-space:pre-wrap;font-family:inherit;line-height:1.6;margin:0;padding:10px 13px;font-size:13px;color:var(--text)">${esc(rest)}</pre>` : ""}
        </details>`;
    }).join("");
  };

  const renderTopicList = () => {
    const kw = (document.getElementById("helpSearch").value || "").trim().toLowerCase();
    const filtered = topics.filter(t => {
      if (activeTab === "gis" && t.id !== 99) return false;
      if (activeTab === "erd" && t.id !== 98 && t.id !== 101) return false;
      if (activeTab === "workflow" && t.id !== 102 && t.id !== 103) return false;
      if (kw && !(t.title + " " + t.content).toLowerCase().includes(kw)) return false;
      return true;
    });
    const tb = document.getElementById("helpTopicsTb");
    tb.innerHTML = filtered.length
      ? filtered.map(t => `<tr data-id="${t.id}"><td>${esc(t.title)}</td></tr>`).join("")
      : `<tr><td style="text-align:center;color:var(--text-subtle);padding:16px">Không tìm thấy chủ đề phù hợp.</td></tr>`;
    tb.querySelectorAll("tr[data-id]").forEach(tr => {
      tr.onclick = () => renderTopicDetail(topics.find(x => x.id === Number(tr.dataset.id)));
    });
    const cur = filtered.find(x => x.id === activeId) || filtered[0];
    if (cur) renderTopicDetail(cur);
  };

  document.querySelectorAll("#helpTabs .tab-btn").forEach(btn => {
    btn.onclick = () => {
      activeTab = btn.dataset.htab;
      document.querySelectorAll("#helpTabs .tab-btn").forEach(b => b.classList.toggle("active", b === btn));
      renderTopicList();
    };
  });
  document.getElementById("helpSearch").oninput = renderTopicList;
  renderTopicList();
});

// ============================================================================
// PRINTABLE REPORTS (Itinerary / Cost Estimate & Service Suggestions / Summary)
// ============================================================================
async function openPrintTripPicker(defaultType = "itinerary") {
  const list = await api("GET", "/api/itineraries");
  if (!list.length) { showToast("Chưa có lịch trình nào để xem hoặc in!", "err"); return; }
  showModal({
    title: defaultType === "cost_estimate"
      ? "Chọn lịch trình in Phiếu dự toán chi phí vé & gợi ý DV"
      : "Chọn lịch trình xem & in Phiếu chi tiết",
    bodyHtml: `
      <div class="form-grid" style="grid-template-columns:1fr">
        <div class="field"><label>Lịch trình</label>
          <select id="prPickLT">${list.map(x => `<option value="${esc(x.MaLT)}">${esc(x.MaLT)} — ${esc(x.TenKhach || x.TenKH || x.MaKH)} (${fmtDateVn(x.NgayBD)} → ${fmtDateVn(x.NgayKT)} | ${Number(x.QuangDuong || 0).toFixed(1)} km)</option>`).join("")}</select>
        </div>
        <div class="field"><label>Loại phiếu in</label>
          <select id="prPickType">
            <option value="itinerary" ${defaultType === "itinerary" ? "selected" : ""}>Phiếu lịch trình du lịch cá nhân</option>
            <option value="cost_estimate" ${defaultType === "cost_estimate" ? "selected" : ""}>Phiếu dự toán chi phí vé tham quan &amp; gợi ý dịch vụ đi kèm</option>
          </select>
        </div>
      </div>`,
    footHtml: `
      <button class="btn btn-primary" id="prGoBtn">${ico("download", 15)} Xem, In &amp; Xuất PDF</button>
      <button class="btn btn-outline" onclick="closeModal()">Đóng</button>`
  });
  document.getElementById("prGoBtn").onclick = () => {
    const id = document.getElementById("prPickLT").value;
    const t = document.getElementById("prPickType").value;
    closeModal();
    openPrintReport(t, id);
  };
}

async function openPrintReport(type, id = "", statsParams = {}, inlineData = null) {
  let data = inlineData;
  if (!data) {
    if ((type === "itinerary" || type === "cost_estimate") && !id) {
      const list = await api("GET", "/api/itineraries");
      if (!list.length) { showToast("Chưa có lịch trình nào để in!", "err"); return; }
      id = list[0].MaLT;
    }
    const url = `/api/reports?type=${encodeURIComponent(type)}&id=${encodeURIComponent(id || "")}&code=${encodeURIComponent(statsParams.code || "TK01")}&from=${encodeURIComponent(statsParams.from || "2024-01-01")}&to=${encodeURIComponent(statsParams.to || "2026-12-31")}&year=${encodeURIComponent(statsParams.year || "")}`;
    try {
      data = await api("GET", url);
    } catch (err) {
      if (type === "cost_estimate" && id) {
        const detail = await api("GET", `/api/itineraries/${encodeURIComponent(id)}`);
        let sugRes = { suggestions: [] };
        try {
          sugRes = await api("GET", `/api/itineraries/${encodeURIComponent(id)}/suggest-services?scope=XP`);
        } catch {
          try { sugRes = await api("GET", `/api/itineraries/${encodeURIComponent(id)}/service-suggestions?scope=XP`); } catch {}
        }
        data = {
          reportType: "cost_estimate",
          itinerary: detail.itinerary || {},
          stops: detail.stops || detail.items || [],
          suggestions: sugRes.suggestions || []
        };
      } else {
        throw err;
      }
    }
  }

  let html = "";
  let pdfSpec = null;
  let pdfFilename = "Dokkaebi_BaoCao.pdf";
  const hdr = (docTitle) => `
    <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:3px solid #0284C7;padding-bottom:10px;margin-bottom:14px">
      <div style="display:flex;align-items:center;gap:12px">
        <img src="/assets/logo.png" style="width:48px;height:48px;border-radius:8px"/>
        <div>
          <div style="font-size:17px;font-weight:800;color:#0B2545">${esc(docTitle)}</div>
          <div style="font-size:12px;color:#475569">Công ty TNHH Dokkaebi Travel • 37 Tô Hiến Thành, P. Tân Lập, TP. Nha Trang • MST: 0108646416</div>
        </div>
      </div>
      <div style="text-align:right;font-size:12px;color:#475569">Ngày in: ${new Date().toLocaleDateString("vi-VN")}</div>
    </div>`;

  if (type === "itinerary") {
    const lt = data.itinerary || {};
    const lu = state.lookups || {};
    const ddMap = new Map((lu.diemDen || []).map(d => [d.MaDDDV, d]));
    const dvMap = new Map((lu.dvDiKem || []).map(d => [d.MaDVDK, d]));
    const rows = (data.stops || []).map(r => deriveStopV9(r, ddMap, dvMap));
    const soNgay = lt.SoNgay ?? calcSoNgay(lt.NgayBD, lt.NgayKT);
    const tongTienVe = lt.TongTienVe ?? rows.reduce((sum, r) => sum + Number(r.ThanhTienVe || 0), 0);
    const tongTienDVDK = lt.TongTienDVDK ?? rows.reduce((sum, r) => sum + Number(r.ThanhTienDVDK || 0), 0);
    const tongChiPhi = lt.TongChiPhi ?? (tongTienVe + tongTienDVDK);
    const tongPhut = lt.TongThoiGianThamQuan ?? rows.reduce((sum, r) => sum + Number(r.ThoiLuongThamQuan || 60), 0);
    pdfFilename = `Dokkaebi_LichTrinh_${String(lt.MaLT || id || "BanNhap").replace(/[^A-Za-z0-9_-]/g, "")}.pdf`;
    pdfSpec = {
      title: `PHIẾU LỊCH TRÌNH DU LỊCH CÁ NHÂN [${lt.MaLT || ""}]`,
      metaPairs: [
        { label: "Khách hàng", value: `${lt.HoTenKH || lt.TenKhach || lt.TenKH || lt.MaKH || ""}${lt.SDTKhach ? ` (${lt.SDTKhach})` : ""}` },
        { label: "Nhân viên phụ trách", value: lt.HoTenNV || lt.TenNV || lt.MaNV || "—" },
        { label: "Thời gian", value: `${fmtDateVn(lt.NgayBD)} -> ${fmtDateVn(lt.NgayKT)} (${soNgay} ngày)` },
        { label: "Quãng đường & Thời lượng", value: `${Number(lt.QuangDuong || 0).toFixed(2)} km | ${tongPhut} phút` },
        { label: "Tổng tiền vé & DV", value: `Vé: ${fmtMoney(tongTienVe)} | DVĐK: ${fmtMoney(tongTienDVDK)}` },
        { label: "Tổng chi phí dự kiến", value: fmtMoney(tongChiPhi), accent: true }
      ],
      sections: [
        {
          type: "table",
          heading: "Chi tiết các chặng tham quan & dịch vụ đi kèm",
          columns: ["#", "Ngày", "Giờ", "Điểm đến tham quan", "SL", "Tiền vé", "Dịch vụ đi kèm", "Tiền DV", "Tổng", "Trạng thái"],
          weights: [0.45, 0.95, 1.05, 1.85, 0.45, 0.9, 1.65, 0.85, 0.95, 1.15],
          emptyText: "Lịch trình chưa có điểm tham quan nào.",
          rows: rows.map(r => [
            String(r.ThuTu || ""),
            fmtDateVn(r.NgayThamQuan),
            `${r.GioDen || ""}${r.GioDi ? ` - ${r.GioDi}` : ""}`,
            `${r.TenDDDV || r.MaDDDV}${r.TenXP ? `\n(${r.TenXP})` : ""}`,
            String(r.SoLuongVeDDDV || 1),
            fmtMoney(r.ThanhTienVe),
            (r.dvDiKems && r.dvDiKems.length) ? r.dvDiKems.map(x => `${x.TenDVDK || x.MaDVDK} x${x.SoLuongDVDK}`).join("\n") : "—",
            fmtMoney(r.ThanhTienDVDK),
            fmtMoney(r.TongThanhTien),
            r.TrangThai || ""
          ])
        },
        {
          type: "totals",
          lines: [
            { label: "Tổng tiền vé tham quan", value: fmtMoney(tongTienVe) },
            { label: "Tổng tiền dịch vụ đi kèm", value: fmtMoney(tongTienDVDK) },
            { label: "TỔNG CHI PHÍ DỰ KIẾN", value: fmtMoney(tongChiPhi), bold: true, accent: true }
          ]
        }
      ]
    };
    html = hdr(`PHIẾU LỊCH TRÌNH DU LỊCH CÁ NHÂN [${lt.MaLT || ""}]`) + `
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px 18px;background:#F8FAFC;border:1px solid #CBD5E1;padding:10px 14px;border-radius:8px;margin-bottom:12px;font-size:13px">
        <div><b>Khách hàng:</b> ${esc(lt.HoTenKH || lt.TenKhach || lt.TenKH || lt.MaKH || "")}${lt.SDTKhach ? ` (${esc(lt.SDTKhach)})` : ""}</div>
        <div><b>Nhân viên phụ trách:</b> ${esc(lt.HoTenNV || lt.TenNV || lt.MaNV || "—")}</div>
        <div><b>Thời gian:</b> ${fmtDateVn(lt.NgayBD)} → ${fmtDateVn(lt.NgayKT)} (${esc(soNgay)} ngày)</div>
        <div><b>Quãng đường:</b> ${Number(lt.QuangDuong || 0).toFixed(2)} km &nbsp;|&nbsp; <b>Thời lượng:</b> ${esc(tongPhut)} phút</div>
        <div><b>Tổng tiền vé:</b> ${fmtMoney(tongTienVe)} &nbsp;|&nbsp; <b>Tổng tiền DV đi kèm:</b> ${fmtMoney(tongTienDVDK)}</div>
        <div><b>Tổng chi phí dự kiến:</b> <span style="color:#0D9488;font-weight:800">${fmtMoney(tongChiPhi)}</span></div>
      </div>
      <table class="data-table" style="border:1px solid #CBD5E1">
        <thead><tr><th>#</th><th>Ngày</th><th>Giờ đến – đi</th><th>Điểm đến tham quan</th><th>SL Vé</th><th>Tiền vé</th><th>DV đi kèm</th><th>Tiền DV</th><th>Tổng cộng</th><th>Trạng thái (tính)</th></tr></thead>
        <tbody>
          ${rows.length ? rows.map(r => `<tr>
              <td>${esc(r.ThuTu || "")}</td>
              <td>${fmtDateVn(r.NgayThamQuan)}</td>
              <td class="tabular">${esc(r.GioDen || "")}${r.GioDi ? ` – ${esc(r.GioDi)}` : ""}</td>
              <td><b>${esc(r.TenDDDV || r.MaDDDV)}</b><div style="font-size:11px;color:#64748B">${esc(r.TenXP || "")}</div></td>
              <td class="tabular">${esc(r.SoLuongVeDDDV)}</td>
              <td class="tabular">${fmtMoney(r.ThanhTienVe)}</td>
              <td>${(r.dvDiKems && r.dvDiKems.length) ? r.dvDiKems.map(x => `${esc(x.TenDVDK || x.MaDVDK)} ×${esc(x.SoLuongDVDK)}`).join("<br>") : "—"}</td>
              <td class="tabular">${fmtMoney(r.ThanhTienDVDK)}</td>
              <td class="tabular"><b>${fmtMoney(r.TongThanhTien)}</b></td>
              <td>${esc(r.TrangThai)}</td>
            </tr>`).join("") : `<tr><td colspan="10" style="text-align:center;padding:16px">Lịch trình chưa có điểm tham quan nào.</td></tr>`}
        </tbody>
      </table>`;
  } else if (type === "cost_estimate") {
    const lt = data.itinerary || {};
    const lu = state.lookups || {};
    const ddMap = new Map((lu.diemDen || []).map(d => [d.MaDDDV, d]));
    const dvMap = new Map((lu.dvDiKem || []).map(d => [d.MaDVDK, d]));
    const stops = (data.stops || data.items || []).map(s => deriveStopV9(s, ddMap, dvMap));
    const suggestions = data.suggestions || [];
    const soNgay = lt.SoNgay ?? calcSoNgay(lt.NgayBD, lt.NgayKT);
    const tongTienVe = lt.TongTienVe ?? stops.reduce((acc, s) => acc + Number(s.ThanhTienVe || 0), 0);
    const tongTienDVDK = lt.TongTienDVDK ?? stops.reduce((acc, s) => acc + Number(s.ThanhTienDVDK || 0), 0);
    const tongChiPhi = lt.TongChiPhi ?? (tongTienVe + tongTienDVDK);
    const tongPhut = lt.TongThoiGianThamQuan ?? stops.reduce((acc, s) => acc + Number(s.ThoiLuongThamQuan || 60), 0);
    pdfFilename = `Dokkaebi_DuToan_${String(lt.MaLT || id || "BanNhap").replace(/[^A-Za-z0-9_-]/g, "")}.pdf`;
    pdfSpec = {
      title: `PHIẾU DỰ TOÁN CHI PHÍ VÉ THAM QUAN & DỊCH VỤ ĐI KÈM — ${lt.MaLT || ""}`,
      metaPairs: [
        { label: "Khách hàng", value: `${lt.HoTenKH || lt.TenKhach || lt.TenKH || lt.MaKH || ""}${lt.SDTKhach ? ` (${lt.SDTKhach})` : ""}` },
        { label: "Thời gian", value: `${fmtDateVn(lt.NgayBD)} -> ${fmtDateVn(lt.NgayKT)} (${soNgay} ngày)` },
        { label: "Nhân viên phụ trách", value: lt.HoTenNV || lt.TenNV || lt.MaNV || "—" },
        { label: "Quãng đường & Tổng TG", value: `${Number(lt.QuangDuong || 0).toFixed(2)} km | ${tongPhut} phút` }
      ],
      sections: [
        {
          type: "table",
          heading: "1. Dự toán chi phí vé & dịch vụ đã đặt theo từng chặng",
          columns: ["TT", "Ngày", "Điểm tham quan", "SL x Đơn giá", "Tiền vé", "DV đi kèm (SL x Đơn giá)", "Tiền DV", "Thành tiền"],
          weights: [0.45, 0.95, 1.85, 1.15, 0.9, 1.85, 0.9, 1.0],
          emptyText: "Lịch trình chưa có điểm tham quan nào.",
          rows: stops.map(s => [
            String(s.ThuTu || ""),
            fmtDateVn(s.NgayThamQuan),
            `${s.TenDDDV || s.MaDDDV || ""}\n(${s.TenXP || ""} • ${s.TrangThai || ""})`,
            `${s.SoLuongVeDDDV} x ${fmtGiaVe(s.GiaVe)}`,
            fmtMoney(s.ThanhTienVe),
            (s.dvDiKems && s.dvDiKems.length) ? s.dvDiKems.map(x => `${x.TenDVDK || x.MaDVDK} (${x.SoLuongDVDK} x ${fmtMoney(x.DonGiaDVDK ?? x.ChiPhi ?? 0)})`).join("\n") : "—",
            fmtMoney(s.ThanhTienDVDK),
            fmtMoney(s.TongThanhTien)
          ])
        },
        {
          type: "totals",
          lines: [
            { label: "Tổng tiền vé tham quan (TongTienVe)", value: fmtMoney(tongTienVe) },
            { label: "Tổng tiền dịch vụ đi kèm (TongTienDVDK)", value: fmtMoney(tongTienDVDK) },
            { label: "TỔNG CHI PHÍ DỰ KIẾN (TongChiPhi)", value: fmtMoney(tongChiPhi), bold: true, accent: true }
          ]
        },
        {
          type: "table",
          heading: "2. Gợi ý dịch vụ đi kèm cùng Xã/Phường (Tham khảo thêm)",
          columns: ["Điểm tham quan gần", "Xã/Phường", "Dịch vụ đi kèm", "Loại DV", "Khoảng cách", "Chi phí tham khảo"],
          weights: [1.5, 1.05, 1.75, 1.2, 0.85, 1.05],
          emptyText: "Không có gợi ý dịch vụ đi kèm nào cùng Xã/Phường.",
          rows: suggestions.map(x => [
            x.TenDDDV || x.MaDDDV || "Cùng khu vực",
            x.TenXP || x.MaXP || "",
            x.TenDVDK || x.MaDVDK || "",
            x.TenLoaiDVDK || x.MaLoaiDVDK || "",
            x.KhoangCachKm !== undefined && x.KhoangCachKm !== null ? `${Number(x.KhoangCachKm).toFixed(2)} km` : "—",
            fmtMoney(x.ChiPhi || 0)
          ])
        }
      ]
    };
    html = hdr(`PHIẾU DỰ TOÁN CHI PHÍ VÉ THAM QUAN & DỊCH VỤ ĐI KÈM — ${lt.MaLT || ""}`) + `
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px 18px;background:#F8FAFC;border:1px solid #CBD5E1;padding:10px 14px;border-radius:8px;margin-bottom:12px;font-size:13px">
        <div><b>Khách hàng:</b> ${esc(lt.HoTenKH || lt.TenKhach || lt.TenKH || lt.MaKH || "")}${lt.SDTKhach ? ` (${esc(lt.SDTKhach)})` : ""}</div>
        <div><b>Thời gian:</b> ${fmtDateVn(lt.NgayBD)} → ${fmtDateVn(lt.NgayKT)} (${esc(soNgay)} ngày)</div>
        <div><b>Nhân viên phụ trách:</b> ${esc(lt.HoTenNV || lt.TenNV || lt.MaNV || "—")}</div>
        <div><b>Quãng đường:</b> ${Number(lt.QuangDuong || 0).toFixed(2)} km &nbsp;|&nbsp; <b>Tổng thời gian:</b> ${esc(tongPhut)} phút</div>
      </div>
      <div style="font-size:13.5px;font-weight:800;color:#0B2545;margin:10px 0 6px">1. Dự toán chi phí vé &amp; dịch vụ đã đặt theo từng chặng</div>
      <table class="data-table" style="border:1px solid #CBD5E1;margin-bottom:10px">
        <thead><tr><th>TT</th><th>Ngày</th><th>Điểm tham quan</th><th>SL Vé × Đơn giá</th><th>Tiền vé</th><th>DV đi kèm (SL × Đơn giá)</th><th>Tiền DV</th><th>Tổng thành tiền</th></tr></thead>
        <tbody>
          ${stops.length ? stops.map(s => `<tr>
              <td class="tabular">${esc(s.ThuTu || "")}</td>
              <td>${fmtDateVn(s.NgayThamQuan)}</td>
              <td><b>${esc(s.TenDDDV || s.MaDDDV || "")}</b><div style="font-size:11px;color:#64748B">${esc(s.TenXP || "")} • ${esc(s.TrangThai)}</div></td>
              <td class="tabular">${esc(s.SoLuongVeDDDV)} × ${esc(fmtGiaVe(s.GiaVe))}</td>
              <td class="tabular"><b>${fmtMoney(s.ThanhTienVe)}</b></td>
              <td>${(s.dvDiKems && s.dvDiKems.length) ? s.dvDiKems.map(x => `${esc(x.TenDVDK || x.MaDVDK)} (${esc(x.SoLuongDVDK)} × ${fmtMoney(x.DonGiaDVDK ?? x.ChiPhi ?? 0)})`).join("<br>") : "—"}</td>
              <td class="tabular"><b>${fmtMoney(s.ThanhTienDVDK)}</b></td>
              <td class="tabular"><b style="color:#0D9488">${fmtMoney(s.TongThanhTien)}</b></td>
            </tr>`).join("") : `<tr><td colspan="8" style="text-align:center;padding:14px">Lịch trình chưa có điểm tham quan nào.</td></tr>`}
        </tbody>
      </table>
      <div style="text-align:right;margin-bottom:14px;font-size:14px;line-height:1.7">
        <div>Tổng tiền vé tham quan (TongTienVe): <b>${fmtMoney(tongTienVe)}</b></div>
        <div>Tổng tiền dịch vụ đi kèm (TongTienDVDK): <b>${fmtMoney(tongTienDVDK)}</b></div>
        <div style="font-size:15.5px"><b>TỔNG CHI PHÍ DỰ KIẾN (TongChiPhi): <span style="color:#0D9488">${fmtMoney(tongChiPhi)}</span></b></div>
      </div>

      <div style="font-size:13.5px;font-weight:800;color:#0B2545;margin:10px 0 6px">2. Gợi ý dịch vụ đi kèm cùng Xã/Phường (Tham khảo thêm)</div>
      <table class="data-table" style="border:1px solid #CBD5E1">
        <thead><tr><th>Điểm tham quan gần</th><th>Xã/Phường</th><th>Dịch vụ đi kèm (TenDVDK)</th><th>Loại DV</th><th>Khoảng cách</th><th>Chi phí tham khảo (VNĐ)</th></tr></thead>
        <tbody>
          ${suggestions.length ? suggestions.map(x => `<tr>
            <td>${esc(x.TenDDDV || x.MaDDDV || "Cùng khu vực")}</td>
            <td>${esc(x.TenXP || x.MaXP || "")}</td>
            <td><b>${esc(x.TenDVDK || x.MaDVDK || "")}</b></td>
            <td>${esc(x.TenLoaiDVDK || x.MaLoaiDVDK || "")}</td>
            <td class="tabular">${x.KhoangCachKm !== undefined && x.KhoangCachKm !== null ? `${Number(x.KhoangCachKm).toFixed(2)} km` : "—"}</td>
            <td class="tabular"><b>${fmtMoney(x.ChiPhi || 0)}</b></td>
          </tr>`).join("") : `<tr><td colspan="6" style="text-align:center;padding:14px">Không có gợi ý dịch vụ đi kèm nào cùng Xã/Phường.</td></tr>`}
        </tbody>
      </table>`;
  } else {
    const st = data.stats || { title: "", columns: [], rows: [] };
    const codeTag = String(statsParams?.code || "TK").replace(/[^A-Za-z0-9_-]/g, "");
    pdfFilename = `Dokkaebi_ThongKe_${codeTag}.pdf`;
    pdfSpec = {
      title: "BÁO CÁO THỐNG KÊ TỔNG HỢP DOKKAEBI TRAVEL",
      metaPairs: [
        { label: "Chỉ tiêu thống kê", value: st.title || codeTag },
        { label: "Phạm vi lọc", value: statsParams?.year ? `Năm ${statsParams.year}` : `${statsParams?.from || "—"} -> ${statsParams?.to || "—"}` },
        { label: "Người xuất báo cáo", value: `${state.session?.hoTen || state.session?.role || "Hệ thống"} (${state.session?.role || ""})` },
        { label: "Số dòng dữ liệu", value: `${(st.rows || []).length} dòng`, accent: true }
      ],
      sections: [
        {
          type: "table",
          heading: st.title || "Bảng số liệu thống kê",
          columns: st.columns || [],
          emptyText: "Không có dữ liệu thống kê phù hợp.",
          rows: (st.rows || []).map(r => (st.columns || []).map(c => String(r[c] ?? "")))
        }
      ]
    };
    html = hdr("BÁO CÁO THỐNG KÊ TỔNG HỢP DOKKAEBI TRAVEL") + `
      <div style="font-size:14px;font-weight:700;color:#0B2545;margin-bottom:8px">${esc(st.title)}</div>
      <table class="data-table" style="border:1px solid #CBD5E1">
        <thead><tr>${st.columns.map(c => `<th>${esc(c)}</th>`).join("")}</tr></thead>
        <tbody>${st.rows.map(r => `<tr>${st.columns.map(c => `<td>${esc(r[c] ?? "")}</td>`).join("")}</tr>`).join("")}</tbody>
      </table>`;
  }

  showModal({
    title: "Xem trước, In & Xuất file PDF (A4)",
    large: true,
    bodyHtml: `<div id="reportPreviewContent">${html}</div>`,
    footHtml: `
      <button class="btn btn-teal" id="btnExportPdf">${ico("download", 15)} Tải file PDF</button>
      <button class="btn btn-primary" id="btnDoPrint">${ico("printer", 15)} In trực tiếp</button>
      <button class="btn btn-outline" onclick="closeModal()">Đóng</button>`
  });
  document.getElementById("btnExportPdf").onclick = async () => {
    const btn = document.getElementById("btnExportPdf");
    if (btn) btn.disabled = true;
    try {
      if (typeof window.exportStructuredReportPdf === "function" && pdfSpec) {
        await window.exportStructuredReportPdf(pdfSpec, pdfFilename);
      } else {
        showToast("Không tải được bộ xuất PDF!", "err");
      }
    } finally {
      if (btn) btn.disabled = false;
    }
  };
  document.getElementById("btnDoPrint").onclick = () => {
    document.getElementById("printArea").innerHTML = document.getElementById("reportPreviewContent").innerHTML;
    window.print();
  };
}
