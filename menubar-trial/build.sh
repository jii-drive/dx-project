#!/bin/bash
# 시험 앱 만들기: 결과는 build/SoniaTrial.app (저장소에 올리지 않음)
set -euo pipefail
cd "$(dirname "$0")"
APP=build/SoniaTrial.app
mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources"
swiftc -O -swift-version 5 -o "$APP/Contents/MacOS/SoniaTrial" *.swift
cp ../app/public/sonia-portrait.png ../app/node_modules/galmuri/dist/Galmuri11.ttf "$APP/Contents/Resources/"
cat > "$APP/Contents/Info.plist" <<'P'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>CFBundleIdentifier</key><string>app.sonia.menubar-trial</string>
<key>CFBundleName</key><string>SoniaTrial</string>
<key>CFBundleExecutable</key><string>SoniaTrial</string>
<key>CFBundlePackageType</key><string>APPL</string>
<key>NSAppTransportSecurity</key><dict><key>NSAllowsLocalNetworking</key><true/></dict>
<key>LSUIElement</key><true/>
<key>NSHighResolutionCapable</key><true/>
</dict></plist>
P
codesign --force --sign - "$APP" 2>/dev/null
echo "만듦: $APP"
