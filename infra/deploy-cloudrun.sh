#!/usr/bin/env bash
set -euo pipefail

: "${PROJECT_ID:?PROJECT_ID environment variable is required}"
REGION="${REGION:-us-east1}"
SERVICE_NAME="${SERVICE_NAME:-starbeingsonline}"

gcloud run deploy "${SERVICE_NAME}" \
  --source=. \
  --region="${REGION}" \
  --project="${PROJECT_ID}" \
  --port=8080 \
  --min-instances=0 \
  --max-instances=1 \
  --concurrency=1000 \
  --timeout=3600 \
  --cpu-throttling \
  --session-affinity \
  --allow-unauthenticated \
  --quiet
