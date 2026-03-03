import { supabase } from "../scripts/supabaseClient.js";

/* =========================
   DOM
========================= */
const logoutBtn = document.getElementById("logoutBtn");
const msgEl = document.getElementById("msg");
const listMsgEl = document.getElementById("listMsg");

const stateInput = document.getElementById("stateInput");
const cityInput = document.getElementById("cityInput");
const feeInput = document.getElementById("feeInput");
const activeInput = document.getElementById("activeInput");

const saveZoneBtn = document.getElementById("saveZoneBtn");
const cancelEditBtn = document.getElementById("cancelEditBtn");

const zonesList = document.getElementById("zonesList");
const searchInput = document.getElementById("searchInput");
const filterActive = document.getElementById("filterActive");
const refreshBtn = document.getElementById("refreshBtn");

const expandAllBtn = document.getElementById("expandAllBtn");
const collapseAllBtn = document.getElementById("collapseAllBtn");

/* =========================
   STATE
========================= */
let editingId = null;
let cache = [];

/* =========================
   UTIL
========================= */

function msg(text = "", err = false) {
  if (!msgEl) return;
  msgEl.textContent = text;
  msgEl.style.color = err ? "crimson" : "";
}

function listMsg(text = "", err = false) {
  if (!listMsgEl) return;
  listMsgEl.textContent = text;
  listMsgEl.style.color = err ? "crimson" : "";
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

function norm(s) {
  return (s || "").trim();
}

function normLower(s) {
  return norm(s).toLowerCase();
}

function isDefaultRow(z) {
  return !z.city || String(z.city).trim() === "";
}

function groupByState(rows) {
  const map = new Map();
  for (const z of rows || []) {
    const key = (z.state || "").trim() || "—";
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(z);
  }

  // Sort states A-Z
  const states = Array.from(map.keys()).sort((a, b) => a.localeCompare(b));

  return states.map((state) => {
    const items = map.get(state) || [];

    // Default first, then cities A-Z
    items.sort((a, b) => {
      const ad = isDefaultRow(a) ? 0 : 1;
      const bd = isDefaultRow(b) ? 0 : 1;
      if (ad !== bd) return ad - bd;
      return (a.city || "").localeCompare(b.city || "");
    });

    return { state, items };
  });
}

const COLLAPSE_KEY = "admin_shipping_collapsed_states_v1";

function loadCollapsedSet() {
  try {
    const raw = localStorage.getItem(COLLAPSE_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(arr) ? arr : []);
  } catch {
    return new Set();
  }
}

function saveCollapsedSet(set) {
  localStorage.setItem(COLLAPSE_KEY, JSON.stringify(Array.from(set)));
}

let COLLAPSED = loadCollapsedSet();

/* =========================
   AUTH (same idea as orders.js)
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
   DATA
========================= */
async function fetchZones() {
  // NOTE: admins will see all zones, but if your SELECT policy is "active only",
  // then even admin will only see active. If you want admin to see inactive too,
  // change the SELECT policy to allow admin full select.
  const { data, error } = await supabase
    .from("shipping_zones")
    .select("id, state, city, fee_ngn, is_active, created_at")
    .order("state", { ascending: true })
    .order("city", { ascending: true });

  if (error) throw error;
  return data || [];
}

/* =========================
   RENDER
========================= */
function zoneRow(z) {
  const state = z.state || "—";
  const cityText = z.city ? z.city : "(State default)";
  const active = !!z.is_active;

  const badge = isDefaultRow(z)
    ? `<span class="zone-chip is-default">Default</span>`
    : `<span class="zone-chip">City override</span>`;

  return `
    <div class="zone-row ${isDefaultRow(z) ? "zone-row--default" : ""}" data-id="${z.id}" data-editing="0">
      
      <!-- VIEW MODE -->
      <div class="rowView">
        <div style="display:flex; justify-content:space-between; gap:14px; flex-wrap:wrap; align-items:flex-start;">
          <div style="min-width:220px;">
            <p class="muted small" style="margin:0;">State</p>
            <p style="margin:2px 0 0 0; font-weight:600;">${state}</p>

            <div style="margin-top:10px; display:flex; gap:10px; align-items:center; flex-wrap:wrap;">
              <div>
                <p class="muted small" style="margin:0;">City</p>
                <p style="margin:2px 0 0 0;">${cityText}</p>
              </div>
              ${badge}
            </div>

            <p class="muted small" style="margin:10px 0 0 0;">Status</p>
            <p style="margin:2px 0 0 0;">${active ? "active" : "inactive"}</p>
          </div>

          <div style="min-width:220px;">
            <p class="muted small" style="margin:0;">Fee</p>
            <p style="margin:2px 0 0 0;">${money(z.fee_ngn)}</p>

            <div class="order-actions" style="margin-top:12px;">
              <button class="btn btn-ghost editBtn" type="button">Edit</button>
              <button class="btn btn-ghost toggleBtn" type="button">${active ? "Disable" : "Enable"}</button>
              <button class="btn btn-ghost delBtn" type="button" style="border-color: rgba(255,80,80,.35);">Delete</button>
            </div>

            <p class="muted small cardMsg" style="margin:10px 0 0 0;"></p>
          </div>
        </div>
      </div>

      <!-- EDIT MODE -->
      <div class="rowEdit" style="display:none;">
        <div style="display:grid; grid-template-columns: 1fr 1fr; gap:12px; align-items:end;">
          <div>
            <p class="muted small" style="margin:0 0 6px 0;">State</p>
            <input class="input" data-field="state" type="text" value="${state}">
          </div>

          <div>
            <p class="muted small" style="margin:0 0 6px 0;">City (blank = default)</p>
            <input class="input" data-field="city" type="text" value="${z.city || ""}">
          </div>

          <div>
            <p class="muted small" style="margin:0 0 6px 0;">Fee (NGN)</p>
            <input class="input" data-field="fee" type="number" min="0" value="${Number(z.fee_ngn || 0)}">
          </div>

          <div style="display:flex; gap:12px; align-items:center; flex-wrap:wrap;">
            <label class="muted small" style="display:flex; gap:8px; align-items:center; margin:0;">
              <input data-field="active" type="checkbox" ${active ? "checked" : ""}>
              Active
            </label>

            <div class="order-actions" style="margin-left:auto;">
              <button class="btn btn-primary saveInlineBtn" type="button">Save</button>
              <button class="btn btn-ghost cancelInlineBtn" type="button">Cancel</button>
            </div>
          </div>
        </div>

        <p class="muted small cardMsg" style="margin:10px 0 0 0;"></p>
      </div>

    </div>
  `;
}

function zoneGroupHTML(group) {
  const state = group.state;
  const items = group.items || [];

  const defaults = items.filter(isDefaultRow).length;
  const overrides = items.length - defaults;

	const collapsed = COLLAPSED.has(state) ? "1" : "0";
	const hasDefault = defaults > 0;

  return `
    <section class="zone-group" data-state="${state}" data-collapsed="${collapsed}">
      <div class="zone-group__head">
        <div class="zone-group__title zone-collapse" role="button" tabindex="0" data-action="toggle-group">
          <p class="zone-group__state">${state}</p>
          <p class="zone-group__meta muted small">${defaults} default • ${overrides} override(s)</p>
        </div>

        <div class="zone-group__actions">
          <button class="btn btn-ghost addOverrideBtn" type="button" data-state="${state}">Add city override</button>
					${hasDefault ? "" : `<button class="btn btn-primary addDefaultBtn" type="button" data-state="${state}">Add default</button>`}
          <button class="btn btn-ghost toggleGroupBtn" type="button" data-action="toggle-group">${collapsed === "1" ? "Expand" : "Collapse"}</button>
        </div>
      </div>

      <div class="zone-group__body">
        ${items.map(zoneRow).join("")}
      </div>
    </section>
  `;
}

function applyClientFilters(rows) {
  const term = normLower(searchInput?.value);
  const f = filterActive?.value || "all";

  return (rows || []).filter((z) => {
    if (f === "active" && !z.is_active) return false;
    if (f === "inactive" && z.is_active) return false;

    if (!term) return true;

    const hay = `${z.state || ""} ${z.city || ""}`.toLowerCase();
    return hay.includes(term);
  });
}

async function render() {
  listMsg("Loading zones…");

  const filtered = applyClientFilters(cache);

  if (!filtered.length) {
    zonesList.innerHTML = `<p class="muted small">No zones found.</p>`;
    listMsg("");
    return;
  }

  const groups = groupByState(filtered);
  zonesList.innerHTML = groups.map(zoneGroupHTML).join("");

  wireGroupUI();
  wireCardActions(); // still works because rows still have [data-id]
  listMsg("");
}

/* =========================
   FORM
========================= */
function resetForm() {
  editingId = null;
  stateInput.value = "";
  cityInput.value = "";
  feeInput.value = "";
  activeInput.checked = true;

  cancelEditBtn.style.display = "none";
  saveZoneBtn.textContent = "Save Zone";
  msg("");
}

function fillForm(z) {
  editingId = z.id;
  stateInput.value = z.state || "";
  cityInput.value = z.city || "";
  feeInput.value = Number(z.fee_ngn || 0);
  activeInput.checked = !!z.is_active;

  cancelEditBtn.style.display = "";
  saveZoneBtn.textContent = "Update Zone";
  msg(`Editing zone: ${z.state}${z.city ? " / " + z.city : " (default)"}`);
}

cancelEditBtn?.addEventListener("click", resetForm);

saveZoneBtn?.addEventListener("click", async () => {
  const state = norm(stateInput.value);
  const city = norm(cityInput.value) || null;
  const fee = Number(feeInput.value);

  if (!state) return msg("State is required.", true);
  if (!Number.isFinite(fee) || fee < 0) return msg("Fee must be a valid number (>= 0).", true);

  saveZoneBtn.disabled = true;
  saveZoneBtn.textContent = "Saving…";
  msg("");

  try {
    const payload = {
      id: editingId || undefined,
      state,
      city,
      fee_ngn: fee,
      is_active: !!activeInput.checked,
    };

    // Use upsert by id (simple + reliable)
    const { error } = await supabase
      .from("shipping_zones")
      .upsert(payload, { onConflict: "id" });

    if (error) throw error;

    msg("Saved.");
    await refresh();
    resetForm();
  } catch (e) {
		console.error(e);

		// Friendly duplicate message
		if (e?.code === "23505") {
			msg("Duplicate zone detected. A zone already exists for that State + City (or State default). Edit the existing one instead.", true);
		} else {
			msg(supaErr(e), true);
		}
	} finally {
    saveZoneBtn.disabled = false;
    saveZoneBtn.textContent = editingId ? "Update Zone" : "Save Zone";
  }
});

/* =========================
   CARD ACTIONS
========================= */
function wireCardActions() {
  // Remove previous handler if any
  zonesList.__wired = zonesList.__wired || false;
  if (zonesList.__wired) return;
  zonesList.__wired = true;

  zonesList.addEventListener("click", async (e) => {
    const row = e.target.closest(".zone-row");
    if (!row) return;

    const id = row.dataset.id;
    const cardMsg = row.querySelector(".cardMsg");

    // Helpers
    const setMsg = (t = "", err = false) => {
      if (!cardMsg) return;
      cardMsg.textContent = t;
      cardMsg.style.color = err ? "crimson" : "";
    };

    const enterEdit = () => {
      row.dataset.editing = "1";
      row.querySelector(".rowView").style.display = "none";
      row.querySelector(".rowEdit").style.display = "";
      setMsg("");
    };

    const exitEdit = () => {
      row.dataset.editing = "0";
      row.querySelector(".rowEdit").style.display = "none";
      row.querySelector(".rowView").style.display = "";
      setMsg("");
    };

    // EDIT
    if (e.target.closest(".editBtn")) {
      enterEdit();
      // Focus first input
      row.querySelector("[data-field='state']")?.focus?.();
      return;
    }

    // CANCEL INLINE
    if (e.target.closest(".cancelInlineBtn")) {
      // Repaint this row from cache (discard typed changes)
      const z = cache.find((x) => x.id === id);
      if (!z) return;

      row.outerHTML = zoneRow(z);
      // no need to rewire due to delegation
      return;
    }

    // SAVE INLINE
    if (e.target.closest(".saveInlineBtn")) {
      const z = cache.find((x) => x.id === id);
      if (!z) return;

      const state = norm(row.querySelector("[data-field='state']")?.value);
      const city = norm(row.querySelector("[data-field='city']")?.value) || null;
      const fee = Number(row.querySelector("[data-field='fee']")?.value);
      const is_active = !!row.querySelector("[data-field='active']")?.checked;

      if (!state) return setMsg("State is required.", true);
      if (!Number.isFinite(fee) || fee < 0) return setMsg("Fee must be a valid number (>= 0).", true);

      setMsg("Saving…");
      try {
        const { error } = await supabase
          .from("shipping_zones")
          .update({ state, city, fee_ngn: fee, is_active })
          .eq("id", id);

        if (error) throw error;

        setMsg("Saved.");
        // Update cache locally (no full refresh needed)
        Object.assign(z, { state, city, fee_ngn: fee, is_active });

        // Repaint row in view mode
        row.outerHTML = zoneRow(z);
      } catch (err) {
        console.error(err);
        if (err?.code === "23505") {
          setMsg("Duplicate zone detected. A zone already exists for that State + City (or State default).", true);
        } else {
          setMsg(supaErr(err), true);
        }
      }
      return;
    }

    // TOGGLE ACTIVE
    if (e.target.closest(".toggleBtn")) {
      const z = cache.find((x) => x.id === id);
      if (!z) return;

      const next = !z.is_active;
      setMsg("Updating…");
      try {
        const { error } = await supabase
          .from("shipping_zones")
          .update({ is_active: next })
          .eq("id", id);

        if (error) throw error;

        z.is_active = next;
        row.outerHTML = zoneRow(z);
      } catch (err) {
        console.error(err);
        setMsg(supaErr(err), true);
      }
      return;
    }

    // DELETE
    if (e.target.closest(".delBtn")) {
      // 🔒 Prevent deleting the "Other" default
      const z = cache.find((x) => x.id === id);
      const isOtherDefault = z && isDefaultRow(z) && normLower(z.state) === "other";
      if (isOtherDefault) {
        setMsg("Cannot delete the 'Other' default zone (fallback). Disable it instead.", true);
        return;
      }

      const ok = confirm("Delete this shipping zone? This cannot be undone.");
      if (!ok) return;

      setMsg("Deleting…");
      try {
        const { error } = await supabase
          .from("shipping_zones")
          .delete()
          .eq("id", id);

        if (error) throw error;

        // Remove from cache + remove row element
        cache = cache.filter((x) => x.id !== id);
        // easiest: refresh UI based on cache (keeps grouping accurate)
        await render();
      } catch (err) {
        console.error(err);
        setMsg(supaErr(err), true);
      }
      return;
    }
  });
}

function wireGroupUI() {
  // Collapse/expand toggles
  zonesList.querySelectorAll("[data-action='toggle-group']").forEach((el) => {
    el.addEventListener("click", () => {
      const group = el.closest(".zone-group");
      if (!group) return;

      const isCollapsed = group.dataset.collapsed === "1";
			const next = isCollapsed ? "0" : "1";
			group.dataset.collapsed = next;

			const state = group.dataset.state || "";
			if (state) {
				if (next === "1") COLLAPSED.add(state);
				else COLLAPSED.delete(state);
				saveCollapsedSet(COLLAPSED);
			}

      const btn = group.querySelector(".toggleGroupBtn");
      if (btn) btn.textContent = next === "1" ? "Expand" : "Collapse";
    });
  });

  // Keyboard toggle on the title area
  zonesList.querySelectorAll(".zone-collapse").forEach((head) => {
    head.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        head.click();
      }
    });
  });

  // Add override button (prefill state, focus city, clear id)
  zonesList.querySelectorAll(".addOverrideBtn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const state = btn.dataset.state || "";
      editingId = null;

      stateInput.value = state;
      cityInput.value = "";
      feeInput.value = "";
      activeInput.checked = true;

      cancelEditBtn.style.display = "";
      saveZoneBtn.textContent = "Save Zone";

      msg(`Adding city override for: ${state}`);
      cityInput.focus({ preventScroll: true });
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  });

	// Add default button (prefill state, clear city, clear id)
	zonesList.querySelectorAll(".addDefaultBtn").forEach((btn) => {
		btn.addEventListener("click", () => {
			const state = btn.dataset.state || "";
			editingId = null;

			stateInput.value = state;
			cityInput.value = "";          // ✅ default = blank city
			feeInput.value = "";
			activeInput.checked = true;

			cancelEditBtn.style.display = "";
			saveZoneBtn.textContent = "Save Zone";

			msg(`Adding DEFAULT for: ${state}`);
			feeInput.focus({ preventScroll: true });
			window.scrollTo({ top: 0, behavior: "smooth" });
		});
	});

}

/* =========================
   INIT / EVENTS
========================= */
async function refresh() {
  cache = await fetchZones();
  await render();
}

(async () => {
  await requireAdmin();
  await refresh();

  refreshBtn?.addEventListener("click", refresh);
  searchInput?.addEventListener("input", render);
  filterActive?.addEventListener("change", render);

	expandAllBtn?.addEventListener("click", () => {
		document.querySelectorAll(".zone-group").forEach((g) => {
			g.dataset.collapsed = "0";
			const btn = g.querySelector(".toggleGroupBtn");
			if (btn) btn.textContent = "Collapse";
		});

		COLLAPSED = new Set();
		saveCollapsedSet(COLLAPSED);
	});

	collapseAllBtn?.addEventListener("click", () => {
		const nextSet = new Set();

		document.querySelectorAll(".zone-group").forEach((g) => {
			g.dataset.collapsed = "1";
			const btn = g.querySelector(".toggleGroupBtn");
			if (btn) btn.textContent = "Expand";

			const state = g.dataset.state || "";
			if (state) nextSet.add(state);
		});

		COLLAPSED = nextSet;
		saveCollapsedSet(COLLAPSED);
	});
})();