import { test, after } from "node:test";
import assert from "node:assert/strict";
import { db } from "../src/lib/db";
import * as S from "../src/lib/services";
import { snapshot } from "../src/lib/data";
import { hashPassword } from "../src/lib/password";
const local = (d: Date) =>
  new Date(d.getTime() - 5 * 3600000).toISOString().slice(0, 16);
const future = () => local(new Date(Date.now() + 7 * 86400000));
after(() => db.$disconnect());
test("Flujos completos contra PostgreSQL", async (t) => {
  const stamp = Date.now().toString();
  const admin = await db.user.findUniqueOrThrow({
      where: { email: "admin@meeple.test" },
    }),
    staff = await db.user.findUniqueOrThrow({
      where: { email: "recepcion@meeple.test" },
    });
  const client = await db.user.create({
    data: {
      email: `test-${stamp}@meeple.test`,
      name: "Cliente prueba",
      passwordHash: await hashPassword("TestPassword2026!"),
      phone: "999000000",
    },
  });
  const other = await db.user.create({
    data: {
      email: `other-${stamp}@meeple.test`,
      name: "Otro cliente",
      passwordHash: "not-a-login",
    },
  });
  const table = await db.table.create({
    data: { code: `TEST-${stamp}`, capacity: 4 },
  });
  const game = await db.game.create({
    data: {
      name: "Juego prueba",
      description: "Juego de prueba aislado",
      category: "Pruebas",
      minPlayers: 2,
      maxPlayers: 4,
      minutes: 30,
      difficulty: "Fácil",
      copies: {
        create: [{ code: `TEST-${stamp}-1` }, { code: `TEST-${stamp}-2` }],
      },
    },
  });
  let bookingId = "";
  await t.test(
    "Reserva persiste y es visible por recepción y cliente",
    async () => {
      const b = await S.createBooking(client, {
        tableId: table.id,
        start: future(),
        people: 4,
        gameId: game.id,
      });
      bookingId = b.id;
      assert.equal(Number(b.total), 40);
      assert.equal(Number(b.deposit), 20);
      assert.equal(
        (await snapshot(staff)).bookings.some((x) => x.id === b.id),
        true,
      );
      assert.equal(
        (await snapshot(other)).bookings.some((x) => x.id === b.id),
        false,
      );
      assert.equal(
        (await db.booking.findUniqueOrThrow({ where: { id: b.id } })).code,
        b.code,
      );
    },
  );
  await t.test("Bloquea superposición y mesa insuficiente", async () => {
    await assert.rejects(
      S.createBooking(other, { tableId: table.id, start: future(), people: 4 }),
      /reservada/,
    );
    await assert.rejects(
      S.createBooking(other, { tableId: table.id, start: future(), people: 8 }),
      /capacidad/,
    );
  });
  await t.test(
    "Cliente no valida pagos ni cancela reservas ajenas",
    async () => {
      const p = await db.payment.findFirstOrThrow({
        where: { bookingId, kind: "ADELANTO" },
      });
      await assert.rejects(
        S.validatePayment(client, { id: p.id, method: "YAPE" }),
        /personal/,
      );
      await assert.rejects(S.cancelBooking(other, bookingId), /acceso/);
    },
  );
  await t.test(
    "Pago cambia estado y cancelación libera mesa y genera reembolso",
    async () => {
      const p = await db.payment.findFirstOrThrow({
        where: { bookingId, kind: "ADELANTO" },
      });
      await S.validatePayment(staff, { id: p.id, method: "YAPE" });
      assert.equal(
        (await db.booking.findUniqueOrThrow({ where: { id: bookingId } }))
          .state,
        "CONFIRMADA",
      );
      await assert.rejects(
        S.validatePayment(staff, { id: p.id, method: "YAPE" }),
        /procesado/,
      );
      await S.cancelBooking(client, bookingId);
      assert.equal(
        (await db.payment.findUniqueOrThrow({ where: { id: p.id } })).state,
        "REEMBOLSO_PENDIENTE",
      );
      await S.refundPayment(client, {
        id: p.id,
        destination: "Yape • 999 999 999",
      });
      await S.refundPayment(staff, { id: p.id, reference: "TEST-123" }, true);
      assert.equal(
        (await db.payment.findUniqueOrThrow({ where: { id: p.id } })).state,
        "REEMBOLSADO",
      );
    },
  );
  await t.test(
    "Dos solicitudes concurrentes solo asignan una misma mesa",
    async () => {
      const results = await Promise.allSettled([
        S.createBooking(client, {
          tableId: table.id,
          start: future(),
          people: 2,
          gameId: game.id,
        }),
        S.createBooking(other, {
          tableId: table.id,
          start: future(),
          people: 2,
        }),
      ]);
      assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
      for (const r of results)
        if (r.status === "fulfilled") await S.cancelBooking(staff, r.value.id);
    },
  );
  await t.test("Llegada y cierre liberan la copia física", async () => {
    const b = await S.createBooking(client, {
      tableId: table.id,
      start: future(),
      people: 2,
      gameId: game.id,
    });
    const payments = await db.payment.findMany({ where: { bookingId: b.id } });
    for (const p of payments.sort((a, b) => a.kind.localeCompare(b.kind)))
      await S.validatePayment(staff, { id: p.id, method: "EFECTIVO" });
    const start = new Date(Date.now() - 60000),
      end = new Date(Date.now() + 3600000);
    await db.booking.update({ where: { id: b.id }, data: { start, end } });
    await db.hold.updateMany({
      where: { bookingId: b.id },
      data: { start, end },
    });
    await S.checkIn(staff, b.id);
    const hold = await db.hold.findFirstOrThrow({
      where: { bookingId: b.id },
    });
    assert.equal(
      (await db.copy.findUniqueOrThrow({ where: { id: hold.copyId } })).state,
      "EN_USO",
    );
    await S.assignSessionGame(staff, b.id, game.id);
    const updatedHold = await db.hold.findFirstOrThrow({
      where: { bookingId: b.id },
    });
    assert.notEqual(updatedHold.copyId, hold.copyId);
    assert.equal(
      (await db.copy.findUniqueOrThrow({ where: { id: hold.copyId } })).state,
      "DISPONIBLE",
    );
    await S.finishSession(staff, { id: b.id, damage: 0, description: "" });
    assert.equal(
      (await db.copy.findUniqueOrThrow({ where: { id: updatedHold.copyId } }))
        .state,
      "DISPONIBLE",
    );
    assert.equal(
      (await db.copy.findUniqueOrThrow({ where: { id: hold.copyId } })).state,
      "DISPONIBLE",
    );
  });
  await t.test(
    "Alquiler, devolución, garantía, deuda e incidencia",
    async () => {
      const r = await S.requestRental(
        client,
        game.id,
        local(new Date(Date.now() + 3600000)),
      );
      await assert.rejects(S.deliverRental(staff, r.id), /pago completo/);
      const payments = await db.payment.findMany({ where: { rentalId: r.id } });
      await S.validatePayment(staff, { id: payments[0].id, method: "PLIN" });
      await db.rental.update({
        where: { id: r.id },
        data: { pickup: new Date(Date.now() - 60000) },
      });
      const delivered = await S.deliverRental(staff, r.id);
      assert.ok(delivered.copyId);
      await db.rental.update({
        where: { id: r.id },
        data: { dueAt: new Date(Date.now() - 86400000) },
      });
      await assert.rejects(
        S.requestRental(client, game.id, local(new Date(Date.now() + 3600000))),
        /pendiente/,
      );
      const returned = await S.returnRental(staff, {
        id: r.id,
        damage: 60,
        description: "Daño de tablero confirmado",
      });
      assert.ok(returned.debt >= 25);
      assert.equal(returned.refundable, 0);
      assert.equal(
        (await db.copy.findUniqueOrThrow({ where: { id: delivered.copyId! } }))
          .state,
        "REVISION",
      );
      const debt = await db.payment.findFirstOrThrow({
        where: { rentalId: r.id, kind: "DEUDA" },
      });
      await S.validatePayment(staff, { id: debt.id, method: "EFECTIVO" });
      assert.ok(
        (await db.guarantee.findUniqueOrThrow({ where: { rentalId: r.id } }))
          .settled,
      );
      const incident = await db.incident.findFirstOrThrow({
        where: { rentalId: r.id, resolved: false },
      });
      await S.resolveIncident(staff, incident.id);
    },
  );
  await t.test("Tres juegos, sin repetidos y sin cuarta copia", async () => {
    const input = { tableId: table.id, start: future(), people: 4 };
    const gameIds = [game.id, "game-4", "game-5"];
    await assert.rejects(
      S.createBooking(client, { ...input, gameIds: [game.id, game.id] }),
    );
    await assert.rejects(
      S.createBooking(client, { ...input, gameIds: [...gameIds, "game-6"] }),
    );
    const b = await S.createBooking(client, { ...input, gameIds });
    assert.equal(await db.hold.count({ where: { bookingId: b.id } }), 3);
    await S.cancelBooking(client, b.id);
  });
  await t.test("Última copia, pago único y no recojo", async () => {
    const pickup = local(new Date(Date.now() + 3600000));
    await assert.rejects(S.requestRental(client, game.id, future()));
    const results = await Promise.allSettled(
      [client, other].map((u) => S.requestRental(u, game.id, pickup)),
    );
    assert.equal(results.filter((x) => x.status === "fulfilled").length, 1);
    const r = results.find((x) => x.status === "fulfilled")!.value;
    const payer = r.clientId === client.id ? client : other;
    const p = await db.payment.findFirstOrThrow({ where: { rentalId: r.id } });
    const pay = () =>
      S.validatePayment(payer, { id: p.id, method: "TARJETA" }, true);
    assert.equal(
      (await Promise.allSettled([pay(), pay()])).filter(
        (x) => x.status === "fulfilled",
      ).length,
      1,
    );
    await db.rental.update({
      where: { id: r.id },
      data: { expires: new Date(Date.now() - 1000) },
    });
    await S.expire();
    const items = await db.payment.findMany({ where: { rentalId: r.id } });
    assert.equal(
      items.reduce((n, x) => n + Number(x.refundAmount), 0),
      50,
    );
    assert.equal(items[0].receipt, items[1].receipt);
    assert.equal(
      (await db.copy.findUniqueOrThrow({ where: { id: r.copyId! } })).state,
      "DISPONIBLE",
    );
    const next = await S.requestRental(payer, game.id, pickup);
    await S.cancelRental(payer, next.id);
    await S.refundPayment(payer, {
      id: p.id,
      destination: "Yape • 999 999 999",
    });
    await S.refundPayment(staff, { id: p.id, reference: "MH-0001" }, true);
    assert.equal(
      await db.payment.count({
        where: { rentalId: r.id, state: "REEMBOLSADO" },
      }),
      2,
    );
  });
  await t.test("Archivo histórico y devolución de evento futuro", async () => {
    for (const past of [true, false]) {
      const e = await db.event.create({
        data: {
          name: "Encuentro",
          description: "Evento con inscripción",
          capacity: 3,
          price: 10,
          start: new Date(Date.now() + 3600000),
        },
      });
      const en = await S.enroll(client, e.id);
      const p = await db.payment.findFirstOrThrow({
        where: { enrollmentId: en.id },
      });
      await S.validatePayment(client, { id: p.id, method: "YAPE" }, true);
      if (past)
        await db.event.update({
          where: { id: e.id },
          data: { start: new Date(Date.now() - 3600000) },
        });
      await S.deleteEntity(admin, "events", e.id);
      assert.equal(
        (await db.enrollment.findUniqueOrThrow({ where: { id: en.id } })).state,
        past ? "CONFIRMADA" : "CANCELADA",
      );
      assert.equal(
        (await db.payment.findUniqueOrThrow({ where: { id: p.id } })).state,
        past ? "VALIDADO" : "REEMBOLSO_PENDIENTE",
      );
    }
  });
  await t.test("Evento gratuito no crea pago y limita cupos", async () => {
    const e = await db.event.create({
      data: {
        name: "Evento prueba",
        description: "Capacidad uno",
        capacity: 1,
        price: 0,
        start: new Date(Date.now() + 86400000),
      },
    });
    const en = await S.enroll(client, e.id);
    assert.equal(en.state, "CONFIRMADA");
    assert.equal(await db.payment.count({ where: { enrollmentId: en.id } }), 0);
    await assert.rejects(S.enroll(other, e.id), /Cupos agotados/);
    await S.cancelEnrollment(client, en.id);
    const en2 = await S.enroll(other, e.id);
    assert.equal(en2.state, "CONFIRMADA");
  });
  await t.test("Evento pagado confirma inscripción tras validar", async () => {
    const e = await db.event.create({
      data: {
        name: "Evento pagado",
        description: "Entrada de prueba",
        capacity: 2,
        price: 25,
        start: new Date(Date.now() + 86400000),
      },
    });
    const en = await S.enroll(client, e.id);
    assert.equal(en.state, "PENDIENTE");
    const p = await db.payment.findFirstOrThrow({
      where: { enrollmentId: en.id },
    });
    await S.validatePayment(staff, { id: p.id, method: "YAPE" });
    assert.equal(
      (await db.enrollment.findUniqueOrThrow({ where: { id: en.id } })).state,
      "CONFIRMADA",
    );
  });
  await t.test(
    "Administración actualiza catálogo, bloquea cliente e integra copias",
    async () => {
      await assert.rejects(S.saveEntity(client, "games", {}), /administrador/);
      await S.saveEntity(
        admin,
        "games",
        {
          name: "Juego actualizado",
          description: "Descripción actualizada del juego de prueba",
          rules: "Reglas básicas",
          image: "/art/game-placeholder.svg",
          category: "Pruebas",
          minPlayers: 2,
          maxPlayers: 4,
          minutes: 45,
          difficulty: "Media",
          local: true,
          rentable: true,
          active: true,
        },
        game.id,
      );
      assert.ok(
        (await snapshot(null)).games.some(
          (g) => g.id === game.id && g.name === "Juego actualizado",
        ),
      );
      const before = (await snapshot(null)).games.find(
        (g) => g.id === game.id,
      )!.available;
      await S.saveEntity(admin, "copies", {
        gameId: game.id,
        code: `EXTRA-${stamp}`,
        state: "DISPONIBLE",
        notes: "",
      });
      assert.equal(
        (await snapshot(null)).games.find((g) => g.id === game.id)!.available,
        before + 1,
      );
    },
  );
  await t.test(
    "SQL rechaza pago huérfano y referencias inconsistentes",
    async () => {
      await assert.rejects(
        db.payment.create({
          data: { userId: client.id, kind: "ADELANTO", amount: 10 },
        }),
      );
      await assert.rejects(
        db.payment.create({
          data: {
            userId: client.id,
            bookingId: "inexistente",
            kind: "ADELANTO",
            amount: 10,
          },
        }),
      );
    },
  );
});
