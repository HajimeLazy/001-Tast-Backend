require("dotenv").config();
const express = require("express");
const mysql = require("mysql2/promise");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const cors = require("cors");
const verifyToken = require("./middleware/auth"); // เรียกใช้ Middleware

const app = express();
app.use(express.json());
app.use(cors());

// เชื่อมต่อ Database
const db = mysql.createPool({
  host: process.env.DB_HOST,
  port: process.env.DB_PORT,
  user: process.env.DB_USER,
  password: process.env.DB_PASS,
  database: process.env.DB_NAME,
});

// Test Connection
app.get("/ping", async (req, res) => {
  res.send("Server is running...");
});

// ==========================================
// 2.1 ระบบ Register (POST /auth/register)
// ==========================================
app.post("/auth/register", async (req, res) => {
  const { username, password, fullname, address, phone, email } = req.body;

  try {
    // Hash รหัสผ่าน
    const hashedPassword = await bcrypt.hash(password, 10);

    // บันทึกลง tbl_customers
    const [result] = await db.query(
      "INSERT INTO tbl_customers (username, password, fullname, address, phone, email) VALUES (?, ?, ?, ?, ?, ?)",
      [username, hashedPassword, fullname, address, phone, email]
    );

    res.status(201).json({ message: "User registered successfully", userId: result.insertId });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Registration failed" });
  }
});

// ==========================================
// 2.2 ระบบ Login (POST /auth/login)
// ==========================================
app.post("/auth/login", async (req, res) => {
  const { username, password } = req.body;

  try {
    // 1. ตรวจสอบ username
    const [users] = await db.query("SELECT * FROM tbl_customers WHERE username = ?", [username]);
    if (users.length === 0) {
      return res.status(400).json({ error: "User not found" });
    }

    const user = users[0];

    // 2. ตรวจสอบ password
    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(400).json({ error: "Invalid password" });
    }

    // 3. สร้าง JWT Token (อายุ 1 ชั่วโมง)
    const token = jwt.sign(
      { customer_id: user.customer_id, fullname: user.fullname }, // Payload
      process.env.JWT_SECRET,
      { expiresIn: "1h" }
    );

    res.json({ token: token });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Login failed" });
  }
});

// ==========================================
// 2.4 API: แสดงข้อมูลลูกค้าทั้งหมด (GET /customers)
// ต้องใช้ Token
// ==========================================
app.get("/customers", verifyToken, async (req, res) => {
  try {
    const [rows] = await db.query("SELECT customer_id, username, fullname, address, phone, email FROM tbl_customers");
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch customers" });
  }
});

// ==========================================
// 2.5 API: แสดงเมนูอาหารพร้อมข้อมูลร้าน (GET /menus)
// Join ตาราง tbl_menus และ tbl_restaurants
// ==========================================
app.get("/menus", async (req, res) => {
  try {
    const sql = `
      SELECT m.menu_id, m.menu_name, m.price, m.category, r.shop_name, r.address 
      FROM tbl_menus m
      JOIN tbl_restaurants r ON m.restaurant_id = r.restaurant_id
    `;
    const [rows] = await db.query(sql);
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to fetch menus" });
  }
});

// ==========================================
// 2.6 API: เพิ่มคำสั่งซื้อ (POST /orders)
// ==========================================
app.post("/orders", verifyToken, async (req, res) => {
  const { restaurant_id, menu_id, quantity } = req.body;
  const customer_id = req.user.customer_id; // ดึง id จาก token

  try {
    // 1. ดึงราคาเมนู (เพื่อคำนวณ total_price)
    const [menuRows] = await db.query("SELECT price FROM tbl_menus WHERE menu_id = ?", [menu_id]);
    
    if (menuRows.length === 0) {
      return res.status(404).json({ error: "Menu not found" });
    }
    
    const price = parseFloat(menuRows[0].price);
    const total_price = price * quantity;

    // 2. บันทึกลง tbl_orders
    const [result] = await db.query(
      "INSERT INTO tbl_orders (customer_id, restaurant_id, menu_id, quantity, total_price) VALUES (?, ?, ?, ?, ?)",
      [customer_id, restaurant_id, menu_id, quantity, total_price]
    );

    res.json({
      message: "Order placed successfully",
      order_id: result.insertId,
      restaurant_id,
      menu_id,
      quantity,
      total_price
    });

  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Order failed" });
  }
});

// ==========================================
// 2.7 API: รายงานยอดสั่งซื้อ (GET /orders/summary)
// ==========================================
app.get("/orders/summary", verifyToken, async (req, res) => {
  const customer_id = req.user.customer_id; // กรองเฉพาะ user ที่ login อยู่

  try {
    // Join 3 ตารางเพื่อความครบถ้วน (ตามโจทย์) แต่จริงๆ ใช้แค่ orders join customers ก็ได้ยอดรวม
    const sql = `
      SELECT c.fullname AS customer_name, SUM(o.total_price) AS total_amount
      FROM tbl_orders o
      JOIN tbl_customers c ON o.customer_id = c.customer_id
      JOIN tbl_menus m ON o.menu_id = m.menu_id
      WHERE o.customer_id = ?
      GROUP BY c.fullname
    `;

    const [rows] = await db.query(sql, [customer_id]);

    if (rows.length > 0) {
      res.json(rows[0]); // ส่งกลับ object เดียวตามตัวอย่างโจทย์
    } else {
      res.json({ customer_name: req.user.fullname, total_amount: 0 });
    }

  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to get summary" });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});

module.exports = app;