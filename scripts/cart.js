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
  guestSubtotal, guestCount
} from "./guest-cart.js";

const drawer = document.getElementById("cartDrawer");
const itemsEl = document.getElementById("cartItems");
const subtotalEl = document.getElementById("cartSubtotal");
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

/**
 * One click handler for the whole page.
 * IMPORTANT: we DO NOT open the cart on every click.
 */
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

      const orderId = await checkoutActiveCart(cartId);

      activeCartId = null;
      await refreshCart(true);
      closeDrawer();

      window.location.href = `account.html?order=${orderId}`;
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

window.addEventListener("load", async () => {
  try {
    const { data: { user } } = await (await import("./supabaseClient.js")).supabase.auth.getUser();
    if (!user) {
      paintGuestCart(getGuestCart());
    } else {
      await refreshCart(true);
    }
  } catch (err) {
    console.error("Cart preload failed:", err);
  }
});