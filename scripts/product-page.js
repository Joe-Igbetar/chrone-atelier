import { supabase } from "./supabaseClient.js";
import { moneyNGN } from "./render-products.js";
import { renderProductCard } from "./render-products.js";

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

})();