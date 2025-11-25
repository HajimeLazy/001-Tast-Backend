const jwt = require("jsonwebtoken");

const verifyToken = (req, res, next) => {
  // 1. อ่าน token จาก header ชื่อ Authorization: Bearer <token>
  const authHeader = req.headers["authorization"];
  const token = authHeader && authHeader.split(" ")[1]; // ตัดคำว่า "Bearer " ออกเอาแค่รหัส

  // ถ้าไม่มี token ส่งมา -> ส่ง 401 Unauthorized (ตามโจทย์)
  if (!token) {
    return res.status(401).json({ message: "Access Denied: No Token Provided" });
  }

  try {
    // 2. ตรวจสอบ token ด้วย jwt.verify() (ตามโจทย์)
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.user = decoded; // เก็บข้อมูล user ไว้ใช้ต่อ
    
    // 3. หากผ่านให้ไปยัง API ถัดไป (ตามโจทย์)
    next(); 
  } catch (err) {
    // 4. หากไม่ผ่านส่ง 401 Unauthorized (ตามโจทย์)
    return res.status(401).json({ message: "Invalid Token" });
  }
};

module.exports = verifyToken;