// scripts/checkout-api.js
import { supabase } from "./supabaseClient.js";
import { fetchCartItems } from "./cart-api.js";

function safeNumber(x) {
  const n = Number(x);
  return Number.isFinite(n) ? n : NaN;
}

export async function checkoutActiveCart(cartId, delivery) {
  const { data: { user }, error: userErr } = await supabase.auth.getUser();
  if (userErr || !user) throw new Error("Not logged in.");

  const items = await fetchCartItems(cartId);
  if (!items.length) throw new Error("Cart is empty.");

  // ✅ Compute subtotal ourselves (bulletproof)
  const subtotal = items.reduce((sum, it) => {
    const qty = safeNumber(it.qty);
    const unit = safeNumber(it.unit_price_ngn);
    if (!Number.isFinite(qty) || qty <= 0) {
      console.error("Bad qty in cart item:", it);
      throw new Error("Invalid cart quantity detected.");
    }
    if (!Number.isFinite(unit) || unit < 0) {
      console.error("Bad unit_price_ngn in cart item:", it);
      throw new Error("Invalid cart price detected.");
    }
    return sum + qty * unit;
  }, 0);

  if (!Number.isFinite(subtotal) || subtotal < 0) {
    console.error("Bad subtotal:", subtotal, items);
    throw new Error("Subtotal calculation failed.");
  }

  const method = delivery?.method || "pickup";

  // ✅ shipping_fee_ngn must be a real number
  const shippingFee =
    method === "delivery" ? safeNumber(delivery?.shipping_fee_ngn) : 0;

  if (!Number.isFinite(shippingFee) || shippingFee < 0) {
    console.error("Bad shipping fee:", shippingFee, delivery);
    throw new Error("Shipping fee calculation failed.");
  }

  const address =
    method === "delivery" ? String(delivery?.address || "").trim() : null;

  if (method === "delivery" && !address) {
    throw new Error("Delivery address is required.");
  }

  // ✅ Discount framework (start with 0)
  const discount = 0;

  // ✅ Total = subtotal + shipping - discount (never below 0)
  const total = Math.max(0, subtotal + shippingFee - discount);

  if (!Number.isFinite(total) || total < 0) {
    console.error("Bad total:", { subtotal, shippingFee, total, delivery });
    throw new Error("Total calculation failed.");
  }

  const { data: order, error: ordErr } = await supabase
    .from("orders")
    .insert({
      user_id: user.id,
      cart_id: cartId,
      status: "pending",

      // ✅ breakdown
      subtotal_ngn: subtotal,
      shipping_fee_ngn: shippingFee,
      discount_ngn: discount,
      total_ngn: total,

      // delivery
      delivery_method: method,
      delivery_address: address,
    })
    .select("id")
    .single();

  if (ordErr) throw ordErr;

  const { error: cartErr } = await supabase
    .from("carts")
    .update({ status: "awaiting_payment" })
    .eq("id", cartId);

  if (cartErr) throw cartErr;

  const { data, error } = await supabase.functions.invoke("create-flw-payment", {
    body: { order_id: order.id },
  });

  if (error) throw new Error(error.message || "Failed to create payment link.");
  if (!data?.link) throw new Error("No payment link returned.");

  return { orderId: order.id, paymentLink: data.link };
}