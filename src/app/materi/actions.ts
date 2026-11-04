"use server";

import { createClient } from "@/../utils/supabase/server";
import { revalidatePath } from "next/cache";
import type { AwardedCertification } from "@/app/components/Materi/CertificateAwardedModal";
import {
  assertItemUnlocked,
  getCategorySequenceState,
  isSequenceComplete,
} from "@/../utils/progress-lock";

type RecommendedCategory = { id: string; owasp_rank: string; name: string } | null;
type Supabase = Awaited<ReturnType<typeof createClient>>;

export async function markMaterialComplete(
  materialId: string,
  _categoryId: string,
  categoryCode: string
): Promise<{ newCertifications: AwardedCertification[] }> {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    throw new Error("Kamu harus login untuk menyimpan progres.");
  }

  const verifiedCategoryId = await assertItemUnlocked(
    supabase,
    user.id,
    "material",
    materialId
  );

  const { error } = await supabase.from("user_progress").upsert(
    {
      user_id: user.id,
      category_id: verifiedCategoryId,
      material_id: materialId,
      material_completed: true,
    },
    { onConflict: "user_id,material_id" }
  );

  if (error) {
    throw new Error(`Gagal menyimpan progres: ${error.message}`);
  }

  revalidatePath(`/materi/${categoryCode}`, "layout");

  // Sertifikat hanya terbit setelah lulus post-test, bukan dari sini.
  return { newCertifications: [] };
}

// Kategori dianggap selesai hanya jika SEMUA item urutan (materi, latihan, kuis)
// selesai DAN post-test (bila ada) sudah lulus.
async function isCategoryDone(
  supabase: Supabase,
  userId: string,
  categoryId: string
): Promise<boolean> {
  const state = await getCategorySequenceState(supabase, userId, categoryId);
  if (state.sequence.length === 0 && !state.posttest.available) return false;

  const sequenceDone = isSequenceComplete(state.sequence, state.completedKeys);
  return state.posttest.available ? sequenceDone && state.posttest.passed : sequenceDone;
}

export async function getNextRecommendedCategoryAction(
  currentCategoryId: string
): Promise<RecommendedCategory> {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;

  const { data: categories, error: categoriesError } = await supabase
    .from("categories")
    .select("id, owasp_rank, name, order_index")
    .order("order_index", { ascending: true });

  if (categoriesError || !categories) return null;

  const { data: onboarding } = await supabase
    .from("user_onboarding_result")
    .select("category_scores")
    .eq("user_id", user.id)
    .maybeSingle();

  const scores: { category: { id: string }; score: number }[] =
    onboarding?.category_scores ?? [];
  const scoreMap = new Map(scores.map((s) => [s.category.id, s.score]));

  const others = categories.filter((c) => c.id !== currentCategoryId && c.owasp_rank);
  const doneFlags = await Promise.all(
    others.map((c) => isCategoryDone(supabase, user.id, c.id).catch(() => false))
  );

  const candidates = others
    .filter((_, i) => !doneFlags[i])
    .map((c) => ({
      category: { id: c.id, owasp_rank: c.owasp_rank as string, name: c.name as string },
      score: scoreMap.get(c.id) ?? 0,
    }))
    .sort((a, b) => b.score - a.score);

  return candidates[0]?.category ?? null;
}

// Dipanggil setelah item terakhir di urutan selesai. Prompt "Kategori Selesai"
// hanya boleh tampil kalau post-test juga sudah lulus.
export async function getCategoryCompletionAction(
  categoryId: string
): Promise<{ completed: boolean; recommended: RecommendedCategory }> {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { completed: false, recommended: null };

  const completed = await isCategoryDone(supabase, user.id, categoryId);
  if (!completed) return { completed: false, recommended: null };

  return {
    completed: true,
    recommended: await getNextRecommendedCategoryAction(categoryId),
  };
}