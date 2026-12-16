"use client";
import { useState, useEffect } from "react";
import Link from "next/link";
import { useApp } from "./context";
import {
  PixelModal,
  PixelButton,
  PixelInput,
  PixelSelect,
  PixelBadge,
  Empty,
  PixelTable,
} from "./ui";
import { dateTime, money } from "@/lib/rules";
import type { Snapshot } from "@/lib/data";
type Pay = Snapshot["payments"][number];
function title(p: Pay) {
  return p.rental
    ? p.rental.game.name + " · " + p.rental.code
    : p.booking
      ? "Mesa " + p.booking.table.code + " · " + p.booking.code
      : p.enrollment?.event.name;
}
function groups(all: Pay[]) {
  const map = new Map<string, Pay[]>();
  for (const p of all) {
    const key =
      p.rentalId && p.kind !== "DEUDA"
        ? p.rentalId +
          p.state +
          (p.state === "VALIDADO" ? (p.receipt ?? p.id) : "")
        : p.id;
    const entries = map.get(key) ?? [];
    entries.push(p);
    map.set(key, entries);
  }
  return Array.from(map.values());
}
const amount = (rows: Pay[], refund = false) =>
  rows.reduce(
    (n, p) => n + Number(refund ? (p.refundAmount ?? p.amount) : p.amount),
    0,
  );
export function Payments({ staffMode }: { staffMode: boolean }) {
  const { data } = useApp();
  const [filter, setFilter] = useState(""),
    [id, select] = useState(""),
    [q, search] = useState("");
  useEffect(() => {
    if (staffMode || !location.search.includes("nuevo=")) return;
    const order = sessionStorage.getItem("order");
    const p = data.payments.find(
      (p) =>
        order &&
        [p.bookingId, p.rentalId, p.enrollmentId].includes(order) &&
        p.state === "PENDIENTE" &&
        p.kind !== "SALDO",
    );
    if (p) {
      select(p.id);
      sessionStorage.removeItem("order");
    }
  }, [data.payments, staffMode]);
  const rows = groups(data.payments).filter(
    ([p]) =>
      (!filter || p.state === filter) &&
      [title(p), p.user.name, p.receipt]
        .join(" ")
        .toLowerCase()
        .includes(q.toLowerCase()),
  );
  const active = data.payments.find((p) => p.id === id);
  return (
    <>
      <div className="form-grid">
        <PixelInput
          label="Buscar operación o cliente"
          value={q}
          onChange={(e) => search(e.target.value)}
        />
        <PixelSelect
          label="Estado"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        >
          <option value="">Todos</option>
          {[
            "PENDIENTE",
            "VALIDADO",
            "REEMBOLSO_PENDIENTE",
            "REEMBOLSADO",
            "ANULADO",
          ].map((x) => (
            <option key={x} value={x}>
              {x.replaceAll("_", " ")}
            </option>
          ))}
        </PixelSelect>
      </div>
      <PixelTable head={["Operación", "Importe", "Estado", "Detalle"]}>
        {rows.map((group) => {
          const p = group[0],
            refund = p.state.startsWith("REEMBOL"),
            pending = p.state === "PENDIENTE";
          return (
            <tr key={p.id}>
              <td>
                <b>{title(p)}</b>
                <small>
                  {staffMode && p.user.name + " · "}
                  {group.map((x) => x.kind).join(" + ")}
                </small>
              </td>
              <td>
                {money(amount(group, refund))}
                <small>{p.receipt}</small>
              </td>
              <td>
                <PixelBadge state={p.state} />
                {p.destination && <small>Destino confirmado</small>}
              </td>
              <td>
                {pending &&
                p.kind === "SALDO" &&
                p.booking?.state === "PENDIENTE"
                  ? "Primero el adelanto"
                  : p.state !== "ANULADO" && (
                      <PixelButton
                        className="small"
                        onClick={() => select(p.id)}
                      >
                        {pending
                          ? staffMode
                            ? "Registrar"
                            : "Pagar"
                          : p.state === "REEMBOLSO_PENDIENTE"
                            ? staffMode
                              ? "Gestionar"
                              : p.destination
                                ? "Ver solicitud"
                                : "Solicitar reembolso"
                            : "Ver comprobante"}
                      </PixelButton>
                    )}
              </td>
            </tr>
          );
        })}
      </PixelTable>
      {!rows.length && <Empty text="No hay pagos con estos filtros." />}
      {active && (
        <Checkout p={active} staff={staffMode} close={() => select("")} />
      )}
    </>
  );
}
function Checkout({
  p,
  staff,
  close,
}: {
  p: Pay;
  staff: boolean;
  close: () => void;
}) {
  const { data, mutate, busy } = useApp();
  const [method, set] = useState(""),
    [working, wait] = useState(false),
    [err, error] = useState(""),
    [done, finish] = useState(false);
  const refund = p.state.startsWith("REEMBOL"),
    pending = p.state === "PENDIENTE";
  const rows = groups(data.payments).find((g) => g.some((x) => x.id === p.id))!;
  const total = money(amount(rows, refund));
  async function send(path: string, extra: Record<string, unknown>) {
    wait(true);
    error("");
    if (path === "pay") await new Promise((r) => setTimeout(r, 1200));
    if (await mutate("payments/" + path, { id: p.id, ...extra }, ""))
      finish(true);
    else
      error(
        "No se pudo completar. Revisa el estado del pago y vuelve a intentarlo.",
      );
    wait(false);
  }
  return (
    <PixelModal
      title={
        working
          ? "Procesando…"
          : refund
            ? "Reembolso"
            : pending
              ? "Resumen del pago"
              : "Comprobante interno"
      }
      onClose={() => {
        if (!working) close();
      }}
    >
      <div className="checkout">
        {working ? (
          <div role="status">
            <div className="spinner" />
            Procesando tu operación…
          </div>
        ) : (
          <>
            {done && (
              <strong role="status">
                {refund
                  ? "Operación registrada"
                  : "✓ ¡Pago realizado correctamente!"}
              </strong>
            )}
            <h2>{total}</h2>
            <b>{title(p)}</b>
            {rows.map((x) => (
              <div className="payline" key={x.id}>
                <span>{x.kind}</span>
                <b>{money(refund ? (x.refundAmount ?? x.amount) : x.amount)}</b>
              </div>
            ))}
            {refund && amount(rows) !== amount(rows, true) && (
              <p>
                Pago original: {money(amount(rows))} · Descuento:{" "}
                {money(amount(rows) - amount(rows, true))}
              </p>
            )}
            {pending && !staff && !method && (
              <>
                <p>Selecciona tu método de pago</p>
                <button className="method yape" onClick={() => set("YAPE")}>
                  <b>Yape</b> Billetera digital →
                </button>
                <button className="method" onClick={() => set("TARJETA")}>
                  <b>Tarjeta de crédito o débito</b> Visa o Mastercard →
                </button>
              </>
            )}
            {pending && !staff && method && (
              <>
                <button className="text-link" onClick={() => set("")}>
                  ← Cambiar método
                </button>
                <h3>
                  {method === "YAPE" ? "Pago con Yape" : "Datos de la tarjeta"}
                </h3>
                <div className="form-grid">
                  {(method === "YAPE"
                    ? [
                        ["Número de celular", "999 999 999"],
                        ["Código de Yape", "123456"],
                      ]
                    : [
                        ["Número de tarjeta", "4242 4242 4242 4242"],
                        ["Titular", "Cliente de prueba"],
                        ["Vencimiento", "12/32"],
                        ["CVV", "123"],
                      ]
                  ).map(([label, value]) => (
                    <PixelInput
                      key={label}
                      label={label}
                      readOnly
                      value={value}
                    />
                  ))}
                </div>
                <PixelButton
                  disabled={busy}
                  onClick={() => send("pay", { method })}
                >
                  Pagar {total}
                </PixelButton>
              </>
            )}
            {pending && staff && (
              <>
                <PixelSelect
                  label="Método en el local"
                  value={method}
                  onChange={(e) => set(e.target.value)}
                >
                  <option value="">Seleccionar</option>
                  {["YAPE", "EFECTIVO", "PLIN", "TRANSFERENCIA", "TARJETA"].map(
                    (x) => (
                      <option key={x}>{x}</option>
                    ),
                  )}
                </PixelSelect>
                <PixelButton
                  disabled={!method || busy}
                  onClick={() => send("validate", { method })}
                >
                  Confirmar ingreso
                </PixelButton>
              </>
            )}
            {!pending && (
              <>
                <p>
                  {p.receipt} · {p.method}{" "}
                  {p.validatedAt && dateTime(p.validatedAt)}
                </p>
                <PixelBadge state={p.state} />
              </>
            )}
            {refund && (
              <>
                {p.destination ? (
                  <p>Destino: {p.destination}</p>
                ) : staff ? (
                  <p>Esperando confirmación del cliente.</p>
                ) : (
                  p.state === "REEMBOLSO_PENDIENTE" && (
                    <>
                      <PixelSelect
                        label="Confirma el destino"
                        value={method}
                        onChange={(e) => set(e.target.value)}
                      >
                        <option value="">Elegir destino de prueba</option>
                        <option>Yape • 999 999 999</option>
                        <option>Cuenta bancaria • 0000 1234</option>
                      </PixelSelect>
                      <PixelButton
                        disabled={!method || busy}
                        onClick={() => send("request", { destination: method })}
                      >
                        Solicitar reembolso
                      </PixelButton>
                    </>
                  )
                )}
                {p.reference ? (
                  <p>
                    Referencia: {p.reference} ·{" "}
                    {p.refundedAt && dateTime(p.refundedAt)}
                  </p>
                ) : (
                  staff &&
                  p.destination && (
                    <>
                      <PixelInput
                        label="Referencia de devolución"
                        placeholder="Ej. MH-12345"
                        value={method}
                        onChange={(e) => set(e.target.value)}
                      />
                      <PixelButton
                        disabled={busy || !/^[A-Za-z0-9-]{4,40}$/.test(method)}
                        onClick={() => send("refund", { reference: method })}
                      >
                        Registrar devolución
                      </PixelButton>
                    </>
                  )
                )}
              </>
            )}
            {!pending && !staff && (
              <Link
                className="text-link"
                href={
                  p.booking
                    ? "/cuenta/reservas/" + p.bookingId
                    : p.rental
                      ? "/cuenta/alquileres"
                      : "/cuenta/eventos"
                }
              >
                Ver operación ·{" "}
                {p.booking?.state || p.rental?.state || p.enrollment?.state} →
              </Link>
            )}
            {err && <p role="alert">{err}</p>}
          </>
        )}
        <small>
          Simulación de pago. No se realizarán cargos ni transferencias. Usa
          solo datos de prueba.
        </small>
      </div>
    </PixelModal>
  );
}
