import { supabase } from "../scripts/supabaseClient.js";

const BUCKET = "product-images";

/* =========================
   DOM
========================= */
const logoutBtn = document.getElementById("logoutBtn");
const productListEl = document.getElementById("productList");
const listMsgEl = document.getElementById("listMsg");

/* =========================
   UTIL
========================= */
function msg(el, text = "", err = false) {
  if (!el) return;
  el.textContent = text;
  el.style.color = err ? "crimson" : "";
}

function esc(s) {
  return String(s ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function toNumber(v) {
  const n = Number(String(v ?? "").replaceAll(",", "").trim());
  return Number.isFinite(n) ? n : NaN;
}

function supaErr(e) {
  return (
    e?.message ||
    e?.details ||
    e?.hint ||
    e?.error_description ||
    JSON.stringify(e, null, 2) ||
    "Unknown error"
  );
}

/* =========================
   AUTH
========================= */
async function requireAdmin() {
  const { data } = await supabase.auth.getUser();
  const user = data?.user;
  if (!user) {
    window.location.href = "../login.html";
    return;
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();

  if (!profile || profile.role?.trim().toLowerCase() !== "admin") {
    alert("Access denied.");
    window.location.href = "../account.html";
  }
}

logoutBtn?.addEventListener("click", async () => {
  await supabase.auth.signOut();
  window.location.href = "../login.html";
});

/* =========================
   FETCH
========================= */
async function fetchProducts() {
  const { data, error } = await supabase
    .from("products")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) throw error;
  return data || [];
}

async function fetchImages(pid) {
  const { data, error } = await supabase
    .from("product_images")
    .select("*")
    .eq("product_id", pid)
    .order("is_primary", { ascending: false })
    .order("sort_order", { ascending: true });

  if (error) throw error;
  return data || [];
}

/* =========================
   IMAGE OPS
========================= */
async function uploadImage(pid, file, makePrimary) {
  const ext = file.name.split(".").pop() || "jpg";
  const path = `${pid}/${crypto.randomUUID()}.${ext}`;

  const { error: upErr } = await supabase.storage
    .from(BUCKET)
    .upload(path, file);

  if (upErr) throw upErr;

  const { data } = supabase.storage.from(BUCKET).getPublicUrl(path);
  const url = data?.publicUrl;
  if (!url) throw new Error("No public URL");

  if (makePrimary) {
    await supabase
      .from("product_images")
      .update({ is_primary: false })
      .eq("product_id", pid)
      .eq("is_primary", true);
  }

  const { error: insErr } = await supabase
    .from("product_images")
    .insert({
      product_id: pid,
      image_url: url,
      storage_path: path,
      is_primary: makePrimary,
      sort_order: 0,
    });

  if (insErr) throw insErr;
}

async function setPrimary(pid, imgId) {
  await supabase
    .from("product_images")
    .update({ is_primary: false })
    .eq("product_id", pid);

  await supabase
    .from("product_images")
    .update({ is_primary: true })
    .eq("id", imgId);
}

async function deleteImage(row) {
  await supabase.from("product_images").delete().eq("id", row.id);
  if (row.storage_path) {
    await supabase.storage.from(BUCKET).remove([row.storage_path]);
  }
}

/* =========================
   RENDER
========================= */
function cardHTML(p, images) {
  const primary = images.find(i => i.is_primary) || images[0];
  const primarySrc = primary?.image_url || "";

  const imgs = images.map(i => `
    <div style="display:flex;justify-content:space-between;align-items:center;">
      <img src="${esc(i.image_url)}" style="width:60px;height:60px;object-fit:cover;border-radius:8px;">
      <div>
        ${!i.is_primary ? `<button data-action="primary" data-pid="${p.id}" data-img="${i.id}">Primary</button>` : ""}
        <button data-action="delimg" data-pid="${p.id}" data-img="${i.id}">Delete</button>
      </div>
    </div>
  `).join("");

  return `
  <div data-product="${p.id}" style="border:1px solid #333;padding:16px;border-radius:12px;">
    <div style="display:flex;gap:20px;">
      <img src="${esc(primarySrc)}" style="width:120px;height:120px;object-fit:cover;border-radius:12px;">
      <div style="flex:1;">
        <input data-field="name" value="${esc(p.name)}">
        <input data-field="brand" value="${esc(p.brand || "")}">
        <input data-field="price" value="${esc(p.price_ngn)}">
        <input data-field="stock" value="${esc(p.stock)}">
        <textarea data-field="description">${esc(p.description || "")}</textarea>

        <div style="margin-top:10px;">
          <button data-action="save" data-pid="${p.id}">Save</button>
          <button data-action="delete-product" data-pid="${p.id}" style="color:red;">Delete Product</button>
        </div>

        <div style="margin-top:10px;">
          <input type="file" multiple data-field="images">
        </div>

        <div style="margin-top:10px;">${imgs}</div>

        <p data-field="status"></p>
      </div>
    </div>
  </div>
  `;
}

async function renderAll() {
  msg(listMsgEl, "Loading...");
  const products = await fetchProducts();
  const html = [];

  for (const p of products) {
    const images = await fetchImages(p.id);
    html.push(cardHTML(p, images));
  }

  productListEl.innerHTML = html.join("");
  msg(listMsgEl, "");
}

/* =========================
   TOP ADD PRODUCT
========================= */
const addBtn = document.getElementById("addBtn");
const nameEl = document.getElementById("name");
const brandEl = document.getElementById("brand");
const priceEl = document.getElementById("price");
const stockEl = document.getElementById("stock");
const descriptionEl = document.getElementById("description");
const imageFileEl = document.getElementById("imageFile");

addBtn?.addEventListener("click", async () => {
  try {
    if (!nameEl?.value.trim()) throw new Error("Product name is required.");
    const price = Number(priceEl?.value);
    const stock = Number(stockEl?.value);

    if (!Number.isFinite(price)) throw new Error("Invalid price.");
    if (!Number.isFinite(stock)) throw new Error("Invalid stock.");

    // 1️⃣ Create product
    const { data: created, error } = await supabase
      .from("products")
      .insert({
        name: nameEl.value.trim(),
        brand: brandEl?.value.trim() || null,
        price_ngn: price,
        stock: stock,
        description: descriptionEl?.value.trim() || null,
        is_active: true
      })
      .select("id")
      .single();

    if (error) throw error;

    // 2️⃣ Upload images (if any)
    const files = Array.from(imageFileEl?.files || []);
    let first = true;

    for (const file of files) {
      await uploadImage(created.id, file, first);
      first = false;
    }

    // 3️⃣ Clear inputs
    nameEl.value = "";
    brandEl.value = "";
    priceEl.value = "";
    stockEl.value = "";
    descriptionEl.value = "";
    if (imageFileEl) imageFileEl.value = "";

    await renderAll();

  } catch (err) {
    alert(err?.message || "Add product failed.");
    console.error(err);
  }
});

/* =========================
   EVENTS
========================= */
productListEl?.addEventListener("click", async (e) => {
  const btn = e.target.closest("button[data-action]");
  if (!btn) return;

  const action = btn.dataset.action;
  const pid = btn.dataset.pid;
  const imgId = btn.dataset.img;

  const card = document.querySelector(`[data-product="${pid}"]`);
  const status = card.querySelector("[data-field='status']");

  try {

    if (action === "save") {
      const name = card.querySelector("[data-field='name']").value.trim();
      const brand = card.querySelector("[data-field='brand']").value.trim();
      const price = toNumber(card.querySelector("[data-field='price']").value);
      const stock = toNumber(card.querySelector("[data-field='stock']").value);
      const description = card.querySelector("[data-field='description']").value.trim();

      if (!name) throw new Error("Name required");
      if (!Number.isFinite(price)) throw new Error("Invalid price");
      if (!Number.isFinite(stock)) throw new Error("Invalid stock");

      const { error } = await supabase
        .from("products")
        .update({ name, brand, price_ngn: price, stock, description })
        .eq("id", pid);

      if (error) throw error;

      msg(status, "Saved");
      await renderAll();
    }

    if (action === "delete-product") {
      if (!confirm("Delete this product permanently?")) return;

      const { error } = await supabase
        .from("products")
        .delete()
        .eq("id", pid);

      if (error) throw error;

      await renderAll();
    }

    if (action === "primary") {
      await setPrimary(pid, imgId);
      await renderAll();
    }

    if (action === "delimg") {
      const { data } = await supabase
        .from("product_images")
        .select("*")
        .eq("id", imgId)
        .single();

      await deleteImage(data);
      await renderAll();
    }

  } catch (err) {
    console.error(err);
    msg(status, supaErr(err), true);
  }
});

productListEl?.addEventListener("change", async (e) => {
  const input = e.target.closest("input[type='file']");
  if (!input) return;

  const card = input.closest("[data-product]");
  const pid = card.dataset.product;
  const status = card.querySelector("[data-field='status']");
  const files = Array.from(input.files);

  try {
    let first = true;
    for (const f of files) {
      await uploadImage(pid, f, first);
      first = false;
    }

    input.value = "";
    await renderAll();
  } catch (err) {
    console.error(err);
    msg(status, supaErr(err), true);
  }
});

/* =========================
   INIT
========================= */
(async () => {
  await requireAdmin();
  await renderAll();
})();