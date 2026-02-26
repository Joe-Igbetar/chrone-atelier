// scripts/theme.js

const STORAGE_KEY = "chrone_theme";
const root = document.documentElement;
const toggle = document.getElementById("themeToggle");

// Load saved preference
const saved = localStorage.getItem(STORAGE_KEY);
if (saved === "light") {
  root.setAttribute("data-theme", "light");
  if (toggle) toggle.textContent = "🌙";
}

// Toggle
toggle?.addEventListener("click", () => {
  const isLight = root.getAttribute("data-theme") === "light";

  if (isLight) {
    root.removeAttribute("data-theme");
    localStorage.setItem(STORAGE_KEY, "dark");
    toggle.textContent = "☀";
  } else {
    root.setAttribute("data-theme", "light");
    localStorage.setItem(STORAGE_KEY, "light");
    toggle.textContent = "🌙";
  }
});