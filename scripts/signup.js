import { supabase } from "./supabaseClient.js";

const form = document.getElementById("signupForm");
const msg = document.getElementById("msg");
const btn = document.getElementById("signupBtn");

const emailHelp = document.getElementById("emailHelp");
const confirmHelp = document.getElementById("confirmHelp");

// Email must contain @ and a dot domain part
const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Password: at least 8 chars, 1 uppercase, 1 number
const passRe = /^(?=.*[A-Z])(?=.*\d).{8,}$/;

function setMsg(t, ok = false){
  if (!msg) return;
  msg.textContent = t || "";
  msg.style.color = ok ? "rgba(120,255,180,.95)" : "rgba(255,180,180,.95)";
}

function setHelp(el, t){
  if (!el) return;
  el.textContent = t || "";
}

form?.addEventListener("submit", async (e) => {
  e.preventDefault();

  const first_name = document.getElementById("firstName")?.value?.trim() || "";
  const last_name  = document.getElementById("lastName")?.value?.trim() || "";
  const street     = document.getElementById("street")?.value?.trim() || "";
  const city       = document.getElementById("city")?.value?.trim() || "";
  const state      = document.getElementById("state")?.value?.trim() || "";
  const zip        = document.getElementById("zip")?.value?.trim() || "";
  const phone      = document.getElementById("phone")?.value?.trim() || "";
  const email      = document.getElementById("email")?.value?.trim() || "";
  const password   = document.getElementById("password")?.value || "";
  const confirm    = document.getElementById("confirmPassword")?.value || "";

  setMsg("");
  setHelp(emailHelp, "");
  setHelp(confirmHelp, "");

  // Required fields
  if (!first_name || !last_name || !street || !city || !state || !zip || !phone || !email || !password || !confirm){
    setMsg("Please complete all fields.");
    return;
  }

  // Email validation
  if (!emailRe.test(email)){
    setHelp(emailHelp, "Enter a valid email address (must include @).");
    setMsg("Fix your email and try again.");
    return;
  }

  // Password validation
  if (!passRe.test(password)){
    setMsg("Password must be at least 8 characters and include 1 uppercase letter + 1 number.");
    return;
  }

  // Confirm password
  if (password !== confirm){
    setHelp(confirmHelp, "Passwords do not match.");
    setMsg("Fix your password confirmation and try again.");
    return;
  }

  btn && (btn.disabled = true);
  setMsg("Creating account…", true);

  try{
    // 1) Create auth account
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { first_name, last_name, phone, street, city, state, zip }
      }
    });
    if (error) throw error;

    const userId = data.user?.id;
    if (!userId) throw new Error("Signup succeeded but user ID is missing.");

    // 2) Save profile info into public.profiles (THIS IS STEP 4)
    const { error: pErr } = await supabase
      .from("profiles")
      .upsert({
        id: userId,          
        first_name,
        last_name,
        phone,
        street,
        city,
        state,
        zip
      });

    if (pErr) throw pErr;

    setMsg("Account created! Redirecting to login…", true);
    window.location.href = "login.html";
  } catch (err){
    console.error(err);
    setMsg(err?.message || "Signup failed.");
  } finally {
    btn && (btn.disabled = false);
  }
});