#!/bin/sh
# Rebuild throwaway fixture repos outside the lil-slim tree. Prints the root.
set -e
HERE=$(cd "$(dirname "$0")" && pwd)
ROOT="${EVAL_FIXTURE_ROOT:-${TMPDIR:-/tmp}/lil-eval}"
rm -rf "$ROOT"
for a in magistrate tracker trialmaster; do
  d="$ROOT/$a"; mkdir -p "$d"
  git -C "$d" init -q
  git -C "$d" config user.email eval@example.com
  git -C "$d" config user.name eval
  git -C "$d" config commit.gpgsign false
  cp -R "$HERE/fixtures/$a/base/." "$d/"
  git -C "$d" add -A && git -C "$d" commit -q -m base
  cp -R "$HERE/fixtures/$a/change/." "$d/"
  git -C "$d" add -A && git -C "$d" commit -q -m change
done
echo "$ROOT"
