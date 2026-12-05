/* ==========================================================
   ui.js - Shared helpers: modal forms, toasts, print,
   safe text output (escaping), badges and search matching.
   ========================================================== */

const UI = (() => {
  // Prevent HTML injection when showing user-entered text
  function esc(str) {
    return String(str ?? "").replace(/[&<>"']/g, c => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[c]));
  }

  function toast(msg) {
    const t = document.createElement("div");
    t.textContent = msg;
    Object.assign(t.style, {
      position: "fixed", bottom: "20px", right: "20px", background: "#0b3b5c",
      color: "#fff", padding: "12px 18px", borderRadius: "8px", zIndex: 200,
      boxShadow: "0 8px 20px rgba(0,0,0,.25)"
    });
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 2200);
  }

  // Generic modal form. fields: [{name,label,type,options?,required?,full?}]
  // onSubmit(values) returns an error string, or null on success.
  function openForm({ title, fields, values = {}, onSubmit }) {
    const back = document.createElement("div");
    back.className = "modal-backdrop";
    const inputs = fields.map(f => {
      const val = values[f.name] ?? "";
      let control;
      if (f.type === "select") {
        control = `<select name="${f.name}" ${f.required ? "required" : ""}>
          <option value="">-- Select --</option>
          ${f.options.map(o => `<option value="${esc(o.value)}" ${String(o.value) === String(val) ? "selected" : ""}>${esc(o.label)}</option>`).join("")}
        </select>`;
      } else if (f.type === "textarea") {
        control = `<textarea name="${f.name}" rows="2">${esc(val)}</textarea>`;
      } else {
        control = `<input name="${f.name}" type="${f.type || "text"}" value="${esc(val)}"
          ${f.required ? "required" : ""} ${f.min !== undefined ? `min="${f.min}"` : ""} ${f.step ? `step="${f.step}"` : ""}>`;
      }
      return `<label class="${f.full ? "full" : ""}">${esc(f.label)}${control}</label>`;
    }).join("");

    back.innerHTML = `
      <div class="modal" role="dialog" aria-modal="true">
        <h3>${esc(title)} <button class="close-x" type="button" aria-label="Close">&times;</button></h3>
        <form>
          <div class="form-grid">${inputs}</div>
          <p class="error" id="formErr"></p>
          <div class="modal-actions">
            <button type="button" class="btn btn-outline" data-cancel>Cancel</button>
            <button type="submit" class="btn btn-primary">Save</button>
          </div>
        </form>
      </div>`;
    document.body.appendChild(back);

    const close = () => back.remove();
    back.querySelector(".close-x").onclick = close;
    back.querySelector("[data-cancel]").onclick = close;
    back.addEventListener("click", e => { if (e.target === back) close(); });

    back.querySelector("form").addEventListener("submit", e => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const out = {};
      fields.forEach(f => {
        let v = fd.get(f.name);
        if (f.type === "number") v = v === "" ? null : Number(v);
        out[f.name] = v;
      });
      const err = onSubmit(out);
      if (err) back.querySelector("#formErr").textContent = err;
      else { close(); toast("Saved successfully"); }
    });
  }

  function confirmBox(msg, onYes) {
    if (confirm(msg)) onYes();
  }

  // Print only a given element using the browser print dialog
  function printElement(el) {
    const w = window.open("", "_blank", "width=900,height=700");
    w.document.write(`<html><head><title>Print</title><link rel="stylesheet" href="css/style.css"></head><body style="background:#fff">${el.outerHTML}</body></html>`);
    w.document.close();
    setTimeout(() => { w.focus(); w.print(); }, 400);
  }

  function badge(text, color) {
    return `<span class="badge badge-${color}">${esc(text)}</span>`;
  }

  // Search filter: true if any field of the row contains the query
  function matches(row, q) {
    if (!q) return true;
    q = q.toLowerCase();
    return Object.values(row).some(v => String(v ?? "").toLowerCase().includes(q));
  }

  return { esc, toast, openForm, confirmBox, printElement, badge, matches };
})();