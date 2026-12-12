/* Valient Laundry Smart Dispatch - REST API Client & Helpers */
(function (global) {
  "use strict";

  async function request(url, options = {}) {
    const opts = {
      credentials: "same-origin",
      headers: {},
      ...options,
    };
    if (opts.body && !(opts.body instanceof FormData) && typeof opts.body !== "string") {
      opts.headers["Content-Type"] = "application/json";
      opts.body = JSON.stringify(opts.body);
    }

    const res = await fetch(url, opts);
    let payload = null;
    try {
      payload = await res.json();
    } catch (e) {
      throw new Error(`Unexpected server response (HTTP ${res.status})`);
    }
    if (!res.ok || !payload || payload.success === false) {
      const err = new Error((payload && payload.error) || `Request failed (HTTP ${res.status})`);
      err.status = res.status;
      throw err;
    }
    return payload;
  }

  function formatMoney(val) {
    return "Rp " + new Intl.NumberFormat("id-ID").format(Math.round(Number(val) || 0));
  }

  function formatDateTime(val) {
    if (!val) return "-";
    const d = new Date(String(val).replace(" ", "T") + (String(val).includes("T") ? "" : "+07:00"));
    if (isNaN(d.getTime())) return String(val);
    return (
      new Intl.DateTimeFormat("en-GB", {
        day: "2-digit",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
        timeZone: "Asia/Jakarta",
      }).format(d) + " WIB"
    );
  }

  function todayWib() {
    const now = new Date(Date.now() + 7 * 3600 * 1000);
    const y = now.getUTCFullYear();
    const m = String(now.getUTCMonth() + 1).padStart(2, "0");
    const d = String(now.getUTCDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  function normalizePhone(phone) {
    let digits = String(phone || "").replace(/\D/g, "");
    if (digits.startsWith("0")) digits = "62" + digits.slice(1);
    return digits;
  }

  function whatsappUrl(phone, customerName, orderCode, statusText) {
    const digits = normalizePhone(phone);
    if (!digits) return null;
    const msg = `Halo ${customerName}, update pesanan #${orderCode} dari Valient Laundry Jababeka: ${statusText}`;
    return `https://wa.me/${digits}?text=${encodeURIComponent(msg)}`;
  }

  function googleMapsUrl(lat, lng, address) {
    if (lat != null && lng != null) {
      return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${lat},${lng}`)}`;
    }
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address || "Jababeka Cikarang")}`;
  }

  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  global.VApi = {
    me: () => request("api/me.php"),
    login: (email, password) => request("api/login.php", { method: "POST", body: { email, password } }),
    register: (data) => request("api/register.php", { method: "POST", body: data }),
    logout: () => request("api/logout.php", { method: "POST" }),
    dashboard: () => request("api/dashboard.php"),
    listOrders: (params = {}) => {
      const qs = new URLSearchParams();
      Object.entries(params).forEach(([k, v]) => {
        if (v !== undefined && v !== null && String(v).trim() !== "") qs.set(k, v);
      });
      const q = qs.toString();
      return request("api/orders.php" + (q ? `?${q}` : ""));
    },
    getOrder: (id) => request(`api/orders.php?id=${encodeURIComponent(id)}`),
    createOrder: (data) => request("api/orders.php", { method: "POST", body: data }),
    updateOrder: (data) => request("api/orders.php", { method: "PUT", body: data }),
    cancelOrder: (orderId) => request(`api/orders.php?order_id=${encodeURIComponent(orderId)}`, { method: "DELETE" }),
    listCouriers: (activeOnly = false) => request(`api/couriers.php${activeOnly ? "?active_only=1" : ""}`),
    createCourier: (data) => request("api/couriers.php", { method: "POST", body: data }),
    updateCourier: (data) => request("api/couriers.php", { method: "PUT", body: data }),
    deactivateCourier: (courierId) => request(`api/couriers.php?courier_id=${encodeURIComponent(courierId)}`, { method: "DELETE" }),
    listRegistrations: () => request("api/registrations.php"),
    decideRegistration: (data) => request("api/registrations.php", { method: "POST", body: data }),
    listAssignments: () => request("api/assignments.php"),
    assignCourier: (data) => request("api/assign-courier.php", { method: "POST", body: data }),
    updateStatus: (data) => request("api/update-status.php", { method: "POST", body: data }),
    uploadProof: (formData) => request("api/upload-proof.php", { method: "POST", body: formData }),
    monitoring: () => request("api/monitoring.php"),
    formatMoney,
    formatDateTime,
    todayWib,
    whatsappUrl,
    googleMapsUrl,
    escapeHtml,
  };
})(window);
