#!/usr/bin/env bash
set -euo pipefail
image=${1:?image}
version=${2:?version}
docker build -f Dockerfile.dev -t "$image" \
  --label "org.opencontainers.image.source=$GITHUB_SERVER_URL/$GITHUB_REPOSITORY" \
  --label "org.opencontainers.image.revision=$(git rev-parse HEAD)" \
  --build-arg "NEXT_PUBLIC_VERSION=$version" .
docker run --rm "$image" sh -ec '
  nginx -t
  test -s apps/frontend/.next/BUILD_ID
  for app in backend orchestrator; do
    node --check "apps/$app/dist/apps/$app/src/main.js"
  done'
