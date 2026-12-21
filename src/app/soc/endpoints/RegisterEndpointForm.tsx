"use client";

import {
  useActionState,
  useState,
} from "react";

import { useFormStatus } from "react-dom";
import { useRouter } from "next/navigation";

import {
  Monitor,
  Plus,
  KeyRound,
  Copy,
  Check,
  LoaderCircle,
  AlertTriangle,
} from "lucide-react";

import {
  registerEndpointAction,
  type RegistrationState,
} from "./actions";

const initialState: RegistrationState = {
  status: "idle",
};

function SubmitButton() {
  const { pending } = useFormStatus();

  return (
    <button
      type="submit"
      disabled={pending}
      className="flex items-center justify-center gap-2 rounded-lg bg-sky-600 px-5 py-3 text-sm font-medium text-white transition hover:bg-sky-500 disabled:cursor-not-allowed disabled:opacity-50"
    >
      {pending ? (
        <>
          <LoaderCircle
            size={17}
            className="animate-spin"
          />
          Registering endpoint...
        </>
      ) : (
        <>
          <Plus size={17} />
          Register Endpoint
        </>
      )}
    </button>
  );
}

function RegistrationContent({
  onClose,
}: {
  onClose: () => void;
}) {
  const [state, formAction, pending] =
    useActionState(
      registerEndpointAction,
      initialState
    );

  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState(false);

  const router = useRouter();

  async function copyToken() {
    if (state.status !== "success") return;

    try {
      await navigator.clipboard.writeText(state.token);
      setCopied(true);
      setCopyError(false);
    } catch {
      setCopyError(true);
    }
  }

  if (state.status === "success") {
    return (
      <section className="mt-6 rounded-xl border border-emerald-800 bg-[#111827] p-6">

        <div className="flex items-center gap-3 text-emerald-400">
          <Check size={24} />
          <h2 className="text-lg font-semibold">
            Endpoint Registered Successfully
          </h2>
        </div>

        <div className="mt-5 space-y-2 text-sm">
          <p>
            Hostname: {state.hostname}
          </p>

          <p>
            Operating system: {state.operatingSystem}
          </p>

          <p className="break-all">
            Endpoint ID: {state.endpointId}
          </p>

          <p>
            Credential expires:{" "}
            {new Date(state.expiresAt).toLocaleString(
              "en-IN"
            )}
          </p>
        </div>

        <div className="mt-6 rounded-lg border border-amber-800 bg-amber-950/20 p-4">
          <div className="flex items-center gap-2 text-amber-400">
            <AlertTriangle size={18} />

            <p className="font-medium">
              Save your agent token now
            </p>
          </div>

          <p className="mt-2 text-sm text-slate-400">
            This token cannot be retrieved from the
            database after closing this panel.
            Do not share it with anyone.
          </p>
        </div>

        <div className="mt-5">
          <label
            htmlFor="issued-agent-token"
            className="text-sm text-slate-400"
          >
            Agent authentication token
          </label>

          <div className="mt-2 flex flex-wrap gap-2">
            <input
              id="issued-agent-token"
              type="text"
              readOnly
              value={state.token}
              autoComplete="off"
              spellCheck={false}
              className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-[#080d17] p-3 font-mono text-sm text-sky-400"
            />

            <button
              type="button"
              onClick={copyToken}
              className="flex items-center gap-2 rounded-lg border border-slate-700 px-4 py-3 text-sm hover:bg-slate-800"
            >
              {copied ? (
                <Check size={16} />
              ) : (
                <Copy size={16} />
              )}

              {copied ? "Copied" : "Copy token"}
            </button>
          </div>

          {copyError && (
            <p className="mt-2 text-sm text-amber-400">
              Clipboard unavailable. Copy the token manually.
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={() => {
            onClose();
            router.refresh();
          }}
          className="mt-6 rounded-lg bg-sky-600 px-5 py-3 text-sm font-medium text-white hover:bg-sky-500"
        >
          Done — Close Credential
        </button>
      </section>
    );
  }

  return (
    <section className="mt-6 rounded-xl border border-slate-800 bg-[#111827] p-6">

      <div className="flex items-center gap-3">
        <Monitor
          size={25}
          className="text-sky-400"
        />

        <h2 className="text-lg font-semibold">
          Register New Endpoint
        </h2>
      </div>

      <p className="mt-2 text-sm text-slate-400">
        Register a computer and generate its unique
        authentication credential.
      </p>

      <form action={formAction} className="mt-6 space-y-5">

        <div>
          <label
            htmlFor="endpoint-hostname"
            className="text-sm text-slate-300"
          >
            Device hostname
          </label>

          <input
            id="endpoint-hostname"
            name="hostname"
            type="text"
            placeholder="VICTUS-WIN11"
            maxLength={63}
            required
            autoComplete="off"
            pattern="[A-Za-z0-9][A-Za-z0-9.\-]*"
            className="mt-2 w-full rounded-lg border border-slate-700 bg-[#080d17] px-4 py-3 text-sm outline-none focus:border-sky-500"
          />
        </div>

        <div>
          <label
            htmlFor="endpoint-os"
            className="text-sm text-slate-300"
          >
            Operating system
          </label>

          <select
            id="endpoint-os"
            name="operatingSystem"
            required
            defaultValue="Windows 11"
            className="mt-2 w-full rounded-lg border border-slate-700 bg-[#080d17] px-4 py-3 text-sm outline-none focus:border-sky-500"
          >
            <option>Windows 11</option>
            <option>Windows 10</option>
            <option>Windows Server</option>
            <option>Ubuntu Linux</option>
            <option>Debian Linux</option>
            <option>Kali Linux</option>
            <option>macOS</option>
            <option>Other</option>
          </select>
        </div>

        <div className="flex items-center gap-2 rounded-lg bg-sky-950/30 p-3 text-sm text-sky-400">
          <KeyRound size={18} />

          A unique agent credential will be generated
          with 90-day validity.
        </div>

        {state.status === "error" && (
          <p
            role="alert"
            className="rounded-lg bg-red-950/30 p-3 text-sm text-red-400"
          >
            {state.message}
          </p>
        )}

        <div className="flex flex-wrap gap-3">
          <SubmitButton />

          <button
            type="button"
            disabled={pending}
            onClick={onClose}
            className="rounded-lg border border-slate-700 px-5 py-3 text-sm hover:bg-slate-800 disabled:opacity-50"
          >
            Cancel
          </button>
        </div>

      </form>
    </section>
  );
}

export default function RegisterEndpointForm() {
  const [open, setOpen] = useState(false);

  if (open) {
    return (
      <RegistrationContent
        onClose={() => setOpen(false)}
      />
    );
  }

  return (
    <button
      type="button"
      onClick={() => setOpen(true)}
      className="mt-6 flex items-center gap-2 rounded-lg bg-sky-600 px-5 py-3 text-sm font-medium text-white hover:bg-sky-500"
    >
      <Plus size={18} />
      Register Endpoint
    </button>
  );
}
