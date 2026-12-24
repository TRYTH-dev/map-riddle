import AuthenticationServices
import CryptoKit
import Foundation
import WebKit

/// アプリ内ログイン（Google / Apple）の実行係。
///
/// Google は埋め込み WebView 内の OAuth をポリシーで拒否するため
/// （disallowed_useragent）、ログイン導線は WKWebView の中で開かず、
/// ASWebAuthenticationSession で開く。受け渡しは Android 版と同じ契約:
///
/// 1. アプリが attempt_id と attempt_secret を生成する
/// 2. login.php に `client=ios&attempt_id&attempt_secret_hash`（SHA-256 hex）を付けて開く
/// 3. 認証完了後、サーバーは使い捨てコードを発行し `mapriddle://auth?code=...` へ 302 する
/// 4. コードを exchange_token.php に POST して session_token を受け取る（本線）
/// 5. 深いリンクで戻れなかった場合は poll_exchange.php をポーリングする（保険）
/// 6. session_token は Keychain に保存し、WebView へは Cookie としてのみ渡す
///
/// exchange_token.php / poll_exchange.php は google/ 配下にあるが、
/// app_login_codes を引くプロバイダ共通の受け口で、Apple ログインの
/// コード・試行も同じエンドポイントで交換できる。
///
/// スレッド方針: ASWebAuthenticationSession と WebView の操作はメインスレッド、
/// 通信の待ち合わせは Task 内で行い、画面状態（@Published）の更新は
/// メインスレッドへ戻してから行う。
final class AuthManager: NSObject, ObservableObject {
    /// ログイン失敗時に画面へ出すメッセージ（ContentView がアラート表示する）。
    @Published var errorMessage: String?

    private var authSession: ASWebAuthenticationSession?
    private var pollingTask: Task<Void, Never>?
    private weak var webView: WKWebView?

    private var loginHost: String?
    private var attemptId: String?
    private var attemptSecret: String?
    private(set) var isAuthenticating = false

    // MARK: - ログイン開始

    /// WebView が login.php へ遷移しようとしたところを横取りして呼ばれる。
    /// - Parameter interceptedURL: サイト側のログイン URL（ホストを引き継ぐ）
    func beginLogin(interceptedURL: URL, webView: WKWebView) {
        dispatchMain { [self] in
            guard !isAuthenticating else { return }
            cancelInFlight()

            self.webView = webView
            loginHost = interceptedURL.host

            let attemptId = Self.randomBase64URL(byteCount: 18)      // 24文字
            let attemptSecret = Self.randomBase64URL(byteCount: 32)  // 43文字
            self.attemptId = attemptId
            self.attemptSecret = attemptSecret

            var components = URLComponents(url: interceptedURL, resolvingAgainstBaseURL: false)
            components?.queryItems = [
                URLQueryItem(name: "client", value: "ios"),
                URLQueryItem(name: "attempt_id", value: attemptId),
                URLQueryItem(name: "attempt_secret_hash", value: Self.sha256Hex(attemptSecret)),
            ]
            guard let authURL = components?.url else {
                errorMessage = "ログインを開始できませんでした。"
                return
            }

            isAuthenticating = true
            let session = ASWebAuthenticationSession(
                url: authURL,
                callbackURLScheme: AppConfig.authCallbackScheme
            ) { [weak self] callbackURL, error in
                self?.dispatchMain {
                    self?.handleAuthSessionCompletion(callbackURL: callbackURL, error: error)
                }
            }
            session.presentationContextProvider = self
            // Safari 側の Apple ID / Google アカウントのログイン状態を活かすため
            // エフェメラルセッションにはしない。
            session.prefersEphemeralWebBrowserSession = false
            authSession = session
            if !session.start() {
                isAuthenticating = false
                errorMessage = "ログイン画面を開けませんでした。"
            }
        }
    }

    /// 進行中のログインを止める（画面遷移時など）。
    func cancel() {
        dispatchMain { [self] in
            cancelInFlight()
            isAuthenticating = false
        }
    }

    private func cancelInFlight() {
        authSession?.cancel()
        authSession = nil
        pollingTask?.cancel()
        pollingTask = nil
    }

    // MARK: - 認証セッションの完了処理（メインスレッドで呼ばれる）

    private func handleAuthSessionCompletion(callbackURL: URL?, error: Error?) {
        authSession = nil
        if let callbackURL,
           let code = URLComponents(url: callbackURL, resolvingAgainstBaseURL: false)?
               .queryItems?.first(where: { $0.name == "code" })?.value,
           !code.isEmpty {
            // 本線: 使い捨てコードをセッショントークンへ交換する
            Task { [weak self] in
                guard let self else { return }
                if await exchange(code: code) {
                    return
                }
                // 交換に失敗したらポーリング保険へ落ちる
                dispatchMain { self.startPolling() }
            }
            return
        }
        if let error = error as? ASWebAuthenticationSessionError,
           error.code == .canceledLogin {
            // ユーザーが自分で閉じた場合はエラー扱いにしない
            isAuthenticating = false
            return
        }
        // 深いリンクで戻れなかった／想定外の終了はポーリング保険で回収を試みる
        startPolling()
    }

    // MARK: - コード交換（本線）

    /// - Returns: セッションを確立できたら true
    private func exchange(code: String) async -> Bool {
        guard let host = loginHost,
              let url = URL(string: "https://\(host)/api/auth/google/exchange_token.php") else {
            return false
        }
        var request = URLRequest(url: url)
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try? JSONSerialization.data(withJSONObject: ["code": code])
        guard let (data, response) = try? await URLSession.shared.data(for: request),
              (response as? HTTPURLResponse)?.statusCode == 200 else {
            return false
        }
        return await acceptSessionResponse(data: data)
    }

    // MARK: - ポーリング（保険）

    private func startPolling() {
        guard let attemptId, let attemptSecret, let host = loginHost,
              let url = URL(string: "https://\(host)/api/auth/google/poll_exchange.php") else {
            finishWithError("ログインに失敗しました。もう一度お試しください。")
            return
        }
        pollingTask?.cancel()
        pollingTask = Task { [weak self] in
            // 契約: 2秒間隔・最大150回（約5分）
            for _ in 0..<150 {
                try? await Task.sleep(nanoseconds: 2_000_000_000)
                if Task.isCancelled { return }
                var request = URLRequest(url: url)
                request.httpMethod = "POST"
                request.setValue("application/json", forHTTPHeaderField: "Content-Type")
                request.httpBody = try? JSONSerialization.data(withJSONObject: [
                    "attempt_id": attemptId,
                    "attempt_secret": attemptSecret,
                ])
                guard let (data, response) = try? await URLSession.shared.data(for: request),
                      let status = (response as? HTTPURLResponse)?.statusCode else {
                    continue // 一時的な通信エラーは待機継続
                }
                switch status {
                case 200:
                    if await self?.acceptSessionResponse(data: data) == true {
                        return
                    }
                    self?.dispatchMain {
                        self?.finishWithError("ログインに失敗しました。もう一度お試しください。")
                    }
                    return
                case 202:
                    continue // 認証完了待ち
                default:
                    self?.dispatchMain {
                        self?.finishWithError("ログインに失敗しました。もう一度お試しください。")
                    }
                    return
                }
            }
            self?.dispatchMain {
                self?.finishWithError("ログインがタイムアウトしました。もう一度お試しください。")
            }
        }
    }

    // MARK: - セッション確立

    /// exchange / poll 共通の成功レスポンスを取り込む。
    /// - Returns: セッションを確立できたら true
    private func acceptSessionResponse(data: Data) async -> Bool {
        guard let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              json["status"] as? String == "ok",
              let token = json["session_token"] as? String,
              !token.isEmpty else {
            return false
        }
        SessionStore.shared.save(token: token)
        guard let webView else { return false }
        await SessionStore.shared.applyCookie(to: webView)
        let host = loginHost
        dispatchMain { [weak self] in
            self?.isAuthenticating = false
            // Web 版のログイン後遷移（/map.html）に合わせる
            if let host, let mapURL = URL(string: "https://\(host)/map.html") {
                webView.load(URLRequest(url: mapURL))
            }
        }
        return true
    }

    private func finishWithError(_ message: String) {
        isAuthenticating = false
        errorMessage = message
    }

    // MARK: - ユーティリティ

    private func dispatchMain(_ block: @escaping () -> Void) {
        if Thread.isMainThread {
            block()
        } else {
            DispatchQueue.main.async(execute: block)
        }
    }

    /// URL-safe Base64（パディングなし）。サーバー側の形式検証
    /// （attempt_id: 16〜64文字 / attempt_secret: 32〜128文字）に合わせる。
    private static func randomBase64URL(byteCount: Int) -> String {
        var bytes = [UInt8](repeating: 0, count: byteCount)
        _ = SecRandomCopyBytes(kSecRandomDefault, byteCount, &bytes)
        return Data(bytes).base64EncodedString()
            .replacingOccurrences(of: "+", with: "-")
            .replacingOccurrences(of: "/", with: "_")
            .replacingOccurrences(of: "=", with: "")
    }

    private static func sha256Hex(_ string: String) -> String {
        SHA256.hash(data: Data(string.utf8))
            .map { String(format: "%02x", $0) }
            .joined()
    }
}

// MARK: - ASWebAuthenticationSession の表示アンカー

extension AuthManager: ASWebAuthenticationPresentationContextProviding {
    func presentationAnchor(for session: ASWebAuthenticationSession) -> ASPresentationAnchor {
        if let window = webView?.window {
            return window
        }
        let scene = UIApplication.shared.connectedScenes
            .compactMap { $0 as? UIWindowScene }
            .first
        return scene?.keyWindow ?? ASPresentationAnchor()
    }
}
