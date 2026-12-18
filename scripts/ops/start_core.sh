#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SCRIPTS_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
source "$SCRIPTS_ROOT/_lib.sh"

ensure_logs
cd_root

{
  log_header "start_core"
  dev_compose --profile core up -d --wait --wait-timeout 120
  dev_compose --profile core ps
} 2>&1 | tee -a "$LOG_DIR/start_core.log"
