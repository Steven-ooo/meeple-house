import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { ZodError } from "zod";
import { db } from "@/lib/db";
import { currentUser, requireUser, signIn, signOut } from "@/lib/auth";
import { hashPassword, verifyPassword } from "@/lib/password";
import { snapshot, publicUser } from "@/lib/data";
import { AppError } from "@/lib/rules";
import * as S from "@/lib/services";
import * as V from "@/lib/validation";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const attempts = new Map<string, { count: number; until: number }>();
function throttle(key: string) {
  const now = Date.now();
  const record = attempts.get(key);
  if (record && record.until > now) {
    if (record.count >= 12)
      throw new AppError("Demasiados intentos. Espera 10 minutos.", 429);
    record.count++;
  } else attempts.set(key, { count: 1, until: now + 600000 });
  if (attempts.size > 5000)
    for (const [k, v] of attempts) if (v.until < now) attempts.delete(k);
}
async function handler(req: NextRequest) {
  try {
    const path = req.nextUrl.pathname.replace("/api/", "");
    if (path === "snapshot" || path === "availability" || path === "expire")
      await S.expire();
    if (req.method === "GET") {
      if (path === "expire") return NextResponse.json({ ok: true });
      if (path === "snapshot")
        return NextResponse.json(await snapshot(await currentUser()), {
          headers: { "Cache-Control": "no-store" },
        });
      if (path === "availability")
        return NextResponse.json(
          await S.availability(
            req.nextUrl.searchParams.get("start") || "",
            Number(req.nextUrl.searchParams.get("people")),
          ),
        );
      throw new AppError("Ruta no encontrada.", 404);
    }
    if (
      req.headers.get("origin") !== (process.env.APP_URL || req.nextUrl.origin)
    )
      throw new AppError("Origen no permitido.", 403);
    if (!req.headers.get("content-type")?.includes("application/json"))
      throw new AppError("Se requiere JSON.", 415);
    const bodyText = await req.text();
    if (bodyText.length > 20000)
      throw new AppError("Solicitud demasiado grande.", 413);
    let body: Record<string, unknown>;
    try {
      body = JSON.parse(bodyText);
    } catch {
      throw new AppError("JSON inválido.");
    }
    if (path === "auth/login") {
      const d = V.loginSchema.parse(body);
      throttle(d.email);
      const user = await db.user.findUnique({ where: { email: d.email } });
      const ok = await verifyPassword(
        d.password,
        user?.passwordHash || (await hashPassword("dummy-password")),
      );
      if (!user?.active || !ok)
        throw new AppError("Correo o contraseña incorrectos.", 401);
      await signIn(user.id);
      return NextResponse.json({ message: "Sesión iniciada." });
    }
    if (path === "auth/register") {
      const d = V.registerSchema.parse(body);
      throttle(d.email);
      const { password, ...data } = d;
      const user = await db.user.create({
        data: { ...data, passwordHash: await hashPassword(password) },
      });
      await signIn(user.id);
      return NextResponse.json({ message: "Cuenta creada." });
    }
    if (path === "auth/logout") {
      await signOut();
      return NextResponse.json({ message: "Sesión cerrada." });
    }
    const u = await requireUser();
    await S.expire();
    let result: unknown;
    const getId = () => V.identifier.parse(body).id;
    switch (path) {
      case "profile": {
        const d = V.registerSchema
          .pick({ name: true, phone: true })
          .parse(body);
        result = await db.user.update({
          where: { id: u.id },
          data: d,
          select: publicUser,
        });
        break;
      }
      case "bookings":
        result = await S.createBooking(u, body);
        break;
      case "bookings/cancel":
        result = await S.cancelBooking(u, getId());
        break;
      case "bookings/no-show":
        result = await S.cancelBooking(u, getId(), true);
        break;
      case "bookings/change":
        result = await S.changeBooking(u, body);
        break;
      case "bookings/arrive":
        result = await S.checkIn(u, getId());
        break;
      case "bookings/finish":
        result = await S.finishSession(u, body);
        break;
      case "sessions/game":
        if (typeof body.gameId !== "string")
          throw new AppError("Selecciona un juego.");
        result = await S.assignSessionGame(u, getId(), body.gameId);
        break;
      case "bookings/extend":
        result = await S.extendSession(u, getId(), Number(body.minutes));
        break;
      case "payments/pay":
        result = await S.validatePayment(u, body, true);
        break;
      case "payments/request":
        result = await S.refundPayment(u, body);
        break;
      case "payments/validate":
        result = await S.validatePayment(u, body);
        break;
      case "payments/refund":
        result = await S.refundPayment(u, body, true);
        break;
      case "rentals":
        result = await S.requestRental(u, getId(), String(body.pickup));
        break;
      case "rentals/deliver":
        result = await S.deliverRental(u, getId());
        break;
      case "rentals/return":
        result = await S.returnRental(u, body);
        break;
      case "rentals/cancel":
        result = await S.cancelRental(u, getId());
        break;
      case "events/enroll":
        result = await S.enroll(u, getId());
        break;
      case "events/cancel":
        result = await S.cancelEnrollment(u, getId());
        break;
      case "incidents/resolve":
        result = await S.resolveIncident(u, getId());
        break;
      default:
        if (path.startsWith("admin/")) {
          const kind = path.split("/")[1];
          if (req.method === "DELETE")
            result = await S.deleteEntity(u, kind, getId());
          else
            result = await S.saveEntity(
              u,
              kind,
              body,
              typeof body.id === "string" ? body.id : undefined,
            );
        } else throw new AppError("Ruta no encontrada.", 404);
    }
    return NextResponse.json({ ok: true, result });
  } catch (e) {
    if (e instanceof ZodError)
      return NextResponse.json(
        {
          error: e.issues
            .map((x) => `${x.path.join(".")}: ${x.message}`)
            .join(" "),
        },
        { status: 400 },
      );
    if (e instanceof AppError)
      return NextResponse.json({ error: e.message }, { status: e.status });
    if (e instanceof Prisma.PrismaClientKnownRequestError) {
      if (e.code === "P2002")
        return NextResponse.json(
          { error: "Ya existe un registro con esos datos." },
          { status: 409 },
        );
      if (e.code === "P2025")
        return NextResponse.json(
          { error: "Registro inexistente." },
          { status: 404 },
        );
      if (e.code === "P2034")
        return NextResponse.json(
          {
            error:
              "Otro usuario modificó la disponibilidad. Intenta nuevamente.",
          },
          { status: 409 },
        );
    }
    console.error(e);
    return NextResponse.json(
      {
        error:
          "No se pudo completar la operación. Revisa la conexión a PostgreSQL.",
      },
      { status: 500 },
    );
  }
}
export const GET = handler;
export const POST = handler;
export const DELETE = handler;
