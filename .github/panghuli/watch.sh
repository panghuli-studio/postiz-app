#!/usr/bin/env bash
set -euo pipefail
upstream=gitroomhq/postiz-app
git fetch --quiet --no-tags "https://github.com/$upstream.git" \
  refs/heads/main:refs/remotes/upstream/main 'refs/tags/v*:refs/tags/source/v*'
git fetch --quiet origin refs/heads/main:refs/remotes/origin/main
git merge-base --is-ancestor origin/main upstream/main
git push origin refs/remotes/upstream/main:refs/heads/main
specs=()
while read -r tag; do
  [[ $tag =~ ^v[0-9]+\.[0-9]+\.[0-9]+$ ]] || continue
  git show-ref --verify --quiet "refs/tags/$tag" || specs+=("refs/tags/source/$tag:refs/tags/$tag")
done < <(git for-each-ref --format='%(refname:strip=3)' refs/tags/source/)
if ((${#specs[@]})); then git push origin "${specs[@]}"; fi
head=$(git rev-parse upstream/main)
base=$(git merge-base HEAD upstream/main)
count=$(git rev-list --count HEAD..upstream/main)
if ((count == 0)); then exit 0; fi
latest=$(gh api "repos/$upstream/releases/latest" --jq .tag_name)
ours=$(git describe --tags --abbrev=0 --match 'v[0-9]*' --exclude '*-panghuli.*' HEAD)
gh label create upstream-update --color 0E8A16 --force
number=$(gh issue list --label upstream-update --state open --json number --jq '.[0].number // empty')
{
  echo "Base: $ours. Latest upstream release: $latest. Upstream main: $head ($count new commits)."
  echo "https://github.com/$upstream/compare/$base...$head"
  echo
  echo '### Trial merge'
  if git merge-tree --write-tree --name-only HEAD upstream/main > merge-report; then
    echo 'No conflicts.'
  else
    sed -n '2,/^$/p' merge-report
  fi
  echo '### Files changed on both sides'
  comm -12 <(git diff --name-only "$base" HEAD | sort) <(git diff --name-only "$base" upstream/main | sort)
  echo '### New upstream workflows to disable before merging'
  git diff --diff-filter=A --name-only "$base" upstream/main -- .github/workflows
  echo '### Fork patches'
  git log --no-merges --format='- %h %s' upstream/main..HEAD
  echo 'Review PATCHES.md and merge the release tag through a dev PR using a merge commit.'
} > report.md
title="Upstream update: $latest ($count commits)"
if [[ -n $number ]]; then
  gh issue edit "$number" --title "$title" --body-file report.md
else
  gh issue create --label upstream-update --title "$title" --body-file report.md
fi
