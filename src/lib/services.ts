import { Prisma, User, BookingState } from "@prisma/client";
import { atomic, db, Tx } from "./db";
import {
  AppError,
  assert,
  activeBookings,
  DAY,
  future,
  limaDate,
  cancellationRefund,
  returnSettlement,
} from "./rules";
import * as V from "./validation";
import { hashPassword } from "./password";
import { randomUUID } from "node:crypto";
const code = (prefix: string) =>
  `${prefix}-${randomUUID().slice(0, 8).toUpperCase()}`;
export function staff(u: User) {
  if (u.role === "CLIENTE")
    throw new AppError("Acceso exclusivo del personal.", 403);
}
export function admin(u: User) {
  if (u.role !== "ADMINISTRADOR")
    throw new AppError("Acceso exclusivo del administrador.", 403);
}
function owner(u: User, id: string) {
  if (u.role === "CLIENTE" && u.id !== id)
    throw new AppError("No tienes acceso a esta operación.", 403);
}
const audit = (
  tx: Tx,
  u: User,
  entity: string,
  entityId: string,
  action: string,
) => tx.audit.create({ data: { userId: u.id, entity, entityId, action } });
async function rate(tx: Tx, id: string) {
  const r = await tx.rate.findUnique({ where: { id } });
  assert(r?.active, "La tarifa no está configurada.");
  return r.amount;
}
async function tableFree(
  tx: Tx,
  tableId: string,
  start: Date,
  end: Date,
  people: number,
  exclude?: string,
) {
  await tx.$queryRaw`SELECT id FROM "Table" WHERE id=${tableId} FOR UPDATE`;
  const table = await tx.table.findUnique({ where: { id: tableId } });
  assert(table?.active, "La mesa no está operativa.");
  assert(table.capacity >= people, "La mesa no tiene capacidad suficiente.");
  const conflict = await tx.booking.findFirst({
    where: {
      tableId,
      id: exclude ? { not: exclude } : undefined,
      state: { in: [...activeBookings] },
      OR: [
        { start: { lt: end }, end: { gt: start } },
        { state: "ATENDIDA", start: { lt: end } },
      ],
    },
  });
  assert(!conflict, "La mesa ya está reservada en ese horario.");
  return table;
}
async function allocateCopy(
  tx: Tx,
  gameId: string,
  start: Date,
  end: Date,
  excludeBooking?: string,
) {
  const candidates = await tx.copy.findMany({
    where: { gameId, state: "DISPONIBLE" },
    orderBy: { code: "asc" },
  });
  for (const copy of candidates) {
    await tx.$queryRaw`SELECT id FROM "Copy" WHERE id=${copy.id} FOR UPDATE`;
    const fresh = await tx.copy.findUnique({ where: { id: copy.id } });
    if (fresh?.state !== "DISPONIBLE") continue;
    const held = await tx.hold.findFirst({
      where: {
        copyId: copy.id,
        active: true,
        start: { lt: end },
        end: { gt: start },
        ...(excludeBooking ? { NOT: { bookingId: excludeBooking } } : {}),
      },
    });
    if (!held) return copy;
  }
  throw new AppError("No hay copias disponibles para ese intervalo.");
}
export async function availability(startText: string, people: number) {
  const start = future(startText),
    end = new Date(start.getTime() + 3 * 3600000);
  assert(
    Number.isInteger(people) && people >= 1 && people <= 8,
    "Cantidad de personas inválida.",
  );
  const tables = await db.table.findMany({
    orderBy: { code: "asc" },
    include: {
      bookings: {
        where: {
          state: { in: [...activeBookings] },
          OR: [
            { start: { lt: end }, end: { gt: start } },
            { state: "ATENDIDA", start: { lt: end } },
          ],
        },
      },
      _count: { select: { bookings: true } },
    },
  });
  return tables.map(({ bookings, _count, ...t }) => ({
    ...t,
    available: t.active && t.capacity >= people && bookings.length === 0,
    reason: !t.active
      ? "No operativa"
      : t.capacity < people
        ? "Capacidad insuficiente"
        : bookings.length
          ? "Ocupada"
          : "Disponible",
  }));
}
function selected(d: { gameId?: string; gameIds?: string[] }) {
  const ids = d.gameIds ?? (d.gameId ? [d.gameId] : []);
  assert(ids.length === new Set(ids).size, "Elige juegos distintos.");
  return ids;
}
async function reserveGames(
  tx: Tx,
  bookingId: string,
  ids: string[],
  start: Date,
  end: Date,
) {
  for (const gameId of [...ids].sort()) {
    const g = await tx.game.findUnique({ where: { id: gameId } });
    assert(g?.active && g.local, "Juego no disponible en el local.");
    const c = await allocateCopy(tx, gameId, start, end);
    await tx.hold.create({ data: { bookingId, copyId: c.id, start, end } });
  }
}
export async function createBooking(u: User, raw: unknown) {
  const d = V.bookingSchema.parse(raw),
    start = future(d.start),
    end = new Date(start.getTime() + 3 * 3600000);
  return atomic(async (tx) => {
    await tableFree(tx, d.tableId, start, end, d.people);
    await canRent(tx, u.id);
    const ids = selected(d);
    const total = (await rate(tx, "ENTRADA")).mul(d.people),
      deposit = total.div(2).toDecimalPlaces(2);
    const booking = await tx.booking.create({
      data: {
        code: code("MH"),
        clientId: u.id,
        tableId: d.tableId,
        gameId: ids[0] || null,
        start,
        end,
        people: d.people,
        total,
        deposit,
        balance: total.minus(deposit),
      },
    });
    await reserveGames(tx, booking.id, ids, start, end);
    await tx.payment.createMany({
      data: [
        {
          userId: u.id,
          bookingId: booking.id,
          kind: "ADELANTO",
          amount: deposit,
        },
        {
          userId: u.id,
          bookingId: booking.id,
          kind: "SALDO",
          amount: total.minus(deposit),
        },
      ],
    });
    await audit(tx, u, "Reserva", booking.id, "CREAR");
    return booking;
  });
}
export async function cancelBooking(u: User, id: string, noShow = false) {
  return atomic(async (tx) => {
    const b = await tx.booking.findUnique({
      where: { id },
      include: { payments: true },
    });
    assert(b, "Reserva inexistente.");
    owner(u, b.clientId);
    assert(
      ["PENDIENTE", "CONFIRMADA"].includes(b.state),
      "La reserva ya no se puede cancelar.",
    );
    if (noShow) {
      staff(u);
      assert(new Date() >= b.start, "Aún no comienza la reserva.");
    }
    const refundable =
      !noShow && cancellationRefund(b.start, new Date(), 1) > 0;
    for (const p of b.payments) {
      if (p.state === "PENDIENTE")
        await tx.payment.update({
          where: { id: p.id },
          data: { state: "ANULADO" },
        });
      else if (p.state === "VALIDADO" && (refundable || p.kind === "SALDO"))
        await tx.payment.update({
          where: { id: p.id },
          data: { state: "REEMBOLSO_PENDIENTE" },
        });
    }
    await tx.hold.updateMany({
      where: { bookingId: id },
      data: { active: false },
    });
    await audit(tx, u, "Reserva", id, noShow ? "NO_ASISTIO" : "CANCELAR");
    return tx.booking.update({
      where: { id },
      data: { state: noShow ? "NO_ASISTIO" : "CANCELADA" },
    });
  });
}
export async function changeBooking(u: User, raw: unknown) {
  staff(u);
  const { id } = V.identifier.parse(raw);
  const d = V.bookingSchema.parse(raw);
  const start = future(d.start),
    end = new Date(start.getTime() + 3 * 3600000);
  return atomic(async (tx) => {
    const b = await tx.booking.findUnique({
      where: { id },
      include: { hold: true, payments: true },
    });
    assert(b, "Reserva inexistente.");
    assert(
      ["PENDIENTE", "CONFIRMADA"].includes(b.state),
      "Estado incompatible.",
    );
    assert(
      b.people === d.people,
      "Para cambiar la cantidad de personas, cancela y crea una nueva reserva para recalcular los pagos.",
    );
    await tableFree(tx, d.tableId, start, end, d.people, id);
    const ids = selected(d);
    await tx.hold.deleteMany({ where: { bookingId: id } });
    await reserveGames(tx, id, ids, start, end);
    await audit(tx, u, "Reserva", id, "REPROGRAMAR");
    return tx.booking.update({
      where: { id },
      data: { tableId: d.tableId, start, end, gameId: ids[0] || null },
    });
  });
}
export async function validatePayment(u: User, raw: unknown, online = false) {
  const d = V.paymentSchema.parse(raw);
  if (!online) staff(u);
  else assert(["YAPE", "TARJETA"].includes(d.method), "Método no disponible.");
  return atomic(async (tx) => {
    const p = await tx.payment.findUnique({
      where: { id: d.id },
      include: {
        booking: true,
        rental: true,
        enrollment: { include: { event: true } },
      },
    });
    assert(p?.state === "PENDIENTE", "Pago vencido o ya procesado.");
    if (online) assert(p.userId === u.id, "Pago ajeno.");
    if (p.booking) {
      if (p.kind === "ADELANTO") {
        assert(
          p.booking.state === "PENDIENTE" &&
            +p.booking.start > Date.now() &&
            +p.booking.createdAt + 600000 > Date.now(),
          "Reserva vencida.",
        );
        await canRent(tx, p.userId);
      } else
        assert(p.booking.state === "CONFIRMADA", "Primero paga el adelanto.");
    }
    if (p.enrollment)
      assert(
        p.enrollment.state === "PENDIENTE" &&
          p.enrollment.event.active &&
          +p.enrollment.event.start > Date.now(),
        "Evento cerrado.",
      );
    let ids = [p.id];
    if (p.rental && p.kind !== "DEUDA") {
      const r = p.rental;
      assert(
        r.state === "SOLICITADO" &&
          r.pickup &&
          r.copyId &&
          r.expires &&
          +r.expires > Date.now(),
        "Solicitud vencida.",
      );
      await canRent(tx, p.userId);
      const pair = await tx.payment.findMany({
        where: {
          rentalId: r.id,
          state: "PENDIENTE",
          kind: { in: ["ALQUILER", "GARANTIA"] },
        },
      });
      assert(pair.length === 2, "Revisa el pago con recepción.");
      ids = pair.map((x) => x.id);
      await tx.rental.update({
        where: { id: r.id },
        data: { state: "RESERVADO", expires: new Date(+r.pickup + 10800000) },
      });
      await tx.guarantee.update({
        where: { rentalId: r.id },
        data: { received: r.deposit },
      });
    }
    const receipt =
      "MH-" + randomUUID().replaceAll("-", "").slice(0, 16).toUpperCase();
    await tx.payment.updateMany({
      where: { id: { in: ids } },
      data: {
        receipt,
        state: "VALIDADO",
        method: d.method,
        validatedAt: new Date(),
        validatedById: u.id,
      },
    });
    if (p.bookingId && p.kind === "ADELANTO")
      await tx.booking.update({
        where: { id: p.bookingId },
        data: { state: "CONFIRMADA" },
      });
    if (p.bookingId && p.kind === "SALDO")
      await tx.booking.update({
        where: { id: p.bookingId },
        data: { balance: 0 },
      });
    if (p.rentalId && p.kind === "DEUDA")
      await tx.rental.update({ where: { id: p.rentalId }, data: { debt: 0 } });
    if (p.enrollmentId)
      await tx.enrollment.update({
        where: { id: p.enrollmentId },
        data: { state: "CONFIRMADA" },
      });
    await audit(tx, u, "Pago", p.id, "VALIDAR");
    return { receipt };
  });
}
export async function refundPayment(u: User, raw: unknown, complete = false) {
  const { id } = V.identifier.parse(raw);
  if (complete) staff(u);
  return atomic(async (tx) => {
    const p = await tx.payment.findUnique({ where: { id } });
    assert(p?.state === "REEMBOLSO_PENDIENTE", "Sin reembolso pendiente.");
    const rows = p.rentalId
      ? await tx.payment.findMany({
          where: { rentalId: p.rentalId, state: "REEMBOLSO_PENDIENTE" },
        })
      : [p];
    if (!complete) {
      assert(p.userId === u.id && !p.destination, "Solicitud inválida.");
      const { destination } = V.refundRequest.parse(raw);
      await tx.payment.updateMany({
        where: { id: { in: rows.map((x) => x.id) } },
        data: { destination },
      });
    } else {
      const { reference } = V.refundDone.parse(raw);
      for (const row of rows) {
        assert(row.destination, "El cliente debe confirmar el destino.");
        await tx.payment.update({
          where: { id: row.id },
          data: { state: "REEMBOLSADO", reference, refundedAt: new Date() },
        });
        if (row.rentalId && row.kind === "GARANTIA")
          await tx.guarantee.update({
            where: { rentalId: row.rentalId },
            data: {
              settled: true,
              returned: row.refundAmount ?? row.amount,
              refundable: 0,
            },
          });
      }
    }
    await audit(
      tx,
      u,
      "Pago",
      id,
      complete ? "REEMBOLSAR" : "SOLICITAR_REEMBOLSO",
    );
  });
}
export async function checkIn(u: User, id: string) {
  staff(u);
  return atomic(async (tx) => {
    const b = await tx.booking.findUnique({
      where: { id },
      include: { hold: { include: { copy: true } } },
    });
    assert(b?.state === "CONFIRMADA", "Primero confirma el adelanto.");
    assert(
      b.balance.equals(0),
      "Valida el saldo antes de registrar la llegada.",
    );
    const now = new Date();
    assert(
      now >= b.start && now < b.end,
      "La llegada se registra dentro del horario reservado.",
    );
    await tx.$queryRaw`SELECT id FROM "Table" WHERE id=${b.tableId} FOR UPDATE`;
    assert(
      !(await tx.booking.findFirst({
        where: { tableId: b.tableId, state: "ATENDIDA" },
      })),
      "La mesa aún tiene una sesión activa.",
    );
    for (const h of b.hold) {
      await tx.$queryRaw`SELECT id FROM "Copy" WHERE id=${h.copyId} FOR UPDATE`;
      const c = await tx.copy.findUnique({ where: { id: h.copyId } });
      assert(c?.state === "DISPONIBLE", "La copia está ocupada o en revisión.");
      await tx.copy.update({ where: { id: c.id }, data: { state: "EN_USO" } });
    }
    const session = await tx.gameSession.create({ data: { bookingId: id } });
    for (const h of b.hold)
      await tx.gameUse.create({
        data: { sessionId: session.id, copyId: h.copyId },
      });
    await tx.booking.update({ where: { id }, data: { state: "ATENDIDA" } });
    await audit(tx, u, "Reserva", id, "LLEGADA");
    return session;
  });
}
export async function finishSession(u: User, raw: unknown) {
  staff(u);
  const d = V.returnSchema.parse(raw);
  return atomic(async (tx) => {
    const b = await tx.booking.findUnique({
      where: { id: d.id },
      include: { session: { include: { uses: true } } },
    });
    assert(b?.state === "ATENDIDA" && b.session, "No hay sesión activa.");
    for (const use of b.session.uses.filter((u) => !u.returnedAt)) {
      await tx.gameUse.update({
        where: { id: use.id },
        data: { returnedAt: new Date() },
      });
      await tx.copy.update({
        where: { id: use.copyId },
        data: { state: d.description ? "REVISION" : "DISPONIBLE" },
      });
    }
    if (d.description)
      await tx.incident.create({
        data: {
          sessionId: b.session.id,
          copyId: b.session.uses.find((u) => !u.returnedAt)?.copyId,
          description: d.description,
          charge: d.damage,
        },
      });
    await tx.gameSession.update({
      where: { id: b.session.id },
      data: { actualEnd: new Date() },
    });
    await tx.hold.updateMany({
      where: { bookingId: b.id },
      data: { active: false },
    });
    await tx.booking.update({
      where: { id: b.id },
      data: { state: "FINALIZADA" },
    });
    await audit(tx, u, "Reserva", b.id, "FINALIZAR");
    return { message: "Mesa liberada." };
  });
}
export async function extendSession(u: User, id: string, minutes: number) {
  staff(u);
  assert(
    Number.isInteger(minutes) && minutes >= 15 && minutes <= 180,
    "Extensión de 15 a 180 minutos.",
  );
  return atomic(async (tx) => {
    const b = await tx.booking.findUnique({
      where: { id },
      include: { hold: true },
    });
    assert(b?.state === "ATENDIDA", "No hay sesión activa.");
    const end = new Date(b.end.getTime() + minutes * 60000);
    await tableFree(tx, b.tableId, b.start, end, b.people, id);
    for (const h of b.hold) {
      await tx.$queryRaw`SELECT id FROM "Copy" WHERE id=${h.copyId} FOR UPDATE`;
      assert(
        !(await tx.hold.findFirst({
          where: {
            id: { not: h.id },
            copyId: h.copyId,
            active: true,
            start: { lt: end },
            end: { gt: b.end },
          },
        })),
        "La copia tiene una asignación posterior.",
      );
      await tx.hold.update({ where: { id: h.id }, data: { end } });
    }
    await audit(tx, u, "Reserva", id, "EXTENDER");
    return tx.booking.update({ where: { id }, data: { end } });
  });
}
async function canRent(tx: Tx, clientId: string, exclude?: string) {
  const blocked = await tx.rental.findFirst({
    where: {
      clientId,
      id: exclude ? { not: exclude } : undefined,
      OR: [{ state: "ACTIVO", dueAt: { lt: new Date() } }, { debt: { gt: 0 } }],
    },
  });
  const incident = await tx.incident.findFirst({
    where: { resolved: false, session: { booking: { clientId } } },
  });
  assert(
    !blocked && !incident,
    "Tienes un alquiler vencido, deuda o incidencia de mesa pendiente. Regularízalo con recepción.",
  );
}
export async function requestRental(
  u: User,
  gameId: string,
  pickupText: string,
) {
  const pickup = future(pickupText);
  assert(
    +pickup <= Date.now() + DAY,
    "Elige un recojo dentro de las próximas 24 horas.",
  );
  const expires = new Date(Math.min(+pickup, Date.now() + 600000));
  const end = new Date(+pickup + 3 * 3600000 + 3 * DAY);
  return atomic(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "User" WHERE id=${u.id} FOR UPDATE`;
    await canRent(tx, u.id);
    assert(
      !(await tx.rental.findFirst({
        where: { clientId: u.id, gameId, state: "SOLICITADO" },
      })),
      "Ya tienes una solicitud pendiente de este juego.",
    );
    const game = await tx.game.findUnique({ where: { id: gameId } });
    assert(game?.active && game.rentable, "Juego no alquilable.");
    const copy = await allocateCopy(tx, gameId, new Date(), end);
    const price = await rate(tx, "ALQUILER"),
      deposit = await rate(tx, "GARANTIA"),
      lateRate = await rate(tx, "MORA");
    const rental = await tx.rental.create({
      data: {
        code: code("AL"),
        pickup,
        expires,
        copyId: copy.id,
        clientId: u.id,
        gameId,
        price,
        deposit,
        lateRate,
      },
    });
    await tx.copy.update({
      where: { id: copy.id },
      data: { state: "RESERVADA" },
    });
    await tx.hold.create({
      data: { rentalId: rental.id, copyId: copy.id, start: new Date(), end },
    });
    await tx.guarantee.create({ data: { rentalId: rental.id, received: 0 } });
    await tx.payment.createMany({
      data: [
        { userId: u.id, rentalId: rental.id, kind: "ALQUILER", amount: price },
        {
          userId: u.id,
          rentalId: rental.id,
          kind: "GARANTIA",
          amount: deposit,
        },
      ],
    });
    await audit(tx, u, "Alquiler", rental.id, "SOLICITAR");
    return rental;
  });
}
export async function deliverRental(u: User, id: string) {
  staff(u);
  return atomic(async (tx) => {
    const r = await tx.rental.findUnique({
      where: { id },
      include: { payments: true },
    });
    assert(
      r?.state === "RESERVADO" &&
        r.copyId &&
        r.pickup &&
        r.expires &&
        r.pickup <= new Date() &&
        r.expires > new Date(),
      "Solo se entrega dentro del horario de recojo con el pago completo.",
    );
    await tx.$queryRaw`SELECT id FROM "User" WHERE id=${r.clientId} FOR UPDATE`;
    await canRent(tx, r.clientId, id);
    assert(
      r.payments
        .filter((p) => ["ALQUILER", "GARANTIA"].includes(p.kind))
        .every((p) => p.state === "VALIDADO"),
      "Valida el alquiler y la garantía antes de entregar.",
    );
    const start = new Date(),
      end = new Date(start.getTime() + r.durationDays * DAY),
      copy = { id: r.copyId };
    assert(r.payments.length === 2, "Falta el pago completo.");
    await tx.copy.update({
      where: { id: copy.id, state: "RESERVADA" },
      data: { state: "ALQUILADA" },
    });
    await tx.hold.update({ where: { rentalId: id }, data: { start, end } });
    await audit(tx, u, "Alquiler", id, "ENTREGAR");
    return tx.rental.update({
      where: { id },
      data: {
        copyId: copy.id,
        state: "ACTIVO",
        expires: null,
        deliveredAt: start,
        dueAt: end,
      },
    });
  });
}
export async function returnRental(u: User, raw: unknown) {
  staff(u);
  const d = V.returnSchema.parse(raw);
  return atomic(async (tx) => {
    const r = await tx.rental.findUnique({
      where: { id: d.id },
      include: { guarantee: true },
    });
    assert(
      r?.state === "ACTIVO" && r.dueAt && r.copyId && r.guarantee,
      "Alquiler no activo.",
    );
    const now = new Date();
    assert(!d.lost || d.damage > 0, "Indica el importe de reposición.");
    const s = returnSettlement(
      r.dueAt,
      now,
      Number(r.guarantee.received),
      Number(r.lateRate),
      d.damage,
    );
    await tx.rental.update({
      where: { id: r.id },
      data: {
        state: d.lost ? "PERDIDO" : "DEVUELTO",
        returnedAt: d.lost ? null : now,
        penalty: s.penalty,
        debt: s.debt,
      },
    });
    await tx.guarantee.update({
      where: { rentalId: r.id },
      data: {
        deductions: s.deductions,
        refundable: s.refundable,
        settled: s.refundable === 0,
      },
    });
    if (s.refundable > 0)
      await tx.payment.updateMany({
        where: { rentalId: r.id, kind: "GARANTIA", state: "VALIDADO" },
        data: { state: "REEMBOLSO_PENDIENTE", refundAmount: s.refundable },
      });
    if (d.description || s.days > 0)
      await tx.incident.create({
        data: {
          rentalId: r.id,
          copyId: r.copyId,
          description: d.description || `Retraso de ${s.days} día(s).`,
          charge: d.damage + s.penalty,
          resolved: !d.description && s.debt === 0,
        },
      });
    if (s.debt > 0)
      await tx.payment.create({
        data: {
          rentalId: r.id,
          userId: r.clientId,
          kind: "DEUDA",
          amount: s.debt,
        },
      });
    await tx.copy.update({
      where: { id: r.copyId },
      data: {
        state: d.lost ? "INACTIVA" : d.description ? "REVISION" : "DISPONIBLE",
      },
    });
    await tx.hold.updateMany({
      where: { rentalId: r.id },
      data: { active: false },
    });
    await audit(tx, u, "Alquiler", r.id, "DEVOLVER");
    return s;
  });
}
async function release(tx: Tx, id: string, u?: User) {
  const r = await tx.rental.findUniqueOrThrow({
    where: { id },
    include: { payments: true },
  });
  if (u) owner(u, r.clientId);
  assert(
    r.state === "SOLICITADO" || r.state === "RESERVADO",
    "Alquiler ya procesado.",
  );
  const missed =
    r.state === "RESERVADO" && !!r.expires && +r.expires <= Date.now();
  if (u?.role === "CLIENTE" && r.state === "RESERVADO")
    assert(
      r.pickup && +r.pickup > Date.now(),
      "El plazo de recojo ya comenzó.",
    );
  let guarantee = 0;
  for (const p of r.payments) {
    if (p.state === "VALIDADO") {
      const amount = Math.max(
        0,
        Number(p.amount) - (missed && p.kind === "ALQUILER" ? 5 : 0),
      );
      if (p.kind === "GARANTIA") guarantee = amount;
      if (amount)
        await tx.payment.update({
          where: { id: p.id },
          data: { state: "REEMBOLSO_PENDIENTE", refundAmount: amount },
        });
    } else if (p.state === "PENDIENTE")
      await tx.payment.update({
        where: { id: p.id },
        data: { state: "ANULADO" },
      });
  }
  await tx.guarantee.update({
    where: { rentalId: id },
    data: { settled: !guarantee, refundable: guarantee },
  });
  await tx.hold.updateMany({
    where: { rentalId: id },
    data: { active: false },
  });
  if (r.copyId)
    await tx.copy.updateMany({
      where: { id: r.copyId, state: "RESERVADA" },
      data: { state: "DISPONIBLE" },
    });
  await tx.rental.update({
    where: { id },
    data: { state: missed ? "NO_RECOGIDO" : "CANCELADO", expires: null },
  });
  if (u) await audit(tx, u, "Alquiler", id, "CANCELAR");
}
export async function cancelRental(u: User, id: string) {
  return atomic((tx) => release(tx, id, u));
}
export async function expire() {
  const now = new Date(),
    cut = new Date(+now - 600000);
  const rentals = await db.rental.findMany({
    where: { expires: { lte: now } },
    select: { id: true },
  });
  for (const { id } of rentals)
    await atomic(async (tx) => {
      if (await tx.rental.count({ where: { id, expires: { lte: now } } }))
        await release(tx, id);
    });
  const unpaid = {
    state: "PENDIENTE" as const,
    OR: [{ createdAt: { lte: cut } }, { event: { start: { lte: now } } }],
  };
  if (await db.enrollment.count({ where: unpaid }))
    await atomic(async (tx) => {
      const ids = (
        await tx.enrollment.findMany({ where: unpaid, select: { id: true } })
      ).map((e) => e.id);
      await tx.payment.updateMany({
        where: { enrollmentId: { in: ids }, state: "PENDIENTE" },
        data: { state: "ANULADO" },
      });
      await tx.enrollment.updateMany({
        where: { id: { in: ids } },
        data: { state: "CANCELADA" },
      });
    });
  const expired = {
    state: "PENDIENTE" as const,
    OR: [{ createdAt: { lte: cut } }, { start: { lte: now } }],
  };
  if (await db.booking.count({ where: expired }))
    await atomic(async (tx) => {
      const ids = (
        await tx.booking.findMany({ where: expired, select: { id: true } })
      ).map((b) => b.id);
      await tx.payment.updateMany({
        where: { bookingId: { in: ids }, state: "PENDIENTE" },
        data: { state: "ANULADO" },
      });
      await tx.hold.updateMany({
        where: { bookingId: { in: ids } },
        data: { active: false },
      });
      await tx.booking.updateMany({
        where: { id: { in: ids } },
        data: { state: "CANCELADA" },
      });
    });
}
export async function enroll(u: User, eventId: string) {
  return atomic(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Event" WHERE id=${eventId} FOR UPDATE`;
    const e = await tx.event.findUnique({ where: { id: eventId } });
    assert(e?.active && e.start > new Date(), "Evento cerrado.");
    const count = await tx.enrollment.count({
      where: { eventId, state: { not: "CANCELADA" } },
    });
    assert(count < e.capacity, "Cupos agotados.");
    const prior = await tx.enrollment.findUnique({
      where: { eventId_userId: { eventId, userId: u.id } },
    });
    assert(!prior || prior.state === "CANCELADA", "Ya estás inscrito.");
    if (prior)
      assert(
        !(await tx.payment.findFirst({
          where: { enrollmentId: prior.id, state: "REEMBOLSO_PENDIENTE" },
        })),
        "Primero debe completarse el reembolso anterior.",
      );
    const state = e.price.equals(0) ? "CONFIRMADA" : "PENDIENTE";
    const entry = await tx.enrollment.upsert({
      where: { eventId_userId: { eventId, userId: u.id } },
      create: { eventId, userId: u.id, state },
      update: { state, createdAt: new Date() },
    });
    if (!e.price.equals(0))
      await tx.payment.create({
        data: {
          userId: u.id,
          enrollmentId: entry.id,
          kind: "EVENTO",
          amount: e.price,
        },
      });
    await audit(tx, u, "Inscripcion", entry.id, "CREAR");
    return entry;
  });
}
export async function cancelEnrollment(u: User, id: string) {
  return atomic(async (tx) => {
    const e = await tx.enrollment.findUnique({
      where: { id },
      include: { event: true, payments: true },
    });
    assert(
      e && e.state !== "CANCELADA",
      "Inscripción inexistente o cancelada.",
    );
    owner(u, e.userId);
    assert(e.event.start > new Date(), "El evento ya comenzó.");
    for (const p of e.payments) {
      if (["PENDIENTE", "VALIDADO"].includes(p.state))
        await tx.payment.update({
          where: { id: p.id },
          data: {
            state: p.state === "VALIDADO" ? "REEMBOLSO_PENDIENTE" : "ANULADO",
          },
        });
    }
    await audit(tx, u, "Inscripcion", id, "CANCELAR");
    return tx.enrollment.update({
      where: { id },
      data: { state: "CANCELADA" },
    });
  });
}
export async function resolveIncident(u: User, id: string) {
  staff(u);
  return atomic(async (tx) => {
    const i = await tx.incident.findUnique({
      where: { id },
      include: { rental: true },
    });
    assert(i && !i.resolved, "Incidencia no pendiente.");
    assert(!i.rental || i.rental.debt.equals(0), "Primero liquida la deuda.");
    await audit(tx, u, "Incidencia", id, "RESOLVER");
    return tx.incident.update({ where: { id }, data: { resolved: true } });
  });
}
export async function saveEntity(
  u: User,
  kind: string,
  raw: unknown,
  id?: string,
) {
  admin(u);
  return atomic(async (tx) => {
    let result: { id: string };
    if (kind === "slides") {
      const data = V.slideSchema.parse(raw);
      result = id
        ? await tx.slide.update({ where: { id }, data })
        : await tx.slide.create({ data });
    } else if (kind === "games") {
      const d = V.gameSchema.parse(raw);
      result = id
        ? await tx.game.update({ where: { id }, data: d })
        : await tx.game.create({ data: d });
    } else if (kind === "events") {
      const d = V.eventSchema.parse(raw);
      if (id && !d.active) return archive(tx, u, id);
      const start = future(d.start);
      if (id) {
        const count = await tx.enrollment.count({
          where: { eventId: id, state: { not: "CANCELADA" } },
        });
        assert(
          d.capacity >= count,
          "No reduzcas la capacidad por debajo de los inscritos.",
        );
        const current = await tx.event.findUniqueOrThrow({ where: { id } });
        assert(
          count === 0 || current.price.equals(d.price),
          "No cambies el precio de un evento con inscripciones activas.",
        );
        assert(
          d.active || count === 0,
          "Cancela las inscripciones antes de desactivar el evento.",
        );
      }
      result = id
        ? await tx.event.update({ where: { id }, data: { ...d, start } })
        : await tx.event.create({ data: { ...d, start } });
    } else if (kind === "tables") {
      const d = V.tableSchema.parse(raw);
      if (id) {
        const b = await tx.booking.findFirst({
          where: {
            tableId: id,
            state: { in: [...activeBookings] },
            OR: [{ people: { gt: d.capacity } }, ...(!d.active ? [{}] : [])],
          },
        });
        assert(!b, "La mesa tiene reservas incompatibles con este cambio.");
      }
      result = id
        ? await tx.table.update({ where: { id }, data: d })
        : await tx.table.create({ data: d });
    } else if (kind === "copies") {
      const d = V.copySchema.parse(raw);
      if (id) {
        const c = await tx.copy.findUnique({
          where: { id },
          include: { holds: { where: { active: true } } },
        });
        assert(
          c &&
            !["EN_USO", "ALQUILADA", "RESERVADA"].includes(c.state) &&
            c.holds.length === 0,
          "La copia tiene asignaciones activas.",
        );
        if (c.gameId !== d.gameId)
          assert(
            !(await tx.rental.count({ where: { copyId: id } })) &&
              !(await tx.gameUse.count({ where: { copyId: id } })) &&
              !(await tx.hold.count({ where: { copyId: id } })),
            "No cambies el juego de una copia con historial.",
          );
        if (d.state === "DISPONIBLE")
          assert(
            !(await tx.incident.findFirst({
              where: { copyId: id, resolved: false },
            })),
            "Resuelve primero las incidencias de la copia.",
          );
      }
      result = id
        ? await tx.copy.update({ where: { id }, data: d })
        : await tx.copy.create({ data: d });
    } else if (kind === "users") {
      const d = V.userSchema.parse(raw);
      assert(
        id !== u.id || (d.active && d.role === "ADMINISTRADOR"),
        "No puedes retirar tu propio acceso administrativo.",
      );
      const { password, ...data } = d;
      assert(
        id || (password && password.length >= 10),
        "Usa una contraseña de al menos 10 caracteres.",
      );
      if (password)
        assert(password.length >= 10, "Usa al menos 10 caracteres.");
      const passwordHash = password ? await hashPassword(password) : undefined;
      result = id
        ? await tx.user.update({
            where: { id },
            data: { ...data, passwordHash },
          })
        : await tx.user.create({
            data: { ...data, passwordHash: passwordHash! },
          });
      if (id) await tx.authSession.deleteMany({ where: { userId: id } });
    } else if (kind === "rates") {
      const d = V.rateSchema.parse(raw);
      result = await tx.rate.update({
        where: { id: d.id },
        data: { amount: d.amount, effectiveAt: new Date() },
      });
    } else throw new AppError("Entidad no válida.");
    await audit(tx, u, kind, result.id, id ? "EDITAR" : "CREAR");
    return { id: result.id };
  });
}
export async function deleteEntity(u: User, kind: string, id: string) {
  admin(u);
  return atomic(async (tx) => {
    // Borrado lógico para conservar trazabilidad e integridad referencial.
    if (kind === "slides")
      await tx.slide.update({ where: { id }, data: { active: false } });
    else if (kind === "games")
      await tx.game.update({ where: { id }, data: { active: false } });
    else if (kind === "events") {
      return archive(tx, u, id);
    } else if (kind === "tables") {
      assert(
        !(await tx.booking.count({
          where: { tableId: id, state: { in: [...activeBookings] } },
        })),
        "La mesa tiene reservas activas.",
      );
      await tx.table.update({ where: { id }, data: { active: false } });
    } else if (kind === "copies") {
      const c = await tx.copy.findUnique({
        where: { id },
        include: { holds: { where: { active: true } } },
      });
      assert(
        c &&
          !["EN_USO", "ALQUILADA", "RESERVADA"].includes(c.state) &&
          c.holds.length === 0,
        "La copia tiene asignaciones.",
      );
      await tx.copy.update({ where: { id }, data: { state: "INACTIVA" } });
    } else if (kind === "users") {
      assert(id !== u.id, "No puedes desactivar tu cuenta.");
      await tx.user.update({ where: { id }, data: { active: false } });
      await tx.authSession.deleteMany({ where: { userId: id } });
    } else throw new AppError("Entidad no válida.");
    await audit(tx, u, kind, id, "DESACTIVAR");
    return { message: "Registro desactivado." };
  });
}
export async function assignSessionGame(u: User, id: string, gameId: string) {
  staff(u);
  return atomic(async (tx) => {
    const b = await tx.booking.findUnique({
      where: { id },
      include: {
        session: { include: { uses: { where: { returnedAt: null } } } },
        hold: true,
      },
    });
    assert(b?.state === "ATENDIDA" && b.session, "No hay sesión activa.");
    assert(
      b.end > new Date(),
      "Extiende la sesión antes de entregar otro juego.",
    );
    const game = await tx.game.findUnique({ where: { id: gameId } });
    assert(game?.active && game.local, "Juego no disponible en el local.");
    const copy = await allocateCopy(tx, gameId, new Date(), b.end, id);
    for (const use of b.session.uses) {
      await tx.copy.update({
        where: { id: use.copyId },
        data: { state: "DISPONIBLE" },
      });
      await tx.gameUse.update({
        where: { id: use.id },
        data: { returnedAt: new Date() },
      });
    }
    await tx.copy.update({ where: { id: copy.id }, data: { state: "EN_USO" } });
    await tx.gameUse.create({
      data: { sessionId: b.session.id, copyId: copy.id },
    });
    await tx.hold.deleteMany({ where: { bookingId: id } });
    await tx.hold.create({
      data: { bookingId: id, copyId: copy.id, start: new Date(), end: b.end },
    });
    await tx.booking.update({ where: { id }, data: { gameId } });
    await audit(tx, u, "Sesion", b.session.id, "CAMBIAR_JUEGO");
    return {
      message: "Juego asignado. La copia anterior se recibió conforme.",
    };
  });
}

async function archive(tx: Tx, u: User, id: string) {
  const e = await tx.event.findUniqueOrThrow({ where: { id } });
  if (+e.start > Date.now()) {
    const where = { enrollment: { eventId: id } };
    await tx.payment.updateMany({
      where: { ...where, state: "VALIDADO" },
      data: { state: "REEMBOLSO_PENDIENTE" },
    });
    await tx.payment.updateMany({
      where: { ...where, state: "PENDIENTE" },
      data: { state: "ANULADO" },
    });
    await tx.enrollment.updateMany({
      where: { eventId: id },
      data: { state: "CANCELADA" },
    });
  }
  await tx.event.update({ where: { id }, data: { active: false } });
  await audit(tx, u, "Evento", id, "ARCHIVAR");
  return { id, message: "Evento archivado." };
}
