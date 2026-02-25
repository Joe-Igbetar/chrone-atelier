// scripts/latest-carousel.js (INFINITE + SMOOTH + PAUSE ON HOVER)

const track = document.getElementById("homeProductGrid");
const prevBtn = document.getElementById("latestPrev");
const nextBtn = document.getElementById("latestNext");
const viewport = document.querySelector("#latest .carousel-viewport");
const carousel = document.getElementById("latestCarousel");

let step = 0;               // slide width + gap
let visible = 1;            // slides visible in viewport
let realCount = 0;          // number of real slides
let index = 0;              // current index in track INCLUDING clones
let clonesEachSide = 0;

let timer = null;
let isReady = false;

function gapPx(){
  if (!track) return 0;
  return parseFloat(getComputedStyle(track).gap || "0");
}

function measure(){
  if (!track || !viewport) return false;

  const first = track.querySelector(".p-card:not([data-clone='1'])");
  if (!first) return false;

  const gap = gapPx();
  step = first.getBoundingClientRect().width + gap;

  // how many cards fit in the viewport (at least 1)
  visible = Math.max(1, Math.floor(viewport.clientWidth / step));

  return true;
}

function clearClones(){
  if (!track) return;
  track.querySelectorAll("[data-clone='1']").forEach(n => n.remove());
}

function buildClones(){
  if (!track) return;

  clearClones();

  const realSlides = [...track.querySelectorAll(".p-card")].filter(el => el.dataset.clone !== "1");
  realCount = realSlides.length;

  if (!realCount) return;

  // clones needed for seamless looping (a bit more than visible)
  clonesEachSide = Math.min(realCount, visible + 1);

  // Clone last N to front
  const head = realSlides.slice(-clonesEachSide).map(el => {
    const c = el.cloneNode(true);
    c.dataset.clone = "1";
    return c;
  });

  // Clone first N to end
  const tail = realSlides.slice(0, clonesEachSide).map(el => {
    const c = el.cloneNode(true);
    c.dataset.clone = "1";
    return c;
  });

  head.forEach(c => track.insertBefore(c, track.firstChild));
  tail.forEach(c => track.appendChild(c));

  // Start at first REAL slide (after the head clones)
  index = clonesEachSide;
  snapTo(index);
  isReady = true;
}

function translateTo(i){
  if (!track) return;
  track.style.transform = `translate3d(${-i * step}px, 0, 0)`;
}

function snapTo(i){
  if (!track) return;
  // snap without animation
  track.classList.add("no-anim");
  translateTo(i);
  // force reflow so transition removal applies
  track.offsetHeight;
  track.classList.remove("no-anim");
}

function goTo(i){
  index = i;
  translateTo(index);
}

function next(){
  if (!isReady) return;
  goTo(index + 1);
}

function prev(){
  if (!isReady) return;
  goTo(index - 1);
}

prevBtn?.addEventListener("click", (e) => {
  e.preventDefault();
  stopAuto();
  prev();
  startAuto();
});

nextBtn?.addEventListener("click", (e) => {
  e.preventDefault();
  stopAuto();
  next();
  startAuto();
});

// Seamless correction when hitting clones
track?.addEventListener("transitionend", () => {
  if (!isReady) return;

  // moved into tail clones
  if (index >= clonesEachSide + realCount) {
    index = clonesEachSide; // back to first real
    snapTo(index);
  }

  // moved into head clones
  if (index < clonesEachSide) {
    index = clonesEachSide + realCount - 1; // last real
    snapTo(index);
  }
});

// Autoplay (continuous)
function startAuto(){
  if (!carousel || !isReady) return;
  stopAuto();

  timer = setInterval(() => {
    next();
  }, 5200);
}

function stopAuto(){
  if (timer) clearInterval(timer);
  timer = null;
}

// Pause on hover
carousel?.addEventListener("mouseenter", stopAuto);
carousel?.addEventListener("mouseleave", startAuto);

// Rebuild on resize (keeps step/visible correct)
let resizeTimer = null;
window.addEventListener("resize", () => {
  if (!track) return;
  stopAuto();
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    init();   // re-measure + rebuild clones
  }, 150);
});

// Init once products are rendered by home-products.js
function init(){
  if (!track || !viewport) return;

  // Must have real slides first
  const hasCards = track.querySelector(".p-card");
  if (!hasCards) return;

  // Ensure track has correct class (in case)
  track.classList.add("carousel-track");

  // Measure sizes and rebuild
  const ok = measure();
  if (!ok) return;

  buildClones();

  // Buttons always usable in infinite carousel
  if (prevBtn) prevBtn.disabled = false;
  if (nextBtn) nextBtn.disabled = false;

  startAuto();
}

// Observe until cards arrive
if (track) {
  const obs = new MutationObserver(() => {
    const hasCards = track.querySelector(".p-card");
    if (hasCards) {
      obs.disconnect();
      init();
    }
  });
  obs.observe(track, { childList: true, subtree: true });

  // Also try immediately (in case cards already exist)
  init();
}