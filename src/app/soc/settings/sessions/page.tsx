import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import {
  ArrowLeft,
  ShieldCheck,
  Users,
  Clock3,
  ShieldBan,
  RefreshCw,
} from "lucide-react";

import {
  listAdminSessions,
  type SessionStatus,
} from "@/lib/auth/admin-session-manager";

import RevokeSessionButton from "./RevokeSessionButton";

const statusStyles: Record<SessionStatus, string> = {
  active:
    "border-emerald-800 bg-emerald-950/40 text-emerald-400",
  expired:
    "border-amber-800 bg-amber-950/40 text-amber-400",
  revoked:
    "border-red-800 bg-red-950/40 text-red-400",
};

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Kolkata",
  }).format(new Date(value));
}

async function SessionManagementContent() {
  // Explicitly mark this as request-time content.
  await connection();

  // This function enforces requireUser(["admin"]).
  const sessions = await listAdminSessions();

  const counts = {
    active: sessions.filter(
      (session) => session.status === "active"
    ).length,
    expired: sessions.filter(
      (session) => session.status === "expired"
    ).length,
    revoked: sessions.filter(
      (session) => session.status === "revoked"
    ).length,
  };

  return (
    <main className="min-h-screen bg-[#080d17] p-6 text-slate-200 md:p-10">
      <div className="mx-auto max-w-7xl">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-6">
          <div className="flex items-center gap-3">
            <ShieldCheck
              size={34}
              className="text-sky-400"
            />

            <div>
              <h1 className="text-2xl font-bold">
                SentinelSOC
              </h1>

              <p className="text-sm text-slate-400">
                Administrative Session Management
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <Link
              href="/soc"
              className="inline-flex items-center gap-2 rounded-lg border border-slate-700 px-4 py-2 text-sm hover:bg-slate-800"
            >
              <ArrowLeft size={16} />
              Back to SOC
            </Link>

            <Link
              href="/soc/settings/sessions"
              className="inline-flex items-center gap-2 rounded-lg border border-slate-700 px-4 py-2 text-sm hover:bg-slate-800"
            >
              <RefreshCw size={16} />
              Refresh
            </Link>
          </div>
        </header>

        <section className="mt-8">
          <h2 className="text-xl font-semibold">
            User Sessions
          </h2>

          <p className="mt-2 text-sm text-slate-400">
            View recent sessions, monitor their status,
            and revoke access when necessary.
          </p>
        </section>

        <section className="mt-6 grid gap-4 sm:grid-cols-3">
          {[
            {
              label: "Active",
              count: counts.active,
              icon: Users,
              color: "text-emerald-400",
            },
            {
              label: "Expired",
              count: counts.expired,
              icon: Clock3,
              color: "text-amber-400",
            },
            {
              label: "Revoked",
              count: counts.revoked,
              icon: ShieldBan,
              color: "text-red-400",
            },
          ].map((item) => {
            const Icon = item.icon;

            return (
              <div
                key={item.label}
                className="rounded-xl border border-slate-800 bg-[#111827] p-5"
              >
                <div className="flex items-center justify-between">
                  <p className="text-sm text-slate-400">
                    {item.label} Sessions
                  </p>

                  <Icon
                    size={22}
                    className={item.color}
                  />
                </div>

                <p className="mt-3 text-3xl font-bold">
                  {item.count}
                </p>
              </div>
            );
          })}
        </section>

        <section className="mt-8 overflow-hidden rounded-xl border border-slate-800 bg-[#111827]">
          <div className="border-b border-slate-800 p-5">
            <h3 className="font-semibold">
              Session Records
            </h3>

            <p className="mt-1 text-xs text-slate-400">
              Showing the latest {sessions.length} records.
              Times displayed in IST.
            </p>
          </div>

          {sessions.length === 0 ? (
            <div className="p-8 text-center text-slate-400">
              No session records found.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[950px] text-left text-sm">
                <thead className="bg-slate-900/70 text-xs uppercase tracking-wide text-slate-400">
                  <tr>
                    <th className="px-5 py-4">User</th>
                    <th className="px-5 py-4">Role</th>
                    <th className="px-5 py-4">Created</th>
                    <th className="px-5 py-4">Last Activity</th>
                    <th className="px-5 py-4">Expires</th>
                    <th className="px-5 py-4">Status</th>
                    <th className="px-5 py-4 text-right">
                      Action
                    </th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-800">
                  {sessions.map((session) => (
                    <tr
                      key={session.id}
                      className="hover:bg-slate-800/30"
                    >
                      <td className="px-5 py-4">
                        <p className="font-medium">
                          {session.fullName}
                        </p>

                        <p className="mt-1 font-mono text-xs text-slate-500">
                          {session.id.slice(0, 8)}...
                        </p>

                        {session.isCurrentSession && (
                          <p className="mt-1 text-xs text-sky-400">
                            Current session
                          </p>
                        )}

                        {!session.isUserActive && (
                          <p className="mt-1 text-xs text-amber-400">
                            User inactive
                          </p>
                        )}
                      </td>

                      <td className="px-5 py-4 capitalize text-slate-300">
                        {session.role}
                      </td>

                      <td className="px-5 py-4 text-slate-400">
                        {formatDate(session.createdAt)}
                      </td>

                      <td className="px-5 py-4 text-slate-400">
                        {formatDate(session.lastActivityAt)}
                      </td>

                      <td className="px-5 py-4 text-slate-400">
                        {formatDate(session.expiresAt)}
                      </td>

                      <td className="px-5 py-4">
                        <span
                          className={`inline-flex rounded-md border px-2 py-1 text-xs capitalize ${statusStyles[session.status]}`}
                        >
                          {session.status}
                        </span>
                      </td>

                      <td className="px-5 py-4 text-right">
                        {session.status === "active" &&
                        !session.isCurrentSession ? (
                          <RevokeSessionButton
                            sessionId={session.id}
                          />
                        ) : (
                          <span className="text-xs text-slate-500">
                            Unavailable
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <p className="mt-5 text-xs text-slate-500">
          Session status is evaluated when this page is
          requested. Administrative revocations are
          recorded in the security audit log.
        </p>
      </div>
    </main>
  );
}

export default function AdminSessionsPage() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-[#080d17] text-slate-400">
          Loading secure session management...
        </main>
      }
    >
      <SessionManagementContent />
    </Suspense>
  );
}
