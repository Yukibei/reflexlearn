#!/usr/bin/env bash
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
source "$SCRIPT_DIR/../../../_lib.sh"
ensure_logs
cd_root
use_local_network
use_python_defaults
export REFLEXLEARN_LOG_FILE="$LOG_DIR/catalog_collection.log"
command="${1:-inventory}"
shift || true
case "$command" in
  inventory|collect|import|sites) ;;
  inspect) command="inspect_sources" ;;
  *) echo "用法：run.sh inventory|inspect|collect|import|sites [参数]" >&2; exit 2 ;;
esac
{
  log_header "catalog_$command"
  "$(uv_cmd)" run --no-sync python "scripts/jobs/learning/catalog/$command.py" "$@"
} 2>&1 | tee -a "$LOG_DIR/catalog_collection.log"
