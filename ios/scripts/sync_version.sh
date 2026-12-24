#!/usr/bin/env bash
# リポジトリの version.json（正本: html/version.json）の version を
# Xcode プロジェクトの MARKETING_VERSION に反映する。
#
# 使い方:
#   bash ios/scripts/sync_version.sh
#
# CI（.github/workflows/ios-build.yml）ではビルド前に必ず実行する。
# ローカルで Xcode からアーカイブする場合も、事前に一度実行すること。
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
VERSION_FILE="$REPO_ROOT/html/version.json"
PBXPROJ="$REPO_ROOT/ios/Kankore.xcodeproj/project.pbxproj"

if [ ! -f "$VERSION_FILE" ]; then
    echo "error: version.json が見つかりません: $VERSION_FILE" >&2
    exit 1
fi

VERSION="$(python3 -c 'import json, sys; print(json.load(open(sys.argv[1]))["version"])' "$VERSION_FILE")"

if ! printf '%s' "$VERSION" | grep -Eq '^[0-9]+\.[0-9]+\.[0-9]+$'; then
    echo "error: version の形式が不正です: '$VERSION'" >&2
    exit 1
fi

# MARKETING_VERSION の行を全て（Debug / Release）置き換える。
# macOS / Linux 両対応のため一時ファイル経由で書き換える。
TMP_FILE="$(mktemp)"
sed "s/MARKETING_VERSION = [^;]*;/MARKETING_VERSION = $VERSION;/g" "$PBXPROJ" > "$TMP_FILE"
mv "$TMP_FILE" "$PBXPROJ"

echo "MARKETING_VERSION を $VERSION に同期しました（正本: html/version.json）"
grep -n "MARKETING_VERSION" "$PBXPROJ"
