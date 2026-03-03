import { supabase } from "./supabaseClient.js";
import { moneyNGN } from "./render-products.js";
import { renderProductCard } from "./render-products.js";
import { checkoutActiveCart } from "./checkout-api.js";

const brandEl = document.getElementById("pBrand");
const nameEl = document.getElementById("pName");
const priceEl = document.getElementById("pPrice");
const descEl = document.getElementById("pDesc");
const stockEl = document.getElementById("pStock");

const mainImg = document.getElementById("mainImg");
const thumbs = document.getElementById("thumbs");
const addBtn = document.getElementById("addToCartBtn");

function getProductId(){
  return new URLSearchParams(window.location.search).get("id");
}

function setMain(src, alt, animate = true){
  if (!mainImg) return;

  if (!animate){
    // Direct set (used for initial load)
    mainImg.src = src;
    mainImg.alt = alt || "Product image";
    mainImg.style.opacity = "1";
    return;
  }

  // smooth fade swap (used for thumbnail clicks)
  mainImg.classList.add("fade-out");
  setTimeout(() => {
    mainImg.src = src;
    mainImg.alt = alt || "Product image";
    mainImg.classList.remove("fade-out");
  }, 120);
}

function renderThumbs(images, name){
  if (!thumbs) return;
  thumbs.innerHTML = "";

  images.forEach((img, idx) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "thumb" + (idx === 0 ? " is-active" : "");
    btn.dataset.src = img.image_url;

    btn.innerHTML = `<img src="${img.image_url}" alt="Thumbnail">`;

    btn.addEventListener("click", () => {
      thumbs.querySelectorAll(".thumb").forEach(t => t.classList.remove("is-active"));
      btn.classList.add("is-active");
      setMain(img.image_url, name);
    });

    thumbs.appendChild(btn);
  });
}



async function fetchProduct(id){
  const { data, error } = await supabase
    .from("products")
    .select(`
      id, name, brand, price_ngn, description, stock, is_active,
      product_images ( image_url, is_primary, sort_order )
    `)
    .eq("id", id)
    .single();

  if (error) throw error;
  return data;
}

(async function init(){
  const id = getProductId();
  if (!id) return;

  try{
    const p = await fetchProduct(id);

    if (brandEl) brandEl.textContent = p.brand || "Brand";
    if (nameEl) nameEl.textContent = p.name || "Product";
    if (priceEl) priceEl.textContent = moneyNGN(p.price_ngn);
    if (descEl) descEl.textContent = p.description || "";

    if (stockEl){
      stockEl.textContent = p.stock > 0 ? `In stock • ${p.stock} available` : "Out of stock";
    }

    if (addBtn){
      addBtn.dataset.id = p.id;
      addBtn.dataset.name = p.name;
      addBtn.dataset.price = Number(p.price_ngn || 0);
      addBtn.classList.add("addToCart");

      const canBuy = (p.is_active === true) && (Number(p.stock) > 0);
      addBtn.disabled = !canBuy;
      addBtn.textContent = canBuy ? "Add to cart" : "Out of stock";
    }

    const images = (p.product_images || [])
      .slice()
      .sort((a, b) =>
        (b.is_primary === true) - (a.is_primary === true) ||
        (a.sort_order ?? 0) - (b.sort_order ?? 0)
      );

    const checkoutNowBtn = document.getElementById("openCart2");

    checkoutNowBtn?.addEventListener("click", async () => {
      try {
        // must be logged in to pay
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) {
          sessionStorage.setItem("postAuthAction", "buy_now");
          sessionStorage.setItem("postAuthReturn", window.location.href);
          window.location.href = "login.html";
          return;
        }

        // ask delivery method
        const delivery = await openDeliveryModalV2();
        if (!delivery) return;

        // create a fresh cart + add this single item
        const { data: cart, error: cartErr } = await supabase
          .from("carts")
          .insert({ user_id: user.id, status: "active" })
          .select("id")
          .single();

        if (cartErr) throw cartErr;

        const { error: itemErr } = await supabase
          .from("cart_items")
          .insert({
            cart_id: cart.id,
            product_id: p.id,
            qty: 1,
            unit_price_ngn: Number(p.price_ngn || 0),
          });

        if (itemErr) throw itemErr;

        // go to Flutterwave
        const { paymentLink } = await checkoutActiveCart(cart.id, delivery);
        window.location.href = paymentLink;

      } catch (err) {
        console.error(err);
        alert(err?.message || "Checkout failed.");
      }
    });

    if (images.length){
      setMain(images[0].image_url, p.name, false); // no animation on first load
      renderThumbs(images, p.name);
    } else {
      setMain("assets/img/hero-watch.webp", p.name);
      if (thumbs) thumbs.innerHTML = `<p class="muted small">No images available.</p>`;
    }

    await loadRelatedProducts(p);

  } catch(err){
    console.error(err);
  }

  async function loadRelatedProducts(current){
    const grid = document.getElementById("relatedGrid");
    const msg = document.getElementById("relatedMsg");
    if (!grid) return;

    const brand = current.brand || "";
    if (!brand){
      msg && (msg.textContent = "No related products.");
      return;
    }

    const { data, error } = await supabase
      .from("products")
      .select(`
        id, name, brand, description, price_ngn, stock, is_active,
        product_images ( image_url, is_primary,sort_order )
      `)
      .eq("is_active", true)
      .eq("brand", brand)
      .neq("id", current.id)
      .order("created_at", { ascending: false })
      .limit(6);

    if (error){
      console.error(error);
      msg && (msg.textContent = "Failed to load recommendations.");
      return;
    }

    if (!data?.length){
      grid.innerHTML = `<p class="muted">No related products found.</p>`;
      return;
    }

    // sort images for each product (so card uses primary image first)
    data.forEach(p => {
      p.product_images = (p.product_images || []).sort((a, b) =>
        (b.is_primary === true) - (a.is_primary === true) ||
        (a.sort_order ?? 0) - (b.sort_order ?? 0)
      );
    });

    grid.innerHTML = data.map(renderProductCard).join("");
    msg && (msg.textContent = "");
  }

let SHIPPING_ZONES_CACHE = null;

async function loadShippingZones() {
  if (SHIPPING_ZONES_CACHE) return SHIPPING_ZONES_CACHE;

  const { data, error } = await supabase
    .from("shipping_zones")
    .select("state, city, fee_ngn, is_active")
    .eq("is_active", true);

  if (error) throw error;

  SHIPPING_ZONES_CACHE = (data || []).map(z => ({
    state: (z.state || "").trim().toLowerCase(),
    city: (z.city || "").trim().toLowerCase() || null,
    fee_ngn: Number(z.fee_ngn || 0),
  }));

  return SHIPPING_ZONES_CACHE;
}

// exact city+state wins, then state default, then "other"
async function calcShippingFromZones({ city, state }) {
  const zones = await loadShippingZones();

  const c = (city || "").trim().toLowerCase();
  const s = (state || "").trim().toLowerCase();

  const exactCity = zones.find(z => z.city && z.city === c && z.state === s);
  if (exactCity) return exactCity.fee_ngn;

  const stateDefault = zones.find(z => !z.city && z.state === s);
  if (stateDefault) return stateDefault.fee_ngn;

  const fallback = zones.find(z => !z.city && z.state === "other");
  return fallback ? fallback.fee_ngn : 0;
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
      const fee = await calcShippingFromZones({ city: cityEl.value, state: stateEl.value });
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

})();