"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/../utils/supabase/server";
import { normalizeUsername, validateUsername } from "@/../utils/auth-rules";
import {
  USERNAME_COOLDOWN_DAYS,
  formatDateTimeId,
  getLockedUntil,
} from "@/../utils/username-cooldown";

type Result =
  | { ok: true; username: string; lockedUntil: string | null }
  | { ok: false; error: string };

const DAY_MS = 24 * 60 * 60 * 1000;

function lockedMessage(until: Date) {
  return `Nama baru bisa diganti lagi pada ${formatDateTimeId(until)}.`;
}

export async function updateUsername(rawName: string): Promise<Result> {
  // Server action bisa dipanggil dengan input apa saja, jadi tipe TypeScript saja tidak cukup.
  if (typeof rawName !== "string") {
    return { ok: false, error: "Nama tidak valid." };
  }

  const username = normalizeUsername(rawName);
  const invalid = validateUsername(username);
  if (invalid) return { ok: false, error: invalid };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { ok: false, error: "Kamu harus login." };

  const { data: profile, error: readError } = await supabase
    .from("profiles")
    .select("username, username_changed_at")
    .eq("id", user.id)
    .maybeSingle();

  if (readError) {
    console.error("[updateUsername] select profiles gagal", {
      code: readError.code,
      message: readError.message,
    });
    return { ok: false, error: "Gagal menyimpan nama. Coba lagi beberapa saat." };
  }

  if (!profile) {
    console.error("[updateUsername] profil tidak ditemukan", { userId: user.id });
    return {
      ok: false,
      error: "Profil tidak ditemukan. Coba keluar lalu masuk lagi.",
    };
  }

  const currentLock = getLockedUntil(profile.username_changed_at ?? null);

  // Nama tidak berubah: tidak ada yang ditulis dan cooldown tidak terpakai.
  if (profile.username === username) {
    return { ok: true, username, lockedUntil: currentLock?.toISOString() ?? null };
  }

  if (currentLock) return { ok: false, error: lockedMessage(currentLock) };

  // Update atomik: baris hanya berubah kalau cooldown memang sudah lewat
  // (atau belum pernah ganti nama), sehingga request bersamaan tidak bisa
  // menembus cooldown.
  const now = Date.now();
  const cutoff = new Date(now - USERNAME_COOLDOWN_DAYS * DAY_MS).toISOString();
  const changedAt = new Date(now).toISOString();

  // .select("id") membuat Supabase mengembalikan baris yang benar-benar terubah.
  // Tanpa ini, update yang mengenai 0 baris tetap dianggap berhasil.
  const { data, error } = await supabase
    .from("profiles")
    .update({ username, username_changed_at: changedAt })
    .eq("id", user.id)
    .or(`username_changed_at.is.null,username_changed_at.lte.${cutoff}`)
    .select("id");

  if (error) {
    if (error.code === "23505") {
      return { ok: false, error: "Nama ini sudah dipakai pengguna lain." };
    }
    // Detail error hanya untuk log server, tidak untuk pengguna.
    console.error("[updateUsername] update profiles gagal", {
      code: error.code,
      message: error.message,
    });
    return { ok: false, error: "Gagal menyimpan nama. Coba lagi beberapa saat." };
  }

  if (!data || data.length === 0) {
    // Profil sudah dipastikan ada di atas, jadi penyebab paling mungkin:
    // request lain baru saja mengganti nama (cooldown), atau RLS menolak.
    const { data: fresh } = await supabase
      .from("profiles")
      .select("username_changed_at")
      .eq("id", user.id)
      .maybeSingle();

    const raceLock = getLockedUntil(fresh?.username_changed_at ?? null, now);
    if (raceLock) return { ok: false, error: lockedMessage(raceLock) };

    console.error("[updateUsername] tidak ada baris profil yang terubah", {
      userId: user.id,
    });
    return {
      ok: false,
      error: "Profil tidak ditemukan. Coba keluar lalu masuk lagi.",
    };
  }

  revalidatePath("/sertifikat");
  revalidatePath("/materi");
  return {
    ok: true,
    username,
    lockedUntil: getLockedUntil(changedAt, now)?.toISOString() ?? null,
  };
}