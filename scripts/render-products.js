// scripts/render-products.js

export function moneyNGN(n){
  const num = Number(n || 0);
  return num > 0 ? `₦ ${num.toLocaleString()}` : "₦ —";
}

function escapeHtml(s = ""){
  return String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

export function slugBrand(brand = ""){
  return brand
    .toLowerCase()
    .trim()
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9-]/g, "");
}

export function renderProductCard(p){
  const id = escapeHtml(p.id);
  const name = escapeHtml(p.name);
  const brandSlug = escapeHtml(slugBrand(p.brand));
  const desc = escapeHtml(p.description || "");
  const price = Number(p.price_ngn || 0);

  const stock = Number(p.stock ?? 0);
  const isActive = (p.is_active !== false);
  const isOut = (!isActive) || (stock <= 0);

  const imgUrl = escapeHtml(
    (p.product_images?.[0]?.url) || "assets/img/hero-watch.webp"
  );

  return `
    <article class="p-card"
      data-brand="${brandSlug}"
      data-name="${name}"
      data-price="${price}">
      <a class="p-media" href="product.html?id=${id}">
        <img src="${imgUrl}" alt="${name}">
        ${isOut ? `<div class="p-badge">OUT OF STOCK</div>` : ``}
      </a>
      <div class="p-body">
        <div class="p-top">
          <h3 class="p-name">${name}</h3>
          <p class="p-price">${moneyNGN(price)}</p>
        </div>
        <p class="p-desc muted">${desc}</p>
        <div class="p-actions">
          <button class="btn btn-ghost addToCart"
            data-id="${id}"
            data-name="${name}"
            data-price="${price}"
            type="button"
            ${isOut ? "disabled" : ""}>
            ${isOut ? "Unavailable" : "Add to cart"}
          </button>
          <a class="btn btn-primary" href="product.html?id=${id}">View</a>
        </div>
      </div>
    </article>
  `;
}