#!/usr/bin/env bash
set -Eexuo pipefail

# Identifies the benchmarks provided in the artifacts and outputs them.
#
# Usage: ci-download-canbench-artifacts.sh <directory the artifacts were downloaded to>
#
# The artifacts were built by a pull request's run, so nothing in them is trusted: they are read as
# data from a directory outside the checkout and nothing in them is ever executed. HEAD_SHA is the
# commit that run was for.

ARTIFACTS_DIR="${1:?The directory the artifacts were downloaded to is required}"

nothing_to_post() {
  echo "matrix={\"benchmark\": []}" >> "$GITHUB_OUTPUT"
  echo "pr_number=" >> "$GITHUB_OUTPUT"
  exit 0
}

# No result artifacts means the benchmarks job was skipped (a frontend-only PR), so there is
# nothing to post. Leave pr_number empty; the post-comment job checks it and skips. Results
# without a PR number are a broken upload, and fall through to fail on the missing file below.
if [ ! -d "$ARTIFACTS_DIR" ] || ! compgen -G "$ARTIFACTS_DIR/canbench_result_*" > /dev/null; then
  echo "No benchmark result artifacts found, nothing to post"
  nothing_to_post
fi

cd "$ARTIFACTS_DIR"

# One JSON object per result artifact, with "title" and "result" keys
benchmarks=$(
  for file in canbench_result_*; do
    if [ -f "$file/$file" ]; then
      jq -n --arg title "$file" --rawfile result "$file/$file" '{title: $title, result: ($result | rtrimstr("\n"))}'
    fi
  done | jq -sc .
)

if [ ! -f ./pr_number/pr_number ]; then
  echo "Benchmark results were uploaded but the pr_number artifact is missing" >&2
  exit 1
fi

pr_number=$(tr -d '[:space:]' < ./pr_number/pr_number)
if ! [[ "$pr_number" =~ ^[0-9]+$ ]]; then
  echo "The pr_number artifact is not a number" >&2
  exit 1
fi

# The results are only posted to the PR they were built from. A PR which has moved on since the run
# gets its results from the newer run instead.
pr_head_sha=$(gh api "repos/$GITHUB_REPOSITORY/pulls/$pr_number" --jq .head.sha)
if [ "$pr_head_sha" != "$HEAD_SHA" ]; then
  echo "PR $pr_number is not at the commit these results were built from, nothing to post"
  nothing_to_post
fi

# Output the benchmarks and PR number to be used by the next job.
echo "matrix={\"benchmark\": $benchmarks}" >> "$GITHUB_OUTPUT"
echo "pr_number=$pr_number" >> "$GITHUB_OUTPUT"
