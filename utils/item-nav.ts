import type { SupabaseClient } from "@supabase/supabase-js";
import { buildSequence, getCategorySequenceState, itemKey } from "./progress-lock";
import { getCategoryQuizzes } from "./Quiz/quiz";

export type NavItem = { label: string; title: string; href: string };
export type ItemNavData = {
  prev: NavItem | null;
  next: NavItem | null;
  nextLocked: boolean;
};

type Current = { type: "exercise" | "quiz" | "posttest"; id: string };

// Navigasi sebelumnya dan berikutnya untuk halaman lab dan kuis.
// Urutannya sama dengan halaman materi: materi, lab, kuis, lalu post-test.
export async function getItemNav(
  supabase: SupabaseClient,
  args: { categoryId: string; rank: string; current: Current; userId: string | null }
): Promise<ItemNavData> {
  const { categoryId, rank, current, userId } = args;

  const [{ data: materials }, { data: exercises }, { quizzes, posttest }] = await Promise.all([
    supabase.from("materials").select("id, title, order_index").eq("category_id", categoryId),
    supabase.from("exercises").select("id, slug, title, order_index").eq("category_id", categoryId),
    getCategoryQuizzes(supabase, categoryId),
  ]);

  const materialList = materials ?? [];
  const exerciseList = exercises ?? [];
  const sequence = buildSequence(materialList, exerciseList, quizzes);

  const navByKey = new Map<string, NavItem>();
  for (const m of materialList) {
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

  const posttestNav: NavItem | null = posttest
    ? { label: "Post-test", title: posttest.title, href: `/materi/${rank}/kuis/${posttest.id}` }
    : null;

  const navOf = (i: number) => {
    const item = sequence[i];
    return item ? navByKey.get(itemKey(item.type, item.id)) ?? null : null;
  };

  // Post-test ada di akhir urutan: hanya punya "sebelumnya".
  if (current.type === "posttest") {
    return { prev: navOf(sequence.length - 1), next: null, nextLocked: false };
  }

  const idx = sequence.findIndex((s) => s.type === current.type && s.id === current.id);
  const prev = idx > 0 ? navOf(idx - 1) : null;
  const nextSeq = idx >= 0 ? sequence[idx + 1] ?? null : null;
  const next = nextSeq ? navOf(idx + 1) : posttestNav;

  let nextLocked = false;
  if (userId && next) {
    const state = await getCategorySequenceState(supabase, userId, categoryId);
    nextLocked = nextSeq
      ? !state.unlockedKeys.has(itemKey(nextSeq.type, nextSeq.id))
      : !state.posttest.unlocked;
  }

  return { prev, next, nextLocked };
}
