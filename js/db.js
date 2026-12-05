/* ==========================================================
   db.js - Data layer for MediCore Hospital
   Tables in localStorage: departments, patients, doctors,
   staff, appointments, records (medical), billing (invoices),
   pharmacy, labTests, emergency, plus users.
   Every calculation (bill totals, lab flags, attendance %)
   lives here so all screens show the same numbers.
   DB.ready is a promise: wait for it before reading data.
   ========================================================== */

const DB = (() => {
  const KEY = "medicore_db_v1";

  const emptyDB = () => ({
    users: [],
    departments: [],
    patients: [],
    doctors: [],
    staff: [],
    appointments: [],   // booking history; used for patient visit %
    records: [],        // medical records (diagnosis, treatment)
    billing: [],        // invoices with items paid/pending
    pharmacy: [],       // medicine inventory and dispensing
    labTests: [],       // lab orders and results
    emergency: []       // emergency cases / triage
  });

  let data = null;

  function readStorage() {
    try {
      const raw = localStorage.getItem(KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null; // corrupted data: rebuild with demo data
    }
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
      role,                       // admin | teacher | student | parent
      linkedId: linkedId || null, // patient id for patient/family accounts
      salt,
      passwordHash: await hashPassword(password, salt)
    };
  }

  // ---------- Seed demo data (async because hashing is async) ----------
  async function seed() {
    const today = new Date();
    const fmt = d => d.toISOString().slice(0, 10);
    const daysAgo = n => { const d = new Date(today); d.setDate(today.getDate() - n); return fmt(d); };
    const daysAhead = n => { const d = new Date(today); d.setDate(today.getDate() + n); return fmt(d); };

    data.departments = [
      { id: "d1", name: "Cardiology", head: "Dr. Imran Qureshi", floor: "2nd", beds: 30, phone: "1001" },
      { id: "d2", name: "Pediatrics", head: "Dr. Ayesha Malik", floor: "1st", beds: 24, phone: "1002" },
      { id: "d3", name: "Orthopedics", head: "Dr. Kamran Ali", floor: "3rd", beds: 20, phone: "1003" },
      { id: "d4", name: "Emergency", head: "Dr. Sara Lodhi", floor: "Ground", beds: 15, phone: "1911" }
    ];

    data.doctors = [
      { id: "D01", name: "Dr. Imran Qureshi", departmentId: "d1", specialty: "Cardiologist", phone: "0300-5550101", fee: 2000, status: "Active" },
      { id: "D02", name: "Dr. Ayesha Malik", departmentId: "d2", specialty: "Pediatrician", phone: "0300-5550102", fee: 1500, status: "Active" },
      { id: "D03", name: "Dr. Kamran Ali", departmentId: "d3", specialty: "Orthopedic Surgeon", phone: "0300-5550103", fee: 2500, status: "On Leave" }
    ];

    data.staff = [
      { id: "ST1", name: "Nadia Yousaf", role: "Nurse", departmentId: "d4", shift: "Morning", phone: "0301-6660001", status: "Active" },
      { id: "ST2", name: "Bilal Hussain", role: "Lab Technician", departmentId: "d4", shift: "Night", phone: "0301-6660002", status: "Active" },
      { id: "ST3", name: "Hina Rafiq", role: "Pharmacist", departmentId: "d1", shift: "Evening", phone: "0301-6660003", status: "Active" }
    ];

    data.patients = [
      { id: "P001", name: "Ahmed Hassan", gender: "Male", dob: "1985-03-14", bloodGroup: "B+", phone: "0300-1111111", address: "Lahore", guardian: "Hassan Malik", allergies: "Penicillin", registeredOn: "2024-01-05" },
      { id: "P002", name: "Fatima Noor", gender: "Female", dob: "2018-07-22", bloodGroup: "O+", phone: "0301-2222222", address: "Karachi", guardian: "Noor Ahmad", allergies: "None", registeredOn: "2024-02-10" },
      { id: "P003", name: "Usman Tariq", gender: "Male", dob: "1970-11-05", bloodGroup: "A-", phone: "0302-3333333", address: "Islamabad", guardian: "Tariq Mehmood", allergies: "Aspirin", registeredOn: "2024-03-01" },
      { id: "P004", name: "Zara Iqbal", gender: "Female", dob: "1992-01-30", bloodGroup: "AB+", phone: "0303-4444444", address: "Lahore", guardian: "Iqbal Shah", allergies: "None", registeredOn: "2024-03-18" }
    ];

    // Status: Completed, Missed, Scheduled, Cancelled
    data.appointments = [
      { id: "A1", patientId: "P001", doctorId: "D01", date: daysAgo(30), time: "10:00", reason: "Chest pain check", status: "Completed" },
      { id: "A2", patientId: "P001", doctorId: "D01", date: daysAgo(14), time: "11:00", reason: "ECG follow-up", status: "Completed" },
      { id: "A3", patientId: "P001", doctorId: "D01", date: daysAgo(3), time: "09:30", reason: "Blood pressure", status: "Missed" },
      { id: "A4", patientId: "P001", doctorId: "D01", date: daysAhead(5), time: "10:30", reason: "Routine review", status: "Scheduled" },
      { id: "A5", patientId: "P002", doctorId: "D02", date: daysAgo(10), time: "14:00", reason: "Fever", status: "Completed" },
      { id: "A6", patientId: "P003", doctorId: "D03", date: daysAgo(7), time: "12:00", reason: "Knee pain", status: "Completed" },
      { id: "A7", patientId: "P004", doctorId: "D02", date: daysAhead(2), time: "16:00", reason: "Vaccination", status: "Scheduled" }
    ];

    data.records = [
      { id: "R1", patientId: "P001", date: daysAgo(30), doctorId: "D01", diagnosis: "Hypertension (Stage 1)", treatment: "Lifestyle changes, Amlodipine 5mg", notes: "Reduce salt intake" },
      { id: "R2", patientId: "P002", date: daysAgo(10), doctorId: "D02", diagnosis: "Viral fever", treatment: "Paracetamol, fluids", notes: "Rest for 3 days" },
      { id: "R3", patientId: "P003", date: daysAgo(7), doctorId: "D03", diagnosis: "Osteoarthritis (knee)", treatment: "Physiotherapy", notes: "Review in 4 weeks" }
    ];

    data.pharmacy = [
      { id: "M1", name: "Amlodipine 5mg", category: "Tablet", stock: 120, unitPrice: 12, reorderLevel: 30, expiry: daysAhead(400) },
      { id: "M2", name: "Paracetamol 500mg", category: "Tablet", stock: 18, unitPrice: 4, reorderLevel: 25, expiry: daysAhead(200) },
      { id: "M3", name: "Amoxicillin 250mg", category: "Capsule", stock: 60, unitPrice: 20, reorderLevel: 20, expiry: daysAhead(15) },
      { id: "M4", name: "Insulin Glargine", category: "Injection", stock: 25, unitPrice: 1800, reorderLevel: 10, expiry: daysAhead(300) }
    ];

    // Totals are computed from items, not stored.
    data.billing = [
      { id: "B1", invoiceNo: "INV-1001", patientId: "P001", date: daysAgo(30), items: [
        { desc: "Consultation - Cardiology", qty: 1, price: 2000 },
        { desc: "ECG test", qty: 1, price: 1200 }
      ], discount: 0, tax: 0, paid: 3200 },
      { id: "B2", invoiceNo: "INV-1002", patientId: "P001", date: daysAgo(14), items: [
        { desc: "Consultation - Cardiology", qty: 1, price: 2000 },
        { desc: "Amlodipine 5mg", qty: 30, price: 12 }
      ], discount: 100, tax: 0, paid: 0 },
      { id: "B3", invoiceNo: "INV-1003", patientId: "P002", date: daysAgo(10), items: [
        { desc: "Consultation - Pediatrics", qty: 1, price: 1500 },
        { desc: "Paracetamol 500mg", qty: 10, price: 4 }
      ], discount: 0, tax: 0, paid: 1540 },
      { id: "B4", invoiceNo: "INV-1004", patientId: "P003", date: daysAgo(7), items: [
        { desc: "Consultation - Orthopedics", qty: 1, price: 2500 },
        { desc: "Physiotherapy session", qty: 4, price: 800 }
      ], discount: 200, tax: 0, paid: 0 }
    ];

    data.labTests = [
      { id: "L1", patientId: "P001", testName: "Lipid Profile - LDL", date: daysAgo(14), result: 165, unit: "mg/dL", min: 0, max: 130, status: "Completed" },
      { id: "L2", patientId: "P001", testName: "Fasting Blood Sugar", date: daysAgo(14), result: 96, unit: "mg/dL", min: 70, max: 99, status: "Completed" },
      { id: "L3", patientId: "P002", testName: "Hemoglobin", date: daysAgo(10), result: 10.8, unit: "g/dL", min: 11.5, max: 15.5, status: "Completed" },
      { id: "L4", patientId: "P003", testName: "Uric Acid", date: daysAgo(2), result: null, unit: "mg/dL", min: 3.5, max: 7.2, status: "Pending" }
    ];

    data.emergency = [
      { id: "E1", patientName: "Unknown Male (approx 40)", arrival: daysAgo(1), triage: "Critical", complaint: "Road accident, bleeding", bedNo: "ER-2", doctorId: "D01", outcome: "Admitted to ICU", status: "Closed" },
      { id: "E2", patientName: "Rabia Shah", arrival: daysAgo(0), triage: "Urgent", complaint: "Severe abdominal pain", bedNo: "ER-5", doctorId: "D02", outcome: "", status: "Under Treatment" }
    ];

    data.users = [
      await makeUser("admin", "admin123", "admin"),
      await makeUser("doctor1", "doctor123", "teacher"),
      await makeUser("P001", "patient123", "student", "P001"),
      await makeUser("family1", "family123", "parent", "P001")
    ];
  }

  // Loads existing data or seeds demo data. Runs once at startup.
  async function init() {
    if (data) return data;
    const stored = readStorage();
    // Rebuild if storage is empty or has no users (e.g. an old broken save)
    if (stored && Array.isArray(stored.users) && stored.users.length > 0) {
      data = { ...emptyDB(), ...stored };
    } else {
      data = emptyDB();
      await seed();
      save();
    }
    return data;
  }

  const ready = init();

  function list(table) {
    if (!data) throw new Error("DB not ready yet. Await DB.ready first.");
    return data[table];
  }
  function get(table, id) { return list(table).find(r => r.id === id) || null; }
  function insert(table, row) {
    row.id = row.id || uid(table[0].toUpperCase());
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
    location.reload();
  }

  // ---------- Calculations (single source of truth) ----------

  // Invoice subtotal, net total, balance
  function invoiceTotals(inv) {
    const subtotal = inv.items.reduce((s, i) => s + i.qty * i.price, 0);
    const taxAmt = Math.round(subtotal * (inv.tax || 0)) / 100;
    const total = Math.max(0, subtotal - (inv.discount || 0) + taxAmt);
    const paid = Math.min(inv.paid || 0, total);
    const balance = Math.max(0, total - paid);
    return { subtotal, taxAmt, total, paid, balance };
  }
  function invoiceStatus(inv) {
    const t = invoiceTotals(inv);
    if (t.balance === 0) return "Paid";
    if (t.paid > 0) return "Partial";
    return "Unpaid";
  }
  function billingTotals(invoices) {
    return invoices.reduce((t, inv) => {
      const x = invoiceTotals(inv);
      t.billed += x.total; t.paid += x.paid; t.balance += x.balance;
      return t;
    }, { billed: 0, paid: 0, balance: 0 });
  }

  // Visit attendance % = Completed / (Completed + Missed) * 100
  // Scheduled and Cancelled are not counted.
  function visitPct(patientId) {
    const rows = list("appointments").filter(a => a.patientId === patientId && (a.status === "Completed" || a.status === "Missed"));
    if (rows.length === 0) return null;
    const attended = rows.filter(a => a.status === "Completed").length;
    return Math.round((attended / rows.length) * 1000) / 10;
  }
  function visitCounts(patientId) {
    const rows = list("appointments").filter(a => a.patientId === patientId);
    return {
      total: rows.length,
      completed: rows.filter(a => a.status === "Completed").length,
      missed: rows.filter(a => a.status === "Missed").length,
      scheduled: rows.filter(a => a.status === "Scheduled").length
    };
  }

  function labFlag(t) {
    if (t.result === null || t.result === undefined || t.result === "") return "Pending";
    if (t.result < t.min) return "Low";
    if (t.result > t.max) return "High";
    return "Normal";
  }

  function pharmacyAlert(m) {
    const expiresSoon = new Date(m.expiry) < new Date(Date.now() + 30 * 86400000);
    if (m.stock <= m.reorderLevel) return "Reorder";
    if (expiresSoon) return "Expiring";
    return "OK";
  }

  function patientName(id) { const p = get("patients", id); return p ? p.name : "-"; }
  function doctorName(id) { const d = get("doctors", id); return d ? d.name : "-"; }
  function departmentName(id) { const d = get("departments", id); return d ? d.name : "-"; }

  return {
    ready, init, save, list, get, insert, update, remove, reset, uid, hashPassword,
    makeUser, invoiceTotals, invoiceStatus, billingTotals, visitPct, visitCounts,
    labFlag, pharmacyAlert, patientName, doctorName, departmentName
  };
})();