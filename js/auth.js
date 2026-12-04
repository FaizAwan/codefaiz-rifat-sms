/* ==========================================================
   auth.js - Login, session, and routing to the right dashboard
   The session only stores the user id and role, never the
   password. Logout clears the session.
   ========================================================== */

const Auth = (() => {
  const SESSION_KEY = "educore_session";

  function current() {
    const raw = sessionStorage.getItem(SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  }

  async function login(role, username, password) {
    DB.load();
    const user = DB.list("users").find(u => u.username === username && u.role === role);
    if (!user) return { ok: false, msg: "Invalid username or password." };
    const hash = await DB.hashPassword(password, user.salt);
    if (hash !== user.passwordHash) return { ok: false, msg: "Invalid username or password." };
    sessionStorage.setItem(SESSION_KEY, JSON.stringify({ id: user.id, role: user.role, username: user.username, linkedId: user.linkedId }));
    return { ok: true };
  }

  function logout() {
    sessionStorage.removeItem(SESSION_KEY);
    location.href = "index.html";
  }

  // Protect pages: redirect to login if no session or wrong role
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

// ---- Login page wiring (only runs on index.html) ----
document.addEventListener("DOMContentLoaded", () => {
  const form = document.getElementById("loginForm");
  if (!form) return;

  // Already logged in? Go straight to the dashboard
  const s = Auth.current();
  if (s) { location.href = "app.html"; return; }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const role = document.getElementById("role").value;
    const username = document.getElementById("username").value.trim();
    const password = document.getElementById("password").value;
    const err = document.getElementById("loginError");
    err.textContent = "";

    const res = await Auth.login(role, username, password);
    if (res.ok) location.href = "app.html";
    else err.textContent = res.msg;
  });
});