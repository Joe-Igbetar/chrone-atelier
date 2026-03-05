import { supabase } from "./supabaseClient.js";

// scripts/cart.js
console.log("✅ cart.js running");
window.addEventListener("error", (e) => console.error("Window error:", e.error || e.message));
window.addEventListener("unhandledrejection", (e) => console.error("Unhandled promise:", e.reason));

import { moneyNGN } from "./render-products.js";
import {
  requireUserOrRedirect,
  getOrCreateActiveCart,
  fetchCartItems,
  addToCart,
  setItemQty,
  removeItem,
  calcSubtotal
} from "./cart-api.js";
import { checkoutActiveCart } from "./checkout-api.js";
import {
  getGuestCart, addGuestItem, setGuestQty, removeGuestItem,
  guestSubtotal, guestCount, clearGuestCart
} from "./guest-cart.js";

const drawer = document.getElementById("cartDrawer");
const itemsEl = document.getElementById("cartItems");
const subtotalEl = document.getElementById("cartSubtotal");
const breakdownEl = document.getElementById("cartBreakdown");
const badgeEl = document.getElementById("cartBadge");

let activeCartId = null;
let lastItemsCache = [];
let lastFocusEl = null;

function setBadge(n){
  if (badgeEl) badgeEl.textContent = String(Math.max(0, Number(n || 0)));
}

function openDrawer() {
  if (!drawer) return;
  drawer.setAttribute("aria-hidden", "false");
  drawer.classList.add("is-open");
  // Nice for keyboard users
  document.getElementById("closeCart")?.focus?.();
}

function closeDrawer() {
  if (!drawer) return;

  // Move focus OUT of the drawer before hiding it (prevents aria-hidden warning)
  const fallback = document.getElementById("openCart") || document.body;
  const target = lastFocusEl && document.contains(lastFocusEl) ? lastFocusEl : fallback;
  target?.focus?.();

  drawer.classList.remove("is-open");
  drawer.setAttribute("aria-hidden", "true");
}

function productThumb(product) {
  const imgs = Array.isArray(product?.product_images) ? product.product_images : [];
  imgs.sort(
    (a, b) =>
      (b.is_primary === true) - (a.is_primary === true) ||
      (a.sort_order ?? 0) - (b.sort_order ?? 0)
  );
  return imgs[0]?.image_url || "assets/img/hero-watch.webp";
}

function renderLine(item) {
  const p = item.product;
  const name = p?.name || "Product";
  const img = productThumb(p);
  const price = Number(item.unit_price_ngn || 0);

  return `
    <div class="cart-item" data-item="${item.id}">
      <div class="cart-item-left">
        <div class="cart-thumb"><img src="${img}" alt=""></div>
      </div>

      <div class="cart-item-mid">
        <div class="cart-item-name">${name}</div>
        <div class="muted small">${moneyNGN(price)}</div>

        <div class="cart-qty">
          <button class="qtyBtn" data-action="dec" type="button">−</button>
          <input class="qtyInput" type="number" min="1" value="${item.qty}">
          <button class="qtyBtn" data-action="inc" type="button">+</button>
        </div>
      </div>

      <div class="cart-item-right">
        <button class="btn btn-ghost removeBtn" type="button">Remove</button>
      </div>
    </div>
  `;
}

function ensureBreakdownBox() {
  // If you already created a <div id="cartBreakdown"> in HTML, we use it.
  let box = document.getElementById("cartBreakdown");

  // Otherwise: auto-create it under the subtotal line (safe fallback).
  if (!box) {
    const host = subtotalEl?.parentElement || document.getElementById("cartDrawer") || document.body;
    box = document.createElement("div");
    box.id = "cartBreakdown";
    box.style.cssText = "margin-top:10px; border-top:1px solid rgba(255,255,255,.08); padding-top:10px;";
    host.appendChild(box);
  }

  return box;
}

function renderBreakdown({ subtotal = 0, shipping = 0, discount = 0 }) {
  const box = ensureBreakdownBox();

  const s = Number(subtotal || 0);
  const sh = Number(shipping || 0);
  const d = Number(discount || 0);
  const total = s + sh - d;

  box.innerHTML = `
    <div style="display:grid; gap:6px;">
      <div style="display:flex; justify-content:space-between; gap:10px;">
        <span class="muted small">Subtotal</span>
        <span class="muted small">${moneyNGN(s)}</span>
      </div>

      <div style="display:flex; justify-content:space-between; gap:10px;">
        <span class="muted small">Shipping</span>
        <span class="muted small">${moneyNGN(sh)}</span>
      </div>

      <div style="display:flex; justify-content:space-between; gap:10px;">
        <span class="muted small">Discount</span>
        <span class="muted small">${moneyNGN(d)}</span>
      </div>

      <div style="display:flex; justify-content:space-between; gap:10px; margin-top:6px;">
        <span style="font-weight:700;">Total</span>
        <span style="font-weight:800;">${moneyNGN(total)}</span>
      </div>
    </div>
  `;
}

function paintCart(items) {
  lastItemsCache = items || [];

  if (itemsEl) {
    itemsEl.innerHTML = lastItemsCache.length
      ? lastItemsCache.map(renderLine).join("")
      : `<p class="muted">Your cart is empty.</p>`;
  }

  if (subtotalEl) {
    subtotalEl.textContent = moneyNGN(calcSubtotal(lastItemsCache));
  }

  if (badgeEl) {
    const count = lastItemsCache.reduce((s, it) => s + Number(it.qty || 0), 0);
    badgeEl.textContent = String(count);
  }

  renderBreakdown({
    subtotal: calcSubtotal(lastItemsCache),
    shipping: 0,
    discount: 0
  });
}

function paintGuestCart(items){
  const lines = (items || []).map(it => `
    <div class="cart-item" data-guest="1" data-pid="${it.product_id}">
      <div class="cart-item-left">
        <div class="cart-thumb"><img src="${it.image_url || "assets/img/hero-watch.webp"}" alt=""></div>
      </div>

      <div class="cart-item-mid">
        <div class="cart-item-name">${it.name || "Product"}</div>
        <div class="muted small">${moneyNGN(Number(it.price_ngn || 0))}</div>

        <div class="cart-qty">
          <button class="qtyBtn" data-action="dec" type="button">−</button>
          <input class="qtyInput" type="number" min="1" value="${it.qty}">
          <button class="qtyBtn" data-action="inc" type="button">+</button>
        </div>
      </div>

      <div class="cart-item-right">
        <button class="btn btn-ghost removeBtn" type="button">Remove</button>
      </div>
    </div>
  `).join("");

  if (itemsEl) itemsEl.innerHTML = lines || `<p class="muted">Your cart is empty.</p>`;
  if (subtotalEl) subtotalEl.textContent = moneyNGN(guestSubtotal(items));
  if (badgeEl) badgeEl.textContent = String(guestCount(items));

  renderBreakdown({
    subtotal: guestSubtotal(items),
    shipping: 0,
    discount: 0
  });
}

async function ensureCartReady(noRedirect = false) {
  if (activeCartId) return activeCartId;

  const { data: { user } } = await (await import("./supabaseClient.js")).supabase.auth.getUser();

  if (!user) {
    if (noRedirect) return null;
    await requireUserOrRedirect();
    return null;
  }

  activeCartId = await getOrCreateActiveCart(user.id);
  return activeCartId;
}

async function refreshCart(noRedirect = true) {
  const cartId = await ensureCartReady(noRedirect);
  if (!cartId) {
    // Guest: keep badge based on guest cart
    setBadge(guestCount(getGuestCart()));
    return;
  }

  const items = await fetchCartItems(cartId);
  paintCart(items);
}

/* =========================
   Guest cart → User cart migration (auth-state driven)
========================= */

let MIGRATING_GUEST_CART = false;

async function migrateGuestCartToUserCart(session) {
  if (MIGRATING_GUEST_CART) return;

  const guestItems = getGuestCart();
  if (!Array.isArray(guestItems) || guestItems.length === 0) return;

  const user = session?.user;
  if (!user) return;

  MIGRATING_GUEST_CART = true;

  try {
    // Ensure user cart exists
    const cartId = await ensureCartReady(false);
    if (!cartId) return;

    // Push guest items into Supabase cart
    for (const item of guestItems) {
      const product_id = item.product_id;
      const price = Number(item.price_ngn || 0);
      const qty = Math.max(1, Number(item.qty || 1));
      if (!product_id) continue;

      await addToCart(cartId, product_id, price, qty);
    }

    // Clear guest cart once migrated
    clearGuestCart();

    // Refresh UI from Supabase
    activeCartId = null;
    await refreshCart(true);
  } catch (e) {
    console.error("Guest cart migration failed:", e);
  } finally {
    MIGRATING_GUEST_CART = false;
  }
}

// Fires even if login happens in another tab (Supabase session sync)
supabase.auth.onAuthStateChange(async (event, session) => {
  if (event === "SIGNED_IN" && session?.user) {
    await migrateGuestCartToUserCart(session);
  }

  if (event === "SIGNED_OUT") {
    // Switch UI back to guest view
    paintGuestCart(getGuestCart());
    setBadge(guestCount(getGuestCart()));
  }
});

document.addEventListener("click", async (e) => {
  // OPEN cart (only from the button you marked)
  if (e.target.closest("[data-cart-open]")) {
    lastFocusEl = document.activeElement;

    const { data: { user } } = await (await import("./supabaseClient.js")).supabase.auth.getUser();

    if (!user) {
      paintGuestCart(getGuestCart());
    } else {
      await refreshCart(true);
    }

    openDrawer();
    return;
  }

  // CLOSE cart
  if (e.target.closest("#closeCart") || e.target.closest("#cartBackdrop")) {
    closeDrawer();
    return;
  }

  // CHECKOUT

  const checkoutBtn = e.target.closest(".cart-checkout");
  if (checkoutBtn) {
    const { data: { user } } = await (await import("./supabaseClient.js")).supabase.auth.getUser();

    // Guest: mandate login
    if (!user) {
      sessionStorage.setItem("postAuthAction", "checkout");
      sessionStorage.setItem("postAuthReturn", window.location.href);
      window.location.href = "login.html";
      return;
    }

    const cartId = await ensureCartReady(false);
    if (!cartId) return;


    try {
      checkoutBtn.disabled = true;
      checkoutBtn.textContent = "Processing…";

      const delivery = await openDeliveryModalV2();
      if (!delivery) return; // user cancelled

      const subtotal = calcSubtotal(lastItemsCache); // lastItemsCache is already your current cart items
      const shipping = delivery?.method === "delivery" ? Number(delivery?.shipping_fee_ngn || 0) : 0;
      const discount = 0; // placeholder for later coupon system

      renderBreakdown({ subtotal, shipping, discount });

      // Optional: let the UI paint before redirect (feels smoother)
      await new Promise(requestAnimationFrame);

      const { paymentLink } = await checkoutActiveCart(cartId, delivery);

      activeCartId = null;
      await refreshCart(true);
      closeDrawer();
      window.location.href = paymentLink;

    } catch (err) {
      console.error(err);
      alert(err?.message || "Checkout failed.");
    } finally {
      checkoutBtn.disabled = false;
      checkoutBtn.textContent = "Checkout";
    }
    return;
  }

  // ADD TO CART (guest allowed; login required only at checkout)
  const addBtn = e.target.closest(".addToCart");
  if (addBtn) {
    const product_id = addBtn.dataset.id;
    const price_ngn = Number(addBtn.dataset.price || 0);
    const name = addBtn.dataset.name || "Product";
    const image_url = addBtn.dataset.image || "assets/img/hero-watch.webp";

    // Check auth WITHOUT redirect
    const { data: { user } } = await (await import("./supabaseClient.js")).supabase.auth.getUser();

    // ✅ Guest path: store in localStorage + render drawer
    if (!user) {
      const items = addGuestItem({ product_id, name, price_ngn, image_url }, 1);
      paintGuestCart(items);
      return;
    }

    // ✅ Logged-in path: store in Supabase
    const cartId = await ensureCartReady(false);
    if (!cartId) return;

    try {
      await addToCart(cartId, product_id, price_ngn, 1);
      await refreshCart(true);
    } catch (err) {
      console.error(err);
      alert(err?.message || "Failed to add item to cart.");
    }
    return;
  }

  // Anything below needs a cart row
  const row = e.target.closest(".cart-item");
  if (!row) return;

  // ✅ Guest rows: use localStorage handlers, NOT Supabase
  if (row.dataset.guest === "1") {
    const pid = row.dataset.pid;

    // REMOVE (guest)
    if (e.target.closest(".removeBtn")) {
      const items = removeGuestItem(pid);
      paintGuestCart(items);
      return;
    }

    // QTY +/- (guest)
    const qtyBtn = e.target.closest(".qtyBtn");
    if (qtyBtn) {
      const input = row.querySelector(".qtyInput");
      const current = Number(input?.value || 1);
      const action = qtyBtn.dataset.action;
      const next = action === "inc" ? current + 1 : Math.max(1, current - 1);

      const items = setGuestQty(pid, next);
      paintGuestCart(items);
      return;
    }

    return; // stop here so Supabase code never runs for guest rows
  }

  // Logged-in rows (Supabase cart_items)
  const itemId = row.dataset.item;

  // REMOVE
  if (e.target.closest(".removeBtn")) {
    try {
      await removeItem(itemId);
      await refreshCart(true);
    } catch (err) {
      console.error(err);
      alert(err?.message || "Failed to remove item.");
    }
    return;
  }

  // QTY +/- buttons
  const qtyBtn = e.target.closest(".qtyBtn");
  if (qtyBtn) {
    const input = row.querySelector(".qtyInput");
    const current = Number(input?.value || 1);
    const action = qtyBtn.dataset.action;
    const next = action === "inc" ? current + 1 : Math.max(1, current - 1);

    try {
      await setItemQty(itemId, next);
      await refreshCart(true);
    } catch (err) {
      console.error(err);
      alert(err?.message || "Failed to update quantity.");
    }
  }
});

itemsEl?.addEventListener("change", async (e) => {
  const row = e.target.closest(".cart-item");
  const input = e.target.closest(".qtyInput");
  if (!row || !input) return;

  const next = Math.max(1, Number(input.value || 1));

  // ✅ Guest typing
  if (row.dataset.guest === "1") {
    const pid = row.dataset.pid;
    const items = setGuestQty(pid, next);
    paintGuestCart(items);
    return;
  }

  // ✅ Logged-in typing
  const itemId = row.dataset.item;
  try {
    await setItemQty(itemId, next);
  } catch (err) {
    console.error(err);
    alert(err?.message || "Failed to update quantity.");
  } finally {
    await refreshCart(true);
  }
});

function openDeliveryModal() {
  return new Promise((resolve) => {
    const overlay = document.createElement("div");
    overlay.style.cssText = `
      position:fixed; inset:0; background:rgba(0,0,0,.6);
      display:flex; align-items:center; justify-content:center; z-index:9999; padding:16px;
    `;

    overlay.innerHTML = `
      <div style="max-width:520px; width:100%; background:#111; border:1px solid rgba(255,255,255,.12);
                  border-radius:14px; padding:16px;">
        <h3 style="margin:0 0 10px 0;">Delivery method</h3>

        <label style="display:flex; gap:10px; align-items:center; margin:10px 0;">
          <input type="radio" name="dm" value="pickup" checked />
          <span>In-store pickup (₦0)</span>
        </label>

        <label style="display:flex; gap:10px; align-items:center; margin:10px 0;">
          <input type="radio" name="dm" value="delivery" />
          <span>Deliver to address</span>
        </label>

        <div id="addrBox" style="display:none; margin-top:10px;">
          <p class="muted small" style="margin:0 0 6px 0;">Delivery address</p>
          <textarea id="deliveryAddr" style="width:100%; min-height:90px; padding:10px; border-radius:10px;"></textarea>

          <p class="muted small" style="margin:10px 0 6px 0;">Shipping fee (framework)</p>
          <input id="shipFee" type="number" value="2000" style="width:100%; padding:10px; border-radius:10px;" />
          <p class="muted small" style="margin:6px 0 0 0;">You can later calculate this automatically by city/state.</p>
        </div>

        <div style="display:flex; gap:10px; justify-content:flex-end; margin-top:14px;">
          <button id="cancelDm" class="btn btn-ghost" type="button">Cancel</button>
          <button id="continueDm" class="btn btn-primary" type="button">Continue to payment</button>
        </div>
      </div>
    `;

    document.body.appendChild(overlay);

    const addrBox = overlay.querySelector("#addrBox");
    const radios = overlay.querySelectorAll("input[name='dm']");
    radios.forEach(r => r.addEventListener("change", () => {
      const method = overlay.querySelector("input[name='dm']:checked").value;
      addrBox.style.display = method === "delivery" ? "block" : "none";
    }));

    overlay.querySelector("#cancelDm").onclick = () => {
      overlay.remove();
      resolve(null);
    };

    overlay.querySelector("#continueDm").onclick = () => {
      const method = overlay.querySelector("input[name='dm']:checked").value;
      const address = overlay.querySelector("#deliveryAddr")?.value || "";
      const shipping_fee_ngn = Number(overlay.querySelector("#shipFee")?.value || 0);

      overlay.remove();
      resolve({
        method,
        address,
        shipping_fee_ngn,
      });
    };
  });
}

function calcShippingNGN({ city, state }) {
  // ✅ Framework rules (edit these anytime)
  const normalizedCity = (city || "").trim().toLowerCase();
  const normalizedState = (state || "").trim().toLowerCase();

  // Example: treat "lagos" as local zone
  const isLocal = normalizedState === "lagos" || normalizedCity.includes("lagos");

  if (isLocal) return 2000;
  return 5000;
}

function openDeliveryModalV2() {
  return new Promise((resolve) => {
    const overlay = document.createElement("div");
    overlay.style.cssText = `
      position:fixed; inset:0; background:rgba(0,0,0,.6);
      display:flex; align-items:center; justify-content:center; z-index:9999; padding:16px;
    `;

    overlay.innerHTML = `
      <div style="max-width:560px; width:100%; background:#111; border:1px solid rgba(255,255,255,.12);
                  border-radius:14px; padding:16px;">
        <h3 style="margin:0 0 10px 0;">Delivery method</h3>

        <label style="display:flex; gap:10px; align-items:center; margin:10px 0;">
          <input type="radio" name="dm" value="pickup" checked />
          <span>In-store pickup</span>
        </label>

        <label style="display:flex; gap:10px; align-items:center; margin:10px 0;">
          <input type="radio" name="dm" value="delivery" />
          <span>Deliver to address</span>
        </label>

        <div id="addrBox" style="display:none; margin-top:12px;">
          <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px;">
            <div style="grid-column:1 / -1;">
              <p class="muted small" style="margin:0 0 6px 0;">Street address</p>
              <input id="street" type="text" style="width:100%; padding:10px; border-radius:10px;" placeholder="House no, street, area" />
            </div>
            <div>
              <p class="muted small" style="margin:0 0 6px 0;">City</p>
              <input id="city" type="text" style="width:100%; padding:10px; border-radius:10px;" placeholder="e.g., Ikeja" />
            </div>
            <div>
              <p class="muted small" style="margin:0 0 6px 0;">State</p>
              <input id="state" type="text" style="width:100%; padding:10px; border-radius:10px;" placeholder="e.g., Lagos" />
            </div>
          </div>

          <div style="margin-top:10px; padding:10px; border-radius:10px; border:1px solid rgba(255,255,255,.1);">
            <p class="muted small" style="margin:0;">Estimated shipping fee:</p>
            <p style="margin:6px 0 0 0; font-weight:600;" id="shipFeeText">₦0</p>
          </div>

          <p class="muted small" style="margin:10px 0 0 0;">
            Shipping is calculated automatically (framework). We can refine by zones later.
          </p>
        </div>

        <div style="display:flex; gap:10px; justify-content:flex-end; margin-top:14px;">
          <button id="cancelDm" class="btn btn-ghost" type="button">Cancel</button>
          <button id="continueDm" class="btn btn-primary" type="button">Continue to payment</button>
        </div>
      </div>
    `;

    document.body.appendChild(overlay);

    const addrBox = overlay.querySelector("#addrBox");
    const shipFeeText = overlay.querySelector("#shipFeeText");
    const streetEl = overlay.querySelector("#street");
    const cityEl = overlay.querySelector("#city");
    const stateEl = overlay.querySelector("#state");

    async function updateFee() {
      const fee = await calcShippingFromZones({
        city: cityEl.value,
        state: stateEl.value,
      });
      shipFeeText.textContent = `₦${fee.toLocaleString()}`;
    }

    overlay.querySelectorAll("input[name='dm']").forEach((r) => {
      r.addEventListener("change", async () => {
        const method = overlay.querySelector("input[name='dm']:checked").value;
        addrBox.style.display = method === "delivery" ? "block" : "none";
        if (method === "delivery") await updateFee();
      });
    });

    [cityEl, stateEl].forEach((el) => el.addEventListener("input", () => updateFee()));

    overlay.querySelector("#cancelDm").onclick = () => {
      overlay.remove();
      resolve(null);
    };

    overlay.querySelector("#continueDm").onclick = async () => {
      const method = overlay.querySelector("input[name='dm']:checked").value;

      if (method === "pickup") {
        overlay.remove();
        resolve({ method: "pickup", address: null, shipping_fee_ngn: 0 });
        return;
      }

      const street = (streetEl.value || "").trim();
      const city = (cityEl.value || "").trim();
      const state = (stateEl.value || "").trim();

      if (!street || !city || !state) {
        alert("Please enter street, city, and state for delivery.");
        return;
      }

      const shipping_fee_ngn = await calcShippingFromZones({ city, state });
      const address = `${street}, ${city}, ${state}`;

      overlay.remove();
      resolve({ method: "delivery", address, shipping_fee_ngn });
    };
  });
}

let SHIPPING_ZONES_CACHE = null;

async function loadShippingZones() {
  if (SHIPPING_ZONES_CACHE) return SHIPPING_ZONES_CACHE;

  const { data, error } = await supabase
    .from("shipping_zones")
    .select("state, city, fee_ngn, is_active")
    .eq("is_active", true);

  if (error) throw error;

  // Normalize
  SHIPPING_ZONES_CACHE = (data || []).map(z => ({
    state: (z.state || "").trim().toLowerCase(),
    city: (z.city || "").trim().toLowerCase() || null,
    fee_ngn: Number(z.fee_ngn || 0),
  }));

  return SHIPPING_ZONES_CACHE;
}

// Uses zones: exact city match wins, then state match, then "other"
async function calcShippingFromZones({ city, state }) {
  const zones = await loadShippingZones();

  const c = (city || "").trim().toLowerCase();
  const s = (state || "").trim().toLowerCase();

  // 1) exact city+state
  const exactCity = zones.find(z => z.city && z.city === c && z.state === s);
  if (exactCity) return exactCity.fee_ngn;

  // 2) state default
  const stateDefault = zones.find(z => !z.city && z.state === s);
  if (stateDefault) return stateDefault.fee_ngn;

  // 3) fallback "other"
  const fallback = zones.find(z => !z.city && z.state === "other");
  return fallback ? fallback.fee_ngn : 0;
}

window.addEventListener("load", async () => {
  try {

    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      const items = getGuestCart();
      paintGuestCart(items);
      setBadge(guestCount(items));
    } else {
      const { data: { session } } = await supabase.auth.getSession();
      await migrateGuestCartToUserCart(session);
      await refreshCart(true);
    }

  } catch (err) {
    console.error("Cart preload failed:", err);
  }
});