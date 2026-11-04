"use client";

import Link from "next/link";
import ModalDialog from "@/app/components/ui/ModalDialog";

type RecommendedCategory = { id: string; code: string; name: string } | null;

export default function NextCategoryPrompt({
  recommended,
  onClose,
}: {
  recommended: RecommendedCategory;
  onClose: () => void;
}) {
  return (
    <ModalDialog onClose={onClose} labelledBy="next-category-title">
      <div className="rounded-2xl border border-[#21262D] bg-[#0D1117] p-6 shadow-xl">
        <p className="font-mono text-xs uppercase tracking-widest text-[#F0883E]">Kategori Selesai</p>

        <h2 id="next-category-title" className="mt-2 text-lg font-semibold text-[#E6EDF3]">
          Kamu sudah menyelesaikan seluruh materi kategori ini.
        </h2>

        {recommended ? (
          <p className="mt-3 text-sm leading-relaxed text-[#8B949E]">
            Berdasarkan hasil onboarding kamu, kami merekomendasikan lanjut ke{" "}
            <span className="font-medium text-[#E6EDF3]">{recommended.name}</span> ({recommended.code}).
          </p>
        ) : (
          <p className="mt-3 text-sm leading-relaxed text-[#8B949E]">
            Belum ada rekomendasi kategori berikutnya. Kamu bisa memilih sendiri dari daftar kategori.
          </p>
        )}

        <div className="mt-6 flex flex-col gap-2">
          {recommended && (
            <Link
              href={`/materi/${recommended.code}`}
              className="rounded-md bg-[#F0883E] py-3 text-center text-sm font-medium text-[#0D1117] transition-colors hover:bg-[#F0883E]/90"
            >
              Lanjut ke {recommended.name}
            </Link>
          )}

          <Link
            href="/materi"
            className="rounded-md border border-[#21262D] py-3 text-center text-sm text-[#C9D1D9] transition-colors hover:border-[#F0883E] hover:text-[#F0883E]"
          >
            Pilih kategori lain sendiri
          </Link>

          <button
            type="button"
            onClick={onClose}
            className="py-3 text-xs text-[#8B949E] transition-colors hover:text-[#C9D1D9]"
          >
            Tutup
          </button>
        </div>
      </div>
    </ModalDialog>
  );
}
