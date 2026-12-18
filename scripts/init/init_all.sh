#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SCRIPTS_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
source "$SCRIPTS_ROOT/_lib.sh"

ensure_logs
cd_root
use_local_network
use_python_defaults

{
  log_header "init_all"
  case "${1:-}" in
    "") bash "$SCRIPTS_ROOT/init/init_development.sh" ;;
    --graph)
      "$(uv_cmd)" run --no-sync python scripts/init/management/bootstrap.py --check-graph
      "$(uv_cmd)" run --no-sync python scripts/jobs/data/ingest_graph.py
      ;;
    *) echo "用法: bash scripts/init_all.sh [--graph]" >&2; exit 2 ;;
  esac
} 2>&1 | tee -a "$LOG_DIR/init_all.log"
