import { supabase } from "../scripts/supabaseClient.js";

/* =========================
   DOM
========================= */
const logoutBtn = document.getElementById("logoutBtn");
const listEl = document.getElementById("ordersAdminList");
const msgEl = document.getElementById("adminMsg");
const searchEl = document.getElementById("searchInput");
const filterEl = document.getElementById("filterStatus");
const refreshBtn = document.getElementById("refreshBtn");

const focusId = new URLSearchParams(window.location.search).get("focus");

/* =========================
   UTIL
========================= */
function msg(text = "", err = false) {
  if (!msgEl) return;
  msgEl.textContent = text;
  msgEl.style.color = err ? "crimson" : "";
}

function money(n) {
  const num = Number(n || 0);
  return new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN" }).format(num);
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
   AUTH (match products.js)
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
async function fetchPaidOrders() {
  // Paid orders only (fulfilled), not deleted
  const { data, error } = await supabase
    .from("orders")
    .select("id, status, fulfillment_status, shipped_at, delivered_at, total_ngn, created_at, flw_tx_ref, flw_transaction_id, delivery_method, delivery_address, deleted_at")
    .eq("status", "fulfilled")
    .is("deleted_at", null)
    .order("created_at", { ascending: false });

  if (error) throw error;
  return data || [];
}

async function fetchShipments(orderIds) {
  if (!orderIds.length) return [];
  const { data, error } = await supabase
    .from("shipments")
    .select("order_id, carrier, tracking_number, tracking_url, notes")
    .in("order_id", orderIds);

  if (error) throw error;
  return data || [];
}

/* =========================
   RENDER
========================= */
function cardHTML(o, shipment) {
  const when = new Date(o.created_at).toLocaleString();
  const f = (o.fulfillment_status || "processing").toLowerCase();

  const carrier = shipment?.carrier || "";
  const tracking = shipment?.tracking_number || "";
  const turl = shipment?.tracking_url || "";
  const notes = shipment?.notes || "";

  const addressLine =
    o.delivery_method === "delivery"
      ? `<p class="muted small" style="margin:6px 0 0 0;">Deliver to: ${o.delivery_address || "—"}</p>`
      : `<p class="muted small" style="margin:6px 0 0 0;">Pickup</p>`;

  return `
		<div class="auth-card" data-oid="${o.id}" data-shipped-at="${o.shipped_at || ""}" data-delivered-at="${o.delivered_at || ""}" style="padding:14px;">
			<div style="display:flex; justify-content:space-between; gap:14px; flex-wrap:wrap;">
				<div style="min-width:260px; display:flex; gap:10px; align-items:flex-start;">
					<input type="checkbox" class="orderChk" data-oid="${o.id}" style="margin-top:4px;">
					<div>
						<p class="muted small" style="margin:0;">Order</p>
						<p style="margin:2px 0 0 0; word-break:break-all;">${o.id}</p>

						<p class="muted small" style="margin:8px 0 0 0;">Placed: ${when}</p>
						<p class="muted small" style="margin:6px 0 0 0;">
							TX Ref: ${o.flw_tx_ref || "—"} | TX ID: ${o.flw_transaction_id || "—"}
						</p>
						${addressLine}
					</div>

					<div style="min-width:220px;">
						<p class="muted small" style="margin:0;">Total</p>
						<p style="margin:2px 0 0 0;">${money(o.total_ngn)}</p>

						<p class="muted small" style="margin:10px 0 6px 0;">Fulfillment</p>
						<select class="input fulfillSelect">
							<option value="processing" ${f === "processing" ? "selected" : ""}>Processing</option>
							<option value="shipped" ${f === "shipped" ? "selected" : ""}>Shipped</option>
							<option value="delivered" ${f === "delivered" ? "selected" : ""}>Delivered</option>
						</select>
					</div>
				</div>

				<div style="display:grid; grid-template-columns:1fr 1fr; gap:10px; margin-top:12px;">
					<div>
						<p class="muted small" style="margin:0 0 6px 0;">Carrier</p>
						<input class="input carrierInput" value="${carrier}" placeholder="DHL / FedEx / GIG / ...">
					</div>
					<div>
						<p class="muted small" style="margin:0 0 6px 0;">Tracking number</p>
						<input class="input trackingInput" value="${tracking}" placeholder="Tracking #...">
					</div>
					<div style="grid-column:1 / -1;">
						<p class="muted small" style="margin:0 0 6px 0;">Tracking URL</p>
						<input class="input trackingUrlInput" value="${turl}" placeholder="https://...">
					</div>
					<div style="grid-column:1 / -1;">
						<p class="muted small" style="margin:0 0 6px 0;">Notes</p>
						<textarea class="input notesInput" style="min-height:70px;">${notes}</textarea>
					</div>
				</div>

				<div class="order-actions">
					<button class="btn btn-ghost shipBtn" type="button">Mark Shipped</button>
					<button class="btn btn-ghost deliverBtn" type="button">Mark Delivered</button>
					<button class="btn btn-primary saveBtn" type="button">Save</button>
				</div>

				<p class="muted small saveMsg" style="margin:10px 0 0 0;"></p>
			</div>
  `;
}

async function renderAll() {
  msg("Loading orders…");

  const orders = await fetchPaidOrders();
  const ships = await fetchShipments(orders.map(o => o.id));
  const shipMap = new Map(ships.map(s => [s.order_id, s]));

  // client filters
  const term = (searchEl?.value || "").trim().toLowerCase();
  const fFilter = filterEl?.value || "all";

  const filtered = orders.filter(o => {
    const f = (o.fulfillment_status || "processing").toLowerCase();
    if (fFilter !== "all" && f !== fFilter) return false;

    if (!term) return true;
    const s = shipMap.get(o.id);
    const hay = [
      o.id,
      o.flw_tx_ref,
      String(o.flw_transaction_id || ""),
      s?.tracking_number,
      s?.carrier,
      s?.tracking_url
    ].filter(Boolean).join(" ").toLowerCase();

    return hay.includes(term);
  });

	const bulkBar = `
		<div class="auth-card" style="padding:12px; display:flex; gap:10px; flex-wrap:wrap; align-items:center; justify-content:space-between;">
			<label class="muted small" style="display:flex; gap:8px; align-items:center; margin:0;">
				<input type="checkbox" id="selectAllOrders">
				Select all
			</label>

			<div style="display:flex; gap:10px; flex-wrap:wrap;">
				<button class="btn btn-ghost" id="bulkShipBtn" type="button">Mark selected shipped</button>
				<button class="btn btn-ghost" id="bulkDeliverBtn" type="button">Mark selected delivered</button>
			</div>
		</div>
	`;

  listEl.innerHTML = bulkBar + (
		filtered.length
			? filtered.map(o => cardHTML(o, shipMap.get(o.id))).join("")
			: `<p class="muted small">No matching paid orders.</p>`
);

	if (focusId) {
		const el = document.querySelector(`[data-order-id="${focusId}"], [data-id="${focusId}"]`);
		if (el) {
			el.scrollIntoView({ behavior: "smooth", block: "center" });
			el.style.outline = "2px solid rgba(255,255,255,.45)";
			el.style.borderRadius = "12px";
			setTimeout(() => (el.style.outline = ""), 2500);
		}
	}

  wireSave();
	function getSelectedOrderIds() {
		return Array.from(document.querySelectorAll(".orderChk"))
			.filter(c => c.checked)
			.map(c => c.dataset.oid);
	}

	wireQuickButtons();
	wireBulkUI();

	function wireBulkUI() {
		const selectAll = document.getElementById("selectAllOrders");
		const bulkShip = document.getElementById("bulkShipBtn");
		const bulkDeliver = document.getElementById("bulkDeliverBtn");

		selectAll?.addEventListener("change", () => {
			document.querySelectorAll(".orderChk").forEach(c => (c.checked = selectAll.checked));
		});

		bulkShip?.addEventListener("click", async () => {
			const ids = getSelectedOrderIds();
			if (!ids.length) return msg("Select at least one order.", true);

			const ok = confirm(`Mark ${ids.length} order(s) as shipped?`);
			if (!ok) return;

			// shipped_at only for rows where it's null
			const { error } = await supabase
				.from("orders")
				.update({ fulfillment_status: "shipped", shipped_at: new Date().toISOString() })
				.in("id", ids)
				.is("shipped_at", null);

			if (error) return msg(error.message || "Bulk ship failed", true);
			await renderAll();
		});

		bulkDeliver?.addEventListener("click", async () => {
			const ids = getSelectedOrderIds();
			if (!ids.length) return msg("Select at least one order.", true);

			const ok = confirm(`Mark ${ids.length} order(s) as delivered?`);
			if (!ok) return;

			// delivered requires shipped (guardrail)
			// only set delivered where shipped_at exists and delivered_at is null
			const { error } = await supabase
				.from("orders")
				.update({ fulfillment_status: "delivered", delivered_at: new Date().toISOString() })
				.in("id", ids)
				.not("shipped_at", "is", null)
				.is("delivered_at", null);

			if (error) return msg(error.message || "Bulk deliver failed", true);
			await renderAll();
		});
	}

	function wireQuickButtons() {
		document.querySelectorAll(".shipBtn").forEach(btn => {
			btn.addEventListener("click", async () => {
				const card = btn.closest("[data-oid]");
				const oid = card.dataset.oid;

				// Guardrail: if already shipped_at, don’t reset timestamp
				const shippedAt = card.dataset.shippedAt;
				const patch = shippedAt
					? { fulfillment_status: "shipped" }
					: { fulfillment_status: "shipped", shipped_at: new Date().toISOString() };

				btn.disabled = true;
				btn.textContent = "Saving…";
				try {
					const { error } = await supabase.from("orders").update(patch).eq("id", oid);
					if (error) throw error;
					await renderAll();
				} catch (e) {
					msg(supaErr(e), true);
				} finally {
					btn.disabled = false;
					btn.textContent = "Mark Shipped";
				}
			});
		});

		document.querySelectorAll(".deliverBtn").forEach(btn => {
			btn.addEventListener("click", async () => {
				const card = btn.closest("[data-oid]");
				const oid = card.dataset.oid;

				const shippedAt = card.dataset.shippedAt;
				if (!shippedAt) {
					alert("Mark this order as shipped first.");
					return;
				}

				const deliveredAt = card.dataset.deliveredAt;
				const patch = deliveredAt
					? { fulfillment_status: "delivered" }
					: { fulfillment_status: "delivered", delivered_at: new Date().toISOString() };

				btn.disabled = true;
				btn.textContent = "Saving…";
				try {
					const { error } = await supabase.from("orders").update(patch).eq("id", oid);
					if (error) throw error;
					await renderAll();
				} catch (e) {
					msg(supaErr(e), true);
				} finally {
					btn.disabled = false;
					btn.textContent = "Mark Delivered";
				}
			});
		});
	}

  msg("");
}

function wireSave() {
  document.querySelectorAll(".saveBtn").forEach(btn => {
    btn.addEventListener("click", async () => {
      const card = btn.closest("[data-oid]");
      const oid = card.dataset.oid;

      const fulfillment_status = card.querySelector(".fulfillSelect").value;
      const carrier = card.querySelector(".carrierInput").value.trim();
      const tracking_number = card.querySelector(".trackingInput").value.trim();
      const tracking_url = card.querySelector(".trackingUrlInput").value.trim();
      const notes = card.querySelector(".notesInput").value.trim();
      const saveMsg = card.querySelector(".saveMsg");

      // Guard rail: shipped requires something
      if (fulfillment_status === "shipped" && !carrier && !tracking_number) {
        saveMsg.textContent = "Add carrier or tracking number before setting to shipped.";
        saveMsg.style.color = "crimson";
        return;
      }

      btn.disabled = true;
      btn.textContent = "Saving…";
      saveMsg.textContent = "";

      try {
        const patch = { fulfillment_status };
        if (fulfillment_status === "shipped") patch.shipped_at = new Date().toISOString();
        if (fulfillment_status === "delivered") patch.delivered_at = new Date().toISOString();

        const { error: oErr } = await supabase
          .from("orders")
          .update(patch)
          .eq("id", oid);

        if (oErr) throw oErr;

        const { error: sErr } = await supabase
          .from("shipments")
          .upsert({
            order_id: oid,
            carrier: carrier || null,
            tracking_number: tracking_number || null,
            tracking_url: tracking_url || null,
            notes: notes || null
          }, { onConflict: "order_id" });

        if (sErr) throw sErr;

        saveMsg.textContent = "Saved.";
        saveMsg.style.color = "";
      } catch (err) {
        console.error(err);
        saveMsg.textContent = supaErr(err);
        saveMsg.style.color = "crimson";
      } finally {
        btn.disabled = false;
        btn.textContent = "Save";
      }
    });
  });
}

/* =========================
   INIT
========================= */
(async () => {
  await requireAdmin();
  await renderAll();

  refreshBtn?.addEventListener("click", renderAll);
  searchEl?.addEventListener("input", renderAll);
  filterEl?.addEventListener("change", renderAll);
})();