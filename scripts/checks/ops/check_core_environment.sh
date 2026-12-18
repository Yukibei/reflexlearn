#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
source "$SCRIPT_DIR/../../_lib.sh"

ensure_logs
cd_root

{
  log_header "check_core_environment"
  "$(docker_cmd)" context show
  "$(docker_cmd)" info --format 'server={{.ServerVersion}} http_proxy={{if .HTTPProxy}}enabled{{else}}disabled{{end}} https_proxy={{if .HTTPSProxy}}enabled{{else}}disabled{{end}}'
  "$(docker_cmd)" image ls --format '{{.Repository}}:{{.Tag}} {{.Size}}'
  dev_compose --profile core ps --all
} 2>&1 | tee -a "$LOG_DIR/check_core_environment.log"
