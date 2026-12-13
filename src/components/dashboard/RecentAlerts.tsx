
const alerts = [
  {
    id: "ALT-001",
    title: "Repeated failed authentication",
    endpoint: "WIN-ENDPOINT-01",
    severity: "High",
    technique: "T1110",
    status: "Open",
  },
  {
    id: "ALT-002",
    title: "Suspicious PowerShell activity",
    endpoint: "WIN-ENDPOINT-01",
    severity: "High",
    technique: "T1059.001",
    status: "Investigating",
  },
  {
    id: "ALT-003",
    title: "Network service discovery",
    endpoint: "LAB-SERVER",
    severity: "Medium",
    technique: "T1046",
    status: "Open",
  },
  {
    id: "ALT-004",
    title: "Local user account creation",
    endpoint: "WIN-ENDPOINT-02",
    severity: "Low",
    technique: "T1136.001",
    status: "Resolved",
  },
];

const severityStyles: Record<string, string> = {
  Critical: "bg-red-500/10 text-red-400",
  High: "bg-orange-500/10 text-orange-400",
  Medium: "bg-yellow-500/10 text-yellow-400",
  Low: "bg-sky-500/10 text-sky-400",
};

export default function RecentAlerts() {
  return (
    <div className="rounded-xl border border-slate-800 bg-[#111827] p-5">

      <h2 className="text-lg font-semibold text-white">
        Recent Security Alerts
      </h2>

      <p className="mt-1 text-xs text-slate-500">
        Demonstration alerts
      </p>

      <div className="mt-5 overflow-x-auto">
        <table className="w-full whitespace-nowrap text-left text-sm">

          <thead className="border-b border-slate-800 text-xs uppercase text-slate-500">
            <tr>
              {[
                "Alert ID",
                "Detection",
                "Endpoint",
                "Severity",
                "MITRE",
                "Status",
              ].map((heading) => (
                <th key={heading} className="p-3">
                  {heading}
                </th>
              ))}
            </tr>
          </thead>

          <tbody>
            {alerts.map((alert) => (
              <tr
                key={alert.id}
                className="border-b border-slate-800 hover:bg-slate-800/40"
              >
                <td className="p-3 text-sky-400">
                  {alert.id}
                </td>

                <td className="p-3 text-slate-200">
                  {alert.title}
                </td>

                <td className="p-3 text-slate-400">
                  {alert.endpoint}
                </td>

                <td className="p-3">
                  <span
                    className={`rounded-md px-2 py-1 text-xs ${
                      severityStyles[alert.severity]
                    }`}
                  >
                    {alert.severity}
                  </span>
                </td>

                <td className="p-3 text-slate-400">
                  {alert.technique}
                </td>

                <td className="p-3 text-slate-300">
                  {alert.status}
                </td>
              </tr>
            ))}
          </tbody>

        </table>
      </div>
    </div>
  );
}
