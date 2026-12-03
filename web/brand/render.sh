#!/bin/sh
# Redraws the share image and the iPhone icon from web/brand/mark.svg (needs Google Chrome).
set -e
cd "$(dirname "$0")/.."
CHROME="${CHROME:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}"
"$CHROME" --headless=new --disable-gpu --hide-scrollbars --window-size=1200,630 --screenshot="$PWD/static/og.png" "file://$PWD/assets-src/og.html"
"$CHROME" --headless=new --disable-gpu --hide-scrollbars --window-size=180,180 --screenshot="$PWD/static/apple-touch-icon.png" "file://$PWD/assets-src/icon.html"
echo "Wrote web/static/og.png and web/static/apple-touch-icon.png"
