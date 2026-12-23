#!/bin/sh
# Cuts the two fonts down to what the pages use. Run it only when a font is replaced:
#
#   sh scripts/fonts.sh InstrumentSans[wdth,wght].ttf JetBrainsMono[wght].ttf
#
# It takes the two variable fonts, in any format fonttools reads, and needs Python with fonttools and brotli
# (pip install fonttools brotli). The files it writes are committed, so the build itself needs neither.
#
# Instrument Sans keeps its weights and loses its narrow widths, which no page sets. JetBrains Mono is set in
# one weight only, for the ids and the line about the keys, so it becomes that one weight in plain ASCII.
set -eu
out="$(dirname "$0")/../site/fonts"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

fonttools varLib.instancer "$1" wdth=100 -q -o "$tmp/sans.ttf"
pyftsubset "$tmp/sans.ttf" --flavor=woff2 --output-file="$out/instrument-sans.woff2" \
  --unicodes="U+0020-007E,U+00A0-00FF,U+2013,U+2014,U+2018,U+2019,U+201C,U+201D,U+2026" \
  --layout-features="kern,liga,mark,mkmk,ccmp,locl"

fonttools varLib.instancer "$2" wght=450 -q -o "$tmp/mono.ttf"
pyftsubset "$tmp/mono.ttf" --flavor=woff2 --output-file="$out/jetbrains-mono.woff2" \
  --unicodes="U+0020-007E" --layout-features="ccmp,locl,mark"

ls -l "$out"/*.woff2
