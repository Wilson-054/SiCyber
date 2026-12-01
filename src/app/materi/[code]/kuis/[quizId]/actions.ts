"use server";

import { createClient } from "@/../utils/supabase/server";
import { getQuizAccess } from "@/../utils/progress-lock";
import { getUserCertificates } from "@/../utils/certifications";
import {
  computeQuizStatus,
  getQuizById,
  isAssessmentKind,
  isPassing,
  isTabLimitReached,
  loadAttempts,
  quizDurationMs,
  seededShuffle,
  type AttemptRow,
  type AttemptStatus,
  type QuizMeta,
} from "@/../utils/Quiz/quiz";
import {
  getAssessmentAccess,
  getAssessmentSummary,
  type AssessmentSummary,
} from "@/../utils/Quiz/assessment";
import type { ReviewMap } from "@/../utils/Quiz/multiple-choice-quiz";

export type QuizQuestionDTO = {
  id: string;
  question_text: string;
  order_index: number;
  quiz_options: { id: string; option_text: string; order_index: number }[];
};

export type StartQuizResult =
  | {
      ok: true;
      attemptId: string;
      // null = waktu tidak terbatas.
      expiresAt: string | null;
      questions: QuizQuestionDTO[];
      status: AttemptStatus;
      draftAnswers: Record<string, string>;
      tabSwitches: number;
    }
  | { ok: false; error: string; status?: AttemptStatus; attemptClosed?: boolean };

export type RecordTabSwitchResult =
  | { ok: true; count: number; limitReached: boolean }
  | { ok: false };

export type NextCategory = { code: string; name: string } | null;

export type SubmitQuizSuccess = {
  ok: true;
  score: number;
  total: number;
  passed: boolean;
  timedOut: boolean;
  tabLimitReached: boolean;
  review: ReviewMap;
  status: AttemptStatus;
  categoryCompleted: boolean;
  newlyEarned: boolean;
  // True saat percobaan kedua gagal berturut-turut (kuis biasa dan post-test).
  reconsider: boolean;
  nextCategory: NextCategory;
  // Hanya terisi setelah tes akhir dikirim: nilai tes awal dan tes akhir.
  assessment: AssessmentSummary | null;
};

export type SubmitQuizResult =
  | SubmitQuizSuccess
  | { ok: false; error: string; attemptClosed?: boolean };

type Supabase = Awaited<ReturnType<typeof createClient>>;

type KeyedQuestion = {
  id: string;
  explanation: string | null;
  quiz_options: { id: string; score_value: number }[];
};

async function loadKeyedQuestions(supabase: Supabase, quizId: string): Promise<KeyedQuestion[]> {
  const { data, error } = await supabase
    .from("quiz_questions")
    .select("id, explanation, quiz_options(id, score_value)")
    .eq("quiz_id", quizId)
    .overrideTypes<KeyedQuestion[], { merge: false }>();
  if (error) throw new Error(error.message);
  return data ?? [];
}

// Setiap soal punya tepat satu opsi dengan score_value > 0: itulah kuncinya.
function scoreAnswers(questions: KeyedQuestion[], answers: Record<string, string>) {
  let score = 0;
  const review: ReviewMap = {};
  const stored: Record<string, string> = {};

  for (const q of questions) {
    const key = q.quiz_options.find((o) => o.score_value > 0)!;
    const chosen = q.quiz_options.find((o) => o.id === answers[q.id]);
    if (chosen) {
      stored[q.id] = chosen.id;
      if (chosen.id === key.id) score += 1;
    }
    review[q.id] = { correctOptionId: key.id, explanation: q.explanation };
  }

  return { score, total: questions.length, review, stored };
}

// Menutup percobaan yang waktunya habis saat user pergi: nilai draf terakhir.
async function closeWithDraft(
  supabase: Supabase,
  attempt: AttemptRow,
  questions: KeyedQuestion[],
  submittedAtIso: string
) {
  const { score, total, stored } = scoreAnswers(questions, attempt.answers ?? {});
  const { error } = await supabase
    .from("quiz_results")
    .update({ score, total, answers: stored, submitted_at: submittedAtIso })
    .eq("id", attempt.id)
    .is("submitted_at", null);
  if (error) throw new Error(error.message);
}

// Menambah tab_switches satu kali tanpa RPC: compare-and-swap pada nilai yang dibaca.
// Kalau baris sudah berubah (dua kejadian berbarengan), baca ulang lalu coba lagi.
// Mengembalikan nilai baru, atau null kalau percobaan sudah tidak terbuka.
async function incrementTabSwitches(
  supabase: Supabase,
  attemptId: string,
  current: number
): Promise<number | null> {
  let base = current;
  for (let i = 0; i < 3; i++) {
    const { data, error } = await supabase
      .from("quiz_results")
      .update({ tab_switches: base + 1 })
      .eq("id", attemptId)
      .eq("tab_switches", base)
      .is("submitted_at", null)
      .select("tab_switches")
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (data) return (data as { tab_switches: number }).tab_switches;

    const { data: fresh, error: freshError } = await supabase
      .from("quiz_results")
      .select("tab_switches, submitted_at")
      .eq("id", attemptId)
      .maybeSingle();
    if (freshError) throw new Error(freshError.message);
    const row = fresh as { tab_switches: number | null; submitted_at: string | null } | null;
    if (!row || row.submitted_at) return null;
    base = row.tab_switches ?? 0;
  }
  return null;
}

// Acak soal dan opsi dengan seed = waktu mulai percobaan (created_at). Seed yang
// sama menghasilkan urutan yang sama, jadi urutan tetap saat percobaan dilanjutkan.
// Opsi diurutkan dulu menurut order_index karena urutan dari database tidak dijamin.
function orderQuestions(questions: QuizQuestionDTO[], seed: number): QuizQuestionDTO[] {
  const withShuffledOptions = questions.map((q, i) => ({
    ...q,
    quiz_options: seededShuffle(
      [...q.quiz_options].sort((a, b) => a.order_index - b.order_index),
      seed + i + 1
    ).map((o, j) => ({ ...o, order_index: j })),
  }));
  return seededShuffle(withShuffledOptions, seed);
}

// Kategori berikutnya yang belum selesai dengan skor onboarding tertinggi.
// Seri (atau belum ada skor) dimenangkan kategori dengan order_index lebih awal.
async function findNextCategory(supabase: Supabase, userId: string): Promise<NextCategory> {
  const [certificates, categoriesRes, interestRes] = await Promise.all([
    getUserCertificates(supabase, userId),
    supabase
      .from("categories")
      .select("id, owasp_rank, name")
      .order("order_index", { ascending: true })
      .overrideTypes<{ id: string; owasp_rank: string; name: string }[], { merge: false }>(),
    supabase
      .from("quiz_results")
      .select("score, quizzes!inner(category_id)")
      .eq("user_id", userId)
      .eq("quizzes.kind", "interest")
      .not("submitted_at", "is", null)
      .order("submitted_at", { ascending: true })
      .overrideTypes<{ score: number | null; quizzes: { category_id: string } }[], { merge: false }>(),
  ]);
  if (categoriesRes.error) throw new Error(categoriesRes.error.message);
  if (interestRes.error) throw new Error(interestRes.error.message);

  const done = new Set(certificates.map((c) => c.code));

  // Urutan ascending: hasil onboarding terbaru per kategori yang dipakai.
  const interest = new Map<string, number>();
  for (const r of interestRes.data ?? []) interest.set(r.quizzes.category_id, r.score ?? 0);

  let best: { owasp_rank: string; name: string } | null = null;
  let bestScore = -1;
  for (const c of categoriesRes.data ?? []) {
    if (done.has(c.owasp_rank)) continue;
    const s = interest.get(c.id) ?? 0;
    if (s > bestScore) {
      best = c;
      bestScore = s;
    }
  }

  return best ? { code: best.owasp_rank, name: best.name } : null;
}

// Kuis kategori memakai urutan materi (getQuizAccess). Tes awal/akhir tidak punya
// kategori dan memakai aturannya sendiri (getAssessmentAccess).
async function resolveStartableQuiz(
  supabase: Supabase,
  userId: string,
  quizId: string
): Promise<{ ok: true; quiz: QuizMeta } | { ok: false; error: string }> {
  const meta = await getQuizById(supabase, quizId);
  if (meta && isAssessmentKind(meta.kind)) {
    const attempts = await loadAttempts(supabase, userId, meta.id);
    const access = await getAssessmentAccess(supabase, userId, { id: meta.id, kind: meta.kind }, attempts);
    if (access.status === "locked") return { ok: false, error: access.message };
    return { ok: true, quiz: meta };
  }

  const access = await getQuizAccess(supabase, userId, quizId);
  if (access.status === "not_found") return { ok: false, error: "Kuis tidak ditemukan." };
  if (access.status === "locked") {
    return { ok: false, error: "Kuis ini masih terkunci. Selesaikan item sebelumnya terlebih dahulu." };
  }
  return { ok: true, quiz: access.quiz };
}

export async function startQuiz(quizId: string): Promise<StartQuizResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Kamu harus login untuk mengerjakan kuis." };

  const resolved = await resolveStartableQuiz(supabase, user.id, quizId);
  if (!resolved.ok) return { ok: false, error: resolved.error };
  const { quiz } = resolved;

  const { data: questions, error: questionsError } = await supabase
    .from("quiz_questions")
    .select("id, question_text, order_index, quiz_options(id, option_text, order_index)")
    .eq("quiz_id", quiz.id)
    .order("order_index", { ascending: true })
    .overrideTypes<QuizQuestionDTO[], { merge: false }>();
  if (questionsError) throw new Error(questionsError.message);
  if (!questions || questions.length === 0) return { ok: false, error: "Kuis ini belum punya soal." };

  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const attempts = await loadAttempts(supabase, user.id, quiz.id);
  const createdTimes = attempts.map((a) => a.created_at);

  const open = attempts.find((a) => !a.submitted_at);
  if (open) {
    // Percobaan masih berjalan: lanjutkan dengan urutan soal yang sama.
    if (open.expires_at == null || new Date(open.expires_at).getTime() >= nowMs) {
      // Melanjutkan berarti user sempat meninggalkan halaman (reload, tab ditutup,
      // pindah halaman): dihitung satu kali, lalu batas dicek sebelum dilanjutkan.
      const count = await incrementTabSwitches(supabase, open.id, open.tab_switches ?? 0);
      const status = computeQuizStatus(quiz, createdTimes, nowMs);

      if (count === null) {
        // Percobaan baru saja ditutup di tempat lain (mis. kirim dari tab lain).
        return {
          ok: false,
          error: "Percobaan ini sudah ditutup. Muat ulang halaman.",
          status,
          attemptClosed: true,
        };
      }

      if (isTabLimitReached(count)) {
        const keyed = await loadKeyedQuestions(supabase, quiz.id);
        await closeWithDraft(supabase, open, keyed, nowIso);
        return {
          ok: false,
          error:
            "Percobaanmu ditutup karena kamu terlalu sering meninggalkan halaman kuis. Jawaban yang sudah tersimpan telah dinilai.",
          status,
          attemptClosed: true,
        };
      }

      return {
        ok: true,
        attemptId: open.id,
        expiresAt: open.expires_at,
        questions: orderQuestions(questions, new Date(open.created_at).getTime()),
        status,
        draftAnswers: open.answers ?? {},
        tabSwitches: count,
      };
    }
    // Waktunya sudah habis saat user pergi: nilai draf terakhir lalu lanjut.
    const keyed = await loadKeyedQuestions(supabase, quiz.id);
    await closeWithDraft(supabase, open, keyed, open.expires_at ?? nowIso);
  }

  const before = computeQuizStatus(quiz, createdTimes, nowMs);
  if (before.remaining !== null && before.remaining <= 0) {
    return {
      ok: false,
      error: isAssessmentKind(quiz.kind)
        ? "Tes ini hanya dapat dikerjakan satu kali dan sudah kamu kerjakan."
        : "Percobaanmu habis. Tunggu sampai satu percobaan kembali.",
      status: before,
    };
  }

  const expiresAt =
    quiz.durationMinutes == null
      ? null
      : new Date(nowMs + quizDurationMs(quiz.durationMinutes)).toISOString();
  const { data: inserted, error: insertError } = await supabase
    .from("quiz_results")
    .insert({
      user_id: user.id,
      quiz_id: quiz.id,
      total: questions.length,
      answers: {},
      created_at: nowIso,
      expires_at: expiresAt,
    })
    .select("id")
    .single();
  if (insertError || !inserted) {
    console.error("[startQuiz] insert quiz_results gagal", insertError);
    return { ok: false, error: "Gagal memulai percobaan. Coba lagi." };
  }

  return {
    ok: true,
    attemptId: inserted.id as string,
    expiresAt,
    questions: orderQuestions(questions, nowMs),
    status: computeQuizStatus(quiz, [...createdTimes, nowIso], nowMs),
    draftAnswers: {},
    tabSwitches: 0,
  };
}

// Dipanggil klien setiap jendela kuis kehilangan fokus (blur). Server yang menyimpan
// hitungan supaya reload tidak mereset; klien memakai count untuk peringatan/auto-submit.
export async function recordTabSwitch(quizId: string): Promise<RecordTabSwitchResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false };

  const attempts = await loadAttempts(supabase, user.id, quizId);
  const open = attempts.find((a) => !a.submitted_at);
  if (!open) return { ok: false };

  const count = await incrementTabSwitches(supabase, open.id, open.tab_switches ?? 0);
  if (count === null) return { ok: false };
  return { ok: true, count, limitReached: isTabLimitReached(count) };
}

// Autosave: simpan jawaban terakhir ke percobaan yang sedang berjalan.
// Sengaja tanpa validasi: draf hanya milik user sendiri dan disaring saat dinilai.
export async function saveDraftAnswers(
  quizId: string,
  answers: Record<string, string>
): Promise<void> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return;

  await supabase
    .from("quiz_results")
    .update({ answers })
    .eq("user_id", user.id)
    .eq("quiz_id", quizId)
    .is("submitted_at", null);
}

// Selalu menilai jawaban yang dikirim, termasuk yang dikirim otomatis saat waktu habis.
export async function submitQuiz(
  quizId: string,
  answers: Record<string, string>
): Promise<SubmitQuizResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Kamu harus login untuk mengerjakan kuis." };

  const quiz = await getQuizById(supabase, quizId);
  if (!quiz) return { ok: false, error: "Kuis tidak ditemukan." };

  const attempts = await loadAttempts(supabase, user.id, quiz.id);
  const open = attempts.find((a) => !a.submitted_at);
  if (!open) {
    return {
      ok: false,
      error: "Tidak ada percobaan yang sedang berjalan. Mulai percobaan baru dari halaman kuis.",
      attemptClosed: true,
    };
  }

  const questions = await loadKeyedQuestions(supabase, quiz.id);
  const { score, total, review, stored } = scoreAnswers(questions, answers ?? {});

  const nowMs = Date.now();
  const expiresMs = open.expires_at ? new Date(open.expires_at).getTime() : null;

  const { data: updated, error: updateError } = await supabase
    .from("quiz_results")
    .update({ score, total, answers: stored, submitted_at: new Date(nowMs).toISOString() })
    .eq("id", open.id)
    .is("submitted_at", null)
    .select("id")
    .maybeSingle();
  if (updateError) throw new Error(updateError.message);
  if (!updated) {
    return { ok: false, error: "Percobaan ini sudah dikirim sebelumnya.", attemptClosed: true };
  }

  const passed = isPassing(score, total);
  const categoryCompleted = passed && quiz.kind === "posttest";
  const earlierPass = attempts.some(
    (a) => a.id !== open.id && a.submitted_at && isPassing(a.score, a.total)
  );

  // Gagal dua kali berturut-turut: percobaan ini gagal, satu-satunya percobaan
  // sebelumnya yang sudah dikirim juga gagal, dan belum pernah lulus.
  const earlierSubmitted = attempts.filter((a) => a.id !== open.id && a.submitted_at);
  const reconsider =
    (quiz.kind === "quiz" || quiz.kind === "posttest") &&
    !passed &&
    !earlierPass &&
    earlierSubmitted.length === 1;

  return {
    ok: true,
    score,
    total,
    passed,
    timedOut: expiresMs !== null && nowMs > expiresMs,
    tabLimitReached: isTabLimitReached(open.tab_switches),
    // Tes awal/akhir tidak menampilkan kunci jawaban, jadi tidak ikut dikirim ke klien.
    review: isAssessmentKind(quiz.kind) ? {} : review,
    status: computeQuizStatus(
      quiz,
      attempts.map((a) => a.created_at),
      nowMs
    ),
    categoryCompleted,
    newlyEarned: categoryCompleted && !earlierPass,
    reconsider,
    nextCategory: categoryCompleted ? await findNextCategory(supabase, user.id) : null,
    assessment:
      quiz.kind === "post_assessment" ? await getAssessmentSummary(supabase, user.id) : null,
  };
}