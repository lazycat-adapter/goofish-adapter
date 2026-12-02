#!/bin/sh
set -eu
cd /app
python /lzcapp/pkg/content/runtime/setup.py
exec python -m src.app
