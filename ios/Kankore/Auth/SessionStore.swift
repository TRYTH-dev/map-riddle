import Foundation
import Security
import WebKit

/// アプリログインで受け取ったセッショントークン（PHPSESSID）の保管係。
///
/// Web 側の契約（Android 版 poll_exchange 仕様と共通）:
/// - exchange_token / poll_exchange の成功レスポンス JSON の `session_token` が正本
/// - トークンを JavaScript へ渡してはならない
///
/// Android 版は Keystore 暗号化ストレージに保存する。iOS 版は Keychain に保存し、
/// WebView へは WKWebsiteDataStore の Cookie ストア経由でのみ渡す
/// （ページ内 JS からは読み取れない形で PHPSESSID Cookie として設定する）。
final class SessionStore {
    static let shared = SessionStore()

    private let service = "dev.zyuuuukak1n.mapriddle.session"
    private let account = "session_token"

    private(set) var sessionToken: String?

    init() {
        sessionToken = loadToken()
    }

    var hasToken: Bool { sessionToken != nil }

    // MARK: - Keychain

    func save(token: String) {
        sessionToken = token
        let data = Data(token.utf8)
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: account,
        ]
        let attributes: [String: Any] = [
            kSecValueData as String: data,
            kSecAttrAccessible as String: kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly,
        ]
        let status = SecItemUpdate(query as CFDictionary, attributes as CFDictionary)
        if status == errSecItemNotFound {
            var addQuery = query
            addQuery.merge(attributes) { _, new in new }
            SecItemAdd(addQuery as CFDictionary, nil)
        }
    }

    func clear() {
        sessionToken = nil
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: account,
        ]
        SecItemDelete(query as CFDictionary)
    }

    private func loadToken() -> String? {
        var query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: account,
        ]
        query[kSecReturnData as String] = true
        query[kSecMatchLimit as String] = kSecMatchLimitOne
        var item: CFTypeRef?
        guard SecItemCopyMatching(query as CFDictionary, &item) == errSecSuccess,
              let data = item as? Data,
              let token = String(data: data, encoding: .utf8) else {
            return nil
        }
        return token
    }

    // MARK: - WebView Cookie への反映

    /// 保存済みトークンを WKWebView の Cookie ストアへ PHPSESSID として設定する。
    /// サーバー側セッションの有効期間（30日）に合わせて Cookie の有効期限も30日。
    @MainActor
    func applyCookie(to webView: WKWebView) async {
        guard let token = sessionToken else { return }
        let properties: [HTTPCookiePropertyKey: Any] = [
            .name: AppConfig.sessionCookieName,
            .value: token,
            .domain: AppConfig.baseHost,
            .path: "/",
            .secure: "TRUE",
            .expires: Date(timeIntervalSinceNow: 60 * 60 * 24 * 30),
        ]
        if let cookie = HTTPCookie(properties: properties) {
            await webView.configuration.websiteDataStore.httpCookieStore.setCookie(cookie)
        }
    }

    /// WebView 側のセッション Cookie を削除する（ログアウト時）。
    @MainActor
    func removeCookie(from webView: WKWebView) async {
        let store = webView.configuration.websiteDataStore.httpCookieStore
        let cookies = await store.allCookies()
        for cookie in cookies where cookie.name == AppConfig.sessionCookieName
            && AppConfig.appHosts.contains(cookie.domain) {
            await store.deleteCookie(cookie)
        }
    }
}
