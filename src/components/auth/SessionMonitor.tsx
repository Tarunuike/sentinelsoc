"use client";

import {
  useEffect,
  useRef,
  useState,
  useCallback,
} from "react";

import {
  Clock,
  ShieldCheck,
  AlertTriangle,
  LockKeyhole,
} from "lucide-react";

import { SESSION_CONFIG } from "@/lib/auth/session-config";

type Props = {
  remainingSeconds: number;
};

type SessionResponse = {
  valid: boolean;
  remainingSeconds?: number;
  reason?: string;
};

export default function SessionMonitor({
  remainingSeconds,
}: Props) {
  const [remaining, setRemaining] =
    useState(remainingSeconds);

  const [connectionError, setConnectionError] =
    useState(false);

  const [busy, setBusy] = useState(false);

  const deadline = useRef(0);
  const lastActivity = useRef(0);
  const pendingActivity = useRef(false);
  const requestInProgress = useRef(false);
  const stopped = useRef(false);

  const redirectToLogin = useCallback(() => {
    stopped.current = true;

    window.location.replace(
      "/login?error=session_expired"
    );
  }, []);

  const syncSession = useCallback(
    async (touch = false) => {
      if (
        stopped.current ||
        requestInProgress.current
      ) {
        return;
      }

      requestInProgress.current = true;
      setBusy(true);

      try {
        const started = performance.now();

        const response = await fetch(
          "/api/auth/session",
          {
            method: touch ? "POST" : "GET",
            credentials: "same-origin",
            cache: "no-store",
            headers: touch
              ? { "x-session-activity": "1" }
              : {},
            signal: AbortSignal.timeout(10000),
          }
        );

        if (response.status === 401) {
          redirectToLogin();
          return;
        }

        if (!response.ok) {
          throw new Error(
            "Session verification unavailable"
          );
        }

        const data: SessionResponse =
          await response.json();

        if (
          !data.valid ||
          typeof data.remainingSeconds !== "number" ||
          !Number.isFinite(data.remainingSeconds)
        ) {
          throw new Error("Invalid session response");
        }

        deadline.current =
          started + data.remainingSeconds * 1000;

        setRemaining(
          Math.max(
            0,
            Math.ceil(
              (deadline.current - performance.now()) / 1000
            )
          )
        );

        if (touch) {
          lastActivity.current = performance.now();
        }

        setConnectionError(false);
      } catch {
        setConnectionError(true);
      } finally {
        requestInProgress.current = false;
        setBusy(false);
      }
    },
    [redirectToLogin]
  );

  useEffect(() => {
    stopped.current = false;

    deadline.current =
      performance.now() + remainingSeconds * 1000;

    lastActivity.current = performance.now();

    void syncSession();

    const handleActivity = (event: Event) => {
      if (
        !event.isTrusted ||
        document.visibilityState !== "visible" ||
        stopped.current
      ) {
        return;
      }

      pendingActivity.current = true;
    };

    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        void syncSession(false);
      } else {
        pendingActivity.current = false;
      }
    };

    const countdown = window.setInterval(() => {
      const seconds = Math.max(
        0,
        Math.ceil(
          (deadline.current - performance.now()) / 1000
        )
      );

      setRemaining(seconds);

      if (seconds === 0) {
        void syncSession(false);
        return;
      }

      if (
        pendingActivity.current &&
        document.visibilityState === "visible" &&
        !requestInProgress.current &&
        performance.now() - lastActivity.current >=
          SESSION_CONFIG.ACTIVITY_UPDATE_INTERVAL_SECONDS *
            1000
      ) {
        pendingActivity.current = false;
        void syncSession(true);
      }
    }, 1000);

    const statusCheck = window.setInterval(() => {
      void syncSession(false);
    }, 30000);

    window.addEventListener(
      "pointerdown",
      handleActivity
    );

    window.addEventListener(
      "keydown",
      handleActivity
    );

    document.addEventListener(
      "visibilitychange",
      handleVisibility
    );

    return () => {
      stopped.current = true;

      window.clearInterval(countdown);
      window.clearInterval(statusCheck);

      window.removeEventListener(
        "pointerdown",
        handleActivity
      );

      window.removeEventListener(
        "keydown",
        handleActivity
      );

      document.removeEventListener(
        "visibilitychange",
        handleVisibility
      );
    };
  }, [remainingSeconds, syncSession]);

  const minutes = Math.floor(remaining / 60);
  const seconds = remaining % 60;

  const formattedTime =
    String(minutes).padStart(2, "0") +
    ":" +
    String(seconds).padStart(2, "0");

  const warning =
    remaining <= SESSION_CONFIG.WARNING_SECONDS;

  const progress = Math.min(
    100,
    Math.max(
      0,
      (remaining /
        SESSION_CONFIG.IDLE_TIMEOUT_SECONDS) *
        100
    )
  );

  return (
    <section className="mt-6 rounded-xl border border-slate-800 bg-[#111827] p-6">

      <div className="flex items-center justify-between">

        <div className="flex items-center gap-2">
          <ShieldCheck
            size={22}
            className="text-sky-400"
          />

          <h2 className="font-semibold">
            Session Security
          </h2>
        </div>

        <LockKeyhole
          size={18}
          className="text-emerald-400"
        />

      </div>

      <div className="mt-5 grid gap-5 sm:grid-cols-2">

        <div>
          <p className="flex items-center gap-2 text-sm text-slate-400">
            <Clock size={16} />
            Session time remaining
          </p>

          <p className={
            "mt-2 font-mono text-3xl font-bold " +
            (warning
              ? "text-amber-400"
              : "text-sky-400")
          }>
            {formattedTime}
          </p>
        </div>

        <div>
          <p className="text-sm text-slate-400">
            Maximum session lifetime
          </p>

          <p className="mt-2 text-3xl font-bold">
            8 hours
          </p>
        </div>

      </div>

      <div
        role="progressbar"
        aria-label="Session time remaining"
        aria-valuenow={remaining}
        aria-valuemin={0}
        aria-valuemax={
          SESSION_CONFIG.IDLE_TIMEOUT_SECONDS
        }
        className="mt-5 h-2 overflow-hidden rounded-full bg-slate-700"
      >
        <div
          className={
            "h-full rounded-full transition-all " +
            (warning
              ? "bg-amber-500"
              : "bg-sky-500")
          }
          style={{ width: `${progress}%` }}
        />
      </div>

      <p className="mt-3 text-xs text-slate-500">
        Server-side session protection enabled
      </p>

      {connectionError && (
        <div
          role="alert"
          className="mt-4 rounded-lg border border-red-900 bg-red-950/40 p-4 text-sm text-red-400"
        >
          Unable to verify your session.
          Protected requests remain subject to
          server-side authorization.

          <button
            type="button"
            disabled={busy}
            onClick={() => void syncSession(false)}
            className="ml-3 underline"
          >
            Retry
          </button>
        </div>
      )}

      {warning && (
        <div
          role="alert"
          className="mt-5 rounded-lg border border-amber-800 bg-amber-950/30 p-4"
        >
          <div className="flex items-center gap-2 text-amber-400">

            <AlertTriangle size={20} />

            <h3 className="font-semibold">
              {remaining > 0
                ? "Session expiring soon"
                : "Verifying session expiration"}
            </h3>

          </div>

          <p className="mt-2 text-sm text-slate-300">
            Your session is approaching its
            inactivity or maximum lifetime limit.
          </p>

          <button
            type="button"
            disabled={busy || remaining === 0}
            onClick={() => {
              pendingActivity.current = false;
              void syncSession(true);
            }}
            className="mt-4 rounded-lg bg-sky-600 px-4 py-2 text-sm font-medium text-white hover:bg-sky-500 disabled:opacity-50"
          >
            {busy
              ? "Verifying..."
              : "Continue session"}
          </button>
        </div>
      )}

    </section>
  );
}
