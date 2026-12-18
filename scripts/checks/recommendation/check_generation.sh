#!/usr/bin/env bash
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
source "$SCRIPT_DIR/../../_lib.sh"
ensure_logs
cd_root
use_local_network
use_python_defaults
export FRONTEND_PORT="$(env_port FRONTEND_PORT 23002)"
export REFLEXLEARN_LOG_FILE="$LOG_DIR/check_generation.log"
{
  log_header "check_generation"
  "$(uv_cmd)" run --no-sync python -u scripts/checks/recommendation/generation.py "$@"
} 2>&1 | tee -a "$LOG_DIR/check_generation.log"
