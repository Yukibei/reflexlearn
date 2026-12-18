#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SCRIPTS_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
source "$SCRIPTS_ROOT/_lib.sh"

ensure_logs
cd_root
use_local_network
use_python_defaults
API_PORT="${1:-${API_PORT:-$(env_port API_PORT 28000)}}"

{
  log_header "check_mistake_flywheel"
  "$(uv_cmd)" run --no-sync python scripts/jobs/learning/check_mistake_workflow.py "$API_PORT"
} 2>&1 | tee -a "$LOG_DIR/check_mistake_flywheel.log"
