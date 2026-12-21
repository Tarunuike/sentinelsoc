import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  Monitor,
  ShieldCheck,
  KeyRound,
  History,
  Clock3,
} from "lucide-react";

import { getEndpointDetails } from "@/lib/agents/endpoint-details";
import { requireUser } from "@/lib/auth/require-user";
import SessionMonitor from "@/components/auth/SessionMonitor";

type PageProps = {
  params: Promise<{ id: string }>;
};

function formatDate(value: string | null) {
  if (!value) return "Never";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Unknown";
  }

  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Kolkata",
  }).format(date);
}

async function EndpointDetails({
  params,
}: PageProps) {
  await connection();

  const { session } = await requireUser(["admin"]);

  const { id } = await params;

  const result = await getEndpointDetails(id);

  if (!result) {
    notFound();
  }

  const {
     endpoint,
     credentials,
     auditLogs,
     checkedAt,
  } = result;

  const validCredentials = credentials.filter(
    (credential) => credential.status === "Valid"
  ).length;
  
  
  const lastSeenMs = endpoint.last_seen
  ? Date.parse(endpoint.last_seen)
  : NaN;

  const isOnline =
   endpoint.is_active &&
   Number.isFinite(lastSeenMs) &&
   lastSeenMs <= checkedAt &&
   checkedAt - lastSeenMs < 120_000;
 
  

  const stats = [
    {
      label: "Total credentials",
      value: credentials.length,
      color: "text-slate-100",
    },
    {
      label: "Valid credentials",
      value: validCredentials,
      color: "text-emerald-400",
    },
    {
      label: "Audit events",
      value: auditLogs.length,
      color: "text-sky-400",
    },
  ];

  return (
    <main className="min-h-screen bg-[#080d17] p-6 text-slate-200 md:p-10">
      <div className="mx-auto max-w-6xl">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-6">
          <div className="flex items-center gap-3">
            <ShieldCheck size={32} className="text-sky-400" />

            <div>
              <h1 className="text-2xl font-bold">
                SentinelSOC
              </h1>

              <p className="text-sm text-slate-400">
                Endpoint Details & Audit History
              </p>
            </div>
          </div>

          <Link
            href="/soc/endpoints"
            className="flex items-center gap-2 rounded-lg border border-slate-700 px-4 py-2 text-sm hover:bg-slate-800"
          >
            <ArrowLeft size={16} />
            Back to endpoints
          </Link>
        </header>

        <SessionMonitor
          remainingSeconds={session.remainingSeconds}
        />

        <section className="mt-8 rounded-xl border border-slate-800 bg-[#111827] p-6">
          <div className="flex flex-wrap items-center gap-4">
            <Monitor size={35} className="text-sky-400" />

            <div className="flex-1">
              <h2 className="text-2xl font-bold">
                {endpoint.hostname}
              </h2>

              <p className="mt-1 text-sm text-slate-400">
                {endpoint.operating_system}
              </p>
            </div>

            <div className="flex gap-2 text-sm">
              <span
                className={
                  endpoint.is_active
                    ? "rounded-md bg-emerald-950/50 px-3 py-1 text-emerald-400"
                    : "rounded-md bg-amber-950/50 px-3 py-1 text-amber-400"
                }
              >
                {endpoint.is_active ? "Enabled" : "Disabled"}
              </span>

              <span
                className={
                  isOnline
                    ? "rounded-md bg-emerald-950/50 px-3 py-1 text-emerald-400"
                    : "rounded-md bg-red-950/50 px-3 py-1 text-red-400"
                }
              >
                {isOnline ? "Online" : "Offline"}
              </span>
            </div>
          </div>

          <div className="mt-6 grid gap-4 text-sm sm:grid-cols-2">
            <div>
              <p className="text-slate-400">Endpoint ID</p>
              <p className="mt-1 break-all font-mono text-xs">
                {endpoint.id}
              </p>
            </div>

            <div>
              <p className="text-slate-400">IP address</p>
              <p className="mt-1">
                {endpoint.ip_address ?? "Unknown"}
              </p>
            </div>

            <div>
              <p className="text-slate-400">Agent version</p>
              <p className="mt-1">
                {endpoint.agent_version ?? "Not reported"}
              </p>
            </div>

            <div>
              <p className="text-slate-400">Last heartbeat</p>
              <p className="mt-1">
                {formatDate(endpoint.last_seen)}
              </p>
            </div>

            <div>
              <p className="text-slate-400">Registered</p>
              <p className="mt-1">
                {formatDate(endpoint.created_at)}
              </p>
            </div>

            <div>
              <p className="text-slate-400">Last updated</p>
              <p className="mt-1">
                {formatDate(endpoint.updated_at)}
              </p>
            </div>
          </div>
        </section>

        <section className="mt-6 grid gap-4 sm:grid-cols-3">
          {stats.map((stat) => (
            <div
              key={stat.label}
              className="rounded-xl border border-slate-800 bg-[#111827] p-5"
            >
              <p className="text-sm text-slate-400">
                {stat.label}
              </p>

              <p className={`mt-3 text-3xl font-bold ${stat.color}`}>
                {stat.value}
              </p>
            </div>
          ))}
        </section>

        <section className="mt-8 overflow-hidden rounded-xl border border-slate-800 bg-[#111827]">
          <div className="flex items-center gap-3 border-b border-slate-800 p-5">
            <KeyRound size={20} className="text-sky-400" />
            <h3 className="text-lg font-semibold">
              Credential History
            </h3>
          </div>

          {credentials.length === 0 ? (
            <p className="p-6 text-sm text-slate-400">
              No credential records found.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[750px] text-left text-sm">
                <thead className="bg-slate-900/70 text-xs uppercase text-slate-400">
                  <tr>
                    <th className="px-4 py-3">Token prefix</th>
                    <th className="px-4 py-3">Created</th>
                    <th className="px-4 py-3">Expires</th>
                    <th className="px-4 py-3">Last used</th>
                    <th className="px-4 py-3">Status</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-800">
                  {credentials.map((credential) => (
                    <tr key={credential.id}>
                      <td className="px-4 py-4 font-mono text-sky-400">
                        {credential.token_prefix}
                      </td>

                      <td className="px-4 py-4">
                        {formatDate(credential.created_at)}
                      </td>

                      <td className="px-4 py-4">
                        {formatDate(credential.expires_at)}
                      </td>

                      <td className="px-4 py-4">
                        {formatDate(credential.last_used_at)}
                      </td>

                      <td className="px-4 py-4">
                        <span
                          className={
                            credential.status === "Valid"
                              ? "text-emerald-400"
                              : "text-red-400"
                          }
                        >
                          {credential.status}
                        </span>

                        {credential.revoke_reason && (
                          <p className="mt-1 text-xs text-slate-500">
                            {credential.revoke_reason}
                          </p>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="mt-8 overflow-hidden rounded-xl border border-slate-800 bg-[#111827]">
          <div className="flex items-center gap-3 border-b border-slate-800 p-5">
            <History size={20} className="text-sky-400" />
            <h3 className="text-lg font-semibold">
              Administrative Audit History
            </h3>
          </div>

          {auditLogs.length === 0 ? (
            <p className="p-6 text-sm text-slate-400">
              No lifecycle operations recorded.
            </p>
          ) : (
            <div className="divide-y divide-slate-800">
              {auditLogs.map((audit) => (
                <div
                  key={audit.id}
                  className="flex flex-wrap items-start gap-4 p-5"
                >
                  <Clock3
                    size={18}
                    className="mt-1 text-sky-400"
                  />

                  <div className="min-w-0 flex-1">
                    <p className="font-medium">
                      {audit.action.replace(/_/g, " ")}
                    </p>

                    <p className="mt-1 text-xs text-slate-400">
                      Administrator:{" "}
                      {audit.actor_user_id
                        ? `${audit.actor_user_id.slice(0, 8)}…`
                        : "Unknown"}
                    </p>
                  </div>

                  <p className="text-xs text-slate-400">
                    {formatDate(audit.created_at)}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>

        <p className="mt-6 text-xs text-slate-500">
          Administrator-only view. Credential values and
          hashes are never displayed. Up to 100 records
          are shown per history section.
        </p>
      </div>
    </main>
  );
}

export default function EndpointDetailsPage(
  props: PageProps
) {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-[#080d17] text-slate-400">
          Loading endpoint details...
        </main>
      }
    >
      <EndpointDetails {...props} />
    </Suspense>
  );
}
