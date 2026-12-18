#!/bin/bash
set -e
cd "$(dirname "$0")"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
if [ -d "$HOME/.nvm/versions/node/v24.18.0/bin" ]; then
 export PATH="$HOME/.nvm/versions/node/v24.18.0/bin:$PATH"
fi
export OLLAMA_HOST="127.0.0.1:${FP_PORT:-11489}" OLLAMA_NO_CLOUD=1
export FP_VIEW="${FP_VIEW:-4326}"
mkdir -p ../.data/first-principles
cleanup() {
 if [ -n "$viewer" ]; then kill "$viewer" 2>/dev/null || true; fi
 if [ -n "$model" ]; then kill "$model" 2>/dev/null || true; fi
}
trap cleanup EXIT
if [ "$FP_PROVIDER" = openrouter ]; then
 ./node_modules/.bin/pi auth check --provider openrouter --no-refresh || { echo "Sign in with login.command first."; exit 1; }
 echo "Pi / OpenRouter · requests use credits and send game context to providers."
else
if ! curl -fs "http://$OLLAMA_HOST/api/tags" >/dev/null; then
 ollama serve > ../.data/first-principles/ollama.log 2>&1 &
 model=$!
 for attempt in {1..40}; do
  if curl -fs "http://$OLLAMA_HOST/api/tags" >/dev/null; then break; fi
  sleep .25
 done
fi
ollama show "${FP_MODEL:-qwen2.5:7b}" >/dev/null
IFS=',' read -ra voters <<< "${FP_VOTERS:-qwen2.5:1.5b,llama3.2:1b}"
for voter in "${voters[@]}"; do
 if ! ollama show "$voter" >/dev/null 2>&1; then
  echo "Missing voter $voter. Queries will escalate to ${FP_MODEL:-qwen2.5:7b}."
 fi
done
fi
url="http://127.0.0.1:$FP_VIEW"
if ! curl -fs "$url/state" >/dev/null; then
 node viewer.js &
 viewer=$!
 for attempt in {1..40}; do
  if curl -fs "$url/state" >/dev/null; then break; fi
  sleep .15
 done
fi
if ! curl -fs "$url/state" >/dev/null; then
 echo "Unable to start the observer at $url. Check the error above." >&2
 exit 1
fi
echo "Keep this Terminal window open to play. Observer at $url"
if [ -t 0 ] && [ -z "$FP_NO_OPEN" ]; then
 open "$url" || echo "Open $url in your browser."
fi
node chat.js
