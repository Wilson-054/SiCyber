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

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

const POSTTEST_KIND = "posttest";

// Satu-satunya definisi tipe sertifikat di aplikasi.
export type AwardedCertification = {
  code: string;
  title: string;
};

export type UserCertificate = AwardedCertification & {
  issued_at: string;
};

// Bentuk baris hasil query di bawah. Relasinya many-to-one, jadi quizzes dan
// categories bertipe objek (bukan array). Tipe ini dipasang lewat overrideTypes().
type ResultRow = {
  score: number | null;
  total: number | null;
  submitted_at: string | null;
  quizzes: {
    kind: string;
    categories: { owasp_rank: string | null; name: string };
  };
};

const RESULT_SELECT =
  "score, total, submitted_at, quizzes!inner(kind, categories!inner(owasp_rank, name))";

function toCertificate(row: ResultRow): UserCertificate | null {
  if (row.score == null || row.total == null || !row.submitted_at) return null;
  if (!isPassing(row.score, row.total)) return null;
  if (row.quizzes.kind !== POSTTEST_KIND) return null;

  const { owasp_rank, name } = row.quizzes.categories;
  if (!owasp_rank) return null;

  return { code: owasp_rank, title: name, issued_at: row.submitted_at };
}

/**
 * Semua sertifikat yang dipegang user saat ini, dihitung ulang dari quiz_results.
 */
export async function getUserCertificates(
  supabase: SupabaseServerClient,
  userId: string
): Promise<UserCertificate[]> {
  const { data, error } = await supabase
    .from("quiz_results")
    .select(RESULT_SELECT)
    .eq("user_id", userId)
    .eq("quizzes.kind", POSTTEST_KIND)
    .not("submitted_at", "is", null)
    .not("score", "is", null)
    .order("submitted_at", { ascending: true })
    .overrideTypes<ResultRow[], { merge: false }>();

  if (error) {
    console.error("[getUserCertificates] select quiz_results gagal", {
      code: error.code,
      message: error.message,
      details: error.details,
      hint: error.hint,
    });
    return [];
  }

  const byCategory = new Map<string, UserCertificate>();

  // Urutan ascending: percobaan lulus pertama per kategori yang menang.
  for (const row of data ?? []) {
    const cert = toCertificate(row);
    if (!cert || byCategory.has(cert.code)) continue;
    byCategory.set(cert.code, cert);
  }

  return [...byCategory.values()].sort((a, b) => (a.issued_at < b.issued_at ? 1 : -1));
}

/**
 * Untuk popup: sertifikat yang BARU didapat dari satu pengiriman post-test.
 * Panggil dari server action pengiriman kuis setelah hasilnya tersimpan
 * (submitted_at sudah terisi), lalu kembalikan hasilnya ke klien sebagai
 * `newCertifications`. Mengembalikan [] bila bukan post-test, tidak lulus,
 * atau sertifikat kategori itu sudah didapat dari percobaan sebelumnya.
 */
export async function getNewlyAwardedCertifications(
  supabase: SupabaseServerClient,
  userId: string,
  resultId: string
): Promise<AwardedCertification[]> {
  const { data, error } = await supabase
    .from("quiz_results")
    .select(RESULT_SELECT)
    .eq("id", resultId)
    .eq("user_id", userId)
    .maybeSingle()
    .overrideTypes<ResultRow, { merge: false }>();

  if (error) {
    console.error("[getNewlyAwardedCertifications] select gagal", error.message);
    return [];
  }
  if (!data) return [];

  const thisCert = toCertificate(data);
  if (!thisCert) return [];

  // Baru jika percobaan lulus pertama untuk kategori ini adalah percobaan ini.
  const all = await getUserCertificates(supabase, userId);
  const held = all.find((c) => c.code === thisCert.code);
  if (!held || held.issued_at !== thisCert.issued_at) return [];

  return [{ code: thisCert.code, title: thisCert.title }];
}