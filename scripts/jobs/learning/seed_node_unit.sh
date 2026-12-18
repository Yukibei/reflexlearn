#!/usr/bin/env bash
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
source "$SCRIPT_DIR/../../_lib.sh"
ensure_logs
cd_root
use_local_network
use_python_defaults
{
  log_header "seed_node_unit"
  "$(uv_cmd)" run --no-sync python scripts/jobs/learning/seed_node_unit.py
} 2>&1 | tee -a "$LOG_DIR/seed_node_unit.log"
