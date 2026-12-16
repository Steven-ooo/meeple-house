import { PrismaClient } from "@prisma/client";
import { hashPassword } from "../src/lib/password";
const db = new PrismaClient();
const DAY = 86400000;
async function seed() {
  if (process.env.CLOUD_SEED !== "true" && process.env.DEMO_SEED !== "true")
    throw new Error("Activa DEMO_SEED=true solo para la demostración.");
  const cloud = process.env.CLOUD_SEED === "true";
  if (
    cloud &&
    (!process.env.INITIAL_PASSWORD || process.env.INITIAL_PASSWORD.length < 16)
  )
    throw new Error("Define INITIAL_PASSWORD de 16 caracteres como mínimo.");
  const passwordHash = await hashPassword(
    cloud ? process.env.INITIAL_PASSWORD! : "MeepleDemo2026!",
  );
  const users = [];
  for (const [name, email, role] of [
    ["Andrea Flores", "cliente@meeple.test", "CLIENTE"],
    ["Recepción", "recepcion@meeple.test", "RECEPCIONISTA"],
    ["Administración", "admin@meeple.test", "ADMINISTRADOR"],
    ["Cliente con retraso", "vencido@meeple.test", "CLIENTE"],
  ] as const) {
    if (process.env.CLOUD_SEED === "true" && role === "CLIENTE") continue;
    users.push(
      await db.user.upsert({
        where: { email },
        create: { name, email, role, phone: "999000000", passwordHash },
        update: {},
      }),
    );
  }
  const tables = [];
  for (const [i, capacity] of [2, 4, 4, 4, 6, 6, 6, 8].entries()) {
    const code = `M0${i + 1}`;
    tables.push(
      await db.table.upsert({
        where: { code },
        create: { code, capacity },
        update: {},
      }),
    );
  }
  for (const [id, amount] of [
    ["ENTRADA", 10],
    ["ALQUILER", 15],
    ["GARANTIA", 40],
    ["MORA", 5],
  ] as const)
    await db.rate.upsert({ where: { id }, create: { id, amount }, update: {} });
  const list = [
    ["Catan", "Estrategia", 3, 4, 90, "Media", "adventure"],
    ["Dixit", "Creatividad", 3, 6, 30, "Fácil", "rental"],
    ["Carcassonne", "Estrategia", 2, 5, 45, "Fácil", "adventure"],
    ["Azul", "Abstracto", 2, 4, 40, "Media", "tables"],
    ["Ticket to Ride", "Familiar", 2, 5, 60, "Fácil", "adventure"],
    ["Pandemic", "Cooperativo", 2, 4, 45, "Media", "tables"],
    ["Codenames", "Fiesta", 4, 8, 20, "Fácil", "rental"],
    ["7 Wonders", "Estrategia", 3, 7, 30, "Media", "events"],
    ["Splendor", "Estrategia", 2, 4, 30, "Fácil", "rental"],
    ["Dobble", "Familiar", 2, 8, 15, "Fácil", "events"],
    ["Kingdomino", "Familiar", 2, 4, 25, "Fácil", "adventure"],
    ["Ajedrez", "Abstracto", 2, 2, 60, "Alta", "tables"],
  ];
  for (const [i, row] of list.entries()) {
    const [name, category, minPlayers, maxPlayers, minutes, difficulty, art] =
      row;
    const id = `game-${i + 1}`;
    await db.game.upsert({
      where: { id },
      create: {
        id,
        name: String(name),
        category: String(category),
        description: `Descubre ${name} en Meeple House. Una partida de ${category.toString().toLowerCase()} para compartir con tu grupo. El equipo te orienta antes de comenzar.`,
        rules:
          "Escucha la explicación inicial, prepara los componentes y respeta los turnos. Consulta el reglamento de la caja para las reglas completas.",
        minPlayers: Number(minPlayers),
        maxPlayers: Number(maxPlayers),
        minutes: Number(minutes),
        difficulty: String(difficulty),
        image: "/art/game-placeholder.svg",
      },
      update: {},
    });
    for (let c = 1; c <= 3; c++) {
      const code = `J${String(i + 1).padStart(2, "0")}-${String(c).padStart(3, "0")}`;
      await db.copy.upsert({
        where: { code },
        create: { gameId: id, code },
        update: {},
      });
    }
  }
  if (cloud) {
    console.log("Catálogo y personal inicializados.");
    return;
  }
  // El seed es idempotente: conserva operaciones previas y no altera fechas existentes.
  if ((await db.booking.count()) === 0) {
    const tomorrow = new Date(Date.now() + DAY);
    tomorrow.setUTCHours(21, 0, 0, 0);
    const states = ["PENDIENTE", "CONFIRMADA", "FINALIZADA"] as const;
    for (let i = 0; i < 3; i++) {
      const start = new Date(tomorrow.getTime() + (i === 2 ? -3 : 0) * DAY),
        end = new Date(start.getTime() + 3 * 3600000);
      const b = await db.booking.create({
        data: {
          code: `MH-10000${i + 1}`,
          clientId: users[0].id,
          tableId: tables[i + 1].id,
          gameId: "game-1",
          start,
          end,
          people: 4,
          total: 40,
          deposit: 20,
          balance: i === 2 ? 0 : 20,
          state: states[i],
        },
      });
      const copy = await db.copy.findUniqueOrThrow({
        where: { code: `J01-00${i + 1}` },
      });
      await db.hold.create({
        data: { bookingId: b.id, copyId: copy.id, start, end, active: i !== 2 },
      });
      await db.payment.createMany({
        data: [
          {
            userId: users[0].id,
            bookingId: b.id,
            kind: "ADELANTO",
            amount: 20,
            state: i ? "VALIDADO" : "PENDIENTE",
            ...(i
              ? {
                  method: "YAPE",
                  receipt: "MH-A1000" + i,
                  validatedById: users[1].id,
                  validatedAt: new Date(),
                }
              : {}),
          },
          {
            userId: users[0].id,
            bookingId: b.id,
            kind: "SALDO",
            amount: 20,
            state: i === 2 ? "VALIDADO" : "PENDIENTE",
            ...(i === 2
              ? {
                  method: "EFECTIVO",
                  receipt: "MH-S1000" + i,
                  validatedById: users[1].id,
                  validatedAt: new Date(),
                }
              : {}),
          },
        ],
      });
      if (i === 2)
        await db.gameSession.create({
          data: {
            bookingId: b.id,
            actualStart: start,
            actualEnd: end,
            uses: {
              create: { copyId: copy.id, deliveredAt: start, returnedAt: end },
            },
          },
        });
    }
  }
  if ((await db.rental.count()) === 0) {
    for (let i = 0; i < 3; i++) {
      const deliveredAt = new Date(
          Date.now() - (i === 1 ? 5 : i === 2 ? 6 : 1) * DAY,
        ),
        dueAt = new Date(deliveredAt.getTime() + 3 * DAY),
        returnedAt = i === 2 ? new Date(dueAt.getTime() - 3600000) : null;
      const copy = await db.copy.findUniqueOrThrow({
        where: { code: `J02-00${i + 1}` },
      });
      const clientId = users[i === 1 ? 3 : 0].id;
      const r = await db.rental.create({
        data: {
          code: `AL-10000${i + 1}`,
          clientId,
          gameId: "game-2",
          copyId: copy.id,
          price: 15,
          deposit: 40,
          lateRate: 5,
          deliveredAt,
          dueAt,
          returnedAt,
          state: i === 2 ? "DEVUELTO" : "ACTIVO",
          guarantee: {
            create: {
              received: 40,
              refundable: 0,
              returned: i === 2 ? 40 : 0,
              settled: i === 2,
            },
          },
        },
      });
      await db.hold.create({
        data: {
          rentalId: r.id,
          copyId: copy.id,
          start: deliveredAt,
          end: dueAt,
          active: i !== 2,
        },
      });
      if (i !== 2)
        await db.copy.update({
          where: { id: copy.id },
          data: { state: "ALQUILADA" },
        });
      await db.payment.createMany({
        data: [
          {
            userId: clientId,
            rentalId: r.id,
            kind: "ALQUILER",
            amount: 15,
            state: "VALIDADO",
            method: "PLIN",
            receipt: "MH-R1000" + i,
            validatedById: users[1].id,
            validatedAt: deliveredAt,
          },
          {
            userId: clientId,
            rentalId: r.id,
            kind: "GARANTIA",
            amount: 40,
            state: "VALIDADO",
            method: "PLIN",
            receipt: "MH-R1000" + i,
            validatedById: users[1].id,
            validatedAt: deliveredAt,
          },
        ],
      });
      if (i === 1)
        await db.incident.create({
          data: {
            rentalId: r.id,
            copyId: copy.id,
            description: "Cliente contactado por devolución vencida.",
            charge: 0,
          },
        });
    }
  }
  for (const [i, name] of [
    "Torneo de Catan",
    "Noche de juegos cooperativos",
    "Aprende a jugar: primera partida",
  ].entries()) {
    const start = new Date(Date.now() + (i + 3) * DAY);
    start.setUTCHours(23, 0, 0, 0);
    await db.event.upsert({
      where: { id: `event-${i + 1}` },
      create: {
        id: `event-${i + 1}`,
        name,
        description:
          i === 0
            ? "Comparte estrategia y compite por el primer lugar. Inscripción individual."
            : "Una mesa abierta para conocer gente y descubrir nuevos juegos. No necesitas experiencia previa.",
        start,
        capacity: i === 0 ? 16 : 12,
        price: i === 0 ? 25 : 0,
        image: "/art/game-placeholder.svg",
      },
      update: {},
    });
  }
  const prior = await db.enrollment.findUnique({
    where: { eventId_userId: { eventId: "event-1", userId: users[0].id } },
  });
  if (!prior) {
    const e = await db.enrollment.create({
      data: { eventId: "event-1", userId: users[0].id },
    });
    await db.payment.create({
      data: {
        userId: users[0].id,
        enrollmentId: e.id,
        kind: "EVENTO",
        amount: 25,
      },
    });
  }
  console.log(
    "Seed listo: 8 mesas, 12 juegos, 36 copias y escenarios por rol.",
  );
}
seed().finally(() => db.$disconnect());
