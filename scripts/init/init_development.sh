#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
source "$SCRIPT_DIR/../_lib.sh"

ensure_logs
cd_root
use_local_network
use_python_defaults

{
  log_header "init_development"
  "$(uv_cmd)" run --no-sync python scripts/init/management/bootstrap.py --check
  "$(uv_cmd)" run --no-sync python scripts/init/init_db.py
  "$(uv_cmd)" run --no-sync python scripts/init/init_qdrant.py
  "$(uv_cmd)" run --no-sync python scripts/init/management/bootstrap.py
} 2>&1 | tee -a "$LOG_DIR/init_development.log"
