import { test } from "node:test";
import assert from "node:assert/strict";
import {
  overlaps,
  cancellationRefund,
  returnSettlement,
  limaDate,
  DAY,
} from "../src/lib/rules";
import { hashPassword, verifyPassword } from "../src/lib/password";
import {
  bookingSchema,
  registerSchema,
  returnSchema,
} from "../src/lib/validation";
const d = (n: number) => new Date(n);
test("Los intervalos adyacentes no se superponen", () => {
  assert.equal(overlaps(d(0), d(10), d(10), d(20)), false);
  assert.equal(overlaps(d(0), d(11), d(10), d(20)), true);
  assert.equal(overlaps(d(5), d(15), d(0), d(20)), true);
});
test("Cancelación: exactamente 24 horas no genera reembolso", () => {
  assert.equal(cancellationRefund(d(DAY + 1), d(0), 20), 20);
  assert.equal(cancellationRefund(d(DAY), d(0), 20), 0);
  assert.equal(cancellationRefund(d(DAY - 1), d(0), 20), 0);
});
test("Devolución a tiempo conserva toda la garantía", () => {
  assert.deepEqual(returnSettlement(d(DAY), d(DAY), 40, 5, 0), {
    days: 0,
    penalty: 0,
    deductions: 0,
    refundable: 40,
    debt: 0,
  });
});
test("Dos días de retraso descuentan 10 soles", () => {
  assert.deepEqual(returnSettlement(d(0), d(2 * DAY), 40, 5, 0), {
    days: 2,
    penalty: 10,
    deductions: 10,
    refundable: 30,
    debt: 0,
  });
});
test("Fracción de día cuenta como día iniciado", () => {
  assert.equal(returnSettlement(d(0), d(1), 40, 5, 0).days, 1);
});
test("Daños mayores a garantía generan deuda y nunca reembolso negativo", () => {
  assert.deepEqual(returnSettlement(d(0), d(2 * DAY), 40, 5, 60), {
    days: 2,
    penalty: 10,
    deductions: 40,
    refundable: 0,
    debt: 30,
  });
});
test("Fechas locales convierten Lima a UTC y rechazan días inexistentes", () => {
  assert.equal(
    limaDate("2026-10-20T16:00").toISOString(),
    "2026-10-20T21:00:00.000Z",
  );
  assert.throws(() => limaDate("2026-02-30T16:00"));
  assert.throws(() => limaDate("ayer"));
});
test("Validación rechaza capacidad inválida y daños sin explicación", () => {
  assert.equal(
    bookingSchema.safeParse({ tableId: "x", people: 9, start: "x" }).success,
    false,
  );
  assert.equal(
    returnSchema.safeParse({ id: "x", damage: 10, description: "" }).success,
    false,
  );
});
test("Registro no permite inyectar rol administrativo", () => {
  const r = registerSchema.parse({
    name: "Cliente",
    email: "CLIENTE@example.test",
    phone: "999000000",
    password: "Password123!",
    role: "ADMINISTRADOR",
  });
  assert.equal("role" in r, false);
  assert.equal(r.email, "cliente@example.test");
});
test("Contraseña usa sal aleatoria y verifica sin almacenar el texto", async () => {
  const a = await hashPassword("MeepleDemo2026!"),
    b = await hashPassword("MeepleDemo2026!");
  assert.notEqual(a, b);
  assert.equal(await verifyPassword("MeepleDemo2026!", a), true);
  assert.equal(await verifyPassword("incorrecta", a), false);
});
