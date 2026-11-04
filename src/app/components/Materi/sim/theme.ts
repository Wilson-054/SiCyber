import type { Tag } from "./types";

/* Satu-satunya tempat warna simulasi didefinisikan untuk kode JS.
   Class Tailwind arbitrary (bg-[#F85149]/10 dst.) masih memakai hex literal:
   memindahkannya ke token tema butuh konfigurasi Tailwind proyekmu. */
export const RED = "#F85149";
export const SOFT_RED = "#FF7B72";
export const GREEN = "#3FB950";
export const AMBER = "#D29922";
export const ORANGE = "#F0883E";
export const ACCENT = ORANGE;
export const BLUE = "#58A6FF";

// Kelas penuh ditulis literal supaya Tailwind bisa menemukannya.
export const TAG: Record<Tag, { label: string; cls: string; color: string }> = {
  vulnerable: {
    label: "Rentan",
    cls: "border-[#F85149]/40 bg-[#F85149]/10 text-[#F85149]",
    color: RED,
  },
  weak: {
    label: "Lemah",
    cls: "border-[#D29922]/40 bg-[#D29922]/10 text-[#D29922]",
    color: AMBER,
  },
  secure: {
    label: "Aman",
    cls: "border-[#3FB950]/40 bg-[#3FB950]/10 text-[#3FB950]",
    color: GREEN,
  },
};

export type OutcomeStyle = { label: string; cls: string; color: string };
export const OUTCOME: Record<string, OutcomeStyle> = {
  exploited: {
    label: "Tereksploitasi",
    cls: "border-[#F85149]/40 bg-[#F85149]/10 text-[#F85149]",
    color: RED,
  },
  bypassed: {
    label: "Lolos filter",
    cls: "border-[#F85149]/40 bg-[#F85149]/10 text-[#F85149]",
    color: RED,
  },
  neutralized: {
    label: "Dinetralkan",
    cls: "border-[#3FB950]/40 bg-[#3FB950]/10 text-[#3FB950]",
    color: GREEN,
  },
};
