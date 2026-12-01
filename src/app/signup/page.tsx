import Link from "next/link";
import { signup } from "@/app/auth/actions";
import { MIN_PASSWORD_LENGTH } from "@/../utils/auth-rules";
import { AlertBox, Eyebrow, FieldLabel, PrimaryButton, TextInput } from "../ui";

export default async function SignupPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;

  return (
    <main className="flex min-h-screen items-center justify-center bg-bg px-6 text-fg">
      <div className="w-full max-w-sm">
        <Eyebrow>Buat Akun</Eyebrow>
        <h1 className="mb-8 text-2xl font-semibold tracking-tight">
          Mulai belajar keamanan aplikasi web
        </h1>

        {error && <AlertBox className="mb-6">{error}</AlertBox>}

        <form action={signup} className="space-y-4">
          <div>
            <FieldLabel htmlFor="username">Username</FieldLabel>
            <TextInput
              id="username"
              name="username"
              type="text"
              required
              autoComplete="username"
            />
          </div>
          <div>
            <FieldLabel htmlFor="email">Email</FieldLabel>
            <TextInput
              id="email"
              name="email"
              type="email"
              required
              autoComplete="email"
            />
          </div>
          <div>
            <FieldLabel htmlFor="password">Password</FieldLabel>
            <TextInput
              id="password"
              name="password"
              type="password"
              required
              minLength={MIN_PASSWORD_LENGTH}
              autoComplete="new-password"
            />
            <p className="mt-1 text-xs text-muted">Minimal {MIN_PASSWORD_LENGTH} karakter.</p>
          </div>
          <div>
            <FieldLabel htmlFor="confirm">Konfirmasi Password</FieldLabel>
            <TextInput
              id="confirm"
              name="confirm"
              type="password"
              required
              minLength={MIN_PASSWORD_LENGTH}
              autoComplete="new-password"
            />
          </div>

          <PrimaryButton>Daftar</PrimaryButton>
        </form>

        <p className="mt-6 text-center text-sm text-muted">
          Sudah punya akun?{" "}
          <Link href="/login" className="text-accent hover:underline">
            Masuk
          </Link>
        </p>
      </div>
    </main>
  );
}