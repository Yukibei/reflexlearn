#!/usr/bin/env bash
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
source "$SCRIPT_DIR/../../_lib.sh"
ensure_logs
cd_root
use_local_network
use_python_defaults
{
  log_header "init_public_catalog"
  "$(uv_cmd)" run --no-sync python -m reflexlearn.learning.library.publishing.schema
} 2>&1 | tee -a "$LOG_DIR/init_public_catalog.log"
