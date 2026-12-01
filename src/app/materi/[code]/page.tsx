import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/../utils/supabase/server";
import { buildSequence, computeUnlockedKeys, itemKey } from "@/../utils/progress-lock";
import { getCategoryQuizzes, getPassedQuizIds, type QuizGroup } from "@/../utils/Quiz/quiz";
import { AlertBox, BackLink, Eyebrow, InfoBox, PageLead, PageShell, PageTitle, Pill } from "@/app/ui";

export const revalidate = 3600;

type Material = {
  id: string;
  title: string;
  content: string;
  order_index: number;
};

type Exercise = {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  order_index: number;
};

type ListItem = {
  key: string;
  type: "material" | "exercise" | "quiz" | "posttest";
  title: string;
  excerpt: string | null;
  order_index: number;
  href: string;
  completed: boolean;
  inProgress: boolean;
  locked: boolean;
};

const TYPE_LABEL: Record<ListItem["type"], string> = {
  material: "Materi",
  exercise: "Latihan",
  quiz: "Kuis",
  posttest: "Kuis",
};

function quizExcerpt(q: QuizGroup, withCertificate: boolean): string {
  if (q.description) return q.description;
  const parts = [`${q.questionCount} soal pilihan ganda`, "Lulus dengan skor minimal 80%"];
  if (q.maxAttempts != null) parts.push(`Maksimal ${q.maxAttempts} percobaan`);
  if (withCertificate) parts.push("Lulus untuk mendapatkan sertifikat");
  return parts.join(". ") + ".";
}

export default async function CategoryPage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;

  const rank = code.trim().toUpperCase();

  const supabase = await createClient();

  const { data: category, error: categoryError } = await supabase
    .from("categories")
    .select("id, name, description, owasp_rank")
    .eq("owasp_rank", rank)
    .maybeSingle();

  if (categoryError) throw new Error(`Gagal memuat kategori: ${categoryError.message}`);
  if (!category) notFound();

  const slug = String(category.owasp_rank);

  const [{ data: materials, error: materialsError }, { data: exercises, error: exercisesError }] =
    await Promise.all([
      supabase
        .from("materials")
        .select("id, title, content, order_index")
        .eq("category_id", category.id)
        .order("order_index", { ascending: true }),
      supabase
        .from("exercises")
        .select("id, slug, title, description, order_index")
        .eq("category_id", category.id)
        .order("order_index", { ascending: true }),
    ]);

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const completedMaterialIds = new Set<string>();
  const completedExerciseIds = new Set<string>();
  const attemptedExerciseIds = new Set<string>();

  let progressError: string | null = null;

  if (user) {
    const { data: progress, error } = await supabase
      .from("user_progress")
      .select("material_id, material_completed, exercise_id, exercise_completed, attempts_count")
      .eq("user_id", user.id)
      .eq("category_id", category.id);

    if (error) progressError = error.message;

    for (const row of progress ?? []) {
      if (row.material_id && row.material_completed) {
        completedMaterialIds.add(row.material_id);
      }
      if (row.exercise_id) {
        if (row.exercise_completed) {
          completedExerciseIds.add(row.exercise_id);
        } else if ((row.attempts_count ?? 0) > 0) {
          attemptedExerciseIds.add(row.exercise_id);
        }
      }
    }
  }

  let quizGroups: QuizGroup[] = [];
  let posttestQuiz: QuizGroup | null = null;
  let passedQuizIds = new Set<string>();
  let quizError: string | null = null;
  try {
    const data = await getCategoryQuizzes(supabase, category.id);
    quizGroups = data.quizzes;
    posttestQuiz = data.posttest;
    if (user) passedQuizIds = await getPassedQuizIds(supabase, user.id, category.id);
  } catch (e) {
    quizError = e instanceof Error ? e.message : "Gagal memuat kuis.";
  }

  const items: ListItem[] = [
    ...(materials ?? []).map((m: Material) => ({
      key: `material-${m.id}`,
      type: "material" as const,
      title: m.title,
      excerpt: m.content,
      order_index: m.order_index,
      href: `/materi/${slug}/${m.id}`,
      completed: completedMaterialIds.has(m.id),
      inProgress: false,
      locked: false,
    })),
    ...(exercises ?? []).map((ex: Exercise) => {
      const completed = completedExerciseIds.has(ex.id);
      return {
        key: `exercise-${ex.id}`,
        type: "exercise" as const,
        title: ex.title,
        excerpt: ex.description,
        order_index: ex.order_index,
        href: `/materi/${slug}/exercise/${ex.slug}`,
        completed,
        inProgress: !completed && attemptedExerciseIds.has(ex.id),
        locked: false,
      };
    }),
    ...quizGroups.map((q) => ({
      key: itemKey("quiz", q.id),
      type: "quiz" as const,
      title: q.title,
      excerpt: quizExcerpt(q, false),
      order_index: q.order_index,
      href: `/materi/${slug}/kuis/${q.id}`,
      completed: passedQuizIds.has(q.id),
      inProgress: false,
      locked: false,
    })),
  ];

  const sequence = buildSequence(materials ?? [], exercises ?? [], quizGroups);
  const completedKeys = new Set(items.filter((it) => it.completed).map((it) => it.key));
  const unlockedKeys = computeUnlockedKeys(sequence, completedKeys);
  const positionByKey = new Map(sequence.map((s, i) => [itemKey(s.type, s.id), i] as const));

  items.sort((a, b) => (positionByKey.get(a.key) ?? 0) - (positionByKey.get(b.key) ?? 0));
  if (user) {
    for (const it of items) it.locked = !unlockedKeys.has(it.key);
  }

  if (posttestQuiz) {
    const allDone = items.every((it) => it.completed);
    items.push({
      key: `posttest-${posttestQuiz.id}`,
      type: "posttest",
      title: posttestQuiz.title,
      excerpt: quizExcerpt(posttestQuiz, true),
      order_index: Number.MAX_SAFE_INTEGER,
      href: `/materi/${slug}/kuis/${posttestQuiz.id}`,
      completed: passedQuizIds.has(posttestQuiz.id),
      inProgress: false,
      locked: user ? !allDone : false,
    });
  }

  const errorMessage =
    materialsError?.message ?? exercisesError?.message ?? progressError ?? quizError;
  const hasError = !!errorMessage;

  return (
    <PageShell>
      <BackLink href="/materi">← Semua kategori</BackLink>

      <header className="mb-10 border-b border-line pb-8">
        <Eyebrow>{category.owasp_rank}</Eyebrow>
        <PageTitle>{category.name}</PageTitle>
        {category.description && (
          <PageLead className="max-w-xl">{category.description}</PageLead>
        )}
      </header>

      {hasError && (
        <AlertBox className="mb-6">
          Gagal memuat sebagian konten: {errorMessage}
        </AlertBox>
      )}

      {!hasError && items.length === 0 && (
        <InfoBox>
          Belum ada materi atau latihan untuk kategori ini.
        </InfoBox>
      )}

      <div className="space-y-4">
        {items.map((item, i) => {
          const isPosttest = item.type === "posttest";
          const isContent = item.type === "material" || item.type === "exercise";

          const content = (
            <>
              <div className="mb-2 flex items-center justify-between">
                <span className="font-mono text-xs text-muted">{String(i + 1).padStart(2, "0")}</span>
                <div className="flex items-center gap-2">
                  {item.locked && (
                    <Pill className="border-line bg-bg text-muted">
                      Terkunci
                    </Pill>
                  )}
                  {item.completed && (
                    <Pill className="border-ok-strong/40 bg-ok-strong/10 text-ok">
                      ✓ {isContent ? "Selesai" : "Lulus"}
                    </Pill>
                  )}
                  {item.inProgress && (
                    <Pill className="border-accent/40 bg-accent/10 text-accent">
                      Sedang dikerjakan
                    </Pill>
                  )}
                  <Pill
                    className={`uppercase tracking-wide ${
                      item.type === "material"
                        ? "border-line text-muted"
                        : isPosttest
                        ? "border-accent bg-accent/10 font-medium text-accent"
                        : "border-accent/40 text-accent"
                    }`}
                  >
                    {TYPE_LABEL[item.type]}
                  </Pill>
                  {isPosttest && (
                    <Pill className="border-ok/40 bg-ok/10 text-ok">
                      Sertifikat
                    </Pill>
                  )}
                </div>
              </div>
              <h2 className="mb-2 text-lg font-medium text-fg group-hover:text-white">{item.title}</h2>
              {item.locked ? (
                <p className="text-sm leading-relaxed text-muted">
                  Selesaikan item sebelumnya untuk membuka ini.
                </p>
              ) : (
                item.excerpt && (
                  <p className="line-clamp-2 text-sm leading-relaxed text-muted">{item.excerpt}</p>
                )
              )}
            </>
          );

          const baseBox = `block rounded-md border bg-surface px-5 py-5 ${
            isPosttest ? "border-accent/40" : "border-line"
          }`;

          if (item.locked) {
            return (
              <div key={item.key} aria-disabled="true" className={`${baseBox} cursor-not-allowed opacity-60`}>
                {content}
              </div>
            );
          }

          return (
            <Link
              key={item.key}
              href={item.href}
              className={`group ${baseBox} transition-colors hover:border-accent/50 hover:bg-surface-hover`}
            >
              {content}
            </Link>
          );
        })}
      </div>
    </PageShell>
  );
}