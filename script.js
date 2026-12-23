// HTCCC Technical Ministry Operations
// Routine checklists are limited to Main Sound System, Startup and Shutdown.
// Multimedia is an inventory reference only (no routine checkboxes).

const clockElement = document.getElementById("clock");
const reportDateInput = document.getElementById("reportDate");
const reportForm = document.getElementById("reportForm");
const reportList = document.getElementById("reportList");
const reportCount = document.getElementById("reportCount");
const askDialog = document.getElementById("ask");

let pendingResetModule = null;
let equipmentReports = [];

function currentDateTime() {
  return new Intl.DateTimeFormat("en-PH", {
    dateStyle: "full",
    timeStyle: "medium",
    hour12: true
  }).format(new Date());
}

function updateClock() {
  if (clockElement) clockElement.textContent = currentDateTime();
  if (reportDateInput && document.activeElement !== reportDateInput) {
    reportDateInput.value = currentDateTime();
  }
}
updateClock();
setInterval(updateClock, 1000);

function updateChecklistCounts() {
  document.querySelectorAll("[data-count-for]").forEach(counter => {
    const list = document.getElementById(counter.dataset.countFor);
    if (!list) return;
    const boxes = [...list.querySelectorAll('input[type="checkbox"]')];
    const checked = boxes.filter(box => box.checked).length;
    counter.textContent = `${checked}/${boxes.length}`;
  });
}

function resetModule(moduleId) {
  const module = document.getElementById(moduleId);
  if (!module) return;
  module.querySelectorAll('input[type="checkbox"]').forEach(box => {
    box.checked = false;
  });
  updateChecklistCounts();
}


function switchTab(tabId) {
  // Update active navigation buttons
  document.querySelectorAll("nav [data-tab]").forEach(button => {
    button.setAttribute(
      "aria-pressed",
      String(button.dataset.tab === tabId)
    );
  });

  // Switch only between Sound System and Multimedia
  const soundSection = document.getElementById("sound");
  const mediaSection = document.getElementById("media");

  if (soundSection) {
    soundSection.hidden = tabId !== "sound";
  }

  if (mediaSection) {
    mediaSection.hidden = tabId !== "media";
  }

  // Reports section remains visible.
}


document.querySelectorAll("nav [data-tab]").forEach(button => {
  button.addEventListener("click", () => switchTab(button.dataset.tab));
});
// Initialize default tab on page load
switchTab("sound");

document.addEventListener("change", event => {
  if (event.target.matches('input[type="checkbox"]')) updateChecklistCounts();
});

// Equipment issue reports
function renderReports() {
  reportCount.textContent = String(equipmentReports.length);

  if (equipmentReports.length === 0) {
    reportList.innerHTML = '<p class="empty-state">No missing or damaged equipment reports have been added.</p>';
    return;
  }

  reportList.innerHTML = equipmentReports.map(report => {
    const typeClass = report.type === "Missing" ? "missing" : "";
    return `
      <article class="report-card">
        <div class="report-card-top">
          <h4>${escapeHTML(report.equipment)}</h4>
          <span class="report-type ${typeClass}">${escapeHTML(report.type)}</span>
        </div>
        <p class="report-meta">${escapeHTML(report.module)} · ${escapeHTML(report.date)}${report.reportedBy ? " · Reported by " + escapeHTML(report.reportedBy) : ""}</p>
        <p class="report-details">${escapeHTML(report.details)}</p>
      </article>`;
  }).join("");
}

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;"
  })[char]);
}

reportForm.addEventListener("submit", event => {
  event.preventDefault();

  const equipment = document.getElementById("reportEquipment").value.trim();
  const details = document.getElementById("reportDetails").value.trim();
  if (!equipment || !details) {
    alert("Please enter the equipment name and report details.");
    return;
  }

  equipmentReports.unshift({
    module: document.getElementById("reportModule").value,
    equipment,
    type: document.getElementById("reportType").value,
    date: currentDateTime(),
    details,
    reportedBy: document.getElementById("reportBy").value.trim()
  });

  renderReports();
  reportForm.reset();
  updateClock();
});

document.getElementById("clearReports").addEventListener("click", () => {
  if (!equipmentReports.length) return;
  if (confirm("Clear all equipment reports from this page? Make sure you have downloaded a PDF copy if you need a record.")) {
    equipmentReports = [];
    renderReports();
  }
});

// PDF helpers
function ensurePDFLibrary() {
  if (!window.jspdf || !window.jspdf.jsPDF) {
    alert("Hindi ma-load ang PDF generator. Check your internet connection, then reload the website.");
    return false;
  }
  return true;
}

function createPDFHeader(doc, title, generatedAt, checkedBy = "") {
  doc.setTextColor(20, 33, 61);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.text("HOLY TRINITY CHRISTIAN COMMUNITY CHURCH", 14, 17);
  doc.setFontSize(14);
  doc.text(title, 14, 26);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(80, 95, 115);
  doc.text("Generated: " + generatedAt, 14, 33);
  if (checkedBy) {
    doc.setFont("helvetica", "bold");
    doc.text("Checked by: " + checkedBy, 14, 38);
    doc.setDrawColor(11, 122, 117);
    doc.setLineWidth(0.7);
    doc.line(14, 43, 196, 43);
  } else {
    doc.setDrawColor(11, 122, 117);
    doc.setLineWidth(0.7);
    doc.line(14, 38, 196, 38);
  }
}

function addPDFSectionTitle(doc, title, state) {
  if (state.y > 270) {
    doc.addPage();
    state.y = 18;
  }
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor(11, 122, 117);
  doc.text(title, 14, state.y);
  state.y += 7;
}

function addPDFText(doc, text, state, options = {}) {
  const fontSize = options.fontSize || 9;
  const x = options.x || 16;
  const indentWidth = options.width || 176;
  doc.setFont("helvetica", options.bold ? "bold" : "normal");
  doc.setFontSize(fontSize);
  doc.setTextColor(35, 48, 68);
  const lines = doc.splitTextToSize(String(text), indentWidth);
  const lineHeight = options.lineHeight || 4.8;

  if (state.y + lines.length * lineHeight > 278) {
    doc.addPage();
    state.y = 18;
  }
  doc.text(lines, x, state.y);
  state.y += lines.length * lineHeight + (options.after || 1.5);
}

function addChecklistToPDF(doc, title, listId, state) {
  const list = document.getElementById(listId);
  if (!list) return;
  addPDFSectionTitle(doc, title, state);

  list.querySelectorAll("label").forEach(label => {
    const checkbox = label.querySelector('input[type="checkbox"]');
    const text = label.querySelector("span")?.innerText || label.innerText;
    const mark = checkbox?.checked ? "[X] " : "[ ] ";
    addPDFText(doc, mark + text.trim(), state, { x: 16, width: 178 });
  });
  state.y += 3;
}

function addInventoryListToPDF(doc, title, selector, state) {
  const items = [...document.querySelectorAll(selector)];
  if (!items.length) return;
  addPDFSectionTitle(doc, title, state);
  items.forEach(item => {
    const text = item.innerText.trim().replace(/\s+/g, " — ");
    addPDFText(doc, "• " + text, state, { x: 16, width: 178 });
  });
  state.y += 3;
}

function addReportsToPDF(doc, state, moduleName) {
  const reports = equipmentReports.filter(report =>
    moduleName === "All" || report.module === moduleName
  );

  addPDFSectionTitle(doc, "MISSING / DAMAGED EQUIPMENT REPORTS", state);
  if (!reports.length) {
    addPDFText(doc, "No missing or damaged equipment reports recorded.", state);
    return;
  }

  reports.forEach((report, index) => {
    addPDFText(doc, `${index + 1}. ${report.type}: ${report.equipment}`, state, { bold: true });
    addPDFText(doc, `Module: ${report.module} | Date: ${report.date}`, state, { x: 20 });
    if (report.reportedBy) addPDFText(doc, `Reported by: ${report.reportedBy}`, state, { x: 20 });
    addPDFText(doc, `Details: ${report.details}`, state, { x: 20 });
    state.y += 2;
  });
}

function addPDFFooter(doc) {
  const pages = doc.getNumberOfPages();
  for (let page = 1; page <= pages; page++) {
    doc.setPage(page);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(110, 120, 135);
    doc.text("HTCCC Technical Ministry Operations", 14, 289);
    doc.text(`Page ${page} of ${pages}`, 196, 289, { align: "right" });
  }
}

function generatePDF(moduleId) {
  if (!ensurePDFLibrary()) return;

  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ format: "a4", unit: "mm" });
  const generatedAt = currentDateTime();
  const checkedBy = moduleId === "sound"
    ? (document.getElementById("soundCheckedBy")?.value.trim() || "")
    : "";
  const state = { y: checkedBy ? 51 : 46 };
  const moduleName = moduleId === "sound" ? "Sound System" : "Multimedia";
  createPDFHeader(doc, `${moduleName.toUpperCase()} REPORT`, generatedAt, checkedBy);

  if (moduleId === "sound") {
    addChecklistToPDF(doc, "MAIN SOUND SYSTEM INVENTORY", "mainInventory", state);
    addChecklistToPDF(doc, "STARTUP PROCEDURE", "startupList", state);
    addChecklistToPDF(doc, "SHUTDOWN PROCEDURE", "shutdownList", state);
    addReportsToPDF(doc, state, "Sound System");
  } else {
    addInventoryListToPDF(doc, "COMPUTER & AUDIO EQUIPMENT", "#mediaComputer li", state);
    addInventoryListToPDF(doc, "CAMERA & PRODUCTION EQUIPMENT", "#mediaCamera li", state);
    addInventoryListToPDF(doc, "ACCESSORIES & WORKSTATION", "#mediaAccessories li", state);
    addReportsToPDF(doc, state, "Multimedia");
  }

  addPDFFooter(doc);
  const dateStamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
  doc.save(`HTCCC-${moduleId}-report-${dateStamp}.pdf`);

  pendingResetModule = moduleId === "sound" ? "sound" : null;
  document.getElementById("resetQuestion").textContent = moduleId === "sound"
    ? "Do you want to reset the Main Sound System, Startup and Shutdown checkboxes for the next service? Your equipment reports will be kept."
    : "The Multimedia inventory has no checkboxes to reset. Your equipment reports will be kept.";
  askDialog.querySelector('[value="yes"]').hidden = moduleId !== "sound";
  askDialog.querySelector('[value="no"]').textContent = moduleId === "sound" ? "Keep checks" : "Close";
  askDialog.showModal();
}

document.querySelectorAll(".pdf-button").forEach(button => {
  button.addEventListener("click", () => generatePDF(button.dataset.pdf));
});

askDialog.addEventListener("close", () => {
  if (askDialog.returnValue === "yes" && pendingResetModule) {
    resetModule(pendingResetModule);
  }
  pendingResetModule = null;
});

updateChecklistCounts();
renderReports();
