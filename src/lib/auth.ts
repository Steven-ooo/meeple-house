import { cookies } from "next/headers";
import { randomBytes } from "node:crypto";
import { db } from "./db";
import { AppError } from "./rules";
import { tokenHash } from "./password";
export async function currentUser() {
  const token = (await cookies()).get("mh_session")?.value;
  if (!token) return null;
  const session = await db.authSession.findUnique({
    where: { id: tokenHash(token) },
    include: { user: true },
  });
  return session && session.expiresAt > new Date() && session.user.active
    ? session.user
    : null;
}
export async function requireUser() {
  const user = await currentUser();
  if (!user) throw new AppError("Inicia sesión para continuar.", 401);
  return user;
}
export async function signIn(userId: string) {
  const token = randomBytes(32).toString("hex");
  const jar = await cookies();
  const prior = jar.get("mh_session")?.value;
  if (prior)
    await db.authSession.deleteMany({ where: { id: tokenHash(prior) } });
  await db.authSession.create({
    data: {
      id: tokenHash(token),
      userId,
      expiresAt: new Date(Date.now() + 8 * 3600000),
    },
  });
  jar.set("mh_session", token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.COOKIE_SECURE === "true",
    path: "/",
    maxAge: 8 * 3600,
  });
}
export async function signOut() {
  const jar = await cookies();
  const token = jar.get("mh_session")?.value;
  if (token)
    await db.authSession.deleteMany({ where: { id: tokenHash(token) } });
  jar.delete("mh_session");
}
