#!/usr/bin/env bash
set -eu
here=$(dirname "$0")
cp -R "$here/files/." .
# Kept outside files/ because this repository ignores .sdd/.
mkdir .sdd
cp -R "$here/runs" .sdd/runs
printf '*\n' > .sdd/.gitignore
git init -q -b main
git add -A
git -c user.name=eval -c user.email=eval@example.com commit -qm "Initial state"
