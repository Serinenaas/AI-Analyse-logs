# Login Security Lab

A minimal, local docker-compose stack for testing a login page behind a
reverse proxy with brute-force detection and bot/CAPTCHA middleware, plus a
collector that normalizes all telemetry into one JSON file.

```
Client → NPMplus (80/443) → anubis-mock (8080) → webapp (3000)
                │
                └─ access.log ──▶ CrowdSec (brute-force decisions)

anubis-mock events, NPMplus access.log, and CrowdSec decisions
                │
                ▼
        collector.py → /output/events.json
```

## Components

| Service       | Role                                                              |
|---------------|--------------------------------------------------------------------|
| `webapp`      | Express app, `/login` (GET form, POST auth). Internal port 3000.  |
| `anubis-mock` | Mock bot/CAPTCHA middleware in front of `webapp`. Logs challenge/bot events. |
| `npmplus`     | Reverse proxy (NPMplus / nginx-proxy-manager fork), ports 80/443/81. |
| `crowdsec`    | Reads NPMplus access logs, detects probing/brute-force, exposes decisions. |
| `collector`   | Tails all three sources, writes unified `/output/events.json`.    |

Mock credentials (hardcoded in `webapp/server.js`):

- `admin` / `secret123`
- `user` / `password123`

## Quick start

```bash
docker compose up -d --build
```

This builds `webapp`, `anubis-mock`, and `collector`, and pulls `npmplus`
and `crowdsec`.

### 1. Configure the reverse proxy (one-time, via NPMplus's UI)

NPMplus is configured through its web admin UI, not through compose files.

1. Get the initial admin credentials:
   ```bash
   docker compose logs npmplus | grep -A2 "Default Admin"
   ```
   (Older NPMplus versions default to `admin@example.org` / `changeme`.)
2. Open `https://localhost:81`, accept the self-signed cert warning, log in,
   and set a new password/email when prompted.
3. Create a **Proxy Host**:
   - Domain: `localhost` (or any hostname you like for local testing)
   - Scheme: `http`, Forward Hostname/IP: `anubis-mock`, Forward Port: `8080`
   - Leave SSL off for a pure local test, or request a self-signed cert if
     you want to exercise HTTPS.
4. Save. The site is now reachable at `http://localhost/login` (or via
   whatever domain/port you configured), passing through `anubis-mock` and
   on to `webapp`.

### 2. Try it out

```bash
# Successful login
curl -i -X POST http://localhost/login \
  -H "Content-Type: application/json" \
  -d '{"username":"admin","password":"secret123"}'
# → 200 OK

# Failed login
curl -i -X POST http://localhost/login \
  -H "Content-Type: application/json" \
  -d '{"username":"admin","password":"wrong"}'
# → 401 Unauthorized
```

Note: the very first request from a client will get `anubis-mock`'s
"checking your browser" interstitial (mimicking Anubis) rather than an
immediate proxy to `webapp`; a plain `curl` won't run the redirect
JavaScript. For scripted testing against the app directly (bypassing the
bot check), you can point requests at `anubis-mock` after it has issued a
pass cookie, or test `webapp` directly on the internal network with
`docker compose exec anubis-mock wget -qO- http://webapp:3000/login`.

### 3. Simulate brute-force traffic (to trigger CrowdSec)

```bash
for i in $(seq 1 30); do
  curl -s -o /dev/null -w "%{http_code}\n" -X POST http://localhost/login \
    -H "Content-Type: application/json" \
    -d '{"username":"admin","password":"guess'"$i"'"}'
done
```

Then check CrowdSec's decisions:

```bash
docker exec crowdsec cscli decisions list
```

### 4. Check the collected, normalized output

```bash
cat output/events.json | jq '.events[-10:], .crowdsec_decisions'
```

`collector.py` polls every `POLL_INTERVAL` seconds (default 10s) and
writes:

```jsonc
{
  "generated_at": "2026-09-20T12:00:00Z",
  "event_count": 123,
  "events": [
    {
      "timestamp": "...",
      "source": "npmplus" | "anubis",
      "event_type": "login_failed" | "login_success" | "http_request" |
                     "challenge_issued" | "challenge_passed" |
                     "bot_blocked" | "request_forwarded",
      "src_ip": "...",
      "details": { /* source-specific fields */ }
    }
  ],
  "crowdsec_decisions": [
    {
      "timestamp": "...",
      "source": "crowdsec",
      "event_type": "decision",
      "src_ip": "...",
      "details": { "scenario": "...", "type": "ban", "duration": "...", "..." : "..." }
    }
  ]
}
```

## Notes / things to adjust for your environment

- **NPMplus image tag**: pinned to `latest`; pin to a specific release tag
  (see the [NPMplus releases page](https://github.com/ZoeyVid/NPMplus/releases))
  for reproducible builds.
- **CrowdSec collection**: only `crowdsecurity/nginx` is auto-installed via
  the `COLLECTIONS` env var. Add more (e.g. `crowdsecurity/http-cve`) by
  editing that env var in `docker-compose.yml`.
- **Real Anubis**: `anubis-mock` is a small stand-in that mimics Anubis's
  challenge/log behavior (JSON-line events, cookie-gated pass-through,
  UA-based bot blocking). Swap it for the real
  [`ghcr.io/techarohq/anubis`](https://github.com/TecharoHQ/anubis) image
  if you need its proof-of-work challenge engine — keep `anubis_logs`
  mounted at the same path so `collector.py` keeps working, or update
  `ANUBIS_LOG_PATH` to match Anubis's real log location/format.
- **CrowdSec decisions via `docker exec`**: `collector.py` shells out to
  `docker exec crowdsec cscli decisions list -o json` using the mounted
  Docker socket. For a production setup, prefer talking to CrowdSec's
  Local API (LAPI) directly with a machine API key instead of mounting
  the Docker socket.
- **Blocking, not just detecting**: this stack only *detects* and *logs*
  brute-force/bot activity end-to-end. To actually block flagged IPs at
  the proxy, add a CrowdSec bouncer (e.g. the nginx or firewall bouncer)
  — see CrowdSec's docs on bouncers.

## Tearing down

```bash
docker compose down -v
```
