#!/usr/bin/env bash
# 依照目前程式碼用到的字，重新產生 fonts/ 內的子集字型。改了遊戲文字後執行。
# 需要: pip install fonttools brotli
set -euo pipefail
cd "$(dirname "$0")"
tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
src=https://raw.githubusercontent.com/google/fonts/main/ofl
curl -fsSL "$src/notosanstc/NotoSansTC%5Bwght%5D.ttf" -o "$tmp/noto.ttf"
curl -fsSL "$src/delagothicone/DelaGothicOne-Regular.ttf" -o "$tmp/dela.ttf"
cat index.html js/*.js > "$tmp/text.txt"
pyftsubset "$tmp/noto.ttf" --text-file="$tmp/text.txt" --flavor=woff2 --output-file=fonts/noto-game.woff2
pyftsubset "$tmp/dela.ttf" --text="街頭巴王0123456789,. " --flavor=woff2 --output-file=fonts/dela-game.woff2
