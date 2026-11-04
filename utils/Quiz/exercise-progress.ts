"use server";

import { createClient } from "@/../utils/supabase/server";
import type { AwardedCertification } from "@/../utils/certifications";
import { assertItemUnlocked } from "@/../utils/progress-lock";

// Prompt "reconsider" muncul setiap kelipatan 3 percobaan gagal (3, 6, 9, ...)
// selama latihan belum berhasil. Ubah menjadi `attempts === N` jika hanya
// ingin tampil sekali.
const RECONSIDER_EVERY_N_ATTEMPTS = 3;

type ProgressRow = {
  hints_used: number;
  attempts_count: number;
  exercise_completed: boolean;
};

export type ProgressCounters = ProgressRow & {
  reconsiderPrompt: boolean;
  // Dipertahankan hanya supaya ExerciseWorkspace yang masih membacanya tidak
  // error. Sertifikat sekarang hanya terbit setelah lulus post-test, jadi
  // nilainya selalu kosong dari file ini.
  newCertifications?: AwardedCertification[];
};

type RawRow = {
  hints_used: number | null;
  attempts_count: number | null;
  exercise_completed: boolean | null;
};

const COLUMNS = "hints_used, attempts_count, exercise_completed";

// Kolom di tabel nullable, jadi nilainya dinormalkan di satu tempat.
function normalize(row: RawRow): ProgressRow {
  return {
    hints_used: row.hints_used ?? 0,
    attempts_count: row.attempts_count ?? 0,
    exercise_completed: row.exercise_completed ?? false,
  };
}

function shouldShowReconsiderPrompt(attempts: number, completed: boolean): boolean {
  return !completed && attempts > 0 && attempts % RECONSIDER_EVERY_N_ATTEMPTS === 0;
}

async function getOrCreateProgressRow(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string,
  categoryId: string,
  exerciseId: string
): Promise<ProgressRow & { id: string }> {
  const { data: existing, error: selectError } = await supabase
    .from("user_progress")
    .select(`id, ${COLUMNS}`)
    .eq("user_id", userId)
    .eq("exercise_id", exerciseId)
    .maybeSingle();

  if (selectError) throw new Error(selectError.message);
  if (existing) return { id: existing.id as string, ...normalize(existing as RawRow) };

  const { data: created, error } = await supabase
    .from("user_progress")
    .insert({
      user_id: userId,
      category_id: categoryId,
      exercise_id: exerciseId,
      hints_used: 0,
      attempts_count: 0,
      exercise_completed: false,
    })
    .select(`id, ${COLUMNS}`)
    .single();

  if (error) throw new Error(error.message);
  return { id: created.id as string, ...normalize(created as RawRow) };
}

export async function recordHintRevealed(
  categoryId: string,
  exerciseId: string
): Promise<ProgressCounters | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null; // belum login: UI tetap bisa dipakai, hanya tidak disimpan

  // Lock berbasis order_index: tolak sebelum baris progres dibuat.
  await assertItemUnlocked(supabase, user.id, "exercise", exerciseId);

  const row = await getOrCreateProgressRow(supabase, user.id, categoryId, exerciseId);

  const { data: updated, error } = await supabase
    .from("user_progress")
    .update({ hints_used: row.hints_used + 1 })
    .eq("id", row.id)
    .select(COLUMNS)
    .single();

  if (error) throw new Error(error.message);

  // Prompt reconsider hanya dipicu oleh percobaan gagal, bukan oleh hint.
  return { ...normalize(updated as RawRow), reconsiderPrompt: false };
}

export async function recordAttempt(
  categoryId: string,
  exerciseId: string,
  success: boolean
): Promise<ProgressCounters | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  // Lock berbasis order_index: tolak sebelum baris progres dibuat.
  await assertItemUnlocked(supabase, user.id, "exercise", exerciseId);

  const row = await getOrCreateProgressRow(supabase, user.id, categoryId, exerciseId);

  const attempts_count = row.attempts_count + 1;
  // Status tidak pernah turun dari selesai.
  const exercise_completed = row.exercise_completed || success;

  const { data: updated, error } = await supabase
    .from("user_progress")
    .update({ attempts_count, exercise_completed })
    .eq("id", row.id)
    .select(COLUMNS)
    .single();

  if (error) throw new Error(error.message);

  const counters = normalize(updated as RawRow);

  return {
    ...counters,
    reconsiderPrompt:
      !success && shouldShowReconsiderPrompt(counters.attempts_count, counters.exercise_completed),
    newCertifications: [],
  };
}