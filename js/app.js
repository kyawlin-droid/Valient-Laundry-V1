/* Valient Laundry Smart Dispatch & Priority Logistics - Frontend Application */
(function () {
  "use strict";

  const A = window.VApi;
  const esc = A.escapeHtml;
  const root = document.getElementById("app");

  const JABABEKA_OUTLET = { lat: -6.2885, lng: 107.1485, name: "Valient Laundry Jababeka Outlet" };
  const ZONES = ["Jababeka I", "Jababeka II", "Jababeka III"];
  const STATUSES = [
    "Awaiting pickup",
    "Awaiting drop-off",
    "On the way to pickup",
    "Picked up",
    "At branch",
    "Processing",
    "Ready for delivery",
    "On the way to customer",
    "Delivered",
    "Cancelled",
  ];

  const state = {
    user: null,
    authView: "login", // login | register
    adminTab: "dashboard", // dashboard | orders | assign | couriers | monitoring
    courierTab: "queue",   // queue | history
    selectedTask: null,
    flash: null,           // { type: 'success'|'danger'|'warning'|'info', text: string }
    orderFilters: { search: "", status: "", priority: "", zone: "" },
    activeMap: null,
    pickerMap: null,
  };

  function setFlash(type, text) {
    state.flash = { type, text };
  }

  function destroyMaps() {
    if (state.activeMap) {
      try { state.activeMap.remove(); } catch (e) {}
      state.activeMap = null;
    }
    if (state.pickerMap) {
      try { state.pickerMap.remove(); } catch (e) {}
      state.pickerMap = null;
    }
  }

  function priorityBadge(priority) {
    if (priority === "Express") {
      return '<span class="badge badge-express rounded-pill px-2 py-1"><i class="bi bi-lightning-charge-fill me-1"></i>Express</span>';
    }
    return '<span class="badge badge-regular rounded-pill px-2 py-1">Regular</span>';
  }

  function statusBadge(status) {
    const isDone = status === "Delivered" || status === "Completed";
    return `<span class="badge ${isDone ? "badge-done" : "badge-status"} rounded-pill px-2 py-1">${esc(status)}</span>`;
  }

  function renderFlash() {
    if (!state.flash) return "";
    const { type, text } = state.flash;
    state.flash = null;
    const icon = type === "success" ? "check-circle-fill" : type === "danger" ? "exclamation-triangle-fill" : "info-circle-fill";
    return `
      <div class="alert alert-${esc(type)} alert-dismissible fade show d-flex align-items-center border-0 shadow-sm mb-3" role="alert">
        <i class="bi bi-${icon} me-2 fs-5"></i>
        <div>${esc(text)}</div>
        <button type="button" class="btn-close" data-bs-dismiss="alert" aria-label="Close"></button>
      </div>
    `;
  }

  function showModal(title, bodyHtml, footerHtml = "", size = "modal-lg") {
    let modalEl = document.getElementById("vlModal");
    if (!modalEl) {
      modalEl = document.createElement("div");
      modalEl.id = "vlModal";
      modalEl.className = "modal fade";
      modalEl.tabIndex = -1;
      document.body.appendChild(modalEl);
    }
    modalEl.innerHTML = `
      <div class="modal-dialog ${size} modal-dialog-centered modal-dialog-scrollable">
        <div class="modal-content">
          <div class="modal-header">
            <h5 class="modal-title fw-bold">${esc(title)}</h5>
            <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
          </div>
          <div class="modal-body">${bodyHtml}</div>
          ${footerHtml ? `<div class="modal-footer">${footerHtml}</div>` : ""}
        </div>
      </div>
    `;
    const instance = bootstrap.Modal.getOrCreateInstance(modalEl);
    instance.show();
    return { modalEl, instance };
  }

  function openPhotoModal(photoPath, title = "Proof of Delivery") {
    showModal(
      title,
      `<div class="text-center"><img src="${esc(photoPath)}" alt="Proof Photo" class="img-fluid rounded-3" style="max-height:70vh;" /></div>`,
      `<button type="button" class="btn btn-vl-outline" data-bs-dismiss="modal">Close</button>`,
      "modal-md"
    );
  }

  /* ------------------------------------------------------------------ Boot */

  async function boot() {
    root.innerHTML = `
      <div class="d-flex justify-content-center align-items-center vh-100">
        <div class="text-center">
          <div class="spinner-border text-success mb-3" role="status"></div>
          <div class="text-secondary">Loading Valient Laundry Dispatch...</div>
        </div>
      </div>
    `;
    try {
      const res = await A.me();
      state.user = res.data;
    } catch (e) {
      state.user = null;
    }
    render();
  }

  function render() {
    destroyMaps();
    if (!state.user) {
      if (state.authView === "register") {
        renderRegister();
      } else {
        renderLogin();
      }
      return;
    }
    if (state.user.role === "Admin") {
      renderAdminShell();
    } else {
      renderCourierShell();
    }
  }

  /* ----------------------------------------------------------------- Login */

  function renderLogin() {
    root.innerHTML = `
      <div class="vl-login-wrap">
        <div class="container" style="max-width: 960px;">
          <div class="row g-4 align-items-stretch">
            <div class="col-lg-6">
              <div class="vl-login-hero h-100 p-4 p-md-5 d-flex flex-column justify-content-between">
                <div>
                  <div class="d-flex align-items-center gap-3 mb-4">
                    <img src="assets/valient-logo.jpeg" alt="Valient Laundry" class="vl-brand-logo" style="width:52px;height:52px;" />
                    <div>
                      <div class="font-display fs-3 fw-bold text-white lh-1">VALIENT LAUNDRY</div>
                      <small class="text-info">Jababeka Branch • Cikarang</small>
                    </div>
                  </div>
                  <h1 class="font-display display-5 fw-bold text-white mb-3">
                    Smart Dispatch &amp; Priority Logistics
                  </h1>
                  <p class="text-secondary mb-4">
                    Centralized order intake, Express priority routing, courier task assignment, GIS delivery mapping, and real-time proof of delivery.
                  </p>
                </div>
                <div class="d-flex flex-wrap gap-2">
                  <span class="badge badge-express px-3 py-2 rounded-pill"><i class="bi bi-lightning-charge-fill me-1"></i>Express 4h SLA</span>
                  <span class="badge badge-regular px-3 py-2 rounded-pill"><i class="bi bi-geo-alt-fill me-1"></i>Jababeka I–III GIS</span>
                  <span class="badge badge-done px-3 py-2 rounded-pill"><i class="bi bi-camera-fill me-1"></i>Photo Proof</span>
                </div>
              </div>
            </div>
            <div class="col-lg-6">
              <div class="vl-card h-100 p-4 p-md-5 d-flex flex-column justify-content-center">
                <h2 class="fw-bold mb-1">Staff Sign In</h2>
                <p class="text-secondary small mb-4">Enter your Admin or Courier credentials to continue.</p>
                <div id="loginError"></div>
                <form id="loginForm" novalidate>
                  <div class="mb-3">
                    <label class="form-label" for="loginEmail">Email Address</label>
                    <input type="email" id="loginEmail" class="form-control form-control-lg" placeholder="name@valientlaundry.local" required autocomplete="username" />
                  </div>
                  <div class="mb-4">
                    <label class="form-label" for="loginPass">Password</label>
                    <div class="input-group">
                      <input type="password" id="loginPass" class="form-control form-control-lg" placeholder="Enter your password" required autocomplete="current-password" />
                      <button class="btn btn-vl-outline" type="button" id="togglePwBtn" title="Show/Hide Password">
                        <i class="bi bi-eye"></i>
                      </button>
                    </div>
                  </div>
                  <button type="submit" id="loginSubmitBtn" class="btn btn-vl-green btn-lg w-100 mb-3">
                    <i class="bi bi-box-arrow-in-right me-2"></i>Sign In
                  </button>
                </form>
                <div class="text-center pt-2 border-top border-secondary border-opacity-25">
                  <span class="text-secondary small">New courier joining Valient Laundry?</span>
                  <button type="button" class="btn btn-link text-success fw-semibold p-0 ms-1 text-decoration-none" id="goToSignUpBtn">
                    Sign Up as Courier
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;

    const pwInput = document.getElementById("loginPass");
    const toggleBtn = document.getElementById("togglePwBtn");
    toggleBtn.addEventListener("click", () => {
      const show = pwInput.type === "password";
      pwInput.type = show ? "text" : "password";
      toggleBtn.innerHTML = show ? '<i class="bi bi-eye-slash"></i>' : '<i class="bi bi-eye"></i>';
    });

    document.getElementById("goToSignUpBtn").addEventListener("click", () => {
      state.authView = "register";
      render();
    });

    document.getElementById("loginForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const errSlot = document.getElementById("loginError");
      const btn = document.getElementById("loginSubmitBtn");
      const email = document.getElementById("loginEmail").value.trim();
      const password = pwInput.value;

      errSlot.innerHTML = "";
      if (!email || !password) {
        errSlot.innerHTML = `<div class="alert alert-danger border-0 py-2">Please enter both email and password.</div>`;
        return;
      }

      btn.disabled = true;
      btn.innerHTML = '<span class="spinner-border spinner-border-sm me-2"></span>Signing in...';
      try {
        const res = await A.login(email, password);
        state.user = res.data;
        state.adminTab = "dashboard";
        state.courierTab = "queue";
        state.selectedTask = null;
        render();
      } catch (err) {
        btn.disabled = false;
        btn.innerHTML = '<i class="bi bi-box-arrow-in-right me-2"></i>Sign In';
        const alertClass = err.status === 429 ? "alert-warning" : "alert-danger";
        const icon = err.status === 429 ? "shield-lock-fill" : "exclamation-triangle-fill";
        errSlot.innerHTML = `<div class="alert ${alertClass} border-0 py-2 d-flex align-items-center"><i class="bi bi-${icon} me-2"></i><span>${esc(err.message)}</span></div>`;
      }
    });
  }

  /* --------------------------------------------------------------- Sign Up */

  function renderRegister() {
    root.innerHTML = `
      <div class="vl-login-wrap">
        <div class="container" style="max-width: 580px;">
          <div class="vl-card p-4 p-md-5">
            <div class="d-flex align-items-center justify-content-between mb-3">
              <div class="d-flex align-items-center gap-2">
                <img src="assets/valient-logo.jpeg" alt="Valient Laundry" class="vl-brand-logo" />
                <div>
                  <div class="font-display fs-4 fw-bold text-white lh-1">COURIER SIGN UP</div>
                  <small class="text-secondary">Valient Laundry • Jababeka Branch</small>
                </div>
              </div>
              <button type="button" class="btn btn-vl-outline btn-sm" id="backToLoginBtn">
                <i class="bi bi-arrow-left me-1"></i>Back to Sign In
              </button>
            </div>

            <div class="alert alert-info border-0 py-2 small mb-3">
              <i class="bi bi-info-circle-fill me-1"></i>
              Public registration creates a <strong>Courier</strong> account. An Admin must approve your account before you can sign in.
            </div>

            <div id="regFeedback"></div>

            <form id="registerForm" novalidate>
              <div class="mb-3">
                <label class="form-label" for="regName">Full Name *</label>
                <input type="text" id="regName" class="form-control" placeholder="e.g. Budi Hartono" required />
              </div>
              <div class="mb-3">
                <label class="form-label" for="regEmail">Email Address *</label>
                <input type="email" id="regEmail" class="form-control" placeholder="name@example.com" required autocomplete="email" />
              </div>
              <div class="mb-3">
                <label class="form-label" for="regPhone">Phone Number *</label>
                <input type="tel" id="regPhone" class="form-control" placeholder="081234567890" required />
              </div>
              <div class="row g-3 mb-3">
                <div class="col-md-6">
                  <label class="form-label" for="regPass">Password *</label>
                  <input type="password" id="regPass" class="form-control" placeholder="Min 8 chars, A-z &amp; 0-9" required autocomplete="new-password" />
                </div>
                <div class="col-md-6">
                  <label class="form-label" for="regConfirm">Confirm Password *</label>
                  <input type="password" id="regConfirm" class="form-control" placeholder="Re-enter password" required autocomplete="new-password" />
                </div>
              </div>
              <button type="submit" id="regSubmitBtn" class="btn btn-vl-green btn-lg w-100">
                <i class="bi bi-person-plus-fill me-2"></i>Submit Courier Registration
              </button>
            </form>
          </div>
        </div>
      </div>
    `;

    document.getElementById("backToLoginBtn").addEventListener("click", () => {
      state.authView = "login";
      render();
    });

    document.getElementById("registerForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const fb = document.getElementById("regFeedback");
      const btn = document.getElementById("regSubmitBtn");
      fb.innerHTML = "";

      const payload = {
        full_name: document.getElementById("regName").value.trim(),
        email: document.getElementById("regEmail").value.trim(),
        phone_number: document.getElementById("regPhone").value.trim(),
        password: document.getElementById("regPass").value,
        confirm_password: document.getElementById("regConfirm").value,
      };

      if (!payload.full_name || !payload.email || !payload.phone_number || !payload.password || !payload.confirm_password) {
        fb.innerHTML = `<div class="alert alert-danger border-0 py-2">All fields are required.</div>`;
        return;
      }
      if (payload.password !== payload.confirm_password) {
        fb.innerHTML = `<div class="alert alert-danger border-0 py-2">Password and Confirm Password do not match.</div>`;
        return;
      }

      btn.disabled = true;
      btn.innerHTML = '<span class="spinner-border spinner-border-sm me-2"></span>Submitting...';
      try {
        const res = await A.register(payload);
        document.getElementById("registerForm").classList.add("d-none");
        fb.innerHTML = `
          <div class="alert alert-warning border-0 p-3">
            <h5 class="fw-bold mb-1"><i class="bi bi-hourglass-split me-2"></i>Account Pending Approval</h5>
            <p class="mb-2 small">${esc(res.message)}</p>
            <button type="button" class="btn btn-vl-green btn-sm" id="regDoneLoginBtn">Return to Sign In</button>
          </div>
        `;
        document.getElementById("regDoneLoginBtn").addEventListener("click", () => {
          state.authView = "login";
          render();
        });
      } catch (err) {
        btn.disabled = false;
        btn.innerHTML = '<i class="bi bi-person-plus-fill me-2"></i>Submit Courier Registration';
        fb.innerHTML = `<div class="alert alert-danger border-0 py-2">${esc(err.message)}</div>`;
      }
    });
  }

  /* ----------------------------------------------------------- Top Navbar */

  function renderNavbar(navItemsHtml = "") {
    return `
      <nav class="vl-navbar py-2 px-3 px-lg-4">
        <div class="container-fluid d-flex align-items-center justify-content-between gap-2 flex-wrap">
          <div class="d-flex align-items-center gap-3">
            <img src="assets/valient-logo.jpeg" alt="Valient Laundry" class="vl-brand-logo" />
            <div>
              <div class="font-display fs-5 fw-bold text-white lh-1">VALIENT DISPATCH</div>
              <small class="text-secondary">${esc(state.user.full_name)} • <span class="text-success fw-semibold">${esc(state.user.role)}</span></small>
            </div>
          </div>
          <div class="d-flex align-items-center gap-2 flex-wrap">
            ${navItemsHtml}
            <button type="button" class="btn btn-vl-outline btn-sm" id="signOutBtn">
              <i class="bi bi-box-arrow-right me-1"></i>Sign Out
            </button>
          </div>
        </div>
      </nav>
    `;
  }

  function bindSignOut() {
    const btn = document.getElementById("signOutBtn");
    if (btn) {
      btn.addEventListener("click", async () => {
        try { await A.logout(); } catch (e) {}
        state.user = null;
        state.selectedTask = null;
        render();
      });
    }
  }

  /* ----------------------------------------------------------- Admin Shell */

  function renderAdminShell() {
    const tabs = [
      { id: "dashboard", label: "Dashboard", icon: "speedometer2" },
      { id: "orders", label: "Orders & Priority", icon: "box-seam" },
      { id: "assign", label: "Assign Couriers", icon: "person-plus" },
      { id: "couriers", label: "Couriers & Requests", icon: "people" },
      { id: "monitoring", label: "Monitoring & Proofs", icon: "camera" },
    ];

    const navHtml = tabs
      .map(
        (t) => `
      <button type="button" class="vl-nav-pill btn-sm ${state.adminTab === t.id ? "active" : ""}" data-admin-tab="${t.id}">
        <i class="bi bi-${t.icon} me-1"></i>${t.label}
      </button>`
      )
      .join("");

    root.innerHTML = `
      ${renderNavbar(navHtml)}
      <main class="container-fluid px-3 px-lg-4 py-4" id="adminMain">
        ${renderFlash()}
        <div id="adminContent">
          <div class="text-center py-5"><div class="spinner-border text-success"></div></div>
        </div>
      </main>
    `;

    bindSignOut();
    document.querySelectorAll("[data-admin-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.adminTab = btn.dataset.adminTab;
        render();
      });
    });

    if (state.adminTab === "dashboard") loadAdminDashboard();
    else if (state.adminTab === "orders") loadAdminOrders();
    else if (state.adminTab === "assign") loadAdminAssign();
    else if (state.adminTab === "couriers") loadAdminCouriers();
    else loadAdminMonitoring();
  }

  /* ------------------------------------------------------ Admin: Dashboard */

  async function loadAdminDashboard() {
    const container = document.getElementById("adminContent");
    try {
      const res = await A.dashboard();
      const { stats, recent_orders: recent, map_markers: markers } = res.data;

      container.innerHTML = `
        <div class="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-4">
          <div>
            <h2 class="font-display fw-bold mb-0">Operations Dashboard</h2>
            <p class="text-secondary small mb-0">Real-time dispatch overview — Valient Laundry Jababeka</p>
          </div>
          <div class="d-flex gap-2">
            <button type="button" class="btn btn-vl-outline btn-sm" id="dashRefreshBtn"><i class="bi bi-arrow-clockwise me-1"></i>Refresh</button>
            <button type="button" class="btn btn-vl-green btn-sm" id="dashNewOrderBtn"><i class="bi bi-plus-lg me-1"></i>New Order</button>
          </div>
        </div>

        ${
          stats.pending_registrations > 0
            ? `
          <div class="alert alert-warning border-0 d-flex justify-content-between align-items-center flex-wrap gap-2 mb-4">
            <div>
              <i class="bi bi-person-exclamation me-2"></i>
              <strong>${stats.pending_registrations} Courier Registration Request(s)</strong> waiting for Admin approval.
            </div>
            <button type="button" class="btn btn-dark btn-sm fw-semibold" id="dashGoRequestsBtn">Review Requests</button>
          </div>`
            : ""
        }

        <div class="row g-3 mb-4">
          <div class="col-6 col-md-4 col-xl">
            <div class="vl-kpi-card">
              <div class="text-secondary small mb-1"><i class="bi bi-receipt me-1"></i>Total Orders</div>
              <div class="vl-kpi-value text-white">${stats.total_orders}</div>
            </div>
          </div>
          <div class="col-6 col-md-4 col-xl">
            <div class="vl-kpi-card">
              <div class="text-secondary small mb-1"><i class="bi bi-hourglass-split me-1"></i>Pending Orders</div>
              <div class="vl-kpi-value text-info">${stats.pending_orders}</div>
            </div>
          </div>
          <div class="col-6 col-md-4 col-xl">
            <div class="vl-kpi-card" style="border-color: var(--express-border);">
              <div class="text-warning small mb-1"><i class="bi bi-lightning-charge-fill me-1"></i>Active Express</div>
              <div class="vl-kpi-value text-warning">${stats.express_orders}</div>
            </div>
          </div>
          <div class="col-6 col-md-6 col-xl">
            <div class="vl-kpi-card">
              <div class="text-secondary small mb-1"><i class="bi bi-truck me-1"></i>Active Deliveries</div>
              <div class="vl-kpi-value text-primary">${stats.active_deliveries}</div>
            </div>
          </div>
          <div class="col-12 col-md-6 col-xl">
            <div class="vl-kpi-card">
              <div class="text-secondary small mb-1"><i class="bi bi-check-circle-fill me-1"></i>Completed</div>
              <div class="vl-kpi-value text-success">${stats.completed_deliveries}</div>
            </div>
          </div>
        </div>

        <div class="row g-4">
          <div class="col-lg-6">
            <div class="vl-card p-3 h-100">
              <div class="d-flex justify-content-between align-items-center mb-2">
                <h5 class="fw-bold mb-0"><i class="bi bi-geo-alt-fill text-success me-2"></i>Jababeka GIS Dispatch Map</h5>
                <span class="small text-secondary"><span class="text-warning">● Express</span> &nbsp; <span class="text-info">● Regular</span></span>
              </div>
              <div id="adminGisMap" class="vl-map"></div>
            </div>
          </div>

          <div class="col-lg-6">
            <div class="vl-card p-3 h-100">
              <div class="d-flex justify-content-between align-items-center mb-3">
                <h5 class="fw-bold mb-0"><i class="bi bi-clock-history text-info me-2"></i>Recent Order Activity</h5>
                <button type="button" class="btn btn-vl-outline btn-sm" id="viewAllOrdersBtn">View All</button>
              </div>
              <div class="table-responsive">
                <table class="table table-vl table-hover">
                  <thead>
                    <tr>
                      <th>Code</th>
                      <th>Customer</th>
                      <th>Priority</th>
                      <th>Status</th>
                      <th>Deadline</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${
                      recent.length
                        ? recent
                            .map(
                              (o) => `
                      <tr class="${o.priority === "Express" ? "vl-express-row" : ""}" style="cursor:pointer" data-open-order="${o.order_id}">
                        <td class="fw-bold">${esc(o.order_code)}</td>
                        <td>
                          <div>${esc(o.customer_name)}</div>
                          <small class="text-secondary">${esc(o.zone_area)}</small>
                        </td>
                        <td>${priorityBadge(o.priority)}</td>
                        <td>${statusBadge(o.status)}</td>
                        <td class="small">${esc(A.formatDateTime(o.service_deadline))}</td>
                      </tr>`
                            )
                            .join("")
                        : `<tr><td colspan="5" class="text-center text-secondary py-4">No orders yet.</td></tr>`
                    }
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      `;

      document.getElementById("dashRefreshBtn").addEventListener("click", loadAdminDashboard);
      document.getElementById("dashNewOrderBtn").addEventListener("click", () => openOrderFormModal());
      const reqBtn = document.getElementById("dashGoRequestsBtn");
      if (reqBtn) {
        reqBtn.addEventListener("click", () => {
          state.adminTab = "couriers";
          render();
        });
      }
      document.getElementById("viewAllOrdersBtn").addEventListener("click", () => {
        state.adminTab = "orders";
        render();
      });
      container.querySelectorAll("[data-open-order]").forEach((row) => {
        row.addEventListener("click", () => openOrderDetailModal(row.dataset.openOrder));
      });

      initGisMap("adminGisMap", markers);
    } catch (err) {
      container.innerHTML = `<div class="alert alert-danger">${esc(err.message)}</div>`;
    }
  }

  function initGisMap(elementId, markers) {
    const el = document.getElementById(elementId);
    if (!el || typeof L === "undefined") return;

    const map = L.map(el).setView([JABABEKA_OUTLET.lat, JABABEKA_OUTLET.lng], 13);
    state.activeMap = map;

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors",
      maxZoom: 19,
    }).addTo(map);

    // Outlet marker
    L.circleMarker([JABABEKA_OUTLET.lat, JABABEKA_OUTLET.lng], {
      radius: 9,
      color: "#ffffff",
      weight: 2,
      fillColor: "#10b981",
      fillOpacity: 1,
    })
      .addTo(map)
      .bindPopup(`<strong>${esc(JABABEKA_OUTLET.name)}</strong><br/>Main Processing Branch`);

    const bounds = [[JABABEKA_OUTLET.lat, JABABEKA_OUTLET.lng]];

    (markers || []).forEach((m) => {
      if (m.latitude == null || m.longitude == null) return;
      const isExpress = m.priority === "Express";
      bounds.push([m.latitude, m.longitude]);
      L.circleMarker([m.latitude, m.longitude], {
        radius: isExpress ? 9 : 7,
        color: "#0b1426",
        weight: 2,
        fillColor: isExpress ? "#f59e0b" : "#00b8f1",
        fillOpacity: 0.92,
      })
        .addTo(map)
        .bindPopup(
          `<strong>${esc(m.order_code)}</strong> (${esc(m.priority)})<br/>` +
            `${esc(m.customer_name)}<br/>` +
            `<small>${esc(m.zone_area)} — ${esc(m.status || m.order_status)}</small>`
        );
    });

    if (bounds.length > 1) {
      map.fitBounds(bounds, { padding: [30, 30], maxZoom: 14 });
    }
  }

  /* --------------------------------------------------------- Admin: Orders */

  async function loadAdminOrders() {
    const container = document.getElementById("adminContent");
    const f = state.orderFilters;

    container.innerHTML = `
      <div class="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-3">
        <div>
          <h2 class="font-display fw-bold mb-0">Order &amp; Priority Management</h2>
          <p class="text-secondary small mb-0">Express orders are visually highlighted and prioritized at the top.</p>
        </div>
        <button type="button" class="btn btn-vl-green" id="createOrderBtn">
          <i class="bi bi-plus-circle me-1"></i>Create Order
        </button>
      </div>

      <div class="vl-card p-3 mb-3">
        <form id="orderFilterForm" class="row g-2 align-items-end">
          <div class="col-md-4">
            <label class="form-label small mb-1">Search</label>
            <input type="text" class="form-control form-control-sm" id="fSearch" value="${esc(f.search)}" placeholder="Order code, customer, phone, address..." />
          </div>
          <div class="col-6 col-md-2">
            <label class="form-label small mb-1">Priority</label>
            <select class="form-select form-select-sm" id="fPriority">
              <option value="">All Priorities</option>
              <option value="Express" ${f.priority === "Express" ? "selected" : ""}>Express</option>
              <option value="Regular" ${f.priority === "Regular" ? "selected" : ""}>Regular</option>
            </select>
          </div>
          <div class="col-6 col-md-3">
            <label class="form-label small mb-1">Status</label>
            <select class="form-select form-select-sm" id="fStatus">
              <option value="">All Statuses</option>
              ${STATUSES.map((s) => `<option value="${esc(s)}" ${f.status === s ? "selected" : ""}>${esc(s)}</option>`).join("")}
            </select>
          </div>
          <div class="col-6 col-md-2">
            <label class="form-label small mb-1">Zone</label>
            <select class="form-select form-select-sm" id="fZone">
              <option value="">All Zones</option>
              ${ZONES.map((z) => `<option value="${esc(z)}" ${f.zone === z ? "selected" : ""}>${esc(z)}</option>`).join("")}
            </select>
          </div>
          <div class="col-6 col-md-1 d-grid">
            <button type="submit" class="btn btn-vl-green btn-sm">Filter</button>
          </div>
        </form>
      </div>

      <div class="vl-card p-0 overflow-hidden">
        <div id="ordersTableSlot" class="p-3 text-center"><div class="spinner-border text-success"></div></div>
      </div>
    `;

    document.getElementById("createOrderBtn").addEventListener("click", () => openOrderFormModal());
    document.getElementById("orderFilterForm").addEventListener("submit", (e) => {
      e.preventDefault();
      state.orderFilters = {
        search: document.getElementById("fSearch").value.trim(),
        priority: document.getElementById("fPriority").value,
        status: document.getElementById("fStatus").value,
        zone: document.getElementById("fZone").value,
      };
      fetchAndRenderOrdersTable();
    });

    fetchAndRenderOrdersTable();
  }

  async function fetchAndRenderOrdersTable() {
    const slot = document.getElementById("ordersTableSlot");
    if (!slot) return;
    try {
      const res = await A.listOrders(state.orderFilters);
      const orders = res.data || [];
      if (!orders.length) {
        slot.innerHTML = `<div class="p-4 text-center text-secondary">No orders match the current filters.</div>`;
        return;
      }

      slot.className = "table-responsive";
      slot.innerHTML = `
        <table class="table table-vl table-hover">
          <thead>
            <tr>
              <th>Order</th>
              <th>Customer &amp; Zone</th>
              <th>Service / Priority</th>
              <th>Weight &amp; Price</th>
              <th>Status &amp; Courier</th>
              <th>Deadline</th>
              <th class="text-end">Actions</th>
            </tr>
          </thead>
          <tbody>
            ${orders
              .map((o) => {
                const intakeAllowed = ["Awaiting pickup", "Awaiting drop-off", "Picked up", "At branch"].includes(o.status) && !o.received_at;
                let quickBtn = "";
                if (intakeAllowed) {
                  quickBtn = `<button type="button" class="btn btn-vl-green btn-sm" data-action="intake" data-id="${o.order_id}">Record Intake</button>`;
                } else if (o.status === "Processing") {
                  quickBtn = `<button type="button" class="btn btn-info btn-sm text-dark fw-semibold" data-action="ready" data-id="${o.order_id}">Mark Ready</button>`;
                } else if (o.status === "Ready for delivery" && o.return_method === "CUSTOMER_PICKUP") {
                  quickBtn = `<button type="button" class="btn btn-vl-green btn-sm" data-action="complete_pickup" data-id="${o.order_id}">Complete Pickup</button>`;
                }

                return `
                  <tr class="${o.priority === "Express" ? "vl-express-row" : ""}">
                    <td>
                      <div class="fw-bold">${esc(o.order_code)}</div>
                      <small class="text-secondary">${esc(o.package_details)}</small>
                    </td>
                    <td>
                      <div class="fw-semibold">${esc(o.customer_name)}</div>
                      <small class="text-secondary">${esc(o.zone_area)} • ${esc(o.customer_phone)}</small>
                    </td>
                    <td>
                      <div class="mb-1">${priorityBadge(o.priority)}</div>
                      <small class="text-secondary">${esc(o.service_type)}</small>
                    </td>
                    <td>
                      <div>${esc(o.weight_kg)} kg</div>
                      <small class="text-success fw-semibold">${esc(A.formatMoney(o.total_price))}</small>
                    </td>
                    <td>
                      <div class="mb-1">${statusBadge(o.status)}</div>
                      ${o.active_courier_name ? `<small class="text-info"><i class="bi bi-person-badge me-1"></i>${esc(o.active_courier_name)}</small>` : ""}
                    </td>
                    <td class="small">
                      ${o.service_deadline ? esc(A.formatDateTime(o.service_deadline)) : o.delivery_eligible_at ? "From " + esc(A.formatDateTime(o.delivery_eligible_at)) : "<span class='text-secondary'>Starts at intake</span>"}
                    </td>
                    <td class="text-end text-nowrap">
                      ${quickBtn}
                      <button type="button" class="btn btn-vl-outline btn-sm" data-detail="${o.order_id}" title="View Details"><i class="bi bi-eye"></i></button>
                      <button type="button" class="btn btn-vl-outline btn-sm" data-edit="${o.order_id}" title="Edit Order"><i class="bi bi-pencil"></i></button>
                      ${
                        o.status !== "Delivered" && o.status !== "Cancelled"
                          ? `<button type="button" class="btn btn-outline-danger btn-sm" data-cancel-order="${o.order_id}" data-order-code="${esc(o.order_code)}" title="Cancel Order"><i class="bi bi-x-circle"></i></button>`
                          : ""
                      }
                    </td>
                  </tr>
                `;
              })
              .join("")}
          </tbody>
        </table>
      `;

      slot.querySelectorAll("[data-action]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          btn.disabled = true;
          try {
            await A.updateOrder({ order_id: Number(btn.dataset.id), action: btn.dataset.action });
            setFlash("success", "Order status updated successfully.");
            render();
          } catch (err) {
            setFlash("danger", err.message);
            render();
          }
        });
      });

      slot.querySelectorAll("[data-detail]").forEach((btn) => {
        btn.addEventListener("click", () => openOrderDetailModal(btn.dataset.detail));
      });

      slot.querySelectorAll("[data-edit]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const res = await A.getOrder(btn.dataset.edit);
          openOrderFormModal(res.data);
        });
      });

      slot.querySelectorAll("[data-cancel-order]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const code = btn.dataset.orderCode;
          if (!confirm(`Are you sure you want to cancel order ${code}? Active courier tasks for this order will also be cancelled.`)) {
            return;
          }
          btn.disabled = true;
          try {
            const res = await A.cancelOrder(btn.dataset.cancelOrder);
            setFlash("success", res.message || `Order ${code} cancelled.`);
            render();
          } catch (err) {
            setFlash("danger", err.message);
            render();
          }
        });
      });
    } catch (err) {
      slot.innerHTML = `<div class="alert alert-danger m-3">${esc(err.message)}</div>`;
    }
  }

  function openOrderFormModal(existing = null) {
    const isEdit = !!existing;
    const title = isEdit ? `Edit Order ${existing.order_code}` : "Create New Dispatch Order";
    const body = `
      <form id="orderModalForm" class="row g-3">
        <div class="col-md-6">
          <label class="form-label">Customer Name *</label>
          <input type="text" class="form-control" id="mName" value="${esc(existing ? existing.customer_name : "")}" required />
        </div>
        <div class="col-md-6">
          <label class="form-label">WhatsApp / Phone *</label>
          <input type="tel" class="form-control" id="mPhone" value="${esc(existing ? existing.customer_phone : "08")}" required />
        </div>
        <div class="col-md-8">
          <label class="form-label">Address *</label>
          <input type="text" class="form-control" id="mAddr" value="${esc(existing ? existing.address : "")}" required />
        </div>
        <div class="col-md-4">
          <label class="form-label">Zone Area *</label>
          <select class="form-select" id="mZone">
            ${ZONES.map((z) => `<option value="${esc(z)}" ${existing && existing.zone_area === z ? "selected" : ""}>${esc(z)}</option>`).join("")}
          </select>
        </div>
        <div class="col-md-4">
          <label class="form-label">Service Type *</label>
          <select class="form-select" id="mService">
            ${["Regular", "Express", "Next Day"]
              .map((s) => `<option value="${s}" ${existing && existing.service_type === s ? "selected" : ""}>${s}${s === "Express" ? " (Priority • 4h)" : ""}</option>`)
              .join("")}
          </select>
        </div>
        ${
          !isEdit
            ? `
        <div class="col-md-4">
          <label class="form-label">Pickup Method</label>
          <select class="form-select" id="mPickup">
            <option value="COURIER_PICKUP">Courier Picks Up</option>
            <option value="CUSTOMER_DROPOFF">Customer Drop-off</option>
          </select>
        </div>
        <div class="col-md-4">
          <label class="form-label">Return Method</label>
          <select class="form-select" id="mReturn">
            <option value="COURIER_DELIVERY">Courier Delivers</option>
            <option value="CUSTOMER_PICKUP">Customer Collects</option>
          </select>
        </div>`
            : ""
        }
        <div class="col-md-3">
          <label class="form-label">Weight (kg) *</label>
          <input type="number" step="0.1" min="0.1" class="form-control" id="mWeight" value="${esc(existing ? existing.weight_kg : "3.0")}" required />
        </div>
        <div class="col-md-4">
          <label class="form-label">Total Price (Rp) *</label>
          <input type="number" step="500" min="0" class="form-control" id="mPrice" value="${esc(existing ? existing.total_price : "35000")}" required />
        </div>
        <div class="col-md-5">
          <label class="form-label">Package Details</label>
          <input type="text" class="form-control" id="mPkg" value="${esc(existing ? existing.package_details : "1 sealed bag")}" />
        </div>
        <div class="col-12">
          <label class="form-label">Notes (Optional)</label>
          <input type="text" class="form-control" id="mNotes" value="${esc(existing && existing.notes ? existing.notes : "")}" placeholder="Gate code, detergent preference, etc." />
        </div>
        ${
          !isEdit
            ? `
        <div class="col-12">
          <label class="form-label">Pin Customer Location on Map (Optional)</label>
          <div id="orderPickerMap" class="vl-map vl-map-sm"></div>
          <input type="hidden" id="mLat" />
          <input type="hidden" id="mLng" />
        </div>`
            : ""
        }
        <div id="orderModalErr" class="col-12"></div>
      </form>
    `;
    const footer = `
      <button type="button" class="btn btn-vl-outline" data-bs-dismiss="modal">Cancel</button>
      <button type="button" class="btn btn-vl-green" id="saveOrderModalBtn">${isEdit ? "Save Changes" : "Create Order"}</button>
    `;

    const { modalEl, instance } = showModal(title, body, footer);

    if (!isEdit) {
      modalEl.addEventListener("shown.bs.modal", () => {
        const mapEl = document.getElementById("orderPickerMap");
        if (!mapEl || typeof L === "undefined") return;
        const pMap = L.map(mapEl).setView([JABABEKA_OUTLET.lat, JABABEKA_OUTLET.lng], 13);
        state.pickerMap = pMap;
        L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
          attribution: "&copy; OpenStreetMap",
          maxZoom: 19,
        }).addTo(pMap);

        let pin = null;
        pMap.on("click", (ev) => {
          document.getElementById("mLat").value = ev.latlng.lat.toFixed(7);
          document.getElementById("mLng").value = ev.latlng.lng.toFixed(7);
          if (pin) pin.setLatLng(ev.latlng);
          else pin = L.marker(ev.latlng).addTo(pMap);
        });
      });
    }

    document.getElementById("saveOrderModalBtn").addEventListener("click", async () => {
      const btn = document.getElementById("saveOrderModalBtn");
      const errSlot = document.getElementById("orderModalErr");
      errSlot.innerHTML = "";
      btn.disabled = true;

      const payload = {
        customer_name: document.getElementById("mName").value.trim(),
        customer_phone: document.getElementById("mPhone").value.trim(),
        address: document.getElementById("mAddr").value.trim(),
        zone_area: document.getElementById("mZone").value,
        service_type: document.getElementById("mService").value,
        weight_kg: Number(document.getElementById("mWeight").value),
        total_price: Number(document.getElementById("mPrice").value),
        package_details: document.getElementById("mPkg").value.trim(),
        notes: document.getElementById("mNotes").value.trim(),
      };

      try {
        if (isEdit) {
          payload.order_id = existing.order_id;
          payload.action = "edit";
          await A.updateOrder(payload);
          setFlash("success", `Order ${existing.order_code} updated.`);
        } else {
          payload.pickup_method = document.getElementById("mPickup").value;
          payload.return_method = document.getElementById("mReturn").value;
          payload.latitude = document.getElementById("mLat").value;
          payload.longitude = document.getElementById("mLng").value;
          const res = await A.createOrder(payload);
          setFlash("success", res.message || "Order created.");
        }
        instance.hide();
        render();
      } catch (err) {
        btn.disabled = false;
        errSlot.innerHTML = `<div class="alert alert-danger py-2 mb-0">${esc(err.message)}</div>`;
      }
    });
  }

  async function openOrderDetailModal(orderId) {
    try {
      const res = await A.getOrder(orderId);
      const o = res.data;
      const historyHtml = (o.history || [])
        .map(
          (h) => `
          <li class="list-group-item bg-transparent text-white border-secondary border-opacity-25 px-0 py-2">
            <div class="d-flex justify-content-between">
              <strong>${esc(h.status)}</strong>
              <small class="text-secondary">${esc(A.formatDateTime(h.created_at))}</small>
            </div>
            <small class="text-secondary">${esc(h.notes || "")} ${h.updated_by_name ? `• by ${esc(h.updated_by_name)}` : ""}</small>
          </li>`
        )
        .join("");

      const proofsHtml = (o.proofs || []).length
        ? o.proofs
            .map(
              (p) => `
            <div class="vl-card-soft p-2 d-flex align-items-center gap-3 mb-2">
              <img src="${esc(p.photo_path)}" class="vl-proof-thumb" alt="Proof" onclick="window.open('${esc(p.photo_path)}','_blank')" />
              <div>
                <div class="fw-semibold">${esc(p.proof_type)} Proof • Recipient: ${esc(p.recipient_name)}</div>
                <small class="text-secondary">${esc(p.courier_name || "")} • ${esc(A.formatDateTime(p.created_at))}</small>
                ${p.notes ? `<div class="small text-info">${esc(p.notes)}</div>` : ""}
              </div>
            </div>`
            )
            .join("")
        : `<p class="text-secondary small mb-0">No proof photos uploaded yet.</p>`;

      showModal(
        `Order ${o.order_code}`,
        `
          <div class="d-flex flex-wrap gap-2 mb-3">
            ${priorityBadge(o.priority)}
            ${statusBadge(o.status)}
            <span class="badge badge-status rounded-pill">${esc(o.service_type)}</span>
          </div>
          <div class="row g-3 mb-3">
            <div class="col-md-6">
              <div class="vl-card-soft p-3 h-100">
                <div class="small text-secondary mb-1">Customer</div>
                <div class="fw-bold">${esc(o.customer_name)}</div>
                <div class="small">${esc(o.customer_phone)}</div>
                <div class="small text-secondary mt-1">${esc(o.address)} (${esc(o.zone_area)})</div>
              </div>
            </div>
            <div class="col-md-6">
              <div class="vl-card-soft p-3 h-100">
                <div class="small text-secondary mb-1">Order Info</div>
                <div>Weight: <strong>${esc(o.weight_kg)} kg</strong> • Total: <strong class="text-success">${esc(A.formatMoney(o.total_price))}</strong></div>
                <div class="small text-secondary mt-1">Deadline: ${esc(A.formatDateTime(o.service_deadline))}</div>
                <div class="small text-secondary">Details: ${esc(o.package_details)}</div>
              </div>
            </div>
          </div>
          <h6 class="fw-bold mt-3">Proof of Delivery Records</h6>
          ${proofsHtml}
          <h6 class="fw-bold mt-3">Status Timeline</h6>
          <ul class="list-group list-group-flush">${historyHtml}</ul>
        `,
        `<button type="button" class="btn btn-vl-outline" data-bs-dismiss="modal">Close</button>`
      );
    } catch (err) {
      setFlash("danger", err.message);
      render();
    }
  }

  /* ------------------------------------------------- Admin: Assign Couriers */

  async function loadAdminAssign() {
    const container = document.getElementById("adminContent");
    try {
      const [couriersRes, assignRes] = await Promise.all([A.listCouriers(true), A.listAssignments()]);
      const couriers = couriersRes.data || [];
      const eligible = assignRes.data.eligible_orders || [];
      const active = assignRes.data.active_assignments || [];
      const today = A.todayWib();

      container.innerHTML = `
        <div class="mb-4">
          <h2 class="font-display fw-bold mb-0">Courier Assignment</h2>
          <p class="text-secondary small mb-0">Assign Express orders first. Duplicate active assignments per task type are blocked.</p>
        </div>

        <div class="row g-3 mb-4">
          ${couriers
            .map(
              (c) => `
            <div class="col-md-6 col-xl-4">
              <div class="vl-card-soft p-3 d-flex justify-content-between align-items-center">
                <div>
                  <div class="fw-bold">${esc(c.full_name)}</div>
                  <small class="text-secondary">${esc(c.vehicle_type)} (${esc(c.plate_number || "-")}) • ${esc(c.current_zone || "-")}</small>
                </div>
                <div class="text-end">
                  <span class="badge badge-done rounded-pill">${esc(c.availability_status)}</span>
                  <div class="small text-info mt-1">${c.active_tasks} active</div>
                </div>
              </div>
            </div>`
            )
            .join("")}
        </div>

        <div class="row g-4">
          <div class="col-lg-6">
            <div class="vl-card p-3 h-100">
              <h5 class="fw-bold mb-3"><i class="bi bi-list-task text-warning me-2"></i>Orders Needing Courier (${eligible.length})</h5>
              ${
                eligible.length
                  ? eligible
                      .map(
                        (o) => `
                  <div class="vl-card-soft p-3 mb-3 ${o.priority === "Express" ? "vl-express-card" : ""}">
                    <div class="d-flex justify-content-between align-items-start mb-2">
                      <div>
                        <span class="fw-bold fs-6">${esc(o.order_code)}</span>
                        <span class="badge badge-status ms-1">${esc(o.needed_task_type)}</span>
                      </div>
                      ${priorityBadge(o.priority)}
                    </div>
                    <div class="fw-semibold">${esc(o.customer_name)}</div>
                    <div class="small text-secondary mb-2">${esc(o.address)} (${esc(o.zone_area)})</div>
                    <div class="row g-2 align-items-center">
                      <div class="col-sm-5">
                        <select class="form-select form-select-sm" id="courierSel_${o.order_id}">
                          ${couriers.map((c) => `<option value="${c.courier_id}">${esc(c.full_name)} (${c.active_tasks})</option>`).join("")}
                        </select>
                      </div>
                      <div class="col-sm-4">
                        <input type="date" class="form-control form-control-sm" id="shiftDate_${o.order_id}" value="${today}" />
                      </div>
                      <div class="col-sm-3 d-grid">
                        <button type="button" class="btn btn-vl-green btn-sm" data-assign-order="${o.order_id}" data-task-type="${esc(o.needed_task_type)}">
                          Assign
                        </button>
                      </div>
                    </div>
                  </div>`
                      )
                      .join("")
                  : `<div class="text-secondary text-center py-4">All eligible pickup and delivery orders are assigned.</div>`
              }
            </div>
          </div>

          <div class="col-lg-6">
            <div class="vl-card p-3 h-100">
              <h5 class="fw-bold mb-3"><i class="bi bi-truck text-info me-2"></i>Active Assignments (${active.length})</h5>
              <div class="table-responsive">
                <table class="table table-vl">
                  <thead>
                    <tr>
                      <th>Order</th>
                      <th>Task</th>
                      <th>Courier</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${
                      active.length
                        ? active
                            .map(
                              (a) => `
                        <tr class="${a.priority === "Express" ? "vl-express-row" : ""}">
                          <td>
                            <div class="fw-bold">${esc(a.order_code)}</div>
                            <small class="text-secondary">${esc(a.zone_area)}</small>
                          </td>
                          <td>
                            <div>${esc(a.task_type)}</div>
                            ${priorityBadge(a.priority)}
                          </td>
                          <td>
                            <div>${esc(a.courier_name)}</div>
                            <small class="text-secondary">${esc(a.shift_date)}</small>
                          </td>
                          <td>${statusBadge(a.assignment_status)}</td>
                        </tr>`
                            )
                            .join("")
                        : `<tr><td colspan="4" class="text-center text-secondary py-4">No active assignments.</td></tr>`
                    }
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      `;

      container.querySelectorAll("[data-assign-order]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const orderId = Number(btn.dataset.assignOrder);
          const taskType = btn.dataset.taskType;
          const courierId = Number(document.getElementById(`courierSel_${orderId}`).value);
          const shiftDate = document.getElementById(`shiftDate_${orderId}`).value;
          btn.disabled = true;
          try {
            const res = await A.assignCourier({
              order_id: orderId,
              courier_id: courierId,
              task_type: taskType,
              shift_date: shiftDate,
            });
            setFlash("success", res.message || "Courier assigned.");
            render();
          } catch (err) {
            setFlash("danger", err.message);
            render();
          }
        });
      });
    } catch (err) {
      container.innerHTML = `<div class="alert alert-danger">${esc(err.message)}</div>`;
    }
  }

  /* -------------------------------------------- Admin: Couriers & Requests */

  async function loadAdminCouriers() {
    const container = document.getElementById("adminContent");
    try {
      const [regRes, courierRes] = await Promise.all([A.listRegistrations(), A.listCouriers(false)]);
      const pending = regRes.data.pending || [];
      const regHistory = regRes.data.history || [];
      const couriers = courierRes.data || [];

      container.innerHTML = `
        <div class="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-4">
          <div>
            <h2 class="font-display fw-bold mb-0">Couriers &amp; Registration Requests</h2>
            <p class="text-secondary small mb-0">Approve or reject new courier sign-ups and manage active courier profiles.</p>
          </div>
          <div class="d-flex gap-2">
            <button type="button" class="btn btn-vl-outline btn-sm" id="crRefreshBtn"><i class="bi bi-arrow-clockwise me-1"></i>Refresh</button>
            <button type="button" class="btn btn-vl-green btn-sm" id="addCourierBtn"><i class="bi bi-person-plus-fill me-1"></i>Add Courier</button>
          </div>
        </div>

        <div class="vl-card p-3 mb-4">
          <h5 class="fw-bold mb-3">
            <i class="bi bi-person-check-fill text-warning me-2"></i>Courier Registration Requests
            <span class="badge bg-warning text-dark ms-1">${pending.length} Pending</span>
          </h5>
          ${
            pending.length
              ? `
            <div class="table-responsive">
              <table class="table table-vl table-hover">
                <thead>
                  <tr>
                    <th>Applicant</th>
                    <th>Email</th>
                    <th>Phone</th>
                    <th>Registered</th>
                    <th class="text-end">Decision</th>
                  </tr>
                </thead>
                <tbody>
                  ${pending
                    .map(
                      (r) => `
                    <tr>
                      <td class="fw-semibold">${esc(r.full_name)}</td>
                      <td>${esc(r.email)}</td>
                      <td>${esc(r.phone_number)}</td>
                      <td class="small text-secondary">${esc(A.formatDateTime(r.created_at))}</td>
                      <td class="text-end text-nowrap">
                        <button type="button" class="btn btn-vl-green btn-sm" data-reg-action="approve" data-user-id="${r.user_id}" data-name="${esc(r.full_name)}">
                          <i class="bi bi-check-lg me-1"></i>Approve
                        </button>
                        <button type="button" class="btn btn-outline-danger btn-sm" data-reg-action="reject" data-user-id="${r.user_id}" data-name="${esc(r.full_name)}">
                          <i class="bi bi-x-lg me-1"></i>Reject
                        </button>
                      </td>
                    </tr>`
                    )
                    .join("")}
                </tbody>
              </table>
            </div>`
              : `<div class="text-secondary small py-2">No pending courier registration requests.</div>`
          }
        </div>

        <div class="vl-card p-3 mb-4">
          <h5 class="fw-bold mb-3"><i class="bi bi-truck text-info me-2"></i>Courier Fleet Management (${couriers.length})</h5>
          <div class="table-responsive">
            <table class="table table-vl table-hover">
              <thead>
                <tr>
                  <th>Courier</th>
                  <th>Contact</th>
                  <th>Vehicle &amp; Zone</th>
                  <th>Status</th>
                  <th>Tasks</th>
                  <th class="text-end">Actions</th>
                </tr>
              </thead>
              <tbody>
                ${
                  couriers.length
                    ? couriers
                        .map(
                          (c) => `
                      <tr>
                        <td>
                          <div class="fw-bold">${esc(c.full_name)}</div>
                          <small class="text-secondary">${esc(c.email)}</small>
                        </td>
                        <td class="small">${esc(c.phone_number)}</td>
                        <td class="small">
                          <div>${esc(c.vehicle_type)} ${c.plate_number ? "• " + esc(c.plate_number) : ""}</div>
                          <small class="text-secondary">${esc(c.current_zone || "-")}</small>
                        </td>
                        <td>
                          <span class="badge ${Number(c.is_active) === 1 ? "badge-done" : "bg-danger"} rounded-pill">
                            ${Number(c.is_active) === 1 ? "Active" : "Deactivated"}
                          </span>
                          <div class="small text-secondary mt-1">${esc(c.availability_status)}</div>
                        </td>
                        <td class="small">
                          <div>Active: <strong>${c.active_tasks}</strong></div>
                          <div class="text-secondary">Done: ${c.completed_tasks}</div>
                        </td>
                        <td class="text-end text-nowrap">
                          <button type="button" class="btn btn-vl-outline btn-sm" data-edit-courier="${c.courier_id}" title="Edit Courier">
                            <i class="bi bi-pencil"></i>
                          </button>
                          ${
                            Number(c.is_active) === 1
                              ? `<button type="button" class="btn btn-outline-danger btn-sm" data-deact-courier="${c.courier_id}" data-name="${esc(c.full_name)}" title="Deactivate Courier"><i class="bi bi-person-slash"></i></button>`
                              : `<button type="button" class="btn btn-outline-success btn-sm" data-react-courier="${c.courier_id}" data-name="${esc(c.full_name)}" title="Reactivate Courier"><i class="bi bi-person-check"></i></button>`
                          }
                        </td>
                      </tr>`
                        )
                        .join("")
                    : `<tr><td colspan="6" class="text-center text-secondary py-3">No couriers found.</td></tr>`
                }
              </tbody>
            </table>
          </div>
        </div>

        <div class="vl-card p-3">
          <h5 class="fw-bold mb-3"><i class="bi bi-journal-check text-secondary me-2"></i>Registration Approval History</h5>
          <div class="table-responsive">
            <table class="table table-vl">
              <thead>
                <tr>
                  <th>Applicant</th>
                  <th>Email</th>
                  <th>Decision</th>
                  <th>Reviewed By</th>
                  <th>Date</th>
                  <th>Notes</th>
                </tr>
              </thead>
              <tbody>
                ${
                  regHistory.length
                    ? regHistory
                        .map(
                          (h) => `
                      <tr>
                        <td class="fw-semibold">${esc(h.full_name)}</td>
                        <td class="small">${esc(h.email)}</td>
                        <td>
                          <span class="badge ${h.approval_status === "Approved" ? "badge-done" : "bg-danger"} rounded-pill">
                            ${esc(h.approval_status)}
                          </span>
                        </td>
                        <td class="small">${esc(h.approved_by_name || "-")}</td>
                        <td class="small text-secondary">${esc(A.formatDateTime(h.approved_at))}</td>
                        <td class="small text-secondary">${esc(h.rejected_reason || "-")}</td>
                      </tr>`
                        )
                        .join("")
                    : `<tr><td colspan="6" class="text-center text-secondary py-3">No approval history yet.</td></tr>`
                }
              </tbody>
            </table>
          </div>
        </div>
      `;

      document.getElementById("crRefreshBtn").addEventListener("click", loadAdminCouriers);
      document.getElementById("addCourierBtn").addEventListener("click", () => openCourierFormModal());

      container.querySelectorAll("[data-reg-action]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const action = btn.dataset.regAction;
          const userId = Number(btn.dataset.userId);
          const name = btn.dataset.name;
          let reason = "";
          if (action === "reject") {
            const input = prompt(`Reject courier registration for ${name}? Enter optional reason:`, "Does not meet requirements");
            if (input === null) return;
            reason = input.trim();
          } else {
            if (!confirm(`Approve courier registration for ${name}?`)) return;
          }
          btn.disabled = true;
          try {
            const res = await A.decideRegistration({ user_id: userId, action, reason });
            setFlash("success", res.message || "Registration updated.");
            render();
          } catch (err) {
            setFlash("danger", err.message);
            render();
          }
        });
      });

      container.querySelectorAll("[data-edit-courier]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const c = couriers.find((x) => Number(x.courier_id) === Number(btn.dataset.editCourier));
          if (c) openCourierFormModal(c);
        });
      });

      container.querySelectorAll("[data-deact-courier]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const name = btn.dataset.name;
          if (!confirm(`Deactivate courier ${name}? They will no longer be able to sign in, while delivery history is preserved.`)) return;
          btn.disabled = true;
          try {
            const res = await A.deactivateCourier(btn.dataset.deactCourier);
            setFlash("success", res.message || `Courier ${name} deactivated.`);
            render();
          } catch (err) {
            setFlash("danger", err.message);
            render();
          }
        });
      });

      container.querySelectorAll("[data-react-courier]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const name = btn.dataset.name;
          if (!confirm(`Reactivate courier ${name}?`)) return;
          btn.disabled = true;
          try {
            const res = await A.updateCourier({ courier_id: Number(btn.dataset.reactCourier), is_active: 1, availability_status: "Available" });
            setFlash("success", res.message || `Courier ${name} reactivated.`);
            render();
          } catch (err) {
            setFlash("danger", err.message);
            render();
          }
        });
      });
    } catch (err) {
      container.innerHTML = `<div class="alert alert-danger">${esc(err.message)}</div>`;
    }
  }

  function openCourierFormModal(existing = null) {
    const isEdit = !!existing;
    const body = `
      <form id="courierModalForm" class="row g-3">
        <div class="col-md-6">
          <label class="form-label">Full Name *</label>
          <input type="text" class="form-control" id="cName" value="${esc(existing ? existing.full_name : "")}" required />
        </div>
        <div class="col-md-6">
          <label class="form-label">Phone Number *</label>
          <input type="tel" class="form-control" id="cPhone" value="${esc(existing ? existing.phone_number : "08")}" required />
        </div>
        ${
          !isEdit
            ? `
        <div class="col-md-6">
          <label class="form-label">Email Address *</label>
          <input type="email" class="form-control" id="cEmail" required />
        </div>
        <div class="col-md-6">
          <label class="form-label">Password *</label>
          <input type="password" class="form-control" id="cPass" placeholder="Min 8 chars, A-z &amp; 0-9" required />
        </div>`
            : ""
        }
        <div class="col-md-4">
          <label class="form-label">Vehicle Type</label>
          <input type="text" class="form-control" id="cVehicle" value="${esc(existing ? existing.vehicle_type : "Motorcycle")}" />
        </div>
        <div class="col-md-4">
          <label class="form-label">Plate Number</label>
          <input type="text" class="form-control" id="cPlate" value="${esc(existing && existing.plate_number ? existing.plate_number : "")}" placeholder="B 1234 XYZ" />
        </div>
        <div class="col-md-4">
          <label class="form-label">Zone</label>
          <select class="form-select" id="cZone">
            ${ZONES.map((z) => `<option value="${esc(z)}" ${existing && existing.current_zone === z ? "selected" : ""}>${esc(z)}</option>`).join("")}
          </select>
        </div>
        <div class="col-md-6">
          <label class="form-label">Availability</label>
          <select class="form-select" id="cAvail">
            ${["Available", "Busy", "Offline"].map((s) => `<option value="${s}" ${existing && existing.availability_status === s ? "selected" : ""}>${s}</option>`).join("")}
          </select>
        </div>
        <div id="courierModalErr" class="col-12"></div>
      </form>
    `;
    const footer = `
      <button type="button" class="btn btn-vl-outline" data-bs-dismiss="modal">Cancel</button>
      <button type="button" class="btn btn-vl-green" id="saveCourierBtn">${isEdit ? "Save Changes" : "Create Courier"}</button>
    `;
    const { instance } = showModal(isEdit ? `Edit Courier: ${existing.full_name}` : "Add New Courier", body, footer);

    document.getElementById("saveCourierBtn").addEventListener("click", async () => {
      const btn = document.getElementById("saveCourierBtn");
      const errSlot = document.getElementById("courierModalErr");
      errSlot.innerHTML = "";
      btn.disabled = true;

      const payload = {
        full_name: document.getElementById("cName").value.trim(),
        phone_number: document.getElementById("cPhone").value.trim(),
        vehicle_type: document.getElementById("cVehicle").value.trim(),
        plate_number: document.getElementById("cPlate").value.trim(),
        current_zone: document.getElementById("cZone").value,
        availability_status: document.getElementById("cAvail").value,
      };

      try {
        if (isEdit) {
          payload.courier_id = existing.courier_id;
          const res = await A.updateCourier(payload);
          setFlash("success", res.message || "Courier updated.");
        } else {
          payload.email = document.getElementById("cEmail").value.trim();
          payload.password = document.getElementById("cPass").value;
          const res = await A.createCourier(payload);
          setFlash("success", res.message || "Courier created.");
        }
        instance.hide();
        render();
      } catch (err) {
        btn.disabled = false;
        errSlot.innerHTML = `<div class="alert alert-danger py-2 mb-0">${esc(err.message)}</div>`;
      }
    });
  }

  /* -------------------------------------------- Admin: Monitoring & Proofs */

  async function loadAdminMonitoring() {
    const container = document.getElementById("adminContent");
    try {
      const res = await A.monitoring();
      const { assignments, proofs } = res.data;

      container.innerHTML = `
        <div class="d-flex justify-content-between align-items-center mb-4">
          <div>
            <h2 class="font-display fw-bold mb-0">Delivery Monitoring &amp; Proof of Delivery</h2>
            <p class="text-secondary small mb-0">Track live courier progress, completed deliveries, and uploaded photo proofs.</p>
          </div>
          <button type="button" class="btn btn-vl-outline btn-sm" id="monRefreshBtn"><i class="bi bi-arrow-clockwise me-1"></i>Refresh</button>
        </div>

        <div class="vl-card p-3 mb-4">
          <h5 class="fw-bold mb-3"><i class="bi bi-camera-fill text-success me-2"></i>Proof of Delivery Records (${proofs.length})</h5>
          ${
            proofs.length
              ? `
            <div class="row g-3">
              ${proofs
                .map(
                  (p) => `
                <div class="col-md-6 col-xl-4">
                  <div class="vl-card-soft p-3 d-flex gap-3 align-items-start">
                    <img src="${esc(p.photo_path)}" class="vl-proof-thumb" alt="Proof" data-proof-img="${esc(p.photo_path)}" data-proof-title="${esc(p.order_code)} — ${esc(p.proof_type)} Proof" />
                    <div class="flex-grow-1">
                      <div class="d-flex justify-content-between">
                        <strong>${esc(p.order_code)}</strong>
                        ${priorityBadge(p.priority)}
                      </div>
                      <div class="small text-info">${esc(p.proof_type)} • Recipient: <strong>${esc(p.recipient_name)}</strong></div>
                      <div class="small text-secondary">Courier: ${esc(p.courier_name || "-")}</div>
                      <div class="small text-secondary">${esc(A.formatDateTime(p.created_at))}</div>
                      ${p.notes ? `<div class="small mt-1 text-light">${esc(p.notes)}</div>` : ""}
                    </div>
                  </div>
                </div>`
                )
                .join("")}
            </div>`
              : `<div class="text-secondary text-center py-3">No proof of delivery records yet.</div>`
          }
        </div>

        <div class="vl-card p-3">
          <h5 class="fw-bold mb-3"><i class="bi bi-clipboard-check text-info me-2"></i>All Courier Assignments &amp; Statuses</h5>
          <div class="table-responsive">
            <table class="table table-vl table-hover">
              <thead>
                <tr>
                  <th>Order</th>
                  <th>Courier</th>
                  <th>Task &amp; Priority</th>
                  <th>Assignment Status</th>
                  <th>Order Status</th>
                  <th>Proof</th>
                </tr>
              </thead>
              <tbody>
                ${
                  assignments.length
                    ? assignments
                        .map(
                          (a) => `
                      <tr class="${a.priority === "Express" ? "vl-express-row" : ""}">
                        <td>
                          <div class="fw-bold">${esc(a.order_code)}</div>
                          <small class="text-secondary">${esc(a.customer_name)} (${esc(a.zone_area)})</small>
                        </td>
                        <td>
                          <div>${esc(a.courier_name)}</div>
                          <small class="text-secondary">${esc(a.shift_date)}</small>
                        </td>
                        <td>${esc(a.task_type)} ${priorityBadge(a.priority)}</td>
                        <td>${statusBadge(a.assignment_status)}</td>
                        <td>${statusBadge(a.order_status)}</td>
                        <td>
                          ${
                            a.photo_path
                              ? `<button type="button" class="btn btn-vl-outline btn-sm" data-proof-img="${esc(a.photo_path)}" data-proof-title="${esc(a.order_code)} Proof"><i class="bi bi-image me-1"></i>View</button>`
                              : `<span class="text-secondary small">-</span>`
                          }
                        </td>
                      </tr>`
                        )
                        .join("")
                    : `<tr><td colspan="6" class="text-center text-secondary py-4">No assignments recorded.</td></tr>`
                }
              </tbody>
            </table>
          </div>
        </div>
      `;

      document.getElementById("monRefreshBtn").addEventListener("click", loadAdminMonitoring);
      container.querySelectorAll("[data-proof-img]").forEach((el) => {
        el.addEventListener("click", () => openPhotoModal(el.dataset.proofImg, el.dataset.proofTitle));
      });
    } catch (err) {
      container.innerHTML = `<div class="alert alert-danger">${esc(err.message)}</div>`;
    }
  }

  /* --------------------------------------------------------- Courier Shell */

  function renderCourierShell() {
    const navHtml = `
      <button type="button" class="vl-nav-pill btn-sm d-none d-md-inline-block ${state.courierTab === "queue" ? "active" : ""}" data-c-tab="queue">
        <i class="bi bi-list-check me-1"></i>Task Queue
      </button>
      <button type="button" class="vl-nav-pill btn-sm d-none d-md-inline-block ${state.courierTab === "history" ? "active" : ""}" data-c-tab="history">
        <i class="bi bi-clock-history me-1"></i>Delivery History
      </button>
    `;

    root.innerHTML = `
      ${renderNavbar(navHtml)}
      <main class="container py-3 vl-mobile-pad" style="max-width: 820px;">
        ${renderFlash()}
        <div id="courierContent">
          <div class="text-center py-5"><div class="spinner-border text-success"></div></div>
        </div>
      </main>
      <div class="vl-bottom-nav d-md-none">
        <div class="row g-2 text-center">
          <div class="col-6">
            <button type="button" class="btn w-100 btn-sm ${state.courierTab === "queue" ? "btn-vl-green" : "btn-vl-outline"}" data-c-tab="queue">
              <i class="bi bi-list-check me-1"></i>Task Queue
            </button>
          </div>
          <div class="col-6">
            <button type="button" class="btn w-100 btn-sm ${state.courierTab === "history" ? "btn-vl-green" : "btn-vl-outline"}" data-c-tab="history">
              <i class="bi bi-clock-history me-1"></i>History
            </button>
          </div>
        </div>
      </div>
    `;

    bindSignOut();
    document.querySelectorAll("[data-c-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.courierTab = btn.dataset.cTab;
        state.selectedTask = null;
        render();
      });
    });

    loadCourierView();
  }

  async function loadCourierView() {
    const container = document.getElementById("courierContent");
    try {
      const res = await A.listAssignments();
      const { stats, queue, history } = res.data;

      if (state.selectedTask) {
        const match = queue.find((q) => q.assignment_id === state.selectedTask.assignment_id);
        if (match) {
          renderCourierTaskDetail(container, match);
          return;
        }
        state.selectedTask = null;
      }

      if (state.courierTab === "history") {
        container.innerHTML = `
          <div class="d-flex justify-content-between align-items-center mb-3">
            <h3 class="font-display fw-bold mb-0">Delivery History</h3>
            <button type="button" class="btn btn-vl-outline btn-sm" id="cRefreshBtn"><i class="bi bi-arrow-clockwise"></i></button>
          </div>
          ${
            history.length
              ? history
                  .map(
                    (h) => `
              <div class="vl-card p-3 mb-3">
                <div class="d-flex justify-content-between align-items-start mb-2">
                  <div>
                    <span class="fw-bold">${esc(h.order_code)}</span>
                    <span class="badge badge-status ms-1">${esc(h.task_type)}</span>
                  </div>
                  ${statusBadge(h.order_status)}
                </div>
                <div class="fw-semibold">${esc(h.customer_name)}</div>
                <div class="small text-secondary mb-2">${esc(h.address)} (${esc(h.zone_area)})</div>
                <div class="d-flex justify-content-between align-items-center flex-wrap gap-2">
                  <small class="text-success">Completed: ${esc(A.formatDateTime(h.completed_at || h.proof_created_at))} • Recipient: ${esc(h.recipient_name || "-")}</small>
                  ${
                    h.photo_path
                      ? `<button type="button" class="btn btn-vl-outline btn-sm" data-proof-img="${esc(h.photo_path)}" data-proof-title="${esc(h.order_code)} Proof"><i class="bi bi-image me-1"></i>Proof</button>`
                      : ""
                  }
                </div>
              </div>`
                  )
                  .join("")
              : `<div class="vl-card p-4 text-center text-secondary">No completed deliveries yet.</div>`
          }
        `;
        document.getElementById("cRefreshBtn").addEventListener("click", loadCourierView);
        container.querySelectorAll("[data-proof-img]").forEach((el) => {
          el.addEventListener("click", () => openPhotoModal(el.dataset.proofImg, el.dataset.proofTitle));
        });
        return;
      }

      // Queue & Dashboard View
      container.innerHTML = `
        <div class="d-flex justify-content-between align-items-center mb-3">
          <div>
            <h3 class="font-display fw-bold mb-0">My Dispatch Queue</h3>
            <small class="text-secondary">Express tasks are highlighted and listed first</small>
          </div>
          <button type="button" class="btn btn-vl-outline btn-sm" id="cRefreshBtn"><i class="bi bi-arrow-clockwise me-1"></i>Refresh</button>
        </div>

        <div class="row g-2 mb-3">
          <div class="col-4">
            <div class="vl-kpi-card p-2 text-center">
              <div class="small text-secondary">Assigned</div>
              <div class="vl-kpi-value fs-3 text-white">${stats.assigned_total}</div>
            </div>
          </div>
          <div class="col-4">
            <div class="vl-kpi-card p-2 text-center">
              <div class="small text-secondary">Pending</div>
              <div class="vl-kpi-value fs-3 text-info">${stats.pending_tasks}</div>
            </div>
          </div>
          <div class="col-4">
            <div class="vl-kpi-card p-2 text-center">
              <div class="small text-secondary">Completed</div>
              <div class="vl-kpi-value fs-3 text-success">${stats.completed}</div>
            </div>
          </div>
        </div>

        ${
          queue.length
            ? `<div class="vl-card p-2 mb-3"><div id="courierGisMap" class="vl-map vl-map-sm"></div></div>`
            : ""
        }

        ${
          queue.length
            ? queue
                .map(
                  (t) => `
            <div class="vl-card p-3 mb-3 ${t.priority === "Express" ? "vl-express-card" : ""}">
              <div class="d-flex justify-content-between align-items-start mb-2">
                <div>
                  <span class="fw-bold fs-5">${esc(t.order_code)}</span>
                  <span class="badge badge-status ms-1">${esc(t.task_type)}</span>
                </div>
                ${priorityBadge(t.priority)}
              </div>
              <div class="fw-semibold">${esc(t.customer_name)}</div>
              <div class="small text-secondary mb-2">${esc(t.address)} • ${esc(t.zone_area)}</div>
              <div class="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-3">
                ${statusBadge(t.assignment_status)}
                <small class="text-secondary">${t.service_deadline ? "Due: " + esc(A.formatDateTime(t.service_deadline)) : "Shift: " + esc(t.shift_date)}</small>
              </div>
              <button type="button" class="btn btn-vl-green w-100" data-open-task="${t.assignment_id}">
                <i class="bi bi-arrow-right-circle me-1"></i>Open ${esc(t.task_type)} Task
              </button>
            </div>`
                )
                .join("")
            : `<div class="vl-card p-4 text-center text-secondary">No active tasks assigned to you right now.</div>`
        }
      `;

      document.getElementById("cRefreshBtn").addEventListener("click", loadCourierView);
      container.querySelectorAll("[data-open-task]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const id = Number(btn.dataset.openTask);
          state.selectedTask = queue.find((q) => q.assignment_id === id) || null;
          loadCourierView();
        });
      });

      if (queue.length) {
        initGisMap("courierGisMap", queue);
      }
    } catch (err) {
      container.innerHTML = `<div class="alert alert-danger">${esc(err.message)}</div>`;
    }
  }

  function renderCourierTaskDetail(container, task) {
    const isAssigned = task.assignment_status === "Assigned";
    const isOnTheWay = task.assignment_status === "On the Way";
    const waHref = A.whatsappUrl(task.customer_phone, task.customer_name, task.order_code, task.order_status);
    const mapHref = A.googleMapsUrl(task.latitude, task.longitude, task.address);

    container.innerHTML = `
      <div class="mb-3">
        <button type="button" class="btn btn-vl-outline btn-sm" id="backToQueueBtn">
          <i class="bi bi-arrow-left me-1"></i>Back to Queue
        </button>
      </div>

      <div class="vl-card p-3 mb-3 ${task.priority === "Express" ? "vl-express-card" : ""}">
        <div class="d-flex justify-content-between align-items-center mb-2">
          <h3 class="font-display fw-bold mb-0">${esc(task.order_code)} • ${esc(task.task_type)}</h3>
          ${priorityBadge(task.priority)}
        </div>
        <div class="mb-3">${statusBadge(task.assignment_status)} ${statusBadge(task.order_status)}</div>

        <div class="vl-card-soft p-3 mb-3">
          <div class="small text-secondary">Customer &amp; Destination</div>
          <div class="fw-bold fs-6">${esc(task.customer_name)}</div>
          <div class="small">${esc(task.customer_phone)}</div>
          <div class="small text-light mt-1">${esc(task.address)} (${esc(task.zone_area)})</div>
          ${task.service_deadline ? `<div class="small text-warning mt-2"><i class="bi bi-alarm me-1"></i>Deadline: ${esc(A.formatDateTime(task.service_deadline))}</div>` : ""}
          ${task.order_notes ? `<div class="small text-info mt-1"><i class="bi bi-sticky me-1"></i>Note: ${esc(task.order_notes)}</div>` : ""}
        </div>

        <div class="row g-2 mb-2">
          <div class="col-6">
            <a href="${esc(mapHref)}" target="_blank" rel="noopener noreferrer" class="btn btn-vl-outline w-100 btn-sm">
              <i class="bi bi-map me-1"></i>Google Maps
            </a>
          </div>
          <div class="col-6">
            ${
              waHref
                ? `<a href="${esc(waHref)}" target="_blank" rel="noopener noreferrer" class="btn btn-vl-outline w-100 btn-sm text-success border-success">
                    <i class="bi bi-whatsapp me-1"></i>WhatsApp
                  </a>`
                : ""
            }
          </div>
        </div>
      </div>

      ${
        isAssigned
          ? `
        <div class="vl-card p-3">
          <h5 class="fw-bold mb-2">Step 1: Start Route</h5>
          <p class="small text-secondary mb-3">Mark this task as <strong>On the Way</strong> when you begin traveling to the customer.</p>
          <button type="button" class="btn btn-vl-green btn-lg w-100" id="startRouteBtn">
            <i class="bi bi-truck me-2"></i>Start ${esc(task.task_type)} (On the Way)
          </button>
        </div>`
          : ""
      }

      ${
        isOnTheWay
          ? `
        <div class="vl-card p-3">
          <h5 class="fw-bold mb-2">Step 2: Proof of ${esc(task.task_type === "PICKUP" ? "Pickup" : "Delivery")}</h5>
          <form id="proofUploadForm">
            <div class="mb-3">
              <label class="form-label">Proof Photo (JPEG, PNG, WebP • Max 10MB) *</label>
              <input type="file" class="form-control" id="proofFile" accept="image/jpeg,image/png,image/webp" capture="environment" required />
              <img id="proofPreview" class="vl-proof-preview mt-2 d-none" alt="Preview" />
            </div>
            <div class="mb-3">
              <label class="form-label">Recipient Name *</label>
              <input type="text" class="form-control" id="recipientName" placeholder="Name of person receiving/handing over laundry" required />
            </div>
            <div class="mb-3">
              <label class="form-label">Delivery Notes (Optional)</label>
              <textarea class="form-control" id="proofNotes" rows="2" placeholder="Left at reception, handed to security, etc."></textarea>
            </div>
            <div id="proofErr"></div>
            <button type="submit" class="btn btn-vl-green btn-lg w-100" id="submitProofBtn">
              <i class="bi bi-check-circle-fill me-2"></i>Complete &amp; Save Proof
            </button>
          </form>
        </div>`
          : ""
      }
    `;

    document.getElementById("backToQueueBtn").addEventListener("click", () => {
      state.selectedTask = null;
      loadCourierView();
    });

    const startBtn = document.getElementById("startRouteBtn");
    if (startBtn) {
      startBtn.addEventListener("click", async () => {
        startBtn.disabled = true;
        try {
          const res = await A.updateStatus({ assignment_id: task.assignment_id, status: "On the Way" });
          setFlash("success", res.message || "Status updated to On the Way.");
          render();
        } catch (err) {
          setFlash("danger", err.message);
          render();
        }
      });
    }

    const proofForm = document.getElementById("proofUploadForm");
    if (proofForm) {
      const fileInput = document.getElementById("proofFile");
      const preview = document.getElementById("proofPreview");
      fileInput.addEventListener("change", () => {
        const f = fileInput.files && fileInput.files[0];
        if (!f) return;
        const url = URL.createObjectURL(f);
        preview.src = url;
        preview.classList.remove("d-none");
      });

      proofForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        const errSlot = document.getElementById("proofErr");
        const submitBtn = document.getElementById("submitProofBtn");
        errSlot.innerHTML = "";

        const file = fileInput.files && fileInput.files[0];
        const recipient = document.getElementById("recipientName").value.trim();
        const notes = document.getElementById("proofNotes").value.trim();

        if (!file || !recipient) {
          errSlot.innerHTML = `<div class="alert alert-danger py-2">Both proof photo and recipient name are required.</div>`;
          return;
        }

        submitBtn.disabled = true;
        submitBtn.innerHTML = '<span class="spinner-border spinner-border-sm me-2"></span>Uploading...';

        const fd = new FormData();
        fd.append("assignment_id", String(task.assignment_id));
        fd.append("recipient_name", recipient);
        fd.append("notes", notes);
        fd.append("photo", file);

        try {
          const res = await A.uploadProof(fd);
          state.selectedTask = null;
          setFlash("success", res.message || "Task completed and proof saved.");
          render();
        } catch (err) {
          submitBtn.disabled = false;
          submitBtn.innerHTML = '<i class="bi bi-check-circle-fill me-2"></i>Complete &amp; Save Proof';
          errSlot.innerHTML = `<div class="alert alert-danger py-2">${esc(err.message)}</div>`;
        }
      });
    }
  }

  boot();
})();
