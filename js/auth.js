/* ==========================================================
   auth.js - Login, session, logout and page protection.
   The session stores only user id, role and linked patient id.
   Passwords are checked by comparing salted SHA-256 hashes.
   ========================================================== */

const Auth = (() => {
  const SESSION_KEY = "medicore_session";

  function current() {
    try {
      const raw = sessionStorage.getItem(SESSION_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  }

  async function login(role, username, password) {
    await DB.ready;
    const user = DB.list("users").find(u => u.username === username && u.role === role);
    if (!user) return { ok: false, msg: "Invalid username or password." };
    const hash = await DB.hashPassword(password, user.salt);
    if (hash !== user.passwordHash) return { ok: false, msg: "Invalid username or password." };
    sessionStorage.setItem(SESSION_KEY, JSON.stringify({
      id: user.id, role: user.role, username: user.username, linkedId: user.linkedId
    }));
    return { ok: true };
  }

  function logout() {
    sessionStorage.removeItem(SESSION_KEY);
    location.href = "index.html";
  }

  // Protect a page: redirect to login if not signed in or wrong role
  function requireRole(...roles) {
    const s = current();
    if (!s || (roles.length && !roles.includes(s.role))) {
      location.href = "index.html";
      return null;
    }
    return s;
  }

  return { login, logout, current, requireRole };
})();

// ---- Login page wiring (runs only on index.html) ----
document.addEventListener("DOMContentLoaded", async () => {
  const form = document.getElementById("loginForm");
  if (!form) return;

  await DB.ready;
  if (Auth.current()) { location.href = "app.html"; return; }

  const btn = form.querySelector("button[type=submit]");
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const role = document.getElementById("role").value;
    const username = document.getElementById("username").value.trim();
    const password = document.getElementById("password").value;
    const err = document.getElementById("loginError");
    err.textContent = "";
    btn.disabled = true;

    try {
      const res = await Auth.login(role, username, password);
      if (res.ok) location.href = "app.html";
      else err.textContent = res.msg;
    } catch (ex) {
      err.textContent = "Something went wrong. Please refresh the page and try again.";
    } finally {
      btn.disabled = false;
    }
  });
});