# 観コレ iOS アプリ（WebView ラッパー）

観コレ（Landmark Collection）の iOS 版。単一の WKWebView で Web 版を表示する
薄いラッパーで、ログインと位置情報だけネイティブで橋渡しする。
仕様は [SPEC.md](SPEC.md) を参照。

- Bundle ID: `com.mapriddle.ios`
- 接続先: Release = 本番（map-riddle.zyuuuukak1n.dev）／ Debug = ステージング
  （stage-map-riddle.zyuuuukak1n.dev）
- 最小 OS: iOS 16

## ディレクトリ構成

```
ios/
├── Kankore.xcodeproj/     # Xcode プロジェクト（共有スキーム Kankore あり）
├── Kankore/
│   ├── KankoreApp.swift       # エントリポイント
│   ├── AppConfig.swift        # 接続先・対象ドメイン等の設定
│   ├── ContentView.swift      # ルート画面（読み込み中・エラー表示）
│   ├── WebView.swift          # WKWebView ラッパー＋遷移ポリシー
│   ├── Auth/
│   │   ├── AuthManager.swift  # ASWebAuthenticationSession＋コード交換／ポーリング
│   │   └── SessionStore.swift # session_token の Keychain 保存と Cookie 反映
│   ├── Geo/
│   │   ├── GeolocationBridge.swift # CLLocationManager 側
│   │   └── geolocation-bridge.js     # navigator.geolocation の差し替え
│   ├── Info.plist
│   ├── LaunchScreen.storyboard
│   └── Assets.xcassets        # AppIcon（画像は未設定・プレースホルダ）
├── ExportOptions.plist    # TestFlight 用（プロファイル名は要差し替え）
└── scripts/
    └── sync_version.sh    # version.json → MARKETING_VERSION の同期
```

## ビルド方法

前提: macOS + Xcode（CI は macos-15 / 最新安定版 Xcode）。

```sh
# バージョン同期（正本はリポジトリの html/version.json）
bash ios/scripts/sync_version.sh

# コマンドラインでのビルド確認（署名なし）
cd ios
xcodebuild build \
  -project Kankore.xcodeproj \
  -scheme Kankore \
  -configuration Release \
  -destination "generic/platform=iOS" \
  CODE_SIGNING_ALLOWED=NO
```

Xcode で開く場合は `ios/Kankore.xcodeproj` を開き、スキーム `Kankore` を選ぶ。
Debug ビルドはステージング、Release ビルドは本番に接続する。

## バージョン管理

- 正本は `html/version.json` の `version`。Web / Android / iOS で統一する
- `scripts/sync_version.sh` が project.pbxproj の `MARKETING_VERSION` へ反映する
  （CI はビルド前に自動実行。ローカルでアーカイブする前にも実行すること）

## 署名に必要なもの（矢野さんが用意するもの）

TestFlight へ上げるには、以下を GitHub Secrets に登録する必要がある
（リポジトリへの平文配置は禁止）。

| Secret 名 | 内容 |
|---|---|
| `ASC_KEY_ID` | App Store Connect API キーの Key ID |
| `ASC_ISSUER_ID` | 同 API キーの Issuer ID |
| `ASC_KEY_P8_BASE64` | API キー（.p8）を base64 化したもの |
| `BUILD_CERTIFICATE_BASE64` | Apple Distribution 証明書（.p12）を base64 化したもの |
| `P12_PASSWORD` | .p12 のパスワード |
| `PROVISIONING_PROFILE_BASE64` | App Store 用プロビジョニングプロファイルを base64 化したもの |
| `KEYCHAIN_PASSWORD` | CI 用キーチェーンの任意パスワード |

### App Store Connect API キーの発行手順（要約）

1. App Store Connect（appstoreconnect.apple.com）にログイン
2. 「ユーザーとアクセス」→「統合」（App Store Connect API）→「API キーを生成」
3. 名前（例: `Kankore CI`）、アクセス権は「App Manager」を選んで生成
4. 一覧に出る **Issuer ID** と **Key ID** を控える
5. 「ダウンロード」から `.p8` ファイルを取得する
   （**ダウンロードは1回だけ**。無くしたらキーを取り消して再発行する）
6. `.p8` は安全な場所に保管し、base64 化したものを GitHub Secrets に登録する

証明書（.p12）とプロビジョニングプロファイルは、Apple Developer ポータルで
App ID `com.mapriddle.ios` 向けに Apple Distribution 証明書と App Store 用
プロファイルを作成し、キーチェーンから .p12 に書き出して用意する。

Secrets が揃ったら `.github/workflows/ios-build.yml` の `testflight` ジョブの
コメントアウトを外し、`ExportOptions.plist` のプロファイル名を実値に
書き換えると TestFlight まで自動化される。

## 残作業

- [ ] App Store Connect API キーの発行と GitHub Secrets 登録（矢野さん）
- [ ] Apple Distribution 証明書・プロビジョニングプロファイルの作成と Secrets 登録
- [ ] CI の TestFlight ジョブ有効化（Secrets 登録後）
- [ ] アプリアイコン画像の設定（Web 側アイコン素材から 1024×1024 等を生成）
- [ ] 実機確認（TestFlight 経由）: ログイン（Google / Apple）、位置情報と
      チェックイン、ファイルアップロード、プルトゥリフレッシュ
- [ ] Service Worker の動作確認（必要なら WKAppBoundDomains の指定を検討）
- [ ] App Store 申請情報（プライバシー申告・スクリーンショット等）の準備
