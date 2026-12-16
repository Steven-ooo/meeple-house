import { User, Prisma } from "@prisma/client";
import { db } from "./db";
export const publicUser = {
  id: true,
  name: true,
  email: true,
  phone: true,
  role: true,
  active: true,
} as const;
export async function snapshot(user: User | null) {
  const isStaff = !!user && user.role !== "CLIENTE",
    isAdmin = user?.role === "ADMINISTRADOR";
  const [
    games,
    tables,
    events,
    rates,
    bookings,
    rentals,
    payments,
    enrollments,
    incidents,
    users,
    audits,
  ] = await Promise.all([
    db.game.findMany({
      where: isStaff ? {} : { active: true },
      include: { copies: true },
      orderBy: { name: "asc" },
    }),
    db.table.findMany({ orderBy: { code: "asc" } }),
    db.event.findMany({
      where: isStaff ? {} : { active: true, start: { gt: new Date() } },
      include: {
        _count: {
          select: { enrollments: { where: { state: { not: "CANCELADA" } } } },
        },
      },
      orderBy: { start: "asc" },
    }),
    db.rate.findMany({ orderBy: { id: "asc" } }),
    user
      ? db.booking.findMany({
          where: isStaff ? {} : { clientId: user.id },
          include: {
            table: true,
            game: true,
            client: { select: publicUser },
            session: { include: { uses: { include: { copy: true } } } },
            hold: { include: { copy: { include: { game: true } } } },
          },
          orderBy: { start: "desc" },
        })
      : [],
    user
      ? db.rental.findMany({
          where: isStaff ? {} : { clientId: user.id },
          include: {
            game: true,
            copy: true,
            client: { select: publicUser },
            guarantee: true,
            incidents: true,
          },
          orderBy: { createdAt: "desc" },
        })
      : [],
    user
      ? db.payment.findMany({
          where: isStaff ? {} : { userId: user.id },
          include: {
            user: { select: publicUser },
            booking: { select: { code: true, table: true, state: true } },
            rental: { select: { code: true, game: true, state: true } },
            enrollment: { include: { event: true } },
          },
          orderBy: { createdAt: "desc" },
        })
      : [],
    user
      ? db.enrollment.findMany({
          where: isStaff ? {} : { userId: user.id },
          include: { event: true, user: { select: publicUser } },
          orderBy: { createdAt: "desc" },
        })
      : [],
    user
      ? db.incident.findMany({
          where: isStaff
            ? {}
            : {
                OR: [
                  { rental: { clientId: user.id } },
                  { session: { booking: { clientId: user.id } } },
                ],
              },
          include: {
            copy: true,
            rental: { select: { code: true, game: true, state: true } },
            session: {
              include: {
                booking: { select: { code: true, table: true, state: true } },
              },
            },
          },
          orderBy: { createdAt: "desc" },
        })
      : [],
    isAdmin
      ? db.user.findMany({ select: publicUser, orderBy: { name: "asc" } })
      : [],
    isAdmin
      ? db.audit.findMany({
          include: { user: { select: { name: true } } },
          orderBy: { createdAt: "desc" },
          take: 100,
        })
      : [],
  ]);
  return {
    slides: await db.slide.findMany({
      where: isAdmin ? {} : { active: true },
      orderBy: [{ position: "asc" }, { id: "asc" }],
    }),
    user: user
      ? {
          id: user.id,
          name: user.name,
          email: user.email,
          phone: user.phone,
          role: user.role,
          active: user.active,
        }
      : null,
    games: games.map((g) => ({
      ...g,
      copies: isStaff ? g.copies : g.copies.map((c) => ({ ...c, notes: "" })),
      available: g.copies.filter((c) => c.state === "DISPONIBLE").length,
    })),
    tables,
    events,
    rates,
    bookings,
    rentals,
    payments,
    enrollments,
    incidents,
    users,
    audits,

    serverTime: new Date().toISOString(),
  };
}
type Jsonify<T> = T extends Date
  ? string
  : T extends Prisma.Decimal
    ? string
    : T extends Array<infer U>
      ? Jsonify<U>[]
      : T extends object
        ? { [K in keyof T]: Jsonify<T[K]> }
        : T;
export type Snapshot = Jsonify<Awaited<ReturnType<typeof snapshot>>>;
