const request = require("supertest");
const app = require("../index"); 

describe("Food Delivery API Test", () => {
  let token = "";

  const testUser = {
    username: "foodUser_" + Date.now(),
    password: "123",
    fullname: "Food Tester",
    address: "Chiang Mai",
    phone: "0888888888",
    email: "test@food.com",
  };

  test("POST /auth/register - Register", async () => {
    const res = await request(app).post("/auth/register").send(testUser);

    expect([200, 201]).toContain(res.statusCode);
  });

  test("POST /auth/login - Get Token", async () => {
    const res = await request(app).post("/auth/login").send({
      username: testUser.username,
      password: testUser.password,
    });
    expect(res.statusCode).toBe(200);
    expect(res.body).toHaveProperty("token");
    token = res.body.token; // เก็บ Token ไว้ใช้ข้อต่อไป
  });

  test("GET /menus - List Menus", async () => {
    const res = await request(app).get("/menus");
    expect(res.statusCode).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
  });

  test("POST /orders - Place Order", async () => {
    const res = await request(app)
      .post("/orders")
      .set("Authorization", "Bearer " + token) // ใส่ Token ตรงนี้
      .send({
        restaurant_id: 1,
        menu_id: 1,
        quantity: 2,
      });
    expect(res.statusCode).toBe(200);
    expect(res.body).toHaveProperty("total_price");
  });

  test("GET /orders/summary - Check Total", async () => {
    const res = await request(app)
      .get("/orders/summary")
      .set("Authorization", "Bearer " + token);
    expect(res.statusCode).toBe(200);
    expect(res.body).toHaveProperty("total_amount");
  });
});
