import { fetchActiveProducts } from "./products-api.js";
import { renderProductCard } from "./render-products.js";

const grid = document.getElementById("homeProductGrid");
const msg = document.getElementById("homeProductMsg");

async function init(){
  if (!grid) return;

  grid.innerHTML = `<div class="muted">Loading latest arrivals…</div>`;

  try{
    const products = await fetchActiveProducts();
    const latest = products.slice(0, 7);

    if (!latest.length){
      grid.innerHTML = "";
      if (msg) msg.textContent = "No products yet. Add products from admin.";
      return;
    }

    grid.innerHTML = latest.map(renderProductCard).join("");
    if (msg) msg.textContent = "";
  } catch (err){
    console.error(err);
    grid.innerHTML = "";
    if (msg) msg.textContent = "Failed to load products.";
  }
}

init();