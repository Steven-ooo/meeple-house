import type { Metadata } from "next";
import "@fontsource/pixelify-sans/latin-400.css";
import "@fontsource/pixelify-sans/latin-600.css";
import "@fontsource/pixelify-sans/latin-700.css";
import "./globals.css";
export const metadata: Metadata = {
  title: "Meeple House | Tu próxima partida",
  description:
    "Reserva mesas, descubre juegos, solicita alquileres y participa en eventos de Meeple House.",
  icons: { icon: "/art/logo.png" },
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="es">
      <body>{children}</body>
    </html>
  );
}
