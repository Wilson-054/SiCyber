"use client";

import dynamic from "next/dynamic";
import type { SimulationRow } from "@/app/components/Materi/SimulationEmbed";

// Materi tanpa simulasi tidak pernah mengunduh mesinnya. Fallback dibuat tinggi
// supaya halaman tidak melonjak ketika simulasi (ribuan piksel) akhirnya muncul.
const SimulationEmbed = dynamic(() => import("@/app/components/Materi/SimulationEmbed"), {
  loading: () => (
    <div className="my-10 min-h-[32rem] animate-pulse rounded-md border border-line bg-surface" />
  ),
});

export default function SimulationEmbedLazy({ sim }: { sim: SimulationRow | undefined }) {
  // Tanpa data, tidak perlu memuat chunk sama sekali.
  if (!sim) {
    return (
      <div className="my-6 rounded-md border border-dashed border-line p-4 text-xs text-muted">
        Simulasi tidak ditemukan.
      </div>
    );
  }
  return <SimulationEmbed sim={sim} />;
}
