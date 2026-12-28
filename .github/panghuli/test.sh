#!/usr/bin/env bash
set -euo pipefail
for script in .github/panghuli/*.sh; do bash -n "$script"; done
test -s .github/panghuli/PATCHES.md
test -s Dockerfile.dev
if test -f tests/external-providers.test.cjs; then
  TS_NODE_PROJECT=apps/backend/tsconfig.json node -r ts-node/register/transpile-only -r tsconfig-paths/register --test tests/external-providers.test.cjs
fi
