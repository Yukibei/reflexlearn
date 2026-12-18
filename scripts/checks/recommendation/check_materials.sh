#!/usr/bin/env bash
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
source "$SCRIPT_DIR/../../_lib.sh"
ensure_logs
cd_root
use_local_network
use_python_defaults
export REFLEXLEARN_LOG_FILE="$LOG_DIR/check_materials.log"
{
  log_header "check_materials"
  "$(uv_cmd)" run --no-sync pytest -q tests/unit/learning/videos tests/unit/learning/recommendation tests/unit/learning/test_bilibili_search.py tests/unit/learning/test_resource_discovery.py
} 2>&1 | tee -a "$LOG_DIR/check_materials.log"
