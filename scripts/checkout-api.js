// scripts/checkout-api.js
import { supabase } from "./supabaseClient.js";
import { fetchCartItems, calcSubtotal } from "./cart-api.js";

export async function checkoutActiveCart(cartId){
  // Get user
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("Not logged in.");

  // Pull items
  const items = await fetchCartItems(cartId);
  if (!items.length) throw new Error("Cart is empty.");

  // Total
  const total = calcSubtotal(items);

  // Create order (pending)
  const { data: order, error: ordErr } = await supabase
    .from("orders")
    .insert({
      user_id: user.id,
      cart_id: cartId,
      status: "pending",
      total_ngn: total
    })
    .select("id")
    .single();

  if (ordErr) throw ordErr;

  // Close cart
  const { error: cartErr } = await supabase
    .from("carts")
    .update({ status: "checked_out" })
    .eq("id", cartId);

  if (cartErr) throw cartErr;

  return order.id;
}