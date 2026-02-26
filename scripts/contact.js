// scripts/contact.js

// ====== CONFIG ======
const WHATSAPP_PHONE = "2349013249301"; // 
const SUPPORT_EMAIL = "babyjojo47@outlook.com";

// ====== YEAR ======
const yearEl = document.getElementById("year");
if (yearEl) yearEl.textContent = new Date().getFullYear();

// ====== WHATSAPP INTEGRATION ======
// Works for both mobile + desktop WhatsApp Web
function buildWhatsAppUrl(messageText) {
  const text = encodeURIComponent(messageText);
  // wa.me is clean, universal
  return `https://wa.me/${WHATSAPP_PHONE}?text=${text}`;
}

// If you have a WhatsApp card/button in contact.html, give it id="waLink"
const waLink = document.getElementById("waLink");
if (waLink) {
  const msg = "Hi Chrone Atelier — I have a question about a watch (availability / pricing / sourcing).";
  waLink.href = buildWhatsAppUrl(msg);
  waLink.target = "_blank";
  waLink.rel = "noreferrer";
}

// Optional: if you want the footer WhatsApp link to work too, set aria-label="WhatsApp" already exists.
// We'll target it:
const footerWhatsApp = document.querySelector('.footer a[aria-label="WhatsApp"]');
if (footerWhatsApp) {
  const msg = "Hi Chrone Atelier — I need support with an order / product inquiry.";
  footerWhatsApp.href = buildWhatsAppUrl(msg);
  footerWhatsApp.target = "_blank";
  footerWhatsApp.rel = "noreferrer";
}

// Optional: set footer email quickly if you want:
const mailLink = document.getElementById("mailLink");
if (mailLink) {
  mailLink.href = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent("Chrone Atelier Inquiry")}`;
}

// ====== CONTACT FORM (mailto fallback) ======
const form = document.getElementById("contactForm");
const msgEl = document.getElementById("contactMsg");

function setMsg(text, ok = false) {
  if (!msgEl) return;
  msgEl.textContent = text;
  msgEl.style.color = ok ? "rgba(120,255,180,.95)" : "rgba(255,180,180,.95)";
}

form?.addEventListener("submit", (e) => {
  e.preventDefault();

  const name = document.getElementById("cName")?.value?.trim() || "";
  const email = document.getElementById("cEmail")?.value?.trim() || "";
  const subject = document.getElementById("cSubject")?.value?.trim() || "";
  const body = document.getElementById("cMessage")?.value?.trim() || "";

  if (!name || !email || !subject || !body) {
    setMsg("Please complete all fields.");
    return;
  }

  setMsg("Opening email…", true);

  const s = encodeURIComponent(`[Chrone Atelier] ${subject}`);
  const b = encodeURIComponent(`Name: ${name}\nEmail: ${email}\n\n${body}`);
  window.location.href = `mailto:${SUPPORT_EMAIL}?subject=${s}&body=${b}`;

  form.reset();
});

// ====== ANIMATED TRUST BADGES ======
// Requirement: your hero badges container should exist, e.g.
// <div class="hero-badges" id="trustBadges"> ... children ... </div>
const badgeWrap = document.getElementById("trustBadges");

function animateBadges() {
  if (!badgeWrap) return;
  const badges = [...badgeWrap.children];

  // add base styles via class so CSS can animate
  badgeWrap.classList.add("trust-anim-ready");
  badges.forEach((b, i) => {
    b.style.animationDelay = `${i * 120}ms`;
    b.classList.add("trust-badge");
  });

  // trigger
  requestAnimationFrame(() => {
    badgeWrap.classList.add("trust-anim-in");
  });
}

// Animate on view (best), and also on load as fallback
if (badgeWrap && "IntersectionObserver" in window) {
  const io = new IntersectionObserver((entries) => {
    const ent = entries[0];
    if (ent?.isIntersecting) {
      animateBadges();
      io.disconnect();
    }
  }, { threshold: 0.25 });
  io.observe(badgeWrap);
} else {
  // fallback
  animateBadges();
}