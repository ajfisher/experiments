#!/bin/bash
# Run explicitly after the infrastructure has rolled out and the clip is cleared.
set -euo pipefail
cd "$(dirname "$0")/.."
mode=${1:---dry-run}
case "$mode" in
  --dry-run|--publish|--pause) ;;
  *) echo "Usage: bash tools/publish.sh [--dry-run|--publish|--pause]" >&2; exit 2 ;;
esac
export AWS_REGION=ap-southeast-2 AWS_PAGER=""
distribution=${EXPERIMENTS_DISTRIBUTION:-DISTRIBUTION_ID}
if [[ "$mode" != --dry-run ]]; then
  : "${EXPERIMENTS_DISTRIBUTION:?Set the CloudFront distribution ID}"
  : "${EXPERIMENTS_ACCOUNT:?Set the expected AWS account number}"
fi
destination=s3://experiments.ajf.io/bucketindex
endpoint=https://experiments.ajf.io/bucketindex/api/results
run() {
  if [[ "$mode" == --dry-run ]]; then
    printf '%q ' "$@"
    printf '\n'
  else
    "$@"
  fi
}
if [[ "$mode" != --dry-run ]]; then
  [[ "$(aws sts get-caller-identity --query Account --output text)" == "$EXPERIMENTS_ACCOUNT" ]] || { echo 'Wrong AWS account' >&2; exit 1; }
fi
page=aws-dist/index.html
grep -q 'data-collect="yes" data-host="aws"' "$page"
if [[ "$mode" == --pause ]]; then
  # Replace just the HTML, retaining the same external fonts under the site CSP.
  tmp=$(mktemp)
  trap 'rm -f "$tmp"' EXIT
  sed 's/data-collect="yes" data-host="aws"/data-collect="no" data-host="aws"/' "$page" > "$tmp"
  page=$tmp
else
  if [[ "$mode" == --publish ]]; then
    aws cloudfront wait distribution-deployed --id "$distribution"
    curl -fsS --max-time 12 "$endpoint" | python3 -c '
import json, sys
counts = json.load(sys.stdin)["counts"]
if not isinstance(counts,list) or len(counts)!=545 or any(type(n) is not int or n<0 for n in counts):
    sys.exit("Unexpected response from study API")
print("API verified. Responses so far", sum(counts))'
  else
    echo "Publishing will wait for CloudFront and validate GET $endpoint before uploading."
  fi
  for asset in demo.mp4 preview.png plex-mono-500.woff2 schibsted-grotesk-latin-wght-normal.woff2; do
    [[ -s "aws-dist/$asset" ]] || { echo "Missing $asset" >&2; exit 1; }
    case "$asset" in
      *.mp4) mime=video/mp4 ;;
      *.png) mime=image/png ;;
      *.woff2) mime=font/woff2 ;;
    esac
    run aws s3 cp "aws-dist/$asset" "$destination/$asset" --content-type "$mime"
  done
fi
run aws s3 cp "$page" "$destination/index.html" --content-type 'text/html; charset=utf-8' --cache-control 'no-cache'
run aws cloudfront create-invalidation --distribution-id "$distribution" --paths /bucketindex '/bucketindex/*'
