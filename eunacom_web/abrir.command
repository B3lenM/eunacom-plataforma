#!/bin/bash
cd "$(dirname "$0")/.."
PORT=8099
if ! curl -s -o /dev/null "http://localhost:$PORT/eunacom_web/index.html"; then
  python3 -m http.server $PORT > /dev/null 2>&1 &
  sleep 1
fi
open -a "Google Chrome" "http://localhost:$PORT/eunacom_web/index.html"
