# Jetson brain plan
Phone/web app sends a snapshot over the LAN to the Jetson; brain returns findings.
API (port 8787, no auth for demo):
- GET /health -> {ok, model}
- POST /analyze body {device, window, lookups:[{domain,company,category,timestamp,status}],
  apps:[{app,domains:[],hits}], access:[{app,permission,timestamp}], blocked:[]}
  reply {summary, findings:[{id,severity:high|medium|low,title,detail,evidence:[],fix:[steps],action:{type:"block",domains:[]}|null}], model, generatedAt}
Pipeline: 1) rules make findings from data only: top companies, new domains vs last run (state.json),
night activity 00-06, permission use at night, permission that doesn't fit the app, apps with most
companies, bad-list matches (badlists/*.txt). 2) local LLM (Ollama, env MODEL, default qwen2.5:3b)
only rewrites summary/titles/details in plain words and orders them; never adds findings; >20 s or down
-> rule texts unchanged.
Privacy: summary data only, local only, only last snapshot stored. Node 20+, no deps, node:test.
Honest wording: "no known signs found", never "clean".
