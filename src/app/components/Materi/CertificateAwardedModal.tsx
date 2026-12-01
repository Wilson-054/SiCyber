"use client";

import Link from "next/link";
import ModalDialog from "@/app/components/ui/ModalDialog";
import type { UserCertificate } from "@/../utils/certifications";

export default function CertificateAwardedModal({
  certifications,
  onClose,
}: {
  certifications: UserCertificate[];
  onClose: () => void;
}) {
  if (certifications.length === 0) return null;

  return (
    <ModalDialog onClose={onClose} labelledBy="cert-awarded-title">
      <div className="mx-4 rounded-2xl border border-line bg-bg p-6 shadow-xl sm:mx-0">
        <p className="font-mono text-xs uppercase tracking-widest text-accent">
          Sertifikat Baru
        </p>

        <h2 id="cert-awarded-title" className="mt-2 text-lg font-semibold text-fg">
          {certifications.length > 1
            ? "Kamu mendapatkan beberapa sertifikat sekaligus."
            : "Kamu mendapatkan sertifikat baru."}
        </h2>

        <ul className="mt-4 space-y-2">
          {certifications.map((cert) => (
            <li
              key={cert.code}
              className="rounded-md border border-ok-strong/40 bg-ok-strong/10 px-4 py-3 text-sm text-ok"
            >
              <span className="mr-2 rounded-full border border-ok-strong/40 px-2 py-0.5 text-[10px] uppercase tracking-wide">
                {cert.code}
              </span>
              {cert.title}
            </li>
          ))}
        </ul>

        <div className="mt-6 flex flex-col gap-2">
          <Link
            href="/sertifikat"
            className="rounded-md bg-accent py-3 text-center text-sm font-medium text-bg transition-colors hover:bg-accent/90"
          >
            Lihat Sertifikat Saya
          </Link>
          <button
            type="button"
            onClick={onClose}
            className="py-2 text-xs text-muted transition-colors hover:text-fg-soft"
          >
            Tutup
          </button>
        </div>
      </div>
    </ModalDialog>
  );
}