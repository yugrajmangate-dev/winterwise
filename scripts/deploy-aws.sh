#!/usr/bin/env bash
# Test, build and deploy the backend. Secrets (GEMINI_API_KEY) are read from .env and passed
# as NoEcho stack parameters, so a deploy never drops them and they never live in a config file.
set -euo pipefail
cd "$(dirname "$0")/.."
npm test
npm run build:aws
KEY=$(grep -m1 '^GEMINI_API_KEY=' .env 2>/dev/null | cut -d= -f2- || true)
OVR=$(python3 -c "import tomllib;print(tomllib.load(open('samconfig.local.toml','rb'))['default']['deploy']['parameters']['parameter_overrides'])")
SAM_CLI_TELEMETRY=0 sam deploy --config-file samconfig.local.toml --no-confirm-changeset \
  --parameter-overrides "$OVR GeminiApiKey=$KEY" 2>&1 | { if [ -n "$KEY" ]; then sed "s/$KEY/***/g"; else cat; fi; }
