#!/bin/sh
# Builds dist/SimRemote.exe on any system with Go installed.
set -e
cd "$(dirname "$0")"
go run github.com/tc-hib/go-winres@v0.3.3 make --arch amd64 --in winres/winres.json
CGO_ENABLED=0 GOOS=windows GOARCH=amd64 go build -trimpath -ldflags "-s -w" -o dist/SimRemote.exe .
