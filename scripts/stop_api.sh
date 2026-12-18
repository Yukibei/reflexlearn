#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
source "$SCRIPT_DIR/_lib.sh"

ensure_logs
cd_root
API_PORT="${1:-${API_PORT:-$(env_port API_PORT 28000)}}"

{
  log_header "stop_api :$API_PORT"
  if command -v powershell.exe >/dev/null 2>&1; then
    powershell.exe -NoProfile -File "$(native_path "$SCRIPT_DIR/ops/stop_api_process.ps1")" -ApiPort "$API_PORT"
  else
    echo "stop_api.sh requires powershell.exe on Windows."
    exit 1
  fi
} 2>&1 | tee -a "$LOG_DIR/stop_api.log"
