
import { Suspense } from "react";
import Link from "next/link";
import {
  ShieldCheck,
  LockKeyhole,
  ArrowLeft,
} from "lucide-react";
import { login } from "./actions";

const errors: Record<string, string> = {
  session_expired: "Your session has ended. Please sign in again.",
  invalid_input: "Please enter valid credentials.",
  invalid_credentials: "Invalid email or password.",
  access_denied: "Access denied. Contact your administrator.",
  rate_limited: "Too many login attempts. Please try again later.",
  service_unavailable: "Sign-in is temporarily unavailable. Please try again later.",
};

async function LoginError({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const params = await searchParams;
  const message = params.error
    ? errors[params.error]
    : undefined;

  if (!message) return null;

  return (
    <div
      role="alert"
      className="rounded-lg border border-red-900 bg-red-950/40 p-3 text-sm text-red-400"
    >
      {message}
    </div>
  );
}

export default function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#080d17] p-6 text-slate-200">
      <div className="w-full max-w-md">
        <div className="mb-8 text-center">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-sky-500/10">
            <ShieldCheck
              size={36}
              className="text-sky-400"
            />
          </div>

          <h1 className="text-3xl font-bold text-sky-400">
            SentinelSOC
          </h1>

          <p className="mt-2 text-sm text-slate-400">
            Security Operations Platform
          </p>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-[#111827] p-8 shadow-xl">
          <h2 className="text-xl font-semibold">
            Analyst Login
          </h2>

          <p className="mb-6 mt-2 text-sm text-slate-400">
            Sign in to access your security operations center.
          </p>

          <form action={login} className="space-y-5">
            <Suspense fallback={null}>
              <LoginError searchParams={searchParams} />
            </Suspense>

            <div>
              <label
                htmlFor="email"
                className="mb-2 block text-sm"
              >
                Email address
              </label>

              <input
                id="email"
                name="email"
                type="email"
                autoComplete="username"
                placeholder="analyst@example.com"
                required
                className="w-full rounded-lg border border-slate-700 bg-[#080d17] px-4 py-3 outline-none focus:border-sky-500"
              />
            </div>

            <div>
              <label
                htmlFor="password"
                className="mb-2 block text-sm"
              >
                Password
              </label>

              <input
                id="password"
                name="password"
                type="password"
                autoComplete="current-password"
                placeholder="Enter your password"
                required
                className="w-full rounded-lg border border-slate-700 bg-[#080d17] px-4 py-3 outline-none focus:border-sky-500"
              />
            </div>

            <button
              type="submit"
              className="w-full rounded-lg bg-sky-600 py-3 font-semibold text-white transition hover:bg-sky-500"
            >
              Sign in securely
            </button>
          </form>

          <div className="mt-6 border-t border-slate-800 pt-5">
            <Link
              href="/"
              className="flex items-center justify-center gap-2 text-sm text-sky-400 hover:text-sky-300"
            >
              <ArrowLeft size={16} />
              Return to public demo
            </Link>
          </div>
        </div>

        <div className="mt-6 flex items-center justify-center gap-2 text-xs text-slate-500">
          <LockKeyhole size={14} />
          Authorized personnel only
        </div>
      </div>
    </main>
  );
}

