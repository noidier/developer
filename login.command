#!/bin/bash
set -e
cd "$(dirname "$0")"
export PATH="$HOME/.nvm/versions/node/v24.18.0/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"
echo "First Principles · Pi OpenRouter login"
echo "Paste the key only into Pi's prompt below. Pi will save it in your own agent profile."
exec ./node_modules/.bin/pi auth login openrouter --api-key
