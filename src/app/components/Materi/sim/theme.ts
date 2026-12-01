import type { CSSProperties } from "react";
import type { Tag } from "./types";

/* Warna simulasi mengikuti token tema di globals.css (--color-*).
   Untuk elemen HTML pakai kelas Tailwind (text-danger, bg-ok/10, dst.).
   Konstanta di bawah hanya untuk nilai yang harus berupa string CSS:
   atribut SVG dan style inline (termasuk nilai untuk variabel CSS seperti --tint-from). */
export const RED = "var(--color-danger)";
export const SOFT_RED = "var(--color-danger-soft)";
export const GREEN = "var(--color-ok)";
export const AMBER = "var(--color-warn)";
export const ACCENT = "var(--color-accent)";
export const BLUE = "var(--color-info)";
export const MUTED = "var(--color-muted)";
export const LINE = "var(--color-line)";

// Warna transparan dari warna mana pun, termasuk var(--color-*). Pengganti menempel "26" ke hex.
export function alpha(color: string, percent: number): string {
  return `color-mix(in srgb, ${color} ${percent}%, transparent)`;
}

/* Satu-satunya cara memunculkan elemen berurutan: stagger(i) di style, bersama kelas .fx-in.
   delayed(ms) untuk jeda tunggal yang dihitung sendiri. */
export function stagger(i: number, ms = 120, startMs = 0): CSSProperties {
  return { animationDelay: `${startMs + i * ms}ms` };
}

export function delayed(ms: number): CSSProperties {
  return { animationDelay: `${ms}ms` };
}

// Mengisi variabel CSS (--grow-from, --tint-from, dst.) lewat style inline. Nilai undefined dilewati.
export function cssVars(vars: Record<`--${string}`, string | number | undefined>): CSSProperties {
  return vars as CSSProperties;
}

// Hasil yang berarti penyerang berhasil (lolos filter atau tereksploitasi).
export function isBad(result: { outcome: string } | undefined): boolean {
  return !!result && result.outcome !== "neutralized";
}

/* Pasangan kelas untuk keadaan buruk/baik pada elemen HTML.
   Kelas ditulis literal supaya Tailwind bisa menemukannya.
   text: teks, soft: teks versi lembut, bg: isi (bar, titik),
   badge: lencana berbingkai, chip: kotak berbingkai dengan teks lembut. */
export const TONE = {
  bad: {
    text: "text-danger",
    soft: "text-danger-soft",
    bg: "bg-danger",
    badge: "border-danger/40 bg-danger/10 text-danger",
    chip: "border-danger/40 bg-danger/10 text-danger-soft",
  },
  good: {
    text: "text-ok",
    soft: "text-ok",
    bg: "bg-ok",
    badge: "border-ok/40 bg-ok/10 text-ok",
    chip: "border-ok/40 bg-ok/10 text-ok",
  },
} as const;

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