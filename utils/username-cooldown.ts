// Cooldown ganti nama: 1 kali per 30 hari, dihitung dari pergantian terakhir
// (kolom profiles.username_changed_at; NULL = belum pernah ganti nama).
//
// Aturan nama
// (panjang, normalisasi) ada di utils/auth-rules.ts.

export const USERNAME_COOLDOWN_DAYS = 30;

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Kapan nama boleh diganti lagi. Mengembalikan null kalau boleh SEKARANG
 * (belum pernah ganti nama, atau cooldown sudah lewat).
 */
export function getLockedUntil(changedAt: string | null, now: number = Date.now()): Date | null {
  if (!changedAt) return null;
  const changed = Date.parse(changedAt);
  if (!Number.isFinite(changed)) return null;
  const until = changed + USERNAME_COOLDOWN_DAYS * DAY_MS;
  return until > now ? new Date(until) : null;
}

/** Contoh: "20 November 2026 pukul 18.51 WIB" */
export function formatDateTimeId(date: Date): string {
  const text = date.toLocaleString("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Jakarta",
  });
  return `${text.replace(", ", " pukul ")} WIB`;
}