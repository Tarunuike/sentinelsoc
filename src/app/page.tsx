
import { ShieldCheck } from "lucide-react";

import Sidebar from "@/components/layout/Sidebar";
import StatCard from "@/components/dashboard/StatCard";
import SecurityActivity from "@/components/charts/SecurityActivity";
import RecentAlerts from "@/components/dashboard/RecentAlerts";

export default function Home() {
  return (
    <div className="min-h-screen bg-[#080d17]">

      <Sidebar />

      <main className="p-4 md:p-8 lg:ml-64">

        <header className="mb-8 flex flex-wrap items-center justify-between gap-4">

          <div>
            <div className="mb-2 flex items-center gap-2">
              <ShieldCheck
                size={18}
                className="text-sky-400"
              />

              <span className="text-xs uppercase tracking-widest text-sky-400">
                SentinelSOC
              </span>
            </div>

            <h1 className="text-3xl font-bold text-white">
              Security Overview
            </h1>

            <p className="mt-2 text-sm text-slate-400">
              Security monitoring and threat detection
            </p>
          </div>

          <div className="rounded-lg border border-amber-500/20 bg-amber-500/10 px-4 py-2 text-sm text-amber-400">
            Demo Mode
          </div>

        </header>

        <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">

          <StatCard
            title="Total Events"
            value="12,486"
            description="Sample security events"
            icon="activity"
            color="text-sky-400"
          />

          <StatCard
            title="Critical Alerts"
            value="8"
            description="Sample critical alerts"
            icon="shield"
            color="text-red-400"
          />

          <StatCard
            title="Active Endpoints"
            value="3"
            description="Sample monitored devices"
            icon="monitor"
            color="text-green-400"
          />

          <StatCard
            title="Open Incidents"
            value="5"
            description="Sample investigation cases"
            icon="folder"
            color="text-yellow-400"
          />

        </div>

        <div className="space-y-6">
          <SecurityActivity />
          <RecentAlerts />
        </div>

        <footer className="mt-8 text-center text-xs text-slate-600">
          SentinelSOC v0.1.0 — Development Preview
        </footer>

      </main>
    </div>
  );
}
