"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { useApp } from "./context";
import {
  PixelButton,
  PixelCard,
  PixelWindow,
  PixelInput,
  PixelSelect,
  PixelDatePicker,
  PixelBadge,
  SectionTitle,
  Empty,
} from "./ui";
import type { Snapshot } from "@/lib/data";
import { dateTime, money } from "@/lib/rules";
import { registerSchema, loginSchema } from "@/lib/validation";
type Game = Snapshot["games"][number];
export function GameCard({ game }: { game: Game }) {
  return (
    <PixelCard className="game-card">
      <Link href={`/juegos/${game.id}`} className="game-art">
        <img
          src={game.image}
          alt={`Espacio de portada de ${game.name}`}
          loading="lazy"
        />
        <span className="game-category">{game.category}</span>
      </Link>
      <div className="card-body">
        <div className="card-title">
          <h3>
            <Link href={`/juegos/${game.id}`}>{game.name}</Link>
          </h3>
          <span
            className={`availability-dot ${game.available ? "available" : ""}`}
            aria-label={
              game.available ? "Con copias disponibles" : "Sin copias libres"
            }
          />
        </div>
        <p className="game-meta">
          {game.minPlayers}–{game.maxPlayers} jugadores <span>◇</span>{" "}
          {game.minutes} min
        </p>
        <div className="card-foot">
          <span>{game.difficulty}</span>
          <Link href={`/juegos/${game.id}`}>
            Ver juego <b>→</b>
          </Link>
        </div>
      </div>
    </PixelCard>
  );
}
export function PixelCarousel() {
  const slides = useApp().data.slides.filter((s) => s.active);
  const [current, setIndex] = useState(0),
    [paused, setPaused] = useState(false);
  useEffect(() => {
    if (
      !slides.length ||
      paused ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      return;
    const t = setInterval(() => setIndex((i) => (i + 1) % slides.length), 5000);
    return () => clearInterval(t);
  }, [paused, slides.length]);
  if (!slides.length) return null;
  const index = current % slides.length;
  return (
    <section
      className="hero"
      aria-roledescription="carrusel"
      aria-label="Servicios de Meeple House"
    >
      <div
        className="hero-image"
        style={{ backgroundImage: "url(" + slides[index].image + ")" }}
      />
      <div className="hero-shade" />
      {slides.map((s, i) => (
        <div
          key={s.id}
          className={`hero-content ${i === index ? "visible" : ""}`}
          inert={i !== index}
        >
          <span className="eyebrow">{s.tag}</span>
          <h1>
            {s.name}
            <br />
            <em>{s.accent}</em>
          </h1>
          <p>{s.text}</p>
          <Link className="pixel-button" href={s.href}>
            {s.cta} <span>▶</span>
          </Link>
        </div>
      ))}
      <div className="hero-controls">
        <div className="hero-dots">
          {slides.map((_, i) => (
            <button
              key={i}
              aria-label={`Diapositiva ${i + 1}`}
              aria-pressed={index === i}
              className={index === i ? "active" : ""}
              onClick={() => {
                setIndex(i);
                setPaused(true);
              }}
            />
          ))}
        </div>
        <div className="arrows">
          <button
            aria-label="Anterior"
            onClick={() =>
              setIndex((index + slides.length - 1) % slides.length)
            }
          >
            ←
          </button>
          <button
            aria-label={paused ? "Reanudar carrusel" : "Pausar carrusel"}
            onClick={() => setPaused(!paused)}
          >
            {paused ? "▶" : "II"}
          </button>
          <button
            aria-label="Siguiente"
            onClick={() => setIndex((index + 1) % slides.length)}
          >
            →
          </button>
        </div>
      </div>
      <span className="hero-caption">MEEPLE HOUSE / JUEGA A TU MANERA</span>
    </section>
  );
}
export function QuickBooking() {
  const { data } = useApp();
  return (
    <PixelWindow light>
      <div className="quick-reserve">
        <div>
          <span className="eyebrow">PREPARA TU PARTIDA</span>
          <h2>Tu mesa te espera</h2>
          <p>
            {money(data.rates.find((r) => r.id === "ENTRADA")?.amount || 10)}{" "}
            por persona · 3 horas de juego
          </p>
        </div>
        <form action="/reservar" className="quick-fields">
          <PixelInput
            label="Fecha"
            name="fecha"
            type="date"
            required
            min={new Date().toLocaleDateString("en-CA", {
              timeZone: "America/Lima",
            })}
          />
          <PixelSelect label="Personas" name="personas">
            {[2, 3, 4, 5, 6, 7, 8].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </PixelSelect>
          <PixelButton>BUSCAR MESA →</PixelButton>
        </form>
      </div>
    </PixelWindow>
  );
}
export function EventCard({ event }: { event: Snapshot["events"][number] }) {
  const day = new Date(event.start);
  return (
    <PixelCard className="event-card">
      <div className="event-date">
        <strong>
          {day.toLocaleDateString("es-PE", {
            day: "2-digit",
            timeZone: "America/Lima",
          })}
        </strong>
        <span>
          {day
            .toLocaleDateString("es-PE", {
              month: "short",
              timeZone: "America/Lima",
            })
            .toUpperCase()}
        </span>
      </div>
      <div>
        <span className="eyebrow">
          {Number(event.price) === 0 ? "ENTRADA LIBRE" : money(event.price)}
        </span>
        <h3>
          <Link href={`/eventos/${event.id}`}>{event.name}</Link>
        </h3>
        <p>{dateTime(event.start)}</p>
        <span>
          {event.capacity - event._count.enrollments} cupos disponibles
        </span>
      </div>
      <Link
        className="event-arrow"
        aria-label={`Ver ${event.name}`}
        href={`/eventos/${event.id}`}
      >
        ↗
      </Link>
    </PixelCard>
  );
}
export function Home() {
  const { data } = useApp();
  return (
    <>
      <PixelCarousel />
      <div className="feature-strip">
        <span>◆ LUDOTECA PARA TODOS</span>
        <span>◆ MESAS PARA TU GRUPO</span>
        <span>◆ ALQUILERES POR 3 DÍAS</span>
        <span>◆ EVENTOS Y TORNEOS</span>
      </div>
      <section className="section">
        <div className="section-heading">
          <div>
            <span className="eyebrow">ELIGE TU PRÓXIMO RETO</span>
            <h2>Juegos destacados</h2>
          </div>
          <Link className="text-link" href="/juegos">
            Toda la ludoteca →
          </Link>
        </div>
        <div className="game-grid">
          {data.games
            .filter((g) => g.active)
            .slice(0, 4)
            .map((g) => (
              <GameCard key={g.id} game={g} />
            ))}
        </div>
      </section>
      <section className="section">
        <QuickBooking />
      </section>
      <section className="section">
        <div className="section-heading">
          <div>
            <span className="eyebrow">NOS ENCONTRAMOS EN LA MESA</span>
            <h2>Próximos eventos</h2>
          </div>
          <Link className="text-link" href="/eventos">
            Ver agenda →
          </Link>
        </div>
        <div className="event-grid">
          {data.events
            .filter((e) => e.active && Date.parse(e.start) > Date.now())
            .slice(0, 2)
            .map((e) => (
              <EventCard key={e.id} event={e} />
            ))}
        </div>
      </section>
      <section className="section how">
        <span className="eyebrow">¿PRIMERA VEZ POR AQUÍ?</span>
        <h2>Es tu turno de jugar</h2>
        <div className="how-grid">
          {[
            [
              "01",
              "Elige tu juego",
              "Explora la ludoteca según tu grupo.",
              "/juegos",
            ],
            [
              "02",
              "Reserva una mesa",
              "Elige fecha, horario y personas.",
              "/reservar",
            ],
            [
              "03",
              "Juega donde quieras",
              "En el local o con un alquiler en casa.",
              "/alquileres",
            ],
            [
              "04",
              "Únete a la comunidad",
              "Encuentra tu próximo evento.",
              "/eventos",
            ],
          ].map(([n, t, p, h]) => (
            <Link key={n} href={h}>
              <b>{n}</b>
              <h3>{t}</h3>
              <p>{p}</p>
            </Link>
          ))}
        </div>
      </section>
    </>
  );
}
export function Catalog({ rental = false }: { rental?: boolean }) {
  const { data } = useApp(),
    params = useSearchParams();
  const [search, setSearch] = useState(params.get("q") || ""),
    [category, setCategory] = useState(""),
    [players, setPlayers] = useState(""),
    [difficulty, setDifficulty] = useState(""),
    [minutes, setMinutes] = useState(""),
    [mode, setMode] = useState("");
  useEffect(() => setSearch(params.get("q") || ""), [params]);
  const games = data.games.filter(
    (g) =>
      g.active &&
      (!rental || g.rentable) &&
      g.name.toLowerCase().includes(search.toLowerCase()) &&
      (!category || g.category === category) &&
      (!players ||
        (g.minPlayers <= Number(players) && g.maxPlayers >= Number(players))) &&
      (!difficulty || g.difficulty === difficulty) &&
      (!minutes || g.minutes <= Number(minutes)) &&
      (!mode || (mode === "local" ? g.local : g.rentable)),
  );
  return (
    <section className="section">
      <SectionTitle
        eyebrow={rental ? "LA AVENTURA CONTINÚA" : "EXPLORA LA LUDOTECA"}
        title={rental ? "Juegos para llevar" : "Encuentra tu próxima partida"}
      />
      {rental && (
        <div className="notice">
          Alquiler: {money(data.rates.find((r) => r.id === "ALQUILER")?.amount)}{" "}
          · Garantía:{" "}
          {money(data.rates.find((r) => r.id === "GARANTIA")?.amount)} · 3 días
          · Retraso: {money(data.rates.find((r) => r.id === "MORA")?.amount)}{" "}
          por día o fracción. El pago reserva una copia. Recojo en el local
          dentro de las próximas 24 horas.
        </div>
      )}
      <div className="catalog-layout">
        <aside className="filter-panel pixel-card">
          <h3>FILTRAR JUEGOS</h3>
          <PixelInput
            label="Buscar juego"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <PixelSelect
            label="Categoría"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          >
            <option value="">Todas</option>
            {[...new Set(data.games.map((g) => g.category))].map((c) => (
              <option key={c}>{c}</option>
            ))}
          </PixelSelect>
          <PixelSelect
            label="Jugadores"
            value={players}
            onChange={(e) => setPlayers(e.target.value)}
          >
            <option value="">Cualquier grupo</option>
            {[2, 3, 4, 5, 6, 7, 8].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </PixelSelect>
          <PixelSelect
            label="Dificultad"
            value={difficulty}
            onChange={(e) => setDifficulty(e.target.value)}
          >
            <option value="">Todas</option>
            {["Fácil", "Media", "Alta"].map((c) => (
              <option key={c}>{c}</option>
            ))}
          </PixelSelect>
          <PixelSelect
            label="Duración máxima"
            value={minutes}
            onChange={(e) => setMinutes(e.target.value)}
          >
            <option value="">Sin límite</option>
            {[30, 60, 90].map((n) => (
              <option key={n} value={n}>
                {n} minutos
              </option>
            ))}
          </PixelSelect>
          {!rental && (
            <PixelSelect
              label="Modalidad"
              value={mode}
              onChange={(e) => setMode(e.target.value)}
            >
              <option value="">Todas</option>
              <option value="local">En el local</option>
              <option value="rental">Alquiler</option>
            </PixelSelect>
          )}
          <button
            className="text-link"
            onClick={() => {
              setSearch("");
              setCategory("");
              setPlayers("");
              setDifficulty("");
              setMinutes("");
              setMode("");
            }}
          >
            Limpiar filtros
          </button>
        </aside>
        <div>
          <p className="results-count">{games.length} juegos encontrados</p>
          <div className="game-grid catalog-grid">
            {games.map((g) => (
              <GameCard key={g.id} game={g} />
            ))}
          </div>
          {!games.length && (
            <Empty text="No encontramos juegos con estos filtros." />
          )}
        </div>
      </div>
    </section>
  );
}
export function GameDetail({ id }: { id: string }) {
  const { data, mutate, busy } = useApp(),
    router = useRouter();
  const local = (ms: number) =>
    new Date(Date.now() + ms - 18000000).toISOString().slice(0, 16);
  const [pickup, setPickup] = useState(() => local(3600000));
  const [accept, setAccept] = useState(false);
  const game = data.games.find((g) => g.id === id);
  if (!game) return <Empty text="Juego no encontrado." href="/juegos" />;
  return (
    <section className="section">
      <Link className="text-link" href="/juegos">
        ← Volver a la ludoteca
      </Link>
      <div className="detail-grid">
        <div className="detail-art">
          <img src={game.image} alt={`Portada de ${game.name}`} />
        </div>
        <div>
          <span className="eyebrow">{game.category}</span>
          <h1>{game.name}</h1>
          <p>{game.description}</p>
          <div className="stats">
            <div>
              <b>
                {game.minPlayers}–{game.maxPlayers}
              </b>
              jugadores
            </div>
            <div>
              <b>{game.minutes}</b>minutos
            </div>
            <div>
              <b>{game.difficulty}</b>dificultad
            </div>
          </div>
          <p>
            {game.available} copias libres ahora. La disponibilidad final se
            verifica para tu horario.
          </p>
          {game.rentable && (
            <div className="pickup">
              <PixelInput
                label="Inicio del recojo en Lima · próximas 24 h"
                type="datetime-local"
                min={local(60000)}
                max={local(86400000)}
                value={pickup}
                onChange={(e) => setPickup(e.target.value)}
              />
              {pickup && (
                <p>
                  Recoge hasta el{" "}
                  {dateTime(
                    new Date(Date.parse(pickup + ":00-05:00") + 10800000),
                  )}
                  . Los 3 días cuentan desde la entrega.
                </p>
              )}
              <p>
                Alquiler{" "}
                {money(data.rates.find((r) => r.id === "ALQUILER")?.amount)} +
                garantía{" "}
                {money(data.rates.find((r) => r.id === "GARANTIA")?.amount)}.
                Tienes hasta 10 minutos para pagar, antes del recojo.
              </p>
              <label className="check">
                <input
                  type="checkbox"
                  checked={accept}
                  onChange={(e) => setAccept(e.target.checked)}
                />
                Acepto que si no recojo en 3 horas se descontarán hasta S/ 5 del
                alquiler y podré solicitar el resto, incluida la garantía.
              </label>
            </div>
          )}
          <div className="actions">
            {game.local && (
              <Link
                className="pixel-button"
                href={`/reservar?juego=${game.id}`}
              >
                RESERVAR MESA
              </Link>
            )}
            {game.rentable && (
              <PixelButton
                disabled={busy || !game.available || !accept || !pickup}
                className="secondary"
                onClick={async () => {
                  if (!data.user) {
                    router.push("/acceso");
                    return;
                  }
                  if (
                    await mutate(
                      "rentals",
                      { id: game.id, pickup },
                      "Solicitud creada. Consulta tus pagos.",
                    )
                  )
                    router.push("/cuenta/pagos?nuevo=alquiler");
                }}
              >
                ALQUILAR JUEGO
              </PixelButton>
            )}
          </div>
          <p className="muted"></p>
        </div>
      </div>
      <PixelWindow title="Antes de empezar">
        <p>{game.rules}</p>
      </PixelWindow>
    </section>
  );
}
export function Events({ id }: { id?: string }) {
  const { data, mutate, busy } = useApp(),
    router = useRouter();
  if (id) {
    const e = data.events.find((e) => e.id === id);
    if (!e) return <Empty text="Evento no disponible." href="/eventos" />;
    const already = data.enrollments.some(
      (x) => x.eventId === id && x.state !== "CANCELADA",
    );
    return (
      <section className="section narrow">
        <Link href="/eventos" className="text-link">
          ← Ver agenda
        </Link>
        <PixelWindow>
          <span className="eyebrow">ENCUENTROS EN MEEPLE HOUSE</span>
          <h1>{e.name}</h1>
          <p>{e.description}</p>
          <dl className="summary">
            <dt>Fecha</dt>
            <dd>{dateTime(e.start)}</dd>
            <dt>Inscripción</dt>
            <dd>{Number(e.price) ? money(e.price) : "Gratuita"}</dd>
            <dt>Cupos</dt>
            <dd>
              {e.capacity - e._count.enrollments} de {e.capacity} disponibles
            </dd>
          </dl>
          <div className="capacity">
            <i
              style={{ width: `${(e._count.enrollments / e.capacity) * 100}%` }}
            />
          </div>
          <p>
            En eventos de pago, tu plaza se guarda hasta 10 minutos mientras
            pagas.
          </p>
          <PixelButton
            disabled={busy || already || e.capacity <= e._count.enrollments}
            onClick={async () => {
              if (!data.user) {
                router.push("/acceso");
                return;
              }
              if (
                await mutate("events/enroll", { id }, "Inscripción registrada.")
              )
                router.push(
                  Number(e.price) > 0
                    ? "/cuenta/pagos?nuevo=evento"
                    : "/cuenta/eventos",
                );
            }}
          >
            {already ? "YA ESTÁS INSCRITO" : "INSCRIBIRME"}
          </PixelButton>
          <p className="muted">
            Puedes cancelar antes del evento. El pago se reembolsa por completo.
          </p>
        </PixelWindow>
      </section>
    );
  }
  return (
    <section className="section">
      <SectionTitle eyebrow="COMPARTE EL TABLERO" title="Eventos y torneos" />
      <div className="event-grid">
        {data.events
          .filter((e) => e.active && Date.parse(e.start) > Date.now())
          .map((e) => (
            <EventCard key={e.id} event={e} />
          ))}
      </div>
      {!data.events.length && (
        <Empty text="Pronto anunciaremos nuevos eventos." />
      )}
    </section>
  );
}
export function About() {
  return (
    <section className="section narrow">
      <PixelWindow>
        <span className="eyebrow">BIENVENIDO A MEEPLE HOUSE</span>
        <h1>
          Un lugar para
          <br />
          compartir partidas
        </h1>
        <p>
          Una ludoteca para grupos de amigos, familias y personas que quieren
          descubrir los juegos de mesa. No necesitas experiencia: nuestro
          personal te orienta.
        </p>
        <div className="how-grid two">
          <div>
            <h3>Juega en el local</h3>
            <p>
              Ocho mesas con capacidades de 2 a 8 personas y sesiones de 3
              horas.
            </p>
          </div>
          <div>
            <h3>Lleva un juego a casa</h3>
            <p>
              Reserva con el pago del alquiler y la garantía. Recoge en el
              local.
            </p>
          </div>
        </div>
        <p>Encuéntranos en Lima, Perú.</p>
        <Link className="pixel-button" href="/reservar">
          PREPARAR MI PARTIDA
        </Link>
      </PixelWindow>
    </section>
  );
}
export function Auth() {
  const { mutate, busy, data, notify } = useApp(),
    router = useRouter(),
    [registerMode, setRegisterMode] = useState(false);
  const { register, handleSubmit } = useForm<{
    name: string;
    email: string;
    password: string;
    phone: string;
  }>();
  return (
    <section className="auth-page">
      <div className="auth-intro">
        <span className="eyebrow">CONTINÚA TU PARTIDA</span>
        <h1>
          Tu próximo
          <br />
          <em>turno empieza aquí.</em>
        </h1>
        <p>
          Un solo acceso para consultar tus reservas, alquileres e
          inscripciones.
        </p>
        <img src="/art/logo.png" alt="Meeple House" />
      </div>
      <PixelWindow title={registerMode ? "CREAR CUENTA" : "INICIAR SESIÓN"}>
        <form
          onSubmit={handleSubmit(async (values) => {
            const valid = (
              registerMode ? registerSchema : loginSchema
            ).safeParse(values);
            if (!valid.success) {
              notify(valid.error.issues.map((i) => i.message).join(" "), true);
              return;
            }
            if (
              await mutate(
                registerMode ? "auth/register" : "auth/login",
                valid.data,
                "¡Bienvenido a Meeple House!",
              )
            )
              router.push("/cuenta");
          })}
        >
          {registerMode && (
            <>
              <label className="field">
                <span>Nombre completo</span>
                <input {...register("name")} autoComplete="name" required />
              </label>
              <label className="field">
                <span>Teléfono</span>
                <input
                  {...register("phone")}
                  autoComplete="tel"
                  inputMode="tel"
                  pattern="[0-9]{9}"
                  required
                />
              </label>
            </>
          )}
          <label className="field">
            <span>Correo electrónico</span>
            <input
              {...register("email")}
              type="email"
              autoComplete="email"
              required
            />
          </label>
          <label className="field">
            <span>Contraseña</span>
            <input
              {...register("password")}
              type="password"
              autoComplete={registerMode ? "new-password" : "current-password"}
              minLength={registerMode ? 10 : 1}
              maxLength={128}
              required
            />
          </label>
          <PixelButton disabled={busy} className="full">
            {busy
              ? "PROCESANDO…"
              : registerMode
                ? "CREAR MI CUENTA"
                : "ENTRAR →"}
          </PixelButton>
        </form>
        <p className="auth-switch">
          {registerMode ? "¿Ya tienes una cuenta?" : "¿Es tu primera partida?"}{" "}
          <button onClick={() => setRegisterMode(!registerMode)}>
            {registerMode ? "Inicia sesión" : "Regístrate"}
          </button>
        </p>
        {data.user && <Link href="/cuenta">Volver a mi panel</Link>}
      </PixelWindow>
    </section>
  );
}
export type TableOption = {
  id: string;
  code: string;
  capacity: number;
  available: boolean;
  reason: string;
};
export function TableSelector({
  tables,
  selected,
  onSelect,
}: {
  tables: TableOption[];
  selected: string;
  onSelect: (id: string) => void;
}) {
  return (
    <div className="table-board" aria-label="Visualización conceptual de mesas">
      {tables.map((t, i) => (
        <button
          key={t.id}
          className={`board-room room-${i} ${selected === t.id ? "selected" : ""} ${t.available ? "" : "unavailable"}`}
          disabled={!t.available}
          onClick={() => onSelect(t.id)}
          aria-pressed={selected === t.id}
        >
          <span className="room-code">{t.code}</span>
          <span className="table-shape">
            <i />
            <i />
            <i />
            <i />
          </span>
          <strong>{t.capacity} personas</strong>
          <small>{t.reason}</small>
        </button>
      ))}
    </div>
  );
}
export function ReservationStepper({ step }: { step: number }) {
  return (
    <ol className="stepper">
      {["Tu partida", "Elige mesa", "Confirma"].map((s, i) => (
        <li key={s} className={step >= i ? "active" : ""}>
          <b>{i + 1}</b>
          {s}
        </li>
      ))}
    </ol>
  );
}
export function Booking() {
  const { data, mutate, busy, notify } = useApp(),
    params = useSearchParams(),
    router = useRouter();
  const [start, setStart] = useState(
      (params.get("fecha") ||
        new Date(Date.now() + 86400000).toISOString().slice(0, 10)) + "T16:00",
    ),
    [people, setPeople] = useState(Number(params.get("personas")) || 4),
    [gameIds, setGames] = useState([params.get("juego") || "", "", ""]),
    [tableId, setTableId] = useState(""),
    [tables, setTables] = useState<TableOption[]>([]),
    [step, setStep] = useState(0),
    [loading, setLoading] = useState(false),
    [accepted, setAccepted] = useState(false);
  const total =
    Number(data.rates.find((r) => r.id === "ENTRADA")?.amount || 10) * people;
  const chosen = tables.find((t) => t.id === tableId);
  async function consult() {
    setLoading(true);
    setTableId("");
    try {
      const r = await fetch(
        `/api/availability?start=${encodeURIComponent(start)}&people=${people}`,
      );
      const d = await r.json();
      if (!r.ok) throw new Error(d.error);
      setTables(d);
      setStep(1);
    } catch (e) {
      notify((e as Error).message, true);
    } finally {
      setLoading(false);
    }
  }
  function reset() {
    setStep(0);
    setTables([]);
    setTableId("");
    setAccepted(false);
  }
  return (
    <section className="section">
      <SectionTitle eyebrow="REÚNE A TU EQUIPO" title="Reserva tu mesa" />
      <ReservationStepper step={step} />
      <div className="reservation-layout">
        <PixelWindow
          title={step === 2 ? "REVISA TU PARTIDA" : "ELIGE FECHA Y HORARIO"}
        >
          {step < 2 ? (
            <>
              <div className="form-grid">
                <PixelDatePicker
                  label="Inicio de sesión · hora de Lima"
                  value={start}
                  required
                  onChange={(e) => {
                    setStart(e.target.value);
                    reset();
                  }}
                />
                <PixelSelect
                  label="Número de personas"
                  value={people}
                  onChange={(e) => {
                    setPeople(Number(e.target.value));
                    reset();
                  }}
                >
                  {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                    <option key={n}>{n}</option>
                  ))}
                </PixelSelect>
              </div>
              <p>Elige hasta 3 juegos distintos (opcional)</p>
              {gameIds.map((id, i) => (
                <PixelSelect
                  key={i}
                  label={"Juego " + (i + 1)}
                  value={id}
                  onChange={(e) =>
                    setGames(
                      gameIds.map((v, j) => (i === j ? e.target.value : v)),
                    )
                  }
                >
                  <option value="">Sin seleccionar</option>
                  {data.games
                    .filter(
                      (g) =>
                        g.active &&
                        g.local &&
                        (id === g.id || !gameIds.includes(g.id)),
                    )
                    .map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.name}
                      </option>
                    ))}
                </PixelSelect>
              ))}
              <PixelButton disabled={loading} onClick={consult}>
                {loading ? "CONSULTANDO…" : "CONSULTAR DISPONIBILIDAD"}
              </PixelButton>
              {step === 1 && (
                <>
                  <div className="section-heading compact">
                    <h3>Elige tu lugar</h3>
                    <span className="muted">Mesas disponibles</span>
                  </div>
                  <TableSelector
                    tables={tables}
                    selected={tableId}
                    onSelect={setTableId}
                  />
                  {chosen && (
                    <div className="notice">
                      Mesa {chosen.code} seleccionada · hasta {chosen.capacity}{" "}
                      personas.
                    </div>
                  )}
                  <PixelButton disabled={!tableId} onClick={() => setStep(2)}>
                    CONTINUAR →
                  </PixelButton>
                </>
              )}
            </>
          ) : (
            <>
              <dl className="summary">
                <dt>Fecha</dt>
                <dd>{dateTime(start + ":00-05:00")}</dd>
                <dt>Mesa</dt>
                <dd>{chosen?.code}</dd>
                <dt>Participantes</dt>
                <dd>{people}</dd>
                <dt>Juego</dt>
                <dd>
                  {gameIds
                    .map((id) => data.games.find((g) => g.id === id)?.name)
                    .filter(Boolean)
                    .join(", ") || "A elegir en el local"}
                </dd>
              </dl>
              <label className="check">
                <input
                  type="checkbox"
                  checked={accepted}
                  onChange={(e) => setAccepted(e.target.checked)}
                />
                Acepto las condiciones de reserva y cancelación indicadas.
              </label>
              <div className="actions">
                <PixelButton className="secondary" onClick={() => setStep(1)}>
                  VOLVER
                </PixelButton>
                <PixelButton
                  disabled={busy || !accepted}
                  onClick={async () => {
                    if (!data.user) {
                      router.push("/acceso");
                      notify("Inicia sesión y vuelve a reservar.");
                      return;
                    }
                    if (
                      await mutate(
                        "bookings",
                        {
                          start,
                          people,
                          tableId,
                          gameIds: gameIds.filter(Boolean),
                        },
                        "Reserva creada. Consulta el adelanto en Mis pagos.",
                      )
                    )
                      router.push("/cuenta/pagos?nuevo=mesa");
                  }}
                >
                  CONTINUAR AL PAGO
                </PixelButton>
              </div>
            </>
          )}
        </PixelWindow>
        <aside>
          <PixelWindow light title="TU RESERVA">
            <dl className="summary">
              <dt>{people} personas × tarifa</dt>
              <dd>{money(total)}</dd>
              <dt>Duración</dt>
              <dd>3 horas</dd>
              <dt>Adelanto (50 %)</dt>
              <dd>{money(total / 2)}</dd>
              <dt>Saldo en el local</dt>
              <dd>{money(total / 2)}</dd>
            </dl>
            <div className="divider" />
            <h3>Antes de confirmar</h3>
            <p>
              Paga el adelanto en los próximos 10 minutos y antes del inicio
              para confirmar la mesa.
            </p>
            <p>
              Cancelación con más de 24 horas: adelanto reembolsable. Con 24
              horas o menos, o por no asistencia: no reembolsable.
            </p>
            <p className="muted">
              Todos los horarios corresponden a Lima, Perú.
            </p>
          </PixelWindow>
        </aside>
      </div>
    </section>
  );
}
