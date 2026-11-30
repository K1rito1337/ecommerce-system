require("dotenv").config();
const fs = require("fs");
const path = require("path");
const pool = require("../config/db");

(async () => {
  try {
    const sql = fs.readFileSync(path.join(__dirname, "../sql/schema.sql"), "utf8");
    await pool.query(sql);
    console.log("Database schema is ready.");
  } catch (error) {
    console.error("Database initialization failed:", error.message);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
})();
