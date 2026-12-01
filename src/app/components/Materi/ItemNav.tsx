import Link from "next/link";
import type { ItemNavData } from "@/../utils/item-nav";

export default function ItemNav({ prev, next, nextLocked }: ItemNavData) {
  if (!prev && !next) return null;

  return (
    <div className="mt-10 flex items-center justify-between gap-4 border-t border-line pt-6">
      {prev ? (
        <Link
          href={prev.href}
          className="max-w-[45%] truncate font-mono text-xs text-muted hover:text-accent"
        >
          ← {prev.label}: {prev.title}
        </Link>
      ) : (
        <span />
      )}

      {next ? (
        nextLocked ? (
          <span
            aria-disabled="true"
            title="Selesaikan item ini terlebih dahulu untuk membuka berikutnya."
            className="max-w-[45%] cursor-not-allowed truncate text-right font-mono text-xs text-muted opacity-50"
          >
            {next.label}: {next.title}
          </span>
        ) : (
          <Link
            href={next.href}
            className="max-w-[45%] truncate text-right font-mono text-xs text-muted hover:text-accent"
          >
            {next.label}: {next.title} →
          </Link>
        )
      ) : (
        <span />
      )}
    </div>
  );
}
