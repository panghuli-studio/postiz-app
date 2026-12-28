#!/usr/bin/env bash
set -euo pipefail
base=$(git describe --tags --abbrev=0 --match 'v[0-9]*' --exclude '*-panghuli.*' HEAD)
[[ $base =~ ^v[0-9]+\.[0-9]+\.[0-9]+$ ]]
last=$(git tag -l "$base-panghuli.*" | sed -nE 's/^.*-panghuli\.([0-9]+)$/\1/p' | sort -n | tail -1)
echo "tag=$base-panghuli.$(( ${last:-0} + 1 ))"
echo "sha=$(git rev-parse HEAD)"
