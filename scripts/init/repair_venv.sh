#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
source "$SCRIPT_DIR/../_lib.sh"

ensure_logs
cd_root

{
  log_header "repair_venv"
  "$(uv_cmd)" venv --allow-existing --python 3.12 --no-python-downloads .venv
} 2>&1 | tee -a "$LOG_DIR/repair_venv.log"
