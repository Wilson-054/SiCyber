import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Children, isValidElement } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { createClient } from "@/../utils/supabase/server";
import {
  buildSequence,
  getCategorySequenceState,
  itemKey,
  type CategorySequenceState,
} from "@/../utils/progress-lock";
import { getCategoryQuizzes, type QuizGroup } from "@/../utils/Quiz/quiz";
import MarkCompleteButton from "@/app/components/Materi/MarkCompleteButton";
import SimulationEmbedLazy from "@/app/components/Materi/SimulationEmbedLazy";
import type { SimulationRow } from "@/app/components/Materi/SimulationEmbed";

export const revalidate = 3600;

type Material = {
  id: string;
  title: string;
  content: string;
  order_index: number;
};

type NavItem = { label: string; title: string; href: string };

const markdownComponents = {
  h2: (props: React.ComponentProps<"h2">) => (
    <h2 className="mb-3 mt-8 text-xl font-semibold text-[#E6EDF3]" {...props} />
  ),
  h3: (props: React.ComponentProps<"h3">) => (
    <h3 className="mb-2 mt-6 text-lg font-medium text-[#E6EDF3]" {...props} />
  ),
  p: (props: React.ComponentProps<"p">) => (
    <p className="mb-4 text-sm leading-relaxed text-[#C9D1D9]" {...props} />
  ),
  ul: (props: React.ComponentProps<"ul">) => (
    <ul className="mb-4 ml-5 list-disc space-y-1.5 text-sm text-[#C9D1D9]" {...props} />
  ),
  ol: (props: React.ComponentProps<"ol">) => (
    <ol className="mb-4 ml-5 list-decimal space-y-1.5 text-sm text-[#C9D1D9]" {...props} />
  ),
  li: (props: React.ComponentProps<"li">) => <li className="pl-1" {...props} />,
  strong: (props: React.ComponentProps<"strong">) => (
    <strong className="font-semibold text-[#E6EDF3]" {...props} />
  ),
  a: (props: React.ComponentProps<"a">) => (
    <a className="text-[#F0883E] underline underline-offset-2" {...props} />
  ),
  code: (props: React.ComponentProps<"code">) => (
    <code className="rounded bg-[#161B22] px-1.5 py-0.5 font-mono text-xs text-[#F0883E]" {...props} />
  ),
  pre: (props: React.ComponentProps<"pre">) => (
    <pre
      className="mb-4 overflow-x-auto rounded-md border border-[#21262D] bg-[#161B22] p-4 text-xs leading-relaxed"
      {...props}
    />
  ),
};

function isSimBlock(children: React.ReactNode) {
  const first = Children.toArray(children)[0];
  return (
    isValidElement<{ className?: string }>(first) &&
    !!first.props.className?.includes("language-simulation")
  );
}

export default async function MaterialDetailPage({
  params,
}: {
  params: Promise<{ code: string; materialId: string }>;
}) {
  const { code, materialId } = await params;
  const supabase = await createClient();
  const { data: category, error: categoryError } = await supabase
    .from("categories")
    .select("id, owasp_rank, name")
    .eq("owasp_rank", code.trim().toUpperCase())
    .maybeSingle();

  if (categoryError) throw new Error(`Gagal memuat kategori: ${categoryError.message}`);
  if (!category) notFound();

  const rank = category.owasp_rank as string;

  const [{ data: materials }, { data: exercises }, quizData] = await Promise.all([
    supabase
      .from("materials")
      .select("id, title, content, order_index")
      .eq("category_id", category.id)
      .order("order_index", { ascending: true }),
    supabase
      .from("exercises")
      .select("id, slug, title, order_index")
      .eq("category_id", category.id)
      .order("order_index", { ascending: true }),
    getCategoryQuizzes(supabase, category.id).catch(() => ({
      quizzes: [] as QuizGroup[],
      posttest: null as QuizGroup | null,
    })),
  ]);

  const list = (materials ?? []) as Material[];
  const material = list.find((m) => m.id === materialId) ?? null;
  if (!material) notFound();

  const exerciseList = exercises ?? [];
  const { quizzes, posttest } = quizData;

  const sequence = buildSequence(list, exerciseList, quizzes);
  const seqIndex = sequence.findIndex((s) => s.type === "material" && s.id === material.id);

  const navByKey = new Map<string, NavItem>();
  for (const m of list) {
    navByKey.set(itemKey("material", m.id), {
      label: "Materi",
      title: m.title,
      href: `/materi/${rank}/${m.id}`,
    });
  }
  for (const ex of exerciseList) {
    navByKey.set(itemKey("exercise", ex.id), {
      label: "Latihan",
      title: ex.title,
      href: `/materi/${rank}/exercise/${ex.slug}`,
    });
  }
  for (const q of quizzes) {
    navByKey.set(itemKey("quiz", q.id), {
      label: "Kuis",
      title: q.title,
      href: `/materi/${rank}/kuis/${q.id}`,
    });
  }

  const prevSeq = seqIndex > 0 ? sequence[seqIndex - 1] : null;
  const nextSeq = seqIndex >= 0 && seqIndex < sequence.length - 1 ? sequence[seqIndex + 1] : null;

  const prev = prevSeq ? navByKey.get(itemKey(prevSeq.type, prevSeq.id)) ?? null : null;
  let next: NavItem | null = null;
  if (nextSeq) {
    next = navByKey.get(itemKey(nextSeq.type, nextSeq.id)) ?? null;
  } else if (posttest) {
    next = { label: "Post-test", title: posttest.title, href: `/materi/${rank}/kuis/${posttest.id}` };
  }

  const { data: simRows } = await supabase
    .from("simulations")
    .select("id, template, config")
    .eq("material_id", material.id);
  const simMap = new Map<string, SimulationRow>((simRows ?? []).map((s) => [s.id, s]));

  const components = {
    ...markdownComponents,
    pre: (props: React.ComponentProps<"pre">) =>
      isSimBlock(props.children) ? <>{props.children}</> : markdownComponents.pre(props),
    code: (props: React.ComponentProps<"code">) =>
      props.className?.includes("language-simulation") ? (
        <SimulationEmbedLazy sim={simMap.get(String(props.children).trim())} />
      ) : (
        markdownComponents.code(props)
      ),
  };

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const key = itemKey("material", material.id);
  const lastSeq = sequence[sequence.length - 1];
  const isLastInCategory = !!lastSeq && itemKey(lastSeq.type, lastSeq.id) === key;

  let alreadyCompleted = false;
  let nextLocked = false;

  if (user) {
    const state: CategorySequenceState = await getCategorySequenceState(
      supabase,
      user.id,
      category.id
    );

    if (!state.unlockedKeys.has(key)) {
      redirect(`/materi/${rank}`);
    }

    alreadyCompleted = state.completedKeys.has(key);

    if (nextSeq) {
      nextLocked = !state.unlockedKeys.has(itemKey(nextSeq.type, nextSeq.id));
    } else if (posttest) {
      nextLocked = !state.posttest.unlocked;
    }
  }

  return (
    <main className="min-h-screen bg-[#0D1117] text-[#E6EDF3]">
      <div className="mx-auto max-w-3xl px-6 py-16">
        <Link
          href={`/materi/${rank}`}
          className="mb-8 inline-flex items-center gap-1.5 font-mono text-xs uppercase tracking-wider text-[#8B949E] hover:text-[#F0883E]"
        >
          ← {category.name}
        </Link>

        <header className="mb-8 border-b border-[#21262D] pb-6">
          <h1 className="text-3xl font-semibold tracking-tight">{material.title}</h1>
        </header>

        <article>
          <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
            {material.content}
          </ReactMarkdown>
        </article>

        <div className="mt-10 flex items-center justify-between gap-4 border-t border-[#21262D] pt-6">
          {prev ? (
            <Link
              href={prev.href}
              className="max-w-[30%] truncate font-mono text-xs text-[#8B949E] hover:text-[#F0883E]"
            >
              ← {prev.label}: {prev.title}
            </Link>
          ) : (
            <span />
          )}

          <MarkCompleteButton
            materialId={material.id}
            categoryId={category.id}
            categoryCode={rank}
            initialCompleted={alreadyCompleted}
            isLastMaterial={isLastInCategory}
          />

          {next ? (
            nextLocked ? (
              <span
                aria-disabled="true"
                title="Selesaikan item ini terlebih dahulu untuk membuka berikutnya."
                className="max-w-[30%] cursor-not-allowed truncate text-right font-mono text-xs text-[#8B949E] opacity-50"
              >
                {next.label}: {next.title}
              </span>
            ) : (
              <Link
                href={next.href}
                className="max-w-[30%] truncate text-right font-mono text-xs text-[#8B949E] hover:text-[#F0883E]"
              >
                {next.label}: {next.title} →
              </Link>
            )
          ) : (
            <span />
          )}
        </div>
      </div>
    </main>
  );
}