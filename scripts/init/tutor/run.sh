#!/usr/bin/env bash
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
source "$SCRIPT_DIR/../../_lib.sh"
ensure_logs
cd_root
use_local_network
use_python_defaults
export REFLEXLEARN_LOG_FILE="$LOG_DIR/init_tutor.log"
{
  log_header "init_tutor"
  "$(uv_cmd)" run --no-sync python -m reflexlearn.learning.coaching.schema
} 2>&1 | tee -a "$LOG_DIR/init_tutor.log"
