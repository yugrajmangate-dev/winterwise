#!/usr/bin/env bash
# Build the web app against the deployed API and upload it to Amplify Hosting (manual deploy, no Git connection).
# Usage: scripts/deploy-web.sh <amplify-app-id>
set -euo pipefail
APP_ID="${1:?amplify app id}"
API_URL=$(aws cloudformation describe-stacks --stack-name winterwise --query "Stacks[0].Outputs[?OutputKey=='ApiUrl'].OutputValue" --output text)
cd "$(dirname "$0")/../frontend"
VITE_API_URL="$API_URL" npx vite build
ZIP=$(mktemp -d)/web.zip
(cd dist && zip -qr "$ZIP" .)
read -r JOB URL < <(aws amplify create-deployment --app-id "$APP_ID" --branch-name main --query '[jobId,zipUploadUrl]' --output text)
curl -sf -T "$ZIP" "$URL"
aws amplify start-deployment --app-id "$APP_ID" --branch-name main --job-id "$JOB" >/dev/null
for _ in $(seq 1 30); do
  S=$(aws amplify get-job --app-id "$APP_ID" --branch-name main --job-id "$JOB" --query job.summary.status --output text)
  [[ "$S" == SUCCEED || "$S" == FAILED ]] && break
  sleep 3
done
echo "Deploy $JOB: $S -> https://main.$(aws amplify get-app --app-id "$APP_ID" --query app.defaultDomain --output text)"
