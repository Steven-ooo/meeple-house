"use client";
import { useRef, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { Snapshot } from "@/lib/data";
import { AppContext } from "./context";
import {
  Home,
  Catalog,
  GameDetail,
  Events,
  About,
  Auth,
  Booking,
} from "./public";
import { Dashboard } from "./dashboard";
import { PixelButton, PixelToast, Empty } from "./ui";
function PixelNavbar({
  data,
  onLogout,
}: {
  data: Snapshot;
  onLogout: () => void;
}) {
  const [menu, setMenu] = useState(false),
    path = usePathname(),
    router = useRouter();
  useEffect(() => setMenu(false), [path]);
  return (
    <header className="navbar">
      <Link className="brand" href="/" aria-label="Meeple House, inicio">
        <img src="/art/logo.png" alt="" />
        <span>
          MEEPLE<span>HOUSE</span>
        </span>
      </Link>
      <button
        className="menu-toggle"
        aria-label="Abrir menú"
        aria-expanded={menu}
        onClick={() => setMenu(!menu)}
      >
        ☰
      </button>
      <nav className={menu ? "open" : ""} aria-label="Navegación principal">
        {[
          ["/", "Inicio"],
          ["/juegos", "Juegos"],
          ["/reservar", "Reservar mesa"],
          ["/alquileres", "Alquilar juego"],
          ["/eventos", "Eventos"],
          ["/nosotros", "Nosotros"],
        ].map(([href, label]) => (
          <Link
            className={
              (href === "/" ? path === "/" : path.startsWith(href))
                ? "active"
                : ""
            }
            key={href}
            href={href}
          >
            {label}
          </Link>
        ))}
      </nav>
      <div className="nav-tools">
        <form
          className="nav-search"
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            router.push(
              "/juegos?q=" + encodeURIComponent(String(f.get("q") || "")),
            );
          }}
        >
          <input
            name="q"
            type="search"
            aria-label="Buscar juego"
            placeholder="Buscar juego…"
          />
          <button aria-label="Buscar">⌕</button>
        </form>
        {data.user ? (
          <>
            <Link
              className="pixel-button small secondary"
              href={data.user.role === "CLIENTE" ? "/cuenta" : "/gestion"}
            >
              MI PANEL
            </Link>
            <button
              className="logout"
              onClick={onLogout}
              aria-label="Cerrar sesión"
            >
              Salir
            </button>
          </>
        ) : (
          <Link className="pixel-button small" href="/acceso">
            INGRESAR
          </Link>
        )}
      </div>
    </header>
  );
}
export default function App() {
  const [data, setData] = useState<Snapshot | null>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [toast, setToast] = useState<{ message: string; error?: boolean } | null>(
      null,
    );
  const path = usePathname(),
    router = useRouter();
  const notify = useCallback(
    (message: string, error = false) => setToast({ message, error }),
    [],
  );
  const seq = useRef(0);
  const refresh = useCallback(async () => {
    const request = ++seq.current;
    const r = await fetch("/api/snapshot", { cache: "no-store" });
    const body = await r.json();
    if (!r.ok) throw new Error(body.error);
    if (request !== seq.current) return;
    setData(body);
    setError("");
  }, []);
  useEffect(() => {
    refresh().catch((e) => setError(e.message));
    const interval = setInterval(() => {
      if (!document.hidden)
        refresh().catch(() =>
          setError("No se pudo actualizar la información."),
        );
    }, 15000);
    return () => clearInterval(interval);
  }, [refresh]);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 9000);
    return () => clearTimeout(timer);
  }, [toast]);
  const mutate = async (
    endpoint: string,
    body: unknown,
    message = "Guardado.",
    method = "POST",
  ) => {
    if (busy) return false;
    setBusy(true);
    try {
      const r = await fetch("/api/" + endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const result = await r.json();
      if (!r.ok) throw new Error(result.error);
      if (["rentals", "bookings", "events/enroll"].includes(endpoint))
        sessionStorage.setItem("order", result.result.id);
      try {
        await refresh();
      } catch {
        setData(null);
        setError("Cambio guardado. Actualiza para consultar el resultado.");
        return true;
      }
      if (message) notify(message);
      return true;
    } catch (e) {
      notify((e as Error).message, true);
      return false;
    } finally {
      setBusy(false);
    }
  };
  if (!data)
    return (
      <div className="loading-screen">
        <img src="/art/logo.png" alt="Meeple House" />
        <h1>MEEPLE HOUSE</h1>
        {error ? (
          <>
            <p role="alert">{error}</p>
            <p>No pudimos cargar los datos. Vuelve a intentarlo.</p>
            <PixelButton
              onClick={() => refresh().catch((e) => setError(e.message))}
            >
              REINTENTAR
            </PixelButton>
          </>
        ) : (
          <p role="status">Preparando el tablero…</p>
        )}
      </div>
    );
  const parts = path.split("/").filter(Boolean);
  let content;
  switch (parts[0]) {
    case undefined:
      content = <Home />;
      break;
    case "juegos":
      content = parts[1] ? (
        <GameDetail id={parts[1]} />
      ) : (
        <Catalog key={path} />
      );
      break;
    case "alquileres":
      content = <Catalog rental />;
      break;
    case "reservar":
      content = <Booking />;
      break;
    case "eventos":
      content = <Events id={parts[1]} />;
      break;
    case "nosotros":
      content = <About />;
      break;
    case "acceso":
      content = <Auth />;
      break;
    case "cuenta":
      content = <Dashboard key={path} section={parts[1]} id={parts[2]} />;
      break;
    case "gestion":
      content = (
        <Dashboard key={path} section={parts[1]} id={parts[2]} staffMode />
      );
      break;
    default:
      content = (
        <Empty
          text="Esta página no existe."
          href="/"
          label="Volver al inicio"
        />
      );
  }
  const scoped =
    parts[0] === "cuenta" && data.user
      ? {
          ...data,
          bookings: data.bookings.filter((b) => b.clientId === data.user!.id),
          rentals: data.rentals.filter((r) => r.clientId === data.user!.id),
          payments: data.payments.filter((p) => p.userId === data.user!.id),
          enrollments: data.enrollments.filter(
            (e) => e.userId === data.user!.id,
          ),
        }
      : data;
  return (
    <AppContext.Provider
      value={{ data: scoped, busy, refresh, mutate, notify }}
    >
      <a className="skip" href="#contenido">
        Saltar al contenido
      </a>
      <div className="topbar">
        <span>JUEGOS DE MESA · PARTIDAS · COMUNIDAD</span>
        <span>
          LIMA, PERÚ <i>◆</i>
        </span>
      </div>
      <PixelNavbar
        data={data}
        onLogout={async () => {
          if (await mutate("auth/logout", {}, "Sesión cerrada."))
            router.push("/");
        }}
      />
      <main id="contenido">
        {error && <p role="alert">{error}</p>}
        {content}
      </main>
      <footer>
        <Link className="brand" href="/">
          <img src="/art/logo.png" alt="" />
          <span>
            MEEPLE<span>HOUSE</span>
          </span>
        </Link>
        <p>Elige tu juego. Encuentra tu mesa.</p>
        <nav>
          <Link href="/nosotros">Sobre Meeple House</Link>
          <Link href="/reservar">Reservas y condiciones</Link>
          <Link href="/eventos">Eventos</Link>
        </nav>
        <div className="footer-bottom">
          <span>Meeple House · Lima, Perú</span>
          <span>
            DESARROLLADO POR <b>NOX</b>
          </span>
        </div>
      </footer>
      {toast && <PixelToast {...toast} onClose={() => setToast(null)} />}
    </AppContext.Provider>
  );
}
