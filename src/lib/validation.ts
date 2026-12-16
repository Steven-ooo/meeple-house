import { z } from "zod";
const name = z
  .string()
  .trim()
  .min(2, "Escribe al menos 2 caracteres.")
  .max(120);
const id = z.string().min(1, "Selecciona una opción.").max(80);
const money = z.coerce.number().min(0).max(100000).multipleOf(0.01);
export const loginSchema = z.object({
  email: z.email("Correo inválido.").toLowerCase(),
  password: z.string().min(1).max(128),
});
export const registerSchema = loginSchema.extend({
  name,
  phone: z.string().regex(/^\d{9}$/, "Usa un teléfono de 9 dígitos."),
  password: z.string().min(10, "Usa al menos 10 caracteres.").max(128),
});
export const bookingSchema = z.object({
  tableId: id,
  gameId: z.string().optional(),
  gameIds: z.array(id).max(3).optional(),
  start: z.string(),
  people: z.coerce.number().int().min(1).max(8),
});
export const gameSchema = z
  .object({
    name,
    description: z.string().min(10).max(3000),
    rules: z.string().max(3000).default(""),
    image: z
      .string()
      .regex(/^(?:\/art\/[a-zA-Z0-9_.-]+|https:\/\/[a-zA-Z0-9.-]+\/[^"()\s]+)$/)
      .default("/art/game-placeholder.svg"),
    category: name,
    minPlayers: z.coerce.number().int().min(1).max(30),
    maxPlayers: z.coerce.number().int().min(1).max(30),
    minutes: z.coerce.number().int().min(5).max(720),
    difficulty: z.enum(["Fácil", "Media", "Alta"]),
    local: z.boolean(),
    rentable: z.boolean(),
    active: z.boolean().default(true),
  })
  .refine((d) => d.minPlayers <= d.maxPlayers, {
    message: "El máximo debe ser mayor o igual al mínimo.",
    path: ["maxPlayers"],
  });
export const eventSchema = z.object({
  name,
  description: z.string().min(10).max(3000),
  start: z.string(),
  capacity: z.coerce.number().int().min(1).max(500),
  price: money,
  active: z.boolean().default(true),
});
export const returnSchema = z
  .object({
    id,
    damage: money,
    description: z.string().max(2000).default(""),
    lost: z.boolean().default(false),
  })
  .refine((d) => (d.damage === 0 && !d.lost) || d.description.length >= 5, {
    message: "Describe el daño o la pérdida.",
    path: ["description"],
  });
export const paymentSchema = z.object({
  id,
  method: z.enum(["YAPE", "PLIN", "TRANSFERENCIA", "EFECTIVO", "TARJETA"]),
});
export const identifier = z.object({ id });
export const tableSchema = z.object({
  code: z.string().regex(/^M\d{2}$/),
  capacity: z.coerce.number().int().min(1).max(8),
  active: z.boolean(),
});
export const copySchema = z.object({
  gameId: id,
  code: z.string().regex(/^[A-Z0-9-]{3,30}$/),
  state: z.enum(["DISPONIBLE", "REVISION", "INACTIVA"]),
  notes: z.string().max(1000).default(""),
});
export const userSchema = z.object({
  name,
  email: z.email().toLowerCase(),
  phone: z.string().regex(/^\d{9}$/),
  role: z.enum(["CLIENTE", "RECEPCIONISTA", "ADMINISTRADOR"]),
  active: z.boolean(),
  password: z.string().max(128).optional(),
});
export const rateSchema = z.object({
  id: z.enum(["ENTRADA", "ALQUILER", "GARANTIA", "MORA"]),
  amount: money,
});

export const slideSchema = z.object({
  name: name.max(24),
  accent: name.max(24),
  tag: name.max(55),
  text: name.max(130),
  cta: name.max(30),
  href: z.enum([
    "/reservar",
    "/juegos",
    "/alquileres",
    "/eventos",
    "/nosotros",
  ]),
  image: z
    .string()
    .max(1024)
    .regex(/^(?:\/art\/[a-zA-Z0-9_.-]+|https:\/\/[a-zA-Z0-9.-]+\/[^"()\s]+)$/),
  position: z.coerce.number().int().min(1).max(100),
  active: z.boolean(),
});
export const refundRequest = identifier.extend({
  destination: z.enum(["Yape • 999 999 999", "Cuenta bancaria • 0000 1234"]),
});
export const refundDone = identifier.extend({
  reference: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9-]{4,40}$/),
});
