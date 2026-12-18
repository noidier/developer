#!/bin/bash
set -e
cd "$(dirname "$0")"
export FP_DEV=1 FP_DATA="$PWD/../.data/first-principles-dev" FP_VIEW=4327 FP_PROVIDER=openrouter FP_PORT=11490
exec ./play.command
