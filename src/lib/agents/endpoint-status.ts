export const HEARTBEAT_TIMEOUT_MS = 120_000;

export type EndpointStatus =
  | "Online"
  | "Offline"
  | "Disabled";

type EndpointStatusInput = {
  is_active: boolean;
  last_seen: string | null;
};

export function getEndpointStatus(
  endpoint: EndpointStatusInput,
  checkedAt: number
): EndpointStatus {
  if (!endpoint.is_active) {
    return "Disabled";
  }

  if (!endpoint.last_seen) {
    return "Offline";
  }

  const lastSeen = Date.parse(endpoint.last_seen);

  if (
    !Number.isFinite(checkedAt) ||
    !Number.isFinite(lastSeen) ||
    lastSeen > checkedAt
  ) {
    return "Offline";
  }

  return checkedAt - lastSeen < HEARTBEAT_TIMEOUT_MS
    ? "Online"
    : "Offline";
}

export const endpointStatusColors: Record<
  EndpointStatus,
  string
> = {
  Online: "text-emerald-400",
  Offline: "text-red-400",
  Disabled: "text-amber-400",
};
