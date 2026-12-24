#!/bin/bash
# 메뉴바 앱 시험: 규칙 · 그림, 그리고 가짜 서버로 로그인부터 저장까지. 그림은 build/pictures에 남음
set -uo pipefail
cd "$(dirname "$0")"
mkdir -p build/pictures
APP=build/SoniaTrial.app/Contents/MacOS/SoniaTrial
node check-server.mjs > build/check-server.txt 2>&1 & SERVER=$!
trap 'kill $SERVER 2>/dev/null' EXIT
for _ in $(seq 60); do grep -q 준비됨 build/check-server.txt && break; kill -0 $SERVER 2>/dev/null || { cat build/check-server.txt; exit 1; }; sleep 0.25; done
"$APP" --check "$PWD/build/pictures"; RULES=$?
"$APP" --check-page --home http://localhost:5181 "$PWD/build/pictures" & CHECK=$!
( sleep 50; kill $CHECK 2>/dev/null ) & LIMIT=$!
wait $CHECK; PAGE=$?
kill $LIMIT 2>/dev/null
[ $RULES = 0 ] && [ $PAGE = 0 ]
