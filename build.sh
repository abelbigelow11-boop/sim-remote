#!/bin/sh
# Builds dist/SimRemote.exe on any system with Go installed.
set -e
cd "$(dirname "$0")"
go run github.com/tc-hib/go-winres@v0.3.3 make --arch amd64 --in winres/winres.json
CGO_ENABLED=0 GOOS=windows GOARCH=amd64 go build -trimpath -ldflags "-s -w" -o dist/SimRemote.exe .

# The same app in a zip, with a shortcut to the web site and instructions.
if command -v zip >/dev/null; then
  tmp=$(mktemp -d); mkdir "$tmp/Sim Remote"
  cp dist/SimRemote.exe package/* web/licenses.txt "$tmp/Sim Remote/"
  rm -f dist/SimRemote.zip; out=$PWD/dist/SimRemote.zip
  (cd "$tmp" && zip -qrX "$out" "Sim Remote"); rm -r "$tmp"
fi
