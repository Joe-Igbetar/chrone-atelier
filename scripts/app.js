// scripts/app.js
import { supabase } from "./supabaseClient.js";

(async () => {
  try {
    const { data } = await supabase.auth.getUser();
    const user = data?.user;
    if (!user) return;

    const { data: profile } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .single();

    const role = (profile?.role || "").trim().toLowerCase();
    const isAdmin = role === "admin";
    const onAdminPage = window.location.pathname.includes("/admin/");

    if (isAdmin && !onAdminPage) {
      window.location.href = "admin/products.html";
    }
  } catch {
    // do nothing
  }
})();

// Mobile burger toggle
const burger = document.getElementById("burger");
const drawer = document.getElementById("drawer");

burger?.addEventListener("click", () => {
  drawer?.classList.toggle("is-open");
});