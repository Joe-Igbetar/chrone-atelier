// scripts/admin-products.js
import { supabase } from "./supabaseClient.js";
import { uploadProductImage } from "./storage.js";

// ----- Form fields -----
const nameInput = document.getElementById("name");
const brandInput = document.getElementById("brand");
const priceInput = document.getElementById("price");
const stockInput = document.getElementById("stock");
const descInput = document.getElementById("description");
const imageFile = document.getElementById("imageFile"); // optional: main form image input (if you have it)

// ----- Buttons / UI -----
const addBtn = document.getElementById("addBtn");
const updateBtn = document.getElementById("updateBtn");
const cancelEditBtn = document.getElementById("cancelEditBtn");
const formTitle = document.getElementById("formTitle");
const msg = document.getElementById("msg");
const productList = document.getElementById("productList");

// ----- Admin guard -----
async function ensureAdmin() {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    window.location.href = "../login.html";
    return false;
  }

  const { data, error } = await supabase
    .from("profiles")
    .select("role")
    .eq("user_id", user.id)
    .single();

  if (error || !data || data.role !== "admin") {
    alert("Access denied.");
    window.location.href = "../index.html";
    return false;
  }

  return true;
}

// ----- Helpers -----
let editingId = null;

function setMessage(text) {
  if (msg) msg.textContent = text || "";
}

function readForm() {
  return {
    name: nameInput?.value.trim() || "",
    brand: brandInput?.value.trim() || "",
    price_ngn: Number(priceInput?.value || 0),
    stock: Number(stockInput?.value || 0),
    description: descInput?.value.trim() || "",
  };
}

function clearForm() {
  if (nameInput) nameInput.value = "";
  if (brandInput) brandInput.value = "";
  if (priceInput) priceInput.value = "";
  if (stockInput) stockInput.value = "";
  if (descInput) descInput.value = "";
  if (imageFile) imageFile.value = "";
}

function enterAddMode() {
  editingId = null;
  if (formTitle) formTitle.textContent = "Add Product";
  if (addBtn) addBtn.style.display = "";
  if (updateBtn) updateBtn.style.display = "none";
  if (cancelEditBtn) cancelEditBtn.style.display = "none";
  clearForm();
  setMessage("");
}

function enterEditMode(product) {
  editingId = product.id;
  if (formTitle) formTitle.textContent = "Edit Product";
  if (addBtn) addBtn.style.display = "none";
  if (updateBtn) updateBtn.style.display = "";
  if (cancelEditBtn) cancelEditBtn.style.display = "";

  if (nameInput) nameInput.value = product.name || "";
  if (brandInput) brandInput.value = product.brand || "";
  if (priceInput) priceInput.value = product.price_ngn ?? "";
  if (stockInput) stockInput.value = product.stock ?? "";
  if (descInput) descInput.value = product.description || "";
  if (imageFile) imageFile.value = "";

  setMessage("Editing mode: update fields and click Update Product.");
}

// ----- Render products + image manager -----
async function loadProducts() {
  const { data, error } = await supabase
    .from("products")
    .select(`
      id, name, brand, price_ngn, stock, is_active, created_at, description,
      product_images ( url, sort_order )
    `)
    .order("created_at", { ascending: false });

  if (error) {
    console.error(error);
    setMessage(error.message);
    return;
  }

  if (!productList) return;

  productList.innerHTML = (data || []).map(p => {
    const imgs = (p.product_images || []).slice().sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));
    const primary = imgs[0]?.url || "";

    return `
      <div class="auth-card" style="margin-top:10px;">
        <div style="display:flex; gap:12px; align-items:flex-start;">
          <div style="width:72px; height:72px; border:1px solid rgba(255,255,255,.10); border-radius:14px; overflow:hidden; flex:0 0 auto; background:rgba(255,255,255,.02);">
            ${primary ? `<img src="${primary}" alt="" style="width:100%; height:100%; object-fit:cover;">` : ""}
          </div>

          <div style="flex:1;">
            <strong>${p.name}</strong>
            <div class="muted small">${p.brand} • ₦ ${Number(p.price_ngn || 0).toLocaleString()}</div>
            <div class="muted small">Stock: ${p.stock} • Active: ${p.is_active ? "Yes" : "No"}</div>
          </div>
        </div>

        <div style="margin-top:10px; display:flex; gap:10px; flex-wrap:wrap;">
          <button class="btn btn-ghost editBtn"
            data-id="${p.id}"
            data-name="${encodeURIComponent(p.name || "")}"
            data-brand="${encodeURIComponent(p.brand || "")}"
            data-price="${p.price_ngn || 0}"
            data-stock="${p.stock || 0}"
            data-description="${encodeURIComponent(p.description || "")}"
            type="button">Edit</button>

          <button class="btn btn-ghost toggleBtn"
            data-id="${p.id}"
            data-active="${p.is_active ? "1" : "0"}"
            type="button">${p.is_active ? "Deactivate" : "Activate"}</button>

          <button class="btn btn-ghost deleteBtn"
            data-id="${p.id}" type="button">Delete</button>
        </div>

        <!-- Image Manager -->
        <div style="margin-top:14px; border-top:1px solid rgba(255,255,255,.10); padding-top:12px;">
          <div class="panel-title" style="margin-bottom:10px;">Images</div>

          <div style="display:flex; gap:10px; flex-wrap:wrap; align-items:center;">
            <input class="input imageUpload" type="file" accept="image/*" data-product="${p.id}" style="max-width:260px;">
            <button class="btn btn-primary uploadImgBtn" type="button" data-product="${p.id}">Upload</button>
            <span class="muted small">Upload adds a new image row. Use “Make primary” to set the thumbnail.</span>
          </div>

          <div style="display:flex; gap:10px; flex-wrap:wrap; margin-top:12px;">
            ${imgs.length ? imgs.map(img => `
              <div style="width:92px;">
                <div style="width:92px; height:92px; border-radius:14px; overflow:hidden; border:1px solid rgba(255,255,255,.10); background:rgba(255,255,255,.02);">
                  <img src="${img.url}" alt="" style="width:100%; height:100%; object-fit:cover;">
                </div>
                <div style="display:flex; gap:8px; margin-top:8px; flex-wrap:wrap;">
                  <button class="btn btn-ghost makePrimaryBtn" type="button"
                    data-product="${p.id}" data-url="${encodeURIComponent(img.url)}">
                    ${img.sort_order === 0 ? "Primary" : "Make primary"}
                  </button>
                  <button class="btn btn-ghost delImgBtn" type="button"
                    data-product="${p.id}" data-url="${encodeURIComponent(img.url)}">
                    Delete
                  </button>
                </div>
              </div>
            `).join("") : `<p class="muted small">No images yet.</p>`}
          </div>
        </div>
      </div>
    `;
  }).join("");
}

// ----- Add product -----
addBtn?.addEventListener("click", async () => {
  setMessage("Adding...");
  try {
    const payload = readForm();
    const file = imageFile?.files?.[0];

    if (!payload.name || !payload.brand) {
      setMessage("Name and brand are required.");
      return;
    }

    const { data: inserted, error: insertErr } = await supabase
      .from("products")
      .insert({ ...payload, is_active: true })
      .select("id")
      .single();

    if (insertErr) throw insertErr;

    const productId = inserted.id;

    // optional image upload from main form input
    if (file) {
      setMessage("Uploading image...");
      const publicUrl = await uploadProductImage(file, productId);

      const { error: imgErr } = await supabase
        .from("product_images")
        .insert({ product_id: productId, url: publicUrl, sort_order: 0 });

      if (imgErr) throw imgErr;
    }

    setMessage("Product added.");
    clearForm();
    await loadProducts();
  } catch (err) {
    console.error(err);
    setMessage(err?.message || "Failed to add product.");
  }
});

// ----- Update product -----
updateBtn?.addEventListener("click", async () => {
  if (!editingId) {
    setMessage("No product selected for editing.");
    return;
  }

  setMessage("Updating...");
  try {
    const payload = readForm();
    const file = imageFile?.files?.[0];

    if (!payload.name || !payload.brand) {
      setMessage("Name and brand are required.");
      return;
    }

    const { error: updErr } = await supabase
      .from("products")
      .update(payload)
      .eq("id", editingId);

    if (updErr) throw updErr;

    // optional new image upload from main form input: adds as new primary
    if (file) {
      setMessage("Uploading new image...");

      const publicUrl = await uploadProductImage(file, editingId);

      // bump existing primary (if any) to sort_order=1
      await supabase
        .from("product_images")
        .update({ sort_order: 1 })
        .eq("product_id", editingId)
        .eq("sort_order", 0);

      const { error: imgErr } = await supabase
        .from("product_images")
        .insert({ product_id: editingId, url: publicUrl, sort_order: 0 });

      if (imgErr) throw imgErr;
    }

    setMessage("Product updated.");
    enterAddMode();
    await loadProducts();
  } catch (err) {
    console.error(err);
    setMessage(err?.message || "Failed to update product.");
  }
});

cancelEditBtn?.addEventListener("click", enterAddMode);

// ----- List actions (Edit / Activate / Delete / Upload / Make Primary / Delete Image) -----
productList?.addEventListener("click", async (e) => {
  // EDIT
  const edit = e.target.closest(".editBtn");
  if (edit) {
    const product = {
      id: edit.dataset.id,
      name: decodeURIComponent(edit.dataset.name || ""),
      brand: decodeURIComponent(edit.dataset.brand || ""),
      price_ngn: Number(edit.dataset.price || 0),
      stock: Number(edit.dataset.stock || 0),
      description: decodeURIComponent(edit.dataset.description || ""),
    };
    enterEditMode(product);
    return;
  }

  // ACTIVATE / DEACTIVATE
  const toggle = e.target.closest(".toggleBtn");
  if (toggle) {
    const id = toggle.dataset.id;
    const isActive = toggle.dataset.active === "1";
    const next = !isActive;

    const { error } = await supabase
      .from("products")
      .update({ is_active: next })
      .eq("id", id);

    if (error) {
      alert(error.message);
      return;
    }

    if (editingId === id) enterAddMode();
    await loadProducts();
    return;
  }

  // DELETE PRODUCT
  const del = e.target.closest(".deleteBtn");
  if (del) {
    const id = del.dataset.id;
    const ok = confirm("Delete this product permanently?");
    if (!ok) return;

    const { error } = await supabase
      .from("products")
      .delete()
      .eq("id", id);

    if (error) {
      alert(error.message);
      return;
    }

    if (editingId === id) enterAddMode();
    await loadProducts();
    return;
  }

  // UPLOAD IMAGE (per-product input)
  const uploadBtn = e.target.closest(".uploadImgBtn");
  if (uploadBtn) {
    const productId = uploadBtn.dataset.product;
    const input = productList.querySelector(`.imageUpload[data-product="${productId}"]`);
    const file = input?.files?.[0];

    if (!file) {
      alert("Choose an image first.");
      return;
    }

    try {
      setMessage("Uploading image...");
      const publicUrl = await uploadProductImage(file, productId);

      const { error } = await supabase
        .from("product_images")
        .insert({ product_id: productId, url: publicUrl, sort_order: 999 });

      if (error) throw error;

      setMessage("Image uploaded.");
      await loadProducts();
    } catch (err) {
      console.error(err);
      alert(err?.message || "Upload failed.");
    }

    return;
  }

  // MAKE PRIMARY
  const primaryBtn = e.target.closest(".makePrimaryBtn");
  if (primaryBtn) {
    const productId = primaryBtn.dataset.product;
    const url = decodeURIComponent(primaryBtn.dataset.url || "");

    try {
      setMessage("Setting primary...");

      // bump any current primary to sort_order=1
      const { error: bumpErr } = await supabase
        .from("product_images")
        .update({ sort_order: 1 })
        .eq("product_id", productId)
        .eq("sort_order", 0);

      if (bumpErr) throw bumpErr;

      // set selected image to primary
      const { error } = await supabase
        .from("product_images")
        .update({ sort_order: 0 })
        .eq("product_id", productId)
        .eq("url", url);

      if (error) throw error;

      setMessage("Primary image updated.");
      await loadProducts();
    } catch (err) {
      console.error(err);
      alert(err?.message || "Failed to set primary.");
    }

    return;
  }

  // DELETE IMAGE (DB row only)
  const delImgBtn = e.target.closest(".delImgBtn");
  if (delImgBtn) {
    const productId = delImgBtn.dataset.product;
    const url = decodeURIComponent(delImgBtn.dataset.url || "");

    const ok = confirm("Delete this image?");
    if (!ok) return;

    try {
      setMessage("Deleting image...");

      const { error } = await supabase
        .from("product_images")
        .delete()
        .eq("product_id", productId)
        .eq("url", url);

      if (error) throw error;

      setMessage("Image deleted.");
      await loadProducts();
    } catch (err) {
      console.error(err);
      alert(err?.message || "Failed to delete image.");
    }

    return;
  }
});

// ----- Init -----
(async () => {
  const ok = await ensureAdmin();
  if (!ok) return;
  enterAddMode();
  await loadProducts();
})();