import { redirect } from "next/navigation";
import { createClient } from "@/../utils/supabase/server";
import { getCompletionCertificate, getUserCertificates } from "@/../utils/certifications";
import CertificateCard from "@/app/sertifikat/CertificateCard";
import { getLockedUntil } from "@/../utils/username-cooldown";
import EditNameForm from "@/app/sertifikat/EditNameForm";
import { BackLink, Eyebrow, InfoBox, PageShell } from "@/app/ui";

export default async function SertifikatPage() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("username, username_changed_at")
    .eq("id", user.id)
    .single();

  const list = await getUserCertificates(supabase, user.id);
  const completion = await getCompletionCertificate(supabase, user.id, list);

  const username = profile?.username?.trim() || null;
  const lockedUntil = getLockedUntil(profile?.username_changed_at ?? null);

  return (
    <PageShell>
      <BackLink href="/materi">← Daftar Kategori</BackLink>

      <header className="mb-10 border-b border-line pb-8">
        <Eyebrow>Sertifikat Saya</Eyebrow>
        <EditNameForm currentName={username} lockedUntil={lockedUntil?.toISOString() ?? null} />
        <p className="mt-3 text-sm text-muted">
          {username
            ? "Nama ini akan tercetak di sertifikat. Pastikan sudah benar sebelum mengunduh."
            : "Atur nama terlebih dahulu. Nama ini akan tercetak di sertifikat."}
        </p>
      </header>

      {list.length === 0 ? (
        <InfoBox>
          Belum ada sertifikat. Lulus post-test sebuah kategori untuk
          mendapatkan sertifikat pertamamu.
        </InfoBox>
      ) : (
        <div className="space-y-4">
          {completion && (
            <CertificateCard key={completion.code} cert={completion} displayName={username} />
          )}
          {list.map((cert) => (
            <CertificateCard key={cert.code} cert={cert} displayName={username} />
          ))}
        </div>
      )}
    </PageShell>
  );
}