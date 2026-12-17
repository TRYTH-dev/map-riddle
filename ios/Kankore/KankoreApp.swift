import SwiftUI

/// 観コレ（Landmark Collection）iOS ラッパーのエントリポイント。
/// 画面は単一の WKWebView（ContentView）だけの薄いラッパー。
@main
struct KankoreApp: App {
    var body: some Scene {
        WindowGroup {
            ContentView()
        }
    }
}
