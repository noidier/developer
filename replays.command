#!/bin/bash
set -e
cd "$(dirname "$0")"
export PATH="$HOME/.nvm/versions/node/v24.18.0/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"
export FP_VIEW=4328 FP_DATA="$PWD/../.data/first-principles-replays/observer"
url=http://127.0.0.1:4328
if curl -fs "$url/replays" >/dev/null; then open "$url/archive"; exit; fi
node viewer.js &
viewer=$!
trap 'kill "$viewer" 2>/dev/null || true' EXIT
for attempt in {1..50}; do
 if curl -fs "$url/replays" >/dev/null; then open "$url/archive"; wait "$viewer"; exit; fi
 sleep .15
done
echo "Replay library unavailable"
exit 1
