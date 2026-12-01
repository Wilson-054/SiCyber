// Save as: utils/Quiz/ReconsiderPrompt.tsx
"use client";

import Link from "next/link";
import ModalDialog from "@/app/components/ui/ModalDialog";

export default function ReconsiderPrompt({
  title,
  message,
  categoryCode,
  dismissLabel = "Lanjut mencoba",
  onDismiss,
}: {
  title: string;
  message: string;
  categoryCode: string;
  dismissLabel?: string;
  onDismiss: () => void;
}) {
  return (
    <ModalDialog onClose={onDismiss} labelledBy="reconsider-title">
      <div className="rounded-2xl border border-line bg-bg p-6 shadow-xl">
        <p className="font-mono text-xs uppercase tracking-widest text-accent">Saran belajar</p>

        <h2 id="reconsider-title" className="mt-2 text-lg font-semibold text-fg">
          {title}
        </h2>

        <p className="mt-3 text-sm leading-relaxed text-muted">{message}</p>

        <div className="mt-6 flex flex-col gap-2">
          <Link
            href={`/materi/${categoryCode}`}
            className="rounded-md bg-accent py-3 text-center text-sm font-medium text-bg transition-colors hover:bg-accent/90"
          >
            Tinjau materi
          </Link>
          <button
            type="button"
            onClick={onDismiss}
            className="rounded-md border border-line py-3 text-sm text-fg-soft transition-colors hover:border-accent hover:text-accent"
          >
            {dismissLabel}
          </button>
        </div>
      </div>
    </ModalDialog>
  );
}
