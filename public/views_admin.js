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
      title: "Quản lý Nhân viên, Phân quyền & Hạng Khách hàng",
      sub: "Xác thực không mật khẩu theo chuẩn 11 bảng – 54 cột – 11 khóa ngoại (SPEC v9): quản trị NhanVien (HoTen, VaiTro, SoLichTrinh) và KhachHang (HoTen, Tuoi, SoLichTrinh)"
    },
    `<div class="dash-container">
      <div class="tab-bar" id="usrRoleTabs">
        <button type="button" class="tab-btn active" data-utab="staff">${ico("shield", 14)} Nhân viên &amp; Phân quyền (NhanVien)</button>
        <button type="button" class="tab-btn" data-utab="customers">${ico("users", 14)} Khách hàng &amp; Hạng thành viên (KhachHang)</button>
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
              <thead><tr><th>Mã NV</th><th>Họ tên (HoTen)</th><th>Loại NV</th><th>Vai trò (VaiTro)</th><th>Số LT</th></tr></thead>
              <tbody id="nvTbody"></tbody>
            </table>
          </div>
        </div>

        <div class="card">
          <div class="card-title">
            <span class="card-title-left">${ico("user", 16)} Hồ sơ Nhân viên &amp; Phân quyền</span>
            <span class="badge badge-teal tabular" id="nvCalcBadge">—</span>
          </div>
          <div class="form-grid">
            <div class="field">
              <label>Mã nhân viên (MaNV *)</label>
              <input id="nvMa" placeholder="VD: NV06" />
            </div>
            <div class="field">
              <label>Loại nhân viên / Quyền (MaLoaiNV *)</label>
              <select id="nvLoai">
                ${loaiNV.map(l => `<option value="${esc(l.MaLoaiNV)}">${esc(l.MaLoaiNV)} — ${esc(l.TenLoaiNV)}</option>`).join("")}
              </select>
            </div>
            <div class="field">
              <label>Họ &amp; đệm (HoNV *)</label>
              <input id="nvHo" placeholder="VD: Nguyễn Văn" />
            </div>
            <div class="field">
              <label>Tên (TenNV *)</label>
              <input id="nvTen" placeholder="VD: An" />
            </div>
          </div>
          <div id="nvCalcSummary" style="margin-top:10px;padding:9px 12px;border-radius:8px;background:var(--surface-2);border:1px solid var(--border);font-size:12px;color:var(--text-muted)"></div>
          <div style="margin-top:10px;padding:9px 12px;border-radius:8px;background:var(--azure-50);border:1px solid #BAE6FD;font-size:12px;color:var(--azure-700);line-height:1.5">
            <b>Cơ chế phân quyền chuẩn ERD:</b> Nhân viên đăng nhập trực tiếp bằng <b>MaNV</b> (không dùng mật khẩu). Nhóm <b>LNV01</b> tương ứng toàn quyền <b>Quản trị viên</b>; các mã loại khác thuộc vai trò <b>Nhân viên</b>.
          </div>
          <div class="action-row">
            <button class="btn btn-teal" id="nvThem">${ico("plus", 14)} Thêm nhân viên</button>
            <button class="btn btn-primary" id="nvLuu">${ico("save", 14)} Lưu nhân viên</button>
            <button class="btn btn-accent" id="nvGrantAdmin">${ico("shield", 14)} Cấp quyền QTV (LNV01)</button>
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
              <tr><th>Mã KH</th><th>Họ tên (HoTen)</th><th>Tuổi</th><th>SĐT</th><th>Gmail</th><th>Hạng thành viên</th><th>Số LT</th><th>Thao tác</th></tr>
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
    document.getElementById("nvLoai").value = nv.MaLoaiNV || (loaiNV[0]?.MaLoaiNV || "");
    const hoTen = nv.HoTen || `${nv.HoNV || ""} ${nv.TenNV || ""}`.trim();
    const vaiTro = nv.VaiTro || (nv.MaLoaiNV === "LNV01" ? "Quản trị viên" : "Nhân viên");
    const soLT = nv.SoLichTrinh ?? 0;
    if (calcBadge) calcBadge.textContent = `${vaiTro} • ${soLT} LT`;
    if (calcBox) {
      calcBox.innerHTML = `<b>Thuộc tính suy diễn (qryNhanVienChiTiet):</b> HoTen = <b>${esc(hoTen)}</b> • VaiTro = <b>${esc(vaiTro)}</b> • TenLoaiNV = <b>${esc(nv.TenLoaiNV || nv.MaLoaiNV)}</b> • SoLichTrinh = <b class="tabular">${esc(soLT)}</b>`;
    }
    document.querySelectorAll("#nvTbody tr").forEach(tr => tr.classList.toggle("selected", tr.dataset.id === selectedMaNV));
  };

  const loadStaff = async () => {
    const all = await api("GET", "/api/catalog/NhanVien");
    if (all.length && all[0].SoLichTrinh === undefined) {
      try {
        const lts = await api("GET", "/api/itineraries");
        const counts = new Map();
        lts.forEach(t => { if (t.MaNV) counts.set(t.MaNV, (counts.get(t.MaNV) || 0) + 1); });
        all.forEach(x => { x.SoLichTrinh = counts.get(x.MaNV) || 0; });
      } catch {}
    }
    staffRows = roleFilter ? all.filter(x => x.MaLoaiNV === roleFilter) : all;
    document.getElementById("nvCountBadge").textContent = `${staffRows.length} NV`;
    const tb = document.getElementById("nvTbody");
    tb.innerHTML = staffRows.length === 0
      ? `<tr><td colspan="5" style="text-align:center;color:var(--text-subtle);padding:18px">Không có nhân viên thuộc nhóm này.</td></tr>`
      : staffRows.map(nv => {
          const hoTen = nv.HoTen || `${nv.HoNV || ""} ${nv.TenNV || ""}`.trim();
          const vaiTro = nv.VaiTro || (nv.MaLoaiNV === "LNV01" ? "Quản trị viên" : "Nhân viên");
          const soLT = nv.SoLichTrinh ?? 0;
          return `
          <tr data-id="${esc(nv.MaNV)}" class="${nv.MaNV === selectedMaNV ? "selected" : ""}">
            <td><b>${esc(nv.MaNV)}</b></td>
            <td>${esc(hoTen)}</td>
            <td>${roleBadge(nv.MaLoaiNV, nv.TenLoaiNV)}</td>
            <td><span class="badge ${nv.MaLoaiNV === "LNV01" ? "badge-orange" : "badge-teal"}">${esc(vaiTro)}</span></td>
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
    const kw = document.getElementById("accKhKw").value.trim();
    const hang = document.getElementById("accKhTier").value;
    custRows = await api("GET", `/api/customers?kw=${encodeURIComponent(kw)}&hang=${encodeURIComponent(hang)}`);
    document.getElementById("accKhCountBadge").textContent = `${custRows.length} KH`;
    const tb = document.getElementById("accKhTbody");
    tb.innerHTML = custRows.length === 0
      ? `<tr><td colspan="8" style="text-align:center;color:var(--text-subtle);padding:18px">Không có khách hàng phù hợp.</td></tr>`
      : custRows.map(c => {
          const hoTen = c.HoTen || `${c.HoKH || ""} ${c.TenKH || ""}`.trim();
          const tuoi = c.Tuoi ?? calcTuoi(c.NgaySinh);
          const soLT = c.SoLichTrinh ?? 0;
          return `
            <tr>
              <td><b>${esc(c.MaKH)}</b></td>
              <td>${esc(hoTen)}</td>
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
    if (!maNV || !hoNV || !tenNV || !maLoaiNV) {
      showToast("Vui lòng nhập đầy đủ MaNV, HoNV, TenNV và Loại nhân viên!", "err");
      return;
    }
    try {
      const res = await api("POST", "/api/catalog/NhanVien/save", {
        isNew: isNewNV,
        MaNV: maNV,
        HoNV: hoNV,
        TenNV: tenNV,
        MaLoaiNV: maLoaiNV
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
  document.getElementById("nvXoa").onclick = async () => {
    if (isNewNV || !selectedMaNV) return;
    if (!confirm(`Xóa nhân viên [${selectedMaNV}] khỏi hệ thống?`)) return;
    try {
      const res = await api("POST", "/api/catalog/NhanVien/delete", { id: selectedMaNV });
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
  renderShell(
    {
      title: "Sao lưu & Khôi phục dữ liệu định kỳ",
      sub: "Đảm bảo an toàn toàn bộ 11 bảng dữ liệu không gian & thuộc tính Dokkaebi Travel"
    },
    `<div class="dash-container">
      <div class="kpi-row kpi-row-3">
        ${kpiCard("SỐ BẢN SAO LƯU", "0", "#0B2545", "#E0F2FE", "database")}
        ${kpiCard("BẢN GẦN NHẤT", "—", "#0D9488", "#F0FDFA", "clock")}
        ${kpiCard("KIỂM TRA TOÀN VẸN", "PRAGMA 11 bảng", "#0284C7", "#F0F9FF", "shield")}
      </div>

      <div class="card">
        <div class="card-title">
          <span class="card-title-left">${ico("database", 16)} Danh sách các bản sao lưu (.db) trong thư mục Backup</span>
          <button class="btn btn-teal btn-sm" id="btnBkpNow">${ico("save", 14)} Sao lưu ngay</button>
        </div>
        <div class="field" style="margin-bottom:12px">
          <label>Thư mục lưu trữ cục bộ</label>
          <input id="bkpFolder" readonly />
        </div>
        <div class="table-wrap" style="max-height:380px">
          <table class="data-table">
            <thead><tr><th>Tên tệp sao lưu</th><th>Thời gian tạo</th><th>Dung lượng</th><th>Đường dẫn đầy đủ</th></tr></thead>
            <tbody id="bkpTbody"></tbody>
          </table>
        </div>
        <div class="action-row">
          <button class="btn btn-accent" id="btnRestoreSel">${ico("refresh", 15)} Phục hồi bản đã chọn</button>
          <button class="btn btn-blue" id="btnRestoreFile">${ico("upload", 15)} Phục hồi từ tệp khác...</button>
        </div>
      </div>
    </div>`
  );

  const loadList = async () => {
    const data = await api("GET", "/api/backups");
    document.getElementById("bkpFolder").value = data.folder;
    const kpiVals = document.querySelectorAll(".kpi-val");
    if (kpiVals[0]) kpiVals[0].textContent = String(data.files.length);
    if (kpiVals[1]) kpiVals[1].textContent = data.files[0]?.modified || "Chưa có";

    const tb = document.getElementById("bkpTbody");
    tb.innerHTML = data.files.length === 0
      ? `<tr><td colspan="4" style="text-align:center;color:var(--text-subtle);padding:20px">Chưa có bản sao lưu nào. Bấm "Sao lưu ngay" để tạo bản đầu tiên.</td></tr>`
      : data.files.map(f => `
          <tr data-path="${esc(f.path)}" class="${f.path === selectedPath ? "selected" : ""}">
            <td><b>${esc(f.name)}</b></td>
            <td class="tabular">${esc(f.modified)}</td>
            <td><span class="badge badge-blue tabular">${esc(f.sizeKb)} KB</span></td>
            <td style="font-size:12px;color:var(--text-subtle)">${esc(f.path)}</td>
          </tr>`).join("");
    tb.querySelectorAll("tr[data-path]").forEach(tr => {
      tr.onclick = () => {
        selectedPath = tr.dataset.path;
        tb.querySelectorAll("tr").forEach(x => x.classList.toggle("selected", x.dataset.path === selectedPath));
      };
    });
  };

  document.getElementById("btnBkpNow").onclick = async () => {
    try {
      const res = await api("POST", "/api/backup");
      showToast(res.message, "ok");
      await loadList();
    } catch (e) { showToast(e.message, "err"); }
  };

  document.getElementById("btnRestoreSel").onclick = async () => {
    if (!selectedPath) { showToast("Vui lòng chọn một bản sao lưu trong danh sách!", "err"); return; }
    if (!confirm("Xác nhận phục hồi dữ liệu từ bản sao lưu này?\n(Hệ thống sẽ tạo bản dự phòng trước khi ghi đè.)")) return;
    try {
      const res = await api("POST", "/api/restore", { path: selectedPath });
      await refreshLookups();
      invalidateGisCache();
      showToast(res.message, "ok");
      await loadList();
    } catch (e) { showToast(e.message, "err"); }
  };

  document.getElementById("btnRestoreFile").onclick = async () => {
    try {
      const picked = await api("POST", "/api/native/pick-backup");
      if (!picked.path) return;
      if (!confirm("Phục hồi CSDL từ tệp:\n" + picked.path + "?")) return;
      const res = await api("POST", "/api/restore", { path: picked.path });
      await refreshLookups();
      invalidateGisCache();
      showToast(res.message, "ok");
      await loadList();
    } catch (e) { showToast(e.message, "err"); }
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
      category: "ERD",
      title: "1. Cấu trúc 11 bảng – 54 cột – 11 khóa ngoại (SPEC v9) & Đăng nhập",
      content:
        "TÀI KHOẢN MẪU ĐĂNG NHẬP NHANH (KHÔNG CẦN MẬT KHẨU):\n" +
        "• Quản trị viên (LNV01): Nhập MaNV = NV01 (Nguyễn Văn An)\n" +
        "• Nhân viên tư vấn (LNV02): Nhập MaNV = NV02 (Trần Thị Bình)\n" +
        "• Khách hàng: Nhập MaKH = KH001, hoặc Gmail = jihoon.park@gmail.com, hoặc SĐT = 01012345001 (Park Ji-hoon)\n" +
        "• Khách vãng lai: Chọn nút 'Khách vãng lai' ngay trên màn hình đăng nhập.\n\n" +
        "11 BẢNG – 54 CỘT CHUẨN ERD (SPEC v9):\n" +
        "1. XaPhuong (3): MaXP PK, TenXP, ShapeXP (POLYGON)\n" +
        "2. LoaiDDDV (3): MaLoaiDDDV PK, TenLoaiDDDV, ThoiLuongThamQuan (phút)\n" +
        "3. DiemDenDichVu (8): MaDDDV PK, MaLoaiDDDV FK, MaXP FK, TenDDDV, GioMo, GioDong, ShapeDDDV (POINT), GiaVe (>=0)\n" +
        "4. LoaiDVDK (3): MaLoaiDVDK PK, TenLoaiDVDK, ChiPhi (>=0)\n" +
        "5. DVDiKem (5): MaDVDK PK, MaXP FK, MaLoaiDVDK FK, TenDVDK, ShapeDVDK (POINT)\n" +
        "6. LoaiNV (2): MaLoaiNV PK, TenLoaiNV\n" +
        "7. NhanVien (4): MaNV PK, MaLoaiNV FK, HoNV, TenNV\n" +
        "8. LoaiKH (2): MaLoaiKH PK, TenLoaiKH\n" +
        "9. KhachHang (9): MaKH PK, MaLoaiKH FK, HoKH, TenKH, NgaySinh, DiaChi, SDT, GioiTinh, Gmail\n" +
        "10. LichTrinh (7): MaLT PK, MaNV FK, MaKH FK, NgayBD, NgayKT, QuangDuong, ShapeLT (LINESTRING)\n" +
        "11. ChiTietLichTrinh (8): MaDDDV PK FK, MaLT PK FK, ThuTu, NgayThamQuan, GioDen, SoLuongVeDDDV, MaDVDK NULL FK, SoLuongDVDK NULL\n" +
        "-> KHÔNG lưu TrangThai, GhiChu hay các cột suy diễn (ThanhTienVe, ThanhTienDVDK, TongThanhTien, GioDi) trong bảng ChiTietLichTrinh.\n\n" +
        "11 KHÓA NGOẠI CHUẨN ERD:\n" +
        "R1_LoaiKH_KhachHang, R2_LoaiNV_NhanVien, R3_XaPhuong_DDDV, R4_LoaiDDDV_DDDV, R5_XaPhuong_DVDK, R6_LoaiDVDK_DVDK, R7_NhanVien_LichTrinh, R8_KhachHang_LichTrinh, R9_LichTrinh_ChiTiet, R10_DDDV_ChiTiet, R11_DVDiKem_ChiTiet."
    },
    {
      id: 101,
      category: "RBTV",
      title: "2. 15 Ràng buộc toàn vẹn phi khóa (R1 – R15)",
      content:
        "DANH SÁCH 15 RBTV PHI KHÓA (R1–R15):\n" +
        "• R1 (LichTrinh): NgayKT >= NgayBD.\n" +
        "• R2 (LichTrinh): QuangDuong >= 0; khi ShapeLT khác rỗng thì QuangDuong > 0.\n" +
        "• R3 (DiemDenDichVu): GioDong > GioMo.\n" +
        "• R4 (LoaiDVDK): ChiPhi >= 0.\n" +
        "• R5 (KhachHang): GioiTinh thuộc {'Nam', 'Nữ', 'Khác'}.\n" +
        "• R6 (KhachHang): NgaySinh < Date().\n" +
        "• R7 (KhachHang): SDT duy nhất, Gmail duy nhất và phải chứa '@'.\n" +
        "• R8 (LoaiDDDV): ThoiLuongThamQuan > 0.\n" +
        "• R9 (DiemDenDichVu, DVDiKem): ShapeDDDV / ShapeDVDK đúng WKT POINT(KinhDo ViDo), 11.5 <= ViDo <= 12.6, 108.8 <= KinhDo <= 109.6.\n" +
        "• R10 (XaPhuong): ShapeXP là WKT POLYGON >= 4 đỉnh.\n" +
        "• R11 (ChiTietLichTrinh): ThuTu IS NULL OR ThuTu > 0.\n" +
        "• R12 (ChiTietLichTrinh): NgayThamQuan thuộc [NgayBD, NgayKT]; GioDen thuộc [GioMo, GioDong]; SoLuongVeDDDV IS NULL OR SoLuongVeDDDV > 0.\n" +
        "• R13 (ChiTietLichTrinh): (MaLT, ThuTu) duy nhất khi ThuTu khác rỗng.\n" +
        "• R14 (DiemDenDichVu): GiaVe >= 0.\n" +
        "• R15 (ChiTietLichTrinh): Khi đặt dịch vụ đi kèm (MaDVDK <> NULL) thì SoLuongDVDK > 0."
    },
    {
      id: 102,
      category: "QUERY",
      title: "3. Thuộc tính suy diễn tính trong Query & 6 chỉ tiêu TK01–TK06",
      content:
        "NGUYÊN TẮC THUỘC TÍNH SUY DIỄN (CHỈ TÍNH TRONG QUERY, KHÔNG LƯU TRONG BẢNG):\n" +
        "• qryDiemDenChiTiet: TenLoaiDDDV, TenXP, ThoiLuongThamQuan, ViDo, KinhDo, SoGioMoCua.\n" +
        "• qryDVDiKemChiTiet: TenLoaiDVDK, ChiPhi, TenXP, ViDo, KinhDo.\n" +
        "• qryKhachHangChiTiet: HoTen, Tuoi (từ NgaySinh), TenLoaiKH, SoLichTrinh.\n" +
        "• qryNhanVienChiTiet: HoTen, TenLoaiNV, VaiTro ('Quản trị viên' / 'Nhân viên'), SoLichTrinh.\n" +
        "• qryChiTietLichTrinhFull: GioDi, ThanhTienVe = SoLuongVeDDDV * GiaVe, TenDVDK, DonGiaDVDK, ThanhTienDVDK = SoLuongDVDK * ChiPhi, TongThanhTien = ThanhTienVe + ThanhTienDVDK, TrangThai (tính động: 'Chờ tối ưu' / 'Đã tham quan' / 'Chưa đi'), GhiChu (chuỗi tóm tắt vé & DV đi kèm).\n" +
        "• qryLichTrinhTongHop: HoTenKH, HoTenNV, SoNgay, SoDiemDen, TongTienVe, TongTienDVDK, TongChiPhi = TongTienVe + TongTienDVDK, TongThoiGianThamQuan.\n" +
        "• qryGoiYDVDK: Gợi ý DVDiKem cùng Xã/Phường kèm ChiPhi tham khảo & KhoangCachKm (Haversine).\n" +
        "• qryXaPhuongThongKe: SoDDDV, SoDVDK, TamViDo, TamKinhDo.\n\n" +
        "6 CHỈ TIÊU THỐNG KÊ (TK01–TK06):\n" +
        "• TK01: Điểm đến theo Loại & Xã/Phường (Số điểm, Giá vé TB).\n" +
        "• TK02: Đối tác DV đi kèm theo Loại DV & Xã/Phường (Số đối tác, Chi phí TB).\n" +
        "• TK03: Lịch trình theo Nhân viên / tháng-năm NgayBD (Số LT, Tổng quãng đường).\n" +
        "• TK04: Tần suất ghé thăm Điểm đến & Tổng vé dự kiến (TongVeDuKien = Sum(SoLuongVeDDDV)).\n" +
        "• TK05: Khách hàng theo Hạng thành viên & Giới tính.\n" +
        "• TK06: Doanh thu dự kiến Vé tham quan (DoanhThuVe) & DV đi kèm (DoanhThuDVDK) theo Loại điểm đến."
    },
    {
      id: 103,
      category: "WORKFLOW",
      title: "4. Lập & Tối ưu lộ trình, Đặt DV đi kèm & Xử lý sự cố (SPEC v9)",
      content:
        "QUY TRÌNH LẬP & TỐI ƯU LỊCH TRÌNH (BẢN NHÁP AN TOÀN):\n" +
        "• Bấm '+ Thêm LT' để tạo bản nháp mới (ẩn MaLT với Khách hàng cho đến khi Lưu).\n" +
        "• Bấm '2. Tối ưu lịch trình' (Nearest-Neighbor + 2-opt trên đồ thị NhaTrangRoadGraph) xem trước ThuTu, NgayThamQuan, GioDen, GioDi, QuangDuong, ShapeLT.\n" +
        "• Điều chỉnh số lượng vé (SoLuongVeDDDV) và kiểm tra ngay ThanhTienVe / TongThanhTien.\n" +
        "• CHỈ KHI bấm 'Lưu lịch trình' mới ghi dữ liệu chính thức vào CSDL.\n\n" +
        "GỢI Ý & ĐẶT DỊCH VỤ ĐI KÈM (book-service):\n" +
        "• Đọc từ qryGoiYDVDK để xem các đối tác DVDiKem cùng Xã/Phường kèm ChiPhi & KhoangCachKm.\n" +
        "• Chọn Đặt DV đi kèm để lưu MaDVDK + SoLuongDVDK (> 0) cho chặng trong ChiTietLichTrinh và tự tính ThanhTienDVDK.\n\n" +
        "XỬ LÝ SỰ CỐ & PHIẾU IN DỰ TOÁN:\n" +
        "• Khi có sự cố tại một chặng: chọn Đổi sang điểm thay thế (hoán đổi trực tiếp MaDDDV trong ChiTietLichTrinh) hoặc Hủy/Bỏ chặng khỏi lịch trình, rồi tái tối ưu lộ trình.\n" +
        "• In báo cáo: 'Phiếu lịch trình chi tiết' và 'Phiếu dự toán chi phí vé & dịch vụ đi kèm'."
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
      sub: "11 bảng – 54 cột – 11 khóa ngoại – 15 RBTV R1–R15 – Thuộc tính suy diễn trong Query – Real GIS Workbench"
    },
    `<div class="dash-container">
      <!-- Quick Sample Credentials Banner -->
      <div class="card" style="margin-bottom:14px;border-left:4px solid var(--azure-600)">
        <div class="card-title">
          <span class="card-title-left">${ico("shield", 16)} Bảng định danh đăng nhập mẫu (Không cần mật khẩu)</span>
          <span class="badge badge-teal">11 bảng ERD • SPEC v9</span>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>Vai trò</th><th>Mã / Định danh đăng nhập</th><th>Họ và tên</th><th>Phân quyền</th></tr></thead>
            <tbody>
              <tr><td><span class="badge badge-orange">Quản trị viên</span></td><td><b>NV01</b></td><td>Nguyễn Văn An</td><td>Loại NV: <b>LNV01</b> — Toàn quyền quản trị, 7 danh mục, GIS 5 chế độ, sao lưu</td></tr>
              <tr><td><span class="badge badge-blue">Nhân viên tư vấn</span></td><td><b>NV02</b></td><td>Trần Thị Bình</td><td>Loại NV: <b>LNV02</b> — Điểm đến, Khách hàng, Lịch trình, Thống kê TK01–TK06, GIS</td></tr>
              <tr><td><span class="badge badge-teal">Khách hàng</span></td><td><b>KH001</b> • <b>jihoon.park@gmail.com</b> • <b>01012345001</b></td><td>Park Ji-hoon</td><td>Lịch trình cá nhân, đổi hạng thành viên, tra cứu ĐĐDV &amp; bản đồ cá nhân</td></tr>
              <tr><td><span class="badge badge-gray">Khách vãng lai</span></td><td><i>Bấm nút "Khách vãng lai"</i></td><td>Khách tham quan</td><td>Tra cứu điểm đến, xem bản đồ tổng quan GIS, tự đăng ký hồ sơ KH mới</td></tr>
            </tbody>
          </table>
        </div>
      </div>

      <div class="tab-bar" id="helpTabs">
        <button type="button" class="tab-btn active" data-htab="all">Tất cả chủ đề (${topics.length})</button>
        <button type="button" class="tab-btn" data-htab="erd">11 bảng – 11 FK &amp; 15 RBTV</button>
        <button type="button" class="tab-btn" data-htab="workflow">Query, Thống kê &amp; Nghiệp vụ</button>
        <button type="button" class="tab-btn" data-htab="gis">Real GIS Workbench</button>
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
      <button class="btn btn-primary" id="prGoBtn">${ico("printer", 15)} Xem &amp; In phiếu</button>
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
              <td>${r.MaDVDK ? `${esc(r.TenDVDK || r.MaDVDK)} ×${esc(r.SoLuongDVDK)}` : "—"}</td>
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
              <td>${s.MaDVDK ? `${esc(s.TenDVDK || s.MaDVDK)} (${esc(s.SoLuongDVDK)} × ${fmtMoney(s.DonGiaDVDK)})` : "—"}</td>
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
    html = hdr("BÁO CÁO THỐNG KÊ TỔNG HỢP DOKKAEBI TRAVEL") + `
      <div style="font-size:14px;font-weight:700;color:#0B2545;margin-bottom:8px">${esc(st.title)}</div>
      <table class="data-table" style="border:1px solid #CBD5E1">
        <thead><tr>${st.columns.map(c => `<th>${esc(c)}</th>`).join("")}</tr></thead>
        <tbody>${st.rows.map(r => `<tr>${st.columns.map(c => `<td>${esc(r[c] ?? "")}</td>`).join("")}</tr>`).join("")}</tbody>
      </table>`;
  }

  showModal({
    title: "Xem trước & In báo cáo (A4)",
    large: true,
    bodyHtml: `<div id="reportPreviewContent">${html}</div>`,
    footHtml: `
      <button class="btn btn-primary" id="btnDoPrint">${ico("printer", 15)} In / Xuất PDF</button>
      <button class="btn btn-outline" onclick="closeModal()">Đóng</button>`
  });
  document.getElementById("btnDoPrint").onclick = () => {
    document.getElementById("printArea").innerHTML = document.getElementById("reportPreviewContent").innerHTML;
    window.print();
  };
}
