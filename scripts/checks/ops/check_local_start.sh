#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
source "$SCRIPT_DIR/../../_lib.sh"

ensure_logs
cd_root
use_local_network

API_PORT="$(env_port API_PORT 28000)"
FRONTEND_PORT="$(env_port FRONTEND_PORT 23002)"

{
  log_header "check_local_start"
  health="$(curl --noproxy '*' --fail --silent --show-error --max-time 20 "http://127.0.0.1:$API_PORT/api/health")"
  [[ "$health" == *'"service":"reflexlearn-api"'* ]]
  printf 'api_health=%s\n' "$health"
  proxy_health="$(curl --noproxy '*' --fail --silent --show-error --max-time 60 "http://127.0.0.1:$FRONTEND_PORT/api/health")"
  [[ "$proxy_health" == *'"service":"reflexlearn-api"'* ]]
  echo "frontend_api_proxy=ok"
  curl --noproxy '*' --fail --silent --show-error --max-time 60 --output /dev/null "http://127.0.0.1:$FRONTEND_PORT/today"
  echo "frontend_page=ok"
  dev_compose --profile core ps
  core_status="$(dev_compose --profile core ps --format '{{.Service}} {{.Health}}')"
  for service in postgres redis qdrant; do
    if ! grep -qx "$service healthy" <<< "$core_status"; then
      echo "core_service_not_healthy=$service" >&2
      exit 1
    fi
  done
  echo "core_services=healthy"
} 2>&1 | tee -a "$LOG_DIR/check_local_start.log"
