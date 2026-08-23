#!/usr/bin/env bash
set -e

cd "$(git rev-parse --show-toplevel)"

python3 orchestrator/reconstruct_state.py
python3 orchestrator/validate_lifecycle.py
