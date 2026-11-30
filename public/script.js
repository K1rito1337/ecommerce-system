
const $ = (selector) => document.querySelector(selector);

async function api(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {})
    }
  });

  if (response.status === 204) return null;

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.error || `Request failed: ${response.status}`);
  }

  return data;
}

function formData(form) {
  return Object.fromEntries(new FormData(form).entries());
}

function showMessage(message) {
  $("#message").textContent = message;
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[char]));
}

async function loadCustomers() {
  const customers = await api("/api/customers");

  $("#customers-body").innerHTML = customers.map((customer) => `
    <tr data-customer-row="${customer.id}">
      <td>${customer.id}</td>
      <td>${escapeHtml(customer.name)}</td>
      <td>${escapeHtml(customer.email)}</td>
      <td>${escapeHtml(customer.phone)}</td>
      <td>${escapeHtml(customer.city)}</td>
      <td>
        <button class="small" data-edit-customer="${customer.id}">Edit</button>
        <button class="delete" data-delete="customers" data-id="${customer.id}">Delete</button>
      </td>
    </tr>
  `).join("");

  $("#order-customer").innerHTML =
    '<option value="">Select customer</option>' +
    customers.map((customer) => `
      <option value="${customer.id}">
        ${escapeHtml(customer.name)}
      </option>
    `).join("");
}

async function loadEmployees() {
  const employees = await api("/api/employees");

  $("#employees-body").innerHTML = employees.map((employee) => `
    <tr>
      <td>${employee.id}</td>
      <td>${escapeHtml(employee.name)}</td>
      <td>${escapeHtml(employee.email)}</td>
      <td>${escapeHtml(employee.role)}</td>
      <td>
        <button class="small" data-edit-employee="${employee.id}">Edit</button>
        <button class="delete" data-delete="employees" data-id="${employee.id}">Delete</button>
      </td>
    </tr>
  `).join("");

  $("#order-employee").innerHTML =
    '<option value="">No employee assigned</option>' +
    employees.map((employee) => `
      <option value="${employee.id}">
        ${escapeHtml(employee.name)}
      </option>
    `).join("");
}

async function loadProducts() {
  const products = await api("/api/products");

  window.productCache = products;

  $("#products-body").innerHTML = products.map((product) => `
    <tr>
      <td>${product.id}</td>
      <td>${escapeHtml(product.name)}</td>
      <td>${escapeHtml(product.description)}</td>
      <td>${Number(product.price).toFixed(2)}</td>
      <td>${product.stock}</td>
      <td>
        <button class="small" data-edit-product="${product.id}">Edit</button>
        <button class="small" data-stock="${product.id}" data-current="${product.stock}">
          Update stock
        </button>
        <button class="delete" data-delete="products" data-id="${product.id}">
          Delete
        </button>
      </td>
    </tr>
  `).join("");
}

async function loadOrders() {
  const orders = await api("/api/orders");

  $("#orders-body").innerHTML = orders.map((order) => `
    <tr>
      <td>${order.id}</td>
      <td>${escapeHtml(order.customer_name)}</td>
      <td>${escapeHtml(order.employee_name || "—")}</td>
      <td>${Number(order.total).toFixed(2)}</td>
      <td>${escapeHtml(order.status)}</td>
      <td>${new Date(order.created_at).toLocaleString()}</td>
      <td>
        <button class="small" data-order="${order.id}">Details</button>
      </td>
    </tr>
  `).join("");
}

function addOrderLine() {
  const line = document.createElement("div");
  line.className = "order-line";

  const options = (window.productCache || [])
    .filter((product) => Number(product.stock) > 0)
    .map((product) => `
      <option value="${product.id}">
        ${escapeHtml(product.name)} — ${Number(product.price).toFixed(2)}
        (stock ${product.stock})
      </option>
    `)
    .join("");

  line.innerHTML = `
    <select class="line-product" required>
      <option value="">Select product</option>
      ${options}
    </select>

    <input
      class="line-quantity"
      type="number"
      min="1"
      value="1"
      required
    >

    <button type="button" class="delete remove-line">
      Remove
    </button>
  `;

  $("#order-lines").appendChild(line);
}

$("#customer-form").addEventListener("submit", async (event) => {
  event.preventDefault();

  try {
    await api("/api/customers", {
      method: "POST",
      body: JSON.stringify(formData(event.target))
    });

    event.target.reset();
    await loadCustomers();

    showMessage("Customer added.");
  } catch (error) {
    showMessage(error.message);
  }
});

$("#employee-form").addEventListener("submit", async (event) => {
  event.preventDefault();

  try {
    await api("/api/employees", {
      method: "POST",
      body: JSON.stringify(formData(event.target))
    });

    event.target.reset();
    await loadEmployees();

    showMessage("Employee added.");
  } catch (error) {
    showMessage(error.message);
  }
});

$("#product-form").addEventListener("submit", async (event) => {
  event.preventDefault();

  const data = formData(event.target);

  data.price = Number(data.price);
  data.stock = Number(data.stock);

  try {
    await api("/api/products", {
      method: "POST",
      body: JSON.stringify(data)
    });

    event.target.reset();
    await loadProducts();

    showMessage("Product added.");
  } catch (error) {
    showMessage(error.message);
  }
});

$("#add-order-line").addEventListener("click", addOrderLine);

$("#order-lines").addEventListener("click", (event) => {
  if (event.target.classList.contains("remove-line")) {
    event.target.parentElement.remove();
  }
});

$("#order-form").addEventListener("submit", async (event) => {
  event.preventDefault();

  const items = [...document.querySelectorAll(".order-line")].map((line) => ({
    product_id: Number(line.querySelector(".line-product").value),
    quantity: Number(line.querySelector(".line-quantity").value)
  }));

  const customer_id = Number($("#order-customer").value);

  const employee_id = $("#order-employee").value
    ? Number($("#order-employee").value)
    : null;

  if (
    !customer_id ||
    !items.length ||
    items.some((item) => !item.product_id || item.quantity < 1)
  ) {
    showMessage("Select a customer and at least one valid product.");
    return;
  }

  try {
    const order = await api("/api/orders", {
      method: "POST",
      body: JSON.stringify({
        customer_id,
        employee_id,
        items
      })
    });

    $("#order-lines").innerHTML = "";

    await Promise.all([
      loadProducts(),
      loadOrders()
    ]);

    addOrderLine();

    showMessage(
      `Order #${order.id} created. Total: ${Number(order.total).toFixed(2)}.`
    );
  } catch (error) {
    showMessage(error.message);
  }
});

document.body.addEventListener("click", async (event) => {
  const editCustomer = event.target.closest("[data-edit-customer]");

  if (editCustomer) {
    const id = editCustomer.dataset.editCustomer;

    try {
      const customer = await api(`/api/customers/${id}`);
      const row = document.querySelector(`[data-customer-row="${id}"]`);

      row.innerHTML = `
        <td>${customer.id}</td>
        <td>
          <input class="edit-name" value="${escapeHtml(customer.name)}">
        </td>
        <td>
          <input class="edit-email" type="email" value="${escapeHtml(customer.email)}">
        </td>
        <td>
          <input class="edit-phone" value="${escapeHtml(customer.phone)}">
        </td>
        <td>
          <input class="edit-city" value="${escapeHtml(customer.city)}">
        </td>
        <td>
          <button class="primary" data-save-customer="${id}">Save</button>
          <button class="secondary" data-cancel-customer>Cancel</button>
        </td>
      `;
    } catch (error) {
      showMessage(error.message);
    }

    return;
  }

  const saveCustomer = event.target.closest("[data-save-customer]");

  if (saveCustomer) {
    const id = saveCustomer.dataset.saveCustomer;
    const row = document.querySelector(`[data-customer-row="${id}"]`);

    const data = {
      name: row.querySelector(".edit-name").value.trim(),
      email: row.querySelector(".edit-email").value.trim(),
      phone: row.querySelector(".edit-phone").value.trim(),
      city: row.querySelector(".edit-city").value.trim()
    };

    try {
      await api(`/api/customers/${id}`, {
        method: "PUT",
        body: JSON.stringify(data)
      });

      await loadCustomers();
      showMessage("Customer information updated.");
    } catch (error) {
      showMessage(error.message);
    }

    return;
  }

  if (event.target.closest("[data-cancel-customer]")) {
    await loadCustomers();
    showMessage("Editing cancelled.");
    return;
  }

  const editEmployee = event.target.closest("[data-edit-employee]");

  if (editEmployee) {
    const id = editEmployee.dataset.editEmployee;

    try {
      const employee = await api(`/api/employees/${id}`);

      const name = prompt("Employee name:", employee.name);
      if (name === null) return;

      const email = prompt("Employee email:", employee.email);
      if (email === null) return;

      const role = prompt("Employee role:", employee.role);
      if (role === null) return;

      await api(`/api/employees/${id}`, {
        method: "PUT",
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          role: role.trim()
        })
      });

      await loadEmployees();
      showMessage("Employee information updated.");
    } catch (error) {
      showMessage(error.message);
    }

    return;
  }

  const editProduct = event.target.closest("[data-edit-product]");

  if (editProduct) {
    const id = editProduct.dataset.editProduct;

    try {
      const product = await api(`/api/products/${id}`);

      const name = prompt("Product name:", product.name);
      if (name === null) return;

      const description = prompt(
        "Product description:",
        product.description || ""
      );
      if (description === null) return;

      const priceText = prompt("Product price:", product.price);
      if (priceText === null) return;

      const stockText = prompt("Stock quantity:", product.stock);
      if (stockText === null) return;

      const price = Number(priceText);
      const stock = Number(stockText);

      if (
        !name.trim() ||
        !Number.isFinite(price) ||
        price < 0 ||
        !Number.isInteger(stock) ||
        stock < 0
      ) {
        showMessage("Enter a valid name, price and stock quantity.");
        return;
      }

      await api(`/api/products/${id}`, {
        method: "PUT",
        body: JSON.stringify({
          name: name.trim(),
          description,
          price,
          stock
        })
      });

      await loadProducts();
      showMessage("Product information updated.");
    } catch (error) {
      showMessage(error.message);
    }

    return;
  }

  const deleteButton = event.target.closest("[data-delete]");

  if (deleteButton) {
    if (!confirm("Delete this record?")) return;

    try {
      await api(
        `/api/${deleteButton.dataset.delete}/${deleteButton.dataset.id}`,
        { method: "DELETE" }
      );

      const reload = {
        customers: loadCustomers,
        employees: loadEmployees,
        products: loadProducts
      };

      await reload[deleteButton.dataset.delete]();
      showMessage("Record deleted.");
    } catch (error) {
      showMessage(error.message);
    }

    return;
  }

  const updateStock = event.target.closest("[data-stock]");

  if (updateStock) {
    const value = prompt(
      "Enter new stock quantity:",
      updateStock.dataset.current
    );

    if (value === null) return;

    if (!/^\d+$/.test(value)) {
      showMessage("Stock must be a whole number (0 or more).");
      return;
    }

    try {
      await api(`/api/products/${updateStock.dataset.stock}/stock`, {
        method: "PATCH",
        body: JSON.stringify({
          stock: Number(value)
        })
      });

      await loadProducts();
      showMessage("Inventory updated.");
    } catch (error) {
      showMessage(error.message);
    }

    return;
  }

  const orderButton = event.target.closest("[data-order]");

  if (orderButton) {
    try {
      const order = await api(`/api/orders/${orderButton.dataset.order}`);

      $("#order-details").hidden = false;
      $("#order-details").textContent = JSON.stringify(order, null, 2);
    } catch (error) {
      showMessage(error.message);
    }
  }
});

(async function start() {
  try {
    await api("/api/health");

    $("#api-status").textContent = "API online · PostgreSQL connected";

    await Promise.all([
      loadCustomers(),
      loadEmployees(),
      loadProducts(),
      loadOrders()
    ]);

    addOrderLine();
  } catch (error) {
    $("#api-status").textContent = "API / database unavailable";
    showMessage(error.message);
  }
})();
