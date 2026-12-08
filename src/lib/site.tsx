"use client";
import { createContext, useContext, type ReactNode } from "react";
import { defaultSite, type SiteData } from "./site-data";

const Ctx = createContext<SiteData>(defaultSite);

export function SiteProvider({ value, children }: { value: SiteData; children: ReactNode }) {
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
export const useSite = () => useContext(Ctx);
export const useWedding = () => useContext(Ctx).wedding;
