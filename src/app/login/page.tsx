import Link from "next/link";
import { login } from "@/app/auth/actions";
import { AlertBox, Eyebrow, FieldLabel, PrimaryButton, TextInput } from "../ui";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;

  return (
    <main className="flex min-h-screen items-center justify-center bg-bg px-6 text-fg">
      <div className="w-full max-w-sm">
        <Eyebrow>Selamat Datang Kembali</Eyebrow>
        <h1 className="mb-8 text-2xl font-semibold tracking-tight">Masuk</h1>

        {error && <AlertBox className="mb-6">{error}</AlertBox>}

        <form action={login} className="space-y-4">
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
              autoComplete="current-password"
            />
          </div>

          <PrimaryButton>Masuk</PrimaryButton>
        </form>

        <p className="mt-6 text-center text-sm text-muted">
          Belum punya akun?{" "}
          <Link href="/signup" className="text-accent hover:underline">
            Daftar
          </Link>
        </p>
      </div>
    </main>
  );
}