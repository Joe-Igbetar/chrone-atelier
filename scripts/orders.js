import { supabase } from "./supabaseClient.js";
import { moneyNGN } from "./render-products.js";

const list = document.getElementById("ordersList");
const msg = document.getElementById("ordersMsg");

(async function init(){
  if (!list) return;

  const { data: { user } } = await supabase.auth.getUser();
  if (!user){
    msg.textContent = "Login to see your orders.";
    return;
  }

  const { data, error } = await supabase
    .from("orders")
    .select("id, status, total_ngn, created_at")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });

  if (error){
    console.error(error);
    msg.textContent = "Failed to load orders.";
    return;
  }

  if (!data?.length){
    list.innerHTML = `<p class="muted">No orders yet.</p>`;
    return;
  }

  list.innerHTML = data.map(o => `
    <div class="auth-card" style="margin-top:10px;">
      <div><strong>Order</strong> <span class="muted small">${o.id.slice(0,8)}…</span></div>
      <div class="muted small">Status: ${o.status}</div>
      <div class="muted small">Total: ${moneyNGN(o.total_ngn)}</div>
      <div class="muted small">${new Date(o.created_at).toLocaleString()}</div>
    </div>
  `).join("");
})();