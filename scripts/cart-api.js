// scripts/cart-api.js
import { supabase } from "./supabaseClient.js";

export async function requireUserOrRedirect(){
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    window.location.href = "login.html";
    return null;
  }
  return user;
}

export async function getOrCreateActiveCart(userId){
  // Try get existing active cart
  const { data: existing, error: selErr } = await supabase
    .from("carts")
    .select("id")
    .eq("user_id", userId)
    .eq("status", "active")
    .limit(1)
    .maybeSingle();

  if (selErr) throw selErr;
  if (existing?.id) return existing.id;

  // Create one
  const { data: created, error: insErr } = await supabase
    .from("carts")
    .insert({ user_id: userId, status: "active" })
    .select("id")
    .single();

  if (insErr) throw insErr;
  return created.id;
}

export async function fetchCartItems(cartId){
  const { data, error } = await supabase
    .from("cart_items")
    .select(`
      id, qty, unit_price_ngn,
      product:products (
        id, name, brand, stock,
        product_images ( image_url, is_primary, sort_order )
      )
    `)
    .eq("cart_id", cartId)
    .order("created_at", { ascending: false });

  if (error) throw error;

  // sort nested images
  return (data || []).map(row => ({
    ...row,
    product: row.product ? {
      ...row.product,
      product_images: (row.product.product_images || []).sort((a,b)=>(a.sort_order||0)-(b.sort_order||0))
    } : null
  }));
}

export async function addToCart(cartId, productId, unitPrice, qty = 1){
  // Upsert by (cart_id, product_id) and increment qty
  const { data: existing, error: selErr } = await supabase
    .from("cart_items")
    .select("id, qty")
    .eq("cart_id", cartId)
    .eq("product_id", productId)
    .maybeSingle();

  if (selErr) throw selErr;

  if (existing?.id){
    const { error: updErr } = await supabase
      .from("cart_items")
      .update({ qty: existing.qty + qty })
      .eq("id", existing.id);

    if (updErr) throw updErr;
    return;
  }

  const { error: insErr } = await supabase
    .from("cart_items")
    .insert({
      cart_id: cartId,
      product_id: productId,
      qty,
      unit_price_ngn: Number(unitPrice || 0)
    });

  if (insErr) throw insErr;
}

export async function setItemQty(itemId, qty){
  const q = Number(qty);
  if (q <= 0) throw new Error("Quantity must be at least 1.");

  const { error } = await supabase
    .from("cart_items")
    .update({ qty: q })
    .eq("id", itemId);

  if (error) throw error;
}

export async function removeItem(itemId){
  const { error } = await supabase
    .from("cart_items")
    .delete()
    .eq("id", itemId);

  if (error) throw error;
}

export function calcSubtotal(items){
  return (items || []).reduce((sum, it) => {
    const price = Number(it.unit_price_ngn || 0);
    const qty = Number(it.qty || 0);
    return sum + price * qty;
  }, 0);
}
