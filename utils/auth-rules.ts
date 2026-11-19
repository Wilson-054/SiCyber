// Aturan auth yang dipakai bersama oleh signup, reset password, dan middleware.
// Murni fungsi (tanpa I/O) dan hanya memakai API standar JS, jadi aman dipakai
// di edge runtime (middleware) maupun server action.

export const MIN_PASSWORD_LENGTH = 8;

export function normalizeEmail(raw: FormDataEntryValue | null): string {
  return String(raw ?? "").trim().toLowerCase();
}

export function isPlausibleEmail(email: string): boolean {
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}
export const USERNAME_MIN_LENGTH = 3;
export const USERNAME_MAX_LENGTH = 50;

// Huruf, tanda diakritik, dan angka dari bahasa apa pun, ditambah spasi dan . , ' ’ -
// Karakter kontrol, zero-width, dan emoji otomatis ditolak karena tidak ada di daftar ini.
// Dibuat lewat new RegExp supaya tidak bergantung pada target kompilasi TypeScript (ES2017).
const USERNAME_PATTERN = new RegExp("^[\\p{L}\\p{N}][\\p{L}\\p{M}\\p{N} .,'’-]*$", "u");

export function normalizeUsername(raw: string): string {
  return raw.normalize("NFC").trim().replace(/\s+/g, " ");
}

// Menerima nama yang SUDAH dinormalisasi. Mengembalikan pesan error, atau null jika valid.
export function validateUsername(name: string): string | null {
  const length = Array.from(name).length; // hitung karakter, bukan unit UTF-16
  if (length < USERNAME_MIN_LENGTH || length > USERNAME_MAX_LENGTH) {
    return `Nama harus ${USERNAME_MIN_LENGTH}-${USERNAME_MAX_LENGTH} karakter.`;
  }
  if (!USERNAME_PATTERN.test(name)) {
    return "Nama hanya boleh berisi huruf, angka, spasi, dan tanda . , ' -";
  }
  return null;
}


export function validatePasswordLength(password: string): string | null {
  if (password.length < MIN_PASSWORD_LENGTH) {
    return `Password minimal ${MIN_PASSWORD_LENGTH} karakter.`;
  }
  return null;
}

export function validateNewPassword(password: string, confirm: string): string | null {
  const tooShort = validatePasswordLength(password);
  if (tooShort) return tooShort;
  if (password !== confirm) return "Konfirmasi password tidak sama.";
  return null;
}

// ---- Penanda "baru lolos verifikasi kode reset" ---------------------------
//
// Cookie ini diset server action SETELAH verifyOtp berhasil, dan dibutuhkan
// untuk membuka /new-password serta menjalankan aksi updatePassword. Isinya
// "<userId>.<kedaluwarsa dalam ms>", terikat ke user yang sedang login.
//
// Catatan jujur: ini TIDAK ditandatangani, jadi ia membatasi ALUR di aplikasi
// ini, bukan pengaman tingkat API. Siapa pun yang memegang token sesi tetap
// bisa memanggil endpoint Supabase langsung. Kegunaannya: user yang sedang
// login biasa tidak bisa ganti password lewat halaman ini tanpa kode baru.

export const PW_RESET_COOKIE = "pw_reset_ok";
export const PW_RESET_WINDOW_SECONDS = 10 * 60;

export function makeResetCookieValue(userId: string, now: number = Date.now()): string {
  return `${userId}.${now + PW_RESET_WINDOW_SECONDS * 1000}`;
}

export function isResetCookieValid(
  value: string | undefined,
  userId: string,
  now: number = Date.now()
): boolean {
  if (!value) return false;
  const dot = value.lastIndexOf(".");
  if (dot <= 0) return false;

  const id = value.slice(0, dot);
  const expiresAt = Number(value.slice(dot + 1));
  if (id !== userId || !Number.isFinite(expiresAt)) return false;

  // Sudah lewat, atau kedaluwarsanya mustahil jauh (nilai yang diakali).
  if (now >= expiresAt) return false;
  if (expiresAt - now > PW_RESET_WINDOW_SECONDS * 1000 + 5000) return false;
  return true;
}

export function normalizeCode(raw: FormDataEntryValue | null): string {
  return String(raw ?? "").replace(/\s+/g, "");
}

export function isPlausibleCode(code: string): boolean {
  return /^\d{6,10}$/.test(code);
}