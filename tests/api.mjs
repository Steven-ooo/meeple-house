import assert from "node:assert/strict";
const origin = process.env.APP_URL || "http://localhost:3000";
let cookie = "";
async function request(path, body, method = "POST", originOverride = origin) {
  const response = await fetch(origin + "/api/" + path, {
    method,
    headers: {
      "Content-Type": "application/json",
      Origin: originOverride,
      ...(cookie ? { Cookie: cookie } : {}),
    },
    ...(method === "GET" ? {} : { body: JSON.stringify(body) }),
  });
  const data = await response.json();
  if (response.headers.get("set-cookie"))
    cookie = response.headers.get("set-cookie").split(";")[0];
  return { response, data };
}
let r = await request("snapshot", null, "GET");
assert.equal(r.response.status, 200);
assert.equal(r.data.user, null);
assert.ok(r.data.games.length >= 12);
assert.equal(r.data.bookings.length, 0);
assert.equal(JSON.stringify(r.data).includes("passwordHash"), false);
console.log("PASS catálogo público sin datos personales");
r = await request("admin/games", { name: "No autorizado" });
assert.equal(r.response.status, 401);
console.log("PASS API rechaza operación anónima");
r = await request("auth/login", {
  email: "admin@meeple.test",
  password: "incorrecta",
});
assert.equal(r.response.status, 401);
r = await request("auth/register", {
  name: "Registro API",
  email: `api-${Date.now()}@meeple.test`,
  password: "ApiPassword2026!",
  phone: "999000000",
  role: "ADMINISTRADOR",
});
assert.equal(r.response.status, 200);
assert.ok(cookie.startsWith("mh_session="));
r = await request("snapshot", null, "GET");
assert.equal(r.data.user.role, "CLIENTE");
console.log("PASS registro persistente, sesión y rol seguro");
r = await request("admin/games", {});
assert.equal(r.response.status, 403);
r = await request(
  "profile",
  { name: "Intruso", phone: "999000000" },
  "POST",
  "http://evil.test",
);
assert.equal(r.response.status, 403);
console.log("PASS autorización y origen");
const date = new Date(Date.now() + 12 * 86400000);
const start = new Date(date.getTime() - 5 * 3600000).toISOString().slice(0, 16);
r = await request(
  `availability?start=${encodeURIComponent(start)}&people=4`,
  null,
  "GET",
);
assert.equal(r.response.status, 200);
const table = r.data.find((t) => t.available);
assert.ok(table);
r = await request("bookings", {
  tableId: table.id,
  start,
  people: 4,
  gameId: "game-3",
});
assert.equal(r.response.status, 200);
const bookingId = r.data.result.id;
r = await request("snapshot", null, "GET");
assert.ok(r.data.bookings.some((b) => b.id === bookingId));
console.log("PASS formulario API crea y consulta reserva");
await request("auth/logout", {});
r = await request("auth/login", {
  email: "recepcion@meeple.test",
  password: "MeepleDemo2026!",
});
assert.equal(r.response.status, 200);
r = await request("snapshot", null, "GET");
assert.ok(r.data.bookings.some((b) => b.id === bookingId));
const payment = r.data.payments.find(
  (p) => p.bookingId === bookingId && p.kind === "ADELANTO",
);
assert.ok(payment);
r = await request("payments/validate", { id: payment.id, method: "YAPE" });
assert.equal(r.response.status, 200);
r = await request("snapshot", null, "GET");
assert.equal(
  r.data.bookings.find((b) => b.id === bookingId).state,
  "CONFIRMADA",
);
console.log("PASS recepción ve y confirma reserva del cliente");
await request("auth/logout", {});
r = await request("snapshot", null, "GET");
assert.equal(r.data.user, null);
console.log("PASS cierre revoca sesión");
