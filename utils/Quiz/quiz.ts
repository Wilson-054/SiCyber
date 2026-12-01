import type { SupabaseClient } from "@supabase/supabase-js";
import type { QuizKind } from "./types";

// Persentase bilangan bulat supaya tidak ada masalah pembulatan desimal.
export const PASSING_PERCENT = 80;
export const PASSING_RATIO = PASSING_PERCENT / 100;
export const ATTEMPT_REGEN_MS = 24 * 60 * 60 * 1000;
// Durasi kuis diambil dari kolom `Time` (menit) di tabel quizzes.
// Nilai bawaan ini hanya dipakai kalau kolomnya kosong atau tidak valid.
export const DEFAULT_QUIZ_DURATION_MINUTES = 60;

export function quizDurationMs(minutes: number): number {
  return minutes * 60 * 1000;
}

function resolveDurationMinutes(time: number | null): number {
  return time != null && Number.isFinite(time) && time > 0
    ? Math.round(time)
    : DEFAULT_QUIZ_DURATION_MINUTES;
}

// Batas meninggalkan halaman kuis (pindah tab/jendela, reload, tutup lalu lanjut).
// Kejadian ke-2 = peringatan keras, kejadian ke-3 = jawaban dikirim otomatis.
export const MAX_TAB_SWITCHES = 3;

export function isTabLimitReached(count: number | null | undefined): boolean {
  return (count ?? 0) >= MAX_TAB_SWITCHES;
}

// Tes awal dan tes akhir (pre/post test) berdiri sendiri: tidak punya kategori,
// tidak masuk urutan materi, dan tidak menerbitkan sertifikat kategori.
// Aturannya dikunci di kode (bukan kolom `attempts`): satu percobaan, tanpa regen.
export const ASSESSMENT_KINDS = ["pre_assessment", "post_assessment"] as const;
export type AssessmentKind = (typeof ASSESSMENT_KINDS)[number];
export const ASSESSMENT_MAX_ATTEMPTS = 1;

export function isAssessmentKind(kind: QuizKind | null | undefined): kind is AssessmentKind {
  return kind === "pre_assessment" || kind === "post_assessment";
}

export function isPassing(score: number | null, total: number | null): boolean {
  if (score == null || !total || total <= 0) return false;
  return score * 100 >= total * PASSING_PERCENT;
}

export function passingScore(total: number): number {
  return Math.ceil((total * PASSING_PERCENT) / 100);
}

// Pengacak berseed: seed yang sama selalu menghasilkan urutan yang sama.
// Dipakai dengan seed = waktu mulai percobaan, sehingga urutan soal tetap sama
// ketika percobaan dilanjutkan tanpa perlu menyimpan urutannya.
function mulberry32(seed: number) {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function seededShuffle<T>(items: readonly T[], seed: number): T[] {
  const rand = mulberry32(seed);
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export interface AttemptStatus {
  used: number;
  remaining: number | null;
  nextRegenAt: string | null;
  maxAttempts: number | null;
}

export function computeAttemptStatus(
  attemptTimes: string[],
  maxAttempts: number | null,
  now: number = Date.now(),
  regenerates: boolean = true
): AttemptStatus {
  if (maxAttempts == null) {
    return { used: attemptTimes.length, remaining: null, nextRegenAt: null, maxAttempts: null };
  }

  // Percobaan yang masih dihitung (dalam 24 jam terakhir), dari yang tertua.
  const active = attemptTimes
    .map((t) => new Date(t).getTime())
    .filter((t) => Number.isFinite(t) && (!regenerates || now - t < ATTEMPT_REGEN_MS))
    .sort((a, b) => a - b);

  return {
    used: active.length,
    remaining: Math.max(0, maxAttempts - active.length),
    // Satu percobaan kembali ketika percobaan tertua lewat 24 jam.
    nextRegenAt:
      !regenerates || active.length === 0
        ? null
        : new Date(active[0] + ATTEMPT_REGEN_MS).toISOString(),
    maxAttempts,
  };
}

// Status percobaan sesuai jenis kuis: tes awal/akhir satu kali tanpa regen,
// kuis biasa mengikuti kolom `attempts` dengan regen 24 jam.
export function computeQuizStatus(
  quiz: { kind: QuizKind; maxAttempts: number | null },
  attemptTimes: string[],
  now: number = Date.now()
): AttemptStatus {
  if (isAssessmentKind(quiz.kind)) {
    return computeAttemptStatus(attemptTimes, ASSESSMENT_MAX_ATTEMPTS, now, false);
  }
  return computeAttemptStatus(attemptTimes, quiz.maxAttempts, now);
}

export type AttemptRow = {
  id: string;
  created_at: string;
  submitted_at: string | null;
  expires_at: string | null;
  score: number | null;
  total: number | null;
  answers: Record<string, string> | null;
  tab_switches: number | null;
};

export async function loadAttempts(
  supabase: SupabaseClient,
  userId: string,
  quizId: string
): Promise<AttemptRow[]> {
  const { data, error } = await supabase
    .from("quiz_results")
    .select("id, created_at, submitted_at, expires_at, score, total, answers, tab_switches")
    .eq("user_id", userId)
    .eq("quiz_id", quizId)
    .overrideTypes<AttemptRow[], { merge: false }>();
  if (error) throw new Error(error.message);
  return data ?? [];
}

export type QuizGroup = {
  id: string;
  title: string;
  description: string | null;
  order_index: number;
  kind: QuizKind;
  maxAttempts: number | null;
  durationMinutes: number;
  questionCount: number;
};

// category_id null hanya untuk tes awal/akhir.
export type QuizMeta = Omit<QuizGroup, "questionCount"> & { category_id: string | null };

type QuizRow = {
  id: string;
  title: string;
  description: string | null;
  order_index: number;
  kind: QuizKind;
  attempts: number | null;
  Time: number | null;
};

export async function getCategoryQuizzes(
  supabase: SupabaseClient,
  categoryId: string
): Promise<{ quizzes: QuizGroup[]; posttest: QuizGroup | null }> {
  const { data, error } = await supabase
    .from("quizzes")
    .select("id, title, description, order_index, kind, attempts, Time, quiz_questions(count)")
    .eq("category_id", categoryId)
    .in("kind", ["quiz", "posttest"])
    .order("order_index", { ascending: true })
    .overrideTypes<(QuizRow & { quiz_questions: { count: number }[] })[], { merge: false }>();
  if (error) throw new Error(error.message);

  const all: QuizGroup[] = (data ?? [])
    .map(({ quiz_questions, attempts, Time, ...q }) => ({
      ...q,
      maxAttempts: attempts,
      durationMinutes: resolveDurationMinutes(Time),
      questionCount: quiz_questions?.[0]?.count ?? 0,
    }))
    .filter((q) => q.questionCount > 0);

  return {
    quizzes: all.filter((q) => q.kind === "quiz"),
    posttest: all.find((q) => q.kind === "posttest") ?? null,
  };
}

export async function getQuizById(
  supabase: SupabaseClient,
  quizId: string
): Promise<QuizMeta | null> {
  const { data, error } = await supabase
    .from("quizzes")
    .select("id, category_id, title, description, order_index, kind, attempts, Time")
    .eq("id", quizId)
    .maybeSingle()
    .overrideTypes<QuizRow & { category_id: string | null }, { merge: false }>();
  if (error) throw new Error(error.message);
  if (!data) return null;

  const { attempts, Time, ...rest } = data;
  return { ...rest, maxAttempts: attempts, durationMinutes: resolveDurationMinutes(Time) };
}

export type AssessmentQuiz = QuizMeta & { questionCount: number };

// Tes awal/akhir dicari lewat kind. Kalau ada lebih dari satu baris, yang
// order_index terkecil dipakai.
export async function getAssessmentQuiz(
  supabase: SupabaseClient,
  kind: AssessmentKind
): Promise<AssessmentQuiz | null> {
  const { data, error } = await supabase
    .from("quizzes")
    .select("id, category_id, title, description, order_index, kind, attempts, Time, quiz_questions(count)")
    .eq("kind", kind)
    .order("order_index", { ascending: true })
    .limit(1)
    .maybeSingle()
    .overrideTypes<
      QuizRow & { category_id: string | null; quiz_questions: { count: number }[] },
      { merge: false }
    >();
  if (error) throw new Error(error.message);
  if (!data) return null;

  const { attempts, Time, quiz_questions, ...rest } = data;
  return {
    ...rest,
    maxAttempts: attempts,
    durationMinutes: resolveDurationMinutes(Time),
    questionCount: quiz_questions?.[0]?.count ?? 0,
  };
}

export async function getPassedQuizIds(
  supabase: SupabaseClient,
  userId: string,
  categoryId: string
): Promise<Set<string>> {
  const { data, error } = await supabase
    .from("quiz_results")
    .select("quiz_id, score, total, quizzes!inner(category_id)")
    .eq("user_id", userId)
    .eq("quizzes.category_id", categoryId)
    .not("submitted_at", "is", null)
    .overrideTypes<
      { quiz_id: string | null; score: number | null; total: number | null }[],
      { merge: false }
    >();
  if (error) throw new Error(error.message);

  const passed = new Set<string>();
  for (const r of data ?? []) {
    if (r.quiz_id && isPassing(r.score, r.total)) passed.add(r.quiz_id);
  }
  return passed;
}