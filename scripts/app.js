// scripts/app.js
import { supabase } from "./supabaseClient.js";

function setLink(a, { href, text } = {}) {
  if (!a) return;
  if (href) a.setAttribute("href", href);
  if (text) a.textContent = text;
}

function findNavLoginLinks() {
  const scope = document.querySelector("header") || document;
  return Array.from(scope.querySelectorAll('a[href="login.html"]'));
}

function findFooterMyAccountLinks() {
  const footer = document.querySelector("footer");
  if (!footer) return [];
  return Array.from(footer.querySelectorAll('a[href="account.html"]'));
}

function revealAuthLinks() {
  document.documentElement.classList.add("auth-ready");
}

(async () => {
  try {
    const { data } = await supabase.auth.getUser();
    const user = data?.user;

    // If logged out:
    if (!user) {
      for (const a of findFooterMyAccountLinks()) {
        setLink(a, { href: "login.html" });
      }
      revealAuthLinks();
      return;
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .single();

    const role = (profile?.role || "").trim().toLowerCase();
    const isAdmin = role === "admin";
    const onAdminPage = window.location.pathname.includes("/admin/");

    // Admin enforcement
    if (isAdmin && !onAdminPage) {
      window.location.href = "admin/products.html";
      return;
    }

    // Customer: swap nav Login -> Account
    if (!isAdmin) {
      for (const a of findNavLoginLinks()) {
        setLink(a, { href: "account.html", text: "Account" });
      }

      for (const a of findFooterMyAccountLinks()) {
        setLink(a, { href: "account.html" });
      }
    }

    revealAuthLinks();
  } catch {
    // do nothing (never block page load)
  }
})();

// Mobile burger toggle (keep yours)
const burger = document.getElementById("burger");
const drawer = document.getElementById("drawer");

burger?.addEventListener("click", () => {
  drawer?.classList.toggle("is-open");
});