#!/bin/bash
# Stops when the app has lost something of App.entitlements: tools/iosEntitlements.sh <App.app> [aps-environment]
set -euo pipefail
has=$(mktemp)
codesign -d --entitlements - --xml "$1" > "$has" 2>/dev/null
python3 - "$has" "$(dirname "$0")/../ios/App/App/App.entitlements" "${2:-}" <<'PY'
import plistlib, sys
has, wanted = (plistlib.load(open(f, 'rb')) for f in sys.argv[1:3])
if sys.argv[3]:
    wanted['aps-environment'] = sys.argv[3]
lost = [k for k, v in wanted.items() if has.get(k) != v]
if lost:
    sys.exit(f'the app lost these entitlements: {", ".join(lost)}')
print('entitlements:', ', '.join(wanted))
PY
