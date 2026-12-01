import Link from "next/link";
import type { ComponentProps, ReactElement, ReactNode } from "react";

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

/* Tombol sekunder: bingkai tipis, berubah ke warna accent saat disorot. */
export function GhostButton({ className, type = "button", ...props }: ComponentProps<"button">) {
  return (
    <button
      {...props}
      type={type}
      className={cx(
        "rounded border border-line px-3 py-2 text-xs text-muted transition-colors hover:border-accent hover:text-accent",
        className
      )}
    />
  );
}

/* ---------- Komponen baru (halaman login, signup, materi) ---------- */

/* Label untuk field form. Beda dari `Label` di atas (yang <p>, mono, mb-1). */
export function FieldLabel({ className, ...props }: ComponentProps<"label">) {
  return (
    <label
      {...props}
      className={cx("mb-1.5 block text-xs uppercase tracking-wide text-muted", className)}
    />
  );
}

/* Teks kecil berwarna accent di atas judul halaman. */
export function Eyebrow({ className, ...props }: ComponentProps<"p">) {
  return (
    <p
      {...props}
      className={cx("mb-2 font-mono text-xs uppercase tracking-[0.2em] text-accent", className)}
    />
  );
}

/* Kotak pesan error. Margin bawah tidak ada di bawaan: tambahkan lewat
   className (mis. "mb-6") sesuai kebutuhan halaman. */
export function AlertBox({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      {...props}
      className={cx(
        "rounded-md border border-accent/40 bg-accent/10 px-4 py-3 text-sm text-accent",
        className
      )}
    />
  );
}

/* Tombol utama berwarna accent. Default type "submit".
   `size` menentukan lebar dan padding (teks selalu text-sm font-medium):
   - "full" (bawaan): selebar wadah, dipakai form login/signup.
   - "lg": otomatis selebar isi, px-6 py-2.
   - "md": otomatis selebar isi, px-5 py-2.
   - "sm": otomatis selebar isi, px-4 py-2 (tombol di dalam panel simulasi).
   Bila `href` diberikan, yang dirender adalah <Link> (tanpa type). */
type PrimarySize = "full" | "lg" | "md" | "sm";

const primarySizes: Record<PrimarySize, string> = {
  full: "w-full px-4 py-2.5",
  lg: "px-6 py-2",
  md: "px-5 py-2",
  sm: "px-4 py-2",
};

const primaryBase =
  "rounded-md bg-accent text-sm font-medium text-bg transition-colors hover:bg-accent/90";

type PrimaryButtonProps = ComponentProps<"button"> & { size?: PrimarySize };
type PrimaryLinkProps = ComponentProps<typeof Link> & { size?: PrimarySize };

export function PrimaryButton(props: PrimaryButtonProps): ReactElement;
export function PrimaryButton(props: PrimaryLinkProps): ReactElement;
export function PrimaryButton(props: PrimaryButtonProps | PrimaryLinkProps) {
  if ("href" in props) {
    const { size = "full", className, ...rest } = props;
    return <Link {...rest} className={cx(primaryBase, primarySizes[size], className)} />;
  }
  const { size = "full", className, type = "submit", ...rest } = props;
  return (
    <button {...rest} type={type} className={cx(primaryBase, primarySizes[size], className)} />
  );
}

/* ---------- Komponen baru (halaman kategori, materi, latihan, kuis) ---------- */

/* Kerangka halaman konten. Lebar bawaan max-w-3xl; `wide` memakai max-w-4xl
   (mis. daftar kategori). */
export function PageShell({ wide, children }: { wide?: boolean; children: ReactNode }) {
  return (
    <main className="min-h-screen bg-bg text-fg">
      <div className={cx("mx-auto px-6 py-16", wide ? "max-w-4xl" : "max-w-3xl")}>{children}</div>
    </main>
  );
}

/* Tautan kembali di atas halaman. */
export function BackLink({ className, ...props }: ComponentProps<typeof Link>) {
  return (
    <Link
      {...props}
      className={cx(
        "mb-8 inline-flex items-center gap-1.5 font-mono text-xs uppercase tracking-wider text-muted hover:text-accent",
        className
      )}
    />
  );
}

/* Pembungkus judul halaman detail (garis bawah). Header dengan jarak lain
   (mis. mb-10 pb-8) ditulis langsung sebagai <header>. */
export function PageHeader({ className, ...props }: ComponentProps<"header">) {
  return <header {...props} className={cx("mb-8 border-b border-line pb-6", className)} />;
}

export function PageTitle({ className, ...props }: ComponentProps<"h1">) {
  return <h1 {...props} className={cx("text-3xl font-semibold tracking-tight", className)} />;
}

/* Paragraf pengantar di bawah judul halaman. Batas lebar (mis. "max-w-xl")
   ditambahkan lewat className. */
export function PageLead({ className, ...props }: ComponentProps<"p">) {
  return <p {...props} className={cx("mt-3 text-sm leading-relaxed text-muted", className)} />;
}

/* Kotak keterangan netral (data kosong, perlu masuk, dst.).
   `compact` mengganti padding vertikal py-6 menjadi py-3. */
export function InfoBox({
  compact,
  className,
  ...props
}: ComponentProps<"div"> & { compact?: boolean }) {
  return (
    <div
      {...props}
      className={cx(
        "rounded-md border border-line bg-surface px-4 text-sm text-muted",
        compact ? "py-3" : "py-6",
        className
      )}
    />
  );
}

/* Lencana bulat kecil. Warna ditambahkan lewat className
   (mis. "border-accent/40 bg-accent/10 text-accent"). */
export function Pill({ className, ...props }: ComponentProps<"span">) {
  return (
    <span
      {...props}
      className={cx("rounded-full border px-2 py-0.5 text-[11px]", className)}
    />
  );
}

/* ---------- Komponen baru (kuis) ---------- */

/* Tombol bingkai tipis untuk aksi sekunder di halaman kuis. Berbeda dari
   `GhostButton` (teks muted, hover accent penuh): teks di sini fg-soft dan
   hover memakai accent/50. Default type "button".
   `wide` mengganti padding horizontal px-4 menjadi px-5.
   Bila `href` diberikan, yang dirender adalah <Link> (tanpa type). */
const outlineBase = "rounded-md border border-line py-2 text-sm text-fg-soft hover:border-accent/50";

type OutlineExtra = { wide?: boolean };
type OutlineButtonProps = ComponentProps<"button"> & OutlineExtra;
type OutlineLinkProps = ComponentProps<typeof Link> & OutlineExtra;

export function OutlineButton(props: OutlineButtonProps): ReactElement;
export function OutlineButton(props: OutlineLinkProps): ReactElement;
export function OutlineButton(props: OutlineButtonProps | OutlineLinkProps) {
  if ("href" in props) {
    const { wide, className, ...rest } = props;
    return <Link {...rest} className={cx(outlineBase, wide ? "px-5" : "px-4", className)} />;
  }
  const { wide, className, type = "button", ...rest } = props;
  return (
    <button
      {...rest}
      type={type}
      className={cx(outlineBase, wide ? "px-5" : "px-4", className)}
    />
  );
}

/* Kotak status hijau (`ok`) atau merah (`danger`): hanya bingkai dan latar.
   Padding dan warna teks ditambahkan lewat className sesuai tempatnya
   (mis. "px-4 py-3 text-sm text-ok"). Untuk status accent/oranye pakai `AlertBox`. */
type StatusTone = "ok" | "danger";

const statusTones: Record<StatusTone, string> = {
  ok: "border-ok-strong/40 bg-ok-strong/10",
  danger: "border-danger/40 bg-danger/10",
};

export function StatusBox({
  tone,
  className,
  ...props
}: ComponentProps<"div"> & { tone: StatusTone }) {
  return <div {...props} className={cx("rounded-md border", statusTones[tone], className)} />;
}

/* ---------- Komponen baru (template simulasi) ---------- */

/* Bingkai kartu standar: sudut rounded-lg, garis tipis, latar surface.
   Berbeda dari `Panel` (rounded-md, p-6, mb-6). Tata letak (flex, h-full,
   overflow-hidden, padding) ditambahkan lewat className. */
export function Card({ className, ...props }: ComponentProps<"div">) {
  return <div {...props} className={cx("rounded-lg border border-line bg-surface", className)} />;
}

/* Baris judul di bagian atas `Card`: garis bawah, teks kecil muted, isi
   dibungkus ke baris baru bila sempit. Tambahkan mis. "justify-between"
   lewat className. */
export function PanelHeader({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      {...props}
      className={cx(
        "flex flex-wrap items-center gap-2 border-b border-line px-4 py-2.5 text-xs text-muted",
        className
      )}
    />
  );
}

/* Potongan teks serangan (payload mentah) berbingkai merah. Cara memenggal baris
   ditentukan tempatnya lewat className ("break-all" atau "break-words"). */
export function PayloadChip({ className, ...props }: ComponentProps<"span">) {
  return (
    <span
      {...props}
      className={cx(
        "min-w-0 rounded border border-danger/40 bg-danger/10 px-2 py-1 font-mono text-xs text-danger-soft",
        className
      )}
    />
  );
}

/* Pil hasil skenario. Warna dari OUTCOME[...].cls ditambahkan lewat className.
   Beda dari `Pill` (px-2, text-[11px]). */
export function OutcomePill({ className, ...props }: ComponentProps<"span">) {
  return (
    <span
      {...props}
      className={cx(
        "inline-block rounded-full border px-2.5 py-0.5 text-xs font-medium",
        className
      )}
    />
  );
}

/* ---------- Komponen baru (bilah progres kuis dan onboarding) ---------- */

/* Bilah progres: trek bg-line dengan isi bg-accent. `percent` 0-100 mengatur
   lebar isi. Atribut ARIA (role, aria-valuenow, dst.) dan jarak (mis. "mb-6")
   diteruskan lewat props / className oleh pemakai. */
export function ProgressBar({
  percent,
  className,
  ...props
}: ComponentProps<"div"> & { percent: number }) {
  return (
    <div {...props} className={cx("h-1.5 w-full rounded-full bg-line", className)}>
      <div className="h-1.5 rounded-full bg-accent transition-all" style={{ width: `${percent}%` }} />
    </div>
  );
}
