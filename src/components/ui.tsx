"use client";
import {
  ButtonHTMLAttributes,
  InputHTMLAttributes,
  SelectHTMLAttributes,
  ReactNode,
  useEffect,
  useRef,
} from "react";
import Link from "next/link";
export function PixelButton({
  children,
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button {...props} className={`pixel-button ${className}`}>
      {children}
    </button>
  );
}
export function PixelCard({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return <article className={`pixel-card ${className}`}>{children}</article>;
}
export function PixelWindow({
  children,
  title,
  light = false,
}: {
  children: ReactNode;
  title?: string;
  light?: boolean;
}) {
  return (
    <section className={`pixel-window ${light ? "light" : ""}`}>
      {title && <h2>{title}</h2>}
      {children}
    </section>
  );
}
export function PixelInput({
  label,
  error,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { label: string; error?: string }) {
  return (
    <label className="field">
      <span>{label}</span>
      <input {...props} />
      {error && <small className="field-error">{error}</small>}
    </label>
  );
}
export function PixelSelect({
  label,
  children,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement> & { label: string }) {
  return (
    <label className="field">
      <span>{label}</span>
      <select {...props}>{children}</select>
    </label>
  );
}
export function PixelDatePicker(
  props: InputHTMLAttributes<HTMLInputElement> & { label: string },
) {
  return <PixelInput type="datetime-local" {...props} />;
}
export function PixelBadge({ state }: { state: string }) {
  return (
    <span className={`badge ${state.toLowerCase()}`}>
      {state.replaceAll("_", " ")}
    </span>
  );
}
export const StatusIndicator = PixelBadge;
export function PixelTable({
  head,
  children,
}: {
  head: string[];
  children: ReactNode;
}) {
  return (
    <div className="table-scroll" tabIndex={0}>
      <table>
        <thead>
          <tr>
            {head.map((x) => (
              <th key={x}>{x}</th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}
export function PixelTabs({
  items,
  active,
}: {
  items: { label: string; href: string }[];
  active: string;
}) {
  return (
    <nav className="tabs" aria-label="Secciones">
      {items.map((x) => (
        <Link
          key={x.href}
          href={x.href}
          className={active === x.href ? "selected" : ""}
        >
          {x.label}
        </Link>
      ))}
    </nav>
  );
}
export function PixelModal({
  title,
  children,
  onClose,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    d?.showModal();
    return () => d?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className="pixel-window modal"
      onCancel={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <header>
        <h2>{title}</h2>
        <PixelButton
          className="small"
          aria-label="Cerrar ventana"
          onClick={onClose}
        >
          ×
        </PixelButton>
      </header>
      {children}
    </dialog>
  );
}
export function PixelToast({
  message,
  error = false,
  onClose,
}: {
  message: string;
  error?: boolean;
  onClose: () => void;
}) {
  return (
    <div
      className={`toast ${error ? "error" : ""}`}
      role={error ? "alert" : "status"}
    >
      <span>{message}</span>
      <button aria-label="Cerrar aviso" onClick={onClose}>
        ×
      </button>
    </div>
  );
}
export function Empty({
  text = "No hay registros todavía.",
  href,
  label,
}: {
  text?: string;
  href?: string;
  label?: string;
}) {
  return (
    <div className="empty">
      <span className="empty-die" aria-hidden="true">
        ◇
      </span>
      <h3>{text}</h3>
      {href && (
        <Link className="pixel-button" href={href}>
          {label || "Explorar"}
        </Link>
      )}
    </div>
  );
}
export function SectionTitle({
  eyebrow,
  title,
  children,
}: {
  eyebrow?: string;
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className="section-title">
      <div>
        {eyebrow && <span className="eyebrow">{eyebrow}</span>}
        <h1>{title}</h1>
      </div>
      {children}
    </div>
  );
}
