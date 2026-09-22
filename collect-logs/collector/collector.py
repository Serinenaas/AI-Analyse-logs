#!/usr/bin/env python3
"""
collector.py
------------
Tails NPMplus access logs, polls CrowdSec's active decisions, and tails
the mock-Anubis event log. Normalizes all three into one structured JSON
document written to OUTPUT_PATH (default /output/events.json).

Unified event schema:
{
  "timestamp": "<ISO8601>",
  "source": "npmplus" | "anubis" | "crowdsec",
  "event_type": "<string>",
  "src_ip": "<string|null>",
  "details": { ...source-specific fields... }
}

State (byte offsets already read for each tailed file) is persisted to
OUTPUT_PATH + ".state.json" so restarts don't re-emit old lines.
"""

import json
import os
import re
import subprocess
import sys
import time
import glob
from datetime import datetime, timezone

NPMPLUS_LOG_DIR = os.environ.get("NPMPLUS_LOG_DIR", "/npmplus_data/logs")
ANUBIS_LOG_PATH = os.environ.get("ANUBIS_LOG_PATH", "/anubis_logs/events.log")
CROWDSEC_CONTAINER = os.environ.get("CROWDSEC_CONTAINER", "crowdsec")
OUTPUT_PATH = os.environ.get("OUTPUT_PATH", "/output/events.json")
POLL_INTERVAL = float(os.environ.get("POLL_INTERVAL", "10"))
STATE_PATH = OUTPUT_PATH + ".state.json"
MAX_EVENTS = int(os.environ.get("MAX_EVENTS", "5000"))  # cap growth of events.json

# nginx "combined" log format, which is what NPMplus/nginx write by default:
# $remote_addr - $remote_user [$time_local] "$request" $status $body_bytes_sent "$http_referer" "$http_user_agent"
NGINX_LOG_RE = re.compile(
    r'^(?P<ip>\S+) \S+ (?P<user>\S+) \[(?P<time>[^\]]+)\] '
    r'"(?P<method>\S+) (?P<path>\S+)(?: \S+)?" '
    r'(?P<status>\d{3}) (?P<size>\S+) "(?P<referer>[^"]*)" "(?P<ua>[^"]*)"'
)


def now_iso():
    return datetime.now(timezone.utc).isoformat()


def load_state():
    if os.path.exists(STATE_PATH):
        try:
            with open(STATE_PATH, "r") as f:
                return json.load(f)
        except Exception:
            pass
    return {"file_offsets": {}}


def save_state(state):
    tmp = STATE_PATH + ".tmp"
    with open(tmp, "w") as f:
        json.dump(state, f)
    os.replace(tmp, STATE_PATH)


def load_existing_events():
    if os.path.exists(OUTPUT_PATH):
        try:
            with open(OUTPUT_PATH, "r") as f:
                doc = json.load(f)
                return doc.get("events", [])
        except Exception:
            pass
    return []


def write_output(events, decisions):
    doc = {
        "generated_at": now_iso(),
        "event_count": len(events),
        "events": events[-MAX_EVENTS:],
        "crowdsec_decisions": decisions,
    }
    tmp = OUTPUT_PATH + ".tmp"
    os.makedirs(os.path.dirname(OUTPUT_PATH), exist_ok=True)
    with open(tmp, "w") as f:
        json.dump(doc, f, indent=2)
    os.replace(tmp, OUTPUT_PATH)


def parse_npmplus_line(line):
    """Turn one nginx combined-format access log line into a normalized event."""
    m = NGINX_LOG_RE.match(line.strip())
    if not m:
        return None
    g = m.groupdict()
    status = int(g["status"])
    path = g["path"]

    event_type = "http_request"
    if path.startswith("/login") and g["method"] == "POST":
        event_type = "login_success" if status == 200 else ("login_failed" if status == 401 else "login_other")

    return {
        "timestamp": now_iso(),  # collection time; raw nginx time kept in details
        "source": "npmplus",
        "event_type": event_type,
        "src_ip": g["ip"],
        "details": {
            "method": g["method"],
            "path": path,
            "status": status,
            "size": g["size"],
            "referer": g["referer"],
            "user_agent": g["ua"],
            "raw_time": g["time"],
        },
    }


def tail_new_lines(filepath, offsets):
    """Read any bytes appended to filepath since the last recorded offset."""
    try:
        size = os.path.getsize(filepath)
    except OSError:
        return [], offsets

    last_offset = offsets.get(filepath, 0)
    if size < last_offset:
        # File was rotated/truncated — start over.
        last_offset = 0

    new_lines = []
    if size > last_offset:
        with open(filepath, "r", errors="replace") as f:
            f.seek(last_offset)
            new_lines = f.readlines()
        offsets[filepath] = size
    else:
        offsets[filepath] = last_offset

    return new_lines, offsets


def collect_npmplus_events(state):
    events = []
    offsets = state.setdefault("file_offsets", {})
    pattern = os.path.join(NPMPLUS_LOG_DIR, "*access*.log")
    for filepath in sorted(glob.glob(pattern)):
        new_lines, offsets = tail_new_lines(filepath, offsets)
        for line in new_lines:
            if not line.strip():
                continue
            evt = parse_npmplus_line(line)
            if evt:
                evt["details"]["log_file"] = os.path.basename(filepath)
                events.append(evt)
    return events


def collect_anubis_events(state):
    events = []
    offsets = state.setdefault("file_offsets", {})
    new_lines, offsets = tail_new_lines(ANUBIS_LOG_PATH, offsets)
    for line in new_lines:
        line = line.strip()
        if not line:
            continue
        try:
            raw = json.loads(line)
        except json.JSONDecodeError:
            continue
        events.append({
            "timestamp": raw.get("timestamp", now_iso()),
            "source": "anubis",
            "event_type": raw.get("type", "unknown"),
            "src_ip": raw.get("ip"),
            "details": {
                "path": raw.get("path"),
                "user_agent": raw.get("user_agent"),
                "reason": raw.get("reason"),
            },
        })
    return events


def collect_crowdsec_decisions():
    """
    Runs `cscli decisions list -o json` inside the crowdsec container via
    `docker exec` (using the docker socket mounted into this container).
    Returns a snapshot list of normalized decision events; does not
    require crowdsec to have LAPI credentials shared with this container.
    """
    try:
        result = subprocess.run(
            ["docker", "exec", CROWDSEC_CONTAINER, "cscli", "decisions", "list", "-o", "json"],
            capture_output=True, text=True, timeout=20,
        )
    except FileNotFoundError:
        print("docker CLI not found in collector image", file=sys.stderr)
        return []
    except subprocess.TimeoutExpired:
        print("cscli decisions list timed out", file=sys.stderr)
        return []

    if result.returncode != 0:
        # e.g. crowdsec still starting up, or genuinely no decisions yet
        return []

    output = result.stdout.strip()
    if not output:
        return []

    try:
        decisions = json.loads(output)
    except json.JSONDecodeError:
        return []

    if not decisions:
        return []

    normalized = []
    for d in decisions:
        normalized.append({
            "timestamp": now_iso(),
            "source": "crowdsec",
            "event_type": "decision",
            "src_ip": d.get("value"),
            "details": {
                "id": d.get("id"),
                "origin": d.get("origin"),
                "scenario": d.get("scenario"),
                "type": d.get("type"),
                "scope": d.get("scope"),
                "duration": d.get("duration"),
                "until": d.get("until"),
            },
        })
    return normalized


def main():
    print(f"collector starting: npmplus_logs={NPMPLUS_LOG_DIR} anubis_log={ANUBIS_LOG_PATH} "
          f"crowdsec_container={CROWDSEC_CONTAINER} output={OUTPUT_PATH} interval={POLL_INTERVAL}s")

    state = load_state()
    events = load_existing_events()

    while True:
        try:
            new_events = []
            new_events.extend(collect_npmplus_events(state))
            new_events.extend(collect_anubis_events(state))

            if new_events:
                events.extend(new_events)

            decisions = collect_crowdsec_decisions()

            write_output(events, decisions)
            save_state(state)

            if new_events or decisions:
                print(f"[{now_iso()}] +{len(new_events)} new events, "
                      f"{len(decisions)} active crowdsec decisions, "
                      f"{len(events)} events total")
        except Exception as e:
            print(f"collector loop error: {e}", file=sys.stderr)

        time.sleep(POLL_INTERVAL)


if __name__ == "__main__":
    main()
