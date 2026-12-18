#!/usr/bin/env bash
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
source "$SCRIPT_DIR/../../_lib.sh"
ensure_logs
cd_root
use_python_defaults
{
  log_header "check_learning_nodes"
  node frontend/node_modules/typescript/bin/tsc --project frontend/tsconfig.json --noEmit --incremental false
  "$(uv_cmd)" run --no-sync python - <<'PY'
import ast
from pathlib import Path
paths = [
    *Path("src/reflexlearn/learning/nodes").glob("*.py"),
    *Path("src/reflexlearn/learning/goals").glob("*.py"),
    *Path("src/reflexlearn/learning/today").glob("*.py"),
    Path("src/reflexlearn/learning/path_ops.py"),
    Path("src/reflexlearn/learning/space_models.py"),
    Path("src/reflexlearn/api/routes/plan.py"),
]
for path in paths:
    ast.parse(path.read_text(encoding="utf-8-sig"), filename=str(path))
print("learning_nodes_python_syntax=ok")
PY
} 2>&1 | tee -a "$LOG_DIR/check_learning_nodes.log"
