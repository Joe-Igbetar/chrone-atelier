import { supabase } from "../scripts/supabaseClient.js";

const metricsGrid = document.getElementById("metricsGrid");
const dashMsg = document.getElementById("dashMsg");
const logoutBtn = document.getElementById("logoutBtn");

const revTrendChart = document.getElementById("revTrendChart");
const revTrendMeta = document.getElementById("revTrendMeta");

const pendingAgingEl = document.getElementById("pendingAging");
const weekCompareEl = document.getElementById("weekCompare");

const stuckPendingEl = document.getElementById("stuckPending");

logoutBtn?.addEventListener("click", async () => {
  await supabase.auth.signOut();
  window.location.href = "../login.html";
});

function money(n) {
  return new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN" }).format(Number(n || 0));
}

function metricCard(title, value) {
  return `
    <div class="metric-card">
      <div class="metric-title">${title}</div>
      <div class="metric-value">${value}</div>
    </div>
  `;
}

function isoDay(d) {
  const x = new Date(d);
  const yyyy = x.getFullYear();
  const mm = String(x.getMonth() + 1).padStart(2, "0");
  const dd = String(x.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function sparkline(values, labels = []) {
  const w = 600, h = 140, pad = 12;
  const max = Math.max(...values, 1);
  const min = Math.min(...values, 0);
  const span = Math.max(max - min, 1);

  const pts = values.map((v, i) => {
    const x = pad + (i * (w - pad * 2)) / Math.max(values.length - 1, 1);
    const y = pad + (h - pad * 2) * (1 - (v - min) / span);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(" ");

  // area fill
  const area = `${pad},${h-pad} ${pts} ${w-pad},${h-pad}`;

  return `
    <svg class="spark" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none">
      <polyline points="${area}" fill="rgba(255,255,255,.06)" stroke="none"></polyline>
      <polyline points="${pts}" fill="none" stroke="rgba(255,255,255,.55)" stroke-width="2"></polyline>
      <circle r="3.5" fill="rgba(255,255,255,.8)" cx="${w-pad}" cy="${pts.split(" ").pop().split(",")[1]}"></circle>
    </svg>
    ${labels?.length ? `<p class="muted small" style="margin:8px 0 0 0;">${labels[0]} → ${labels[labels.length-1]}</p>` : ""}
  `;
}

async function requireAdmin() {
  const { data } = await supabase.auth.getUser();
  if (!data?.user) {
    window.location.href = "../login.html";
    return;
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", data.user.id)
    .single();

  if (!profile || profile.role?.toLowerCase() !== "admin") {
    window.location.href = "../account.html";
  }
}

/* -------------------------
   DATA LOADERS
-------------------------- */

async function fetchOrders30Days() {
  const now = new Date();
  const start = new Date(now);
  start.setDate(now.getDate() - 30);

  const { data, error } = await supabase
    .from("orders")
    .select("id, cart_id, total_ngn, status, created_at, deleted_at, shipping_fee_ngn, delivery_method, delivery_state, fulfilled_at")
    .is("deleted_at", null)
    .gte("created_at", start.toISOString())
    .order("created_at", { ascending: true });

  // Note: if your table doesn't have some columns (delivery_state, fulfilled_at, etc),
  // Supabase will error. We'll retry with a safe column list.
  if (!error) return data || [];

  const { data: safe, error: safeErr } = await supabase
    .from("orders")
    .select("id, cart_id, total_ngn, status, created_at, deleted_at")
    .is("deleted_at", null)
    .gte("created_at", start.toISOString())
    .order("created_at", { ascending: true });

  if (safeErr) throw safeErr;
  return safe || [];
}

/* -------------------------
   RENDERERS
-------------------------- */

function renderPendingAging({ total, over24, over72, over7d }) {
  pendingAgingEl.innerHTML = `
    <div style="display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:12px;">
      <div>
        <div class="muted small">Pending total</div>
        <div style="font-size:24px; font-weight:800;">${total}</div>
      </div>
      <div>
        <div class="muted small">Over 24h</div>
        <div style="font-size:24px; font-weight:800;">${over24}</div>
      </div>
      <div>
        <div class="muted small">Over 72h</div>
        <div style="font-size:24px; font-weight:800;">${over72}</div>
      </div>
      <div>
        <div class="muted small">Over 7 days</div>
        <div style="font-size:24px; font-weight:800;">${over7d}</div>
      </div>
    </div>
    <p class="muted small" style="margin:10px 0 0 0;">
      These are candidates for cleanup, follow-up, or auto-cancel rules later.
    </p>
  `;
}

function startOfWeek(date) {
  // Monday-based week start
  const d = new Date(date);
  const day = d.getDay(); // Sun=0
  const diff = (day === 0 ? -6 : 1) - day; // shift to Monday
  d.setDate(d.getDate() + diff);
  d.setHours(0,0,0,0);
  return d;
}

function renderWeekCompare({ thisWeekRevenue, lastWeekRevenue, thisWeekOrders, lastWeekOrders }) {
  const revDelta = thisWeekRevenue - lastWeekRevenue;
  const ordDelta = thisWeekOrders - lastWeekOrders;

  const revSign = revDelta >= 0 ? "+" : "−";
  const ordSign = ordDelta >= 0 ? "+" : "−";

  weekCompareEl.innerHTML = `
    <div style="display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:12px;">
      <div>
        <div class="muted small">This week revenue</div>
        <div style="font-size:22px; font-weight:800;">${money(thisWeekRevenue)}</div>
        <div class="muted small" style="margin-top:6px;">
          vs last week: <span class="admin-badge">${revSign}${money(Math.abs(revDelta))}</span>
        </div>
      </div>

      <div>
        <div class="muted small">This week orders</div>
        <div style="font-size:22px; font-weight:800;">${thisWeekOrders}</div>
        <div class="muted small" style="margin-top:6px;">
          vs last week: <span class="admin-badge">${ordSign}${Math.abs(ordDelta)}</span>
        </div>
      </div>
    </div>
  `;
}

function renderStuckPending(rows) {
  if (!rows?.length) {
    stuckPendingEl.innerHTML = `<p class="muted small">No stuck pending orders 🎉</p>`;
    return;
  }

  stuckPendingEl.innerHTML = `
    <table class="table-mini">
      <thead>
        <tr>
          <th>Order</th>
          <th>Age</th>
          <th>Total</th>
          <th>Actions</th>
        </tr>
      </thead>
      <tbody>
        ${rows.map(o => `
          <tr data-order="${o.id}">
            <td style="font-weight:600; max-width:220px; overflow:hidden; text-overflow:ellipsis;">
              ${o.id}
            </td>
            <td><span class="admin-badge">${o.ageLabel}</span></td>
            <td>${money(o.total_ngn)}</td>
            <td style="display:flex; gap:8px; flex-wrap:wrap;">
              <button class="btn btn-ghost viewOrderBtn" type="button" data-id="${o.id}">View</button>
              <button class="btn btn-ghost delOrderBtn" type="button" data-id="${o.id}"
                style="border-color: rgba(255,80,80,.35);">Soft delete</button>
            </td>
          </tr>
        `).join("")}
      </tbody>
    </table>
    <p class="muted small" style="margin:10px 0 0 0;">
      These are usually abandoned checkouts. Later we can auto-cancel them safely.
    </p>
  `;

  wireStuckPendingActions();
}

function wireStuckPendingActions() {
  stuckPendingEl.querySelectorAll(".viewOrderBtn").forEach(btn => {
    btn.addEventListener("click", () => {
      const id = btn.dataset.id;
      // deep-link to orders page (we’ll add support below)
      window.location.href = `./orders.html?focus=${encodeURIComponent(id)}`;
    });
  });

  stuckPendingEl.querySelectorAll(".delOrderBtn").forEach(btn => {
    btn.addEventListener("click", async () => {
      const id = btn.dataset.id;
      const ok = confirm("Move this pending order to Deleted?");
      if (!ok) return;

      btn.disabled = true;
      btn.textContent = "Deleting…";

      try {
        const { error } = await supabase
          .from("orders")
          .update({ deleted_at: new Date().toISOString() })
          .eq("id", id);

        if (error) throw error;

        btn.textContent = "Deleted";
        // remove row instantly
        stuckPendingEl.querySelector(`tr[data-order="${id}"]`)?.remove();
      } catch (e) {
        console.error(e);
        alert(e?.message || "Could not delete order.");
        btn.disabled = false;
        btn.textContent = "Soft delete";
      }
    });
  });
}

/* -------------------------
   MAIN
-------------------------- */

async function loadDashboard() {
  dashMsg.textContent = "Loading intelligence…";

  const orders30 = await fetchOrders30Days();

  // Core metrics (fulfilled revenue windows)
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const sevenDaysAgo = new Date(now); sevenDaysAgo.setDate(now.getDate() - 7);
  const thirtyDaysAgo = new Date(now); thirtyDaysAgo.setDate(now.getDate() - 30);

  let revenueToday = 0, revenue7 = 0, revenue30 = 0;
  let fulfilled = 0, pending = 0;

  for (const o of orders30) {
    const created = new Date(o.created_at);
    const isFulfilled = String(o.status || "").toLowerCase() === "fulfilled";

    if (isFulfilled) {
      const amt = Number(o.total_ngn || 0);
      if (created >= today) revenueToday += amt;
      if (created >= sevenDaysAgo) revenue7 += amt;
      if (created >= thirtyDaysAgo) revenue30 += amt;
      fulfilled++;
    } else if (String(o.status || "").toLowerCase() === "pending") {
      pending++;
    }
  }

  const totalOrders = orders30.length;
  const avgOrderValue = fulfilled ? (revenue30 / fulfilled) : 0;

  metricsGrid.innerHTML =
    metricCard("Revenue Today", money(revenueToday)) +
    metricCard("Revenue (7 Days)", money(revenue7)) +
    metricCard("Revenue (30 Days)", money(revenue30)) +
    metricCard("Total Orders (30d)", totalOrders) +
    metricCard("Fulfilled (30d)", fulfilled) +
    metricCard("Pending (30d)", pending) +
    metricCard("Avg Order Value (30d)", money(avgOrderValue));

  // 1) Revenue trend per day (fulfilled only)
  const daily = new Map(); // day => revenue
  for (let i = 29; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(now.getDate() - i);
    daily.set(isoDay(d), 0);
  }

  for (const o of orders30) {
    const isFulfilled = String(o.status || "").toLowerCase() === "fulfilled";
    if (!isFulfilled) continue;
    const day = isoDay(o.created_at);
    if (daily.has(day)) daily.set(day, daily.get(day) + Number(o.total_ngn || 0));
  }

  const labels = Array.from(daily.keys());
  const values = labels.map(k => daily.get(k) || 0);

  revTrendMeta.textContent = `Total: ${money(values.reduce((a,b)=>a+b,0))}`;
  revTrendChart.innerHTML = sparkline(values, labels);
	// ✅ Pending aging (all-time pending, non-deleted)
	// NOTE: orders30 is last 30 days; for aging we want ALL pending.
	// We’ll fetch pending separately so it’s accurate.
	const { data: pendingOrders, error: pendErr } = await supabase
		.from("orders")
		.select("id, created_at")
		.eq("status", "pending")
		.is("deleted_at", null);

	if (!pendErr) {
		const nowMs = Date.now();
		let over24 = 0, over72 = 0, over7d = 0;

		for (const o of pendingOrders || []) {
			const ageHrs = (nowMs - new Date(o.created_at).getTime()) / (1000 * 60 * 60);
			if (ageHrs >= 24) over24++;
			if (ageHrs >= 72) over72++;
			if (ageHrs >= 168) over7d++;
		}

		renderPendingAging({
			total: (pendingOrders || []).length,
			over24,
			over72,
			over7d,
		});
	} else {
		pendingAgingEl.innerHTML = `<p class="muted small">Could not load pending aging.</p>`;
	}

	// ✅ This week vs last week (fulfilled only)
	const wkStart = startOfWeek(new Date());
	const lastWkStart = new Date(wkStart); lastWkStart.setDate(wkStart.getDate() - 7);
	const lastWkEnd = new Date(wkStart);  // exclusive end for last week

	const { data: wkOrders, error: wkErr } = await supabase
		.from("orders")
		.select("total_ngn, status, created_at")
		.is("deleted_at", null)
		.gte("created_at", lastWkStart.toISOString());

	if (!wkErr) {
		let thisWeekRevenue = 0, lastWeekRevenue = 0;
		let thisWeekOrders = 0, lastWeekOrders = 0;

		for (const o of wkOrders || []) {
			if (String(o.status || "").toLowerCase() !== "fulfilled") continue;
			const t = new Date(o.created_at);

			if (t >= wkStart) {
				thisWeekRevenue += Number(o.total_ngn || 0);
				thisWeekOrders++;
			} else if (t >= lastWkStart && t < lastWkEnd) {
				lastWeekRevenue += Number(o.total_ngn || 0);
				lastWeekOrders++;
			}
		}

		renderWeekCompare({ thisWeekRevenue, lastWeekRevenue, thisWeekOrders, lastWeekOrders });
	} else {
		weekCompareEl.innerHTML = `<p class="muted small">Could not load week comparison.</p>`;
	}

	// ✅ Stuck pending list (72h+), show top 8 oldest
	const seventyTwoHoursAgo = new Date(Date.now() - 72 * 60 * 60 * 1000).toISOString();

	const { data: stuck, error: stuckErr } = await supabase
		.from("orders")
		.select("id, total_ngn, created_at")
		.eq("status", "pending")
		.is("deleted_at", null)
		.lte("created_at", seventyTwoHoursAgo)
		.order("created_at", { ascending: true })
		.limit(8);

	if (stuckErr) {
		stuckPendingEl.innerHTML = `<p class="muted small">Could not load stuck pending orders.</p>`;
	} else {
		const nowMs = Date.now();
		const rows = (stuck || []).map(o => {
			const hrs = (nowMs - new Date(o.created_at).getTime()) / (1000 * 60 * 60);
			const days = Math.floor(hrs / 24);
			const ageLabel = days >= 1 ? `${days}d` : `${Math.floor(hrs)}h`;
			return { ...o, ageLabel };
		});

		renderStuckPending(rows);
	}

  dashMsg.textContent = "";
}

(async () => {
  await requireAdmin();
  await loadDashboard();
})();