#!/usr/bin/env bash
set -euo pipefail
source "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/_lib.sh"
ensure_logs
cd_root
use_python_defaults
umask 077
{
  log_header setup
  "$(uv_cmd)" sync --locked --extra data --extra graph --extra dev
  (cd frontend && npm ci)
  "$(uv_cmd)" run --no-sync python scripts/init/local_env.py
  "$(uv_cmd)" run --no-sync python scripts/init/management/bootstrap.py --check
  bash scripts/start_core.sh
  bash scripts/init_all.sh
} 2>&1 | tee -a "$LOG_DIR/setup.log"
