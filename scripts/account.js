import { supabase } from "./supabaseClient.js";

const emailEl = document.getElementById("userEmail");
const msg = document.getElementById("msg");
const logoutBtn = document.getElementById("logoutBtn");

const { data: { user } } = await supabase.auth.getUser();

if (!user){
  window.location.href = "login.html";
} else {
  emailEl.textContent = `Signed in as: ${user.email}`;
}

logoutBtn.addEventListener("click", async () => {
  msg.textContent = "Signing out…";
  await supabase.auth.signOut();
  window.location.href = "login.html";
});