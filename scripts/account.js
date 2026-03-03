import { supabase } from "./supabaseClient.js";

const params = new URLSearchParams(window.location.search);
const transaction_id = params.get("transaction_id");
const tx_ref = params.get("tx_ref");

if (transaction_id || tx_ref) {
  const { data, error } = await supabase.functions.invoke("verify-payment", {
    body: {
      transaction_id: transaction_id ? Number(transaction_id) : undefined,
      tx_ref: tx_ref || undefined,
    },
  });

  console.log(data, error);
}



const $ = (s) => document.querySelector(s);

const msgEl = $("#accountMsg");
const logoutBtn = $("#logoutBtn");

const fullNameEl = $("#p_full_name");
const emailEl = $("#p_email");
const phoneEl = $("#p_phone");
const addressEl = $("#p_address");
const yearEl = $("#year");

const ordersMsgEl = document.querySelector("#ordersMsg");
const ordersListEl = document.querySelector("#ordersList");
const tabButtons = document.querySelectorAll("[data-tab]");

function setOrdersMsg(text = "", isError = false) {
  if (!ordersMsgEl) return;
  ordersMsgEl.textContent = text;
  ordersMsgEl.style.color = isError ? "crimson" : "";
}

function formatMoneyNGN(n) {
  const num = Number(n || 0);
  return new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN" }).format(num);
}

function renderOrders(orders, tab = "pending", shipmentsMap = new Map()) {
  if (!ordersListEl) return;

  if (!orders?.length) {
    ordersListEl.innerHTML = `<p class="muted small">No orders found.</p>`;
    return;
  }

  const showSelect = tab === "all";

  const topBar = showSelect ? `
    <div style="display:flex; gap:10px; justify-content:space-between; align-items:center; margin-bottom:10px;">
      <label class="muted small" style="display:flex; gap:8px; align-items:center;">
        <input type="checkbox" id="selectAllOrders" />
        Select all
      </label>
      <button class="btn btn-ghost" id="softDeleteBtn" type="button">Delete selected</button>
    </div>
  ` : "";

  ordersListEl.innerHTML = topBar + orders.map((o) => {
    const when = new Date(o.created_at).toLocaleString();
    const baseStatus = (o.status || "").toLowerCase();
    const fStatus = (o.fulfillment_status || "processing").toLowerCase();

    // Customer-facing status label
    let prettyStatus = baseStatus;
    if (baseStatus === "fulfilled") {
      if (fStatus === "delivered") prettyStatus = "delivered";
      else if (fStatus === "shipped") prettyStatus = "shipped";
      else prettyStatus = "processing";
    }

    // Fulfillment details line (only useful once fulfilled)
    let fulfillMeta = "";
    if (baseStatus === "fulfilled") {
      const shipped = o.shipped_at ? new Date(o.shipped_at).toLocaleString() : null;
      const delivered = o.delivered_at ? new Date(o.delivered_at).toLocaleString() : null;

      const method = (o.delivery_method || "pickup").toLowerCase();
      const methodText =
        method === "delivery"
          ? `Delivery: ${o.delivery_address || "—"}`
          : "Pickup: In-store";

      const timeText =
        prettyStatus === "delivered"
          ? `Delivered: ${delivered || "—"}`
          : prettyStatus === "shipped"
          ? `Shipped: ${shipped || "—"}`
          : "Preparing order";

      fulfillMeta = `
        <p class="muted small" style="margin:6px 0 0 0;">
          ${timeText} • ${methodText}
        </p>
      `;
    }

    const shipment = shipmentsMap.get(o.id);
    let trackingHtml = `<p class="muted small" style="margin:4px 0 0 0;">No tracking yet</p>`;

    if (shipment) {
      if (shipment.tracking_url) {
        trackingHtml = `
          <p class="muted small" style="margin:4px 0 0 0;">
            <a href="${shipment.tracking_url}" target="_blank">Track package</a>
          </p>
        `;
      } else if (shipment.tracking_number) {
        trackingHtml = `
          <p class="muted small" style="margin:4px 0 0 0;">
            Tracking: ${shipment.tracking_number}
          </p>
        `;
      }
    }

    return `
      <div class="order-card" style="border:1px solid rgba(255,255,255,0.08); border-radius:12px; padding:12px;">
        <div style="display:flex; justify-content:space-between; gap:12px; flex-wrap:wrap;">
          <div style="display:flex; gap:10px; align-items:flex-start;">
            ${showSelect ? `<input type="checkbox" class="orderChk" data-order-id="${o.id}" />` : ""}
            <div>
              <p class="muted small" style="margin:0;">Order</p>
              <p style="margin:2px 0 0 0;">${o.id}</p>
            </div>
          </div>

          <div>
            <p class="muted small" style="margin:0;">Status</p>
            <p style="margin:2px 0 0 0;">${prettyStatus}</p>
          </div>

          <div>
            <p class="muted small" style="margin:0;">Total</p>
            <p style="margin:2px 0 0 0;">${formatMoneyNGN(o.total_ngn)}</p>
          </div>
        </div>

        <div style="display:flex; justify-content:space-between; gap:12px; flex-wrap:wrap; margin-top:10px;">
          <p class="muted small" style="margin:0;">Placed: ${when}</p>
          <p class="muted small" style="margin:0;">
            TX Ref: ${o.flw_tx_ref || "—"} | TX ID: ${o.flw_transaction_id || "—"}
          </p>
        </div>
        ${fulfillMeta}
        ${trackingHtml}
      </div>
    `;
  }).join("");

  if (showSelect) wireSoftDeleteUI();
}

async function wireSoftDeleteUI() {
  const selectAll = document.querySelector("#selectAllOrders");
  const btn = document.querySelector("#softDeleteBtn");

  if (selectAll) {
    selectAll.addEventListener("change", () => {
      document.querySelectorAll(".orderChk").forEach(chk => {
        chk.checked = selectAll.checked;
      });
    });
  }

  if (btn) {
    btn.addEventListener("click", async () => {
      const ids = Array.from(document.querySelectorAll(".orderChk"))
        .filter(chk => chk.checked)
        .map(chk => chk.dataset.orderId);

      if (!ids.length) {
        setOrdersMsg("Select at least one order to delete.", true);
        return;
      }

      const ok = confirm(`Move ${ids.length} order(s) to Deleted?`);
      if (!ok) return;

      const { error } = await supabase
        .from("orders")
        .update({ deleted_at: new Date().toISOString() })
        .in("id", ids)
        .eq("user_id", window.__USER_ID__);

      if (error) {
        setOrdersMsg(error.message || "Could not delete orders.", true);
        return;
      }

      setOrdersMsg("Deleted successfully.");
      loadOrders(window.__USER_ID__, "all");
    });
  }
}

async function loadOrders(userId, tab = "pending") {
  try {
    setOrdersMsg("Loading orders…");

    let q = supabase
      .from("orders")
      .select("id, status, fulfillment_status, shipped_at, delivered_at, delivery_method, delivery_address, total_ngn, created_at, flw_tx_ref, flw_transaction_id, deleted_at")
      .eq("user_id", userId)
      .order("created_at", { ascending: false });

    if (tab === "deleted") {
      q = q.not("deleted_at", "is", null);
    } else {
      q = q.is("deleted_at", null);

      if (tab === "pending") q = q.eq("status", "pending");
      if (tab === "fulfilled") q = q.eq("status", "fulfilled");
      // tab === "all": no extra filter
    }

    // ✅ Fetch orders first
    const { data: orders, error } = await q;
    if (error) throw error;

    // ✅ Then fetch shipments for those orders
    let shipmentsMap = new Map();

    if (orders?.length) {
      const orderIds = orders.map(o => o.id);

      const { data: shipments, error: shipErr } = await supabase
        .from("shipments")
        .select("order_id, carrier, tracking_number, tracking_url")
        .in("order_id", orderIds);

      if (shipErr) throw shipErr;

      shipmentsMap = new Map((shipments || []).map(s => [s.order_id, s]));
    }

    renderOrders(orders, tab, shipmentsMap);
    setOrdersMsg("");
  } catch (err) {
    console.error(err);
    setOrdersMsg(err?.message || "Could not load orders.", true);
  }
}

// Tabs
tabButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    tabButtons.forEach(b => b.classList.remove("active"));
    btn.classList.add("active");

    const status = btn.dataset.tab;
    if (window.__USER_ID__) loadOrders(window.__USER_ID__, status);
  });
});

function setMsg(text = "", isError = false) {
  if (!msgEl) return;
  msgEl.textContent = text;
  msgEl.style.color = isError ? "crimson" : "";
}

function setText(el, value, fallback = "—") {
  if (!el) return;
  const v = value == null ? "" : String(value).trim();
  el.textContent = v ? v : fallback;
}

function joinNonEmpty(parts, sep = " ") {
  return parts.map((p) => (p == null ? "" : String(p).trim())).filter(Boolean).join(sep);
}

async function requireUserOrRedirect() {
  const { data, error } = await supabase.auth.getUser();
  if (error) throw error;

  const user = data?.user;
  if (!user) {
    window.location.replace("login.html");
    return null;
  }

  // Block admins from account.html
  const { data: profile, error: profileErr } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();

  if (profileErr) throw profileErr;

  if ((profile?.role || "").trim().toLowerCase() === "admin") {
    window.location.replace("admin/products.html");
    return null;
  }

  return user;
}

async function fetchProfile(userId) {
  // retry because profile row may appear a moment after first login
  const attempts = 6;
  const delayMs = 350;

  for (let i = 0; i < attempts; i++) {
    const { data, error } = await supabase
      .from("profiles")
      .select("id, first_name, last_name, phone, street, city, state, zip")
      .eq("id", userId)
      .single();

    if (!error && data) return data;

    // If not found yet, wait and retry
    await new Promise((r) => setTimeout(r, delayMs));
  }

  // final attempt: throw the last error if still failing
  const { data, error } = await supabase
    .from("profiles")
    .select("id, first_name, last_name, phone, street, city, state, zip")
    .eq("id", userId)
    .single();

  if (error) throw error;
  return data;
}

async function init() {
  try {
    if (yearEl) yearEl.textContent = String(new Date().getFullYear());

    setMsg("Loading profile…");

    const user = await requireUserOrRedirect();
    if (!user) return;

    window.__USER_ID__ = user.id;
    tabButtons.forEach(b => b.classList.remove("active"));
    document.querySelector('[data-tab="all"]')?.classList.add("active");
    loadOrders(user.id, "all");

    const profile = await fetchProfile(user.id);

    const fullName = joinNonEmpty([profile.first_name, profile.last_name], " ");
    const address = joinNonEmpty(
      [
        profile.street,
        joinNonEmpty([profile.city, profile.state], ", "),
        profile.zip,
      ],
      " "
    );

    setText(fullNameEl, fullName);
    setText(emailEl, user.email);        // from auth
    setText(phoneEl, profile.phone);     // from profiles
    setText(addressEl, address);

    setMsg("");
  } catch (err) {
    console.error(err);
    setMsg(err?.message || "Could not load profile.", true);
  }
}

if (logoutBtn) {
  logoutBtn.addEventListener("click", async () => {
    try {
      setMsg("Signing out…");
      logoutBtn.disabled = true;
      await supabase.auth.signOut();
      window.location.href = "login.html";
    } catch (err) {
      console.error(err);
      setMsg(err?.message || "Could not sign out.", true);
    } finally {
      logoutBtn.disabled = false;
    }
  });
}

init();