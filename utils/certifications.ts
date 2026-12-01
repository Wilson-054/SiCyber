// Tidak ada tabel sertifikat. Semuanya diturunkan dari quiz_results.
//
// Aturan:
//   - Hanya sertifikat KATEGORI.
//   - Didapat hanya setelah lulus post-test kategori itu (skor >= 80%).
//   - Tanggal terbit = submitted_at percobaan lulus PERTAMA.
//   - Menyelesaikan exercise tidak memberi sertifikat.
//
// Jalur relasi: quiz_results -> quizzes (kind, category_id) -> categories.
// `code` sertifikat = categories.owasp_rank (mis. "A01").

import { createClient } from "@/../utils/supabase/server";
import { isPassing } from "@/../utils/Quiz/quiz";
import { COMPLETION_CERT_CODE, COMPLETION_CERT_TITLE } from "@/../utils/certificate-constants";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

export type UserCertificate = {
  code: string;
  title: string;
  issued_at: string;
};

// Query di bawah sudah memfilter kind = posttest, submitted_at dan score tidak null,
// jadi tipenya dibuat non-null. Kalau query diubah, ubah tipe ini juga.
type ResultRow = {
  score: number;
  total: number | null;
  submitted_at: string;
  quizzes: {
    categories: { owasp_rank: string | null; name: string };
  };
};

/**
 * Semua sertifikat yang dipegang user saat ini, dihitung ulang dari quiz_results.
 */
export async function getUserCertificates(
  supabase: SupabaseServerClient,
  userId: string
): Promise<UserCertificate[]> {
  const { data, error } = await supabase
    .from("quiz_results")
    .select("score, total, submitted_at, quizzes!inner(kind, categories!inner(owasp_rank, name))")
    .eq("user_id", userId)
    .eq("quizzes.kind", "posttest")
    .not("submitted_at", "is", null)
    .not("score", "is", null)
    .order("submitted_at", { ascending: true })
    .overrideTypes<ResultRow[], { merge: false }>();
  if (error) throw new Error(error.message);

  const byCategory = new Map<string, UserCertificate>();

  // Urutan ascending: percobaan lulus pertama per kategori yang menang.
  for (const row of data ?? []) {
    const { owasp_rank, name } = row.quizzes.categories;
    if (!owasp_rank || byCategory.has(owasp_rank)) continue;
    if (!isPassing(row.score, row.total)) continue;
    byCategory.set(owasp_rank, { code: owasp_rank, title: name, issued_at: row.submitted_at });
  }

  return [...byCategory.values()].sort((a, b) => (a.issued_at < b.issued_at ? 1 : -1));
}

// Sertifikat penyelesaian: diturunkan, tidak disimpan. Terbit ketika user memegang
// sertifikat SEMUA kategori yang punya post-test berisi soal. Tanggal terbit =
// tanggal sertifikat kategori yang terakhir didapat.
type RequiredRow = {
  categories: { owasp_rank: string | null };
  quiz_questions: { count: number }[];
};

async function getRequiredCategoryCodes(supabase: SupabaseServerClient): Promise<string[]> {
  const { data, error } = await supabase
    .from("quizzes")
    .select("categories!inner(owasp_rank), quiz_questions(count)")
    .eq("kind", "posttest")
    .overrideTypes<RequiredRow[], { merge: false }>();
  if (error) throw new Error(error.message);

  const codes = new Set<string>();
  for (const row of data ?? []) {
    const code = row.categories?.owasp_rank;
    if (code && (row.quiz_questions?.[0]?.count ?? 0) > 0) codes.add(code);
  }
  return [...codes];
}

export async function getCompletionCertificate(
  supabase: SupabaseServerClient,
  userId: string,
  existing?: UserCertificate[]
): Promise<UserCertificate | null> {
  const [certificates, required] = await Promise.all([
    existing ?? getUserCertificates(supabase, userId),
    getRequiredCategoryCodes(supabase),
  ]);
  if (required.length === 0) return null;

  const held = new Map(certificates.map((c) => [c.code, c]));
  let issuedAt: string | null = null;
  for (const code of required) {
    const cert = held.get(code);
    if (!cert) return null;
    if (!issuedAt || cert.issued_at > issuedAt) issuedAt = cert.issued_at;
  }
  if (!issuedAt) return null;

  return { code: COMPLETION_CERT_CODE, title: COMPLETION_CERT_TITLE, issued_at: issuedAt };
}
