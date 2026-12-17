# iOS WebViewラッパー 仕様 v1（2026-12-17 確定）

担当：矢野さん（実作業はクロ）。方針：Swift＋WKWebView、ビルド・署名は GitHub Actions（macOSランナー）。
前提：Apple Developer Program 登録済み、App ID `com.mapriddle.ios` 作成済み（Sign in with Apple 有効化済み）。
v0 からの変更点：未決だった「ログイン受け渡しの具体方式」を、Web 側に実装・実証済みの
Android 版と同じ契約（attempt＋深いリンク＋ポーリング）に確定した。

## 構成

- 単一画面の WKWebView でサイトを表示する薄いラッパー（SwiftUI + UIViewRepresentable）
- 接続先：Release = 本番 `https://map-riddle.zyuuuukak1n.dev`、Debug = ステージング
  `https://stage-map-riddle.zyuuuukak1n.dev`（ビルド設定 `APP_BASE_URL` → Info.plist `AppBaseURL`）
- リポジトリ：map-riddle の `ios/` で Web 側と一体管理（モノレポ・運用仕様 v1）

## ログイン受け渡し（確定方式）

Google は WKWebView 内の OAuth をポリシーで拒否する（disallowed_useragent）ため、
ログイン導線は WebView 内で開かない。

1. WebView が `/api/auth/google/login.php` / `/api/auth/apple/login.php` への遷移を
   検知したら遷移を止め、**ASWebAuthenticationSession** で開く
2. アプリは `attempt_id`（ランダム18バイトのURL-safe Base64）と
   `attempt_secret`（同32バイト）を生成し、login.php に
   `client=ios&attempt_id&attempt_secret_hash`（secret の SHA-256 hex 小文字）を付与する
3. 認証完了後、サーバーは使い捨てコードを `app_login_codes` に発行し、
   `mapriddle://auth?code=...` へ 302 する（ASWebAuthenticationSession が捕捉）
4. コードを `POST /api/auth/google/exchange_token.php`（JSON `{"code": ...}`）で
   `session_token` に交換する（本線）
5. 深いリンクで戻れなかった場合は `POST /api/auth/google/poll_exchange.php`
   （JSON `{"attempt_id", "attempt_secret"}`）を2秒間隔・最大150回ポーリングする（保険）。
   202=待機中、200=成功、401/400=失敗
6. `session_token` は Keychain に保存し、WebView へは WKWebsiteDataStore の
   Cookie ストア経由で PHPSESSID として設定する（**JS にはトークンを渡さない**）。
   ログアウト導線（`/api/auth/logout.php`）の通過を検知したら保存トークンも破棄する

exchange_token.php / poll_exchange.php は google/ 配下にあるが、app_login_codes を
引くプロバイダ共通の受け口であり、Apple ログインのコード・試行も同じ口で交換できる。

### 付随する Web 側修正（本 PR に同梱）

`html/api/auth/google/login.php` の試行紐付け条件が `client=android` のみだったため、
Apple 側（android / ios 両対応）に合わせて `client=ios` も受理するよう1行修正した。
これが無いと iOS の Google ログインで試行が紐付かず、受け渡しが成立しない。

## 位置情報（確定方式）

WKWebView 単体では `navigator.geolocation` がアプリの位置情報許可とうまく
つながらない前提で、**ネイティブブリッジ方式**とする。

- 注入スクリプト `Geo/geolocation-bridge.js`（ドキュメント開始時に注入）が
  `navigator.geolocation`（getCurrentPosition / watchPosition / clearWatch）を差し替える
- 要求は WKScriptMessageHandler（`geolocationBridge`）経由で
  `Geo/GeolocationBridge.swift`（CLLocationManager）へ送る
- 応答は Geolocation API と同じ形（Position / GeolocationPositionError）で
  evaluateJavaScript により返す。TIMEOUT の意味論は JS 側のタイマーでも保証する
- Info.plist の `NSLocationWhenInUseUsageDescription` にチェックイン用途を明記する

## その他の仕様

- 外部リンク（対象外ドメインのリンク遷移・新規ウィンドウ）は SFSafariViewController で開く
- プルトゥリフレッシュ、読み込み中表示、初回読み込み失敗時の再読み込み画面をネイティブで用意する
- JS の alert / confirm は WKUIDelegate で表示する
- **プッシュ通知は対象外**（初回リリースには含めない。将来入れる場合は別途仕様化する）
- Sign in with Apple は Web 側に実装済み（PR #282）。ラッパーは導線を
  ASWebAuthenticationSession で開くだけで、ネイティブの ASAuthorization は使わない
  （entitlements 不要）。アカウント削除も Web 側実装をそのまま表示する
- アプリアイコンはプレースホルダ（画像未設定）。Web 側のアイコン素材から生成して差し替える

## バージョン

- 正本は `html/version.json` の `version`（現行 2.0.0）。全プラットフォームで統一する
- iOS のマーケティングバージョン（CFBundleShortVersionString = MARKETING_VERSION）は
  `ios/scripts/sync_version.sh` が version.json から project.pbxproj へ反映する
  （CI はビルド前に必ず実行。ローカルのアーカイブ前にも実行する）
- ビルド番号（CURRENT_PROJECT_VERSION）は TestFlight 有効化時に CI で自動採番する想定

## ビルド・配信（CI）

- `.github/workflows/ios-build.yml`：ios/ と html/version.json の変更時のみ実行
- 現在は macOS ランナーで**署名なしビルド（コンパイル確認）**まで
- 署名＋TestFlight アップロードは、同ファイル内にコメントアウト済みの雛形として用意し、
  App Store Connect API キー等のシークレットが揃った時点で有効化する
- 証明書・プロビジョニングプロファイル・API キーは GitHub Secrets で管理し、
  リポジトリに平文を置かない
- 実機確認は TestFlight 経由（矢野さんの iPhone 13 mini）

## 今後の検討事項

- サイトは PWA（Service Worker 使用）。WKWebView で Service Worker を効かせるには
  WKAppBoundDomains の指定が要る場合がある。実機でサイトの動作を確認し、
  必要なら対象ドメイン（本番／ステージング）を指定する
- ファイルアップロード（プロフィール画像等）の input file 動作の実機確認
