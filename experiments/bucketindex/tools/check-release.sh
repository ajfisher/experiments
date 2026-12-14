#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
export LOG="$tmp/log"
cat > "$tmp/aws" <<'MOCK'
#!/bin/bash
set -eu
echo "$*" >> "$LOG"
case "$1" in
  sts) echo "${ACCOUNT:-123456789012}" ;;
  s3) if [[ "$4" == */index.html ]]; then cp "$3" "$LOG.html"; fi ;;
  cloudfront) ;;
  *) exit 1 ;;
esac
MOCK
cat > "$tmp/curl" <<'MOCK'
#!/bin/bash
echo "$*" >> "$LOG"
python3 -c "import json;print(json.dumps(dict(counts=[0]*${N:-545})))"
MOCK
chmod +x "$tmp/aws" "$tmp/curl"
export EXPERIMENTS_ACCOUNT=123456789012 EXPERIMENTS_DISTRIBUTION=DEMO
export PATH="$tmp:$PATH"
[[ "$(command -v aws)" == "$tmp/aws" && "$(command -v curl)" == "$tmp/curl" ]]
bash tools/publish.sh > /dev/null
[[ ! -e "$LOG" ]]
if ACCOUNT=123 bash tools/publish.sh --publish 2>/dev/null; then exit 1; fi
if N=544 bash tools/publish.sh --publish 2>/dev/null; then exit 1; fi
[[ $(grep -c '^s3 ' "$LOG") == 0 ]]
: > "$LOG"
bash tools/publish.sh --publish
[[ $(grep -c '^s3 cp ' "$LOG") == 5 ]]
grep '^s3 cp ' "$LOG" | tail -1 | grep -q 'bucketindex/index.html'
grep -q 'data-collect="yes" data-host="aws"' "$LOG.html"
tail -1 "$LOG" | grep -q 'cloudfront create-invalidation'
: > "$LOG"
bash tools/publish.sh --pause
[[ $(grep -c '^s3 cp ' "$LOG") == 1 ]]
grep -q 'data-collect="no" data-host="aws"' "$LOG.html"
echo 'Dry run, account mismatch, invalid API response, publish and pause passed offline'
