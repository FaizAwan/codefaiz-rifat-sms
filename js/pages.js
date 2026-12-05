/* ==========================================================
   pages.js - Every screen in the hospital system.
   Each page is a function that draws HTML into #content.
   Staff get add/edit/delete/search; patients and family get
   read-only views limited to their own linked patient.
   ========================================================== */

const Pages = (() => {
  const { esc, toast, openForm, confirmBox, printElement, badge, matches } = UI;
  const today = () => new Date().toISOString().slice(0, 10);
  const money = n => "Rs " + Number(n || 0).toLocaleString();

  function searchBar(placeholder, addLabel) {
    return `
      <div class="toolbar no-print">
        <div class="search"><input id="q" type="search" placeholder="${placeholder}"></div>
        ${addLabel ? `<button class="btn btn-primary" id="addBtn">+ ${addLabel}</button>` : ""}
      </div>`;
  }

  // Generic CRUD list builder used by most modules
  function listPage(cfg, el) {
    const canEdit = cfg.canEdit;
    el.innerHTML = `
      <h2>${cfg.title}</h2>
      <div class="card">
        ${searchBar("Search...", canEdit && cfg.fields ? cfg.addLabel || "Add" : "")}
        <div class="table-wrap"><table>
          <thead><tr>${cfg.columns.map(c => `<th>${c.label}</th>`).join("")}${canEdit ? "<th>Actions</th>" : ""}</tr></thead>
          <tbody id="rows"></tbody>
        </table></div>
        <p class="muted" id="count"></p>
      </div>`;

    const draw = () => {
      const q = el.querySelector("#q").value.trim();
      const rows = cfg.getRows().filter(r => matches(cfg.searchable ? cfg.searchable(r) : r, q));
      el.querySelector("#count").textContent = `${rows.length} record(s) found`;
      el.querySelector("#rows").innerHTML = rows.length ? rows.map(r => `
        <tr>
          ${cfg.columns.map(c => `<td>${c.render(r)}</td>`).join("")}
          ${canEdit ? `<td><div class="actions">
            <button class="btn btn-sm btn-warning" data-edit="${r.id}">Edit</button>
            <button class="btn btn-sm btn-danger" data-del="${r.id}">Delete</button>
          </div></td>` : ""}
        </tr>`).join("") : `<tr><td colspan="${cfg.columns.length + (canEdit ? 1 : 0)}" class="empty">No records found</td></tr>`;

      el.querySelectorAll("[data-edit]").forEach(b => b.onclick = () => openEdit(b.dataset.edit));
      el.querySelectorAll("[data-del]").forEach(b => b.onclick = () =>
        confirmBox("Delete this record? This cannot be undone.", () => { cfg.onDelete(b.dataset.del); toast("Deleted"); draw(); }));
    };

    const openEdit = (id) => {
      const row = cfg.getRows().find(r => r.id === id);
      openForm({
        title: "Edit " + cfg.itemName,
        fields: cfg.fields(),
        values: row,
        onSubmit: v => { const err = cfg.validate ? cfg.validate(v, id) : null; if (err) return err; cfg.onSave(v, id); draw(); return null; }
      });
    };

    if (canEdit && cfg.fields) {
      el.querySelector("#addBtn").onclick = () => openForm({
        title: "Add " + cfg.itemName,
        fields: cfg.fields(),
        onSubmit: v => { const err = cfg.validate ? cfg.validate(v, null) : null; if (err) return err; cfg.onSave(v, null); draw(); return null; }
      });
    }
    el.querySelector("#q").addEventListener("input", draw);
    draw();
  }

  const deptOptions = () => DB.list("departments").map(d => ({ value: d.id, label: d.name }));
  const doctorOptions = () => DB.list("doctors").map(d => ({ value: d.id, label: d.name }));
  const patientOptions = () => DB.list("patients").map(p => ({ value: p.id, label: p.name + " (" + p.id + ")" }));

  // Small progress bar for visit attendance %
  function visitBar(patientId) {
    const p = DB.visitPct(patientId);
    if (p === null) return "<span class='muted'>No visits</span>";
    return `<div style="display:flex;gap:8px;align-items:center"><div class="progress" style="flex:1"><span style="width:${p}%"></span></div>${p}%</div>`;
  }

  // ---------- Dashboard ----------
  function dashboard(el, isAdmin) {
    const patients = DB.list("patients");
    const appts = DB.list("appointments");
    const bills = DB.billingTotals(DB.list("billing"));
    const pharm = DB.list("pharmacy");
    const labs = DB.list("labTests");
    const emerg = DB.list("emergency").filter(e => e.status !== "Closed");
    const lowStock = pharm.filter(m => DB.pharmacyAlert(m) !== "OK").length;
    const scheduled = appts.filter(a => a.status === "Scheduled").length;

    el.innerHTML = `
      <div class="topbar no-print"><h2>Hospital Dashboard</h2>
        ${isAdmin ? `<button class="btn btn-primary" id="printReport">🖨 Print Report</button>` : ""}</div>
      <div class="stats-grid">
        <div class="stat"><div class="label">Total Patients</div><div class="value">${patients.length}</div></div>
        <div class="stat green"><div class="label">Doctors</div><div class="value">${DB.list("doctors").length}</div></div>
        <div class="stat"><div class="label">Staff</div><div class="value">${DB.list("staff").length}</div></div>
        <div class="stat orange"><div class="label">Upcoming Appointments</div><div class="value">${scheduled}</div></div>
        <div class="stat green"><div class="label">Revenue Collected</div><div class="value">${money(bills.paid)}</div></div>
        <div class="stat red"><div class="label">Bills Outstanding</div><div class="value">${money(bills.balance)}</div></div>
        <div class="stat red"><div class="label">Emergency (Active)</div><div class="value">${emerg.length}</div></div>
        <div class="stat orange"><div class="label">Pharmacy Alerts</div><div class="value">${lowStock}</div></div>
        <div class="stat"><div class="label">Lab Tests Pending</div><div class="value">${labs.filter(l => l.status === "Pending").length}</div></div>
      </div>
      <div class="card">
        <h3>Patients Overview</h3>
        <div class="table-wrap"><table>
          <thead><tr><th>ID</th><th>Name</th><th>Blood</th><th>Visit Attendance</th></tr></thead>
          <tbody>${patients.slice(0, 8).map(p => `<tr>
            <td>${esc(p.id)}</td><td>${esc(p.name)}</td><td>${esc(p.bloodGroup)}</td><td>${visitBar(p.id)}</td></tr>`).join("")}</tbody>
        </table></div>
      </div>
      <div id="reportArea" class="hidden"></div>`;

    if (isAdmin) el.querySelector("#printReport").onclick = () => {
      el.querySelector("#reportArea").innerHTML = hospitalReport(bills, patients.length);
      printElement(el.querySelector("#reportArea"));
    };
  }

  function hospitalReport(bills, n) {
    return `<div class="print-area">
      <h2>MediCore Hospital</h2><div class="sub">Hospital Summary Report - ${today()}</div>
      <table>
        <tr><th>Total Patients</th><td>${n}</td></tr>
        <tr><th>Departments</th><td>${DB.list("departments").length}</td></tr>
        <tr><th>Doctors</th><td>${DB.list("doctors").length}</td></tr>
        <tr><th>Total Billed</th><td>${money(bills.billed)}</td></tr>
        <tr><th>Total Collected</th><td>${money(bills.paid)}</td></tr>
        <tr><th>Total Outstanding</th><td>${money(bills.balance)}</td></tr>
      </table></div>`;
  }

  // ---------- Departments ----------
  function departments(el, canEdit) {
    listPage({
      title: "Hospital Departments", itemName: "Department", canEdit, addLabel: "New Department",
      getRows: () => DB.list("departments"),
      columns: [
        { label: "Department", render: r => esc(r.name) },
        { label: "Head", render: r => esc(r.head) },
        { label: "Floor", render: r => esc(r.floor) },
        { label: "Beds", render: r => esc(r.beds) },
        { label: "Doctors", render: r => DB.list("doctors").filter(d => d.departmentId === r.id).length },
        { label: "Extension", render: r => esc(r.phone) }
      ],
      fields: () => [
        { name: "name", label: "Department Name", required: true },
        { name: "head", label: "Head of Department", required: true },
        { name: "floor", label: "Floor" },
        { name: "beds", label: "Total Beds", type: "number", min: 0, required: true },
        { name: "phone", label: "Extension" }
      ],
      onSave: (v, id) => id ? DB.update("departments", id, v) : DB.insert("departments", v),
      onDelete: id => {
        if (DB.list("doctors").some(d => d.departmentId === id)) { alert("Cannot delete: doctors are assigned to this department."); return; }
        DB.remove("departments", id);
      }
    }, el);
  }

  // ---------- Doctors ----------
  function doctors(el, canEdit) {
    listPage({
      title: "Doctors", itemName: "Doctor", canEdit, addLabel: "New Doctor",
      getRows: () => DB.list("doctors"),
      searchable: r => ({ ...r, dept: DB.departmentName(r.departmentId) }),
      columns: [
        { label: "ID", render: r => esc(r.id) },
        { label: "Name", render: r => esc(r.name) },
        { label: "Specialty", render: r => esc(r.specialty) },
        { label: "Department", render: r => esc(DB.departmentName(r.departmentId)) },
        { label: "Consultation Fee", render: r => money(r.fee) },
        { label: "Phone", render: r => esc(r.phone) },
        { label: "Status", render: r => badge(r.status, r.status === "Active" ? "green" : "orange") }
      ],
      fields: () => [
        { name: "id", label: "Doctor ID", required: true },
        { name: "name", label: "Full Name", required: true },
        { name: "departmentId", label: "Department", type: "select", required: true, options: deptOptions() },
        { name: "specialty", label: "Specialty", required: true },
        { name: "fee", label: "Consultation Fee (Rs)", type: "number", min: 0, required: true },
        { name: "phone", label: "Phone" },
        { name: "status", label: "Status", type: "select", required: true, options: [{ value: "Active", label: "Active" }, { value: "On Leave", label: "On Leave" }] }
      ],
      validate: (v, id) => (!id && DB.get("doctors", v.id)) ? "Doctor ID already exists." : null,
      onSave: (v, id) => id ? DB.update("doctors", id, v) : DB.insert("doctors", v),
      onDelete: id => {
        if (DB.list("appointments").some(a => a.doctorId === id && a.status === "Scheduled")) { alert("Cannot delete: doctor has scheduled appointments."); return; }
        DB.remove("doctors", id);
      }
    }, el);
  }

  // ---------- Staff ----------
  function staff(el, canEdit) {
    listPage({
      title: "Hospital Staff", itemName: "Staff Member", canEdit, addLabel: "New Staff",
      getRows: () => DB.list("staff"),
      columns: [
        { label: "ID", render: r => esc(r.id) },
        { label: "Name", render: r => esc(r.name) },
        { label: "Role", render: r => esc(r.role) },
        { label: "Department", render: r => esc(DB.departmentName(r.departmentId)) },
        { label: "Shift", render: r => esc(r.shift) },
        { label: "Phone", render: r => esc(r.phone) },
        { label: "Status", render: r => badge(r.status, r.status === "Active" ? "green" : "orange") }
      ],
      fields: () => [
        { name: "id", label: "Staff ID", required: true },
        { name: "name", label: "Full Name", required: true },
        { name: "role", label: "Role", type: "select", required: true, options: ["Nurse", "Lab Technician", "Pharmacist", "Receptionist", "Accountant", "Admin Officer"].map(x => ({ value: x, label: x })) },
        { name: "departmentId", label: "Department", type: "select", required: true, options: deptOptions() },
        { name: "shift", label: "Shift", type: "select", required: true, options: ["Morning", "Evening", "Night"].map(x => ({ value: x, label: x })) },
        { name: "phone", label: "Phone" },
        { name: "status", label: "Status", type: "select", required: true, options: [{ value: "Active", label: "Active" }, { value: "On Leave", label: "On Leave" }] }
      ],
      onSave: (v, id) => id ? DB.update("staff", id, v) : DB.insert("staff", v),
      onDelete: id => DB.remove("staff", id)
    }, el);
  }

  // ---------- Patients ----------
  function patients(el, canEdit) {
    listPage({
      title: "Patients", itemName: "Patient", canEdit, addLabel: "Register Patient",
      getRows: () => DB.list("patients"),
      columns: [
        { label: "ID", render: r => esc(r.id) },
        { label: "Name", render: r => esc(r.name) },
        { label: "Gender", render: r => esc(r.gender) },
        { label: "Age", render: r => age(r.dob) },
        { label: "Blood", render: r => esc(r.bloodGroup) },
        { label: "Allergies", render: r => esc(r.allergies) },
        { label: "Phone", render: r => esc(r.phone) },
        { label: "Visit Attendance", render: r => visitBar(r.id) }
      ],
      fields: () => [
        { name: "id", label: "Patient ID (MRN)", required: true },
        { name: "name", label: "Full Name", required: true },
        { name: "gender", label: "Gender", type: "select", required: true, options: [{ value: "Male", label: "Male" }, { value: "Female", label: "Female" }, { value: "Other", label: "Other" }] },
        { name: "dob", label: "Date of Birth", type: "date", required: true },
        { name: "bloodGroup", label: "Blood Group", type: "select", options: ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"].map(x => ({ value: x, label: x })) },
        { name: "phone", label: "Phone", required: true },
        { name: "guardian", label: "Guardian / Family Name" },
        { name: "registeredOn", label: "Registered On", type: "date", required: true },
        { name: "allergies", label: "Allergies", full: true },
        { name: "address", label: "Address", type: "textarea", full: true }
      ],
      validate: (v, id) => (!id && DB.get("patients", v.id)) ? "Patient ID already exists." : null,
      onSave: (v, id) => id ? DB.update("patients", id, v) : DB.insert("patients", v),
      onDelete: id => {
        ["appointments", "records", "billing", "labTests"].forEach(t =>
          DB.list(t).filter(x => x.patientId === id).forEach(x => DB.remove(t, x.id)));
        DB.remove("patients", id);
      }
    }, el);
  }

  function age(dob) {
    const d = new Date(dob), n = new Date();
    let a = n.getFullYear() - d.getFullYear();
    if (n < new Date(n.getFullYear(), d.getMonth(), d.getDate())) a--;
    return a;
  }

  // ---------- Appointments ----------
  function appointments(el, canEdit) {
    listPage({
      title: "Appointments", itemName: "Appointment", canEdit, addLabel: "Book Appointment",
      getRows: () => DB.list("appointments").sort((a, b) => b.date.localeCompare(a.date)),
      searchable: r => ({ ...r, patient: DB.patientName(r.patientId), doctor: DB.doctorName(r.doctorId) }),
      columns: [
        { label: "Date", render: r => esc(r.date) },
        { label: "Time", render: r => esc(r.time) },
        { label: "Patient", render: r => esc(DB.patientName(r.patientId)) },
        { label: "Doctor", render: r => esc(DB.doctorName(r.doctorId)) },
        { label: "Reason", render: r => esc(r.reason) },
        { label: "Status", render: r => badge(r.status, statusColor(r.status)) }
      ],
      fields: () => [
        { name: "patientId", label: "Patient", type: "select", required: true, options: patientOptions() },
        { name: "doctorId", label: "Doctor", type: "select", required: true, options: doctorOptions() },
        { name: "date", label: "Date", type: "date", required: true },
        { name: "time", label: "Time", type: "time", required: true },
        { name: "reason", label: "Reason", required: true, full: true },
        { name: "status", label: "Status", type: "select", required: true, options: ["Scheduled", "Completed", "Missed", "Cancelled"].map(x => ({ value: x, label: x })) }
      ],
      onSave: (v, id) => id ? DB.update("appointments", id, v) : DB.insert("appointments", v),
      onDelete: id => DB.remove("appointments", id)
    }, el);
  }

  function statusColor(s) {
    return { Completed: "green", Scheduled: "blue", Missed: "red", Cancelled: "orange" }[s] || "blue";
  }

  // ---------- Medical Records ----------
  function records(el, canEdit) {
    listPage({
      title: "Medical Records", itemName: "Medical Record", canEdit, addLabel: "New Record",
      getRows: () => DB.list("records").sort((a, b) => b.date.localeCompare(a.date)),
      searchable: r => ({ ...r, patient: DB.patientName(r.patientId) }),
      columns: [
        { label: "Date", render: r => esc(r.date) },
        { label: "Patient", render: r => esc(DB.patientName(r.patientId)) },
        { label: "Doctor", render: r => esc(DB.doctorName(r.doctorId)) },
        { label: "Diagnosis", render: r => esc(r.diagnosis) },
        { label: "Treatment", render: r => esc(r.treatment) }
      ],
      fields: () => [
        { name: "patientId", label: "Patient", type: "select", required: true, options: patientOptions() },
        { name: "doctorId", label: "Doctor", type: "select", required: true, options: doctorOptions() },
        { name: "date", label: "Date", type: "date", required: true },
        { name: "diagnosis", label: "Diagnosis", required: true },
        { name: "treatment", label: "Treatment", required: true, full: true },
        { name: "notes", label: "Notes", type: "textarea", full: true }
      ],
      onSave: (v, id) => id ? DB.update("records", id, v) : DB.insert("records", v),
      onDelete: id => DB.remove("records", id)
    }, el);
  }

  // ---------- Billing ----------
  // Items are entered as a text list: "Description | qty | price" per line.
  function parseItems(text) {
    return String(text || "").split("\n").map(l => l.trim()).filter(Boolean).map(line => {
      const [desc, qty, price] = line.split("|").map(s => s.trim());
      return { desc: desc || "Item", qty: Number(qty) || 1, price: Number(price) || 0 };
    });
  }
  function itemsToText(items) {
    return (items || []).map(i => `${i.desc} | ${i.qty} | ${i.price}`).join("\n");
  }

  function billing(el, isAdmin) {
    el.innerHTML = `
      <h2>Billing & Invoices</h2>
      <div class="stats-grid" id="billStats"></div>
      <div class="card">
        ${searchBar("Search by invoice, patient or status...", "New Invoice")}
        <div class="table-wrap"><table>
          <thead><tr><th>Invoice</th><th>Date</th><th>Patient</th><th>Total</th><th>Paid</th><th>Balance</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody id="rows"></tbody>
        </table></div>
        <div class="toolbar no-print" style="margin-top:12px"><span></span>
          <button class="btn btn-outline" id="printBills">🖨 Print Billing Report</button></div>
      </div>
      <div id="printArea" class="hidden"></div>`;

    const invFields = () => [
      { name: "invoiceNo", label: "Invoice No", required: true },
      { name: "patientId", label: "Patient", type: "select", required: true, options: patientOptions() },
      { name: "date", label: "Date", type: "date", required: true },
      { name: "discount", label: "Discount (Rs)", type: "number", min: 0, required: true },
      { name: "tax", label: "Tax (%)", type: "number", min: 0, required: true },
      { name: "paid", label: "Amount Paid (Rs)", type: "number", min: 0, required: true },
      { name: "itemsText", label: "Items: one per line as  Description | Qty | Price", type: "textarea", required: true, full: true }
    ];

    const toValues = inv => inv ? { ...inv, itemsText: itemsToText(inv.items) } : {};
    const fromValues = v => {
      const { itemsText, ...rest } = v;
      return { ...rest, items: parseItems(itemsText) };
    };

    const draw = () => {
      const q = el.querySelector("#q").value.trim();
      const all = DB.list("billing");
      const rows = all.map(inv => {
        const t = DB.invoiceTotals(inv);
        return { ...inv, t, status: DB.invoiceStatus(inv), patient: DB.patientName(inv.patientId) };
      }).filter(r => matches({ invoiceNo: r.invoiceNo, patient: r.patient, status: r.status, date: r.date }, q));
      const totals = DB.billingTotals(all);
      el.querySelector("#billStats").innerHTML = `
        <div class="stat"><div class="label">Total Billed</div><div class="value">${money(totals.billed)}</div></div>
        <div class="stat green"><div class="label">Collected</div><div class="value">${money(totals.paid)}</div></div>
        <div class="stat red"><div class="label">Outstanding</div><div class="value">${money(totals.balance)}</div></div>`;
      const colorOf = s => ({ Paid: "green", Partial: "blue", Unpaid: "red" }[s]);
      el.querySelector("#rows").innerHTML = rows.length ? rows.map(r => `<tr>
        <td>${esc(r.invoiceNo)}</td><td>${esc(r.date)}</td><td>${esc(r.patient)}</td>
        <td>${money(r.t.total)}</td><td>${money(r.t.paid)}</td><td>${money(r.t.balance)}</td>
        <td>${badge(r.status, colorOf(r.status))}</td>
        <td><div class="actions">
          <button class="btn btn-sm btn-success" data-pay="${r.id}">Receive</button>
          ${isAdmin ? `<button class="btn btn-sm btn-warning" data-edit="${r.id}">Edit</button>
          <button class="btn btn-sm btn-danger" data-del="${r.id}">Delete</button>` : ""}
        </div></td></tr>`).join("") : `<tr><td colspan="8" class="empty">No invoices found</td></tr>`;

      el.querySelectorAll("[data-pay]").forEach(b => b.onclick = () => {
        const inv = DB.get("billing", b.dataset.pay);
        const total = DB.invoiceTotals(inv).total;
        openForm({
          title: "Receive Payment", values: { paid: inv.paid },
          fields: [{ name: "paid", label: "Total Paid So Far (Rs), invoice total " + total, type: "number", min: 0, required: true, full: true }],
          onSubmit: v => { if (v.paid > total) return "Paid cannot exceed invoice total."; DB.update("billing", inv.id, { paid: v.paid }); draw(); return null; }
        });
      });
      if (isAdmin) {
        el.querySelectorAll("[data-edit]").forEach(b => b.onclick = () => {
          const inv = DB.get("billing", b.dataset.edit);
          openForm({ title: "Edit Invoice", fields: invFields(), values: toValues(inv),
            onSubmit: v => { DB.update("billing", inv.id, fromValues(v)); draw(); return null; } });
        });
        el.querySelectorAll("[data-del]").forEach(b => b.onclick = () =>
          confirmBox("Delete this invoice?", () => { DB.remove("billing", b.dataset.del); draw(); }));
        el.querySelector("#addBtn").onclick = () => openForm({ title: "New Invoice", fields: invFields(),
          onSubmit: v => { DB.insert("billing", fromValues(v)); draw(); return null; } });
      } else {
        el.querySelector("#addBtn")?.remove();
      }
    };

    el.querySelector("#printBills").onclick = () => {
      const all = DB.list("billing");
      const totals = DB.billingTotals(all);
      el.querySelector("#printArea").innerHTML = `<div class="print-area">
        <h2>MediCore Hospital - Billing Report</h2><div class="sub">Generated ${today()}</div>
        <table><thead><tr><th>Invoice</th><th>Patient</th><th>Total</th><th>Paid</th><th>Balance</th><th>Status</th></tr></thead>
        <tbody>${all.map(inv => { const t = DB.invoiceTotals(inv); return `<tr><td>${esc(inv.invoiceNo)}</td>
          <td>${esc(DB.patientName(inv.patientId))}</td><td>${t.total}</td><td>${t.paid}</td><td>${t.balance}</td><td>${DB.invoiceStatus(inv)}</td></tr>`; }).join("")}
          <tr class="grand-total"><td colspan="2">TOTAL</td><td>${totals.billed}</td><td>${totals.paid}</td><td>${totals.balance}</td><td></td></tr></tbody></table></div>`;
      printElement(el.querySelector("#printArea"));
    };
    el.querySelector("#q").addEventListener("input", draw);
    draw();
  }

  // ---------- Pharmacy ----------
  function pharmacy(el, canEdit) {
    const alertBadge = s => ({ OK: "green", Reorder: "red", Expiring: "orange" }[s]);
    listPage({
      title: "Pharmacy Inventory", itemName: "Medicine", canEdit, addLabel: "Add Medicine",
      getRows: () => DB.list("pharmacy"),
      columns: [
        { label: "ID", render: r => esc(r.id) },
        { label: "Medicine", render: r => esc(r.name) },
        { label: "Category", render: r => esc(r.category) },
        { label: "Stock", render: r => esc(r.stock) },
        { label: "Reorder Level", render: r => esc(r.reorderLevel) },
        { label: "Unit Price", render: r => money(r.unitPrice) },
        { label: "Stock Value", render: r => money(r.stock * r.unitPrice) },
        { label: "Expiry", render: r => esc(r.expiry) },
        { label: "Alert", render: r => { const a = DB.pharmacyAlert(r); return badge(a, alertBadge(a)); } }
      ],
      fields: () => [
        { name: "id", label: "Medicine ID", required: true },
        { name: "name", label: "Medicine Name", required: true },
        { name: "category", label: "Category", type: "select", required: true, options: ["Tablet", "Capsule", "Syrup", "Injection", "Cream"].map(x => ({ value: x, label: x })) },
        { name: "stock", label: "Stock Quantity", type: "number", min: 0, required: true },
        { name: "reorderLevel", label: "Reorder Level", type: "number", min: 0, required: true },
        { name: "unitPrice", label: "Unit Price (Rs)", type: "number", min: 0, required: true },
        { name: "expiry", label: "Expiry Date", type: "date", required: true }
      ],
      validate: (v, id) => (!id && DB.get("pharmacy", v.id)) ? "Medicine ID already exists." : null,
      onSave: (v, id) => id ? DB.update("pharmacy", id, v) : DB.insert("pharmacy", v),
      onDelete: id => DB.remove("pharmacy", id)
    }, el);
  }

  // ---------- Laboratory ----------
  function lab(el, canEdit) {
    const flagColor = f => ({ Normal: "green", Low: "blue", High: "red", Pending: "orange" }[f]);
    listPage({
      title: "Laboratory Tests", itemName: "Lab Test", canEdit, addLabel: "Order Test",
      getRows: () => DB.list("labTests").sort((a, b) => b.date.localeCompare(a.date)),
      searchable: r => ({ ...r, patient: DB.patientName(r.patientId), flag: DB.labFlag(r) }),
      columns: [
        { label: "Date", render: r => esc(r.date) },
        { label: "Patient", render: r => esc(DB.patientName(r.patientId)) },
        { label: "Test", render: r => esc(r.testName) },
        { label: "Result", render: r => r.result === null ? "-" : `${r.result} ${esc(r.unit)}` },
        { label: "Normal Range", render: r => `${r.min} - ${r.max} ${esc(r.unit)}` },
        { label: "Flag", render: r => { const f = DB.labFlag(r); return badge(f, flagColor(f)); } }
      ],
      fields: () => [
        { name: "patientId", label: "Patient", type: "select", required: true, options: patientOptions() },
        { name: "testName", label: "Test Name", required: true },
        { name: "date", label: "Date", type: "date", required: true },
        { name: "unit", label: "Unit", required: true },
        { name: "min", label: "Normal Min", type: "number", step: "any", required: true },
        { name: "max", label: "Normal Max", type: "number", step: "any", required: true },
        { name: "result", label: "Result (leave empty if pending)", type: "number", step: "any" },
        { name: "status", label: "Status", type: "select", required: true, options: [{ value: "Pending", label: "Pending" }, { value: "Completed", label: "Completed" }] }
      ],
      validate: v => v.min > v.max ? "Normal min cannot be greater than normal max." : null,
      onSave: (v, id) => {
        if (v.result === null || v.result === undefined || v.result === "") v.result = null;
        if (v.result !== null && v.status === "Pending") v.status = "Completed";
        return id ? DB.update("labTests", id, v) : DB.insert("labTests", v);
      },
      onDelete: id => DB.remove("labTests", id)
    }, el);
  }

  // ---------- Emergency ----------
  function emergency(el, canEdit) {
    const triageColor = t => ({ Critical: "red", Urgent: "orange", Standard: "green" }[t]);
    listPage({
      title: "Emergency Services", itemName: "Emergency Case", canEdit, addLabel: "New Emergency Case",
      getRows: () => DB.list("emergency").sort((a, b) => b.arrival.localeCompare(a.arrival)),
      searchable: r => ({ ...r, doctor: DB.doctorName(r.doctorId) }),
      columns: [
        { label: "Arrival", render: r => esc(r.arrival) },
        { label: "Patient (Name)", render: r => esc(r.patientName) },
        { label: "Triage", render: r => badge(r.triage, triageColor(r.triage)) },
        { label: "Complaint", render: r => esc(r.complaint) },
        { label: "Bed", render: r => esc(r.bedNo) },
        { label: "Doctor", render: r => esc(DB.doctorName(r.doctorId)) },
        { label: "Outcome", render: r => esc(r.outcome || "-") },
        { label: "Status", render: r => badge(r.status, r.status === "Closed" ? "green" : "blue") }
      ],
      fields: () => [
        { name: "patientName", label: "Patient Name", required: true },
        { name: "arrival", label: "Arrival Date", type: "date", required: true },
        { name: "triage", label: "Triage Level", type: "select", required: true, options: ["Critical", "Urgent", "Standard"].map(x => ({ value: x, label: x })) },
        { name: "bedNo", label: "Bed No" },
        { name: "doctorId", label: "Attending Doctor", type: "select", required: true, options: doctorOptions() },
        { name: "status", label: "Status", type: "select", required: true, options: ["Under Treatment", "Admitted", "Closed"].map(x => ({ value: x, label: x })) },
        { name: "complaint", label: "Complaint", required: true, full: true },
        { name: "outcome", label: "Outcome", full: true }
      ],
      onSave: (v, id) => id ? DB.update("emergency", id, v) : DB.insert("emergency", v),
      onDelete: id => DB.remove("emergency", id)
    }, el);
  }

  // ---------- Reports (admin: printable summaries) ----------
  function reports(el) {
    el.innerHTML = `
      <h2>Printable Reports</h2>
      <div class="card">
        <p class="muted">Choose a report, then press Print. Use "Save as PDF" in the print dialog to keep a copy.</p>
        <div class="toolbar no-print">
          <select id="rep" style="width:auto">
            <option value="patients">Patients Register</option>
            <option value="appts">Appointments Summary</option>
            <option value="pharm">Pharmacy Stock</option>
            <option value="lab">Lab Results</option>
          </select>
          <button class="btn btn-primary" id="go">Preview</button>
          <button class="btn btn-outline" id="pr">🖨 Print</button>
        </div>
      </div>
      <div class="card"><div id="out"></div></div>`;
    const build = () => {
      const kind = el.querySelector("#rep").value;
      const tbl = (heads, rows) => `<table><thead><tr>${heads.map(h => `<th>${h}</th>`).join("")}</tr></thead>
        <tbody>${rows.map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
      let html = "";
      if (kind === "patients") html = tbl(["ID", "Name", "Gender", "Age", "Blood", "Phone", "Visit %"],
        DB.list("patients").map(p => [p.id, p.name, p.gender, age(p.dob), p.bloodGroup, p.phone, (DB.visitPct(p.id) ?? "-") + "%"]));
      if (kind === "appts") html = tbl(["Date", "Patient", "Doctor", "Reason", "Status"],
        DB.list("appointments").map(a => [a.date, DB.patientName(a.patientId), DB.doctorName(a.doctorId), a.reason, a.status]));
      if (kind === "pharm") html = tbl(["ID", "Medicine", "Stock", "Price", "Value", "Expiry", "Alert"],
        DB.list("pharmacy").map(m => [m.id, m.name, m.stock, m.unitPrice, m.stock * m.unitPrice, m.expiry, DB.pharmacyAlert(m)]));
      if (kind === "lab") html = tbl(["Date", "Patient", "Test", "Result", "Range", "Flag"],
        DB.list("labTests").map(l => [l.date, DB.patientName(l.patientId), l.testName, l.result ?? "Pending", `${l.min}-${l.max} ${l.unit}`, DB.labFlag(l)]));
      el.querySelector("#out").innerHTML = `<div class="print-area" id="rprint">
        <h2>MediCore Hospital</h2><div class="sub">${el.querySelector("#rep").selectedOptions[0].text} - ${today()}</div>${html}</div>`;
    };
    el.querySelector("#go").onclick = build;
    el.querySelector("#pr").onclick = () => { build(); printElement(el.querySelector("#rprint")); };
    build();
  }

  // ---------- Patient / family own pages ----------
  function myDashboard(el, pid) {
    const p = DB.get("patients", pid);
    const bills = DB.billingTotals(DB.list("billing").filter(b => b.patientId === pid));
    const next = DB.list("appointments").filter(a => a.patientId === pid && a.status === "Scheduled").sort((a, b) => a.date.localeCompare(b.date))[0];
    el.innerHTML = `
      <h2>Welcome, ${esc(p.name)}</h2>
      <p class="muted">Patient ID ${esc(p.id)} &middot; Blood group ${esc(p.bloodGroup)} &middot; Allergies: ${esc(p.allergies)}</p>
      <div class="stats-grid">
        <div class="stat"><div class="label">Visit Attendance</div><div class="value">${DB.visitPct(pid) ?? 0}%</div></div>
        <div class="stat green"><div class="label">Bills Paid</div><div class="value">${money(bills.paid)}</div></div>
        <div class="stat red"><div class="label">Balance Due</div><div class="value">${money(bills.balance)}</div></div>
        <div class="stat orange"><div class="label">Next Appointment</div><div class="value" style="font-size:18px">${next ? esc(next.date + " " + next.time) : "None"}</div></div>
      </div>`;
  }

  function myAppointments(el, pid) {
    const rows = DB.list("appointments").filter(a => a.patientId === pid).sort((a, b) => b.date.localeCompare(a.date));
    const c = DB.visitCounts(pid);
    el.innerHTML = `
      <h2>My Appointments</h2>
      <div class="stats-grid">
        <div class="stat"><div class="label">Visit Attendance</div><div class="value">${DB.visitPct(pid) ?? 0}%</div></div>
        <div class="stat green"><div class="label">Completed</div><div class="value">${c.completed}</div></div>
        <div class="stat red"><div class="label">Missed</div><div class="value">${c.missed}</div></div>
        <div class="stat orange"><div class="label">Scheduled</div><div class="value">${c.scheduled}</div></div>
      </div>
      <div class="card"><div class="toolbar no-print"><span class="muted">${esc(DB.patientName(pid))}</span>
        <button class="btn btn-outline" id="pr">🖨 Print</button></div>
        <div class="table-wrap" id="pa"><table>
          <thead><tr><th>Date</th><th>Time</th><th>Doctor</th><th>Reason</th><th>Status</th></tr></thead>
          <tbody>${rows.length ? rows.map(a => `<tr><td>${esc(a.date)}</td><td>${esc(a.time)}</td>
            <td>${esc(DB.doctorName(a.doctorId))}</td><td>${esc(a.reason)}</td><td>${badge(a.status, statusColor(a.status))}</td></tr>`).join("")
            : `<tr><td colspan="5" class="empty">No appointments yet</td></tr>`}</tbody>
        </table></div></div>`;
    el.querySelector("#pr").onclick = () => printElement(el.querySelector("#pa"));
  }

  function myRecords(el, pid) {
    const rows = DB.list("records").filter(r => r.patientId === pid).sort((a, b) => b.date.localeCompare(a.date));
    el.innerHTML = `
      <h2>My Medical Records</h2>
      <div class="card"><div class="toolbar no-print"><span class="muted">${esc(DB.patientName(pid))}</span>
        <button class="btn btn-outline" id="pr">🖨 Print</button></div>
        <div class="table-wrap" id="pa"><table>
          <thead><tr><th>Date</th><th>Doctor</th><th>Diagnosis</th><th>Treatment</th><th>Notes</th></tr></thead>
          <tbody>${rows.length ? rows.map(r => `<tr><td>${esc(r.date)}</td><td>${esc(DB.doctorName(r.doctorId))}</td>
            <td>${esc(r.diagnosis)}</td><td>${esc(r.treatment)}</td><td>${esc(r.notes)}</td></tr>`).join("")
            : `<tr><td colspan="5" class="empty">No records yet</td></tr>`}</tbody>
        </table></div></div>`;
    el.querySelector("#pr").onclick = () => printElement(el.querySelector("#pa"));
  }

  function myLab(el, pid) {
    const rows = DB.list("labTests").filter(l => l.patientId === pid).sort((a, b) => b.date.localeCompare(a.date));
    const flagColor = f => ({ Normal: "green", Low: "blue", High: "red", Pending: "orange" }[f]);
    el.innerHTML = `
      <h2>My Lab Reports</h2>
      <div class="card"><div class="toolbar no-print"><span class="muted">${esc(DB.patientName(pid))}</span>
        <button class="btn btn-outline" id="pr">🖨 Print</button></div>
        <div class="table-wrap" id="pa"><table>
          <thead><tr><th>Date</th><th>Test</th><th>Result</th><th>Normal Range</th><th>Flag</th></tr></thead>
          <tbody>${rows.length ? rows.map(l => { const f = DB.labFlag(l); return `<tr><td>${esc(l.date)}</td><td>${esc(l.testName)}</td>
            <td>${l.result === null ? "Pending" : l.result + " " + esc(l.unit)}</td><td>${l.min} - ${l.max} ${esc(l.unit)}</td>
            <td>${badge(f, flagColor(f))}</td></tr>`; }).join("")
            : `<tr><td colspan="5" class="empty">No lab reports yet</td></tr>`}</tbody>
        </table></div></div>`;
    el.querySelector("#pr").onclick = () => printElement(el.querySelector("#pa"));
  }

  function myBilling(el, pid) {
    const invoices = DB.list("billing").filter(b => b.patientId === pid);
    const t = DB.billingTotals(invoices);
    const colorOf = s => ({ Paid: "green", Partial: "blue", Unpaid: "red" }[s]);
    el.innerHTML = `
      <h2>My Bills</h2>
      <div class="stats-grid">
        <div class="stat"><div class="label">Total Billed</div><div class="value">${money(t.billed)}</div></div>
        <div class="stat green"><div class="label">Paid</div><div class="value">${money(t.paid)}</div></div>
        <div class="stat red"><div class="label">Balance Due</div><div class="value">${money(t.balance)}</div></div>
      </div>
      <div class="card"><div class="toolbar no-print"><span></span><button class="btn btn-outline" id="pr">🖨 Print Bills</button></div>
        <div class="table-wrap" id="pa"><table>
          <thead><tr><th>Invoice</th><th>Date</th><th>Total</th><th>Paid</th><th>Balance</th><th>Status</th></tr></thead>
          <tbody>${invoices.length ? invoices.map(inv => { const x = DB.invoiceTotals(inv); const s = DB.invoiceStatus(inv);
            return `<tr><td>${esc(inv.invoiceNo)}</td><td>${esc(inv.date)}</td><td>${money(x.total)}</td><td>${money(x.paid)}</td>
            <td>${money(x.balance)}</td><td>${badge(s, colorOf(s))}</td></tr>`; }).join("")
            : `<tr><td colspan="6" class="empty">No bills</td></tr>`}
          <tr class="grand-total"><td colspan="2">TOTAL</td><td>${money(t.billed)}</td><td>${money(t.paid)}</td><td>${money(t.balance)}</td><td></td></tr>
          </tbody></table></div></div>`;
    el.querySelector("#pr").onclick = () => printElement(el.querySelector("#pa"));
  }

  return {
    dashboard, departments, doctors, staff, patients, appointments, records, billing,
    pharmacy, lab, emergency, reports, myDashboard, myAppointments, myRecords, myLab, myBilling
  };
})();