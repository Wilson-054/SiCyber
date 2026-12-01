// Aturan akses dan hasil tes awal (pre_assessment) dan tes akhir (post_assessment).
//
//   - Tes awal hanya bisa DIMULAI selama user belum punya aktivitas belajar:
//     tidak ada baris user_progress (materi selesai, latihan dicoba, hint dibuka)
//     dan tidak ada hasil kuis kategori maupun post-test kategori.
//     Aktivitas yang tercatat hanya itu; membaca materi tanpa menandai selesai
//     tidak terdeteksi.
//   - Tes akhir hanya bisa dimulai setelah sertifikat penyelesaian terbit
//     (semua kategori selesai).
//   - Percobaan yang sudah pernah dibuat (berjalan atau selesai) tidak dikunci
//     ulang, supaya tes yang sedang berjalan tetap bisa dilanjutkan.

import { createClient } from "@/../utils/supabase/server";
import { getCompletionCertificate } from "../certifications";
import {
  ASSESSMENT_KINDS,
  type AssessmentKind,
  type AttemptRow,
} from "./quiz";

type Supabase = Awaited<ReturnType<typeof createClient>>;

export type AssessmentScore = { score: number; total: number };
export type AssessmentSummary = {
  pre: AssessmentScore | null;
  post: AssessmentScore | null;
};

export type AssessmentAccess = { status: "ok" } | { status: "locked"; message: string };

export const PRE_LOCKED_MESSAGE =
  "Tes awal hanya dapat dikerjakan sebelum kamu mulai belajar. Aktivitas belajar sudah tercatat di akunmu, jadi tes ini tidak tersedia lagi.";
export const POST_LOCKED_MESSAGE =
  "Tes akhir dibuka setelah semua kategori selesai dan semua sertifikat kategori sudah kamu dapatkan.";

async function hasStartedLearning(supabase: Supabase, userId: string): Promise<boolean> {
  const [progress, quizResults] = await Promise.all([
    supabase.from("user_progress").select("id", { count: "exact", head: true }).eq("user_id", userId),
    supabase
      .from("quiz_results")
      .select("id, quizzes!inner(kind)", { count: "exact", head: true })
      .eq("user_id", userId)
      .in("quizzes.kind", ["quiz", "posttest"]),
  ]);
  if (progress.error) throw new Error(progress.error.message);
  if (quizResults.error) throw new Error(quizResults.error.message);
  return (progress.count ?? 0) > 0 || (quizResults.count ?? 0) > 0;
}

export async function getAssessmentAccess(
  supabase: Supabase,
  userId: string,
  quiz: { id: string; kind: AssessmentKind },
  attempts: AttemptRow[]
): Promise<AssessmentAccess> {
  if (attempts.length > 0) return { status: "ok" };

  if (quiz.kind === "pre_assessment") {
    return (await hasStartedLearning(supabase, userId))
      ? { status: "locked", message: PRE_LOCKED_MESSAGE }
      : { status: "ok" };
  }

  const completion = await getCompletionCertificate(supabase, userId);
  return completion ? { status: "ok" } : { status: "locked", message: POST_LOCKED_MESSAGE };
}

type SummaryRow = {
  score: number;
  total: number | null;
  quizzes: { kind: AssessmentKind };
};

// Nilai tes awal dan tes akhir yang sudah dikirim. Hanya satu percobaan per tes,
// tapi kalau ada lebih, percobaan pertama yang dipakai.
export async function getAssessmentSummary(
  supabase: Supabase,
  userId: string
): Promise<AssessmentSummary> {
  const { data, error } = await supabase
    .from("quiz_results")
    .select("score, total, quizzes!inner(kind)")
    .eq("user_id", userId)
    .in("quizzes.kind", [...ASSESSMENT_KINDS])
    .not("submitted_at", "is", null)
    .not("score", "is", null)
    .order("submitted_at", { ascending: true })
    .overrideTypes<SummaryRow[], { merge: false }>();
  if (error) throw new Error(error.message);

  const summary: AssessmentSummary = { pre: null, post: null };
  for (const row of data ?? []) {
    const value = { score: row.score, total: row.total ?? 0 };
    if (row.quizzes.kind === "pre_assessment" && !summary.pre) summary.pre = value;
    if (row.quizzes.kind === "post_assessment" && !summary.post) summary.post = value;
  }
  return summary;
}
