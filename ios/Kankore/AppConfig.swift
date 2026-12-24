import Foundation

/// アプリ全体の設定値。
/// 接続先 URL は Info.plist の `AppBaseURL`（ビルド設定 `APP_BASE_URL`）から読む。
/// Debug ビルド = ステージング、Release ビルド = 本番（project.pbxproj で定義）。
enum AppConfig {
    /// 接続先のベース URL（既定は本番）。
    static var baseURL: URL {
        let raw = Bundle.main.object(forInfoDictionaryKey: "AppBaseURL") as? String
        return URL(string: raw ?? "https://map-riddle.zyuuuukak1n.dev")
            ?? URL(string: "https://map-riddle.zyuuuukak1n.dev")!
    }

    static var baseHost: String { baseURL.host ?? "" }

    /// WebView 内で表示してよいホスト（本番／ステージング）。
    /// これ以外の http/https リンクは SFSafariViewController で開く。
    static let appHosts: Set<String> = [
        "map-riddle.zyuuuukak1n.dev",
        "stage-map-riddle.zyuuuukak1n.dev",
    ]

    /// ログイン完了後にサーバーが 302 で戻すカスタムスキーム。
    static let authCallbackScheme = "mapriddle"

    /// サーバーセッションの Cookie 名（Web 側の PHP セッション）。
    static let sessionCookieName = "PHPSESSID"

    /// アプリ内ログインの対象パス（このパスへの遷移を検知して
    /// ASWebAuthenticationSession に切り替える）。
    static let authLoginPaths: Set<String> = [
        "/api/auth/google/login.php",
        "/api/auth/apple/login.php",
    ]

    /// ログアウトのパス（通過を検知したら端末側の保存トークンも消す）。
    static let logoutPath = "/api/auth/logout.php"
}
