import { supabase } from "./supabaseClient.js";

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

function renderOrders(orders) {
  if (!ordersListEl) return;

  if (!orders?.length) {
    ordersListEl.innerHTML = `<p class="muted small">No orders found.</p>`;
    return;
  }

  ordersListEl.innerHTML = orders.map((o) => {
    const when = new Date(o.created_at).toLocaleString();
    const status = (o.status || "").toLowerCase();

    return `
      <div class="order-card" style="border:1px solid rgba(255,255,255,0.08); border-radius:12px; padding:12px;">
        <div style="display:flex; justify-content:space-between; gap:12px; flex-wrap:wrap;">
          <div>
            <p class="muted small" style="margin:0;">Order</p>
            <p style="margin:2px 0 0 0;">${o.id}</p>
          </div>

          <div>
            <p class="muted small" style="margin:0;">Status</p>
            <p style="margin:2px 0 0 0;">${status}</p>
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
      </div>
    `;
  }).join("");
}

async function loadOrders(userId, status = "pending") {
  try {
    setOrdersMsg("Loading orders…");

    const { data, error } = await supabase
      .from("orders")
      .select("id, status, total_ngn, created_at, flw_tx_ref, flw_transaction_id")
      .eq("user_id", userId)
      .eq("status", status)
      .order("created_at", { ascending: false });

    if (error) throw error;

    renderOrders(data);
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
    loadOrders(user.id, "pending");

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