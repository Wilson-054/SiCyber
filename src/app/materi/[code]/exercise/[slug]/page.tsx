import { notFound, redirect } from "next/navigation";
import { createClient } from "@/../utils/supabase/server";
import { getItemNav } from "@/../utils/item-nav";
import { getCategorySequenceState, itemKey } from "@/../utils/progress-lock";
import ExerciseWorkspace from "@/../utils/Quiz/exercise-workspace";
import type { ExerciseCriteria } from "@/../utils/Quiz/types";
import { BackLink, InfoBox, PageHeader, PageLead, PageShell, PageTitle } from "@/app/ui";

export default async function ExerciseDetailPage({
  params,
}: {
  params: Promise<{ code: string; slug: string }>;
}) {
  const { code, slug } = await params;
  const supabase = await createClient();

  const { data: category, error: categoryError } = await supabase
    .from("categories")
    .select("id, owasp_rank, name")
    .eq("owasp_rank", code.trim().toUpperCase())
    .maybeSingle();
  if (categoryError) throw new Error(`Gagal memuat kategori: ${categoryError.message}`);
  if (!category) notFound();

  const { data: exercise } = await supabase
    .from("exercises")
    .select("id, slug, title, description, scenario_config, success_criteria")
    .eq("category_id", category.id)
    .eq("slug", slug)
    .single();
  if (!exercise) notFound();

  const criteria = exercise.success_criteria as ExerciseCriteria;
  if (!criteria?.type) notFound();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  let isLastExercise = false;
  if (user) {
    const state = await getCategorySequenceState(supabase, user.id, category.id);
    const key = itemKey("exercise", exercise.id);

    if (!state.unlockedKeys.has(key)) {
      redirect(`/materi/${category.owasp_rank}`);
    }

    const last = state.sequence[state.sequence.length - 1];
    isLastExercise = !!last && itemKey(last.type, last.id) === key;
  } else {
    const { data: allExercises } = await supabase
      .from("exercises")
      .select("id, order_index")
      .eq("category_id", category.id)
      .order("order_index", { ascending: true });
    const list = allExercises ?? [];
    isLastExercise = list.length > 0 && list[list.length - 1].id === exercise.id;
  }

  const { data: hints } = await supabase
    .from("exercise_hints")
    .select("id, hint_order, content")
    .eq("exercise_id", exercise.id)
    .order("hint_order", { ascending: true });

  const { data: feedbackRows } = await supabase
    .from("exercise_feedback")
    .select("outcome, notification_message, explanation, implementation_notes")
    .eq("exercise_id", exercise.id);

  const feedbackByOutcome = {
    success: feedbackRows?.find((f) => f.outcome === "success"),
    failure: feedbackRows?.find((f) => f.outcome === "failure"),
  };

  let initialCounters = { hints_used: 0, attempts_count: 0, exercise_completed: false };
  if (user) {
    const { data: progress } = await supabase
      .from("user_progress")
      .select("hints_used, attempts_count, exercise_completed")
      .eq("user_id", user.id)
      .eq("exercise_id", exercise.id)
      .maybeSingle();

    if (progress) {
      initialCounters = {
        hints_used: progress.hints_used ?? 0,
        attempts_count: progress.attempts_count ?? 0,
        exercise_completed: progress.exercise_completed ?? false,
      };
    }
  }

  const nav = await getItemNav(supabase, {
    categoryId: category.id,
    rank: category.owasp_rank,
    current: { type: "exercise", id: exercise.id },
    userId: user?.id ?? null,
  });

  return (
    <PageShell>
      <BackLink href={`/materi/${category.owasp_rank}`}>← {category.name}</BackLink>

      <PageHeader>
        <PageTitle>{exercise.title}</PageTitle>
        {exercise.description && (
          <PageLead>{exercise.description}</PageLead>
        )}
      </PageHeader>

      {!user && (
        <InfoBox compact className="mb-6">
          Masuk untuk menyimpan progres latihan ini.
        </InfoBox>
      )}

      <ExerciseWorkspace
        categoryId={category.id}
        categoryCode={category.owasp_rank}
        exerciseId={exercise.id}
        hints={hints ?? []}
        scenarioConfig={exercise.scenario_config ?? {}}
        criteria={criteria}
        feedbackByOutcome={feedbackByOutcome}
        initialCounters={initialCounters}
        nav={nav}
        isLastExercise={isLastExercise}
      />
    </PageShell>
  );
}