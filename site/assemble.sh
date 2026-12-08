#!/bin/sh
set -eu
out="${1:?usage: assemble.sh <output dir>}"
rm -rf "$out"
mkdir -p "$out"
cp -R site/. "$out"
rm "$out/assemble.sh"
cp app/themes.mjs app/fonts.css "$out"
cp -R app/fonts "$out/fonts"
