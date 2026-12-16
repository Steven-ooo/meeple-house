import { Suspense } from "react";
import App from "@/components/app";
export default function Page() {
  return (
    <Suspense
      fallback={<p className="loading-screen">Preparando tu partida…</p>}
    >
      <App />
    </Suspense>
  );
}
