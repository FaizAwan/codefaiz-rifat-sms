/* ==========================================================
   app.js - Builds the sidebar for the logged-in role and
   switches between pages. Each role only gets its own menu.
   ========================================================== */

(() => {
  DB.load();
  const session = Auth.requireRole("admin", "teacher", "student", "parent");
  if (!session) return;

  // Menu items per role. Pages are keyed by name.
  const MENUS = {
    admin: [
      ["dashboard", "📊 Dashboard"],
      ["students", "🎓 Admissions"],
      ["classes", "🏫 Classes"],
      ["attendance", "🗓 Attendance"],
      ["fees", "💰 Fees & Challans"],
      ["exams", "📝 Exams"],
      ["results", "📈 Results"],
      ["resultcard", "🧾 Result Cards"]
    ],
    teacher: [
      ["dashboard", "📊 Dashboard"],
      ["students", "🎓 Students (view)"],
      ["classes", "🏫 Classes"],
      ["attendance", "🗓 Attendance"],
      ["exams", "📝 Exams"],
      ["results", "📈 Results"],
      ["resultcard", "🧾 Result Cards"]
    ],
    student: [
      ["mydash", "🏠 My Dashboard"],
      ["myattendance", "🗓 My Attendance"],
      ["myfees", "💰 My Fees"],
      ["myresult", "🧾 My Result Card"]
    ],
    parent: [
      ["mydash", "🏠 Child Dashboard"],
      ["myattendance", "🗓 Attendance"],
      ["myfees", "💰 Fees & Challans"],
      ["myresult", "🧾 Result Card"]
    ]
  };

  const staffCanEdit = session.role === "admin" || session.role === "teacher";
  const menu = MENUS[session.role];

  // Who is the logged-in student/parent linked to?
  const linkedStudentId = session.linkedId;

  document.getElementById("roleTag").textContent = session.role + " portal";
  document.getElementById("whoami").textContent = "Signed in as " + session.username;
  document.getElementById("logoutBtn").onclick = Auth.logout;

  const nav = document.getElementById("nav");
  nav.innerHTML = menu.map(([key, label]) => `<div class="nav-link" data-page="${key}">${label}</div>`).join("");

  const content = document.getElementById("content");
  const sidebar = document.getElementById("sidebar");
  document.getElementById("menuToggle").onclick = () => sidebar.classList.toggle("open");

  // Route: which page function to draw
  function render(key) {
    content.innerHTML = "";
    switch (key) {
      case "dashboard":   Pages.dashboard(content); break;
      case "students":    Pages.students(content, session.role === "admin"); break;
      case "classes":     Pages.classes(content, session.role === "admin"); break;
      case "attendance":  Pages.attendance(content, staffCanEdit); break;
      case "fees":        Pages.fees(content, session.role === "admin"); break;
      case "exams":       Pages.exams(content, staffCanEdit); break;
      case "results":     Pages.results(content, staffCanEdit); break;
      case "resultcard":  Pages.resultCard(content, null, true); break;

      // Student and parent screens: only their own linked student
      case "mydash":      Pages.myDashboard(content, linkedStudentId); break;
      case "myattendance":Pages.myAttendance(content, linkedStudentId); break;
      case "myfees":      Pages.myFees(content, linkedStudentId); break;
      case "myresult":    Pages.resultCard(content, linkedStudentId, false); break;
    }
    nav.querySelectorAll(".nav-link").forEach(n => n.classList.toggle("active", n.dataset.page === key));
    sidebar.classList.remove("open");
    window.scrollTo(0, 0);
  }

  nav.querySelectorAll(".nav-link").forEach(n => n.onclick = () => render(n.dataset.page));
  render(menu[0][0]);
})();