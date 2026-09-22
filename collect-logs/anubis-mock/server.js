/**
 * Minimal stand-in for Anubis (https://github.com/TecharoHQ/anubis).
 *
 * Sits between NPMplus and the webapp. Clients with a suspicious
 * User-Agent are blocked outright; everyone else gets a lightweight
 * JS "checking your browser" challenge that sets a signed cookie before
 * being forwarded to the upstream. Every decision is logged as a JSON
 * line to ANUBIS_LOG_PATH so the collector can pick it up.
 *
 * This is a simplified mock, not the real Anubis proof-of-work engine —
 * swap this service out for the real `ghcr.io/techarohq/anubis` image
 * if you need production-grade bot mitigation.
 */
const express = require('express');
const cookieParser = require('cookie-parser');
const { createProxyMiddleware } = require('http-proxy-middleware');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const SECRET = process.env.ANUBIS_SECRET || 'change-me-anubis-secret';
const TARGET = process.env.ANUBIS_TARGET || 'http://webapp:3000';
const LOG_PATH = process.env.ANUBIS_LOG_PATH || '/var/log/anubis/events.log';
const COOKIE_NAME = 'anubis_pass';
const TOKEN_TTL_MS = 30 * 60 * 1000; // 30 minutes

fs.mkdirSync(path.dirname(LOG_PATH), { recursive: true });

function logEvent(event) {
  const line = JSON.stringify({ timestamp: new Date().toISOString(), ...event }) + '\n';
  fs.appendFile(LOG_PATH, line, (err) => {
    if (err) console.error('failed to write anubis log', err);
  });
}

function sign(value) {
  return crypto.createHmac('sha256', SECRET).update(value).digest('hex');
}

function makeToken(ip) {
  const issuedAt = Date.now();
  const payload = `${ip}:${issuedAt}`;
  return Buffer.from(`${payload}:${sign(payload)}`).toString('base64');
}

function verifyToken(token, ip) {
  try {
    const decoded = Buffer.from(token, 'base64').toString('utf8');
    const [tip, issuedAtStr, sig] = decoded.split(':');
    if (tip !== ip) return false;
    if (Date.now() - parseInt(issuedAtStr, 10) > TOKEN_TTL_MS) return false;
    return sign(`${tip}:${issuedAtStr}`) === sig;
  } catch (e) {
    return false;
  }
}

// Naive bot signatures for the mock. Real Anubis uses a proof-of-work
// JS challenge instead of UA sniffing.
const BLOCKED_UA_PATTERNS = [/curl/i, /wget/i, /python-requests/i, /scrapy/i, /\bbot\b(?!.*googlebot)/i];
const ALLOWED_UA_PATTERNS = [/googlebot/i, /bingbot/i];

const app = express();
app.set('trust proxy', true);
app.use(cookieParser());

app.get('/anubis/verify', (req, res) => {
  const ip = req.ip;
  const token = makeToken(ip);
  res.cookie(COOKIE_NAME, token, { httpOnly: true, maxAge: TOKEN_TTL_MS });
  const redirect = req.query.redirect || '/';
  logEvent({ type: 'challenge_passed', ip, path: redirect, user_agent: req.headers['user-agent'] || '' });
  res.redirect(redirect);
});

app.use((req, res, next) => {
  const ip = req.ip;
  const ua = req.headers['user-agent'] || '';

  const isAllowlisted = ALLOWED_UA_PATTERNS.some((re) => re.test(ua));
  const looksLikeBot = !isAllowlisted && BLOCKED_UA_PATTERNS.some((re) => re.test(ua));

  if (looksLikeBot) {
    logEvent({ type: 'bot_blocked', ip, path: req.path, user_agent: ua, reason: 'user_agent_signature' });
    return res.status(403).send('Access denied: automated client detected.');
  }

  const cookieToken = req.cookies[COOKIE_NAME];
  if (cookieToken && verifyToken(cookieToken, ip)) {
    logEvent({ type: 'request_forwarded', ip, path: req.path, user_agent: ua });
    return next();
  }

  logEvent({ type: 'challenge_issued', ip, path: req.path, user_agent: ua });
  const redirectTarget = encodeURIComponent(req.originalUrl);
  res.status(200).send(`<!doctype html>
<html><head><meta charset="utf-8"><title>Checking your browser...</title></head>
<body>
<p>Checking your browser before accessing the site. This will redirect automatically.</p>
<script>
  setTimeout(function () {
    window.location.href = '/anubis/verify?redirect=${redirectTarget}';
  }, 800);
</script>
</body></html>`);
});

app.use('/', createProxyMiddleware({ target: TARGET, changeOrigin: true }));

const PORT = process.env.PORT || 8080;
app.listen(PORT, () => console.log(`anubis-mock listening on ${PORT}, forwarding to ${TARGET}`));
