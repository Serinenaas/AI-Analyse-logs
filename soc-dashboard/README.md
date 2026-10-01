# Sentinel SOC Dashboard (React + Vite)
`npm install && cp .env.example .env && npm run dev` — with `VITE_N8N_API_URL` empty, built-in mock data is used.
## Switching to n8n
Set `VITE_N8N_API_URL` (public URL of n8n or a reverse proxy). Only `src/api/client.js` talks to the network. Delete `src/api/mock.js` when done.
| Endpoint | Query | Returns |
|---|---|---|
| GET /webhook/soc-stats | `range` (hours) | `alert_count, severity_distribution{}, agents[{name,count}], rules[], users[], source_ips[], destination_ips[], processes[], mitre{tactics[],techniques[]}, authentication{success,failure,failed_users[]}, events[{t,Critical,High,Medium,Low}], patterns[], time_range{from,to}, generated_at` |
| GET /webhook/soc-alerts | `range` | array of normalized alerts (see `src/api/mock.js`) |
| GET /webhook/soc-report | `range` | `incident_summary, observed_facts[], key_findings[], patterns[], security_assessment[], potential_threats[], evidence[], mitre_attack[{id,tactic,technique,evidence}], recommended_actions[], priority, confidence, time_range, generated_at` |
## Security
VITE_* variables are public in the browser bundle. Keep Wazuh/n8n/Telegram/LLM credentials inside n8n; protect webhooks with a proxy, IP allow-list or CORS rules.
