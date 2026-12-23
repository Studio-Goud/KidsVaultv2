#!/usr/bin/env bash
# Start the app in a simulator, on an iPad and on an iPhone, and see that it is still there.
#
# Everything else in this project is checked in a browser, which knows nothing of the app around the
# page. Apple rejected version 1.0 (114) on 2026-12-23 because that app crashed on launch, and every
# check here had been green. So the iOS build (.github/workflows/ios.yml) runs this before it signs
# or uploads anything, and a build that does not start goes nowhere.
#
#   scripts/ios-launch.sh path/to/App.app com.example.app out-dir
set -euo pipefail
app=$1; bundle=$2; out=$3; wait=${LAUNCH_WAIT:-25}
mkdir -p "$out"

# the newest iOS there is, and on it the first device whose name starts with the one asked for
pick() {
  xcrun simctl list devices available --json | node -e '
    const all = JSON.parse(require("fs").readFileSync(0, "utf8")).devices, want = process.argv[1];
    const v = k => (/iOS-(\d+)-(\d+)/.exec(k) ?? [0, 0, 0]).slice(1).map(Number);
    const runtimes = Object.keys(all).filter(k => /iOS-\d/.test(k)).sort((a, b) => v(b)[0] - v(a)[0] || v(b)[1] - v(a)[1]);
    for (const r of runtimes) { const d = all[r].find(x => x.name.startsWith(want)); if (d) { console.log(`${d.udid}|${d.name}|${v(r).join(".")}`); process.exit(0); } }
    process.exit(1);' "$1"
}

failed=0
for want in "iPad Air" "iPhone"; do
  found=$(pick "$want") || { echo "::error::No $want simulator on this machine, so the app was not started."; exit 1; }
  IFS='|' read -r udid name version <<< "$found"
  echo "== $name, iOS $version"
  # An older iOS would let an app through that iOS 27 stops, and then this proves nothing.
  if [ "${version%%.*}" -lt 27 ]; then echo "::error::The newest $want simulator runs iOS $version; this check needs 27."; exit 1; fi
  xcrun simctl bootstatus "$udid" -b
  xcrun simctl install "$udid" "$app"
  pid=$(xcrun simctl launch "$udid" "$bundle" | awk '{print $NF}') || pid=''
  sleep "$wait"
  shot="$out/$(echo "$name" | tr -c 'A-Za-z0-9\n' '-').png"
  xcrun simctl io "$udid" screenshot "$shot"
  if [[ "$pid" =~ ^[0-9]+$ ]] && kill -0 "$pid" 2>/dev/null; then
    echo "still running after $wait seconds"
  else
    echo "::error::The app crashed on launch on $name, iOS $version."
    failed=1
    find "$HOME/Library/Logs/DiagnosticReports" -name 'App-*.ips' -mmin -5 -exec cp {} "$out/" \; -exec head -c 6000 {} \; 2>/dev/null || true
  fi
  xcrun simctl shutdown "$udid" || true
done
exit $failed
