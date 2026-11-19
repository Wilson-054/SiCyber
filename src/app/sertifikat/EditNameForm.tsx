"use client";

import { useState, useTransition } from "react";
import { updateUsername } from "@/app/sertifikat/actions";
import { USERNAME_MAX_LENGTH } from "@/../utils/auth-rules";

export default function EditNameForm({ currentName }: { currentName: string | null }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(currentName ?? "");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleSave() {
    setError(null);
    startTransition(async () => {
      const res = await updateUsername(value);
      if (res.ok) {
        setValue(res.username);
        setEditing(false);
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
      <div className="flex flex-wrap items-center gap-3">
        {currentName ? (
          <h1 className="text-3xl font-semibold tracking-tight">{currentName}</h1>
        ) : (
          <p className="text-xl text-muted">Belum ada nama</p>
        )}
        <button
          onClick={() => setEditing(true)}
          className="rounded-md border border-line px-3 py-1.5 text-xs text-muted transition-colors hover:border-accent/50 hover:text-accent"
        >
          {currentName ? "Ubah Nama" : "Atur Nama"}
        </button>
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
          onClick={handleSave}
          disabled={isPending}
          className="rounded-md bg-accent px-3 py-2 text-xs font-medium text-bg hover:bg-accent/90 disabled:opacity-60"
        >
          {isPending ? "Menyimpan…" : "Simpan"}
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
    </div>
  );
}