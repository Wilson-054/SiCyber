"use client";
import CertificateAwardedModal from "@/app/components/Materi/CertificateAwardedModal";
import { useState, useTransition } from "react";
import { markMaterialComplete } from "@/app/materi/actions";
import type { AwardedCertification } from "@/../utils/certifications";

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
  const [newCertifications, setNewCertifications] = useState<AwardedCertification[]>([]);
  const [showCertModal, setShowCertModal] = useState(false);

  function handleClick() {
    setError(null);
    startTransition(async () => {
      try {
        const result = await markMaterialComplete(materialId, categoryId, categoryCode);
        setCompleted(true);

        if (result.newCertifications.length > 0) {
          setNewCertifications(result.newCertifications);
          setShowCertModal(true);
        }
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
            ? "border border-[#238636]/40 bg-[#238636]/10 text-[#3FB950]"
            : "bg-[#F0883E] text-[#0D1117] hover:bg-[#F0883E]/90 disabled:opacity-60"
        }`}
      >
        {completed ? "✓ Selesai" : isPending ? "Menyimpan…" : "Tandai Selesai"}
      </button>
      {error && <p className="text-xs text-[#F85149]">{error}</p>}

      {showCertModal && (
        <CertificateAwardedModal
          certifications={newCertifications}
          onClose={() => setShowCertModal(false)}
        />
      )}
    </div>
  );
}