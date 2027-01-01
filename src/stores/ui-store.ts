"use client";

import { create } from "zustand";

interface UiState {
  auditFiltersOpen: boolean;
  setAuditFiltersOpen: (open: boolean) => void;
}

/** UI-only client state store (never stores business or auth data). */
export const useUiStore = create<UiState>((set) => ({
  auditFiltersOpen: true,
  setAuditFiltersOpen: (open) => set({ auditFiltersOpen: open }),
}));
