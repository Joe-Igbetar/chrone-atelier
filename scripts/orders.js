import { supabase } from "./supabaseClient.js";
import { moneyNGN } from "./render-products.js";

const list = document.getElementById("ordersList");
const msg = document.getElementById("ordersMsg");

const selectAllEl = document.getElementById("selectAllOrders");
const cancelSelectedBtn = document.getElementById("cancelSelectedBtn");
const cancelAllBtn = document.getElementById("cancelAllBtn");
const actionMsg = document.getElementById("ordersActionMsg");

let orders = [];

function setActionMsg(t){
  if (actionMsg) actionMsg.textContent = t || "";
}

function isCancellable(status){
  const s = String(status || "").toLowerCase();
  return s === "pending" || s === "processing";
}

async function loadOrders(){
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
    .is("deleted_at", null)
    .order("created_at", { ascending: false });

  if (error){
    console.error(error);
    msg.textContent = "Failed to load orders.";
    return;
  }

  orders = data || [];

  if (!orders.length){
    list.innerHTML = `<p class="muted">No orders yet.</p>`;
    return;
  }

  renderOrders();
}

function renderOrders(){
  list.innerHTML = orders.map(o => `
    <div class="auth-card order-row" data-order-id="${o.id}" style="margin-top:10px;">
      <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap;">
        
        <div>
          <strong>Order</strong>
          <span class="muted small">${o.id.slice(0,8)}…</span>
          <div class="muted small">Status: ${o.status}</div>
          <div class="muted small">Total: ${moneyNGN(o.total_ngn)}</div>
          <div class="muted small">${new Date(o.created_at).toLocaleString()}</div>
        </div>

        <div style="display:flex; gap:10px; align-items:center;">
          <label class="muted small" style="display:flex; gap:6px; align-items:center;">
            <input type="checkbox" class="order-check"
                   data-order-id="${o.id}"
                   ${isCancellable(o.status) ? "" : "disabled"}>
            Select
          </label>

          <button class="btn btn-ghost cancel-order-btn"
                  type="button"
                  data-order-id="${o.id}"
                  ${isCancellable(o.status) ? "" : "disabled"}>
            Cancel
          </button>
          <button class="btn btn-ghost delete-order-btn"
                  type="button"
                  data-order-id="${o.id}"
                  ${o.status === "cancelled" ? "" : "disabled"}>
            Delete
          </button>
        </div>

      </div>
    </div>
  `).join("");

  syncBulkButtons();
}

async function cancelOrder(orderId){
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("Please login.");

  const { error } = await supabase
    .from("orders")
    .update({ status: "cancelled" })
    .eq("id", orderId)
    .eq("user_id", user.id)
    .in("status", ["pending", "processing"]);

  if (error) throw error;
}

function getCheckedIds(){
  return [...document.querySelectorAll(".order-check:checked")]
    .map(i => i.dataset.orderId);
}

function syncBulkButtons(){
  const checked = getCheckedIds();
  if (cancelSelectedBtn)
    cancelSelectedBtn.disabled = checked.length === 0;
}

list?.addEventListener("click", async (e) => {
  const btn = e.target.closest(".cancel-order-btn");
  if (!btn) return;

  const id = btn.dataset.orderId;
  if (!id) return;

  btn.disabled = true;
  setActionMsg("Cancelling order…");

  try{
    await cancelOrder(id);
    setActionMsg("Order cancelled.");
    await loadOrders();
  }catch(err){
    console.error(err);
    setActionMsg(err.message || "Cancel failed.");
  }

  const deleteBtn = e.target.closest(".delete-order-btn");
  if (deleteBtn) {
    const id = deleteBtn.dataset.orderId;
    if (!id) return;

    deleteBtn.disabled = true;
    setActionMsg("Removing order from history…");

    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Please login.");

      const { error } = await supabase
        .from("orders")
        .update({ deleted_at: new Date().toISOString() })
        .eq("id", id)
        .eq("user_id", user.id);

      if (error) throw error;

      setActionMsg("Order removed from history.");
      await loadOrders();
    } catch (err) {
      console.error(err);
      setActionMsg(err.message || "Delete failed.");
    }
  }

});

list?.addEventListener("change", (e) => {
  if (e.target.classList.contains("order-check"))
    syncBulkButtons();
});

selectAllEl?.addEventListener("change", () => {
  const checked = !!selectAllEl.checked;
  document.querySelectorAll(".order-check:not(:disabled)")
    .forEach(cb => cb.checked = checked);
  syncBulkButtons();
});

cancelSelectedBtn?.addEventListener("click", async () => {
  const ids = getCheckedIds();
  if (!ids.length) return;

  setActionMsg(`Cancelling ${ids.length} order(s)…`);

  try{
    for (const id of ids)
      await cancelOrder(id);

    setActionMsg("Selected orders cancelled.");
    await loadOrders();
  }catch(err){
    console.error(err);
    setActionMsg(err.message || "Bulk cancel failed.");
  }
});

cancelAllBtn?.addEventListener("click", async () => {
  setActionMsg("Cancelling all eligible orders…");

  try{
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error("Please login.");

    const { error } = await supabase
      .from("orders")
      .update({ status: "cancelled" })
      .eq("user_id", user.id)
      .in("status", ["pending", "processing"]);

    if (error) throw error;

    setActionMsg("Eligible orders cancelled.");
    await loadOrders();
  }catch(err){
    console.error(err);
    setActionMsg(err.message || "Cancel all failed.");
  }
});

(async function init(){
  if (!list) return;
  await loadOrders();
})();