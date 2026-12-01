import Link from "next/link";
import { createClient } from "@/../utils/supabase/server";
import { logout } from "@/app/auth/actions";
import { AlertBox, Eyebrow, InfoBox, PageLead, PageShell, PageTitle } from "@/app/ui";

export const revalidate = 3600;

type Category = {
  id: string;
  name: string;
  description: string | null;
  owasp_rank: string;
  order_index: number;
};

export default async function MateriPage() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  // owasp_rank dipakai sebagai slug URL, jadi kategori tanpa rank dilewati.
  const { data: categories, error } = await supabase
    .from("categories")
    .select("id, name, description, owasp_rank, order_index")
    .not("owasp_rank", "is", null)
    .order("order_index", { ascending: true });

  return (
    <PageShell wide>
      <div className="mb-6 flex items-center justify-end gap-3 text-sm">
        {user && (
          <span className="text-muted">
            Masuk sebagai <span className="text-fg">{user.email}</span>
          </span>
        )}
        {user && (
          <Link
            href="/sertifikat"
            className="rounded-md border border-line px-3 py-1.5 text-xs font-medium text-muted transition-colors hover:border-accent/50 hover:text-accent"
          >
            Sertifikat Saya
          </Link>
        )}
        <form action={logout}>
          <button
            type="submit"
            className="rounded-md border border-line px-3 py-1.5 text-xs font-medium text-muted transition-colors hover:border-accent/50 hover:text-accent"
          >
            Keluar
          </button>
        </form>
      </div>

      <header className="mb-12 border-b border-line pb-8">
        <Eyebrow>OWASP Top 10 · 2025</Eyebrow>
        <PageTitle>Jalur Belajar Keamanan Aplikasi Web</PageTitle>
        <PageLead className="max-w-2xl">
          Setiap kategori disusun berdasarkan tingkat keparahan pada OWASP
          Top 10 2025. Pelajari materi pengantar sebelum masuk ke simulasi
          eksploitasi langsung di browser.
        </PageLead>
      </header>

      {error && <AlertBox>Gagal memuat kategori: {error.message}</AlertBox>}

      {!error && (!categories || categories.length === 0) && (
        <InfoBox>
          Belum ada kategori. Pastikan migration sudah dijalankan di
          Supabase SQL Editor.
        </InfoBox>
      )}

      <ol className="space-y-3">
        {categories?.map((cat: Category) => (
          <li key={cat.id}>
            <Link
              href={`/materi/${cat.owasp_rank}`}
              className="group flex items-center gap-5 rounded-md border border-line bg-surface px-5 py-4 transition-colors hover:border-accent/50 hover:bg-surface-hover"
            >
              <span className="font-mono text-lg font-semibold text-accent tabular-nums">
                {cat.owasp_rank}
              </span>
              <span className="h-8 w-px bg-line" aria-hidden="true" />
              <span className="flex-1">
                <span className="block font-medium text-fg group-hover:text-white">
                  {cat.name}
                </span>
                {cat.description && (
                  <span className="mt-0.5 block text-sm text-muted">
                    {cat.description}
                  </span>
                )}
              </span>
              <span
                className="font-mono text-xs text-muted group-hover:text-accent"
                aria-hidden="true"
              >
                →
              </span>
            </Link>
          </li>
        ))}
      </ol>
    </PageShell>
  );
}