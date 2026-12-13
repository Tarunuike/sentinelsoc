
"use client";

import {
  Activity,
  ShieldAlert,
  Monitor,
  FolderOpen,
} from "lucide-react";

const iconMap = {
  activity: Activity,
  shield: ShieldAlert,
  monitor: Monitor,
  folder: FolderOpen,
};

interface StatCardProps {
  title: string;
  value: string | number;
  description: string;
  icon: keyof typeof iconMap;
  color: string;
}

export default function StatCard({
  title,
  value,
  description,
  icon,
  color,
}: StatCardProps) {
  const Icon = iconMap[icon];

  return (
    <div className="rounded-xl border border-slate-800 bg-[#111827] p-5">
      <div className="flex items-center justify-between">
        <p className="text-sm text-slate-400">
          {title}
        </p>

        <Icon size={22} className={color} />
      </div>

      <h2 className={`mt-4 text-3xl font-bold ${color}`}>
        {value}
      </h2>

      <p className="mt-2 text-xs text-slate-500">
        {description}
      </p>
    </div>
  );
}
