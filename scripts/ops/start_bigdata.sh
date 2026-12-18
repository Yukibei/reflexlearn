#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SCRIPTS_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
source "$SCRIPTS_ROOT/_lib.sh"

ensure_logs
cd_root

{
  log_header "start_bigdata"
  dev_compose --profile bigdata up -d
  dev_compose --profile bigdata ps
} 2>&1 | tee -a "$LOG_DIR/start_bigdata.log"
