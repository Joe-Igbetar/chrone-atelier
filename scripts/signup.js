import { supabase } from "./supabaseClient.js";

const form = document.getElementById("signupForm");
const msg = document.getElementById("msg");

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  msg.textContent = "Creating account…";

  const email = document.getElementById("email").value.trim();
  const password = document.getElementById("password").value;

  const { error } = await supabase.auth.signUp({ email, password });

  if (error){
    msg.textContent = error.message;
    return;
  }

  msg.textContent = "Check your email to confirm your account (if email confirmations are enabled).";
});