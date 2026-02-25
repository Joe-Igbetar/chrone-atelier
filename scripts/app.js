// scripts/app.js

// Mobile burger toggle
const burger = document.getElementById("burger");
const drawer = document.getElementById("drawer");

burger?.addEventListener("click", () => {
  drawer?.classList.toggle("is-open");
});