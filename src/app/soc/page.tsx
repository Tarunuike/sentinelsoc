
import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";

import {
  ShieldCheck,
  LogOut,
  Activity,
  Monitor,
  ShieldAlert,
  FolderOpen,
} from "lucide-react";

import { requireUser } from "@/lib/auth/require-user";
import { logout } from "./actions";
import SessionMonitor from "@/components/auth/SessionMonitor";

const modules = [
  {
    title: "Security Events",
    description: "Endpoint log collection",
    icon: Activity,
  },
  {
    title: "Threat Alerts",
    description: "Automated threat detection",
    icon: ShieldAlert,
  },
  {
    title: "Endpoints",
    description: "Monitored Windows and Linux devices",
    icon: Monitor,
  },
  {
    title: "Incidents",
    description: "Security incident investigation",
    icon: FolderOpen,
  },
];

async function PrivateDashboard() {
  await connection();

  const { user, profile, session } = await requireUser();

  return (
    <main className="min-h-screen bg-[#080d17] p-6 text-slate-200 md:p-10">

      {/* Dashboard Header */}
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-6">
        <div className="flex items-center gap-3">
          <ShieldCheck
            size={36}
            className="text-sky-400"
          />

          <div>
            <h1 className="text-2xl font-bold">
              SentinelSOC
            </h1>

            <p className="text-sm text-slate-400">
              Private Security Operations Center
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {profile.role === "admin" && (
            <Link
              href="/soc/settings/sessions"
              className="flex items-center gap-2 rounded-lg border border-sky-800 px-4 py-2 text-sky-400 transition hover:bg-sky-950/40"
            >
              <ShieldCheck size={16} />
              Session Management
            </Link>
          )}

        <form action={logout}>
          <button
            type="submit"
            className="flex items-center gap-2 rounded-lg border border-slate-700 px-4 py-2 transition hover:bg-slate-800"
          >
            <LogOut size={16} />
            Sign out
          </button>
        </form>
        </div>
      </header>

      {/* Authenticated User Information */}
      <section className="mt-8 rounded-xl border border-slate-800 bg-[#111827] p-6">

        <p className="text-sm text-slate-400">
          Authenticated session
        </p>

        <h2 className="mt-2 text-2xl font-semibold">
          Welcome, {profile.full_name || "Analyst"}
        </h2>

        <p className="mt-2 text-sm text-slate-400">
          {user.email}
        </p>

        <div className="mt-4 flex flex-wrap gap-3">

          <span className="rounded-md bg-sky-500/10 px-3 py-1 text-sm uppercase text-sky-400">
            {profile.role}
          </span>

          <span className="rounded-md bg-emerald-500/10 px-3 py-1 text-sm text-emerald-400">
            Access verified
          </span>

        </div>
      </section>

      <SessionMonitor remainingSeconds={session.remainingSeconds} />

      {/* SOC Modules */}
      <section className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">

        {modules.map((item) => {
          const Icon = item.icon;

          return (
            <div
              key={item.title}
              className="rounded-xl border border-slate-800 bg-[#111827] p-5 transition hover:border-sky-500/40"
            >
              <Icon
                size={26}
                className="mb-4 text-sky-400"
              />

              <h3 className="font-semibold">
                {item.title}
              </h3>

              <p className="mt-2 text-sm text-slate-400">
                {item.description}
              </p>

              {item.title === "Endpoints" ? (
                <Link
                  href="/soc/endpoints"
                  className="mt-4 inline-block text-sm text-sky-400 hover:text-sky-300"
                >
                  Open Endpoint Dashboard
                </Link>
              ) : (
                <p className="mt-4 text-xs text-amber-400">
                  Coming soon
                </p>
              )}
            </div>
          );
        })}

      </section>

      {/* Public Dashboard Navigation */}
      <Link
        href="/"
        className="mt-8 inline-block text-sm text-sky-400 hover:text-sky-300"
      >
        Return to public demo
      </Link>

    </main>
  );
}

export default function SOCPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#080d17]">
          <div className="flex items-center gap-3 text-slate-400">
            <div className="h-5 w-5 animate-spin rounded-full border-2 border-slate-700 border-t-sky-400" />

            Verifying secure session...
          </div>
        </div>
      }
    >
      <PrivateDashboard />
    </Suspense>
  );
}
