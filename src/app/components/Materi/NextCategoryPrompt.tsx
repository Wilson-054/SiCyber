"use client";

import Link from "next/link";
import ModalDialog from "@/app/components/ui/ModalDialog";

type RecommendedCategory = { code: string; name: string } | null;

export default function NextCategoryPrompt({
  recommended,
  certificateCode,
  certificateName,
  newlyEarned,
  onClose,
}: {
  recommended: RecommendedCategory;
  certificateCode: string;
  certificateName: string;
  newlyEarned: boolean;
  onClose: () => void;
}) {
  return (
    <ModalDialog onClose={onClose} labelledBy="next-category-title">
      <div className="rounded-2xl border border-line bg-bg p-6 shadow-xl">
        <p className="font-mono text-xs uppercase tracking-widest text-accent">Kategori Selesai</p>

        <h2 id="next-category-title" className="mt-2 text-lg font-semibold text-fg">
          Kamu sudah menyelesaikan seluruh materi kategori ini.
        </h2>

        <div className="mt-4 rounded-md border border-ok/40 bg-ok-strong/10 px-4 py-3">
          <p className="text-sm font-medium text-ok">
            {newlyEarned
              ? `Sertifikat ${certificateCode} sudah terbit`
              : `Sertifikat ${certificateCode} sudah kamu miliki`}
          </p>
          <p className="mt-1 text-sm text-fg-soft">{certificateName}</p>
        </div>

        {recommended ? (
          <p className="mt-3 text-sm leading-relaxed text-muted">
            Berdasarkan hasil onboarding kamu, kami merekomendasikan lanjut ke{" "}
            <span className="font-medium text-fg">{recommended.name}</span> ({recommended.code}).
          </p>
        ) : (
          <p className="mt-3 text-sm leading-relaxed text-muted">
            Kamu sudah menyelesaikan semua kategori. Kamu bisa membuka kembali materi mana pun dari daftar kategori.
          </p>
        )}

        <div className="mt-6 flex flex-col gap-2">
          {recommended && (
            <Link
              href={`/materi/${recommended.code}`}
              className="rounded-md bg-accent py-3 text-center text-sm font-medium text-bg transition-colors hover:bg-accent/90"
            >
              Lanjut ke {recommended.name}
            </Link>
          )}

          <Link
            href="/sertifikat"
            className="rounded-md border border-ok/50 py-3 text-center text-sm text-ok transition-colors hover:bg-ok-strong/10"
          >
            Lihat sertifikat
          </Link>

          <Link
            href="/materi"
            className="rounded-md border border-line py-3 text-center text-sm text-fg-soft transition-colors hover:border-accent hover:text-accent"
          >
            Pilih kategori lain sendiri
          </Link>

          <button
            type="button"
            onClick={onClose}
            className="py-3 text-xs text-muted transition-colors hover:text-fg-soft"
          >
            Tutup
          </button>
        </div>
      </div>
    </ModalDialog>
  );
}