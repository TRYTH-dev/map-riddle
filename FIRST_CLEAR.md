# 一番乗りボーナス

スポットごとに、ログインして最初に全問正解した1人に通常の10コインに加えて10コインを付与します。既存の管理者向け位置チェック免除はそのままです。管理者も付与対象です。ゲストとおためしは対象外です。退会しても枠は復活しません。

## 導入

1. 既存DBではクイズ送信を一時停止し、対象DBに db/migrations/20261218_spot_first_clears.sql を適用します。バッジまたはクリアXPの履歴が残るスポットを配布済みとして登録します。遡及付与はありません。新規DBでは更新済み db/init.sql を使います。
2. html 以下を反映し、送信を再開します。アプリは app 以下を再ビルドして配布します。旧クライアントでもサーバーで加算されます。
3. rewards.coins は合計、rewards.first_clear_bonus_coins はその内数です。金額は html/api/save_quiz_result.php の FIRST_CLEAR_BONUS_COINS で変更できます。coin_logs の reason は spot_first_clear です。

## 検証

テスト専用DBで、未クリアのスポットと別々の新規ユーザー2人を用意します。環境変数 TEST_BASE_URL にローカルのテストサイトURL、COOKIE_A と COOKIE_B に各ユーザーのセッションCookie（名前=値）、QUIZ_JSON に現地座標と全問正解の送信JSONファイルのパスを設定し、python tests/first_clear.py を実行します。テストは実際に報酬を付与します。ゲスト、誤答、同時送信、再送を確認します。既存DB移行時は過去にクリアされたスポットで別の新規ユーザーが全問正解してもボーナスが0になることも確認してください。
