"use client";
import { Payments } from "./payments";
import Link from "next/link";
import { useState, ReactNode } from "react";
import { useApp } from "./context";
import {
  PixelButton,
  PixelWindow,
  PixelCard,
  PixelBadge,
  PixelTable,
  PixelModal,
  PixelInput,
  PixelSelect,
  Empty,
  SectionTitle,
} from "./ui";
import { money, dateTime, returnSettlement } from "@/lib/rules";
import type { Snapshot } from "@/lib/data";
type Booking = Snapshot["bookings"][number];
type Rental = Snapshot["rentals"][number];
type Modal = {
  title: string;
  path: string;
  body: Record<string, unknown>;
  mode?: "return" | "finish" | "extend" | "change" | "game";
  description?: string;
};
const items = [
  ["", "Resumen"],
  ["reservas", "Reservas"],
  ["alquileres", "Alquileres"],
  ["pagos", "Pagos"],
  ["eventos", "Eventos"],
  ["historial", "Historial"],
  ["perfil", "Mi perfil"],
];
const staffItems = [
  ["", "Resumen"],
  ["reservas", "Reservas"],
  ["sesiones", "Sesiones activas"],
  ["mesas", "Mesas"],
  ["alquileres", "Alquileres"],
  ["pagos", "Pagos"],
  ["garantias", "Garantías"],
  ["incidencias", "Incidencias"],
  ["inscripciones", "Inscripciones"],
];
const adminItems = [
  ["anuncios", "Anuncios"],
  ["juegos", "Juegos"],
  ["copias", "Copias físicas"],
  ["eventos", "Eventos"],
  ["usuarios", "Usuarios y personal"],
  ["tarifas", "Tarifas"],
  ["reportes", "Reportes"],
  ["auditoria", "Auditoría"],
];
export function PixelSidebar({
  section,
  staffMode,
}: {
  section: string;
  staffMode: boolean;
}) {
  const { data } = useApp();
  const base = staffMode ? "/gestion" : "/cuenta";
  return (
    <aside className="pixel-sidebar">
      <div className="player-card">
        <span className="player-token">♟</span>
        <div>
          <b>{data.user?.name}</b>
          <small>{data.user?.role}</small>
        </div>
      </div>
      <nav aria-label="Panel personal">
        {(staffMode ? staffItems : items).map(([s, t], i) => (
          <Link
            key={s}
            href={base + (s ? "/" + s : "")}
            className={section === s ? "selected" : ""}
          >
            <span>{String(i + 1).padStart(2, "0")}</span>
            {t}
          </Link>
        ))}
        {staffMode && data.user?.role === "ADMINISTRADOR" && (
          <>
            <div className="sidebar-label">ADMINISTRACIÓN</div>
            {adminItems.map(([s, t]) => (
              <Link
                key={s}
                href={base + "/" + s}
                className={section === s ? "selected" : ""}
              >
                {t}
              </Link>
            ))}
          </>
        )}
      </nav>
      {data.user?.role !== "CLIENTE" && !staffMode && (
        <Link className="pixel-button secondary full" href="/gestion">
          PANEL OPERATIVO →
        </Link>
      )}
    </aside>
  );
}
function OperationModal({ modal, close }: { modal: Modal; close: () => void }) {
  const { data, mutate, busy } = useApp();
  const [damage, setDamage] = useState("0"),
    [description, setDescription] = useState(""),
    [lost, setLost] = useState(false),
    [minutes, setMinutes] = useState(30),
    [gameId, setGameId] = useState(
      data.games.find((g) => g.active && g.local)?.id || "",
    );
  const booking = data.bookings.find((b) => b.id === modal.body.id);
  const [start, setStart] = useState(
      booking
        ? new Date(new Date(booking.start).getTime() - 5 * 3600000)
            .toISOString()
            .slice(0, 16)
        : "",
    ),
    [tableId, setTableId] = useState(booking?.tableId || "");
  const rental = data.rentals.find((r) => r.id === modal.body.id);
  const settlement = rental?.dueAt
    ? returnSettlement(
        new Date(rental.dueAt),
        new Date(),
        Number(rental.deposit),
        Number(rental.lateRate),
        Number(damage) || 0,
      )
    : null;
  return (
    <PixelModal title={modal.title} onClose={close}>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const extra =
            modal.mode === "return" || modal.mode === "finish"
              ? { damage: Number(damage), description, lost }
              : modal.mode === "extend"
                ? { minutes }
                : modal.mode === "game"
                  ? { gameId }
                  : modal.mode === "change"
                    ? {
                        start,
                        tableId,
                        people: booking?.people,
                        gameIds: booking?.hold.map((h) => h.copy.gameId),
                      }
                    : {};
          if (
            await mutate(
              modal.path,
              { ...modal.body, ...extra },
              "Operación guardada.",
            )
          )
            close();
        }}
      >
        <p>
          {modal.description ||
            "Confirma esta operación. El cambio quedará registrado en el historial."}
        </p>
        {(modal.mode === "return" || modal.mode === "finish") && (
          <>
            <PixelInput
              label="Cargo por daño o pérdida (S/)"
              type="number"
              min="0"
              max="100000"
              step="0.01"
              value={damage}
              required
              onChange={(e) => setDamage(e.target.value)}
            />
            <label className="field">
              <span>Observaciones / incidencia</span>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Deja vacío si se recibió completo y sin daños."
              />
            </label>
            {modal.mode === "return" && (
              <label className="check">
                <input
                  type="checkbox"
                  checked={lost}
                  onChange={(e) => setLost(e.target.checked)}
                />
                Pérdida: dejar copia inactiva
              </label>
            )}
            {settlement && (
              <dl className="summary">
                <dt>Días de retraso</dt>
                <dd>{settlement.days}</dd>
                <dt>Penalización</dt>
                <dd>{money(settlement.penalty)}</dd>
                <dt>Garantía reembolsable</dt>
                <dd>{money(settlement.refundable)}</dd>
                <dt>Deuda adicional</dt>
                <dd>{money(settlement.debt)}</dd>
              </dl>
            )}
          </>
        )}
        {modal.mode === "game" && (
          <PixelSelect
            label="Juego a entregar"
            value={gameId}
            onChange={(e) => setGameId(e.target.value)}
          >
            {data.games
              .filter((g) => g.local && g.active)
              .map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
          </PixelSelect>
        )}
        {modal.mode === "extend" && (
          <PixelInput
            label="Minutos adicionales (sin cargo en el prototipo)"
            type="number"
            min="15"
            max="180"
            value={minutes}
            onChange={(e) => setMinutes(Number(e.target.value))}
          />
        )}{" "}
        {modal.mode === "change" && (
          <>
            <PixelInput
              label="Nuevo inicio · Lima"
              type="datetime-local"
              value={start}
              onChange={(e) => setStart(e.target.value)}
              required
            />
            <PixelSelect
              label="Nueva mesa"
              value={tableId}
              onChange={(e) => setTableId(e.target.value)}
            >
              {data.tables
                .filter((t) => t.capacity >= (booking?.people || 1) && t.active)
                .map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.code} · {t.capacity} personas
                  </option>
                ))}
            </PixelSelect>
            <p>
              La disponibilidad se verifica al guardar. Se conserva la cantidad
              de personas y los importes.
            </p>
          </>
        )}
        <div className="actions">
          <PixelButton type="button" className="secondary" onClick={close}>
            VOLVER
          </PixelButton>
          <PixelButton disabled={busy}>
            {busy ? "GUARDANDO…" : "CONFIRMAR"}
          </PixelButton>
        </div>
      </form>
    </PixelModal>
  );
}
function Bookings({
  rows,
  staffMode,
  open,
}: {
  rows: Booking[];
  staffMode: boolean;
  open: (m: Modal) => void;
}) {
  if (!rows.length)
    return (
      <Empty
        text="No hay reservas en esta sección."
        href="/reservar"
        label="Reservar una mesa"
      />
    );
  return (
    <div className="record-list">
      {rows.map((b) => (
        <PixelCard key={b.id} className="record">
          <header>
            <div>
              <Link
                className="operation-code"
                href={`${staffMode ? "/gestion" : "/cuenta"}/reservas/${b.id}`}
              >
                {b.code}
              </Link>
              <h3>
                {b.table.code} · {b.people} personas
              </h3>
            </div>
            <PixelBadge state={b.state} />
          </header>
          <div className="record-info">
            <p>
              {dateTime(b.start)}
              <br />
              <span className="muted">Hasta {dateTime(b.end)}</span>
            </p>
            <p>
              {staffMode
                ? b.client.name
                : b.hold.map((h) => h.copy.game.name).join(", ") ||
                  "Juego a elegir"}
              <br />
              <span className="muted">
                {b.hold.map((h) => h.copy.code).join(", ") ||
                  "Sin copia asignada"}
              </span>
            </p>
            <p>
              Total <b>{money(b.total)}</b>
              <br />
              <span className="muted">Saldo {money(b.balance)}</span>
            </p>
          </div>
          {b.session && (
            <p className="muted">
              Llegada: {dateTime(b.session.actualStart)}{" "}
              {b.session.actualEnd &&
                ` · Finalizó: ${dateTime(b.session.actualEnd)}`}
            </p>
          )}
          <div className="actions small-actions">
            {["PENDIENTE", "CONFIRMADA"].includes(b.state) && (
              <>
                <button
                  className="text-link danger"
                  onClick={() =>
                    open({
                      title: "Cancelar reserva",
                      path: "bookings/cancel",
                      body: { id: b.id },
                      description:
                        "Con más de 24 horas, el adelanto validado queda pendiente de reembolso. Con 24 horas o menos, no es reembolsable.",
                    })
                  }
                >
                  Cancelar
                </button>
                {staffMode && (
                  <>
                    <PixelButton
                      className="secondary small"
                      onClick={() =>
                        open({
                          title: "Reprogramar reserva",
                          path: "bookings/change",
                          body: { id: b.id },
                          mode: "change",
                        })
                      }
                    >
                      Reprogramar
                    </PixelButton>
                    <button
                      className="text-link"
                      onClick={() =>
                        open({
                          title: "Registrar no asistencia",
                          path: "bookings/no-show",
                          body: { id: b.id },
                        })
                      }
                    >
                      No asistió
                    </button>
                  </>
                )}
                {b.state === "PENDIENTE" && (
                  <Link
                    className="pixel-button secondary small"
                    href={staffMode ? "/gestion/pagos" : "/cuenta/pagos"}
                  >
                    Ver pago
                  </Link>
                )}
              </>
            )}
            {staffMode && b.state === "CONFIRMADA" && (
              <PixelButton
                className="small"
                onClick={() =>
                  open({
                    title: "Registrar llegada",
                    path: "bookings/arrive",
                    body: { id: b.id },
                    description:
                      "Se requiere saldo validado y estar dentro del horario reservado. Se registrará la entrega del juego asignado.",
                  })
                }
              >
                Registrar llegada
              </PixelButton>
            )}
            {staffMode && b.state === "ATENDIDA" && (
              <>
                <PixelButton
                  className="small"
                  onClick={() =>
                    open({
                      title: "Finalizar sesión",
                      path: "bookings/finish",
                      body: { id: b.id },
                      mode: "finish",
                    })
                  }
                >
                  Finalizar sesión
                </PixelButton>
                <button
                  className="text-link"
                  onClick={() =>
                    open({
                      title: "Extender sesión",
                      path: "bookings/extend",
                      body: { id: b.id },
                      mode: "extend",
                    })
                  }
                >
                  Extender
                </button>
                <button
                  className="text-link"
                  onClick={() =>
                    open({
                      title: "Entregar / cambiar juego",
                      path: "sessions/game",
                      body: { id: b.id },
                      mode: "game",
                      description:
                        "Confirma que recibiste todos los juegos anteriores en buen estado. Se asignará una copia disponible del nuevo juego.",
                    })
                  }
                >
                  Entregar juego
                </button>
              </>
            )}
          </div>
        </PixelCard>
      ))}
    </div>
  );
}
function Rentals({
  rows,
  staffMode,
  open,
}: {
  rows: Rental[];
  staffMode: boolean;
  open: (m: Modal) => void;
}) {
  if (!rows.length)
    return (
      <Empty text="No hay alquileres en esta sección." href="/alquileres" />
    );
  return (
    <div className="record-list">
      {rows.map((r) => (
        <PixelCard key={r.id} className="record">
          <header>
            <div>
              <span className="operation-code">{r.code}</span>
              <h3>{r.game.name}</h3>
            </div>
            <PixelBadge
              state={
                r.state === "ACTIVO" &&
                r.dueAt &&
                new Date(r.dueAt) < new Date()
                  ? "VENCIDO"
                  : r.state
              }
            />
          </header>
          <div className="record-info">
            <p>
              {staffMode ? r.client.name : "Copia asignada"}
              <br />
              <b>{r.copy?.code || "Por asignar al entregar"}</b>
            </p>
            <p>
              Devolución límite
              <br />
              <b>{r.dueAt ? dateTime(r.dueAt) : "3 días desde la entrega"}</b>
            </p>
            <p>
              Alquiler {money(r.price)}
              <br />
              Garantía {money(r.deposit)}
            </p>
          </div>
          {r.pickup && (
            <p>
              Recojo: {dateTime(r.pickup)} –{" "}
              {dateTime(new Date(Date.parse(r.pickup) + 10800000))}
            </p>
          )}
          {r.state === "SOLICITADO" && r.expires && (
            <p>Paga antes del {dateTime(r.expires)} para confirmar.</p>
          )}{" "}
          {r.state === "NO_RECOGIDO" && (
            <p>Plazo vencido · Consulta tu reembolso en Pagos.</p>
          )}
          {(r.returnedAt || r.state === "PERDIDO") && (
            <div className="notice">
              {r.returnedAt
                ? "Devuelto: " + dateTime(r.returnedAt)
                : "Pérdida registrada"}{" "}
              · Mora: {money(r.penalty)} · Garantía por devolver:{" "}
              {money(r.guarantee?.settled ? 0 : r.guarantee?.refundable || 0)} ·
              Deuda: {money(r.debt)}
            </div>
          )}
          <div className="actions small-actions">
            {["SOLICITADO", "RESERVADO"].includes(r.state) && (
              <>
                <Link
                  className="pixel-button secondary small"
                  href={staffMode ? "/gestion/pagos" : "/cuenta/pagos"}
                >
                  Ver pagos
                </Link>
                {staffMode && r.state === "RESERVADO" && (
                  <PixelButton
                    className="small"
                    onClick={() =>
                      open({
                        title: "Entregar juego",
                        path: "rentals/deliver",
                        body: { id: r.id },
                        description:
                          "Verifica la copia reservada. Los 3 días empiezan al confirmar la entrega.",
                      })
                    }
                  >
                    Entregar copia
                  </PixelButton>
                )}
                <button
                  className="text-link danger"
                  onClick={() =>
                    open({
                      title: "Cancelar solicitud",
                      path: "rentals/cancel",
                      body: { id: r.id },
                    })
                  }
                >
                  Cancelar
                </button>
              </>
            )}
            {staffMode && r.state === "ACTIVO" && (
              <PixelButton
                className="small"
                onClick={() =>
                  open({
                    title: "Devolución o pérdida",
                    path: "rentals/return",
                    body: { id: r.id },
                    mode: "return",
                  })
                }
              >
                Devolución o pérdida
              </PixelButton>
            )}
          </div>
        </PixelCard>
      ))}
    </div>
  );
}
function Enrollments({
  staffMode,
  open,
}: {
  staffMode: boolean;
  open: (m: Modal) => void;
}) {
  const { data } = useApp();
  return (
    <>
      {!data.enrollments.length ? (
        <Empty text="Todavía no hay inscripciones." href="/eventos" />
      ) : (
        <PixelTable
          head={["Evento", "Participante", "Fecha", "Estado", "Acción"]}
        >
          {data.enrollments.map((e) => (
            <tr key={e.id}>
              <td>{e.event.name}</td>
              <td>{e.user.name}</td>
              <td>{dateTime(e.event.start)}</td>
              <td>
                <PixelBadge state={e.state} />
              </td>
              <td>
                {e.state === "PENDIENTE" && (
                  <Link
                    className="text-link"
                    href={staffMode ? "/gestion/pagos" : "/cuenta/pagos"}
                  >
                    Ver pago
                  </Link>
                )}
                {e.state !== "CANCELADA" &&
                  new Date(e.event.start) > new Date() && (
                    <button
                      className="text-link danger"
                      onClick={() =>
                        open({
                          title: "Cancelar inscripción",
                          path: "events/cancel",
                          body: { id: e.id },
                          description:
                            "La plaza se libera y el pago validado queda pendiente de reembolso completo.",
                        })
                      }
                    >
                      Cancelar
                    </button>
                  )}
              </td>
            </tr>
          ))}
        </PixelTable>
      )}
    </>
  );
}
type Field = {
  key: string;
  label: string;
  type?: string;
  options?: { value: string; label: string }[];
};
function EntityEditor({
  kind,
  record,
  close,
}: {
  kind: string;
  record?: Record<string, unknown>;
  close: () => void;
}) {
  const { data, mutate, busy } = useApp();
  const fieldMap: Record<string, Field[]> = {
    slides: [
      { key: "name", label: "Titular (24 caracteres)" },
      { key: "accent", label: "Segunda línea destacada" },
      { key: "tag", label: "Antetítulo" },
      { key: "text", label: "Mensaje", type: "textarea" },
      { key: "image", label: "Imagen · enlace HTTPS o /art/" },
      { key: "cta", label: "Texto del botón" },
      {
        key: "href",
        label: "Destino",
        options: [
          "/juegos",
          "/alquileres",
          "/reservar",
          "/eventos",
          "/nosotros",
        ].map((value) => ({ value, label: value })),
      },
      { key: "position", label: "Orden", type: "number" },
      { key: "active", label: "Visible", type: "checkbox" },
    ],
    games: [
      { key: "name", label: "Nombre" },
      { key: "description", label: "Descripción", type: "textarea" },
      { key: "rules", label: "Reglas generales", type: "textarea" },
      { key: "image", label: "Imagen · enlace HTTPS o /art/" },
      { key: "category", label: "Categoría" },
      { key: "minPlayers", label: "Mínimo de jugadores", type: "number" },
      { key: "maxPlayers", label: "Máximo de jugadores", type: "number" },
      { key: "minutes", label: "Duración (minutos)", type: "number" },
      {
        key: "difficulty",
        label: "Dificultad",
        options: ["Fácil", "Media", "Alta"].map((x) => ({
          value: x,
          label: x,
        })),
      },
      { key: "local", label: "Disponible para el local", type: "checkbox" },
      { key: "rentable", label: "Disponible para alquiler", type: "checkbox" },
      { key: "active", label: "Activo", type: "checkbox" },
    ],
    events: [
      { key: "name", label: "Nombre" },
      { key: "description", label: "Descripción", type: "textarea" },
      { key: "start", label: "Fecha y hora de Lima", type: "datetime-local" },
      { key: "capacity", label: "Capacidad máxima", type: "number" },
      { key: "price", label: "Precio (S/)", type: "number" },
      { key: "active", label: "Activo", type: "checkbox" },
    ],
    tables: [
      { key: "code", label: "Código (M01)" },
      { key: "capacity", label: "Capacidad", type: "number" },
      { key: "active", label: "Operativa", type: "checkbox" },
    ],
    copies: [
      {
        key: "gameId",
        label: "Juego",
        options: data.games.map((g) => ({ value: g.id, label: g.name })),
      },
      { key: "code", label: "Código único" },
      {
        key: "state",
        label: "Estado",
        options: ["DISPONIBLE", "REVISION", "INACTIVA"].map((x) => ({
          value: x,
          label: x,
        })),
      },
      { key: "notes", label: "Observaciones", type: "textarea" },
    ],
    users: [
      { key: "name", label: "Nombre" },
      { key: "email", label: "Correo", type: "email" },
      { key: "phone", label: "Teléfono de 9 dígitos" },
      {
        key: "role",
        label: "Rol",
        options: ["CLIENTE", "RECEPCIONISTA", "ADMINISTRADOR"].map((x) => ({
          value: x,
          label: x,
        })),
      },
      {
        key: "password",
        label: record
          ? "Nueva contraseña (opcional)"
          : "Contraseña (mínimo 10 caracteres)",
        type: "password",
      },
      { key: "active", label: "Activo", type: "checkbox" },
    ],
    rates: [
      {
        key: "id",
        label: "Concepto",
        options: data.rates.map((r) => ({ value: r.id, label: r.id })),
      },
      { key: "amount", label: "Importe (S/)", type: "number" },
    ],
  };
  const defaults: Record<string, unknown> = {
    active: true,
    local: true,
    rentable: true,
    position: 1,
    image: kind === "slides" ? "/art/club.webp" : "/art/game-placeholder.svg",
    minPlayers: 2,
    maxPlayers: 4,
    minutes: 30,
    price: 0,
    capacity: 4,
    ...record,
  };
  if (record?.start)
    defaults.start = new Date(
      new Date(String(record.start)).getTime() - 5 * 3600000,
    )
      .toISOString()
      .slice(0, 16);
  return (
    <PixelModal
      title={record ? "Editar registro" : "Nuevo registro"}
      onClose={close}
    >
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          const payload: Record<string, unknown> = {};
          for (const field of fieldMap[kind])
            payload[field.key] =
              field.type === "checkbox" ? f.has(field.key) : f.get(field.key);
          if (record?.id) payload.id = record.id;
          if (kind === "users" && !payload.password) delete payload.password;
          if (await mutate(`admin/${kind}`, payload, "Registro guardado."))
            close();
        }}
      >
        <div className="form-grid">
          {fieldMap[kind].map((field) =>
            field.type === "checkbox" ? (
              <label key={field.key} className="check">
                <input
                  name={field.key}
                  type="checkbox"
                  defaultChecked={!!defaults[field.key]}
                />
                {field.label}
              </label>
            ) : field.type === "textarea" ? (
              <label key={field.key} className="field wide">
                <span>{field.label}</span>
                <textarea
                  name={field.key}
                  defaultValue={String(defaults[field.key] || "")}
                  required={field.key === "description"}
                />
              </label>
            ) : field.options ? (
              <PixelSelect
                key={field.key}
                label={field.label}
                name={field.key}
                defaultValue={String(
                  defaults[field.key] || field.options[0]?.value || "",
                )}
              >
                {field.options.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </PixelSelect>
            ) : (
              <PixelInput
                key={field.key}
                label={field.label}
                name={field.key}
                type={field.type || "text"}
                step={
                  ["price", "amount"].includes(field.key) ? "0.01" : undefined
                }
                min={field.type === "number" ? 0 : undefined}
                defaultValue={String(defaults[field.key] ?? "")}
                required={field.key !== "password" || !record}
              />
            ),
          )}
        </div>
        <PixelButton disabled={busy}>
          {busy ? "GUARDANDO…" : "GUARDAR CAMBIOS"}
        </PixelButton>
      </form>
    </PixelModal>
  );
}
function Manage({ section }: { section: string }) {
  const { data, mutate } = useApp();
  const [edit, setEdit] = useState<Record<string, unknown> | null | undefined>(
      undefined,
    ),
    [remove, setRemove] = useState<string | null>(null);
  const map: Record<string, string> = {
    anuncios: "slides",
    juegos: "games",
    copias: "copies",
    mesas: "tables",
    eventos: "events",
    usuarios: "users",
    tarifas: "rates",
  };
  const kind = map[section];
  const rows: Record<string, unknown>[] =
    section === "anuncios"
      ? data.slides
      : section === "juegos"
        ? data.games
        : section === "copias"
          ? data.games.flatMap((g) =>
              g.copies.map((c) => ({ ...c, gameName: g.name })),
            )
          : section === "mesas"
            ? data.tables
            : section === "eventos"
              ? data.events
              : section === "usuarios"
                ? data.users
                : data.rates;
  return (
    <>
      <div className="actions toolbar">
        {section !== "tarifas" && (
          <PixelButton onClick={() => setEdit(null)}>
            + NUEVO REGISTRO
          </PixelButton>
        )}
        <span className="muted">
          {rows.length} registros · eliminación mediante desactivación
        </span>
      </div>
      <PixelTable head={["Registro", "Detalle", "Estado", "Acciones"]}>
        {rows.map((r) => (
          <tr key={String(r.id)}>
            <td>
              <b>{String(r.name || r.code || r.id)}</b>
              <small>{String(r.email || r.gameName || "")}</small>
            </td>
            <td>
              {section === "anuncios"
                ? String(r.position) + " · " + String(r.cta)
                : section === "juegos"
                  ? `${r.minPlayers}–${r.maxPlayers} jugadores · ${r.minutes} min`
                  : section === "eventos"
                    ? `${dateTime(String(r.start))} · ${r.capacity} plazas · ${money(r.price)}`
                    : section === "mesas"
                      ? `${r.capacity} personas`
                      : section === "usuarios"
                        ? String(r.role)
                        : section === "tarifas"
                          ? money(r.amount)
                          : String(r.notes || "Sin observaciones")}
            </td>
            <td>
              <PixelBadge
                state={String(r.state || (r.active ? "ACTIVO" : "INACTIVO"))}
              />
            </td>
            <td>
              <button className="text-link" onClick={() => setEdit(r)}>
                Editar
              </button>
              {section !== "tarifas" && (
                <button
                  className="text-link danger"
                  onClick={() => setRemove(String(r.id))}
                >
                  Desactivar
                </button>
              )}
            </td>
          </tr>
        ))}
      </PixelTable>
      {edit !== undefined && (
        <EntityEditor
          kind={kind}
          record={edit || undefined}
          close={() => setEdit(undefined)}
        />
      )}{" "}
      {remove && (
        <PixelModal title="Desactivar registro" onClose={() => setRemove(null)}>
          <p>
            Se conserva el historial.{" "}
            {kind === "events" &&
              "Si el evento es futuro, se cancelarán sus inscripciones y se habilitarán los reembolsos."}
          </p>
          <PixelButton
            onClick={async () => {
              if (
                await mutate(
                  `admin/${kind}`,
                  { id: remove },
                  "Registro desactivado.",
                  "DELETE",
                )
              )
                setRemove(null);
            }}
          >
            CONFIRMAR
          </PixelButton>
        </PixelModal>
      )}
    </>
  );
}
export function Dashboard({
  section = "",
  id,
  staffMode = false,
}: {
  section?: string;
  id?: string;
  staffMode?: boolean;
}) {
  const { data, mutate, busy } = useApp();
  const [modal, setModal] = useState<Modal | null>(null),
    [query, setQuery] = useState("");
  if (!data.user)
    return (
      <Empty
        text="Inicia sesión para consultar tu panel."
        href="/acceso"
        label="Iniciar sesión"
      />
    );
  if (staffMode && data.user.role === "CLIENTE")
    return (
      <Empty text="Esta sección es exclusiva del personal." href="/cuenta" />
    );
  const isAdmin = data.user.role === "ADMINISTRADOR";
  if (staffMode && adminItems.some(([s]) => s === section) && !isAdmin)
    return (
      <Empty
        text="Esta sección requiere acceso de administrador."
        href="/gestion"
      />
    );
  const matches = (s: string) => s.toLowerCase().includes(query.toLowerCase());
  const filtered = data.bookings.filter(
    (b) =>
      (!id || b.id === id) &&
      matches(b.code + " " + b.client.name + " " + b.table.code),
  );
  const rents = data.rentals.filter((r) =>
    matches(r.code + " " + r.game.name + " " + r.client.name),
  );
  const today = new Date().toLocaleDateString("en-CA", {
    timeZone: "America/Lima",
  });
  const todays = filtered.filter(
    (b) =>
      new Date(b.start).toLocaleDateString("en-CA", {
        timeZone: "America/Lima",
      }) === today,
  );
  const revenue = data.payments
    .filter(
      (p) =>
        (p.state === "VALIDADO" || p.refundAmount !== null) &&
        p.kind !== "GARANTIA",
    )
    .reduce((n, p) => n + Number(p.amount) - Number(p.refundAmount), 0);
  let content: ReactNode;
  let title =
    (staffMode ? [...staffItems, ...adminItems] : items).find(
      ([s]) => s === section,
    )?.[1] || "Panel";
  if (!section) {
    title = staffMode ? "El tablero de hoy" : "Tu espacio de juego";
    content = (
      <>
        <div className="metric-grid">
          <PixelCard>
            <span>{staffMode ? "Reservas para hoy" : "Reservas activas"}</span>
            <b>
              {staffMode
                ? todays.length
                : data.bookings.filter((b) =>
                    ["PENDIENTE", "CONFIRMADA", "ATENDIDA"].includes(b.state),
                  ).length}
            </b>
            <Link href={staffMode ? "/gestion/reservas" : "/cuenta/reservas"}>
              Ver reservas →
            </Link>
          </PixelCard>
          <PixelCard>
            <span>Alquileres activos</span>
            <b>
              {
                data.rentals.filter((r) =>
                  ["ACTIVO", "RESERVADO"].includes(r.state),
                ).length
              }
            </b>
            <Link
              href={staffMode ? "/gestion/alquileres" : "/cuenta/alquileres"}
            >
              Ver alquileres →
            </Link>
          </PixelCard>
          <PixelCard>
            <span>Pagos pendientes</span>
            <b>
              {
                data.payments.filter(
                  (p) => p.state === "PENDIENTE" && p.kind !== "GARANTIA",
                ).length
              }
            </b>
            <Link href={staffMode ? "/gestion/pagos" : "/cuenta/pagos"}>
              Ver pagos →
            </Link>
          </PixelCard>
          <PixelCard>
            <span>{staffMode ? "Ingresos validados" : "Mis eventos"}</span>
            <b>
              {staffMode
                ? money(revenue)
                : data.enrollments.filter((e) => e.state !== "CANCELADA")
                    .length}
            </b>
            <small>
              {staffMode ? "Excluye garantías" : "Inscripciones registradas"}
            </small>
          </PixelCard>
        </div>
        <div className="section-heading compact">
          <h2>{staffMode ? "Reservas del día" : "Mis próximas partidas"}</h2>
          <Link className="text-link" href="/reservar">
            + Nueva reserva
          </Link>
        </div>
        <Bookings
          rows={
            staffMode
              ? todays
              : filtered
                  .filter((b) =>
                    ["PENDIENTE", "CONFIRMADA", "ATENDIDA"].includes(b.state),
                  )
                  .slice(0, 4)
          }
          staffMode={staffMode}
          open={setModal}
        />
        <div className="section-heading compact">
          <h2>Alquileres en curso</h2>
        </div>
        <Rentals
          rows={rents
            .filter((r) =>
              ["SOLICITADO", "RESERVADO", "ACTIVO"].includes(r.state),
            )
            .slice(0, 4)}
          staffMode={staffMode}
          open={setModal}
        />
      </>
    );
  } else if (section === "reservas" || section === "sesiones")
    content = (
      <>
        <PixelInput
          label="Buscar código, cliente o mesa"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <Bookings
          rows={
            section === "sesiones"
              ? filtered.filter((b) => b.state === "ATENDIDA")
              : filtered
          }
          staffMode={staffMode}
          open={setModal}
        />
      </>
    );
  else if (section === "alquileres")
    content = (
      <>
        <PixelInput
          label="Buscar código, cliente o juego"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <Rentals rows={rents} staffMode={staffMode} open={setModal} />
      </>
    );
  else if (section === "pagos") content = <Payments staffMode={staffMode} />;
  else if (section === "perfil")
    content = (
      <PixelWindow title="DATOS DE MI PERFIL">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            await mutate(
              "profile",
              { name: f.get("name"), phone: f.get("phone") },
              "Perfil actualizado.",
            );
          }}
        >
          <PixelInput
            label="Nombre"
            name="name"
            defaultValue={data.user.name}
            required
          />
          <PixelInput
            label="Teléfono"
            name="phone"
            defaultValue={data.user.phone}
            pattern="[0-9]{9}"
            required
          />
          <PixelInput label="Correo" value={data.user.email} readOnly />
          <PixelButton disabled={busy}>GUARDAR PERFIL</PixelButton>
        </form>
      </PixelWindow>
    );
  else if (section === "historial")
    content = (
      <>
        <h2>Reservas anteriores</h2>
        <Bookings
          rows={filtered.filter((b) =>
            ["FINALIZADA", "CANCELADA", "NO_ASISTIO"].includes(b.state),
          )}
          staffMode={staffMode}
          open={setModal}
        />
        <h2>Alquileres anteriores</h2>
        <Rentals
          rows={rents.filter((r) =>
            ["DEVUELTO", "CANCELADO", "PERDIDO", "NO_RECOGIDO"].includes(
              r.state,
            ),
          )}
          staffMode={staffMode}
          open={setModal}
        />
      </>
    );
  else if ((section === "eventos" && !staffMode) || section === "inscripciones")
    content = <Enrollments staffMode={staffMode} open={setModal} />;
  else if (section === "garantias")
    content = (
      <PixelTable
        head={[
          "Alquiler",
          "Recibido",
          "Descuentos",
          "Reembolsable",
          "Devuelto",
          "Acción",
        ]}
      >
        {data.rentals
          .filter((r) => r.guarantee)
          .map((r) => (
            <tr key={r.id}>
              <td>
                <details className="peek">
                  <summary>{r.code}</summary>
                  <div>
                    {r.game.name} · {r.copy?.code} · {r.state}
                    <br />
                    Entrega: {r.deliveredAt ? dateTime(r.deliveredAt) : "—"}
                    <br />
                    Vence: {r.dueAt ? dateTime(r.dueAt) : "—"}
                    <br />
                    Mora: {money(r.penalty)} · Deuda: {money(r.debt)}
                  </div>
                </details>
                <small>{r.client.name}</small>
              </td>
              <td>{money(r.guarantee!.received)}</td>
              <td>{money(r.guarantee!.deductions)}</td>
              <td>{money(r.guarantee!.refundable)}</td>
              <td>{money(r.guarantee!.returned)}</td>
              <td>
                {Number(r.guarantee!.refundable) > 0 ? (
                  <Link className="text-link" href="/gestion/pagos">
                    Ver reembolso
                  </Link>
                ) : (
                  <PixelBadge
                    state={r.guarantee!.settled ? "LIQUIDADA" : "EN_CUSTODIA"}
                  />
                )}
              </td>
            </tr>
          ))}
      </PixelTable>
    );
  else if (section === "incidencias")
    content = (
      <PixelTable head={["Operación", "Detalle", "Cargo", "Estado", "Acción"]}>
        {data.incidents.map((i) => (
          <tr key={i.id}>
            <td>
              {i.rental?.code || i.session?.booking.code}
              <small>{i.copy?.code}</small>
            </td>
            <td>{i.description}</td>
            <td>{money(i.charge)}</td>
            <td>
              <PixelBadge state={i.resolved ? "RESUELTA" : "PENDIENTE"} />
            </td>
            <td>
              {!i.resolved && (
                <PixelButton
                  className="small"
                  onClick={() =>
                    setModal({
                      title: "Resolver incidencia",
                      path: "incidents/resolve",
                      body: { id: i.id },
                      description:
                        "Confirma que la incidencia fue resuelta. La copia en revisión se habilita después desde Gestión de copias.",
                    })
                  }
                >
                  Resolver
                </PixelButton>
              )}
            </td>
          </tr>
        ))}
      </PixelTable>
    );
  else if (section === "mesas" && !isAdmin)
    content = (
      <div className="table-board">
        {data.tables.map((t) => (
          <PixelCard key={t.id} className="record">
            <h3>{t.code}</h3>
            <p>{t.capacity} personas</p>
            <PixelBadge
              state={
                !t.active
                  ? "INACTIVA"
                  : data.bookings.some(
                        (b) => b.tableId === t.id && b.state === "ATENDIDA",
                      )
                    ? "OCUPADA"
                    : "LIBRE_AHORA"
              }
            />
            <Link href="/reservar" className="text-link">
              Consultar horario →
            </Link>
          </PixelCard>
        ))}
      </div>
    );
  else if (
    [
      "anuncios",
      "juegos",
      "copias",
      "mesas",
      "eventos",
      "usuarios",
      "tarifas",
    ].includes(section) &&
    isAdmin
  )
    content = <Manage section={section} />;
  else if (section === "reportes")
    content = (
      <>
        <div className="metric-grid">
          <PixelCard>
            <span>Ingresos validados</span>
            <b>{money(revenue)}</b>
            <small>Sin depósitos de garantía</small>
          </PixelCard>
          <PixelCard>
            <span>Garantías en custodia</span>
            <b>
              {money(
                data.rentals.reduce(
                  (s, r) =>
                    s +
                    Number(r.guarantee?.received || 0) -
                    Number(r.guarantee?.deductions || 0) -
                    Number(r.guarantee?.returned || 0),
                  0,
                ),
              )}
            </b>
          </PixelCard>
          <PixelCard>
            <span>Deudas pendientes</span>
            <b>{money(data.rentals.reduce((s, r) => s + Number(r.debt), 0))}</b>
          </PixelCard>
        </div>
        <PixelTable head={["Estado de reserva", "Cantidad"]}>
          {[
            "PENDIENTE",
            "CONFIRMADA",
            "ATENDIDA",
            "FINALIZADA",
            "CANCELADA",
            "NO_ASISTIO",
          ].map((s) => (
            <tr key={s}>
              <td>{s}</td>
              <td>{data.bookings.filter((b) => b.state === s).length}</td>
            </tr>
          ))}
        </PixelTable>
        <p className="muted">
          Resumen sobre todos los registros del prototipo. Los importes
          pendientes de reembolso no se incluyen como ingresos validados.
        </p>
      </>
    );
  else if (section === "auditoria")
    content = (
      <PixelTable head={["Fecha", "Responsable", "Entidad", "Acción", "ID"]}>
        {data.audits.map((a) => (
          <tr key={a.id}>
            <td>{dateTime(a.createdAt)}</td>
            <td>{a.user.name}</td>
            <td>{a.entity}</td>
            <td>{a.action}</td>
            <td className="mono">{a.entityId}</td>
          </tr>
        ))}
      </PixelTable>
    );
  else
    content = (
      <Empty
        text="Sección no encontrada."
        href={staffMode ? "/gestion" : "/cuenta"}
      />
    );
  return (
    <div className="dashboard">
      <PixelSidebar section={section} staffMode={staffMode} />
      <section className="dashboard-main">
        <SectionTitle
          eyebrow={staffMode ? "CENTRO DE OPERACIONES" : "MI MEEPLE HOUSE"}
          title={title}
        >
          <span className="live">
            <i /> Datos actualizados
          </span>
        </SectionTitle>
        {content}
      </section>
      {modal && <OperationModal modal={modal} close={() => setModal(null)} />}
    </div>
  );
}
