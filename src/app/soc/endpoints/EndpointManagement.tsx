"use client";

import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import { useRouter } from "next/navigation";
import {
  MoreVertical,
  Info,
  KeyRound,
  ShieldBan,
  ShieldCheck,
  Trash2,
  Copy,
  Check,
  AlertTriangle,
  LoaderCircle,
  X,
} from "lucide-react";

import {
  manageEndpointAction,
  type ManagementState,
} from "./management-actions";

import type {
  EndpointAction,
} from "@/lib/agents/manage-endpoint";

type Props = {
  endpointId: string;
  hostname: string;
  operatingSystem: string;
  isActive: boolean;
  lastSeen: string | null;
};

const initialState: ManagementState = {
  status: "idle",
};

const descriptions: Record<EndpointAction, string> = {
  rotate_token:
    "All previous credentials will be revoked. The new token will be displayed only once.",
  disable:
    "Disable this endpoint. Its historical security data will be preserved.",
  enable:
    "Enable this endpoint. Unexpired and unrevoked credentials may be used again.",
  delete:
    "Permanently remove this unused endpoint and its credentials. This cannot be undone.",
};

function SubmitButton({
  action,
}: {
  action: EndpointAction;
}) {
  const { pending } = useFormStatus();

  return (
    <button
      type="submit"
      disabled={pending}
      className={
        action === "delete"
          ? "rounded-lg bg-red-700 px-4 py-2 text-sm text-white hover:bg-red-600 disabled:opacity-50"
          : "rounded-lg bg-sky-600 px-4 py-2 text-sm text-white hover:bg-sky-500 disabled:opacity-50"
      }
    >
      {pending ? (
        <span className="flex items-center gap-2">
          <LoaderCircle size={16} className="animate-spin" />
          Processing...
        </span>
      ) : (
        "Confirm operation"
      )}
    </button>
  );
}

function ManagementDialog({
  endpoint,
  action,
  onClose,
}: {
  endpoint: Props;
  action: EndpointAction;
  onClose: () => void;
}) {
  const [state, formAction] = useActionState(
    manageEndpointAction,
    initialState
  );

  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState(false);
  const router = useRouter();

  async function copyToken(token: string) {
    try {
      await navigator.clipboard.writeText(token);
      setCopied(true);
      setCopyError(false);
    } catch {
      setCopyError(true);
    }
  }

  function closeAndRefresh() {
    onClose();
    router.refresh();
  }

  if (state.status === "success") {
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Endpoint management result"
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
      >
        <div className="w-full max-w-xl rounded-xl border border-emerald-800 bg-[#111827] p-6 text-slate-200">
          <div className="flex items-center gap-2 text-emerald-400">
            <Check size={22} />
            <h2 className="text-lg font-semibold">
              Operation successful
            </h2>
          </div>

          <p className="mt-3 text-sm text-slate-300">
            {state.message}
          </p>

          {state.action === "rotate_token" && state.token && (
            <>
              <div className="mt-5 rounded-lg border border-amber-800 bg-amber-950/20 p-4">
                <div className="flex items-center gap-2 text-amber-400">
                  <AlertTriangle size={18} />
                  <strong>Save this token now</strong>
                </div>
                <p className="mt-2 text-sm text-slate-300">
                  The previous token has been revoked.
                  This replacement cannot be recovered
                  after closing this panel.
                </p>
              </div>

              <label
                htmlFor="replacement-agent-token"
                className="mt-5 block text-sm text-slate-300"
              >
                Replacement agent token
              </label>

              <input
                id="replacement-agent-token"
                type="text"
                readOnly
                value={state.token}
                autoComplete="off"
                spellCheck={false}
                className="mt-2 w-full rounded-lg border border-slate-700 bg-[#080d17] p-3 font-mono text-xs text-sky-400"
              />

              <button
                type="button"
                onClick={() => copyToken(state.token!)}
                className="mt-3 flex items-center gap-2 rounded-lg border border-slate-700 px-4 py-2 text-sm hover:bg-slate-800"
              >
                {copied ? <Check size={16} /> : <Copy size={16} />}
                {copied ? "Copied" : "Copy token"}
              </button>

              {copyError && (
                <p className="mt-2 text-sm text-amber-400">
                  Clipboard unavailable. Copy the token manually.
                </p>
              )}

              <p className="mt-3 text-xs text-slate-400">
                Credential expiry:{" "}
                {state.expiresAt
                  ? new Date(state.expiresAt).toLocaleString("en-IN")
                  : "Unknown"}
              </p>
            </>
          )}

          <button
            type="button"
            onClick={closeAndRefresh}
            className="mt-6 rounded-lg bg-sky-600 px-5 py-2 text-sm text-white hover:bg-sky-500"
          >
            Done
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Confirm endpoint management"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
    >
      <div className="w-full max-w-lg rounded-xl border border-slate-700 bg-[#111827] p-6 text-slate-200">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">
            Confirm endpoint operation
          </h2>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 hover:bg-slate-800"
            aria-label="Close"
          >
            <X size={18} />
          </button>
        </div>

        <p className="mt-3 text-sm text-slate-400">
          Endpoint:{" "}
          <span className="font-semibold text-slate-200">
            {endpoint.hostname}
          </span>
        </p>

        <p className="mt-3 text-sm text-slate-300">
          {descriptions[action]}
        </p>

        {action === "delete" && (
          <p className="mt-4 rounded-lg border border-red-800 bg-red-950/20 p-3 text-sm text-red-300">
            Deletion requires the endpoint to be disabled
            and to have no historical events or alerts.
          </p>
        )}

        {state.status === "error" && (
          <p
            role="alert"
            className="mt-4 rounded-lg border border-red-800 p-3 text-sm text-red-400"
          >
            {state.message}
          </p>
        )}

        <form action={formAction} className="mt-6">
          <input
            type="hidden"
            name="endpointId"
            value={endpoint.endpointId}
          />
          <input
            type="hidden"
            name="action"
            value={action}
          />
          <input
            type="hidden"
            name="confirmation"
            value="confirmed"
          />

          <div className="flex flex-wrap gap-3">
            <SubmitButton action={action} />

            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-700 px-4 py-2 text-sm hover:bg-slate-800"
            >
              Cancel
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function EndpointManagement(
  endpoint: Props
) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [selectedAction, setSelectedAction] =
    useState<EndpointAction | null>(null);

  const [showDetails, setShowDetails] = useState(false);

  function openAction(action: EndpointAction) {
    setMenuOpen(false);
    setSelectedAction(action);
  }

  return (
    <>
      <div className="relative">
        <button
          type="button"
          onClick={() => setMenuOpen(!menuOpen)}
          aria-label={`Manage ${endpoint.hostname}`}
          aria-expanded={menuOpen}
          className="rounded-lg border border-slate-700 p-2 hover:bg-slate-800"
        >
          <MoreVertical size={18} />
        </button>

        {menuOpen && (
          <div className="absolute right-0 top-full z-20 mt-2 w-56 rounded-lg border border-slate-700 bg-[#111827] p-2 shadow-xl">
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                setShowDetails(true);
              }}
              className="flex w-full items-center gap-2 rounded px-3 py-2 text-left text-sm hover:bg-slate-800"
            >
              <Info size={16} />
              View details
            </button>

            {endpoint.isActive ? (
              <>
                <button
                  type="button"
                  onClick={() => openAction("rotate_token")}
                  className="flex w-full items-center gap-2 rounded px-3 py-2 text-left text-sm text-sky-400 hover:bg-slate-800"
                >
                  <KeyRound size={16} />
                  Regenerate token
                </button>

                <button
                  type="button"
                  onClick={() => openAction("disable")}
                  className="flex w-full items-center gap-2 rounded px-3 py-2 text-left text-sm text-amber-400 hover:bg-slate-800"
                >
                  <ShieldBan size={16} />
                  Disable endpoint
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => openAction("enable")}
                  className="flex w-full items-center gap-2 rounded px-3 py-2 text-left text-sm text-emerald-400 hover:bg-slate-800"
                >
                  <ShieldCheck size={16} />
                  Enable endpoint
                </button>

                <button
                  type="button"
                  onClick={() => openAction("delete")}
                  className="flex w-full items-center gap-2 rounded px-3 py-2 text-left text-sm text-red-400 hover:bg-slate-800"
                >
                  <Trash2 size={16} />
                  Delete endpoint
                </button>
              </>
            )}
          </div>
        )}
      </div>

      {selectedAction && (
        <ManagementDialog
          key={selectedAction}
          endpoint={endpoint}
          action={selectedAction}
          onClose={() => setSelectedAction(null)}
        />
      )}

      {showDetails && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Endpoint details"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
        >
          <div className="w-full max-w-lg rounded-xl border border-slate-700 bg-[#111827] p-6 text-slate-200">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold">
                Endpoint details
              </h2>
              <button
                type="button"
                onClick={() => setShowDetails(false)}
                aria-label="Close details"
              >
                <X size={18} />
              </button>
            </div>

            <dl className="mt-5 space-y-3 text-sm">
              <div>
                <dt className="text-slate-400">Hostname</dt>
                <dd>{endpoint.hostname}</dd>
              </div>
              <div>
                <dt className="text-slate-400">Operating system</dt>
                <dd>{endpoint.operatingSystem}</dd>
              </div>
              <div>
                <dt className="text-slate-400">Endpoint ID</dt>
                <dd className="break-all font-mono text-xs">
                  {endpoint.endpointId}
                </dd>
              </div>
              <div>
                <dt className="text-slate-400">Registration status</dt>
                <dd>
                  {endpoint.isActive ? "Enabled" : "Disabled"}
                </dd>
              </div>
              <div>
                <dt className="text-slate-400">Last seen</dt>
                <dd>
                  {endpoint.lastSeen
                    ? new Date(endpoint.lastSeen).toLocaleString("en-IN")
                    : "Never"}
                </dd>
              </div>
            </dl>
          </div>
        </div>
      )}
    </>
  );
}
