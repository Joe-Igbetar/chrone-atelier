import { fetchActiveProducts } from "./products-api.js";
import { renderProductCard, slugBrand } from "./render-products.js";

const searchInput = document.getElementById("searchInput");
const sortSelect = document.getElementById("sortSelect");
const chipRow = document.getElementById("chipRow");
const grid = document.getElementById("productGrid");
const resultCount = document.getElementById("resultCount");

let activeBrand = "all";

function rebuildChips(products){
  if (!chipRow) return;
  const map = new Map();
  products.forEach(p => map.set(slugBrand(p.brand), p.brand));

  chipRow.innerHTML = [
    `<button class="chip is-active" data-filter="all">All</button>`,
    ...Array.from(map.entries()).map(([slug, label]) =>
      `<button class="chip" data-filter="${slug}">${label}</button>`
    )
  ].join("");
}

function getCards(){
  return Array.from(grid?.querySelectorAll(".p-card") || []);
}

function matchesBrand(card){
  return activeBrand === "all" || card.dataset.brand === activeBrand;
}

function matchesSearch(card){
  const q = (searchInput?.value || "").trim().toLowerCase();
  if (!q) return true;
  const name = (card.dataset.name || "").toLowerCase();
  const brand = (card.dataset.brand || "").toLowerCase();
  return name.includes(q) || brand.includes(q);
}

function applyVisibility(){
  const cards = getCards();
  let visible = 0;

  cards.forEach(card => {
    const show = matchesBrand(card) && matchesSearch(card);
    card.style.display = show ? "" : "none";
    if (show) visible++;
  });

  if (resultCount) resultCount.textContent = `${visible} item${visible === 1 ? "" : "s"} shown`;
}

function applySort(){
  const cards = getCards();
  const visibleCards = cards.filter(c => c.style.display !== "none");
  const hiddenCards = cards.filter(c => c.style.display === "none");

  const mode = sortSelect?.value || "featured";
  const byName = (a,b) => (a.dataset.name||"").localeCompare(b.dataset.name||"");
  const byPrice = (a,b) => Number(a.dataset.price||0) - Number(b.dataset.price||0);

  if (mode === "name-asc") visibleCards.sort(byName);
  if (mode === "name-desc") visibleCards.sort((a,b) => byName(b,a));
  if (mode === "price-asc") visibleCards.sort(byPrice);
  if (mode === "price-desc") visibleCards.sort((a,b) => byPrice(b,a));

  [...visibleCards, ...hiddenCards].forEach(card => grid.appendChild(card));
}

chipRow?.addEventListener("click", (e) => {
  const btn = e.target.closest(".chip");
  if (!btn) return;

  chipRow.querySelectorAll(".chip").forEach(c => c.classList.remove("is-active"));
  btn.classList.add("is-active");

  activeBrand = btn.dataset.filter || "all";
  applyVisibility();
  applySort();
});

searchInput?.addEventListener("input", () => { applyVisibility(); applySort(); });
sortSelect?.addEventListener("change", applySort);

async function init(){
  if (!grid) return;
  grid.innerHTML = `<div class="muted">Loading products…</div>`;

  try{
    const products = await fetchActiveProducts();
    rebuildChips(products);
    grid.innerHTML = products.map(renderProductCard).join("");
    applyVisibility();
    applySort();
  } catch (err){
    grid.innerHTML = `<div class="muted">Failed to load products.</div>`;
    console.error(err);
  }
}

init();