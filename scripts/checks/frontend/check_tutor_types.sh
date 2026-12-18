#!/usr/bin/env bash
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
source "$SCRIPT_DIR/../../_lib.sh"
ensure_logs
cd_root
use_python_defaults
{
  log_header "check_tutor_types"
  node frontend/node_modules/typescript/bin/tsc --project frontend/tsconfig.json --noEmit --incremental false
  "$(uv_cmd)" run --no-sync python - <<'PY'
import ast
from pathlib import Path

paths = [
    *Path("src/reflexlearn/learning/coaching").glob("*.py"),
    Path("src/reflexlearn/api/routes/tutor.py"),
    Path("scripts/init/init_db.py"),
]
for path in paths:
    ast.parse(path.read_text(encoding="utf-8-sig"), filename=str(path))
print("tutor_python_syntax=ok")
PY
} 2>&1 | tee -a "$LOG_DIR/check_tutor_types.log"
