import type { CSSProperties } from "react";
import type { Tag } from "./types";

/* Warna simulasi mengikuti token tema di globals.css (--color-*).
   Untuk elemen HTML pakai kelas Tailwind (text-danger, bg-ok/10, dst.).
   Konstanta di bawah hanya untuk nilai yang harus berupa string CSS:
   atribut SVG dan style inline. */
export const RED = "var(--color-danger)";
export const SOFT_RED = "var(--color-danger-soft)";
export const GREEN = "var(--color-ok)";
export const AMBER = "var(--color-warn)";
export const ACCENT = "var(--color-accent)";
export const BLUE = "var(--color-info)";

// Warna transparan dari warna mana pun, termasuk var(--color-*). Pengganti menempel "26" ke hex.
export function alpha(color: string, percent: number): string {
  return `color-mix(in srgb, ${color} ${percent}%, transparent)`;
}

/* Satu-satunya efek animasi simulasi: elemen muncul sambil naik sedikit (kelas .fx-in di fx.css).
   Pakai stagger(i) di style untuk memunculkan elemen berurutan. */
export function stagger(i: number, ms = 120, startMs = 0): CSSProperties {
  return { animationDelay: `${startMs + i * ms}ms` };
}

// Kelas penuh ditulis literal supaya Tailwind bisa menemukannya.
export const TAG: Record<Tag, { label: string; cls: string; color: string }> = {
  vulnerable: {
    label: "Rentan",
    cls: "border-danger/40 bg-danger/10 text-danger",
    color: RED,
  },
  weak: {
    label: "Lemah",
    cls: "border-warn/40 bg-warn/10 text-warn",
    color: AMBER,
  },
  secure: {
    label: "Aman",
    cls: "border-ok/40 bg-ok/10 text-ok",
    color: GREEN,
  },
};

export type OutcomeStyle = { label: string; cls: string; color: string };
export const OUTCOME: Record<string, OutcomeStyle> = {
  exploited: {
    label: "Tereksploitasi",
    cls: "border-danger/40 bg-danger/10 text-danger",
    color: RED,
  },
  bypassed: {
    label: "Lolos filter",
    cls: "border-danger/40 bg-danger/10 text-danger",
    color: RED,
  },
  neutralized: {
    label: "Dinetralkan",
    cls: "border-ok/40 bg-ok/10 text-ok",
    color: GREEN,
  },
};
