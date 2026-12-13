
"use client";

import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from "recharts";

const data = [
  { time: "00:00", events: 120, alerts: 8 },
  { time: "03:00", events: 180, alerts: 12 },
  { time: "06:00", events: 150, alerts: 10 },
  { time: "09:00", events: 340, alerts: 25 },
  { time: "12:00", events: 280, alerts: 18 },
  { time: "15:00", events: 520, alerts: 68 },
  { time: "18:00", events: 410, alerts: 32 },
  { time: "21:00", events: 310, alerts: 20 },
  { time: "23:59", events: 260, alerts: 15 },
];

export default function SecurityActivity() {
  return (
    <div className="min-w-0 rounded-xl border border-slate-800 bg-[#111827] p-5">

      <h2 className="text-lg font-semibold text-white">
        Security Event Activity
      </h2>

      <p className="mb-6 mt-1 text-xs text-slate-500">
        Last 24 hours · Synthetic data
      </p>

      <div className="h-[300px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data}>

            <defs>
              <linearGradient
                id="eventGradient"
                x1="0"
                y1="0"
                x2="0"
                y2="1"
              >
                <stop
                  offset="0%"
                  stopColor="#38bdf8"
                  stopOpacity={0.3}
                />

                <stop
                  offset="100%"
                  stopColor="#38bdf8"
                  stopOpacity={0}
                />
              </linearGradient>
            </defs>

            <CartesianGrid
              stroke="#1e293b"
              strokeDasharray="3 3"
            />

            <XAxis
              dataKey="time"
              stroke="#64748b"
              fontSize={12}
            />

            <YAxis
              stroke="#64748b"
              fontSize={12}
            />

            <Tooltip
              contentStyle={{
                backgroundColor: "#0f172a",
                border: "1px solid #334155",
                borderRadius: "8px",
              }}
              labelStyle={{ color: "#e2e8f0" }}
            />

            <Legend />

            <Area
              type="monotone"
              dataKey="events"
              name="Security Events"
              stroke="#38bdf8"
              fill="url(#eventGradient)"
              strokeWidth={2}
            />

            <Area
              type="monotone"
              dataKey="alerts"
              name="Security Alerts"
              stroke="#f87171"
              fill="transparent"
              strokeWidth={2}
            />

          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
