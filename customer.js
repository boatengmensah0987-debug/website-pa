const state = {
  menu: [],
  category: "All",
  cart: [],
  orders: [],
  slots: null,
  selectedLocation: null,
  locationWatch: null,
  addOnTarget: null,
  customerToken: getCustomerToken(),
  toastTimer: null
};

function getCustomerToken() {
  const key = "abeka_customer_session_v1";
  let token = localStorage.getItem(key);
  if (!token) {
    token = crypto.randomUUID();
    localStorage.setItem(key, token);
  }
  return token;
}

async function api(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: {
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...(options.customerToken ? { "X-Customer-Token": state.customerToken } : {}),
      ...options.headers
    }
  });
  if (response.status === 204) return null;
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "That didn't work. Please try again.");
  return data;
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
}
function money(value) {
  return "GH₵" + Number(value || 0).toFixed(2);
}
function toast(message) {
  const element = document.getElementById("toast");
  element.textContent = message;
  element.classList.add("show");
  clearTimeout(state.toastTimer);
  state.toastTimer = setTimeout(() => element.classList.remove("show"), 2800);
}
function navigate(pageId) {
  document.querySelectorAll(".customer-page").forEach(page => page.classList.toggle("hidden", page.id !== pageId));
  document.querySelectorAll(".nav-tab").forEach(tab => tab.classList.toggle("active", tab.dataset.page === pageId));
  document.querySelector(".site-nav").classList.remove("open");
  document.getElementById("mobile-menu-button").setAttribute("aria-expanded", "false");
  if (pageId === "my-orders-page") refreshOrders();
  if (pageId === "checkout-page") {
    renderCheckoutItems();
    refreshDateAndSlots();
  }
  window.scrollTo({ top: 0, behavior: "smooth" });
}
function categories() {
  return ["All", ...new Set(state.menu.map(item => item.category))];
}
function renderCategories() {
  document.getElementById("category-tabs").innerHTML = categories().map(category => `
    <button class="category-button ${category === state.category ? "active" : ""}" data-category="${escapeHtml(category)}">${escapeHtml(category)}</button>
  `).join("");
  document.querySelectorAll(".category-button").forEach(button => button.addEventListener("click", () => {
    state.category = button.dataset.category;
    renderCategories();
    renderMenu();
  }));
}
function renderMenu() {
  const visible = state.category === "All" ? state.menu : state.menu.filter(item => item.category === state.category);
  document.getElementById("menu-grid").innerHTML = visible.map((item, index) => `
    <article class="food-card">
      <div class="food-art" data-tone="${["", "green", "peach", "yellow"][index % 4]}" aria-hidden="true"><span>${escapeHtml(item.emoji)}</span></div>
      <div class="food-info">
        <div class="food-category">${escapeHtml(item.category)}</div>
        <div class="food-name">${escapeHtml(item.name)}</div>
        <div class="food-desc">${escapeHtml(item.description)}</div>
        <div class="food-bottom"><span class="food-price">${money(item.price)}</span>
          <button class="add-food" data-add="${escapeHtml(item.id)}">＋ Add</button></div>
      </div>
    </article>
  `).join("");
  document.querySelectorAll("[data-add]").forEach(button => button.addEventListener("click", () => addToCart(button.dataset.add)));
}
function addToCart(id) {
  const product = state.menu.find(item => item.id === id);
  if (!product) return;
  const existing = state.cart.find(item => item.id === id);
  if (existing) existing.quantity = Math.min(20, existing.quantity + 1);
  else state.cart.push({ id, quantity: 1 });
  renderCart();
  toast(`${product.name} added to your bag.`);
}
function changeCart(id, amount) {
  const item = state.cart.find(row => row.id === id);
  if (!item) return;
  item.quantity += amount;
  if (item.quantity <= 0) state.cart = state.cart.filter(row => row.id !== id);
  renderCart();
}
function cartRows() {
  return state.cart.map(row => {
    const product = state.menu.find(item => item.id === row.id);
    return product ? { ...product, quantity: row.quantity } : null;
  }).filter(Boolean);
}
function cartTotal() {
  return cartRows().reduce((sum, item) => sum + item.price * item.quantity, 0);
}
function renderCart() {
  const items = cartRows();
  const quantity = items.reduce((sum, item) => sum + item.quantity, 0);
  document.getElementById("basket-count").textContent = quantity;
  document.getElementById("bottom-bag-count").textContent = quantity;
  document.getElementById("cart-total").textContent = money(cartTotal());
  document.getElementById("bottom-bag-total").textContent = money(cartTotal());
  document.getElementById("cart-empty").classList.toggle("hidden", Boolean(items.length));
  document.getElementById("checkout-button").disabled = !items.length;
  document.getElementById("mobile-checkout").disabled = !items.length;
  document.getElementById("cart-items").innerHTML = items.map(item => `
    <div class="cart-line">
      <span class="cart-line-name">${escapeHtml(item.name)}</span><span class="cart-line-price">${money(item.price * item.quantity)}</span>
      <div class="cart-line-actions"><span>${money(item.price)} each</span>
        <span class="quantity-control"><button aria-label="Remove one ${escapeHtml(item.name)}" data-quantity="${escapeHtml(item.id)}" data-change="-1">−</button>
          <b>${item.quantity}</b><button aria-label="Add one ${escapeHtml(item.name)}" data-quantity="${escapeHtml(item.id)}" data-change="1">+</button></span>
      </div>
    </div>`).join("");
  document.querySelectorAll("[data-quantity]").forEach(button => button.addEventListener("click", () => changeCart(button.dataset.quantity, Number(button.dataset.change))));
  renderCheckoutItems();
}
function renderCheckoutItems() {
  const items = cartRows();
  document.getElementById("checkout-items").innerHTML = items.length ? items.map(item => `
    <div class="checkout-line"><span>${item.quantity} × ${escapeHtml(item.name)}</span><b>${money(item.price * item.quantity)}</b></div>
  `).join("") : `<div class="checkout-line"><span>Your bag is empty.</span><b>—</b></div>`;
  document.getElementById("checkout-total").textContent = money(cartTotal());
  document.getElementById("place-order").disabled = !items.length;
}
function setFulfillment(value) {
  document.querySelector(`input[name="fulfillment"][value="${value}"]`).checked = true;
  updateFulfillmentFields();
}
function setScheduleType(value) {
  document.querySelector(`input[name="scheduleType"][value="${value}"]`).checked = true;
  refreshDateAndSlots();
}
async function refreshDateAndSlots() {
  const scheduledDate = document.getElementById("scheduled-date");
  const scheduleType = document.querySelector('input[name="scheduleType"]:checked')?.value || "Tonight";
  if (!state.slots) return;
  if (scheduleType === "Tonight") {
    scheduledDate.min = state.slots.businessDate;
    scheduledDate.value = state.slots.businessDate;
    scheduledDate.readOnly = true;
  } else {
    scheduledDate.readOnly = false;
    scheduledDate.min = state.slots.preorderDate;
    if (!scheduledDate.value || scheduledDate.value <= state.slots.businessDate) {
      scheduledDate.value = state.slots.preorderDate;
    }
  }
  let slots = state.slots.available;
  const date = scheduledDate.value || state.slots.businessDate;
  if (date !== state.slots.businessDate) {
    try {
      const selectedDate = await api(`/api/slots?date=${encodeURIComponent(date)}`);
      slots = selectedDate.available || [];
    } catch (error) {
      document.getElementById("checkout-error").textContent = error.message;
      return;
    }
  }
  const select = document.getElementById("delivery-slot");
  select.innerHTML = slots.length
    ? slots.map(slot => `<option value="${escapeHtml(slot.value)}">${escapeHtml(slot.label)}</option>`).join("")
    : `<option value="">No times available</option>`;
  if (!slots.length && scheduleType === "Tonight") {
    document.querySelector('input[name="scheduleType"][value="Pre-order"]').checked = true;
    scheduledDate.readOnly = false;
    scheduledDate.min = state.slots.preorderDate;
    scheduledDate.value = state.slots.preorderDate;
    document.getElementById("checkout-error").textContent = "Tonight's last delivery window has passed. Choose a pre-order date instead.";
    return refreshDateAndSlots();
  }
  document.getElementById("checkout-error").textContent = "";
}
function updateFulfillmentFields() {
  const isDelivery = document.querySelector('input[name="fulfillment"]:checked')?.value === "Delivery";
  document.getElementById("delivery-fields").classList.toggle("hidden", !isDelivery);
  document.getElementById("delivery-address").required = isDelivery;
  document.getElementById("share-location").disabled = !isDelivery;
}
async function loadSlots() {
  state.slots = await api("/api/slots");
  const options = state.slots.available;
  document.getElementById("service-slots").innerHTML = options.length
    ? options.map(slot => `<span class="slot-chip">${escapeHtml(slot.label)}</span>`).join("")
    : `<span class="slot-chip unavailable">Tonight's delivery is closed</span>`;
  document.getElementById("preorder-clock").textContent = options.length
    ? `Tonight's times are live · ${options.length} window${options.length === 1 ? "" : "s"} still available.`
    : "Tonight's last window has closed. Choose a future date for a pre-order.";
  await refreshDateAndSlots();
}
async function refreshSlotsForDate(date) {
  if (date === state.slots.businessDate) return state.slots.available;
  const result = await api(`/api/slots?date=${encodeURIComponent(date)}`);
  return result.available || [];
}
function displayDate(value) {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString([], { dateStyle: "medium", timeStyle: "short" });
}
function orderStatusClass(value) {
  if (["Ready", "Completed", "Paid"].includes(value)) return "good";
  if (["Cancelled", "Failed"].includes(value)) return "bad";
  return "";
}
function renderCustomerOrders() {
  const orders = state.orders;
  document.getElementById("order-count").textContent = orders.length;
  const customerCard = document.getElementById("customer-number-card");
  if (orders.length) {
    customerCard.classList.remove("hidden");
    document.getElementById("customer-number").textContent = orders[0].customerNumber;
  } else {
    customerCard.classList.add("hidden");
  }
  const container = document.getElementById("customer-orders");
  if (!orders.length) {
    container.innerHTML = `<div class="empty-orders">Your order list will show up here after your first order.</div>`;
    return;
  }
  container.innerHTML = orders.map(order => {
    const items = order.items.map(item => `${item.quantity} × ${escapeHtml(item.name)}`).join(" · ");
    const slot = order.deliverySlot ? ` · ${escapeHtml(order.deliverySlot)}` : "";
    const when = order.scheduledDate ? `${escapeHtml(order.scheduledDate)}${slot}` : "Time to confirm";
    const addAllowed = !["Completed", "Cancelled"].includes(order.status);
    const cancelAllowed = !["Completed", "Cancelled"].includes(order.status);
    const isMomoPending = order.paymentMethod === "Mobile Money" && order.paymentStatus !== "Paid";
    const locationText = order.fulfillment === "Delivery" && !["Completed", "Cancelled"].includes(order.status)
      ? `<span class="location-live">${order.location?.updatedAt ? "Live location shared with the rider." : "Location is shared while delivery is active; keep this page open."}</span>` : "";
    return `<article class="customer-order">
      <div class="customer-order-head"><div><strong>${escapeHtml(order.id)}</strong><div class="customer-order-meta">${displayDate(order.createdAt)} · ${escapeHtml(order.fulfillment)} · ${when}${order.preorder ? " · Pre-order" : ""}</div></div>
        <span class="status-pill ${orderStatusClass(order.status)}">${escapeHtml(order.status)}</span></div>
      <div class="customer-order-body"><p class="customer-order-items">${items}</p>
        <div class="customer-order-bottom"><div><b>${money(order.total)}</b> &nbsp;<span class="status-pill ${orderStatusClass(order.paymentStatus)}">${escapeHtml(order.paymentStatus)} · ${escapeHtml(order.paymentMethod)}</span></div>
          <div class="customer-order-actions">
            ${isMomoPending ? `<button class="small-button" data-pay="${escapeHtml(order.id)}">Continue payment</button>` : ""}
            ${addAllowed ? `<button class="small-button" data-addon="${escapeHtml(order.id)}">＋ Add items</button>` : ""}
            ${cancelAllowed ? `<button class="small-button" data-cancel="${escapeHtml(order.id)}">Cancel order</button>` : ""}
          </div>
        </div>${order.cancellationNote ? `<span class="location-live">${escapeHtml(order.cancellationNote)}</span>` : ""}${locationText}
      </div>
    </article>`;
  }).join("");
  document.querySelectorAll("[data-pay]").forEach(button => button.addEventListener("click", () => resumePayment(button.dataset.pay)));
  document.querySelectorAll("[data-addon]").forEach(button => button.addEventListener("click", () => startAddOn(button.dataset.addon)));
  document.querySelectorAll("[data-cancel]").forEach(button => button.addEventListener("click", () => cancelOrder(button.dataset.cancel)));
}
async function refreshOrders() {
  try {
    const data = await api("/api/customer/orders", { customerToken: true });
    state.orders = data.orders || [];
    renderCustomerOrders();
    resumeLiveLocation();
  } catch (error) {
    toast(error.message);
  }
}
async function shareLocation() {
  const status = document.getElementById("location-status");
  if (!navigator.geolocation) {
    status.textContent = "This browser does not support location sharing.";
    return;
  }
  status.textContent = "Asking your browser for location permission…";
  navigator.geolocation.getCurrentPosition(position => {
    state.selectedLocation = { latitude: position.coords.latitude, longitude: position.coords.longitude };
    localStorage.setItem("abeka_location_consent_v1", "yes");
    status.textContent = "Location shared. We'll update the rider while your delivery is active.";
    toast("Live location sharing is ready for delivery.");
  }, error => {
    status.textContent = error.code === 1
      ? "Location permission was declined. Allow location to place a delivery order."
      : "Couldn't get your location. Check your signal and try again.";
  }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 });
}
function startLiveLocation(orderCode) {
  if (!navigator.geolocation || localStorage.getItem("abeka_location_consent_v1") !== "yes") return;
  if (state.locationWatch !== null) navigator.geolocation.clearWatch(state.locationWatch);
  let lastSent = 0;
  state.locationWatch = navigator.geolocation.watchPosition(async position => {
    const now = Date.now();
    if (now - lastSent < 10000) return;
    lastSent = now;
    try {
      await api(`/api/orders/${encodeURIComponent(orderCode)}/location`, {
        method: "POST",
        customerToken: true,
        body: JSON.stringify({ latitude: position.coords.latitude, longitude: position.coords.longitude })
      });
    } catch (error) {
      if (error.message.includes("closed")) {
        navigator.geolocation.clearWatch(state.locationWatch);
        state.locationWatch = null;
        localStorage.removeItem("abeka_active_delivery_v1");
      }
    }
  }, () => {
    const status = document.getElementById("location-status");
    if (status) status.textContent = "Live updates paused by your browser. The rider still has your last shared location.";
  }, { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 });
  localStorage.setItem("abeka_active_delivery_v1", orderCode);
}
function resumeLiveLocation() {
  const orderCode = localStorage.getItem("abeka_active_delivery_v1");
  const order = state.orders.find(item => item.id === orderCode);
  if (order && order.fulfillment === "Delivery" && !["Completed", "Cancelled"].includes(order.status)) startLiveLocation(orderCode);
  else if (orderCode) localStorage.removeItem("abeka_active_delivery_v1");
}
async function resumePayment(orderCode) {
  try {
    const data = await api(`/api/orders/${encodeURIComponent(orderCode)}/pay`, { method: "POST", customerToken: true });
    window.location.assign(data.authorizationUrl);
  } catch (error) {
    toast(error.message);
  }
}
function startAddOn(orderCode) {
  const order = state.orders.find(item => item.id === orderCode);
  if (!order) return;
  state.addOnTarget = order;
  state.cart = [];
  document.querySelector(`input[name="fulfillment"][value="${order.fulfillment}"]`).checked = true;
  document.querySelector(`input[name="scheduleType"][value="${order.preorder ? "Pre-order" : "Tonight"}"]`).checked = true;
  document.querySelector('input[name="paymentMethod"][value="Cash"]').checked = order.paymentMethod === "Cash";
  document.querySelector('input[name="paymentMethod"][value="Mobile Money"]').checked = order.paymentMethod === "Mobile Money";
  const form = document.getElementById("checkout-form");
  form.elements.customerName.value = order.customerName;
  form.elements.phone.value = order.customerPhone;
  form.elements.email.value = order.customerEmail;
  form.elements.address.value = order.deliveryAddress || "";
  document.getElementById("scheduled-date").value = order.scheduledDate;
  updateFulfillmentFields();
  state.selectedLocation = order.location ? { latitude: order.location.latitude, longitude: order.location.longitude } : null;
  document.getElementById("location-status").textContent = state.selectedLocation ? "Using your shared delivery location." : "Share your location for this delivery.";
  renderCart();
  navigate("menu-page");
  toast(`Choose any extras for ${order.id}; they'll be linked as a separate ticket.`);
}
async function cancelOrder(orderCode) {
  if (!window.confirm(`Cancel ${orderCode}? The shop will see the cancellation. If it has been paid, contact the shop about a refund.`)) return;
  try {
    await api(`/api/orders/${encodeURIComponent(orderCode)}/cancel`, {
      method: "POST",
      customerToken: true,
      body: JSON.stringify({})
    });
    toast(`${orderCode} cancelled. The shop has been notified.`);
    await refreshOrders();
  } catch (error) {
    toast(error.message);
  }
}
function updateDeliverySlotPreview() {
  const selectedDate = document.getElementById("scheduled-date").value;
  if (selectedDate) refreshSlotsForDate(selectedDate).then(slots => {
    const select = document.getElementById("delivery-slot");
    const previous = select.value;
    select.innerHTML = slots.length
      ? slots.map(slot => `<option value="${escapeHtml(slot.value)}">${escapeHtml(slot.label)}</option>`).join("")
      : `<option value="">No times available</option>`;
    if (slots.some(slot => slot.value === previous)) select.value = previous;
  }).catch(error => {
    document.getElementById("checkout-error").textContent = error.message;
  });
}

document.querySelectorAll("[data-page]").forEach(button => button.addEventListener("click", () => {
  if (button.dataset.service) setFulfillment(button.dataset.service);
  if (button.dataset.page === "checkout-page" && button.dataset.service) {
    const option = state.slots && state.slots.available.length ? "Tonight" : "Pre-order";
    setScheduleType(option);
  }
  if (button.dataset.page === "checkout-page" && !button.dataset.service && button.closest("#preorder-page")) setScheduleType("Pre-order");
  navigate(button.dataset.page);
}));
document.querySelectorAll("[data-scroll]").forEach(button => button.addEventListener("click", () => {
  document.getElementById(button.dataset.scroll).scrollIntoView({ behavior: "smooth" });
}));
document.getElementById("mobile-menu-button").addEventListener("click", event => {
  const nav = document.querySelector(".site-nav");
  nav.classList.toggle("open");
  event.currentTarget.setAttribute("aria-expanded", nav.classList.contains("open") ? "true" : "false");
});
document.getElementById("checkout-button").addEventListener("click", () => navigate("checkout-page"));
document.getElementById("mobile-checkout").addEventListener("click", () => navigate("checkout-page"));
document.querySelectorAll('input[name="fulfillment"]').forEach(input => input.addEventListener("change", updateFulfillmentFields));
document.querySelectorAll('input[name="scheduleType"]').forEach(input => input.addEventListener("change", refreshDateAndSlots));
document.getElementById("scheduled-date").addEventListener("change", updateDeliverySlotPreview);
document.getElementById("share-location").addEventListener("click", shareLocation);
document.getElementById("checkout-form").addEventListener("submit", async event => {
  event.preventDefault();
  const errorBox = document.getElementById("checkout-error");
  errorBox.textContent = "";
  const form = event.currentTarget;
  const data = new FormData(form);
  const fulfillment = data.get("fulfillment");
  if (!state.cart.length) return;
  if (fulfillment === "Delivery") {
    if (!String(data.get("address") || "").trim()) {
      errorBox.textContent = "Add your address and a useful landmark for the rider.";
      return;
    }
    if (!state.selectedLocation) {
      errorBox.textContent = "Share your live location before placing a delivery order.";
      return;
    }
  }
  const totalButton = document.getElementById("place-order");
  totalButton.disabled = true;
  totalButton.textContent = "Sending your order…";
  const payload = {
    customerName: data.get("customerName"),
    phone: data.get("phone"),
    email: data.get("email"),
    fulfillment,
    paymentMethod: data.get("paymentMethod"),
    scheduledDate: data.get("scheduledDate"),
    deliverySlot: data.get("deliverySlot"),
    preorder: data.get("scheduleType") === "Pre-order",
    address: data.get("address"),
    latitude: state.selectedLocation?.latitude,
    longitude: state.selectedLocation?.longitude,
    customerToken: state.customerToken,
    items: state.cart.map(item => ({ id: item.id, quantity: item.quantity }))
  };
  try {
    const endpoint = state.addOnTarget
      ? `/api/orders/${encodeURIComponent(state.addOnTarget.id)}/add-ons`
      : "/api/orders";
    const result = await api(endpoint, { method: "POST", body: JSON.stringify(payload) });
    state.cart = [];
    state.selectedLocation = null;
    if (payload.fulfillment === "Delivery") startLiveLocation(result.order.id);
    form.reset();
    state.addOnTarget = null;
    renderCart();
    if (result.checkoutUrl) {
      window.location.assign(result.checkoutUrl);
      return;
    }
    await refreshOrders();
    navigate("my-orders-page");
    toast(`Order ${result.order.id} is in. Your regular number is ${result.customerNumber}.`);
  } catch (error) {
    errorBox.textContent = error.message;
    totalButton.disabled = false;
    totalButton.innerHTML = 'Place my order <span>→</span>';
    if (error.message.includes("saved")) {
      await refreshOrders();
      navigate("my-orders-page");
    }
  }
});

async function initialize() {
  try {
    const result = await api("/api/menu");
    state.menu = result.items;
    renderCategories();
    renderMenu();
    renderCart();
    await loadSlots();
    const params = new URLSearchParams(location.search);
    if (params.has("payment")) {
      const stateLabel = params.get("payment");
      toast(stateLabel === "success" ? "Payment confirmed. Your order is on its way to the kitchen." : "Payment is still being checked. Refresh your order page in a moment.");
      history.replaceState(null, "", "/");
      navigate("my-orders-page");
    }
    await refreshOrders();
  } catch (error) {
    document.getElementById("menu-grid").innerHTML = `<div class="loading-card">We couldn't reach the shop right now. Refresh the page to try again.</div>`;
    toast(error.message);
  }
}
initialize();
window.addEventListener("focus", refreshOrders);
setInterval(() => {
  if (!document.getElementById("my-orders-page").classList.contains("hidden")) refreshOrders();
  loadSlots().catch(error => console.error("Could not refresh delivery times:", error.message));
}, 30000);
