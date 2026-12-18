#!/bin/bash
cd "$(dirname "$0")"
export FP_PROVIDER=openrouter
exec ./play.command
