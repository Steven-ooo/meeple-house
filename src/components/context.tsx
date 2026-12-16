"use client";
import { createContext, useContext } from "react";
import type { Snapshot } from "@/lib/data";
export type AppContextType = {
  data: Snapshot;
  busy: boolean;
  refresh: () => Promise<void>;
  mutate: (
    path: string,
    body: unknown,
    message?: string,
    method?: string,
  ) => Promise<boolean>;
  notify: (message: string, error?: boolean) => void;
};
export const AppContext = createContext<AppContextType | null>(null);
export function useApp() {
  const value = useContext(AppContext);
  if (!value) throw new Error("Context missing");
  return value;
}
