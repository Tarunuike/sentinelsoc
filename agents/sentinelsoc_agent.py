#!/usr/bin/env python3

import argparse
import getpass
import http.client
import json
import re
import ssl
import sys
import time
import urllib.error
import urllib.request

from datetime import datetime
from urllib.parse import urlsplit
from uuid import UUID


AGENT_VERSION = "1.0.0"
HEARTBEAT_INTERVAL = 30
REQUEST_TIMEOUT = 15
MAX_RESPONSE_BYTES = 4096
MAX_BACKOFF = 60


def log(level, message):
    timestamp = datetime.now().astimezone().isoformat(
        timespec="seconds"
    )
    print(f"[{timestamp}] [{level}] {message}", flush=True)


def build_heartbeat_url(server):

    if (
        not server.isascii()
        or "\\" in server
        or any(ch.isspace() or ord(ch) < 32 for ch in server)
    ):
        raise ValueError("Invalid server URL.")

    parts = urlsplit(server)

    if parts.scheme not in ("http", "https"):
        raise ValueError("Use an HTTP or HTTPS server URL.")

    if not parts.hostname:
        raise ValueError("Server hostname is missing.")

    if parts.username or parts.password:
        raise ValueError("URL credentials are not allowed.")

    if parts.query or parts.fragment:
        raise ValueError("URL queries and fragments are not allowed.")

    if parts.path not in ("", "/"):
        raise ValueError("Provide only the server origin.")

    # Validate port.
    _ = parts.port

    if (
        parts.scheme == "http"
        and parts.hostname not in ("127.0.0.1", "::1")
    ):
        raise ValueError(
            "Remote connections require HTTPS."
        )

    return (
        f"{parts.scheme}://{parts.netloc}"
        "/api/agent/heartbeat"
    )


class NoRedirectHandler(
    urllib.request.HTTPRedirectHandler
):
    def redirect_request(
        self, req, fp, code, msg, headers, newurl
    ):
        return None


def create_http_client():

    tls_context = ssl.create_default_context()

    return urllib.request.build_opener(
        urllib.request.ProxyHandler({}),
        NoRedirectHandler(),
        urllib.request.HTTPSHandler(
            context=tls_context
        ),
    )


def valid_token(token):
    return re.fullmatch(
        r"ssoc_[0-9a-f]{64}",
        token
    ) is not None


def retry_after(headers):

    value = headers.get("Retry-After", "10")

    try:
        seconds = int(value)
        return max(1, min(seconds, 3600))

    except (ValueError, TypeError):
        return 10


def send_heartbeat(client, heartbeat_url, token):

    payload = json.dumps({
        "agentVersion": AGENT_VERSION
    }).encode("utf-8")

    request = urllib.request.Request(
        heartbeat_url,
        data=payload,
        headers={
            "Authorization": "Bearer " + token,
            "Content-Type": "application/json",
            "Accept": "application/json",
            "User-Agent": (
                "SentinelSOC-Agent/" + AGENT_VERSION
            ),
        },
        method="POST",
    )

    try:

        with client.open(
            request,
            timeout=REQUEST_TIMEOUT
        ) as response:

            if response.status != 200:
                return "fatal", 0, "Unexpected HTTP response."

            content = response.read(
                MAX_RESPONSE_BYTES + 1
            )

            if len(content) > MAX_RESPONSE_BYTES:
                return "fatal", 0, "Response too large."

            data = json.loads(content)

            if not isinstance(data, dict):
                return "fatal", 0, "Invalid server response."

            if data.get("success") is not True:
                return "fatal", 0, "Heartbeat not acknowledged."

            UUID(data["endpointId"])

            timestamp = datetime.fromisoformat(
                data["lastSeen"].replace("Z", "+00:00")
            )

            if timestamp.tzinfo is None:
                return "fatal", 0, "Invalid server timestamp."

            interval = data.get(
                "heartbeatIntervalSeconds"
            )

            if interval != HEARTBEAT_INTERVAL:
                return "fatal", 0, "Unexpected heartbeat interval."

            return (
                "success",
                HEARTBEAT_INTERVAL,
                "Heartbeat accepted. Endpoint online."
            )

    except urllib.error.HTTPError as error:

        status = error.code
        wait = retry_after(error.headers)
        error.close()

        if status == 401:
            return (
                "fatal", 0,
                "Authentication rejected. Check the agent token."
            )

        if status == 403:
            return (
                "fatal", 0,
                "Endpoint disabled. Contact the administrator."
            )

        if status == 429:
            return (
                "throttle", wait,
                "Heartbeat rate limited."
            )

        if status == 408 or 500 <= status <= 599:
            return (
                "retry", 0,
                f"Temporary server error: HTTP {status}."
            )

        return (
            "fatal", 0,
            f"Unexpected HTTP status: {status}."
        )

    except urllib.error.URLError as error:

        if isinstance(
            error.reason,
            ssl.SSLCertVerificationError
        ):
            return (
                "fatal", 0,
                "TLS certificate verification failed."
            )

        return "retry", 0, "Server connection unavailable."

    except ssl.SSLCertVerificationError:
        return "fatal", 0, "TLS verification failed."

    except (
        TimeoutError,
        OSError,
        http.client.HTTPException,
    ):
        return "retry", 0, "Network communication failed."

    except (
        ValueError,
        KeyError,
        TypeError,
        AttributeError,
    ):
        return "fatal", 0, "Invalid heartbeat response."


def main():

    parser = argparse.ArgumentParser(
        description="SentinelSOC Endpoint Agent"
    )

    parser.add_argument(
        "--server",
        required=True,
        help="SentinelSOC server origin"
    )

    parser.add_argument(
        "--once",
        action="store_true",
        help="Send a single heartbeat and exit"
    )

    args = parser.parse_args()

    try:
        heartbeat_url = build_heartbeat_url(
            args.server
        )

    except ValueError as error:
        log("ERROR", str(error))
        return 1

    if not sys.stdin.isatty():
        log("ERROR", "An interactive terminal is required.")
        return 1

    print("=" * 45)
    print("       SentinelSOC Endpoint Agent")
    print(f"       Version: {AGENT_VERSION}")
    print("=" * 45)

    token = getpass.getpass(
        "Enter endpoint agent token: "
    )

    if not valid_token(token):
        log("ERROR", "Invalid agent token format.")
        return 1

    client = create_http_client()

    log("INFO", "Agent started.")
    log("INFO", f"Server: {heartbeat_url}")

    backoff = 5

    try:

        while True:

            result, wait, message = send_heartbeat(
                client,
                heartbeat_url,
                token
            )

            if result == "success":

                log("SUCCESS", message)
                backoff = 5

                if args.once:
                    return 0

                time.sleep(wait)

            elif result == "throttle":

                log(
                    "WARNING",
                    f"{message} Retrying in {wait}s."
                )

                if args.once:
                    return 1

                time.sleep(wait)

            elif result == "retry":

                log(
                    "WARNING",
                    f"{message} Retrying in {backoff}s."
                )

                if args.once:
                    return 1

                time.sleep(backoff)

                backoff = min(
                    backoff * 2,
                    MAX_BACKOFF
                )

            else:

                log("ERROR", message)
                log("INFO", "Agent stopped.")
                return 1

    except KeyboardInterrupt:

        log("INFO", "Agent stopped by user.")
        return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except KeyboardInterrupt:
        print("\nAgent stopped.")
        sys.exit(0)
