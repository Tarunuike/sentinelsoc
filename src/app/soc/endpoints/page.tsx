import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";

import {
  getEndpointStatus,
  endpointStatusColors,
} from "@/lib/agents/endpoint-status";

import {
  ArrowLeft,
  Monitor,
  ShieldCheck,
  RefreshCw,
} from "lucide-react";

import { requireUser } from "@/lib/auth/require-user";
import { createAdminClient } from "@/lib/supabase/admin";
import RegisterEndpointForm from "./RegisterEndpointForm";
import EndpointManagement from "./EndpointManagement";
import SessionMonitor from "@/components/auth/SessionMonitor";

type Endpoint = {
  id: string;
  hostname: string;
  operating_system: string;
  ip_address: string | null;
  agent_version: string | null;
  last_seen: string | null;
  is_active: boolean;
  management_version: number;
};

function formatDate(value: string | null) {
  if (!value) return "Never";

  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Kolkata",
  }).format(new Date(value));
}

function classifyEndpoints(endpoints: Endpoint[]) {
  const checkedAt = Date.now();

  return endpoints.map((endpoint) => ({
    endpoint,
    status: getEndpointStatus(endpoint, checkedAt),
  }));
}

async function EndpointContent() {
  await connection();

  // Authorize the user before using the
  // trusted server-side database client.
  const { session, profile } = await requireUser([
    "admin",
    "analyst",
    "viewer",
  ]);

  const supabase = createAdminClient();

  const { data, error } = await supabase
    .from("endpoints")
    .select(
      "id,hostname,operating_system,ip_address,agent_version,last_seen,is_active,management_version"
    )
    .order("created_at", { ascending: false })
    .limit(100);

  if (error) {
    console.error("Endpoint query failed:", error.code);

    throw new Error(
      "Unable to retrieve endpoint monitoring data."
    );
  }

  const endpoints = (data ?? []) as Endpoint[];

  const classified = classifyEndpoints(endpoints);

  const activeCount = classified.filter(
    (item) => item.status === "Online"
  ).length;

  const offlineCount = classified.filter(
    (item) => item.status === "Offline"
  ).length;

  const disabledCount = classified.filter(
    (item) => item.status === "Disabled"
  ).length;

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
                Endpoint Monitoring
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            <Link
              href="/soc"
              className="flex items-center gap-2 rounded-lg border border-slate-700 px-4 py-2 text-sm hover:bg-slate-800"
            >
              <ArrowLeft size={16} />
              Back to SOC
            </Link>

            <Link
              href="/soc/endpoints"
              className="flex items-center gap-2 rounded-lg border border-slate-700 px-4 py-2 text-sm hover:bg-slate-800"
            >
              <RefreshCw size={16} />
              Refresh
            </Link>
          </div>
        </header>

        <section className="mt-8">
          <h2 className="text-xl font-semibold">
            Registered Endpoints
          </h2>

          <p className="mt-2 text-sm text-slate-400">
            Live database-backed inventory of monitored
            Windows and Linux computers.
          </p>
        </section>

        <SessionMonitor
          remainingSeconds={session.remainingSeconds}
        />

        {profile.role === "admin" && (
          <RegisterEndpointForm />
        )}

        <section className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              label: "Total Endpoints",
              count: endpoints.length,
              color: "text-slate-100",
            },
            {
              label: "Online",
              count: activeCount,
              color: "text-emerald-400",
            },
            {
              label: "Offline",
              count: offlineCount,
              color: "text-red-400",
            },
            {
              label: "Disabled",
              count: disabledCount,
              color: "text-amber-400",
            },
          ].map((item) => (
            <div
              key={item.label}
              className="rounded-xl border border-slate-800 bg-[#111827] p-5"
            >
              <p className="text-sm text-slate-400">
                {item.label}
              </p>

              <p className={`mt-3 text-3xl font-bold ${item.color}`}>
                {item.count}
              </p>
            </div>
          ))}
        </section>

        <section className="mt-8 overflow-hidden rounded-xl border border-slate-800 bg-[#111827]">
          <div className="border-b border-slate-800 p-5">
            <h3 className="font-semibold">
              Device Inventory
            </h3>
          </div>

          {endpoints.length === 0 ? (
            <div className="flex flex-col items-center gap-3 p-12 text-center">
              <Monitor
                size={42}
                className="text-slate-500"
              />

              <h3 className="font-semibold">
                No endpoints registered yet
              </h3>

              <p className="max-w-md text-sm text-slate-400">
                Your registered computers will appear
                here after endpoint registration.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[850px] text-left text-sm">
                <thead className="bg-slate-900/70 text-xs uppercase text-slate-400">
                  <tr>
                    <th className="px-5 py-4">Hostname</th>
                    <th className="px-5 py-4">Operating System</th>
                    <th className="px-5 py-4">IP Address</th>
                    <th className="px-5 py-4">Agent</th>
                    <th className="px-5 py-4">Last Seen</th>
                    <th className="px-5 py-4">Status</th>
                    {profile.role === "admin" && (
                      <th className="px-5 py-4">Manage</th>
                    )}
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-800">
                  {classified.map(({ endpoint, status }) => {

                    return (
                      <tr key={endpoint.id}>
                        <td className="px-5 py-4 font-medium">
                          {endpoint.hostname}
                        </td>

                        <td className="px-5 py-4">
                          {endpoint.operating_system}
                        </td>

                        <td className="px-5 py-4 font-mono text-xs">
                          {endpoint.ip_address ?? "Unknown"}
                        </td>

                        <td className="px-5 py-4">
                          {endpoint.agent_version ?? "Unknown"}
                        </td>

                        <td className="px-5 py-4 text-slate-400">
                          {formatDate(endpoint.last_seen)}
                        </td>

                        <td className="px-5 py-4">
                          <span
                            className={endpointStatusColors[status]}
                          >
                            {`● ${status}`}
                          </span>
                        </td>

                        {profile.role === "admin" && (
                          <td className="px-5 py-4">
                            <EndpointManagement
                              endpointId={endpoint.id}
                              hostname={endpoint.hostname}
                              operatingSystem={endpoint.operating_system}
                              isActive={endpoint.is_active}
                              managementVersion={endpoint.management_version}
                              lastSeen={endpoint.last_seen}
                            />
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <p className="mt-5 text-xs text-slate-500">
          Showing up to 100 recent endpoint records.
          Online means the last heartbeat was received
          within two minutes. Agent heartbeat processing
          will be implemented in the next phase.
          Current session expires in approximately
          {` ${Math.ceil(session.remainingSeconds / 60)} `}
          minutes without activity.
        </p>
      </div>
    </main>
  );
}

export default function EndpointsPage() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-[#080d17] text-slate-400">
          Loading endpoint inventory...
        </main>
      }
    >
      <EndpointContent />
    </Suspense>
  );
}
