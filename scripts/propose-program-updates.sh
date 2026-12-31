#!/usr/bin/env bash
# Saves the proposed town files on the program-updates branch and keeps one open issue with the
# report. Runs only in the "Check Simcoe programs" workflow. It never changes main.
set -euo pipefail
proposal=$1
title="Simcoe program updates to review"
issue=$(gh issue list --state open --author "app/github-actions" --search "in:title \"$title\"" --json number,title --jq "[.[] | select(.title == \"$title\")][0].number // empty")

if [ "$NEWS" != yes ]; then
  if [ -n "$issue" ]; then gh issue close "$issue" --comment "The latest check found nothing left to update."; fi
  exit 0
fi

git config user.name "github-actions[bot]"
git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
git checkout -B program-updates
cp "$proposal/simcoe-programs.json" "$proposal/bwg-active-programs.json" data/
git add data/simcoe-programs.json data/bwg-active-programs.json
git commit --quiet -m "data: update Simcoe programs from the towns' booking sites"
git push --force origin program-updates

if [ -n "$issue" ]; then
  gh issue edit "$issue" --body-file "$proposal/report.md"
else
  gh issue create --title "$title" --body-file "$proposal/report.md"
fi
