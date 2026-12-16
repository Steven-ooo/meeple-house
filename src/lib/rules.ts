export class AppError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}
export const DAY = 86400000;
export const activeBookings = ["PENDIENTE", "CONFIRMADA", "ATENDIDA"] as const;
export function overlaps(a: Date, b: Date, c: Date, d: Date) {
  return a < d && c < b;
}
export function cancellationRefund(start: Date, now: Date, paid: number) {
  return start.getTime() - now.getTime() > DAY ? paid : 0;
}
export function returnSettlement(
  due: Date,
  returned: Date,
  deposit: number,
  rate: number,
  damage: number,
) {
  const days = Math.max(
    0,
    Math.ceil((returned.getTime() - due.getTime()) / DAY),
  );
  const penalty = days * rate;
  const charges = penalty + damage;
  return {
    days,
    penalty,
    deductions: Math.min(deposit, charges),
    refundable: Math.max(0, deposit - charges),
    debt: Math.max(0, charges - deposit),
  };
}
export function limaDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value))
    throw new AppError("Fecha u hora inválida.");
  const d = new Date(value + ":00-05:00");
  if (
    !Number.isFinite(d.getTime()) ||
    new Date(d.getTime() - 5 * 3600000).toISOString().slice(0, 16) !== value
  )
    throw new AppError("Fecha inexistente.");
  return d;
}
export function future(value: string) {
  const d = limaDate(value);
  if (d <= new Date()) throw new AppError("Selecciona una fecha futura.");
  return d;
}
export function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new AppError(message);
}
export const money = (value: unknown) =>
  new Intl.NumberFormat("es-PE", { style: "currency", currency: "PEN" }).format(
    Number(value),
  );
export const dateTime = (value: string | Date) =>
  new Intl.DateTimeFormat("es-PE", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "America/Lima",
  }).format(new Date(value));
