"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";

import {
  LoaderCircle,
  ShieldBan,
} from "lucide-react";

import {
  revokeAdminSessionAction,
  type AdminSessionActionState,
} from "./actions";

const initialState: AdminSessionActionState = {
  status: "idle",
  message: "",
};

function SubmitButton() {
  const { pending } = useFormStatus();

  return (
    <button
      type="submit"
      disabled={pending}
      className="inline-flex items-center gap-2 rounded-lg border border-red-800 px-3 py-2 text-sm text-red-400 transition hover:bg-red-950/40 disabled:cursor-not-allowed disabled:opacity-50"
    >
      {pending ? (
        <LoaderCircle
          size={15}
          className="animate-spin"
        />
      ) : (
        <ShieldBan size={15} />
      )}

      {pending ? "Revoking..." : "Revoke"}
    </button>
  );
}

export default function RevokeSessionButton({
  sessionId,
}: {
  sessionId: string;
}) {
  const [state, action] = useActionState(
    revokeAdminSessionAction,
    initialState
  );

  return (
    <div className="flex flex-col items-end gap-2">
      <form action={action}>
        <input
          type="hidden"
          name="sessionId"
          value={sessionId}
        />

        <SubmitButton />
      </form>

      {state.status !== "idle" && (
        <p
          role="status"
          className={
            state.status === "success"
              ? "text-xs text-emerald-400"
              : "text-xs text-red-400"
          }
        >
          {state.message}
        </p>
      )}
    </div>
  );
}
