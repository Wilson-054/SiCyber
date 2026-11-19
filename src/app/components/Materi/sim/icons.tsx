/* Ikon SVG murni yang dipakai lebih dari satu template. */

import { alpha } from "./theme";

export function LockIcon({
  open = false,
  color = "currentColor",
  size = 14,
}: {
  open?: boolean;
  color?: string;
  size?: number;
}) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="5" y="11" width="14" height="10" rx="2" fill={color === "currentColor" ? "none" : alpha(color, 15)} />
      <path
        d="M8 11V8a4 4 0 0 1 8 0v3"
        style={{ transformOrigin: "16px 11px", transform: open ? "rotate(38deg) translateY(-3px)" : "none", transition: "transform .6s cubic-bezier(.2,.9,.2,1)" }}
      />
      <circle cx="12" cy="16" r="1.3" fill={color} stroke="none" />
    </svg>
  );
}

export function ShieldIcon({ color, size = 22 }: { color: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 3l7 3v5c0 5-3.5 8.5-7 10-3.5-1.5-7-5-7-10V6z" fill={alpha(color, 15)} />
      <path d="M9 12l2 2 4-4" />
    </svg>
  );
}

export function CookieIcon({ color, size = 18 }: { color: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <path d="M21 12a9 9 0 1 1-9-9 4 4 0 0 0 5 5 3 3 0 0 0 4 4z" fill={alpha(color, 15)} />
      <circle cx="9" cy="10" r=".8" fill={color} />
      <circle cx="14" cy="15" r=".8" fill={color} />
      <circle cx="8" cy="15" r=".8" fill={color} />
    </svg>
  );
}

export function PersonIcon({
  color,
  kind,
  size = 30,
}: {
  color: string;
  kind: "attacker" | "victim" | "server" | "ghost";
  size?: number;
}) {
  if (kind === "server") {
    return (
      <svg width={size} height={size} viewBox="0 0 32 32" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" aria-hidden="true">
        <rect x="5" y="5" width="22" height="9" rx="2" fill={alpha(color, 13)} />
        <rect x="5" y="18" width="22" height="9" rx="2" fill={alpha(color, 13)} />
        <circle cx="10" cy="9.5" r="1" fill={color} />
        <circle cx="10" cy="22.5" r="1" fill={color} />
      </svg>
    );
  }
  if (kind === "ghost") {
    return (
      <svg width={size} height={size} viewBox="0 0 32 32" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M7 27V15a9 9 0 0 1 18 0v12l-3-2-3 2-3-2-3 2-3-2z" fill={alpha(color, 13)} />
        <circle cx="12.5" cy="15" r="1.2" fill={color} />
        <circle cx="19.5" cy="15" r="1.2" fill={color} />
      </svg>
    );
  }
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="16" cy="11" r="5" fill={alpha(color, 13)} />
      <path d="M6 27c0-6 4.5-9 10-9s10 3 10 9" fill={alpha(color, 13)} />
      {kind === "attacker" && <path d="M11 11h10" strokeWidth="3.5" />}
    </svg>
  );
}
