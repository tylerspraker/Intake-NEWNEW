const STORAGE_KEY = "allergen-intake-v2";
const STATUS_OPTIONS = ["Clear", "Cross Contamination", "Contains"];

let app = {
  restaurant: {
    name: "",
    menuVersion: "",
    contactName: "",
    contactEmail: "",
    contactPhone: "",
    disclaimer: "Always tell your server about allergies before ordering. Ingredient lists can change, and cross-contact may be possible."
  },
  allergens: ["Milk", "Egg", "Fish", "Shellfish", "Tree Nuts", "Peanuts", "Wheat/Gluten", "Soy/Soybean", "Sesame"],
  sections: []
};

let editing = { sectionIndex: null, itemIndex: null };

const $ = (id) => document.getElementById(id);

function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2);
}

function toast(message) {
  const t = $("toast");
  t.textContent = message;
  t.classList.add("show");
  setTimeout(() => t.classList.remove("show"), 2500);
}

function saveLocal({ render = false } = {}) {
  syncFormToState();
  localStorage.setItem(STORAGE_KEY, JSON.stringify(app));
  renderReview();
  if (render) renderSections();
}

function loadLocal() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) return false;
  try {
    app = normalizeProject(JSON.parse(raw));
    return true;
  } catch {
    return false;
  }
}

function normalizeProject(data) {
  const incoming = data.data ? data.data : data;
  const restaurant = incoming.restaurant || {};
  const allergens = Array.isArray(incoming.allergens) && incoming.allergens.length ? incoming.allergens : app.allergens;
  const sections = Array.isArray(incoming.sections) ? incoming.sections : (Array.isArray(incoming.menu) ? incoming.menu.map(s => ({
    id: uid(),
    name: s.section || s.name || "New Section",
    items: (s.items || []).map(item => ({
      id: uid(),
      name: item.name || "",
      description: item.description || "",
      statuses: item.allergens || item.statuses || {}
    }))
  })) : []);

  sections.forEach(section => {
    section.id ||= uid();
    section.name ||= "New Section";
    section.items ||= [];
    section.items.forEach(item => {
      item.id ||= uid();
      item.name ||= "";
      item.description ||= "";
      item.statuses ||= {};
      allergens.forEach(allergen => {
        if (!item.statuses[allergen]) item.statuses[allergen] = "";
      });
    });
  });

  return { restaurant: { ...app.restaurant, ...restaurant }, allergens, sections };
}

function syncFormToState() {
  app.restaurant.name = $("restaurantName").value.trim();
  app.restaurant.menuVersion = $("menuVersion").value.trim();
  app.restaurant.contactName = $("contactName").value.trim();
  app.restaurant.contactEmail = $("contactEmail").value.trim();
  app.restaurant.contactPhone = $("contactPhone").value.trim();
  app.restaurant.disclaimer = $("disclaimer").value.trim();
  app.allergens = parseAllergens();
}

function syncStateToForm() {
  $("restaurantName").value = app.restaurant.name || "";
  $("menuVersion").value = app.restaurant.menuVersion || "";
  $("contactName").value = app.restaurant.contactName || "";
  $("contactEmail").value = app.restaurant.contactEmail || "";
  $("contactPhone").value = app.restaurant.contactPhone || "";
  $("disclaimer").value = app.restaurant.disclaimer || "";
  $("allergensInput").value = app.allergens.join(", ");
}

function parseAllergens() {
  return $("allergensInput").value.split(",").map(a => a.trim()).filter(Boolean);
}

function refreshAllergens() {
  const nextAllergens = parseAllergens();
  app.allergens = nextAllergens;
  app.sections.forEach(section => {
    section.items.forEach(item => {
      const nextStatuses = {};
      nextAllergens.forEach(allergen => {
        nextStatuses[allergen] = item.statuses?.[allergen] || "";
      });
      item.statuses = nextStatuses;
    });
  });
  localStorage.setItem(STORAGE_KEY, JSON.stringify(app));
  renderSections();
  renderReview();
  toast("Allergen list refreshed.");
}

function switchView(view) {
  document.querySelectorAll(".view").forEach(v => v.classList.remove("active"));
  document.querySelectorAll(".nav-btn").forEach(b => b.classList.remove("active"));
  $(`view-${view}`).classList.add("active");
  document.querySelector(`[data-view="${view}"]`).classList.add("active");
  renderReview();
}

function addSection() {
  syncFormToState();
  app.sections.push({ id: uid(), name: "New Section", items: [] });
  localStorage.setItem(STORAGE_KEY, JSON.stringify(app));
  renderSections();
  renderReview();
}

function removeSection(index) {
  app.sections.splice(index, 1);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(app));
  renderSections();
  renderReview();
}

function addItem(sectionIndex) {
  const statuses = {};
  app.allergens.forEach(allergen => statuses[allergen] = "");
  app.sections[sectionIndex].items.push({ id: uid(), name: "", description: "", statuses });
  localStorage.setItem(STORAGE_KEY, JSON.stringify(app));
  renderSections();
  renderReview();
  openEditor(sectionIndex, app.sections[sectionIndex].items.length - 1);
}

function openEditor(sectionIndex, itemIndex) {
  editing = { sectionIndex, itemIndex };
  const item = app.sections[sectionIndex].items[itemIndex];
  $("editorTitle").textContent = item.name || "New Menu Item";
  $("editItemName").value = item.name || "";
  $("editItemDescription").value = item.description || "";
  renderStatusEditor();
  $("editorModal").hidden = false;
}

function closeEditor() {
  $("editorModal").hidden = true;
  editing = { sectionIndex: null, itemIndex: null };
}

function renderStatusEditor() {
  const wrap = $("allergenStatusEditor");
  wrap.innerHTML = "";
  const item = app.sections[editing.sectionIndex].items[editing.itemIndex];

  app.allergens.forEach(allergen => {
    const row = document.createElement("div");
    row.className = "status-row";

    const name = document.createElement("div");
    name.className = "allergen-name";
    name.textContent = allergen;
    row.appendChild(name);

    STATUS_OPTIONS.forEach(status => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "status-option";
      button.dataset.status = status;
      button.textContent = status === "Cross Contamination" ? "Cross" : status;
      if (item.statuses[allergen] === status) button.classList.add("selected");
      button.addEventListener("click", () => {
        item.statuses[allergen] = status;
        renderStatusEditor();
      });
      row.appendChild(button);
    });

    wrap.appendChild(row);
  });
}

function saveItem() {
  const item = app.sections[editing.sectionIndex].items[editing.itemIndex];
  item.name = $("editItemName").value.trim();
  item.description = $("editItemDescription").value.trim();
  if (!item.name) {
    toast("Add an item name before saving.");
    return;
  }
  localStorage.setItem(STORAGE_KEY, JSON.stringify(app));
  renderSections();
  renderReview();
  closeEditor();
  toast("Item saved.");
}

function deleteEditingItem() {
  app.sections[editing.sectionIndex].items.splice(editing.itemIndex, 1);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(app));
  renderSections();
  renderReview();
  closeEditor();
  toast("Item deleted.");
}

function renderSections() {
  const wrap = $("sectionsContainer");
  wrap.innerHTML = "";

  if (!app.sections.length) {
    const empty = document.createElement("p");
    empty.className = "hint";
    empty.textContent = "No sections yet. Click Add Section to begin.";
    wrap.appendChild(empty);
    return;
  }

  app.sections.forEach((section, sectionIndex) => {
    const card = document.createElement("section");
    card.className = "section-card";

    const head = document.createElement("div");
    head.className = "section-head";

    const input = document.createElement("input");
    input.value = section.name;
    input.placeholder = "Section name";
    input.addEventListener("input", e => {
      section.name = e.target.value;
      localStorage.setItem(STORAGE_KEY, JSON.stringify(app));
      renderReview();
    });

    const add = document.createElement("button");
    add.className = "mini";
    add.textContent = "Add Item";
    add.addEventListener("click", () => addItem(sectionIndex));

    const remove = document.createElement("button");
    remove.className = "danger";
    remove.textContent = "Remove";
    remove.addEventListener("click", () => removeSection(sectionIndex));

    head.append(input, add, remove);

    const list = document.createElement("div");
    list.className = "item-list";

    if (!section.items.length) {
      const empty = document.createElement("p");
      empty.className = "hint";
      empty.textContent = "No items in this section yet.";
      list.appendChild(empty);
    }

    section.items.forEach((item, itemIndex) => {
      const itemCard = document.createElement("article");
      itemCard.className = "item-card";

      const left = document.createElement("div");
      const title = document.createElement("strong");
      title.textContent = item.name || "Untitled Item";
      const desc = document.createElement("span");
      desc.textContent = item.description || "No description";
      const summary = document.createElement("div");
      summary.className = "status-summary";

      const counts = getStatusCounts(item);
      summary.innerHTML = `
        <span class="badge contains">${counts.contains} Contains</span>
        <span class="badge cross">${counts.cross} Cross</span>
        <span class="badge clear">${counts.clear} Clear</span>
        ${counts.missing ? `<span class="badge missing">${counts.missing} Missing</span>` : ""}
      `;

      left.append(title, desc, summary);

      const edit = document.createElement("button");
      edit.className = "secondary";
      edit.textContent = "Edit";
      edit.addEventListener("click", () => openEditor(sectionIndex, itemIndex));

      itemCard.append(left, edit);
      list.appendChild(itemCard);
    });

    card.append(head, list);
    wrap.appendChild(card);
  });
}

function getStatusCounts(item) {
  const values = app.allergens.map(a => item.statuses?.[a] || "");
  return {
    clear: values.filter(v => v === "Clear").length,
    cross: values.filter(v => v === "Cross Contamination").length,
    contains: values.filter(v => v === "Contains").length,
    missing: values.filter(v => !v).length
  };
}

function getStats() {
  const items = app.sections.flatMap(s => s.items);
  const completeItems = items.filter(item => getStatusCounts(item).missing === 0 && item.name.trim()).length;
  const incompleteItems = items.length - completeItems;

  const step1 = Boolean(app.restaurant.name);
  const step2 = app.allergens.length > 0;
  const step3 = app.sections.length > 0 && items.length > 0 && incompleteItems === 0;

  const completeSteps = [step1, step2, step3].filter(Boolean).length;

  return {
    sections: app.sections.length,
    items: items.length,
    complete: completeItems,
    missing: incompleteItems,
    percent: Math.round((completeSteps / 3) * 100),
    step1,
    step2,
    step3
  };
}

function renderReview() {
  const stats = getStats();
  $("sectionCount").textContent = stats.sections;
  $("itemCount").textContent = stats.items;
  $("completeCount").textContent = stats.complete;
  $("missingCount").textContent = stats.missing;
  $("progressText").textContent = `${stats.percent}% complete`;
  $("progressFill").style.width = `${stats.percent}%`;

  const needed = [];
  if (!stats.step1) needed.push("Step 1: restaurant name");
  if (!stats.step2) needed.push("Step 2: allergen list");
  if (!stats.step3) needed.push("Step 3: completed menu items");

  $("progressDetails").textContent = needed.length
    ? `Still needed: ${needed.join(", ")}.`
    : "Steps 1–3 are complete. Ready to review and export.";

  const missingList = $("missingList");
  missingList.innerHTML = "";

  if (!app.restaurant.name) {
    const div = document.createElement("div");
    div.className = "missing-item";
    div.textContent = "Restaurant name is missing.";
    missingList.appendChild(div);
  }

  if (!app.allergens.length) {
    const div = document.createElement("div");
    div.className = "missing-item";
    div.textContent = "Allergen list is empty.";
    missingList.appendChild(div);
  }

  app.sections.forEach(section => {
    section.items.forEach(item => {
      const missingAllergens = app.allergens.filter(a => !item.statuses?.[a]);
      if (!item.name || missingAllergens.length) {
        const div = document.createElement("div");
        div.className = "missing-item";
        div.innerHTML = `<strong>${section.name || "Untitled Section"} / ${item.name || "Untitled Item"}</strong><br>${!item.name ? "Item name missing. " : ""}${missingAllergens.length ? "Missing: " + missingAllergens.join(", ") : ""}`;
        missingList.appendChild(div);
      }
    });
  });

  if (!missingList.children.length) {
    const div = document.createElement("p");
    div.className = "hint";
    div.textContent = "Everything looks complete.";
    missingList.appendChild(div);
  }
}

function renderAll() {
  syncStateToForm();
  renderSections();
  renderReview();
}

function buildExportData() {
  syncFormToState();
  return {
    format: "allergen-intake-v1",
    exportedAt: new Date().toISOString(),
    restaurant: app.restaurant,
    allergens: app.allergens,
    menu: app.sections.map(section => ({
      section: section.name,
      items: section.items.map(item => ({
        name: item.name,
        description: item.description,
        allergens: item.statuses
      }))
    }))
  };
}

function downloadJSON(data, filename) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function saveProjectFile() {
  syncFormToState();
  const data = {
    format: "allergen-intake-project-v1",
    savedAt: new Date().toISOString(),
    data: app
  };
  const slug = (app.restaurant.name || "allergen-project").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
  downloadJSON(data, `${slug || "allergen-project"}.json`);
  toast("Project file saved.");
}

function exportForBuilder() {
  const data = buildExportData();
  const slug = (data.restaurant.name || "restaurant").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
  downloadJSON(data, `${slug || "restaurant"}-alergen-data.json`);
  toast("Builder file exported.");
}

function loadProjectFile(file) {
  const reader = new FileReader();
  reader.onload = () => {
    try {
      app = normalizeProject(JSON.parse(reader.result));
      localStorage.setItem(STORAGE_KEY, JSON.stringify(app));
      renderAll();
      toast("Project loaded.");
    } catch (error) {
      console.error(error);
      toast("Could not load that file.");
    }
  };
  reader.readAsText(file);
}

function bindDragAndDrop() {
  const zone = $("dropZone");

  ["dragenter", "dragover"].forEach(eventName => {
    zone.addEventListener(eventName, e => {
      e.preventDefault();
      e.stopPropagation();
      zone.classList.add("drag-over");
    });
  });

  ["dragleave", "drop"].forEach(eventName => {
    zone.addEventListener(eventName, e => {
      e.preventDefault();
      e.stopPropagation();
      zone.classList.remove("drag-over");
    });
  });

  zone.addEventListener("drop", e => {
    const file = e.dataTransfer.files?.[0];
    if (file) loadProjectFile(file);
  });
}

function bindEvents() {
  document.querySelectorAll(".nav-btn").forEach(btn => btn.addEventListener("click", () => switchView(btn.dataset.view)));

  ["restaurantName", "menuVersion", "contactName", "contactEmail", "contactPhone", "disclaimer", "allergensInput"].forEach(id => {
    $(id).addEventListener("input", () => {
      syncFormToState();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(app));
      renderReview();
    });
  });

  $("refreshAllergensBtn").addEventListener("click", refreshAllergens);
  $("addSectionBtn").addEventListener("click", addSection);
  $("saveItemBtn").addEventListener("click", saveItem);
  $("deleteItemBtn").addEventListener("click", deleteEditingItem);
  $("closeEditorBtn").addEventListener("click", closeEditor);
  $("saveProjectBtn").addEventListener("click", saveProjectFile);
  $("exportBuilderBtn").addEventListener("click", exportForBuilder);
  $("loadProjectInput").addEventListener("change", e => {
    if (e.target.files?.[0]) loadProjectFile(e.target.files[0]);
    e.target.value = "";
  });

  bindDragAndDrop();
}

bindEvents();
loadLocal();
renderAll();
