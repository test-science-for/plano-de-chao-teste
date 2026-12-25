#!/bin/bash
# Uso (só no Mac do GitHub): simulador/roda.sh
set -uo pipefail
AQUI="$(cd "$(dirname "$0")" && pwd)"; RAIZ="$(dirname "$AQUI")"; S=/tmp/giro
rm -rf $S /tmp/site; mkdir -p $S /tmp/site
monta() { # nome, versão do git
  mkdir -p "/tmp/site/$1"; git -C "$RAIZ" archive "$2" | tar -x -C "/tmp/site/$1"
  ( cd "/tmp/site/$1" && rm -rf simulador
    sed -i '' "s/name\": \"Plano de Chão\"/name\": \"$1\"/" manifest.webmanifest
    sed -i '' "s/web-app-title\" content=\"[^\"]*\"/web-app-title\" content=\"$1\"/;s#</head>#  <script src=\"diag.js\" defer></script></head>#" index.html
    cp "$AQUI/diag.js" . )
}
monta A113 3babe1a; monta A112 97f1db1; monta B114 HEAD; monta C114M HEAD; monta D114F HEAD
sed -i '' 's#<meta name="apple-mobile-web-app-title"#<meta name="apple-mobile-web-app-orientations" content="portrait"><meta name="apple-mobile-web-app-title"#' /tmp/site/C114M/index.html
grep -c 'web-app-orientations' /tmp/site/C114M/index.html; grep -o 'web-app-title" content="[^"]*"' /tmp/site/*/index.html
python3 "$AQUI/servidor.py" /tmp/site $S/diag.log & 
sleep 1; curl -s -o /dev/null -w 'servidor %{http_code}\n' http://localhost:8080/B114/
echo "::group::Ambiente"; sw_vers; xcodebuild -version; ls /Applications | grep -i xcode; xcrun simctl list runtimes; xcrun simctl list devicetypes | grep -i iphone; echo "::endgroup::"
RT=$(xcrun simctl list runtimes -j | python3 -c "
import json,sys
r=[x for x in json.load(sys.stdin)['runtimes'] if x['isAvailable'] and x['platform']=='iOS'] if True else []
r=[x for x in r if any('iPhone-11' == t['identifier'].split('.')[-1] for t in x.get('supportedDeviceTypes',[]))] or r
r.sort(key=lambda x:[int(n) for n in x['version'].split('.')])
print(r[-1]['identifier'])")
TIPO=com.apple.CoreSimulator.SimDeviceType.iPhone-11
U=$(xcrun simctl create giro $TIPO "$RT") || U=$(xcrun simctl create giro com.apple.CoreSimulator.SimDeviceType.iPhone-16 "$RT")
echo "sistema $RT aparelho $U"
( xcrun simctl boot "$U"; xcrun simctl bootstatus "$U" -b >/dev/null; echo "simulador ligado" ) &
LIGA=$!
command -v xcodegen >/dev/null || brew install xcodegen 2>&1 | tail -1
cd "$AQUI" && xcodegen generate 2>&1 | tail -1
xcodebuild build-for-testing -project Giro.xcodeproj -scheme Giro -destination "id=$U" -derivedDataPath /tmp/dd 2>&1 | grep -E "error|warning: unre|BUILD|TEST" | tail -20
wait $LIGA
xcrun simctl io "$U" recordVideo --codec h264 --force $S/video.mov 2> $S/video.txt & 
V=$!
for i in $(seq 20); do grep -q "Recording started" $S/video.txt 2>/dev/null && break; sleep .5; done; python3 -c "import time;print(time.time(),'video')" >> $S/passos.log
manda() { sips -Z ${2:-700} -s format jpeg -s formatOptions 45 "$1" --out "$S/j/$(basename "$1" .png).jpg" >/dev/null 2>&1; base64 -b 3000 -i "$S/j/$(basename "$1" .png).jpg" | sed "s#^#@@B $(basename "$1" .png).jpg #"; }
mkdir -p $S/j
( while :; do for p in $S/*.png; do [ -f "$p" ] && [ ! -f "$S/j/$(basename "$p" .png).jpg" ] && { sleep .3; manda "$p"; }; done; sleep 1; done ) &
FOTOS=$!
TEST_RUNNER_PASTA=$S TEST_RUNNER_VARIANTE=${VARIANTE:-B114} xcodebuild test-without-building -project Giro.xcodeproj -scheme Giro -destination "id=$U" -derivedDataPath /tmp/dd 2>&1 | grep -E "error|Test Case|passed|failed|TEST" | tail -40
kill -INT $V; wait $V; sleep 4; kill $FOTOS
echo "::group::Ícones instalados"; for p in ~/Library/Developer/CoreSimulator/Devices/$U/data/Library/WebClips/*/Info.plist; do echo "== $p"; plutil -p "$p" | cut -c1-300; done; echo "::endgroup::"
echo "::group::Passos"; cat $S/passos.log; echo "::endgroup::"
echo "::group::Medidas"; cat $S/diag.log; echo "::endgroup::"
ls -la $S
echo "::group::Telas em texto"; for t in $S/ERRO-*.txt $S/*-0-safari.txt $S/*-2-share.txt $S/*-3-mais.txt $S/*-4-add.txt; do [ -f "$t" ] && { echo "@@TXT $(basename "$t")"; grep -E "label:|identifier:|title:|value:" "$t" | cut -c1-220 | head -250; }; done; echo "::endgroup::"
echo "::group::Imagens"
pip3 install --break-system-packages -q imageio-ffmpeg 2>&1 | tail -1
FF=$(python3 -c "import imageio_ffmpeg;print(imageio_ffmpeg.get_ffmpeg_exe())" 2>/dev/null)
if [ -x "$FF" ]; then python3 "$AQUI/folhas.py" "$FF" $S; fi
for j in $S/j/v-*.jpg; do [ -f "$j" ] && base64 -b 3000 -i "$j" | sed "s#^#@@B $(basename "$j") #"; done
echo "::endgroup::"
