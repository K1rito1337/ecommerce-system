require("dotenv").config();
const express = require("express");
const path = require("path");
const cors = require("cors");
const pool = require("./config/db");

const app = express();
const PORT = Number(process.env.PORT || 3000);

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

const isText = (v) => typeof v === "string" && v.trim().length > 0;
const isEmail = (v) => typeof v === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
const isId = (v) => Number.isInteger(Number(v)) && Number(v) > 0;
const isMoney = (v) => Number.isFinite(Number(v)) && Number(v) >= 0;
const isPositiveInt = (v) => Number.isInteger(Number(v)) && Number(v) > 0;
const sendDbError = (res, error) => {
  if (error.code === "23505") return res.status(409).json({ error: "A record with this unique value already exists." });
  if (error.code === "23503") return res.status(400).json({ error: "Related record does not exist or is still referenced." });
  if (error.code === "23514" || error.code === "22P02") return res.status(400).json({ error: "Invalid field value." });
  console.error(error);
  return res.status(500).json({ error: "Internal server error." });
};

app.get("/api/health", async (req, res) => {
  try {
    await pool.query("SELECT 1");
    res.json({ status: "ok", database: "connected" });
  } catch (error) { sendDbError(res, error); }
});

// CUSTOMERS: list, view, create, replace, partial update, delete
app.get("/api/customers", async (req, res) => {
  try { const { rows } = await pool.query("SELECT * FROM customers ORDER BY id"); res.json(rows); }
  catch (e) { sendDbError(res, e); }
});
app.get("/api/customers/:id", async (req, res) => {
  if (!isId(req.params.id)) return res.status(400).json({ error: "Invalid customer ID." });
  try {
    const { rows } = await pool.query("SELECT * FROM customers WHERE id=$1", [req.params.id]);
    if (!rows[0]) return res.status(404).json({ error: "Customer not found." });
    res.json(rows[0]);
  } catch (e) { sendDbError(res, e); }
});
app.post("/api/customers", async (req, res) => {
  const { name, email, phone = null, city = null } = req.body || {};
  if (!isText(name) || !isEmail(email)) return res.status(400).json({ error: "Valid name and email are required." });
  try {
    const { rows } = await pool.query(
      "INSERT INTO customers(name,email,phone,city) VALUES($1,$2,$3,$4) RETURNING *",
      [name.trim(), email.trim().toLowerCase(), phone || null, city || null]);
    res.status(201).json(rows[0]);
  } catch (e) { sendDbError(res, e); }
});
app.put("/api/customers/:id", async (req, res) => {
  const { name, email, phone = null, city = null } = req.body || {};
  if (!isId(req.params.id)) return res.status(400).json({ error: "Invalid customer ID." });
  if (!isText(name) || !isEmail(email)) return res.status(400).json({ error: "Valid name and email are required." });
  try {
    const { rows } = await pool.query(
      "UPDATE customers SET name=$1,email=$2,phone=$3,city=$4 WHERE id=$5 RETURNING *",
      [name.trim(), email.trim().toLowerCase(), phone || null, city || null, req.params.id]);
    if (!rows[0]) return res.status(404).json({ error: "Customer not found." });
    res.json(rows[0]);
  } catch (e) { sendDbError(res, e); }
});
app.patch("/api/customers/:id", async (req, res) => {
  if (!isId(req.params.id)) return res.status(400).json({ error: "Invalid customer ID." });
  const allowed = ["name", "email", "phone", "city"];
  const entries = Object.entries(req.body || {}).filter(([k]) => allowed.includes(k));
  if (!entries.length) return res.status(400).json({ error: "Provide at least one editable field." });
  for (const [key, value] of entries) {
    if (key === "name" && !isText(value)) return res.status(400).json({ error: "Name cannot be empty." });
    if (key === "email" && !isEmail(value)) return res.status(400).json({ error: "A valid email is required." });
  }
  try {
    const sets = entries.map(([k], i) => `${k}=$${i+1}`).join(",");
    const vals = entries.map(([k,v]) => k === "email" ? String(v).trim().toLowerCase() : v);
    vals.push(req.params.id);
    const { rows } = await pool.query(`UPDATE customers SET ${sets} WHERE id=$${vals.length} RETURNING *`, vals);
    if (!rows[0]) return res.status(404).json({ error: "Customer not found." });
    res.json(rows[0]);
  } catch (e) { sendDbError(res, e); }
});
app.delete("/api/customers/:id", async (req, res) => {
  if (!isId(req.params.id)) return res.status(400).json({ error: "Invalid customer ID." });
  try {
    const result = await pool.query("DELETE FROM customers WHERE id=$1", [req.params.id]);
    if (!result.rowCount) return res.status(404).json({ error: "Customer not found." });
    res.status(204).end();
  } catch (e) { sendDbError(res, e); }
});

// EMPLOYEES: manage employees and roles
app.get("/api/employees", async (req, res) => {
  try { const { rows } = await pool.query("SELECT * FROM employees ORDER BY id"); res.json(rows); }
  catch (e) { sendDbError(res, e); }
});
app.get("/api/employees/:id", async (req, res) => {
  if (!isId(req.params.id)) return res.status(400).json({ error: "Invalid employee ID." });
  try {
    const { rows } = await pool.query("SELECT * FROM employees WHERE id=$1", [req.params.id]);
    if (!rows[0]) return res.status(404).json({ error: "Employee not found." });
    res.json(rows[0]);
  } catch (e) { sendDbError(res, e); }
});
app.post("/api/employees", async (req, res) => {
  const { name, email, role } = req.body || {};
  if (!isText(name) || !isEmail(email) || !isText(role)) return res.status(400).json({ error: "Name, valid email and role are required." });
  try {
    const { rows } = await pool.query("INSERT INTO employees(name,email,role) VALUES($1,$2,$3) RETURNING *",
      [name.trim(), email.trim().toLowerCase(), role.trim()]);
    res.status(201).json(rows[0]);
  } catch (e) { sendDbError(res, e); }
});
app.put("/api/employees/:id", async (req, res) => {
  const { name, email, role } = req.body || {};
  if (!isId(req.params.id)) return res.status(400).json({ error: "Invalid employee ID." });
  if (!isText(name) || !isEmail(email) || !isText(role)) return res.status(400).json({ error: "Name, valid email and role are required." });
  try {
    const { rows } = await pool.query("UPDATE employees SET name=$1,email=$2,role=$3 WHERE id=$4 RETURNING *",
      [name.trim(), email.trim().toLowerCase(), role.trim(), req.params.id]);
    if (!rows[0]) return res.status(404).json({ error: "Employee not found." });
    res.json(rows[0]);
  } catch (e) { sendDbError(res, e); }
});
app.patch("/api/employees/:id", async (req, res) => {
  if (!isId(req.params.id)) return res.status(400).json({ error: "Invalid employee ID." });
  const entries = Object.entries(req.body || {}).filter(([k]) => ["name","email","role"].includes(k));
  if (!entries.length) return res.status(400).json({ error: "Provide name, email or role." });
  for (const [k,v] of entries) if ((k === "email" && !isEmail(v)) || (k !== "email" && !isText(v))) return res.status(400).json({ error: `Invalid ${k}.` });
  try {
    const vals = entries.map(([k,v]) => k === "email" ? String(v).trim().toLowerCase() : v);
    const sets = entries.map(([k],i) => `${k}=$${i+1}`).join(",");
    vals.push(req.params.id);
    const { rows } = await pool.query(`UPDATE employees SET ${sets} WHERE id=$${vals.length} RETURNING *`, vals);
    if (!rows[0]) return res.status(404).json({ error: "Employee not found." });
    res.json(rows[0]);
  } catch (e) { sendDbError(res, e); }
});
app.delete("/api/employees/:id", async (req, res) => {
  if (!isId(req.params.id)) return res.status(400).json({ error: "Invalid employee ID." });
  try {
    const result = await pool.query("DELETE FROM employees WHERE id=$1", [req.params.id]);
    if (!result.rowCount) return res.status(404).json({ error: "Employee not found." });
    res.status(204).end();
  } catch (e) { sendDbError(res, e); }
});

// PRODUCTS: create, view/list, update details or inventory, delete
app.get("/api/products", async (req, res) => {
  try { const { rows } = await pool.query("SELECT * FROM products ORDER BY id"); res.json(rows); }
  catch (e) { sendDbError(res, e); }
});
app.get("/api/products/:id", async (req, res) => {
  if (!isId(req.params.id)) return res.status(400).json({ error: "Invalid product ID." });
  try {
    const { rows } = await pool.query("SELECT * FROM products WHERE id=$1", [req.params.id]);
    if (!rows[0]) return res.status(404).json({ error: "Product not found." });
    res.json(rows[0]);
  } catch (e) { sendDbError(res, e); }
});
app.post("/api/products", async (req, res) => {
  const { name, description = null, price, stock = 0 } = req.body || {};
  if (!isText(name) || !isMoney(price) || !Number.isInteger(Number(stock)) || Number(stock) < 0)
    return res.status(400).json({ error: "Name, non-negative price and non-negative integer stock are required." });
  try {
    const { rows } = await pool.query("INSERT INTO products(name,description,price,stock) VALUES($1,$2,$3,$4) RETURNING *",
      [name.trim(), description, Number(price), Number(stock)]);
    res.status(201).json(rows[0]);
  } catch (e) { sendDbError(res, e); }
});
app.put("/api/products/:id", async (req, res) => {
  const { name, description = null, price, stock } = req.body || {};
  if (!isId(req.params.id)) return res.status(400).json({ error: "Invalid product ID." });
  if (!isText(name) || !isMoney(price) || !Number.isInteger(Number(stock)) || Number(stock) < 0)
    return res.status(400).json({ error: "Name, non-negative price and non-negative integer stock are required." });
  try {
    const { rows } = await pool.query("UPDATE products SET name=$1,description=$2,price=$3,stock=$4 WHERE id=$5 RETURNING *",
      [name.trim(), description, Number(price), Number(stock), req.params.id]);
    if (!rows[0]) return res.status(404).json({ error: "Product not found." });
    res.json(rows[0]);
  } catch (e) { sendDbError(res, e); }
});
app.patch("/api/products/:id/stock", async (req, res) => {
  const { stock } = req.body || {};
  if (!isId(req.params.id)) return res.status(400).json({ error: "Invalid product ID." });
  if (!Number.isInteger(Number(stock)) || Number(stock) < 0) return res.status(400).json({ error: "Stock must be a non-negative integer." });
  try {
    const { rows } = await pool.query("UPDATE products SET stock=$1 WHERE id=$2 RETURNING *", [Number(stock), req.params.id]);
    if (!rows[0]) return res.status(404).json({ error: "Product not found." });
    res.json(rows[0]);
  } catch (e) { sendDbError(res, e); }
});
app.delete("/api/products/:id", async (req, res) => {
  if (!isId(req.params.id)) return res.status(400).json({ error: "Invalid product ID." });
  try {
    const result = await pool.query("DELETE FROM products WHERE id=$1", [req.params.id]);
    if (!result.rowCount) return res.status(404).json({ error: "Product not found." });
    res.status(204).end();
  } catch (e) { sendDbError(res, e); }
});

// ORDERS: order items are supplied as [{product_id, quantity}]. Price is read from DB.
app.get("/api/orders", async (req, res) => {
  try {
    const { rows } = await pool.query(`
      SELECT o.*, c.name AS customer_name, e.name AS employee_name
      FROM orders o JOIN customers c ON c.id=o.customer_id
      LEFT JOIN employees e ON e.id=o.employee_id ORDER BY o.id DESC`);
    res.json(rows);
  } catch (e) { sendDbError(res, e); }
});
app.get("/api/orders/:id", async (req, res) => {
  if (!isId(req.params.id)) return res.status(400).json({ error: "Invalid order ID." });
  try {
    const orderResult = await pool.query(`
      SELECT o.*, c.name AS customer_name, c.email AS customer_email, e.name AS employee_name
      FROM orders o JOIN customers c ON c.id=o.customer_id
      LEFT JOIN employees e ON e.id=o.employee_id WHERE o.id=$1`, [req.params.id]);
    if (!orderResult.rows[0]) return res.status(404).json({ error: "Order not found." });
    const items = await pool.query(`
      SELECT oi.product_id, p.name AS product_name, oi.quantity, oi.price,
             (oi.quantity * oi.price)::numeric(12,2) AS line_total
      FROM order_items oi JOIN products p ON p.id=oi.product_id WHERE oi.order_id=$1 ORDER BY oi.id`, [req.params.id]);
    res.json({ ...orderResult.rows[0], items: items.rows });
  } catch (e) { sendDbError(res, e); }
});
app.post("/api/orders", async (req, res) => {
  const { customer_id, employee_id = null, items } = req.body || {};
  if (!isId(customer_id) || (employee_id !== null && !isId(employee_id)) ||
      !Array.isArray(items) || items.length === 0 ||
      items.some(i => !isId(i.product_id) || !isPositiveInt(i.quantity))) {
    return res.status(400).json({ error: "Provide customer_id and a non-empty items array with valid product_id and positive quantity." });
  }
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const customer = await client.query("SELECT id FROM customers WHERE id=$1", [customer_id]);
    if (!customer.rows[0]) { await client.query("ROLLBACK"); return res.status(400).json({ error: "Customer does not exist." }); }
    if (employee_id !== null) {
      const employee = await client.query("SELECT id FROM employees WHERE id=$1", [employee_id]);
      if (!employee.rows[0]) { await client.query("ROLLBACK"); return res.status(400).json({ error: "Employee does not exist." }); }
    }
    const order = await client.query("INSERT INTO orders(customer_id,employee_id,total) VALUES($1,$2,0) RETURNING *", [customer_id, employee_id]);
    let total = 0;
    for (const item of items) {
      const productResult = await client.query("SELECT id,name,price,stock FROM products WHERE id=$1 FOR UPDATE", [item.product_id]);
      const product = productResult.rows[0];
      if (!product) { const err = new Error(`Product ${item.product_id} does not exist.`); err.status = 400; throw err; }
      if (product.stock < Number(item.quantity)) { const err = new Error(`Not enough stock for ${product.name}. Available: ${product.stock}.`); err.status = 409; throw err; }
      const price = Number(product.price);
      total += price * Number(item.quantity);
      await client.query("INSERT INTO order_items(order_id,product_id,quantity,price) VALUES($1,$2,$3,$4)",
        [order.rows[0].id, product.id, Number(item.quantity), price]);
      await client.query("UPDATE products SET stock=stock-$1 WHERE id=$2", [Number(item.quantity), product.id]);
    }
    const updated = await client.query("UPDATE orders SET total=$1 WHERE id=$2 RETURNING *", [total.toFixed(2), order.rows[0].id]);
    await client.query("COMMIT");
    res.status(201).json({ ...updated.rows[0], items });
  } catch (e) {
    await client.query("ROLLBACK");
    if (e.status) return res.status(e.status).json({ error: e.message });
    sendDbError(res, e);
  } finally { client.release(); }
});

app.use("/api", (req, res) => res.status(404).json({ error: "API route not found." }));
app.use((err, req, res, next) => {
  if (err.type === "entity.parse.failed") return res.status(400).json({ error: "Invalid JSON body." });
  console.error(err);
  res.status(500).json({ error: "Internal server error." });
});

if (require.main === module) {
  (async () => {
    try {
      await pool.query("SELECT 1");
      console.log("PostgreSQL connection established.");
      app.listen(PORT, () => console.log(`E-Commerce API running at http://localhost:${PORT}`));
    } catch (error) {
      console.error("Cannot connect to PostgreSQL:", error.message);
      process.exit(1);
    }
  })();
}
module.exports = app;
