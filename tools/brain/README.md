# Mycelium brain (Jetson)
Rules + local Ollama, HTTP on :8787. Never run it with a model on the laptop.
Setup: Node 22 (nvm), Ollama service, `ollama pull qwen2.5:3b`, `git clone` to `~/Mycelium-test`.
Run by hand: `node tools/brain/server.mjs` (on start it sends one tiny warm-up call to Ollama).
Env: `MODEL` (default qwen2.5:3b), `AI_SUMMARY` (on/off), `LLM=off` (rules only), `PORT` (8787).
Install as a service: `sudo cp tools/brain/mycelium-brain.service /etc/systemd/system/`
then `sudo systemctl daemon-reload && sudo systemctl enable --now mycelium-brain`.
After a pull: `sudo systemctl restart mycelium-brain`. Logs: `journalctl -u mycelium-brain -f`.
Change env: edit the unit's `Environment=` lines, daemon-reload, restart. New node version: `nvm alias default <ver>`, then restart (no unit edit).
Check from the laptop: `curl http://192.168.55.1:8787/health`.
