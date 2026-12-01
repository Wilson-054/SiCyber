import { notFound, redirect } from "next/navigation";
import { createClient } from "@/../utils/supabase/server";
import { getQuizAccess } from "@/../utils/progress-lock";
import { getItemNav } from "@/../utils/item-nav";
import {
  computeAttemptStatus,
  loadAttempts,
  passingScore,
} from "@/../utils/Quiz/quiz";
import { BackLink, InfoBox, PageHeader, PageLead, PageShell, PageTitle } from "@/app/ui";
import QuizClient from "./quiz-client";

export default async function QuizPage({
  params,
}: {
  params: Promise<{ code: string; quizId: string }>;
}) {
  const { code, quizId } = await params;
  const supabase = await createClient();

  const { data: category } = await supabase
    .from("categories")
    .select("id, owasp_rank, name")
    .eq("owasp_rank", code.trim().toUpperCase())
    .maybeSingle();
  if (!category) notFound();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const backLink = (
    <BackLink href={`/materi/${category.owasp_rank}`}>← {category.name}</BackLink>
  );

  if (!user) {
    return (
      <PageShell>
        {backLink}
        <InfoBox>
          Masuk dulu untuk mengerjakan kuis. Hasil dan progresmu tersimpan di akunmu.
        </InfoBox>
      </PageShell>
    );
  }

  const access = await getQuizAccess(supabase, user.id, quizId);
  if (access.status === "not_found" || access.quiz.category_id !== category.id) notFound();
  if (access.status === "locked") redirect(`/materi/${category.owasp_rank}`);

  const { quiz, passed } = access;
  const issuesCertificate = quiz.kind === "posttest";

  const [{ count }, attempts, nav] = await Promise.all([
    supabase.from("quiz_questions").select("id", { count: "exact", head: true }).eq("quiz_id", quiz.id),
    loadAttempts(supabase, user.id, quiz.id),
    getItemNav(supabase, {
      categoryId: category.id,
      rank: category.owasp_rank,
      current: { type: issuesCertificate ? "posttest" : "quiz", id: quiz.id },
      userId: user.id,
    }),
  ]);

  const status = computeAttemptStatus(
    attempts.map((a) => a.created_at),
    quiz.maxAttempts
  );
  const nowMs = Date.now();
  const hasOpenAttempt = attempts.some(
    (a) => !a.submitted_at && a.expires_at && new Date(a.expires_at).getTime() > nowMs
  );

  const questionCount = count ?? 0;

  return (
    <PageShell>
      {backLink}

      <PageHeader>
        <PageTitle>{quiz.title}</PageTitle>
        <PageLead className="max-w-xl">
          {quiz.description ??
            (issuesCertificate
              ? `Lulus kuis ini untuk mendapatkan sertifikat kategori ${category.name}.`
              : `Kuis kategori ${category.name}.`)}
        </PageLead>
      </PageHeader>

      <QuizClient
        quizId={quiz.id}
        categoryCode={category.owasp_rank}
        categoryName={category.name}
        questionCount={questionCount}
        durationMinutes={quiz.durationMinutes}
        passMark={passingScore(questionCount)}
        initialStatus={status}
        initialHasOpenAttempt={hasOpenAttempt}
        alreadyPassed={passed}
        issuesCertificate={issuesCertificate}
        nav={nav}
      />
    </PageShell>
  );
}