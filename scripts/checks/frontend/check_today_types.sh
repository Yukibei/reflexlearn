#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
source "$SCRIPT_DIR/../../_lib.sh"
ensure_logs
cd_root
use_python_defaults

{
  log_header "check_today_types"
  node frontend/node_modules/typescript/bin/tsc --project frontend/tsconfig.json --noEmit --incremental false
  "$(uv_cmd)" run --no-sync python - <<'PY'
import ast
from pathlib import Path

files = [
    *Path("src/reflexlearn/learning/today").glob("*.py"),
    Path("src/reflexlearn/api/routes/today.py"),
    Path("scripts/init/init_db.py"),
    Path("src/reflexlearn/orchestration/nodes/core/profile.py"),
]
for file in files:
    ast.parse(file.read_text(encoding="utf-8-sig"), filename=str(file))
print("today_python_syntax=ok")
PY
} 2>&1 | tee -a "$LOG_DIR/check_today_types.log"
