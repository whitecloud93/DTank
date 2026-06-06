const BOX_LABELS = [
  "NEWater",
  "Potable water",
  "Rainwater",
  "Sewer",
  "Cooling tower",
  "Boiler",
  "Scrubber",
  "Process",
  "DI water system",
  "Evaporation/Losses"
];

const UNCHECKED_BOX_LABELS = new Set([
  "NEWater",
  "Potable water",
  "Rainwater",
  "Sewer",
  "Evaporation/Loss",
  "Evaporation/Losses"
]);

const RECYCLE_OUTLET_LABELS = new Set([
  "NEWater",
  "Potable water"
]);

const BOX_WIDTH = 150;
const BOX_HEIGHT = 92;
const PORTS = ["top", "right", "bottom", "left"];
const DRAFTS_KEY = "water-balance-drafts";

const state = {
  boxes: [],
  flows: [],
  selectedBoxId: null,
  selectedFlowId: null,
  connectMode: false,
  connectSourceId: null,
  connectSourcePort: null,
  menuFlowId: null,
  editingFlowId: null
};

const el = {
  boxLabel: document.querySelector("#boxLabel"),
  addBox: document.querySelector("#addBox"),
  diagramArea: document.querySelector("#diagramArea"),
  connectorLayer: document.querySelector("#connectorLayer"),
  boxLayer: document.querySelector("#boxLayer"),
  emptyState: document.querySelector("#emptyState"),
  valueEditor: document.querySelector("#valueEditor"),
  connectorMenu: document.querySelector("#connectorMenu"),
  balanceList: document.querySelector("#balanceList"),
  flowRows: document.querySelector("#flowRows"),
  selectedFlowLabel: document.querySelector("#selectedFlowLabel"),
  selectedFlowValue: document.querySelector("#selectedFlowValue"),
  selectedFlowColor: document.querySelector("#selectedFlowColor"),
  deleteFlow: document.querySelector("#deleteFlow"),
  saveProject: document.querySelector("#saveProject"),
  loadProject: document.querySelector("#loadProject"),
  projectFile: document.querySelector("#projectFile"),
  exportCsv: document.querySelector("#exportCsv"),
  exportExcel: document.querySelector("#exportExcel"),
  clearProject: document.querySelector("#clearProject"),
  draftPanel: document.querySelector("#draftPanel"),
  draftBackdrop: document.querySelector("#draftBackdrop"),
  draftList: document.querySelector("#draftList"),
  draftStatus: document.querySelector("#draftStatus"),
  closeDraftPanel: document.querySelector("#closeDraftPanel"),
  recycleGreenTotal: document.querySelector("#recycleGreenTotal"),
  recycleBoundaryOutlet: document.querySelector("#recycleBoundaryOutlet"),
  recycleDenominator: document.querySelector("#recycleDenominator"),
  recycleRate: document.querySelector("#recycleRate")
};

BOX_LABELS.forEach((label) => {
  const option = document.createElement("option");
  option.value = label;
  option.textContent = label;
  el.boxLabel.append(option);
});

function uid(prefix) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function getBox(id) {
  return state.boxes.find((box) => box.id === id);
}

function getFlow(id) {
  return state.flows.find((flow) => flow.id === id);
}

function isUncheckedBox(box) {
  return UNCHECKED_BOX_LABELS.has(box?.label);
}

function formatNumber(value) {
  return Number(value || 0).toLocaleString(undefined, {
    maximumFractionDigits: 4
  });
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    "\"": "&quot;",
    "'": "&#39;"
  }[char]));
}

function flowRecord(flow) {
  const from = getBox(flow.fromId);
  const to = getBox(flow.toId);
  return {
    flowId: flow.id,
    fromBoxId: flow.fromId,
    fromLabel: from?.label ?? "Unknown",
    fromPort: flow.fromPort ?? "right",
    toBoxId: flow.toId,
    toLabel: to?.label ?? "Unknown",
    toPort: flow.toPort ?? "left",
    value: Number(flow.value || 0),
    colour: flow.color
  };
}

function boxBalance(boxId) {
  const inlet = state.flows
    .filter((flow) => flow.toId === boxId)
    .reduce((sum, flow) => sum + Number(flow.value || 0), 0);
  const outlet = state.flows
    .filter((flow) => flow.fromId === boxId)
    .reduce((sum, flow) => sum + Number(flow.value || 0), 0);
  return {
    inlet,
    outlet,
    difference: inlet - outlet,
    balanced: Math.abs(inlet - outlet) < 0.000001
  };
}

function boxMetaText(box, balance) {
  if (!isUncheckedBox(box)) {
    return `In ${formatNumber(balance.inlet)} / Out ${formatNumber(balance.outlet)}`;
  }
  return `In ${formatNumber(balance.inlet)} / Out ${formatNumber(balance.outlet)} / Total ${formatNumber(balance.inlet + balance.outlet)}`;
}

function recycleRateMetrics() {
  const greenTotal = state.flows
    .filter((flow) => flow.color === "green")
    .reduce((sum, flow) => sum + Number(flow.value || 0), 0);
  const boundaryOutlet = state.flows
    .filter((flow) => RECYCLE_OUTLET_LABELS.has(getBox(flow.fromId)?.label))
    .reduce((sum, flow) => sum + Number(flow.value || 0), 0);
  const denominator = boundaryOutlet + greenTotal;
  return {
    greenTotal,
    boundaryOutlet,
    denominator,
    rate: denominator > 0 ? greenTotal / denominator : 0
  };
}

function addBox() {
  const index = state.boxes.length;
  state.boxes.push({
    id: uid("box"),
    label: el.boxLabel.value,
    x: 90 + (index % 4) * 190,
    y: 80 + Math.floor(index / 4) * 130
  });
  render();
}

function addFlow(fromId, toId, fromPort = "right", toPort = "left") {
  if (!fromId || !toId || fromId === toId) return;
  state.flows.push({
    id: uid("flow"),
    fromId,
    toId,
    fromPort,
    toPort,
    value: 0,
    color: "black"
  });
  state.selectedFlowId = state.flows.at(-1).id;
  state.selectedBoxId = null;
  state.connectSourceId = null;
  state.connectSourcePort = null;
  state.connectMode = false;
  render();
}

function deleteBox(boxId) {
  state.boxes = state.boxes.filter((box) => box.id !== boxId);
  state.flows = state.flows.filter((flow) => flow.fromId !== boxId && flow.toId !== boxId);
  if (state.selectedBoxId === boxId) state.selectedBoxId = null;
  if (state.connectSourceId === boxId) {
    state.connectSourceId = null;
    state.connectSourcePort = null;
    state.connectMode = false;
  }
  render();
}

function deleteSelectedFlow() {
  state.flows = state.flows.filter((flow) => flow.id !== state.selectedFlowId);
  state.selectedFlowId = null;
  hideConnectorMenu();
  render();
}

function deleteFlow(flowId) {
  state.flows = state.flows.filter((flow) => flow.id !== flowId);
  if (state.selectedFlowId === flowId) state.selectedFlowId = null;
  hideConnectorMenu();
  render();
}

function selectBox(boxId) {
  state.selectedBoxId = boxId;
  state.selectedFlowId = null;
  render();
}

function handlePortClick(boxId, port, event) {
  event.stopPropagation();
  if (!state.connectSourceId) {
    state.connectSourceId = boxId;
    state.connectSourcePort = port;
    state.selectedBoxId = boxId;
    state.selectedFlowId = null;
    state.connectMode = true;
    hideConnectorMenu();
    render();
    return;
  }

  if (state.connectSourceId === boxId) {
    state.connectSourcePort = port;
    render();
    return;
  }

  addFlow(state.connectSourceId, boxId, state.connectSourcePort, port);
}

function selectFlow(flowId) {
  state.selectedFlowId = flowId;
  state.selectedBoxId = null;
  hideConnectorMenu();
  render();
}

function updateSelectedFlow() {
  const flow = getFlow(state.selectedFlowId);
  if (!flow) return;
  flow.value = Number(el.selectedFlowValue.value || 0);
  flow.color = el.selectedFlowColor.value;
  render();
}

function updateSelectedFlowColor() {
  const flow = getFlow(state.selectedFlowId);
  if (!flow) return;
  flow.color = el.selectedFlowColor.value;
  render();
}

function updateFlowValue(flowId, value) {
  const flow = getFlow(flowId);
  if (!flow) return;
  flow.value = Number(value || 0);
  render();
}

function startDrag(event, boxId) {
  if (event.button !== 0) return;
  if (event.target.closest("button")) return;
  if (state.connectMode) return;
  const box = getBox(boxId);
  if (!box) return;
  event.preventDefault();
  event.currentTarget.setPointerCapture(event.pointerId);
  state.selectedBoxId = boxId;
  state.selectedFlowId = null;
  event.currentTarget.classList.add("dragging");

  const bounds = el.diagramArea.getBoundingClientRect();
  const offsetX = event.clientX - bounds.left - box.x;
  const offsetY = event.clientY - bounds.top - box.y;

  function moveBox(moveEvent) {
    const currentBounds = el.diagramArea.getBoundingClientRect();
    const nextX = moveEvent.clientX - currentBounds.left - offsetX;
    const nextY = moveEvent.clientY - currentBounds.top - offsetY;
    box.x = Math.max(0, Math.min(currentBounds.width - BOX_WIDTH, nextX));
    box.y = Math.max(0, Math.min(currentBounds.height - BOX_HEIGHT, nextY));
    render();
  }

  function stopDrag() {
    window.removeEventListener("pointermove", moveBox);
    window.removeEventListener("pointerup", stopDrag);
    window.removeEventListener("pointercancel", stopDrag);
    render();
  }

  window.addEventListener("pointermove", moveBox);
  window.addEventListener("pointerup", stopDrag);
  window.addEventListener("pointercancel", stopDrag);
}

function boxCenter(box) {
  return {
    x: box.x + 75,
    y: box.y + 39
  };
}

function portPosition(box, port) {
  const positions = {
    top: { x: box.x + BOX_WIDTH / 2, y: box.y },
    right: { x: box.x + BOX_WIDTH, y: box.y + BOX_HEIGHT / 2 },
    bottom: { x: box.x + BOX_WIDTH / 2, y: box.y + BOX_HEIGHT },
    left: { x: box.x, y: box.y + BOX_HEIGHT / 2 }
  };
  return positions[port] ?? positions.right;
}

function portVector(port) {
  return {
    top: { x: 0, y: -1 },
    right: { x: 1, y: 0 },
    bottom: { x: 0, y: 1 },
    left: { x: -1, y: 0 }
  }[port] ?? { x: 1, y: 0 };
}

function connectorGeometry(flow, from, to) {
  const fromPort = flow.fromPort ?? "right";
  const toPort = flow.toPort ?? "left";
  const start = portPosition(from, fromPort);
  const end = portPosition(to, toPort);
  const startVector = portVector(fromPort);
  const endVector = portVector(toPort);
  const stubLength = 28;
  const startStub = {
    x: start.x + startVector.x * stubLength,
    y: start.y + startVector.y * stubLength
  };
  const endStub = {
    x: end.x + endVector.x * stubLength,
    y: end.y + endVector.y * stubLength
  };
  const sourceIsHorizontal = startVector.x !== 0;
  const bendAnchor = sourceIsHorizontal
    ? { x: (startStub.x + endStub.x) / 2, y: startStub.y }
    : { x: startStub.x, y: (startStub.y + endStub.y) / 2 };
  const bendExit = sourceIsHorizontal
    ? { x: bendAnchor.x, y: endStub.y }
    : { x: endStub.x, y: bendAnchor.y };
  const points = [start, startStub, bendAnchor, bendExit, endStub, end];
  const path = points
    .map((point, index) => `${index === 0 ? "M" : "L"} ${point.x} ${point.y}`)
    .join(" ");
  return {
    start,
    end,
    mid: {
      x: (bendAnchor.x + bendExit.x) / 2,
      y: (bendAnchor.y + bendExit.y) / 2
    },
    path
  };
}

function renderBoxes() {
  el.boxLayer.innerHTML = "";
  state.boxes.forEach((box) => {
    const balance = boxBalance(box.id);
    const unchecked = isUncheckedBox(box);
    const node = document.createElement("article");
    node.className = "process-box";
    if (unchecked) node.classList.add("unchecked");
    if (state.selectedBoxId === box.id) node.classList.add("selected");
    if (!unchecked && state.flows.some((flow) => flow.fromId === box.id || flow.toId === box.id)) {
      node.classList.add(balance.balanced ? "balanced" : "unbalanced");
    }
    node.style.left = `${box.x}px`;
    node.style.top = `${box.y}px`;
    node.dataset.id = box.id;
    node.innerHTML = `
      <button class="box-delete" type="button" aria-label="Delete ${box.label}">x</button>
      <div class="box-title">${box.label}</div>
      <div class="box-meta">${boxMetaText(box, balance)}</div>
      ${PORTS.map((port) => `<button class="connection-point ${port}" type="button" data-port="${port}" aria-label="${box.label} ${port} connection point"></button>`).join("")}
    `;
    node.addEventListener("pointerdown", (event) => startDrag(event, box.id));
    node.addEventListener("click", (event) => {
      event.stopPropagation();
      if (!event.target.closest("button")) selectBox(box.id);
    });
    node.querySelector(".box-delete").addEventListener("click", (event) => {
      event.stopPropagation();
      deleteBox(box.id);
    });
    node.querySelectorAll(".connection-point").forEach((point) => {
      const port = point.dataset.port;
      if (state.connectSourceId && state.connectSourceId !== box.id) point.classList.add("available");
      if (state.connectSourceId === box.id && state.connectSourcePort === port) point.classList.add("source");
      point.addEventListener("click", (event) => handlePortClick(box.id, port, event));
    });
    el.boxLayer.append(node);
  });
  el.emptyState.hidden = state.boxes.length > 0;
}

function renderConnectors() {
  const defs = el.connectorLayer.querySelector("defs");
  el.connectorLayer.innerHTML = "";
  el.connectorLayer.append(defs);
  state.flows.forEach((flow) => {
    const from = getBox(flow.fromId);
    const to = getBox(flow.toId);
    if (!from || !to) return;
    const geometry = connectorGeometry(flow, from, to);

    const line = document.createElementNS("http://www.w3.org/2000/svg", "path");
    line.setAttribute("d", geometry.path);
    line.setAttribute("class", `flow-line flow-${flow.color}${state.selectedFlowId === flow.id ? " selected-flow" : ""}`);
    line.setAttribute("marker-end", `url(#arrow-${flow.color})`);
    line.addEventListener("click", () => selectFlow(flow.id));
    line.addEventListener("contextmenu", (event) => showConnectorMenu(flow.id, event));

    const hit = document.createElementNS("http://www.w3.org/2000/svg", "path");
    hit.setAttribute("d", geometry.path);
    hit.setAttribute("class", "flow-hit");
    hit.addEventListener("click", () => selectFlow(flow.id));
    hit.addEventListener("contextmenu", (event) => showConnectorMenu(flow.id, event));

    const label = document.createElementNS("http://www.w3.org/2000/svg", "text");
    label.setAttribute("x", geometry.mid.x);
    label.setAttribute("y", geometry.mid.y - 10);
    label.setAttribute("text-anchor", "middle");
    label.setAttribute("class", `flow-label flow-${flow.color}`);
    label.textContent = formatNumber(flow.value);
    label.addEventListener("click", (event) => startValueEdit(flow.id, event, geometry.mid));
    label.addEventListener("contextmenu", (event) => showConnectorMenu(flow.id, event));

    el.connectorLayer.append(line, hit, label);
  });
}

function startValueEdit(flowId, event, point) {
  event.stopPropagation();
  hideConnectorMenu();
  const flow = getFlow(flowId);
  if (!flow) return;
  state.editingFlowId = flowId;
  state.selectedFlowId = flowId;
  const bounds = el.diagramArea.getBoundingClientRect();
  el.valueEditor.hidden = false;
  el.valueEditor.value = flow.value;
  el.valueEditor.style.left = `${Math.max(0, Math.min(bounds.width - 90, point.x - 45))}px`;
  el.valueEditor.style.top = `${Math.max(0, point.y - 32)}px`;
  el.valueEditor.focus();
  el.valueEditor.select();
  renderSelectedFlowControls();
  renderFlowTable();
}

function finishValueEdit(commit = true) {
  if (!state.editingFlowId) return;
  const flowId = state.editingFlowId;
  state.editingFlowId = null;
  el.valueEditor.hidden = true;
  if (commit) updateFlowValue(flowId, el.valueEditor.value);
}

function showConnectorMenu(flowId, event) {
  event.preventDefault();
  event.stopPropagation();
  state.menuFlowId = flowId;
  state.selectedFlowId = flowId;
  const bounds = el.diagramArea.getBoundingClientRect();
  el.connectorMenu.hidden = false;
  el.connectorMenu.querySelector(".menu-swatches").hidden = true;
  el.connectorMenu.style.left = `${Math.max(0, Math.min(bounds.width - 210, event.clientX - bounds.left))}px`;
  el.connectorMenu.style.top = `${Math.max(0, event.clientY - bounds.top)}px`;
  renderSelectedFlowControls();
  renderFlowTable();
}

function hideConnectorMenu() {
  state.menuFlowId = null;
  el.connectorMenu.hidden = true;
}

function changeFlowColor(flowId, color) {
  const flow = getFlow(flowId);
  if (!flow) return;
  flow.color = color;
  hideConnectorMenu();
  render();
}

function renderBalances() {
  const checkedBoxes = state.boxes.filter((box) => !isUncheckedBox(box));
  if (!checkedBoxes.length) {
    el.balanceList.innerHTML = `<p class="hint">No checked boxes yet.</p>`;
    return;
  }
  el.balanceList.innerHTML = checkedBoxes.map((box) => {
    const balance = boxBalance(box.id);
    const statusClass = balance.balanced ? "ok" : "bad";
    const statusText = balance.balanced ? "Balanced" : "Unbalanced";
    return `
      <article class="balance-item">
        <div class="balance-head">
          <span>${box.label}</span>
          <span class="balance-status ${statusClass}">${statusText}</span>
        </div>
        <div class="balance-metrics">
          Inlet: ${formatNumber(balance.inlet)}<br>
          Outlet: ${formatNumber(balance.outlet)}<br>
          Difference: ${formatNumber(balance.difference)}
        </div>
      </article>
    `;
  }).join("");
}

function renderFlowTable() {
  if (!state.flows.length) {
    el.flowRows.innerHTML = `<tr><td colspan="5">No connectors yet.</td></tr>`;
    return;
  }
  el.flowRows.innerHTML = state.flows.map((flow) => {
    const record = flowRecord(flow);
    const selected = flow.id === state.selectedFlowId ? " class=\"selected-row\"" : "";
    return `
      <tr data-id="${flow.id}"${selected}>
        <td>${record.flowId}</td>
        <td>${record.fromLabel}</td>
        <td>${record.toLabel}</td>
        <td>${formatNumber(record.value)}</td>
        <td>${record.colour}</td>
      </tr>
    `;
  }).join("");
  el.flowRows.querySelectorAll("tr[data-id]").forEach((row) => {
    row.addEventListener("click", () => selectFlow(row.dataset.id));
  });
}

function renderSelectedFlowControls() {
  const flow = getFlow(state.selectedFlowId);
  const hasFlow = Boolean(flow);
  el.selectedFlowValue.disabled = !hasFlow;
  el.selectedFlowColor.disabled = !hasFlow;
  el.deleteFlow.disabled = !hasFlow;
  if (!flow) {
    el.selectedFlowLabel.textContent = "No connector selected.";
    el.selectedFlowValue.value = "";
    el.selectedFlowColor.value = "black";
    return;
  }
  const record = flowRecord(flow);
  el.selectedFlowLabel.textContent = `${record.fromLabel} -> ${record.toLabel}`;
  el.selectedFlowValue.value = flow.value;
  el.selectedFlowColor.value = flow.color;
}

function renderRecycleRate() {
  const metrics = recycleRateMetrics();
  el.recycleGreenTotal.textContent = formatNumber(metrics.greenTotal);
  el.recycleBoundaryOutlet.textContent = formatNumber(metrics.boundaryOutlet);
  el.recycleDenominator.textContent = formatNumber(metrics.denominator);
  el.recycleRate.textContent = `${(metrics.rate * 100).toLocaleString(undefined, {
    maximumFractionDigits: 2
  })}%`;
}

function render() {
  renderConnectors();
  renderBoxes();
  renderBalances();
  renderFlowTable();
  renderSelectedFlowControls();
  renderRecycleRate();
  localStorage.setItem("process-flow-autosave", JSON.stringify({
    boxes: state.boxes,
    flows: state.flows
  }));
}

function downloadFile(filename, content, type) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.style.display = "none";
  document.body.append(link);
  link.click();
  window.setTimeout(() => {
    URL.revokeObjectURL(url);
    link.remove();
  }, 0);
}

function flowDatabaseRows() {
  return state.flows.map(flowRecord);
}

function exportCsv() {
  const headers = ["Flow ID", "From Box ID", "From Label", "To Box ID", "To Label", "Value", "Colour"];
  const rows = flowDatabaseRows().map((row) => [
    row.flowId,
    row.fromBoxId,
    row.fromLabel,
    row.toBoxId,
    row.toLabel,
    row.value,
    row.colour
  ]);
  const csv = [headers, ...rows]
    .map((row) => row.map((cell) => `"${String(cell).replaceAll("\"", "\"\"")}"`).join(","))
    .join("\n");
  downloadFile("process-flow-database.csv", csv, "text/csv;charset=utf-8");
}

function exportExcel() {
  const flowRows = flowDatabaseRows().map((row) => `
    <tr>
      <td>${row.flowId}</td>
      <td>${row.fromBoxId}</td>
      <td>${row.fromLabel}</td>
      <td>${row.toBoxId}</td>
      <td>${row.toLabel}</td>
      <td>${row.value}</td>
      <td>${row.colour}</td>
    </tr>
  `).join("");
  const balanceRows = state.boxes.filter((box) => !isUncheckedBox(box)).map((box) => {
    const balance = boxBalance(box.id);
    return `
      <tr>
        <td>${box.id}</td>
        <td>${box.label}</td>
        <td>${balance.inlet}</td>
        <td>${balance.outlet}</td>
        <td>${balance.difference}</td>
        <td>${balance.balanced ? "Balanced" : "Unbalanced"}</td>
      </tr>
    `;
  }).join("");
  const workbook = `
    <html>
      <head><meta charset="utf-8"></head>
      <body>
        <h1>Flow Database</h1>
        <table border="1">
          <tr>
            <th>Flow ID</th><th>From Box ID</th><th>From Label</th><th>To Box ID</th><th>To Label</th><th>Value</th><th>Colour</th>
          </tr>
          ${flowRows}
        </table>
        <h1>Box Balance</h1>
        <table border="1">
          <tr>
            <th>Box ID</th><th>Label</th><th>Total Inlet</th><th>Total Outlet</th><th>Difference</th><th>Status</th>
          </tr>
          ${balanceRows}
        </table>
      </body>
    </html>
  `;
  downloadFile("process-flow-database.xls", workbook, "application/vnd.ms-excel;charset=utf-8");
}

function projectSnapshot() {
  return {
    boxes: state.boxes,
    flows: state.flows
  };
}

function resetSelectionState() {
  state.selectedBoxId = null;
  state.selectedFlowId = null;
  state.connectMode = false;
  state.connectSourceId = null;
  state.connectSourcePort = null;
  hideConnectorMenu();
  finishValueEdit(false);
}

function getDrafts() {
  try {
    const drafts = JSON.parse(localStorage.getItem(DRAFTS_KEY));
    return Array.isArray(drafts) ? drafts : [];
  } catch {
    return [];
  }
}

function setDrafts(drafts) {
  localStorage.setItem(DRAFTS_KEY, JSON.stringify(drafts));
}

function saveProject() {
  const now = new Date();
  const name = `Draft ${now.toLocaleString()}`;
  const drafts = getDrafts();
  drafts.unshift({
    id: uid("draft"),
    name,
    savedAt: now.toISOString(),
    project: projectSnapshot()
  });
  setDrafts(drafts);
  openDraftPanel(`Saved ${name}`);
}

function loadDraft(draftId) {
  const draft = getDrafts().find((item) => item.id === draftId);
  if (!draft) return;
  state.boxes = Array.isArray(draft.project?.boxes) ? draft.project.boxes : [];
  state.flows = Array.isArray(draft.project?.flows) ? draft.project.flows : [];
  resetSelectionState();
  closeDraftPanel();
  render();
}

function deleteDraft(draftId) {
  const drafts = getDrafts().filter((item) => item.id !== draftId);
  setDrafts(drafts);
  renderDraftList();
}

function openDraftPanel(status = "") {
  el.draftStatus.textContent = status;
  renderDraftList();
  el.draftPanel.hidden = false;
  el.draftBackdrop.hidden = false;
}

function closeDraftPanel() {
  el.draftPanel.hidden = true;
  el.draftBackdrop.hidden = true;
}

function renderDraftList() {
  const drafts = getDrafts();
  if (!drafts.length) {
    el.draftList.innerHTML = `<p class="hint">No saved drafts yet.</p>`;
    return;
  }
  el.draftList.innerHTML = drafts.map((draft) => {
    const savedAt = new Date(draft.savedAt).toLocaleString();
    const boxCount = draft.project?.boxes?.length ?? 0;
    const flowCount = draft.project?.flows?.length ?? 0;
    return `
      <article class="draft-item">
        <div>
          <h3>${escapeHtml(draft.name)}</h3>
          <p>${escapeHtml(savedAt)}</p>
          <p>${boxCount} boxes / ${flowCount} flows</p>
        </div>
        <div class="draft-actions">
          <button type="button" data-load-draft="${draft.id}">Load</button>
          <button type="button" class="danger" data-delete-draft="${draft.id}">Delete</button>
        </div>
      </article>
    `;
  }).join("");
}

function loadProjectFile(file) {
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const data = JSON.parse(reader.result);
      state.boxes = Array.isArray(data.boxes) ? data.boxes : [];
      state.flows = Array.isArray(data.flows) ? data.flows : [];
      state.selectedBoxId = null;
      state.selectedFlowId = null;
      state.connectMode = false;
      state.connectSourceId = null;
      state.connectSourcePort = null;
      hideConnectorMenu();
      render();
    } catch {
      alert("This project file could not be loaded.");
    }
  };
  reader.readAsText(file);
}

function loadAutosave() {
  try {
    const saved = JSON.parse(localStorage.getItem("process-flow-autosave"));
    if (!saved) return;
    state.boxes = Array.isArray(saved.boxes) ? saved.boxes : [];
    state.flows = Array.isArray(saved.flows) ? saved.flows : [];
  } catch {
    state.boxes = [];
    state.flows = [];
  }
}

el.addBox.addEventListener("click", addBox);
el.selectedFlowValue.addEventListener("input", updateSelectedFlow);
el.selectedFlowColor.addEventListener("change", updateSelectedFlowColor);
el.selectedFlowColor.addEventListener("input", updateSelectedFlowColor);
el.deleteFlow.addEventListener("click", deleteSelectedFlow);
el.saveProject.addEventListener("click", saveProject);
el.loadProject.addEventListener("click", openDraftPanel);
el.projectFile.addEventListener("change", () => {
  const [file] = el.projectFile.files;
  if (file) loadProjectFile(file);
  el.projectFile.value = "";
});
el.exportCsv.addEventListener("click", exportCsv);
el.exportExcel.addEventListener("click", exportExcel);
el.closeDraftPanel.addEventListener("click", closeDraftPanel);
el.draftBackdrop.addEventListener("click", closeDraftPanel);
el.draftList.addEventListener("click", (event) => {
  const loadButton = event.target.closest("[data-load-draft]");
  const deleteButton = event.target.closest("[data-delete-draft]");
  if (loadButton) loadDraft(loadButton.dataset.loadDraft);
  if (deleteButton) deleteDraft(deleteButton.dataset.deleteDraft);
});
el.clearProject.addEventListener("click", () => {
  if (!confirm("Clear the current process diagram?")) return;
  state.boxes = [];
  state.flows = [];
  state.selectedBoxId = null;
  state.selectedFlowId = null;
  state.connectMode = false;
  state.connectSourceId = null;
  state.connectSourcePort = null;
  hideConnectorMenu();
  render();
});
el.boxLayer.addEventListener("click", () => {
  state.selectedBoxId = null;
  state.connectSourceId = null;
  state.connectSourcePort = null;
  state.connectMode = false;
  hideConnectorMenu();
  render();
});
el.diagramArea.addEventListener("click", (event) => {
  if (event.target === el.diagramArea || event.target === el.connectorLayer) {
    hideConnectorMenu();
    finishValueEdit(true);
    state.connectSourceId = null;
    state.connectSourcePort = null;
    state.connectMode = false;
    render();
  }
});
el.valueEditor.addEventListener("keydown", (event) => {
  if (event.key === "Enter") finishValueEdit(true);
  if (event.key === "Escape") finishValueEdit(false);
});
el.valueEditor.addEventListener("blur", () => finishValueEdit(true));
el.connectorMenu.addEventListener("click", (event) => {
  event.stopPropagation();
  const actionButton = event.target.closest("[data-action]");
  const colorButton = event.target.closest("[data-color]");
  if (actionButton?.dataset.action === "color") {
    el.connectorMenu.querySelector(".menu-swatches").hidden = false;
    return;
  }
  if (actionButton?.dataset.action === "delete" && state.menuFlowId) {
    deleteFlow(state.menuFlowId);
    return;
  }
  if (colorButton && state.menuFlowId) {
    changeFlowColor(state.menuFlowId, colorButton.dataset.color);
  }
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    hideConnectorMenu();
    finishValueEdit(false);
    state.connectSourceId = null;
    state.connectSourcePort = null;
    state.connectMode = false;
    render();
  }
});
document.addEventListener("click", (event) => {
  if (!event.target.closest("#connectorMenu") && !event.target.closest(".flow-label")) {
    hideConnectorMenu();
  }
});
window.addEventListener("resize", render);

loadAutosave();
render();