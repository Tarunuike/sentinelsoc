"use client";

import { useFormStatus } from "react-dom";
import { LoaderCircle, LockKeyhole } from "lucide-react";

export default function LoginSubmitButton() {
  const { pending } = useFormStatus();

  return (
    <button
      type="submit"
      disabled={pending}
      aria-disabled={pending}
      className="flex w-full items-center justify-center gap-2 rounded-lg bg-sky-600 py-3 font-semibold text-white transition hover:bg-sky-500 disabled:cursor-not-allowed disabled:opacity-60"
    >
      {pending ? (
        <>
          <LoaderCircle
            size={18}
            className="animate-spin"
            aria-hidden="true"
          />
          <span>Authenticating...</span>
        </>
      ) : (
        <>
          <LockKeyhole
            size={18}
            aria-hidden="true"
          />
          <span>Sign in securely</span>
        </>
      )}
    </button>
  );
}
