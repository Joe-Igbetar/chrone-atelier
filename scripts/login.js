import { supabase } from "./supabaseClient.js";

const form = document.getElementById("loginForm");
const msg = document.getElementById("msg");

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  msg.textContent = "Logging in…";

  const email = document.getElementById("email").value.trim();
  const password = document.getElementById("password").value;

  const { error } = await supabase.auth.signInWithPassword({ email, password });

  if (error){
    msg.textContent = error.message;
    return;
  }

  // Get logged-in user
  const { data: userData } = await supabase.auth.getUser();
  const user = userData?.user;

  if (!user) {
    window.location.href = "login.html";
    return;
  }

  // Fetch role from profiles
  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();

  if (profileError) {
    msg.textContent = profileError.message;
    return;
  }

  // Redirect based on role
  if (profile?.role === "admin") {
    window.location.href = "admin/products.html";
  } else {
    window.location.href = "account.html";
  }
});