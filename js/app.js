/* ==========================================================
   app.js - Builds the sidebar for the logged-in role and
   switches pages. Each role only sees its own menu.
   ========================================================== */

(() => {
  DB.load();
  const session = Auth.requireRole("admin", "teacher", "student", "parent");
  if (!session) return;

  // Menus per role. Keys map to render functions in the switch below.
  const MENUS = {
    admin: [
      ["dashboard", "📊 Dashboard"],
      ["departments", "🏢 Departments"],
      ["doctors", "🩺 Doctors"],
      ["staff", "👥 Staff"],
      ["patients", "🧑‍⚕️ Patients"],
      ["appointments", "📅 Appointments"],
      ["records", "📋 Medical Records"],
      ["billing", "💰 Billing"],
      ["pharmacy", "💊 Pharmacy"],
      ["lab", "🧪 Laboratory"],
      ["emergency", "🚑 Emergency"],
      ["reports", "🖨 Reports"]
    ],
    teacher: [
      ["dashboard", "📊 Dashboard"],
      ["patients", "🧑‍⚕️ Patients"],
      ["appointments", "📅 Appointments"],
      ["records", "📋 Medical Records"],
      ["pharmacy", "💊 Pharmacy"],
      ["lab", "🧪 Laboratory"],
      ["emergency", "🚑 Emergency"],
      ["doctors", "🩺 Doctors (view)"]
    ],
    student: [
      ["mydash", "🏠 My Dashboard"],
      ["myappts", "📅 My Appointments"],
      ["myrecords", "📋 My Records"],
      ["mylab", "🧪 My Lab Reports"],
      ["mybilling", "💰 My Bills"]
    ],
    parent: [
      ["mydash", "🏠 Patient Dashboard"],
      ["myappts", "📅 Appointments"],
      ["myrecords", "📋 Records"],
      ["mylab", "🧪 Lab Reports"],
      ["mybilling", "💰 Bills"]
    ]
  };

  const canEdit = session.role === "admin" || session.role === "teacher";
  const linkedPatientId = session.linkedId;
  const menu = MENUS[session.role];

  document.getElementById("roleTag").textContent = session.role === "student" ? "patient portal"
    : session.role === "parent" ? "family portal" : session.role + " portal";
  document.getElementById("whoami").textContent = "Signed in as " + session.username;
  document.getElementById("logoutBtn").onclick = Auth.logout;

  const nav = document.getElementById("nav");
  nav.innerHTML = menu.map(([key, label]) => `<div class="nav-link" data-page="${key}">${label}</div>`).join("");

  const content = document.getElementById("content");
  const sidebar = document.getElementById("sidebar");
  document.getElementById("menuToggle").onclick = () => sidebar.classList.toggle("open");

  function render(key) {
    content.innerHTML = "";
    const isAdmin = session.role === "admin";
    switch (key) {
      case "dashboard":    Pages.dashboard(content, isAdmin); break;
      case "departments":  Pages.departments(content, isAdmin); break;
      case "doctors":      Pages.doctors(content, isAdmin); break;
      case "staff":        Pages.staff(content, isAdmin); break;
      case "patients":     Pages.patients(content, canEdit); break;
      case "appointments": Pages.appointments(content, canEdit); break;
      case "records":      Pages.records(content, canEdit); break;
      case "billing":      Pages.billing(content, isAdmin); break;
      case "pharmacy":     Pages.pharmacy(content, canEdit); break;
      case "lab":          Pages.lab(content, canEdit); break;
      case "emergency":    Pages.emergency(content, canEdit); break;
      case "reports":      Pages.reports(content); break;

      // Patient and family: only the linked patient's data
      case "mydash":       Pages.myDashboard(content, linkedPatientId); break;
      case "myappts":      Pages.myAppointments(content, linkedPatientId); break;
      case "myrecords":    Pages.myRecords(content, linkedPatientId); break;
      case "mylab":        Pages.myLab(content, linkedPatientId); break;
      case "mybilling":    Pages.myBilling(content, linkedPatientId); break;
    }
    nav.querySelectorAll(".nav-link").forEach(n => n.classList.toggle("active", n.dataset.page === key));
    sidebar.classList.remove("open");
    window.scrollTo(0, 0);
  }

  nav.querySelectorAll(".nav-link").forEach(n => n.onclick = () => render(n.dataset.page));
  render(menu[0][0]);
})();