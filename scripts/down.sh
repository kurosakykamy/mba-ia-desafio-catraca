#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."

docker compose -f compose.yml down -v --remove-orphans
