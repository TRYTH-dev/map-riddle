import SafariServices
import SwiftUI
import WebKit

/// WebView の画面状態（読み込み中・初回読み込みエラー・再読み込み）。
final class WebViewModel: ObservableObject {
    @Published var isLoading = false
    @Published var loadError: String?
    /// Coordinator が差し込む再読み込み処理。
    var reload: () -> Void = {}
}

/// 単一 WKWebView の SwiftUI ラッパー。
///
/// 役割:
/// - 本番／ステージングサイトの表示（接続先は AppConfig.baseURL）
/// - Geolocation ブリッジの注入（geolocation-bridge.js + GeolocationBridge）
/// - ログイン導線（login.php）を検知して AuthManager へ委譲
/// - 対象外ドメインのリンクを SFSafariViewController で開く
/// - プルトゥリフレッシュ、JS ダイアログ（alert / confirm）の表示
struct WebView: UIViewRepresentable {
    @ObservedObject var model: WebViewModel
    @ObservedObject var auth: AuthManager

    func makeCoordinator() -> Coordinator {
        Coordinator(model: model, auth: auth)
    }

    func makeUIView(context: Context) -> WKWebView {
        let configuration = WKWebViewConfiguration()
        configuration.websiteDataStore = .default()
        configuration.allowsInlineMediaPlayback = true

        let userContent = configuration.userContentController
        let geoBridge = context.coordinator.geoBridge
        userContent.add(WeakScriptMessageHandler(geoBridge), name: GeolocationBridge.handlerName)
        if let scriptURL = Bundle.main.url(forResource: "geolocation-bridge", withExtension: "js"),
           let source = try? String(contentsOf: scriptURL, encoding: .utf8) {
            userContent.addUserScript(WKUserScript(
                source: source,
                injectionTime: .atDocumentStart,
                forMainFrameOnly: true
            ))
        }

        let webView = WKWebView(frame: .zero, configuration: configuration)
        webView.navigationDelegate = context.coordinator
        webView.uiDelegate = context.coordinator
        webView.allowsBackForwardNavigationGestures = true
        geoBridge.attach(to: webView)
        context.coordinator.webView = webView

        // プルトゥリフレッシュ
        let refresh = UIRefreshControl()
        refresh.addTarget(context.coordinator,
                          action: #selector(Coordinator.handleRefresh(_:)),
                          for: .valueChanged)
        webView.scrollView.refreshControl = refresh
        context.coordinator.refreshControl = refresh

        model.reload = { webView.reload() }

        // 保存済みセッションがあれば Cookie を入れてから読み込む
        if SessionStore.shared.hasToken {
            Task { @MainActor in
                await SessionStore.shared.applyCookie(to: webView)
                webView.load(URLRequest(url: AppConfig.baseURL))
            }
        } else {
            webView.load(URLRequest(url: AppConfig.baseURL))
        }
        return webView
    }

    func updateUIView(_ webView: WKWebView, context: Context) {}

    // MARK: - Coordinator

    final class Coordinator: NSObject, WKNavigationDelegate, WKUIDelegate {
        let model: WebViewModel
        let auth: AuthManager
        let geoBridge = GeolocationBridge()
        weak var webView: WKWebView?
        weak var refreshControl: UIRefreshControl?
        private var hasLoadedOnce = false

        init(model: WebViewModel, auth: AuthManager) {
            self.model = model
            self.auth = auth
        }

        @objc func handleRefresh(_ sender: UIRefreshControl) {
            webView?.reload()
        }

        // MARK: 遷移ポリシー

        func webView(_ webView: WKWebView,
                     decidePolicyFor navigationAction: WKNavigationAction,
                     decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
            guard let url = navigationAction.request.url else {
                decisionHandler(.cancel)
                return
            }
            // ログイン完了のカスタムスキームは ASWebAuthenticationSession 側で
            // 処理されるため、WebView では開かない。
            if url.scheme == AppConfig.authCallbackScheme {
                decisionHandler(.cancel)
                return
            }
            if let scheme = url.scheme, ["tel", "mailto", "sms"].contains(scheme) {
                UIApplication.shared.open(url)
                decisionHandler(.cancel)
                return
            }
            guard let scheme = url.scheme, scheme == "http" || scheme == "https",
                  let host = url.host else {
                decisionHandler(.cancel)
                return
            }

            if AppConfig.appHosts.contains(host) {
                // ログアウトしたら端末側の保存トークンも破棄する
                if url.path == AppConfig.logoutPath {
                    SessionStore.shared.clear()
                    Task { @MainActor in
                        await SessionStore.shared.removeCookie(from: webView)
                    }
                    decisionHandler(.allow)
                    return
                }
                // ログイン導線は ASWebAuthenticationSession へ切り替える
                // （WKWebView 内 OAuth は Google のポリシーで拒否されるため）
                if AppConfig.authLoginPaths.contains(url.path) {
                    auth.beginLogin(interceptedURL: url, webView: webView)
                    decisionHandler(.cancel)
                    return
                }
                decisionHandler(.allow)
                return
            }

            // 対象外ドメイン: リンク遷移と新規ウィンドウだけ Safari で開く
            let isLinkTap = navigationAction.navigationType == .linkActivated
            let isNewWindow = navigationAction.targetFrame == nil
            if isLinkTap || isNewWindow {
                presentSafari(url: url, from: webView)
                decisionHandler(.cancel)
                return
            }
            decisionHandler(.allow)
        }

        // target="_blank" のリンクは新規 WebView を作らず振り分ける
        func webView(_ webView: WKWebView,
                     createWebViewWith configuration: WKWebViewConfiguration,
                     for navigationAction: WKNavigationAction,
                     windowFeatures: WKWindowFeatures) -> WKWebView? {
            guard let url = navigationAction.request.url else { return nil }
            if let host = url.host, AppConfig.appHosts.contains(host) {
                if AppConfig.authLoginPaths.contains(url.path) {
                    auth.beginLogin(interceptedURL: url, webView: webView)
                } else {
                    webView.load(URLRequest(url: url))
                }
            } else if url.scheme == "http" || url.scheme == "https" {
                presentSafari(url: url, from: webView)
            }
            return nil
        }

        private func presentSafari(url: URL, from webView: WKWebView) {
            let safari = SFSafariViewController(url: url)
            topViewController(from: webView.window?.rootViewController)?
                .present(safari, animated: true)
        }

        private func topViewController(from root: UIViewController?) -> UIViewController? {
            var current = root
            while let presented = current?.presentedViewController {
                current = presented
            }
            return current
        }

        // MARK: 読み込み状態

        func webView(_ webView: WKWebView, didStartProvisionalNavigation navigation: WKNavigation!) {
            model.isLoading = true
        }

        func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
            model.isLoading = false
            hasLoadedOnce = true
            model.loadError = nil
            refreshControl?.endRefreshing()
        }

        func webView(_ webView: WKWebView,
                     didFailProvisionalNavigation navigation: WKNavigation!,
                     withError error: Error) {
            model.isLoading = false
            refreshControl?.endRefreshing()
            // 初回読み込みに失敗したときだけ全面エラー画面を出す
            if !hasLoadedOnce {
                model.loadError = "ページを読み込めませんでした。通信環境を確認して、もう一度お試しください。"
            }
        }

        func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
            model.isLoading = false
            refreshControl?.endRefreshing()
        }

        // MARK: JS ダイアログ

        func webView(_ webView: WKWebView,
                     runJavaScriptAlertPanelWithMessage message: String,
                     initiatedByFrame frame: WKFrameInfo,
                     completionHandler: @escaping () -> Void) {
            let alert = UIAlertController(title: nil, message: message, preferredStyle: .alert)
            alert.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler() })
            topViewController(from: webView.window?.rootViewController)?.present(alert, animated: true)
        }

        func webView(_ webView: WKWebView,
                     runJavaScriptConfirmPanelWithMessage message: String,
                     initiatedByFrame frame: WKFrameInfo,
                     completionHandler: @escaping (Bool) -> Void) {
            let alert = UIAlertController(title: nil, message: message, preferredStyle: .alert)
            alert.addAction(UIAlertAction(title: "キャンセル", style: .cancel) { _ in completionHandler(false) })
            alert.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler(true) })
            topViewController(from: webView.window?.rootViewController)?.present(alert, animated: true)
        }
    }
}
