
"use client";

import {
  ShieldCheck,
  LayoutDashboard,
  Activity,
  ShieldAlert,
  FolderOpen,
  Monitor,
  Network,
  Search,
  Globe,
  Crosshair,
  FileText,
  Settings,
  Lock,
} from "lucide-react";

const navigation = [
  { name: "Overview", icon: LayoutDashboard },
  { name: "Security Events", icon: Activity },
  { name: "Alerts", icon: ShieldAlert },
  { name: "Incidents", icon: FolderOpen },
  { name: "Endpoints", icon: Monitor },
  { name: "Network Monitoring", icon: Network },
  { name: "Threat Hunting", icon: Search },
  { name: "Threat Intelligence", icon: Globe },
  { name: "MITRE ATT&CK", icon: Crosshair },
  { name: "Reports", icon: FileText },
  { name: "Settings", icon: Settings },
];

export default function Sidebar() {
  return (
    <aside className="fixed left-0 top-0 hidden h-screen w-64 flex-col border-r border-slate-800 bg-[#0b1120] lg:flex">

      <div className="flex items-center gap-3 p-6">
        <ShieldCheck
          className="text-sky-400"
          size={32}
        />

        <div>
          <h1 className="text-xl font-bold text-white">
            SentinelSOC
          </h1>

          <p className="text-xs text-slate-500">
            Security Operations
          </p>
        </div>
      </div>

      <div className="px-5 py-3 text-xs font-semibold tracking-widest text-slate-500">
        WORKSPACE
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3">
        {navigation.map((item, index) => {
          const Icon = item.icon;

          return (
            <div
              key={item.name}
              className={`flex items-center gap-3 rounded-lg px-4 py-3 text-sm ${
                index === 0
                  ? "bg-sky-500/10 text-sky-400"
                  : "text-slate-400"
              }`}
            >
              <Icon size={18} />

              <span>{item.name}</span>

              {index !== 0 && (
                <Lock
                  size={12}
                  className="ml-auto text-slate-600"
                />
              )}
            </div>
          );
        })}
      </nav>

      <div className="border-t border-slate-800 p-5">
        <p className="text-xs text-amber-400">
          Development / Demo Mode
        </p>

        <p className="mt-2 text-xs text-slate-600">
          SentinelSOC v0.1.0
        </p>
      </div>
    </aside>
  );
}
