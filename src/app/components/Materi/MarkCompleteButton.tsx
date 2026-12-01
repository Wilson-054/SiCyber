"use client";
import { useState, useTransition } from "react";
import { markMaterialComplete } from "@/app/materi/actions";

export default function MarkCompleteButton({
  materialId,
  categoryId,
  categoryCode,
  initialCompleted,
}: {
  materialId: string;
  categoryId: string;
  categoryCode: string;
  initialCompleted: boolean;
  /** Tidak lagi dipakai: prompt kategori berikutnya hanya muncul setelah post test. */
  isLastMaterial?: boolean;
}) {
  const [completed, setCompleted] = useState(initialCompleted);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleClick() {
    setError(null);
    startTransition(async () => {
      try {
        await markMaterialComplete(materialId, categoryId, categoryCode);
        setCompleted(true);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Gagal menyimpan progres.");
      }
    });
  }

  return (
    <div className="flex flex-col items-center gap-1.5">
      <button
        onClick={handleClick}
        disabled={completed || isPending}
        className={`rounded-md px-5 py-2 text-sm font-medium transition-colors ${
          completed
            ? "border border-ok-strong/40 bg-ok-strong/10 text-ok"
            : "bg-accent text-bg hover:bg-accent/90 disabled:opacity-60"
        }`}
      >
        {completed ? "✓ Selesai" : isPending ? "Menyimpan…" : "Tandai Selesai"}
      </button>
      {error && <p className="text-xs text-danger">{error}</p>}
    </div>
  );
}