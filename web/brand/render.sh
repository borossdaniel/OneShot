#!/bin/sh
# Redraws the share image, the iPhone icon and favicon.ico from web/brand (needs Google Chrome and python3).
set -e
cd "$(dirname "$0")/.."
CHROME="${CHROME:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}"
shot() { "$CHROME" --headless=new --disable-gpu --hide-scrollbars --force-device-scale-factor=1 --default-background-color=00000000 --window-size="$1" --screenshot="$PWD/$2" "file://$PWD/$3" 2>/dev/null; }
shot 1200,630 static/og.png assets-src/og.html
shot 180,180 static/apple-touch-icon.png assets-src/icon.html
shot 32,32 static/favicon-32.png assets-src/favicon.html
# favicon.ico: the 32 px PNG in an ICO container (one image, PNG payload).
python3 - <<'PY'
import struct
png = open('static/favicon-32.png', 'rb').read()
open('static/favicon.ico', 'wb').write(struct.pack('<HHH', 0, 1, 1) + struct.pack('<BBBBHHII', 32, 32, 0, 0, 1, 32, len(png), 22) + png)
PY
rm static/favicon-32.png
echo "Wrote web/static/og.png, apple-touch-icon.png and favicon.ico"
