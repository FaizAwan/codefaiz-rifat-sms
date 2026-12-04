/* ==========================================================
   pages.js - Every screen in the system.
   Each page is a function that renders HTML into #content.
   Admin/teacher get add/edit/delete/search. Student/parent
   get read-only screens limited to their own data.
   ========================================================== */

const Pages = (() => {
  const { esc, toast, openForm, confirmBox, printElement, badge, matches } = UI;
  const today = () => new Date().toISOString().slice(0, 10);

  // Shared search + table layout
  function searchBar(id, placeholder, addLabel) {
    return `
      <div class="toolbar no-print">
        <div class="search"><input id="${id}" type="search" placeholder="${placeholder}"></div>
        ${addLabel ? `<button class="btn btn-primary" id="addBtn">+ ${addLabel}</button>` : ""}
      </div>`;
  }

  // Generic "list page" builder used by most CRUD screens.
  // cfg: { title, table, columns:[{label, render(row)}], search(row), fields, canEdit, onAdd... }
  function listPage(cfg, el) {
    const canEdit = cfg.canEdit;
    el.innerHTML = `
      <h2>${cfg.title}</h2>
      <div class="card">
        ${searchBar("q", "Search...", canEdit && cfg.fields ? cfg.addLabel || "Add" : "")}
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
        onSubmit: (v) => { const err = cfg.validate ? cfg.validate(v, id) : null; if (err) return err; cfg.onSave(v, id); draw(); return null; }
      });
    };

    if (canEdit && cfg.fields) {
      el.querySelector("#addBtn").onclick = () => openForm({
        title: "Add " + cfg.itemName,
        fields: cfg.fields(),
        onSubmit: (v) => { const err = cfg.validate ? cfg.validate(v, null) : null; if (err) return err; cfg.onSave(v, null); draw(); return null; }
      });
    }
    el.querySelector("#q").addEventListener("input", draw);
    draw();
  }

  // ---------- Dashboard (admin / teacher) ----------
  function dashboard(el) {
    const students = DB.list("students");
    const fees = DB.list("fees");
    const t = DB.feeTotals(fees);
    const att = DB.list("attendance");
    const presentPct = att.length ? Math.round((att.filter(a => a.status !== "Absent").length / att.length) * 1000) / 10 : 0;
    const overdueCount = fees.filter(f => DB.feeStatus(f) === "Overdue").length;

    el.innerHTML = `
      <div class="topbar no-print"><h2>Dashboard</h2>
        <button class="btn btn-primary" id="printReport">🖨 Print Report</button></div>
      <div class="stats-grid">
        <div class="stat"><div class="label">Total Students</div><div class="value">${students.length}</div></div>
        <div class="stat green"><div class="label">Total Classes</div><div class="value">${DB.list("classes").length}</div></div>
        <div class="stat orange"><div class="label">Attendance Rate</div><div class="value">${presentPct}%</div></div>
        <div class="stat green"><div class="label">Fees Collected</div><div class="value">Rs ${t.paid.toLocaleString()}</div></div>
        <div class="stat red"><div class="label">Fees Pending</div><div class="value">Rs ${t.pending.toLocaleString()}</div></div>
        <div class="stat red"><div class="label">Overdue Challans</div><div class="value">${overdueCount}</div></div>
      </div>
      <div class="card">
        <h3>Recent Students</h3>
        <div class="table-wrap"><table>
          <thead><tr><th>ID</th><th>Name</th><th>Class</th><th>Attendance</th></tr></thead>
          <tbody>${students.slice(0, 6).map(s => `<tr>
            <td>${esc(s.id)}</td><td>${esc(s.name)}</td><td>${esc(DB.className(s.classId))}</td>
            <td>${attBar(s.id)}</td></tr>`).join("")}</tbody>
        </table></div>
      </div>
      <div id="reportArea" class="hidden"></div>`;

    el.querySelector("#printReport").onclick = () => {
      el.querySelector("#reportArea").innerHTML = schoolReport(t, presentPct, students.length);
      printElement(el.querySelector("#reportArea"));
    };
  }

  function attBar(studentId) {
    const p = DB.attendancePct(studentId);
    if (p === null) return "<span class='muted'>No data</span>";
    return `<div style="display:flex;gap:8px;align-items:center"><div class="progress" style="flex:1"><span style="width:${p}%"></span></div>${p}%</div>`;
  }

  function schoolReport(t, presentPct, n) {
    return `<div class="print-area">
      <h2>EduCore School</h2><div class="sub">School Summary Report - ${today()}</div>
      <table>
        <tr><th>Total Students</th><td>${n}</td></tr>
        <tr><th>Total Classes</th><td>${DB.list("classes").length}</td></tr>
        <tr><th>Attendance Rate</th><td>${presentPct}%</td></tr>
        <tr><th>Total Fees Billed</th><td>Rs ${t.amount.toLocaleString()}</td></tr>
        <tr><th>Total Collected</th><td>Rs ${t.paid.toLocaleString()}</td></tr>
        <tr><th>Total Pending</th><td>Rs ${t.pending.toLocaleString()}</td></tr>
      </table></div>`;
  }

  // ---------- Admissions (students) ----------
  function students(el, canEdit) {
    listPage({
      title: "Admissions (Students)", itemName: "Student", table: "students", canEdit, addLabel: "New Admission",
      getRows: () => DB.list("students"),
      searchable: r => ({ ...r, className: DB.className(r.classId) }),
      columns: [
        { label: "ID", render: r => esc(r.id) },
        { label: "Name", render: r => esc(r.name) },
        { label: "Gender", render: r => esc(r.gender) },
        { label: "Class", render: r => esc(DB.className(r.classId)) },
        { label: "Parent", render: r => esc(r.parentName) },
        { label: "Phone", render: r => esc(r.phone) },
        { label: "Attendance", render: r => attBar(r.id) }
      ],
      fields: () => [
        { name: "id", label: "Student ID", required: true },
        { name: "name", label: "Full Name", required: true },
        { name: "gender", label: "Gender", type: "select", required: true, options: [{ value: "Male", label: "Male" }, { value: "Female", label: "Female" }] },
        { name: "dob", label: "Date of Birth", type: "date", required: true },
        { name: "classId", label: "Class", type: "select", required: true, options: DB.list("classes").map(c => ({ value: c.id, label: c.name + " - " + c.section })) },
        { name: "parentName", label: "Parent Name", required: true },
        { name: "phone", label: "Phone" },
        { name: "admittedOn", label: "Admitted On", type: "date", required: true },
        { name: "address", label: "Address", type: "textarea", full: true }
      ],
      validate: (v, id) => {
        if (!id && DB.get("students", v.id)) return "Student ID already exists.";
        return null;
      },
      onSave: (v, id) => id ? DB.update("students", id, v) : DB.insert("students", v),
      onDelete: id => {
        // Keep related data consistent: remove linked attendance, fees, results
        DB.list("attendance").filter(a => a.studentId === id).forEach(a => DB.remove("attendance", a.id));
        DB.list("fees").filter(f => f.studentId === id).forEach(f => DB.remove("fees", f.id));
        DB.list("results").filter(r => r.studentId === id).forEach(r => DB.remove("results", r.id));
        DB.remove("students", id);
      }
    }, el);
  }

  // ---------- Classes ----------
  function classes(el, canEdit) {
    listPage({
      title: "Classes", itemName: "Class", table: "classes", canEdit, addLabel: "New Class",
      getRows: () => DB.list("classes"),
      columns: [
        { label: "Class", render: r => esc(r.name) },
        { label: "Section", render: r => esc(r.section) },
        { label: "Class Teacher", render: r => esc(r.teacher) },
        { label: "Room", render: r => esc(r.room) },
        { label: "Students", render: r => DB.list("students").filter(s => s.classId === r.id).length },
        { label: "Capacity", render: r => esc(r.capacity) }
      ],
      fields: () => [
        { name: "name", label: "Class Name", required: true },
        { name: "section", label: "Section", required: true },
        { name: "teacher", label: "Class Teacher" },
        { name: "room", label: "Room" },
        { name: "capacity", label: "Capacity", type: "number", min: 1, required: true }
      ],
      onSave: (v, id) => id ? DB.update("classes", id, v) : DB.insert("classes", v),
      onDelete: id => {
        if (DB.list("students").some(s => s.classId === id)) { alert("Cannot delete: students are enrolled in this class."); return; }
        DB.remove("classes", id);
      }
    }, el);
  }

  // ---------- Attendance ----------
  function attendance(el, canEdit) {
    el.innerHTML = `
      <h2>Attendance</h2>
      <div class="card">
        <div class="toolbar no-print">
          <label>Date <input type="date" id="attDate" value="${today()}" style="width:auto"></label>
          <label>Class <select id="attClass" style="width:auto"></select></label>
        </div>
        <div class="table-wrap"><table>
          <thead><tr><th>Student</th><th>Status</th><th>Overall %</th><th>Counts (P / A / L)</th></tr></thead>
          <tbody id="attRows"></tbody>
        </table></div>
        <p class="muted">Overall % = (Present + Leave) / Total days x 100</p>
      </div>
      <div class="card">
        <h3>Attendance Records</h3>
        ${searchBar("q", "Search by student or status...", canEdit ? "Add Record" : "")}
        <div class="table-wrap"><table>
          <thead><tr><th>Date</th><th>Student</th><th>Status</th>${canEdit ? "<th>Actions</th>" : ""}</tr></thead>
          <tbody id="recRows"></tbody>
        </table></div>
      </div>`;

    const cls = el.querySelector("#attClass");
    cls.innerHTML = DB.list("classes").map(c => `<option value="${c.id}">${esc(c.name + " - " + c.section)}</option>`).join("");
    const setStatus = (sid, date, status) => {
      const existing = DB.list("attendance").find(a => a.studentId === sid && a.date === date);
      if (existing) DB.update("attendance", existing.id, { status });
      else DB.insert("attendance", { studentId: sid, date, status });
    };

    const drawDaily = () => {
      const date = el.querySelector("#attDate").value;
      const studs = DB.list("students").filter(s => s.classId === cls.value);
      el.querySelector("#attRows").innerHTML = studs.length ? studs.map(s => {
        const day = DB.list("attendance").find(a => a.studentId === s.id && a.date === date);
        const c = DB.attendanceCounts(s.id);
        const pct = DB.attendancePct(s.id);
        return `<tr><td>${esc(s.name)}</td>
          <td>${canEdit ? `<select data-sid="${s.id}" style="width:auto;margin:0">
            ${["", "Present", "Absent", "Leave"].map(x => `<option ${day?.status === x ? "selected" : ""} value="${x}">${x || "Not marked"}</option>`).join("")}
          </select>` : (day ? badge(day.status, day.status === "Present" ? "green" : day.status === "Absent" ? "red" : "orange") : "-")}</td>
          <td>${pct === null ? "-" : `<b>${pct}%</b>`}</td>
          <td>${c.present} / ${c.absent} / ${c.leave}</td></tr>`;
      }).join("") : `<tr><td colspan="4" class="empty">No students in this class</td></tr>`;
      el.querySelectorAll("select[data-sid]").forEach(sel => sel.onchange = () => {
        if (!sel.value) return;
        setStatus(sel.dataset.sid, date, sel.value);
        toast("Attendance saved");
        drawDaily();
      });
    };

    const drawRecords = () => {
      const q = el.querySelector("#q").value.trim();
      const rows = DB.list("attendance")
        .map(a => ({ ...a, studentName: DB.studentName(a.studentId) }))
        .filter(a => matches(a, q))
        .sort((a, b) => b.date.localeCompare(a.date)).slice(0, 200);
      el.querySelector("#recRows").innerHTML = rows.length ? rows.map(a => `<tr>
        <td>${esc(a.date)}</td><td>${esc(a.studentName)}</td><td>${esc(a.status)}</td>
        ${canEdit ? `<td><div class="actions">
          <button class="btn btn-sm btn-warning" data-edit="${a.id}">Edit</button>
          <button class="btn btn-sm btn-danger" data-del="${a.id}">Delete</button></div></td>` : ""}</tr>`).join("")
        : `<tr><td colspan="4" class="empty">No records</td></tr>`;

      el.querySelectorAll("[data-edit]").forEach(b => b.onclick = () => {
        const row = DB.get("attendance", b.dataset.edit);
        openForm({
          title: "Edit Attendance", values: row,
          fields: [
            { name: "studentId", label: "Student", type: "select", required: true, options: DB.list("students").map(s => ({ value: s.id, label: s.name })) },
            { name: "date", label: "Date", type: "date", required: true },
            { name: "status", label: "Status", type: "select", required: true, options: [{ value: "Present", label: "Present" }, { value: "Absent", label: "Absent" }, { value: "Leave", label: "Leave" }] }
          ],
          onSubmit: v => { DB.update("attendance", row.id, v); drawAll(); return null; }
        });
      });
      el.querySelectorAll("[data-del]").forEach(b => b.onclick = () =>
        confirmBox("Delete this attendance record?", () => { DB.remove("attendance", b.dataset.del); drawAll(); }));
    };

    const drawAll = () => { drawDaily(); drawRecords(); };
    el.querySelector("#attDate").onchange = drawDaily;
    cls.onchange = drawDaily;
    el.querySelector("#q").addEventListener("input", drawRecords);
    if (canEdit) el.querySelector("#addBtn").onclick = () => openForm({
      title: "Add Attendance Record",
      fields: [
        { name: "studentId", label: "Student", type: "select", required: true, options: DB.list("students").map(s => ({ value: s.id, label: s.name })) },
        { name: "date", label: "Date", type: "date", required: true },
        { name: "status", label: "Status", type: "select", required: true, options: [{ value: "Present", label: "Present" }, { value: "Absent", label: "Absent" }, { value: "Leave", label: "Leave" }] }
      ],
      onSubmit: v => {
        const dup = DB.list("attendance").find(a => a.studentId === v.studentId && a.date === v.date);
        if (dup) { DB.update("attendance", dup.id, { status: v.status }); } else DB.insert("attendance", v);
        drawAll(); return null;
      }
    });
    drawAll();
  }

  // ---------- Fees & Challans ----------
  function fees(el, canEdit) {
    const challanFields = (f) => [
      { name: "challanNo", label: "Challan No", required: true },
      { name: "studentId", label: "Student", type: "select", required: true, options: DB.list("students").map(s => ({ value: s.id, label: s.name })) },
      { name: "month", label: "Month", required: true },
      { name: "feeType", label: "Fee Type", required: true },
      { name: "amount", label: "Amount (Rs)", type: "number", min: 0, required: true },
      { name: "paid", label: "Paid (Rs)", type: "number", min: 0, required: true },
      { name: "dueDate", label: "Due Date", type: "date", required: true }
    ];
    const statusColor = s => ({ Paid: "green", Partial: "blue", Unpaid: "orange", Overdue: "red" }[s]);

    el.innerHTML = `
      <h2>Fees & Challans</h2>
      <div class="stats-grid" id="feeStats"></div>
      <div class="card">
        ${searchBar("q", "Search by challan, student or status...", canEdit ? "New Challan" : "")}
        <div class="table-wrap"><table>
          <thead><tr><th>Challan</th><th>Student</th><th>Month</th><th>Type</th><th>Amount</th><th>Paid</th><th>Pending</th><th>Due</th><th>Status</th>${canEdit ? "<th>Actions</th>" : ""}</tr></thead>
          <tbody id="rows"></tbody>
        </table></div>
        <div class="toolbar no-print" style="margin-top:12px">
          <span></span>
          <button class="btn btn-outline no-print" id="printFees">🖨 Print Fee Report</button>
        </div>
      </div>
      <div id="printArea" class="hidden"></div>`;

    const draw = () => {
      const q = el.querySelector("#q").value.trim();
      const all = DB.list("fees");
      const rows = all.map(f => ({ ...f, studentName: DB.studentName(f.studentId), status: DB.feeStatus(f) }))
        .filter(r => matches(r, q));
      const t = DB.feeTotals(all);
      el.querySelector("#feeStats").innerHTML = `
        <div class="stat"><div class="label">Total Billed</div><div class="value">Rs ${t.amount.toLocaleString()}</div></div>
        <div class="stat green"><div class="label">Collected</div><div class="value">Rs ${t.paid.toLocaleString()}</div></div>
        <div class="stat red"><div class="label">Pending</div><div class="value">Rs ${t.pending.toLocaleString()}</div></div>`;
      el.querySelector("#rows").innerHTML = rows.length ? rows.map(r => `<tr>
        <td>${esc(r.challanNo)}</td><td>${esc(r.studentName)}</td><td>${esc(r.month)}</td><td>${esc(r.feeType)}</td>
        <td>Rs ${r.amount.toLocaleString()}</td><td>Rs ${r.paid.toLocaleString()}</td>
        <td>Rs ${DB.feePending(r).toLocaleString()}</td><td>${esc(r.dueDate)}</td>
        <td>${badge(r.status, statusColor(r.status))}</td>
        ${canEdit ? `<td><div class="actions">
          <button class="btn btn-sm btn-success" data-pay="${r.id}">Receive</button>
          <button class="btn btn-sm btn-warning" data-edit="${r.id}">Edit</button>
          <button class="btn btn-sm btn-danger" data-del="${r.id}">Delete</button></div></td>` : ""}</tr>`).join("")
        : `<tr><td colspan="10" class="empty">No challans found</td></tr>`;

      el.querySelectorAll("[data-pay]").forEach(b => b.onclick = () => {
        const f = DB.get("fees", b.dataset.pay);
        openForm({
          title: "Receive Payment", values: { paid: f.paid },
          fields: [{ name: "paid", label: "Total Paid So Far (Rs) - max " + f.amount, type: "number", min: 0, required: true, full: true }],
          onSubmit: v => {
            if (v.paid > f.amount) return "Paid cannot exceed the challan amount.";
            DB.update("fees", f.id, { paid: v.paid }); draw(); return null;
          }
        });
      });
      el.querySelectorAll("[data-edit]").forEach(b => b.onclick = () => {
        const f = DB.get("fees", b.dataset.edit);
        openForm({ title: "Edit Challan", fields: challanFields(f), values: f,
          onSubmit: v => { if (v.paid > v.amount) return "Paid cannot exceed amount."; DB.update("fees", f.id, v); draw(); return null; } });
      });
      el.querySelectorAll("[data-del]").forEach(b => b.onclick = () =>
        confirmBox("Delete this challan?", () => { DB.remove("fees", b.dataset.del); draw(); }));
    };

    if (canEdit) el.querySelector("#addBtn").onclick = () => openForm({
      title: "New Challan", fields: challanFields(),
      onSubmit: v => { if (v.paid > v.amount) return "Paid cannot exceed amount."; DB.insert("fees", v); draw(); return null; }
    });

    el.querySelector("#printFees").onclick = () => {
      const all = DB.list("fees");
      const t = DB.feeTotals(all);
      el.querySelector("#printArea").innerHTML = `<div class="print-area">
        <h2>EduCore School - Fee Report</h2><div class="sub">Generated ${today()}</div>
        <table><thead><tr><th>Challan</th><th>Student</th><th>Amount</th><th>Paid</th><th>Pending</th><th>Status</th></tr></thead>
        <tbody>${all.map(f => `<tr><td>${esc(f.challanNo)}</td><td>${esc(DB.studentName(f.studentId))}</td>
          <td>${f.amount}</td><td>${f.paid}</td><td>${DB.feePending(f)}</td><td>${DB.feeStatus(f)}</td></tr>`).join("")}
          <tr class="grand-total"><td colspan="2">TOTAL</td><td>${t.amount}</td><td>${t.paid}</td><td>${t.pending}</td><td></td></tr></tbody></table></div>`;
      printElement(el.querySelector("#printArea"));
    };
    el.querySelector("#q").addEventListener("input", draw);
    draw();
  }

  // ---------- Exams ----------
  function exams(el, canEdit) {
    listPage({
      title: "Exams", itemName: "Exam", table: "exams", canEdit, addLabel: "New Exam",
      getRows: () => DB.list("exams"),
      columns: [
        { label: "Exam", render: r => esc(r.name) },
        { label: "Class", render: r => esc(DB.className(r.classId)) },
        { label: "Subject", render: r => esc(r.subject) },
        { label: "Date", render: r => esc(r.date) },
        { label: "Total Marks", render: r => esc(r.totalMarks) },
        { label: "Pass Marks", render: r => esc(r.passMarks) }
      ],
      fields: () => [
        { name: "name", label: "Exam Name", required: true },
        { name: "classId", label: "Class", type: "select", required: true, options: DB.list("classes").map(c => ({ value: c.id, label: c.name + " - " + c.section })) },
        { name: "subject", label: "Subject", required: true },
        { name: "date", label: "Date", type: "date", required: true },
        { name: "totalMarks", label: "Total Marks", type: "number", min: 1, required: true },
        { name: "passMarks", label: "Pass Marks", type: "number", min: 0, required: true }
      ],
      validate: v => v.passMarks > v.totalMarks ? "Pass marks cannot exceed total marks." : null,
      onSave: (v, id) => id ? DB.update("exams", id, v) : DB.insert("exams", v),
      onDelete: id => {
        DB.list("results").filter(r => r.examId === id).forEach(r => DB.remove("results", r.id));
        DB.remove("exams", id);
      }
    }, el);
  }

  // ---------- Results (marks entry) ----------
  function results(el, canEdit) {
    listPage({
      title: "Exam Results (Marks)", itemName: "Result", table: "results", canEdit, addLabel: "Enter Marks",
      getRows: () => DB.list("results"),
      searchable: r => ({ ...r, student: DB.studentName(r.studentId), exam: DB.get("exams", r.examId)?.subject }),
      columns: [
        { label: "Student", render: r => esc(DB.studentName(r.studentId)) },
        { label: "Exam", render: r => esc(DB.get("exams", r.examId)?.name) },
        { label: "Subject", render: r => esc(DB.get("exams", r.examId)?.subject) },
        { label: "Marks", render: r => `${r.marks} / ${DB.get("exams", r.examId)?.totalMarks}` },
        { label: "%", render: r => (DB.examResult(r.studentId, r.examId)?.percentage ?? 0) + "%" },
        { label: "Grade", render: r => DB.examResult(r.studentId, r.examId)?.grade },
        { label: "Status", render: r => { const s = DB.examResult(r.studentId, r.examId)?.status; return badge(s, s === "Pass" ? "green" : "red"); } }
      ],
      fields: () => [
        { name: "studentId", label: "Student", type: "select", required: true, options: DB.list("students").map(s => ({ value: s.id, label: s.name })) },
        { name: "examId", label: "Exam / Subject", type: "select", required: true, options: DB.list("exams").map(e => ({ value: e.id, label: e.name + " - " + e.subject })) },
        { name: "marks", label: "Marks Obtained", type: "number", min: 0, required: true }
      ],
      validate: (v, id) => {
        const exam = DB.get("exams", v.examId);
        if (!exam) return "Select an exam.";
        if (v.marks > exam.totalMarks) return `Marks cannot exceed ${exam.totalMarks}.`;
        const dup = DB.list("results").find(r => r.studentId === v.studentId && r.examId === v.examId && r.id !== id);
        if (dup) return "Marks for this student and exam already exist. Edit them instead.";
        return null;
      },
      onSave: (v, id) => id ? DB.update("results", id, v) : DB.insert("results", v),
      onDelete: id => DB.remove("results", id)
    }, el);
  }

  // ---------- Result Card (student/parent: own, admin/teacher: any) ----------
  function resultCard(el, studentId, canPick) {
    const studs = DB.list("students");
    el.innerHTML = `
      <h2>Result Card</h2>
      <div class="card no-print">
        ${canPick ? `<label>Student <select id="pick" style="max-width:340px">${studs.map(s => `<option value="${s.id}">${esc(s.name)}</option>`).join("")}</select></label>` : ""}
        <button class="btn btn-primary" id="printCard" style="margin-top:12px">🖨 Print Result Card</button>
      </div>
      <div id="card"></div>`;

    const draw = (sid) => {
      const s = DB.get("students", sid);
      if (!s) { el.querySelector("#card").innerHTML = `<div class="card empty">No student found.</div>`; return; }
      const rc = DB.resultCard(sid);
      el.querySelector("#card").innerHTML = `<div class="print-area" id="cardPrint">
        <h2>EduCore School</h2><div class="sub">Result Card</div>
        <div class="info-row">
          <span><b>Name:</b> ${esc(s.name)}</span><span><b>ID:</b> ${esc(s.id)}</span>
          <span><b>Class:</b> ${esc(DB.className(s.classId))}</span><span><b>Parent:</b> ${esc(s.parentName)}</span>
        </div>
        <div class="table-wrap"><table>
          <thead><tr><th>Exam</th><th>Subject</th><th>Total</th><th>Pass</th><th>Obtained</th><th>%</th><th>Grade</th><th>Status</th></tr></thead>
          <tbody>${rc.items.length ? rc.items.map(i => `<tr>
            <td>${esc(i.exam.name)}</td><td>${esc(i.subject)}</td><td>${i.totalMarks}</td><td>${i.passMarks}</td>
            <td>${i.marks}</td><td>${i.percentage}%</td><td>${i.grade}</td><td>${i.status}</td></tr>`).join("")
            : `<tr><td colspan="8" class="empty">No results yet</td></tr>`}
          <tr class="grand-total"><td colspan="2">TOTAL</td><td>${rc.totalMax}</td><td></td><td>${rc.totalObtained}</td>
            <td>${rc.percentage}%</td><td>${rc.grade}</td><td>${rc.overall}</td></tr>
          </tbody></table></div>
        <p class="muted" style="margin-top:14px">Grade scale: A+ (90+), A (80+), B (70+), C (60+), D (50+), E (40+), F (below 40)</p>
      </div>`;
    };

    const pick = el.querySelector("#pick");
    draw(studentId || (pick ? pick.value : null));
    if (pick) pick.onchange = () => draw(pick.value);
    el.querySelector("#printCard").onclick = () => printElement(el.querySelector("#cardPrint"));
  }

  // ---------- Own-data pages for student / parent ----------
  function myAttendance(el, sid) {
    const s = DB.get("students", sid);
    const c = DB.attendanceCounts(sid);
    const rows = DB.list("attendance").filter(a => a.studentId === sid).sort((a, b) => b.date.localeCompare(a.date));
    el.innerHTML = `
      <h2>My Attendance</h2>
      <div class="stats-grid">
        <div class="stat"><div class="label">Attendance %</div><div class="value">${DB.attendancePct(sid) ?? 0}%</div></div>
        <div class="stat green"><div class="label">Present</div><div class="value">${c.present}</div></div>
        <div class="stat red"><div class="label">Absent</div><div class="value">${c.absent}</div></div>
        <div class="stat orange"><div class="label">Leave</div><div class="value">${c.leave}</div></div>
      </div>
      <div class="card"><div class="toolbar no-print"><span class="muted">${esc(s.name)} - ${esc(DB.className(s.classId))}</span>
        <button class="btn btn-outline" id="pr">🖨 Print</button></div>
        <div class="table-wrap" id="pa"><table>
          <thead><tr><th>Date</th><th>Status</th></tr></thead>
          <tbody>${rows.length ? rows.map(a => `<tr><td>${esc(a.date)}</td><td>${badge(a.status, a.status === "Present" ? "green" : a.status === "Absent" ? "red" : "orange")}</td></tr>`).join("")
            : `<tr><td colspan="2" class="empty">No attendance yet</td></tr>`}</tbody>
        </table></div></div>`;
    el.querySelector("#pr").onclick = () => printElement(el.querySelector("#pa"));
  }

  function myFees(el, sid) {
    const fees = DB.list("fees").filter(f => f.studentId === sid);
    const t = DB.feeTotals(fees);
    const statusColor = s => ({ Paid: "green", Partial: "blue", Unpaid: "orange", Overdue: "red" }[s]);
    el.innerHTML = `
      <h2>My Fees & Challans</h2>
      <div class="stats-grid">
        <div class="stat"><div class="label">Total Billed</div><div class="value">Rs ${t.amount.toLocaleString()}</div></div>
        <div class="stat green"><div class="label">Paid</div><div class="value">Rs ${t.paid.toLocaleString()}</div></div>
        <div class="stat red"><div class="label">Pending</div><div class="value">Rs ${t.pending.toLocaleString()}</div></div>
      </div>
      <div class="card"><div class="toolbar no-print"><span></span><button class="btn btn-outline" id="pr">🖨 Print Challans</button></div>
        <div class="table-wrap" id="pa"><table>
          <thead><tr><th>Challan</th><th>Month</th><th>Type</th><th>Amount</th><th>Paid</th><th>Pending</th><th>Due</th><th>Status</th></tr></thead>
          <tbody>${fees.length ? fees.map(f => `<tr><td>${esc(f.challanNo)}</td><td>${esc(f.month)}</td><td>${esc(f.feeType)}</td>
            <td>Rs ${f.amount}</td><td>Rs ${f.paid}</td><td>Rs ${DB.feePending(f)}</td><td>${esc(f.dueDate)}</td>
            <td>${badge(DB.feeStatus(f), statusColor(DB.feeStatus(f)))}</td></tr>`).join("")
            : `<tr><td colspan="8" class="empty">No challans</td></tr>`}
          <tr class="grand-total"><td colspan="3">TOTAL</td><td>${t.amount}</td><td>${t.paid}</td><td>${t.pending}</td><td colspan="2"></td></tr>
          </tbody></table></div></div>`;
    el.querySelector("#pr").onclick = () => printElement(el.querySelector("#pa"));
  }

  function myDashboard(el, sid) {
    const s = DB.get("students", sid);
    const t = DB.feeTotals(DB.list("fees").filter(f => f.studentId === sid));
    const rc = DB.resultCard(sid);
    el.innerHTML = `
      <h2>Welcome, ${esc(s.name)}</h2>
      <p class="muted">${esc(DB.className(s.classId))} &middot; ID ${esc(s.id)}</p>
      <div class="stats-grid">
        <div class="stat"><div class="label">Attendance</div><div class="value">${DB.attendancePct(sid) ?? 0}%</div></div>
        <div class="stat green"><div class="label">Overall Marks</div><div class="value">${rc.percentage}%</div></div>
        <div class="stat orange"><div class="label">Grade</div><div class="value">${rc.grade}</div></div>
        <div class="stat red"><div class="label">Fees Pending</div><div class="value">Rs ${t.pending.toLocaleString()}</div></div>
      </div>`;
  }

  return { dashboard, students, classes, attendance, fees, exams, results, resultCard, myAttendance, myFees, myDashboard };
})();