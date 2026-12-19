/* ============================================================================
   DOKKAEBI TRAVEL — MOBILE-FIRST PWA CHROME, LIST<->DETAIL & CARD TABLES
   Active smoothly on <= 820px; zero impact on Desktop WebView2 (> 820px).
   ============================================================================ */
(function () {
  const MOBILE_MQ = "(max-width: 820px)";
  const isMobile = () => window.matchMedia && window.matchMedia(MOBILE_MQ).matches;

  const SHORT_TITLES = {
    dashboard: "Bàn làm việc",
    map: "Bản đồ GIS",
    destinations: "Điểm đến",
    lookup: "Tra cứu ĐĐDV",
    customers: "Khách hàng",
    itineraries: "Lịch trình",
    catalog: "Danh mục",
    accounts: "Tài khoản",
    backup: "Sao lưu CSDL",
    stats: "Thống kê",
    help: "Hướng dẫn"
  };

  function getShortTitle(fullTitle) {
    if (state.view === "catalog" && state.viewArg) {
      const catNames = {
        LoaiDDDV: "Loại điểm đến",
        XaPhuong: "11 Xã/Phường",
        DVDiKem: "Dịch vụ đi kèm",
        LoaiDVDK: "Loại DV đi kèm",
        NhanVien: "Nhân viên",
        LoaiNV: "Loại nhân viên",
        LoaiKH: "Hạng thành viên"
      };
      return catNames[state.viewArg] || "Danh mục";
    }
    return SHORT_TITLES[state.view] || fullTitle || "Dokkaebi GIS";
  }

  // --------------------------------------------------------------------------
  // Automatic Table -> Card data-label Injection (MutationObserver)
  // --------------------------------------------------------------------------
  let labelRaf = 0;
  function injectTableDataLabels() {
    const tables = document.querySelectorAll(".table-wrap table.data-table, .tbl-wrap table.data-table, table.data-table");
    tables.forEach((tbl) => {
      const ths = [...tbl.querySelectorAll("thead th")];
      if (!ths.length) return;
      const headers = ths.map((th) => th.textContent.replace(/\s+/g, " ").trim());
      tbl.querySelectorAll("tbody tr").forEach((tr) => {
        const tds = [...tr.children].filter((el) => el.tagName === "TD");
        if (tds.length === 1 && tds[0].hasAttribute("colspan")) {
          tds[0].classList.add("mob-td-empty");
          tds[0].removeAttribute("data-label");
          return;
        }
        tds.forEach((td, idx) => {
          const lbl = headers[idx] || "";
          if (lbl) td.setAttribute("data-label", lbl);
          const hasOnlyBtns = td.querySelector("button") && !td.textContent.replace(/Sửa|Xóa|Đặt DV|Đổi hạng|Mở|✕/g, "").trim();
          if (hasOnlyBtns || lbl === "Thao tác") {
            td.classList.add("mob-td-actions");
          }
        });
      });
    });
  }

  function scheduleLabelInjection() {
    if (labelRaf) cancelAnimationFrame(labelRaf);
    labelRaf = requestAnimationFrame(() => {
      labelRaf = 0;
      injectTableDataLabels();
    });
  }

  function ensureTableObserver() {
    if (window.__mobTableObserver) return;
    const isTableMutation = (mutations) => {
      for (const m of mutations) {
        const t = m.target;
        if (t && t.nodeType === 1 && (t.tagName === "TABLE" || t.tagName === "TBODY" || t.tagName === "THEAD" || t.tagName === "TR" || t.closest?.("table.data-table"))) return true;
        for (const n of m.addedNodes || []) {
          if (n.nodeType === 1 && (n.tagName === "TABLE" || n.tagName === "TR" || n.querySelector?.("table.data-table"))) return true;
        }
      }
      return false;
    };
    const obs = new MutationObserver((muts) => {
      if (isTableMutation(muts)) scheduleLabelInjection();
    });
    const root = document.getElementById("root");
    const modalRoot = document.getElementById("modalRoot");
    if (root) obs.observe(root, { childList: true, subtree: true });
    if (modalRoot) obs.observe(modalRoot, { childList: true, subtree: true });
    window.__mobTableObserver = obs;
  }

  // --------------------------------------------------------------------------
  // Mobile List <-> Detail Flow (.mob-show-detail on #appMain)
  // --------------------------------------------------------------------------
  function setMobileDetailMode(show) {
    const appMain = document.getElementById("appMain");
    if (!appMain) return;
    appMain.classList.toggle("mob-show-detail", Boolean(show));
    const btnBack = document.getElementById("mobBtnBack");
    if (btnBack) btnBack.classList.toggle("hidden", !show);
    const scroller = document.getElementById("mainScroll");
    if (scroller && isMobile()) scroller.scrollTop = 0;
  }
  window.setMobileDetailMode = setMobileDetailMode;

  function wireSplitListDetail() {
    const main = document.getElementById("mainScroll");
    if (!main) return;
    const splitEl = main.querySelector(".split-2, .split-itinerary, .split-2col");
    if (!splitEl) {
      setMobileDetailMode(false);
      return;
    }

    const panels = [...splitEl.children].filter((el) => el.nodeType === 1);
    if (panels.length < 2) {
      setMobileDetailMode(false);
      return;
    }

    const listPanel = panels[0];
    const detailPanel = panels[1];
    listPanel.classList.add("mob-list-panel");
    detailPanel.classList.add("mob-detail-panel");

    if (!detailPanel.querySelector(".mob-detail-back-bar")) {
      const bar = document.createElement("div");
      bar.className = "mob-detail-back-bar";
      bar.innerHTML = `
        <button type="button" class="btn btn-outline btn-sm mob-detail-back-btn">
          ${ico("chevronLeft", 15)} Quay lại danh sách
        </button>
        <span class="mob-detail-back-hint">Chi tiết bản ghi</span>`;
      bar.querySelector("button").onclick = () => setMobileDetailMode(false);
      detailPanel.prepend(bar);
    }

    // Delegate taps on list rows -> open detail panel on mobile
    if (!listPanel.dataset.mobWired) {
      listPanel.dataset.mobWired = "1";
      listPanel.addEventListener("click", (ev) => {
        if (!isMobile()) return;
        const row = ev.target.closest("tbody tr[data-id], tbody tr[data-lt]");
        if (row) {
          // Wait one tick so view's own row click handler fills the form first
          setTimeout(() => setMobileDetailMode(true), 20);
          return;
        }
        const addBtn = ev.target.closest("#ddThem, #khThem, #ltThem, #catThem, #nvThem");
        if (addBtn) {
          setTimeout(() => setMobileDetailMode(true), 20);
        }
      });
    }

    // If navigated explicitly with an ID / NEW: / RESTORE_DRAFT, start in detail view
    const hasExplicitTarget =
      (state.view === "destinations" && Boolean(state.viewArg)) ||
      (state.view === "lookup" && Boolean(state.viewArg)) ||
      (state.view === "itineraries" && Boolean(state.viewArg));
    setMobileDetailMode(hasExplicitTarget && isMobile());
  }

  // --------------------------------------------------------------------------
  // Mobile Slide-Up More / Account Drawer Sheet (#mobMoreSheet)
  // --------------------------------------------------------------------------
  function closeMobSheet() {
    document.getElementById("mobMoreSheet")?.classList.remove("open");
    document.getElementById("mobSheetBackdrop")?.classList.remove("open");
  }
  window.closeMobSheet = closeMobSheet;

  function openMobSheet() {
    document.getElementById("mobMoreSheet")?.classList.add("open");
    document.getElementById("mobSheetBackdrop")?.classList.add("open");
  }
  window.openMobSheet = openMobSheet;

  function buildSheetMarkup(s) {
    const item = (icon, label, actionJs, badge = "") => `
      <button type="button" class="mob-sheet-item" onclick="closeMobSheet();${actionJs}">
        <span class="mob-sheet-ico">${ico(icon, 18)}</span>
        <span class="mob-sheet-lbl">${esc(label)}</span>
        ${badge ? `<span class="badge badge-blue">${esc(badge)}</span>` : ""}
      </button>`;

    if (s.isAdmin || s.isNV) {
      return `
        <div class="mob-sheet-section">Nghiệp vụ &amp; Phân tích</div>
        <div class="mob-sheet-grid">
          ${item("users", "Khách hàng", "navigate('customers')")}
          ${item("search", "Tra cứu ĐĐDV", "navigate('lookup')")}
          ${item("chart", "Báo cáo Thống kê", "navigate('stats')")}
          ${item("help", "Hướng dẫn sử dụng", "navigate('help')")}
          ${item("key", "Đổi mật khẩu", "openChangePasswordModal()")}
        </div>
        ${s.isAdmin ? `
          <div class="mob-sheet-section">Danh mục nền tảng</div>
          <div class="mob-sheet-grid">
            ${item("tag", "Loại điểm đến", "navigate('catalog','LoaiDDDV')")}
            ${item("polygon", "11 Xã / Phường", "navigate('catalog','XaPhuong')")}
            ${item("briefcase", "Dịch vụ đi kèm", "navigate('catalog','DVDiKem')")}
            ${item("layers", "Loại DV đi kèm", "navigate('catalog','LoaiDVDK')")}
            ${item("user", "Nhân viên", "navigate('catalog','NhanVien')")}
            ${item("award", "Loại nhân viên", "navigate('catalog','LoaiNV')")}
            ${item("wallet", "Hạng thành viên", "navigate('catalog','LoaiKH')")}
            ${item("shield", "Tài khoản & QTV", "navigate('accounts')")}
            ${item("database", "Sao lưu & Phục hồi", "navigate('backup')")}
          </div>` : ""}
        <div class="mob-sheet-footer">
          <button type="button" class="btn btn-red btn-block" onclick="closeMobSheet();doLogout()">
            ${ico("logout", 16)} Đăng xuất
          </button>
        </div>`;
    }

    if (s.isKH) {
      return `
        <div class="mob-sheet-section">Tài khoản Khách hàng</div>
        <div class="mob-sheet-grid">
          ${item("user", "Hồ sơ cá nhân", "navigate('customers')")}
          ${item("award", "Nâng hạng thành viên", "openExtendMembershipModal(state.session.maKH)")}
          ${item("compass", "Bản đồ điểm đến của tôi", "navigate('map','KH:' + state.session.maKH)")}
          ${item("key", "Đổi mật khẩu", "openChangePasswordModal()")}
          ${item("help", "Hướng dẫn sử dụng", "navigate('help')")}
        </div>
        <div class="mob-sheet-footer">
          <button type="button" class="btn btn-red btn-block" onclick="closeMobSheet();doLogout()">
            ${ico("logout", 16)} Đăng xuất
          </button>
        </div>`;
    }

    return `
      <div class="mob-sheet-section">Khám phá Nha Trang</div>
      <div class="mob-sheet-grid">
        ${item("search", "Tra cứu điểm đến", "navigate('lookup')")}
        ${item("map", "Bản đồ GIS Nha Trang", "navigate('map','DD_ALL')")}
        ${item("plus", "Đăng ký thành viên", "openRegisterModal()")}
        ${item("help", "Hướng dẫn sử dụng", "navigate('help')")}
      </div>
      <div class="mob-sheet-footer">
        <button type="button" class="btn btn-teal btn-block" onclick="closeMobSheet();doLogout()">
          ${ico("login", 16)} Đăng nhập hệ thống
        </button>
      </div>`;
  }

  function getBottomTabs(s) {
    if (s.isAdmin || s.isNV) {
      return [
        { id: "dashboard", label: "Trang chủ", icon: "home", onclick: "navigate('dashboard')", match: () => state.view === "dashboard" },
        { id: "map", label: "Bản đồ", icon: "map", onclick: "navigate('map','DD_ALL')", match: () => state.view === "map" },
        { id: "destinations", label: "Điểm đến", icon: "pin", onclick: "navigate('destinations')", match: () => state.view === "destinations" },
        { id: "itineraries", label: "Lịch trình", icon: "route", onclick: "navigate('itineraries')", match: () => state.view === "itineraries" },
        { id: "__more", label: "Thêm", icon: "menu", onclick: "openMobSheet()", match: () => ["customers", "lookup", "catalog", "accounts", "backup", "stats", "help"].includes(state.view) }
      ];
    }
    if (s.isKH) {
      return [
        { id: "dashboard", label: "Trang chủ", icon: "home", onclick: "navigate('dashboard')", match: () => state.view === "dashboard" },
        { id: "map", label: "Bản đồ", icon: "map", onclick: "navigate('map','KH:' + state.session.maKH)", match: () => state.view === "map" },
        { id: "lookup", label: "Điểm đến", icon: "search", onclick: "navigate('lookup')", match: () => state.view === "lookup" },
        { id: "itineraries", label: "Lịch trình", icon: "route", onclick: "navigate('itineraries')", match: () => state.view === "itineraries" },
        { id: "__account", label: "Tài khoản", icon: "user", onclick: "openMobSheet()", match: () => ["customers", "help"].includes(state.view) }
      ];
    }
    return [
      { id: "lookup", label: "Khám phá", icon: "search", onclick: "navigate('lookup')", match: () => state.view === "lookup" || state.view === "dashboard" },
      { id: "map", label: "Bản đồ", icon: "map", onclick: "navigate('map','DD_ALL')", match: () => state.view === "map" },
      { id: "help", label: "Hướng dẫn", icon: "help", onclick: "navigate('help')", match: () => state.view === "help" },
      { id: "__login", label: "Đăng nhập", icon: "login", onclick: "doLogout()", match: () => false }
    ];
  }

  function removeMobileChrome() {
    document.getElementById("mobTopBar")?.remove();
    document.getElementById("mobBottomNav")?.remove();
    document.getElementById("mobMoreSheet")?.remove();
    document.getElementById("mobSheetBackdrop")?.remove();
    document.body.classList.remove("mob-has-chrome");
  }

  window.syncMobileLogin = function syncMobileLogin() {
    removeMobileChrome();
    ensureTableObserver();
    scheduleLabelInjection();
  };

  window.syncMobileShell = function syncMobileShell({ title = "", fullBleed = false } = {}) {
    const s = state.session || {};
    const appMain = document.getElementById("appMain");
    if (!appMain) return;

    document.body.classList.add("mob-has-chrome");
    document.body.classList.toggle("mob-full-bleed", Boolean(fullBleed));

    // 1. Sticky Mobile Top Bar (#mobTopBar) inside #appMain before #mainScroll
    let topBar = document.getElementById("mobTopBar");
    if (!topBar) {
      topBar = document.createElement("header");
      topBar.id = "mobTopBar";
      topBar.className = "mob-topbar";
      appMain.prepend(topBar);
    }
    const shortTitle = getShortTitle(title);
    topBar.innerHTML = `
      <div class="mob-topbar-left">
        <button type="button" class="mob-icon-btn" id="mobBtnMenu" aria-label="Mở menu điều hướng">
          ${ico("menu", 20)}
        </button>
        <button type="button" class="mob-back-pill hidden" id="mobBtnBack">
          ${ico("chevronLeft", 15)} <span>Danh sách</span>
        </button>
      </div>
      <div class="mob-topbar-title" id="mobTopTitle">${esc(shortTitle)}</div>
      <div class="mob-topbar-right">
        <span class="role-pill ${rolePillClass(s)} mob-role-pill">${esc(s.role || "Khách")}</span>
      </div>`;

    document.getElementById("mobBtnMenu").onclick = openMobSheet;
    document.getElementById("mobBtnBack").onclick = () => setMobileDetailMode(false);

    // 2. Fixed Bottom Tab Bar (#mobBottomNav)
    let nav = document.getElementById("mobBottomNav");
    if (!nav) {
      nav = document.createElement("nav");
      nav.id = "mobBottomNav";
      nav.className = "mob-bottom-nav";
      nav.setAttribute("aria-label", "Điều hướng di động");
      document.body.appendChild(nav);
    }
    const tabs = getBottomTabs(s);
    nav.innerHTML = tabs.map((t) => {
      const act = t.match ? t.match() : false;
      return `<button type="button" class="mob-nav-tab ${act ? "active" : ""}" onclick="${t.onclick}">
        ${ico(t.icon, 20)}
        <span>${esc(t.label)}</span>
      </button>`;
    }).join("");

    // 3. Slide-Up Drawer Sheet (#mobMoreSheet) + Backdrop
    let bd = document.getElementById("mobSheetBackdrop");
    if (!bd) {
      bd = document.createElement("div");
      bd.id = "mobSheetBackdrop";
      bd.className = "mob-sheet-backdrop";
      bd.onclick = closeMobSheet;
      document.body.appendChild(bd);
    }
    let sheet = document.getElementById("mobMoreSheet");
    if (!sheet) {
      sheet = document.createElement("aside");
      sheet.id = "mobMoreSheet";
      sheet.className = "mob-more-sheet";
      sheet.setAttribute("role", "dialog");
      sheet.setAttribute("aria-label", "Menu mở rộng");
      document.body.appendChild(sheet);
    }
    sheet.innerHTML = `
      <div class="mob-sheet-handle"></div>
      <div class="mob-sheet-head">
        <div style="display:flex;align-items:center;gap:10px;min-width:0">
          <div class="user-avatar">${esc(getInitials(s.hoTen || s.maNV || s.maKH || "G"))}</div>
          <div style="min-width:0">
            <div style="font-weight:800;color:var(--navy-900);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(s.hoTen || "Khách tham quan")}</div>
            <div style="font-size:11.5px;color:var(--text-subtle)">${esc(s.maNV || s.maKH || s.username || "guest")} • ${esc(s.role || "")}</div>
          </div>
        </div>
        <button type="button" class="btn btn-outline btn-xs" onclick="closeMobSheet()">${ico("x", 14)}</button>
      </div>
      <div class="mob-sheet-body">${buildSheetMarkup(s)}</div>`;

    ensureTableObserver();
    wireSplitListDetail();
    scheduleLabelInjection();
  };

  window.addEventListener("resize", () => {
    if (!isMobile()) closeMobSheet();
  });
})();
