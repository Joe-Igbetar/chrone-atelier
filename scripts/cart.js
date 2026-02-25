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

const drawer = document.getElementById("cartDrawer");
const itemsEl = document.getElementById("cartItems");
const subtotalEl = document.getElementById("cartSubtotal");
const badgeEl = document.getElementById("cartBadge");

let activeCartId = null;
let lastItemsCache = [];
let lastFocusEl = null;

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
  return product?.product_images?.[0]?.url || "assets/img/hero-watch.webp";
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
    if (badgeEl) badgeEl.textContent = "0";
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
    await refreshCart(true);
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

  // ADD TO CART (keep this opening behavior; it’s nice UX)
  const addBtn = e.target.closest(".addToCart");
  if (addBtn) {
    const productId = addBtn.dataset.id;
    const price = Number(addBtn.dataset.price || 0);

    const cartId = await ensureCartReady(false);
    if (!cartId) return;

    try {
      await addToCart(cartId, productId, price, 1);
      await refreshCart(true);

      lastFocusEl = document.activeElement;
      openDrawer();
    } catch (err) {
      console.error(err);
      alert(err?.message || "Failed to add item to cart.");
    }
    return;
  }

  // Anything below needs a cart row
  const row = e.target.closest(".cart-item");
  if (!row) return;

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

// Manual qty typing
itemsEl?.addEventListener("change", async (e) => {
  const row = e.target.closest(".cart-item");
  const input = e.target.closest(".qtyInput");
  if (!row || !input) return;

  const itemId = row.dataset.item;
  const next = Number(input.value || 1);

  try {
    await setItemQty(itemId, next);
  } catch (err) {
    console.error(err);
    alert(err?.message || "Failed to update quantity.");
  } finally {
    await refreshCart(true);
  }
});

// Preload badge/cart
window.addEventListener("load", async () => {
  try {
    await refreshCart(true);
  } catch (err) {
    console.error("Cart preload failed:", err);
  }
});