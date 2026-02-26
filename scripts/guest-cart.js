// scripts/guest-cart.js
const KEY = "hybrid_guest_cart_v1";

export function getGuestCart(){
  try { return JSON.parse(localStorage.getItem(KEY) || "[]"); }
  catch { return []; }
}

export function setGuestCart(items){
  localStorage.setItem(KEY, JSON.stringify(items || []));
}

export function clearGuestCart(){
  localStorage.removeItem(KEY);
}

export function addGuestItem({ product_id, name, price_ngn, image_url }, qty = 1){
  const items = getGuestCart();
  const i = items.find(x => x.product_id === product_id);
  if (i) i.qty += qty;
  else items.push({ product_id, name, price_ngn, image_url, qty });
  setGuestCart(items);
  return items;
}

export function setGuestQty(product_id, qty){
  const items = getGuestCart().map(x => x.product_id === product_id ? ({ ...x, qty }) : x);
  setGuestCart(items);
  return items;
}

export function removeGuestItem(product_id){
  const items = getGuestCart().filter(x => x.product_id !== product_id);
  setGuestCart(items);
  return items;
}

export function guestSubtotal(items){
  return (items || []).reduce((s, it) => s + (Number(it.price_ngn || 0) * Number(it.qty || 0)), 0);
}

export function guestCount(items){
  return (items || []).reduce((s, it) => s + Number(it.qty || 0), 0);
}