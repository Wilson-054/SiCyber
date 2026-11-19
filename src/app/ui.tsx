import type { ComponentProps } from "react";

/* Komponen dasar yang polanya berulang di banyak file.
   Aturan: hanya pola yang muncul minimal 3 kali yang dijadikan komponen.
   Yang spesifik ditulis langsung dengan Tailwind di tempatnya.

   `className` tambahan dipakai untuk MENAMBAH gaya (mis. "mt-4"), bukan untuk
   menimpa gaya bawaan. Urutan string kelas tidak menentukan pemenang di
   Tailwind, jadi menimpa (mis. mb-6 jadi mb-0) tidak dijamin berhasil. */

function cx(...parts: Array<string | undefined | false>): string {
  return parts.filter(Boolean).join(" ");
}

export function Panel({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      {...props}
      className={cx("mb-6 rounded-md border border-line bg-surface p-6", className)}
    />
  );
}

export function Label({ className, ...props }: ComponentProps<"p">) {
  return (
    <p
      {...props}
      className={cx("mb-1 font-mono text-xs uppercase tracking-wider text-muted", className)}
    />
  );
}

export function SectionTitle({ className, ...props }: ComponentProps<"h3">) {
  return <h3 {...props} className={cx("mb-4 text-lg font-medium text-fg", className)} />;
}

/* Kotak kode satu baris atau pendek. */
export function CodeBox({ className, ...props }: ComponentProps<"div">) {
  return (
    <div {...props} className={cx("mt-3 rounded bg-bg p-3 text-xs text-muted", className)} />
  );
}

/* Kotak kode panjang: bisa digulir ke samping dan baris panjang dibungkus. */
export function CodeBlock({ className, ...props }: ComponentProps<"pre">) {
  return (
    <pre
      {...props}
      className={cx(
        "mt-3 overflow-x-auto whitespace-pre-wrap rounded bg-bg p-3 text-xs text-muted",
        className
      )}
    />
  );
}

export function TextInput({ className, ...props }: ComponentProps<"input">) {
  return (
    <input
      {...props}
      className={cx(
        "w-full rounded-md border border-line bg-surface px-3 py-2 text-sm text-fg outline-none focus:border-accent",
        className
      )}
    />
  );
}

/* Sorotan inline untuk potongan kode yang berbahaya. */
export function DangerBadge({ className, ...props }: ComponentProps<"span">) {
  return (
    <span
      {...props}
      className={cx("rounded bg-danger/15 px-1.5 py-0.5 font-mono text-danger", className)}
    />
  );
}