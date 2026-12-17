const staffState = {
  firstName: "",
  csrfToken: "",
  orders: [],
  customers: [],
  toastTimer: null
};

function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
}
function cash(value) {
  return "GH₵" + Number(value || 0).toFixed(2);
}
async function request(url, options = {}) {
  const headers = { ...(options.body ? { "Content-Type": "application/json" } : {}), ...options.headers };
  if (options.method && options.method !== "GET") headers["X-CSRF-Token"] = staffState.csrfToken;
  const response = await fetch(url, { ...options, headers, credentials: "same-origin" });
  if (response.status === 204) return null;
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status === 401) showLogin();
    throw new Error(data.error || "The request could not be completed.");
  }
  return data;
}
function notify(message) {
  const element = document.getElementById("staff-toast");
  element.textContent = message;
  element.classList.add("show");
  clearTimeout(staffState.toastTimer);
  staffState.toastTimer = setTimeout(() => element.classList.remove("show"), 2600);
}
function showLogin() {
  document.getElementById("login-screen").classList.remove("hidden");
  document.getElementById("staff-app").classList.add("hidden");
  staffState.csrfToken = "";
  staffState.firstName = "";
}
function showApp(session) {
  staffState.firstName = session.staff.firstName;
  staffState.csrfToken = session.csrfToken;
  document.getElementById("staff-name").textContent = staffState.firstName + ".";
  document.getElementById("login-screen").classList.add("hidden");
  document.getElementById("staff-app").classList.remove("hidden");
  document.getElementById("profit-date").value = "";
  loadOrders();
  loadCustomers();
  loadProfit();
}
function dateLabel(value) {
  if (!value) return "Time to confirm";
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? value : parsed.toLocaleString([], { dateStyle: "medium", timeStyle: "short" });
}
function statusStyle(status) {
  if (["Paid", "Ready", "Completed"].includes(status)) return "good";
  if (["Cancelled", "Failed"].includes(status)) return "bad";
  return "";
}
function selectedPanel(panelId) {
  document.querySelectorAll(".staff-panel").forEach(panel => panel.classList.toggle("hidden", panel.id !== panelId));
  document.querySelectorAll(".staff-tab").forEach(tab => tab.classList.toggle("active", tab.dataset.panel === panelId));
  if (panelId === "orders-panel") loadOrders();
  if (panelId === "preorders-panel") loadOrders();
  if (panelId === "customers-panel") loadCustomers();
  if (panelId === "profit-panel") loadProfit();
}
function orderCard(order, staffList = false) {
  const canceled = order.status === "Cancelled";
  const linked = order.parentOrderCode ? ` · Extra items for ${esc(order.parentOrderCode)}` : "";
  const schedule = `${esc(order.scheduledDate || "")} · ${esc(order.deliverySlot || "")}${order.preorder ? " · PRE-ORDER" : ""}`;
  const location = order.location ? `
    <a class="staff-location" href="${esc(order.location.mapUrl)}" target="_blank" rel="noopener noreferrer">⌖ Open live location</a>
    <span class="staff-order-sub">Updated ${dateLabel(order.location.updatedAt)}</span>` : "";
  return `<article class="staff-order ${canceled ? "cancelled" : ""}">
    <div class="staff-order-head"><div><h3>${esc(order.id)} · ${esc(order.customerName)}</h3>
      <div class="staff-order-sub">${esc(order.customerPhone)} · ${esc(order.customerNumber)} · ${dateLabel(order.createdAt)}</div>
      <div class="staff-order-sub">${esc(order.fulfillment)} · ${schedule}${linked}</div>
      ${order.fulfillment === "Delivery" ? `<div class="staff-order-sub">Drop-off: ${esc(order.deliveryAddress || "Address not provided")}</div>${location}` : ""}
    </div><span class="status-pill ${statusStyle(order.status)}">${esc(order.status)}</span></div>
    <div class="staff-order-body"><p class="staff-order-items">${order.items.map(item => `${item.quantity} × ${esc(item.name)}`).join(" · ")}</p>
      <div class="staff-order-info"><b>${cash(order.total)}</b><span class="status-pill ${statusStyle(order.paymentStatus)}">${esc(order.paymentStatus)} · ${esc(order.paymentMethod)}</span>
      ${order.employeeName ? `<span class="staff-order-sub">Last handled by ${esc(order.employeeName)}</span>` : ""}</div>
      ${order.cancellationNote ? `<p class="staff-cancel-note">${esc(order.cancellationNote)}</p>` : ""}
      ${staffList ? `<div class="staff-order-controls">
        <button class="small-button" data-payment="${esc(order.id)}">${order.paymentStatus === "Paid" ? "✓ Payment checked" : "Verify / record payment"}</button>
        <label class="sr-only" for="status-${esc(order.id)}">Change status for ${esc(order.id)}</label>
        <select id="status-${esc(order.id)}" data-status="${esc(order.id)}" ${canceled ? "disabled" : ""}>
          ${["Received", "Preparing", "Ready", "Completed", "Cancelled"].map(status => `<option ${status === order.status ? "selected" : ""}>${status}</option>`).join("")}
        </select>
        <button class="small-button" data-print="${esc(order.id)}">Print receipt</button>
      </div>` : ""}
    </div>
  </article>`;
}
function renderOrders() {
  const active = staffState.orders.filter(order => !["Completed", "Cancelled"].includes(order.status));
  const awaiting = staffState.orders.filter(order => order.paymentStatus !== "Paid" && order.status !== "Cancelled");
  const canceled = staffState.orders.filter(order => order.status === "Cancelled");
  document.getElementById("active-order-count").textContent = active.length;
  document.getElementById("staff-stats").innerHTML = `
    <div class="staff-stat"><span>OPEN TICKETS</span><b>${active.length}</b></div>
    <div class="staff-stat"><span>PAYMENT TO CHECK</span><b>${awaiting.length}</b></div>
    <div class="staff-stat"><span>CANCELLED TODAY / RECENT</span><b>${canceled.length}</b></div>`;
  const filter = document.getElementById("order-filter").value;
  const shown = filter === "all" ? staffState.orders : filter === "cancelled" ? canceled : active;
  const list = document.getElementById("staff-order-list");
  list.innerHTML = shown.length ? shown.map(order => orderCard(order, true)).join("")
    : `<div class="empty-staff">No ${filter === "cancelled" ? "cancelled" : "open"} orders right now.</div>`;
  const future = staffState.orders.filter(order => order.preorder);
  document.getElementById("preorder-list").innerHTML = future.length
    ? future.map(order => orderCard(order, true)).join("")
    : `<div class="empty-staff">No pre-orders on the calendar yet.</div>`;
  list.querySelectorAll("[data-payment]").forEach(button => button.addEventListener("click", () => verifyPayment(button.dataset.payment)));
  document.getElementById("preorder-list").querySelectorAll("[data-payment]").forEach(button => button.addEventListener("click", () => verifyPayment(button.dataset.payment)));
  document.querySelectorAll("[data-status]").forEach(select => select.addEventListener("change", () => changeStatus(select.dataset.status, select.value)));
  document.querySelectorAll("[data-print]").forEach(button => button.addEventListener("click", () => printReceipt(button.dataset.print)));
}
async function loadOrders() {
  try {
    const data = await request("/api/staff/orders");
    staffState.orders = data.orders || [];
    renderOrders();
  } catch (error) {
    if (!error.message.includes("Sign in") && !error.message.includes("session")) notify(error.message);
  }
}
async function verifyPayment(orderCode) {
  try {
    await request(`/api/staff/orders/${encodeURIComponent(orderCode)}/payment`, { method: "POST", body: "{}" });
    notify(`Payment checked for ${orderCode}.`);
    await loadOrders();
  } catch (error) {
    notify(error.message);
  }
}
async function changeStatus(orderCode, status) {
  let note = "";
  if (status === "Cancelled") {
    note = window.prompt("Add a short cancellation note for the customer and staff record:", "Cancelled by shop") || "";
    if (!note) {
      await loadOrders();
      return;
    }
  }
  try {
    await request(`/api/staff/orders/${encodeURIComponent(orderCode)}`, {
      method: "PATCH",
      body: JSON.stringify({ status, note })
    });
    notify(`${orderCode} marked ${status.toLowerCase()}.`);
    await loadOrders();
  } catch (error) {
    notify(error.message);
    await loadOrders();
  }
}
function printReceipt(orderCode) {
  const order = staffState.orders.find(item => item.id === orderCode);
  if (!order) return;
  const rows = order.items.map(item => `<div class="receipt-line"><span>${item.quantity} × ${esc(item.name)}</span><span>${cash(item.price * item.quantity)}</span></div>`).join("");
  document.getElementById("print-receipt").innerHTML = `
    <div class="receipt">
      <header class="receipt-brand"><h1>ABEKA JOINTS</h1><p>Accra · after dark</p><p>GOOD FOOD, NO FUSS</p></header>
      <div class="receipt-line"><span>Order</span><b>${esc(order.id)}</b></div>
      <div class="receipt-line"><span>Customer</span><span>${esc(order.customerName)}</span></div>
      <div class="receipt-line"><span>Customer number</span><span>${esc(order.customerNumber)}</span></div>
      <div class="receipt-line"><span>Phone</span><span>${esc(order.customerPhone)}</span></div>
      <div class="receipt-line"><span>Staff</span><b>${esc(staffState.firstName)}</b></div>
      <div class="receipt-line"><span>${esc(order.fulfillment)} / ${esc(order.scheduledDate || "")}</span><span>${esc(order.deliverySlot || "")}</span></div>
      <div class="receipt-items">${rows}</div>
      <div class="receipt-line receipt-total"><span>TOTAL</span><span>${cash(order.total)}</span></div>
      <div class="receipt-line"><span>Payment</span><span>${esc(order.paymentMethod)} · ${esc(order.paymentStatus)}</span></div>
      <div class="receipt-line"><span>Status</span><span>${esc(order.status)}</span></div>
      <p class="receipt-thanks">Thanks for making us part of your night.</p>
    </div>`;
  window.print();
}
function renderCustomers() {
  const query = document.getElementById("customer-search").value.trim().toLowerCase();
  const customers = staffState.customers.filter(customer =>
    [customer.first_name, customer.phone, customer.customer_number, customer.email].some(value => String(value || "").toLowerCase().includes(query))
  );
  document.getElementById("customer-table-body").innerHTML = customers.map(customer => `
    <tr><td>${esc(customer.first_name)}</td><td>${esc(customer.phone)}</td><td class="customer-code">${esc(customer.customer_number)}</td>
    <td>${customer.kept_orders} active orders / ${customer.order_count} total</td><td>${dateLabel(customer.last_order_at)}</td></tr>
  `).join("");
  document.getElementById("customer-empty").classList.toggle("hidden", staffState.customers.length > 0);
}
async function loadCustomers() {
  try {
    const data = await request("/api/staff/customers");
    staffState.customers = data.customers || [];
    renderCustomers();
  } catch (error) {
    if (!error.message.includes("Sign in") && !error.message.includes("session")) notify(error.message);
  }
}
function addCostRow(name = "", amount = "") {
  const row = document.createElement("div");
  row.className = "cost-row";
  row.innerHTML = `<input aria-label="Cost name" placeholder="e.g. ingredients" maxlength="100" value="${esc(name)}">
    <input aria-label="Cost amount in Ghana cedis" type="number" min="0" step="0.01" placeholder="GH₵ amount" value="${esc(amount)}">
    <button class="remove-cost" type="button" aria-label="Remove cost">×</button>`;
  row.querySelector(".remove-cost").addEventListener("click", () => row.remove());
  document.getElementById("cost-rows").append(row);
}
function drawProfit(report) {
  document.getElementById("profit-date").value = report.date;
  document.getElementById("profit-summary").innerHTML = `
    <div class="profit-card"><span>PAID SALES</span><b>${cash(report.revenue)}</b></div>
    <div class="profit-card"><span>ENTERED COSTS</span><b>${cash(report.costTotal)}</b></div>
    <div class="profit-card profit"><span>ESTIMATED PROFIT</span><b>${cash(report.profit)}</b></div>
    <div class="profit-card"><span>CLOSE-OUT</span><b>${report.closed ? "Saved" : "Open"}</b><span>${report.closed ? `by ${esc(report.closedBy)} · ${dateLabel(report.closedAt)}` : "Not saved yet"}</span></div>`;
  document.getElementById("cost-rows").replaceChildren();
  if (report.costs.length) report.costs.forEach(item => addCostRow(item.name, item.amount));
  else addCostRow();
}
async function loadProfit() {
  try {
    const date = document.getElementById("profit-date").value;
    const report = await request(`/api/staff/profit${date ? `?date=${encodeURIComponent(date)}` : ""}`);
    drawProfit(report);
  } catch (error) {
    if (!error.message.includes("Sign in") && !error.message.includes("session")) notify(error.message);
  }
}

document.getElementById("login-form").addEventListener("submit", async event => {
  event.preventDefault();
  const data = new FormData(event.currentTarget);
  const errorBox = document.getElementById("login-error");
  errorBox.textContent = "";
  try {
    const session = await request("/api/staff/login", {
      method: "POST",
      body: JSON.stringify({ firstName: data.get("firstName"), password: data.get("password") })
    });
    event.currentTarget.reset();
    showApp(session);
  } catch (error) {
    errorBox.textContent = error.message;
  }
});
document.getElementById("signout-button").addEventListener("click", async () => {
  try {
    await request("/api/staff/logout", { method: "POST", body: "{}" });
  } finally {
    showLogin();
  }
});
document.querySelectorAll(".staff-tab").forEach(tab => tab.addEventListener("click", () => selectedPanel(tab.dataset.panel)));
document.getElementById("refresh-orders").addEventListener("click", loadOrders);
document.getElementById("order-filter").addEventListener("change", renderOrders);
document.getElementById("customer-search").addEventListener("input", renderCustomers);
document.getElementById("refresh-profit").addEventListener("click", loadProfit);
document.getElementById("add-cost-row").addEventListener("click", () => addCostRow());
document.getElementById("cost-form").addEventListener("submit", async event => {
  event.preventDefault();
  const costs = [...document.querySelectorAll(".cost-row")].map(row => {
    const inputs = row.querySelectorAll("input");
    return { name: inputs[0].value.trim(), amount: inputs[1].value };
  }).filter(item => item.name || item.amount !== "");
  try {
    const date = document.getElementById("profit-date").value;
    if (!date) return notify("Choose the business date first.");
    const report = await request(`/api/staff/profit/${encodeURIComponent(date)}`, {
      method: "PUT",
      body: JSON.stringify({ costs })
    });
    drawProfit(report);
    notify("Daily close-out saved.");
  } catch (error) {
    notify(error.message);
  }
});

request("/api/staff/session").then(showApp).catch(() => showLogin());
setInterval(() => {
  if (!document.getElementById("staff-app").classList.contains("hidden")) loadOrders();
}, 12000);
