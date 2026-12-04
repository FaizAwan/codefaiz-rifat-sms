/* ==========================================================
   db.js - Data layer
   Stores six tables in localStorage: students, classes,
   attendance, fees, exams, results. Also holds users and
   all the calculation helpers (fee totals, attendance %,
   exam marks, grades) so every page uses the same math.
   ========================================================== */

const DB = (() => {
  const KEY = "educore_db_v1";

  // Empty database template
  const emptyDB = () => ({
    users: [],       // login accounts (password stored as hash only)
    students: [],    // admissions
    classes: [],
    attendance: [],  // one row per student per date
    fees: [],        // fee challans
    exams: [],
    results: []      // marks per student per exam
  });

  let data = null;

  function load() {
    if (data) return data;
    const raw = localStorage.getItem(KEY);
    data = raw ? JSON.parse(raw) : null;
    if (!data) {
      data = emptyDB();
      seed();
      save();
    }
    return data;
  }

  function save() {
    localStorage.setItem(KEY, JSON.stringify(data));
  }

  function uid(prefix) {
    return prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }

  // ---------- Password hashing (SHA-256 + random salt) ----------
  async function hashPassword(password, salt) {
    const bytes = new TextEncoder().encode(salt + ":" + password);
    const digest = await crypto.subtle.digest("SHA-256", bytes);
    return Array.from(new Uint8Array(digest))
      .map(b => b.toString(16).padStart(2, "0")).join("");
  }
  function newSalt() {
    const arr = crypto.getRandomValues(new Uint8Array(16));
    return Array.from(arr).map(b => b.toString(16).padStart(2, "0")).join("");
  }
  async function makeUser(username, password, role, linkedId) {
    const salt = newSalt();
    return {
      id: uid("u"),
      username,
      role,              // admin | teacher | student | parent
      linkedId: linkedId || null, // student id for student/parent accounts
      salt,
      passwordHash: await hashPassword(password, salt)
    };
  }

  // ---------- Seed demo data ----------
  async function seed() {
    const today = new Date();
    const fmt = d => d.toISOString().slice(0, 10);

    // Classes
    data.classes = [
      { id: "c1", name: "Grade 8", section: "A", teacher: "Mr. Ali Raza", room: "101", capacity: 40 },
      { id: "c2", name: "Grade 9", section: "B", teacher: "Ms. Sara Khan", room: "205", capacity: 40 },
      { id: "c3", name: "Grade 10", section: "A", teacher: "Mr. Bilal Ahmed", room: "310", capacity: 35 }
    ];

    // Students (admissions)
    data.students = [
      { id: "S001", name: "Ahmed Hassan", gender: "Male", dob: "2011-03-14", classId: "c1", parentName: "Hassan Malik", phone: "0300-1111111", address: "Lahore", admittedOn: "2023-04-01" },
      { id: "S002", name: "Fatima Noor", gender: "Female", dob: "2010-07-22", classId: "c2", parentName: "Noor Ahmad", phone: "0301-2222222", address: "Karachi", admittedOn: "2023-04-01" },
      { id: "S003", name: "Usman Tariq", gender: "Male", dob: "2009-11-05", classId: "c3", parentName: "Tariq Mehmood", phone: "0302-3333333", address: "Islamabad", admittedOn: "2023-04-02" },
      { id: "S004", name: "Zara Iqbal", gender: "Female", dob: "2011-01-30", classId: "c1", parentName: "Iqbal Shah", phone: "0303-4444444", address: "Lahore", admittedOn: "2023-04-02" }
    ];

    // Attendance for the last 10 school days (present / absent / leave)
    const statuses = ["Present", "Present", "Present", "Absent", "Present", "Leave", "Present", "Present", "Absent", "Present"];
    for (let i = 0; i < 10; i++) {
      const d = new Date(today);
      d.setDate(today.getDate() - (10 - i));
      data.students.forEach((s, idx) => {
        const st = (idx === 1 && i % 4 === 0) ? "Absent" : statuses[(i + idx) % statuses.length];
        data.attendance.push({ id: uid("a"), studentId: s.id, date: fmt(d), status: st });
      });
    }

    // Fees (challans). Status is computed later from paid amount and due date.
    const due1 = fmt(new Date(today.getFullYear(), today.getMonth() - 1, 10));
    const due2 = fmt(new Date(today.getFullYear(), today.getMonth() + 1, 10));
    data.students.forEach((s, idx) => {
      data.fees.push({ id: uid("f"), challanNo: "CH-" + (1001 + idx * 2), studentId: s.id, month: "Last Month", feeType: "Tuition", amount: 5000, paid: 5000, dueDate: due1 });
      data.fees.push({ id: uid("f"), challanNo: "CH-" + (1002 + idx * 2), studentId: s.id, month: "This Month", feeType: "Tuition + Transport", amount: 6500, paid: idx % 2 === 0 ? 3000 : 0, dueDate: due2 });
    });

    // Exams
    data.exams = [
      { id: "e1", name: "Mid Term 2024", classId: "c1", subject: "Mathematics", date: "2024-09-10", totalMarks: 100, passMarks: 40 },
      { id: "e2", name: "Mid Term 2024", classId: "c1", subject: "English", date: "2024-09-12", totalMarks: 100, passMarks: 40 },
      { id: "e3", name: "Mid Term 2024", classId: "c2", subject: "Science", date: "2024-09-11", totalMarks: 100, passMarks: 40 },
      { id: "e4", name: "Mid Term 2024", classId: "c3", subject: "Mathematics", date: "2024-09-13", totalMarks: 100, passMarks: 40 }
    ];

    // Results (marks obtained per student per exam)
    data.results = [
      { id: uid("r"), examId: "e1", studentId: "S001", marks: 78 },
      { id: uid("r"), examId: "e2", studentId: "S001", marks: 64 },
      { id: uid("r"), examId: "e1", studentId: "S004", marks: 91 },
      { id: uid("r"), examId: "e2", studentId: "S004", marks: 55 },
      { id: uid("r"), examId: "e3", studentId: "S002", marks: 33 },
      { id: uid("r"), examId: "e4", studentId: "S003", marks: 85 }
    ];

    // Users. Passwords are hashed, never stored in plain text.
    data.users = [
      await makeUser("admin", "admin123", "admin"),
      await makeUser("teacher1", "teacher123", "teacher"),
      await makeUser("S001", "student123", "student", "S001"),
      await makeUser("parent1", "parent123", "parent", "S001")
    ];
  }

  // ---------- Generic CRUD ----------
  function list(table) { return load()[table]; }
  function get(table, id) { return list(table).find(r => r.id === id) || null; }
  function insert(table, row) {
    row.id = row.id || uid(table[0]);
    list(table).push(row);
    save();
    return row;
  }
  function update(table, id, patch) {
    const row = get(table, id);
    if (row) Object.assign(row, patch);
    save();
    return row;
  }
  function remove(table, id) {
    data[table] = list(table).filter(r => r.id !== id);
    save();
  }
  function reset() {
    localStorage.removeItem(KEY);
    data = null;
    location.reload();
  }

  // ---------- Calculations (single source of truth) ----------

  // Fee status for one challan: Paid / Partial / Overdue / Unpaid
  function feeStatus(f) {
    if (f.paid >= f.amount) return "Paid";
    const overdue = new Date(f.dueDate) < new Date(new Date().toISOString().slice(0, 10));
    if (f.paid > 0) return overdue ? "Overdue" : "Partial";
    return overdue ? "Overdue" : "Unpaid";
  }
  // Pending amount for one challan
  function feePending(f) { return Math.max(0, f.amount - f.paid); }

  // Totals across a set of challans
  function feeTotals(fees) {
    return fees.reduce((t, f) => {
      t.amount += f.amount;
      t.paid += f.paid;
      t.pending += feePending(f);
      return t;
    }, { amount: 0, paid: 0, pending: 0 });
  }

  // Attendance % = present days / total recorded days * 100
  // Leave counts as "attended" for percentage purposes (excused); only Absent reduces it.
  function attendancePct(studentId) {
    const rows = list("attendance").filter(a => a.studentId === studentId);
    if (rows.length === 0) return null;
    const attended = rows.filter(a => a.status !== "Absent").length;
    return Math.round((attended / rows.length) * 1000) / 10; // one decimal
  }
  function attendanceCounts(studentId) {
    const rows = list("attendance").filter(a => a.studentId === studentId);
    return {
      total: rows.length,
      present: rows.filter(a => a.status === "Present").length,
      absent: rows.filter(a => a.status === "Absent").length,
      leave: rows.filter(a => a.status === "Leave").length
    };
  }

  // Grade from percentage
  function grade(pct) {
    if (pct >= 90) return "A+";
    if (pct >= 80) return "A";
    if (pct >= 70) return "B";
    if (pct >= 60) return "C";
    if (pct >= 50) return "D";
    if (pct >= 40) return "E";
    return "F";
  }

  // Result for one student in one exam
  function examResult(studentId, examId) {
    const exam = get("exams", examId);
    const r = list("results").find(x => x.studentId === studentId && x.examId === examId);
    if (!exam || !r) return null;
    const pct = Math.round((r.marks / exam.totalMarks) * 1000) / 10;
    return {
      subject: exam.subject,
      totalMarks: exam.totalMarks,
      passMarks: exam.passMarks,
      marks: r.marks,
      percentage: pct,
      grade: grade(pct),
      status: r.marks >= exam.passMarks ? "Pass" : "Fail"
    };
  }

  // Full result card for a student across all exams they have results for
  function resultCard(studentId) {
    const rows = list("results").filter(r => r.studentId === studentId);
    const items = rows.map(r => ({ exam: get("exams", r.examId), ...examResult(studentId, r.examId) }));
    const totalObtained = items.reduce((s, i) => s + i.marks, 0);
    const totalMax = items.reduce((s, i) => s + i.totalMarks, 0);
    const pct = totalMax ? Math.round((totalObtained / totalMax) * 1000) / 10 : 0;
    return { items, totalObtained, totalMax, percentage: pct, grade: grade(pct), overall: items.every(i => i.status === "Pass") ? "Pass" : "Fail" };
  }

  // Class name helper
  function className(classId) {
    const c = get("classes", classId);
    return c ? `${c.name} - ${c.section}` : "-";
  }
  function studentName(studentId) {
    const s = get("students", studentId);
    return s ? s.name : "-";
  }

  return {
    load, save, list, get, insert, update, remove, reset, uid, hashPassword,
    makeUser, feeStatus, feePending, feeTotals, attendancePct, attendanceCounts,
    grade, examResult, resultCard, className, studentName
  };
})();