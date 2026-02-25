// scripts/home.js
const yearEl = document.getElementById("year");
if (yearEl) yearEl.textContent = new Date().getFullYear();

// --- Reviews marquee ---
const reviews = [
  { name: "Ayo • Lagos", stars: 5, text: "Packaging was immaculate. Watch looked even better in person.", meta: "Purchased: Royal Oak Offshore" },
  { name: "Damilola • Abuja", stars: 5, text: "Fast delivery and legit pieces. Support was responsive.", meta: "Purchased: Datejust" },
  { name: "Tunde • PH", stars: 4, text: "Smooth experience. I’d love more close-up photos, but overall solid.", meta: "Purchased: GMT-Master II" },
  { name: "Zainab • Kano", stars: 5, text: "The condition was exactly as described. Clean, premium feel.", meta: "Purchased: Richard Mille" },
  { name: "Chidi • Enugu", stars: 5, text: "Best online buying experience I’ve had for luxury items.", meta: "Purchased: AP Code 11.59" },
];

function stars(n){
  return "★★★★★".slice(0, Math.max(0, Math.min(5, n)));
}

const track = document.getElementById("reviewsTrack");
if (track){
  const cards = reviews.map(r => `
    <article class="review-card">
      <div class="review-top">
        <div class="review-name">${r.name}</div>
        <div class="review-stars">${stars(r.stars)}</div>
      </div>
      <div class="review-text">“${r.text}”</div>
      <div class="review-meta">${r.meta}</div>
    </article>
  `).join("");

  // Duplicate for smooth infinite scroll
  track.innerHTML = cards + cards;
}

// --- Hero media rotation ---
const heroImg = document.getElementById("heroMediaImg");
const heroLine = document.getElementById("heroMediaLine");

const heroSlides = [
  { src: "assets/img/hero-1.jpg", line: "New drops weekly" },
  { src: "assets/img/hero-2.jpg", line: "Curated luxury selection" },
  { src: "assets/img/hero-3.jpg", line: "Verified inventory only" },
];

let heroIdx = 0;

function swapHero(){
  if (!heroImg) return;

  heroIdx = (heroIdx + 1) % heroSlides.length;
  const s = heroSlides[heroIdx];

  heroImg.style.opacity = "0.25";

  setTimeout(() => {
    heroImg.src = s.src;
    heroImg.style.opacity = "1";
    if (heroLine) heroLine.textContent = s.line;
  }, 200);
}

if (heroImg && heroSlides.length > 1){
  // Ensure first slide applies if your HTML default differs
  heroImg.src = heroSlides[0].src;
  if (heroLine) heroLine.textContent = heroSlides[0].line;

  setInterval(swapHero, 5200);
}