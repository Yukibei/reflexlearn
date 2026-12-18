#!/usr/bin/env bash
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
source "$SCRIPT_DIR/../../_lib.sh"
ensure_logs
cd_root
use_local_network
use_python_defaults
export REFLEXLEARN_LOG_FILE="$LOG_DIR/catalog_index.log"
{
  log_header "index_public_catalog"
  "$(uv_cmd)" run --no-sync python scripts/jobs/learning/index_catalog.py
} 2>&1 | tee -a "$LOG_DIR/catalog_index.log"
