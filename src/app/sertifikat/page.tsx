import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/../utils/supabase/server";
import { getUserCertificates } from "@/../utils/certifications";
import CertificateCard from "@/app/sertifikat/CertificateCard";
import EditNameForm from "@/app/sertifikat/EditNameForm";

export default async function SertifikatPage() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("username")
    .eq("id", user.id)
    .single();

  const list = await getUserCertificates(supabase, user.id);

  // null = belum punya nama. Email sengaja tidak dipakai sebagai cadangan
  // karena nama ini tercetak di sertifikat.
  const username = profile?.username?.trim() || null;

  return (
    <main className="min-h-screen bg-bg text-fg">
      <div className="mx-auto max-w-3xl px-6 py-16">
        <Link
          href="/materi"
          className="mb-8 inline-flex items-center gap-1.5 font-mono text-xs uppercase tracking-wider text-muted hover:text-accent"
        >
          ← Daftar Kategori
        </Link>

        <header className="mb-10 border-b border-line pb-8">
          <p className="mb-2 font-mono text-xs uppercase tracking-[0.2em] text-accent">
            Sertifikat Saya
          </p>
          <EditNameForm currentName={username} />
          <p className="mt-3 text-sm text-muted">
            {username
              ? "Nama ini akan tercetak di sertifikat. Pastikan sudah benar sebelum mengunduh."
              : "Atur nama terlebih dahulu. Nama ini akan tercetak di sertifikat."}
          </p>
        </header>

        {list.length === 0 ? (
          <div className="rounded-md border border-line bg-surface px-4 py-6 text-sm text-muted">
            Belum ada sertifikat. Lulus post-test sebuah kategori untuk
            mendapatkan sertifikat pertamamu.
          </div>
        ) : (
          <div className="space-y-4">
            {list.map((cert) => (
              <CertificateCard key={cert.code} cert={cert} displayName={username} />
            ))}
          </div>
        )}
      </div>
    </main>
  );
}