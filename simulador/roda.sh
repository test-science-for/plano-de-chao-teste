#!/bin/bash
# Uso (só no Mac do GitHub): simulador/roda.sh prepara|liga|compila|testa|mostra
set -uo pipefail
AQUI="$(cd "$(dirname "$0")" && pwd)"; RAIZ="$(dirname "$AQUI")"; S=/tmp/giro; NOME=${VARIANTE:-B114}
mkdir -p $S/j /tmp/site
ate() { perl -e 'alarm shift; exec @ARGV' "$@"; }  # tempo máximo de um comando
aparelho() { cat $S/aparelho; }
base() { base64 -b 3000 -i "$1" | sed "s#^#@@B $(basename "$1") #"; }

prepara() {
  local v=HEAD; case $NOME in A113*) v=3babe1a;; A112*) v=97f1db1;; esac
  mkdir -p "/tmp/site/$NOME"; git -C "$RAIZ" archive $v | tar -x -C "/tmp/site/$NOME"
  ( cd "/tmp/site/$NOME" && rm -rf simulador
    sed -i '' "s/name\": \"Plano de Chão\"/name\": \"$NOME\"/" manifest.webmanifest
    sed -i '' "s/web-app-title\" content=\"[^\"]*\"/web-app-title\" content=\"$NOME\"/;s#</head>#  <script src=\"diag.js\" defer></script></head>#" index.html
    case $NOME in *M) sed -i '' 's#<meta name="apple-mobile-web-app-title"#<meta name="apple-mobile-web-app-orientations" content="portrait"><meta name="apple-mobile-web-app-title"#' index.html;; esac
    cp "$AQUI/diag.js" .; grep 'apple-mobile\|diag' index.html )
  nohup python3 "$AQUI/servidor.py" /tmp/site $S/diag.log > $S/servidor.txt 2>&1 &
  sleep 1; curl -s -o /dev/null -w 'servidor %{http_code}\n' "http://localhost:8080/$NOME/"
  sw_vers; xcodebuild -version; ls /Applications | grep -i xcode; xcrun simctl list runtimes; xcrun simctl list devicetypes | grep -i iphone
}
liga() {
  local rt u
  rt=$(xcrun simctl list runtimes -j | python3 -c "
import json,sys
r=[x for x in json.load(sys.stdin)['runtimes'] if x['isAvailable'] and x['platform']=='iOS']
r=[x for x in r if any('iPhone-11'==t['identifier'].split('.')[-1] for t in x.get('supportedDeviceTypes',[]))] or r
r.sort(key=lambda x:[int(n) for n in x['version'].split('.')])
print(r[-1]['identifier'])")
  u=$(xcrun simctl create giro com.apple.CoreSimulator.SimDeviceType.iPhone-11 "$rt") || u=$(xcrun simctl create giro com.apple.CoreSimulator.SimDeviceType.iPhone-16 "$rt")
  echo "$u" > $S/aparelho; echo "sistema $rt aparelho $u"
  time xcrun simctl boot "$u"; time ate 600 xcrun simctl bootstatus "$u" -b | tail -5
  uptime
}
compila() {
  cd "$AQUI"
  time xcodebuild build-for-testing -project Giro.xcodeproj -scheme Giro -destination "id=$(aparelho)" -derivedDataPath /tmp/dd 2>&1 | grep -E "error|BUILD|TEST" | tail -20
}
testa() {
  cd "$AQUI"; local u=$(aparelho) v f
  xcrun simctl io "$u" recordVideo --codec h264 --force $S/video.mov 2> $S/video.txt & v=$!
  for i in $(seq 40); do grep -q "Recording started" $S/video.txt 2>/dev/null && break; sleep .5; done; python3 -c "import time;print(time.time(),'video')" >> $S/passos.log
  ( while :; do for p in $S/*.png; do [ -f "$p" ] && [ ! -f "$S/j/$(basename "$p" .png).jpg" ] && { sleep .3; sips -Z 700 -s format jpeg -s formatOptions 45 "$p" --out "$S/j/$(basename "$p" .png).jpg" >/dev/null 2>&1; base "$S/j/$(basename "$p" .png).jpg"; }; done; sleep 1; done ) & f=$!
  TEST_RUNNER_PASTA=$S TEST_RUNNER_VARIANTE=$NOME ate 780 xcodebuild test-without-building -project Giro.xcodeproj -scheme Giro -destination "id=$u" -derivedDataPath /tmp/dd 2>&1 | grep -E "error|Test Case|passed|failed|TEST|imed out" | tail -40
  kill -INT $v; wait $v; sleep 4; kill $f
}
mostra() {
  echo "::group::Ícones instalados"; for p in ~/Library/Developer/CoreSimulator/Devices/$(aparelho)/data/Library/WebClips/*/Info.plist; do echo "== $p"; plutil -p "$p" | cut -c1-300; done; echo "::endgroup::"
  echo "::group::Passos"; cat $S/passos.log; echo "::endgroup::"
  echo "::group::Medidas"; cat $S/diag.log; echo "::endgroup::"
  ls -la $S
  echo "::group::Telas em texto"; for t in $S/*.txt; do echo "@@TXT $(basename "$t")"; grep -E "label:|identifier:|title:|value:" "$t" | cut -c1-220 | head -250; done; echo "::endgroup::"
  echo "::group::Imagens"
  pip3 install --break-system-packages -q imageio-ffmpeg 2>&1 | tail -1
  FF=$(python3 -c "import imageio_ffmpeg;print(imageio_ffmpeg.get_ffmpeg_exe())" 2>/dev/null)
  if [ -x "$FF" ]; then python3 "$AQUI/folhas.py" "$FF" $S; fi
  for j in $S/j/v-*.jpg; do [ -f "$j" ] && base "$j"; done
  echo "::endgroup::"
}
"$1"
