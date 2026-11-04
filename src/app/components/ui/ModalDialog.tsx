"use client";

import { useEffect, useRef, type ReactNode } from "react";

/* Dialog modal di atas elemen <dialog> native: focus trap, tombol Escape,
   dan "inert" untuk isi halaman di belakangnya diurus browser. */
export default function ModalDialog({
  onClose,
  labelledBy,
  children,
}: {
  onClose: () => void;
  labelledBy: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
    // Cegah halaman di belakang ikut tergulir selama dialog terbuka.
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
      if (d?.open) d.close();
    };
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={labelledBy}
      onCancel={(e) => {
        // Escape: biarkan induk yang memutuskan (ia akan melepas dialog ini).
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        // Klik pada latar (bukan isi) menutup dialog.
        if (e.target === ref.current) onClose();
      }}
      className="m-auto w-full max-w-md bg-transparent p-0 text-inherit backdrop:bg-black/60"
    >
      {children}
    </dialog>
  );
}
