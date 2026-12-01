import { notFound } from "next/navigation";
import { createClient } from "@/../utils/supabase/server";
import {
  computeQuizStatus,
  getAssessmentQuiz,
  loadAttempts,
  type AssessmentKind,
} from "@/../utils/Quiz/quiz";
import { getAssessmentAccess, getAssessmentSummary } from "@/../utils/Quiz/assessment";
import { BackLink, InfoBox, PageHeader, PageLead, PageShell, PageTitle } from "@/app/ui";
import AssessmentClient from "./assessment-client";

// Halaman ini sengaja tidak ditautkan dari mana pun di aplikasi. Peserta dibuka
// lewat tautan langsung: /tes/pre dan /tes/post.
const PHASES: Record<"pre" | "post", { kind: AssessmentKind; title: string }> = {
  pre: { kind: "pre_assessment", title: "Tes Awal" },
  post: { kind: "post_assessment", title: "Tes Akhir" },
};

export default async function AssessmentPage({
  params,
}: {
  params: Promise<{ phase: string }>;
}) {
  const { phase } = await params;
  if (phase !== "pre" && phase !== "post") notFound();
  const config = PHASES[phase];

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const backLink = <BackLink href="/materi">← Daftar Kategori</BackLink>;

  if (!user) {
    return (
      <PageShell>
        {backLink}
        <InfoBox>Masuk dulu untuk mengerjakan tes. Hasilnya tersimpan di akunmu.</InfoBox>
      </PageShell>
    );
  }

  const quiz = await getAssessmentQuiz(supabase, config.kind);
  if (!quiz || quiz.questionCount === 0) {
    return (
      <PageShell>
        {backLink}
        <InfoBox>{config.title} belum tersedia.</InfoBox>
      </PageShell>
    );
  }

  const attempts = await loadAttempts(supabase, user.id, quiz.id);
  const access = await getAssessmentAccess(supabase, user.id, { id: quiz.id, kind: config.kind }, attempts);
  if (access.status === "locked") {
    return (
      <PageShell>
        {backLink}
        <PageHeader>
          <PageTitle>{config.title}</PageTitle>
        </PageHeader>
        <InfoBox>{access.message}</InfoBox>
      </PageShell>
    );
  }

  const nowMs = Date.now();
  const initialHasOpenAttempt = attempts.some(
    (a) => !a.submitted_at && a.expires_at && new Date(a.expires_at).getTime() > nowMs
  );
  // Percobaan yang waktunya habis saat user pergi dan belum dinilai.
  const needsSettle = attempts.some(
    (a) => !a.submitted_at && !(a.expires_at && new Date(a.expires_at).getTime() > nowMs)
  );
  const initialCompleted = attempts.some((a) => a.submitted_at);

  const initialSummary =
    config.kind === "post_assessment" && initialCompleted
      ? await getAssessmentSummary(supabase, user.id)
      : null;

  return (
    <PageShell>
      {backLink}

      <PageHeader>
        <PageTitle>{quiz.title || config.title}</PageTitle>
        {quiz.description && <PageLead className="max-w-xl">{quiz.description}</PageLead>}
      </PageHeader>

      <AssessmentClient
        quizId={quiz.id}
        phase={phase}
        questionCount={quiz.questionCount}
        durationMinutes={quiz.durationMinutes}
        initialStatus={computeQuizStatus(
          quiz,
          attempts.map((a) => a.created_at),
          nowMs
        )}
        initialHasOpenAttempt={initialHasOpenAttempt}
        initialCompleted={initialCompleted}
        needsSettle={needsSettle}
        initialSummary={initialSummary}
      />
    </PageShell>
  );
}
