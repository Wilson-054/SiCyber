"use client";

import { useEffect, useState, useTransition } from "react";
import { updateUsername } from "@/app/sertifikat/actions";
import { USERNAME_MAX_LENGTH } from "@/../utils/auth-rules";
import { USERNAME_COOLDOWN_DAYS, formatDateTimeId } from "@/../utils/username-cooldown";
import { PageTitle } from "@/app/ui";

export default function EditNameForm({
  currentName,
  lockedUntil: initialLockedUntil,
}: {
  currentName: string | null;
  lockedUntil: string | null;
}) {
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [value, setValue] = useState(currentName ?? "");
  const [error, setError] = useState<string | null>(null);
  const [lockedUntil, setLockedUntil] = useState<Date | null>(
    initialLockedUntil ? new Date(initialLockedUntil) : null
  );
  const [isPending, startTransition] = useTransition();

  // Esc menutup popup (tidak saat sedang menyimpan).
  useEffect(() => {
    if (!confirming) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && !isPending) setConfirming(false);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [confirming, isPending]);

  function handleSaveClick() {
    setError(null);
    // Tidak ada perubahan: tidak perlu konfirmasi maupun memanggil server.
    if (currentName && value.trim() === currentName) {
      setEditing(false);
      return;
    }
    setConfirming(true);
  }

  function handleConfirm() {
    startTransition(async () => {
      const res = await updateUsername(value);
      setConfirming(false);
      if (res.ok) {
        setValue(res.username);
        setEditing(false);
        setLockedUntil(res.lockedUntil ? new Date(res.lockedUntil) : null);
      } else {
        setError(res.error);
      }
    });
  }

  function handleCancel() {
    setValue(currentName ?? "");
    setError(null);
    setEditing(false);
  }

  if (!editing) {
    return (
      <div>
        <div className="flex flex-wrap items-center gap-3">
          {currentName ? (
            <PageTitle>{currentName}</PageTitle>
          ) : (
            <p className="text-xl text-muted">Belum ada nama</p>
          )}
          <button
            onClick={() => setEditing(true)}
            disabled={lockedUntil !== null}
            className="rounded-md border border-line px-3 py-1.5 text-xs text-muted transition-colors hover:border-accent/50 hover:text-accent disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:border-line disabled:hover:text-muted"
          >
            {currentName ? "Ubah Nama" : "Atur Nama"}
          </button>
        </div>
        {lockedUntil && (
          <p className="mt-2 text-xs text-muted">
            Nama baru bisa diganti lagi pada {formatDateTimeId(lockedUntil)}.
          </p>
        )}
      </div>
    );
  }

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <input
          value={value}
          onChange={(e) => setValue(e.target.value)}
          maxLength={USERNAME_MAX_LENGTH}
          autoFocus
          disabled={isPending}
          className="w-full max-w-sm rounded-md border border-line bg-bg px-3 py-2 text-lg text-fg outline-none focus:border-accent"
        />
        <button
          onClick={handleSaveClick}
          disabled={isPending}
          className="rounded-md bg-accent px-3 py-2 text-xs font-medium text-bg hover:bg-accent/90 disabled:opacity-60"
        >
          Simpan
        </button>
        <button
          onClick={handleCancel}
          disabled={isPending}
          className="px-2 py-2 text-xs text-muted hover:text-fg-soft"
        >
          Batal
        </button>
      </div>
      {error && <p className="mt-2 text-xs text-danger">{error}</p>}

      {confirming && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4"
          onClick={() => !isPending && setConfirming(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="confirm-name-title"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-md border border-line bg-surface p-6"
          >
            <h2 id="confirm-name-title" className="text-lg font-semibold text-fg">
              Simpan nama ini?
            </h2>
            <p className="mt-3 break-words rounded-md border border-line bg-bg px-3 py-2 text-fg">
              {value.trim()}
            </p>
            <p className="mt-3 text-sm text-muted">
              Nama ini akan tercetak di sertifikat. Setelah disimpan, kamu tidak bisa
              mengganti nama lagi selama {USERNAME_COOLDOWN_DAYS} hari.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                onClick={() => setConfirming(false)}
                disabled={isPending}
                className="px-3 py-2 text-xs text-muted hover:text-fg-soft disabled:opacity-60"
              >
                Periksa lagi
              </button>
              <button
                onClick={handleConfirm}
                disabled={isPending}
                className="rounded-md bg-accent px-3 py-2 text-xs font-medium text-bg hover:bg-accent/90 disabled:opacity-60"
              >
                {isPending ? "Menyimpan…" : "Ya, simpan"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}