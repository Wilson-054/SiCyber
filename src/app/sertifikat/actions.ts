"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/../utils/supabase/server";
import { normalizeUsername, validateUsername } from "@/../utils/auth-rules";

type Result = { ok: true; username: string } | { ok: false; error: string };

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

  // .select("id") membuat Supabase mengembalikan baris yang benar-benar terubah.
  // Tanpa ini, update yang mengenai 0 baris tetap dianggap berhasil.
  const { data, error } = await supabase
    .from("profiles")
    .update({ username })
    .eq("id", user.id)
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
    // Profil tidak ada, atau kebijakan RLS menolak update tanpa error.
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
  return { ok: true, username };
}