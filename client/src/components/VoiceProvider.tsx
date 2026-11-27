"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { useVoice } from "@/hooks/useVoice";

export type VoiceContextValue = ReturnType<typeof useVoice>;

const VoiceContext = createContext<VoiceContextValue | null>(null);

export function VoiceProvider({
  value,
  children,
}: {
  value: VoiceContextValue;
  children: ReactNode;
}) {
  return <VoiceContext.Provider value={value}>{children}</VoiceContext.Provider>;
}

export function useVoiceContext(): VoiceContextValue {
  const ctx = useContext(VoiceContext);
  if (!ctx) {
    throw new Error("useVoiceContext must be used inside VoiceProvider");
  }
  return ctx;
}
