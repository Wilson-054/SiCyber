
export const USERNAME_COOLDOWN_DAYS = 30;

const DAY_MS = 24 * 60 * 60 * 1000;

export function getLockedUntil(changedAt: string | null, now: number = Date.now()): Date | null {
  if (!changedAt) return null;
  const changed = Date.parse(changedAt);
  if (!Number.isFinite(changed)) return null;
  const until = changed + USERNAME_COOLDOWN_DAYS * DAY_MS;
  return until > now ? new Date(until) : null;
}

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