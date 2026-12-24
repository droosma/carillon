#!/bin/sh
# Puts the voices that online.txt names in public/voice, for the build that goes online. Stops when they are named but not there.
#   sh tools/voice/fetch.sh      needs gh. Refuses to write over recordings that are there already.
set -eu
cd "$(dirname "$0")/../.."
TAG=$(sed -e 's/#.*//' tools/voice/online.txt | tr -d '[:space:]')
[ -n "$TAG" ] || { echo 'No voices in this version.'; exit 0; }
[ ! -e public/voice ] || { echo 'public/voice is there already. Nothing fetched.' >&2; exit 1; }
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
gh release download "$TAG" --pattern voices-public.tar --dir "$T"
tar -xf "$T/voices-public.tar" -C public
[ -s public/voice/index.json ] || { echo "The release $TAG has no public/voice/index.json." >&2; exit 1; }
echo "Voices of $TAG: $(ls public/voice | wc -l) files."
