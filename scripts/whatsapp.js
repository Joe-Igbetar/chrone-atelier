// scripts/whatsapp.js
const WHATSAPP_PHONE = "2349013249301"; // <-- CHANGE THIS (no +). Example: 2348012345678

function waUrl(text) {
  return `https://wa.me/${WHATSAPP_PHONE}?text=${encodeURIComponent(text)}`;
}

// Set footer year everywhere
const yearEl = document.getElementById("year");
if (yearEl) yearEl.textContent = new Date().getFullYear();

// CTA WhatsApp button (exists on index.html now)
const waCta = document.getElementById("waLink");
if (waCta) {
  const msg = "Hi Chrone Atelier — I need help with availability, pricing, or sourcing a watch.";
  waCta.href = waUrl(msg);
  waCta.target = "_blank";
  waCta.rel = "noreferrer";
}

// Footer WhatsApp link
const footerWa = document.querySelector('.footer a[aria-label="WhatsApp"]');
if (footerWa) {
  const msg = "Hi Chrone Atelier — I need support with an order / product inquiry.";
  footerWa.href = waUrl(msg);
  footerWa.target = "_blank";
  footerWa.rel = "noreferrer";
}