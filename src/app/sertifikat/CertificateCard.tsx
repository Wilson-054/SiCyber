"use client";

import { useEffect, useRef, useState } from "react";
import type { UserCertificate } from "@/../utils/certifications";
import {
  downloadCertificate,
  renderCertificate,
} from "@/app/sertifikat/CertificateRenderer";
import { COMPLETION_CERT_CODE } from "@/../utils/certificate-constants";
import { Pill } from "@/app/ui";

function errorMessage(e: unknown, fallback: string): string {
  return e instanceof Error ? e.message : fallback;
}

export default function CertificateCard({
  cert,
  displayName,
}: {
  cert: UserCertificate;
  displayName: string | null; // null = pengguna belum mengatur nama
}) {
  const [expanded, setExpanded] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!expanded || !displayName || !canvasRef.current) return;

    // Cegah setError dari render lama jika kartu ditutup atau datanya berganti.
    let cancelled = false;
    renderCertificate(canvasRef.current, cert, displayName).catch((e) => {
      if (!cancelled) setError(errorMessage(e, "Gagal menampilkan sertifikat."));
    });
    return () => {
      cancelled = true;
    };
  }, [expanded, cert, displayName]);

  function toggleExpanded() {
    setError(null);
    setExpanded((v) => !v);
  }

  async function handleDownload() {
    if (!displayName) return;
    setError(null);
    setDownloading(true);
    try {
      await downloadCertificate(cert, displayName);
    } catch (e) {
      setError(errorMessage(e, "Gagal mengunduh sertifikat."));
    } finally {
      setDownloading(false);
    }
  }

  return (
    <div className="rounded-md border border-line bg-surface px-5 py-5">
      <Pill className="mb-2 inline-block border-accent/40 uppercase tracking-wide text-accent">
        {cert.code === COMPLETION_CERT_CODE ? "Penyelesaian" : `Kategori ${cert.code}`}
      </Pill>

      <h2 className="text-lg font-medium text-fg">{cert.title}</h2>
      <p className="mt-3 font-mono text-xs text-muted">
        {displayName
          ? `Diberikan kepada ${displayName}`
          : "Atur nama di bagian atas halaman sebelum melihat atau mengunduh sertifikat."}
      </p>

      <div className="mt-4 flex flex-wrap gap-2">
        <button
          onClick={toggleExpanded}
          disabled={!displayName}
          aria-expanded={expanded}
          className="rounded-md border border-line px-3 py-1.5 text-xs text-fg-soft transition-colors hover:border-accent hover:text-accent disabled:opacity-60"
        >
          {expanded ? "Sembunyikan Sertifikat ▲" : "Lihat Sertifikat ▼"}
        </button>
        <button
          onClick={handleDownload}
          disabled={!displayName || downloading}
          className="rounded-md bg-accent px-3 py-1.5 text-xs font-medium text-bg transition-colors hover:bg-accent/90 disabled:opacity-60"
        >
          {downloading ? "Menyiapkan…" : "Download PNG"}
        </button>
      </div>

      {error && <p className="mt-2 text-xs text-danger">{error}</p>}

      {expanded && displayName && (
        <div className="mt-5 overflow-hidden rounded-md border border-line">
          <canvas ref={canvasRef} className="block h-auto w-full" />
        </div>
      )}
    </div>
  );
}