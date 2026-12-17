import SwiftUI

/// ルート画面。WebView の上に読み込み中・エラー表示を重ねるだけの薄い画面。
struct ContentView: View {
    @StateObject private var webModel = WebViewModel()
    @StateObject private var auth = AuthManager()

    var body: some View {
        ZStack {
            WebView(model: webModel, auth: auth)

            if webModel.isLoading && webModel.loadError == nil {
                VStack(spacing: 12) {
                    ProgressView()
                    Text("読み込み中…")
                        .font(.footnote)
                        .foregroundStyle(.secondary)
                }
                .padding(20)
                .background(.ultraThinMaterial, in: RoundedRectangle(cornerRadius: 12))
            }

            if let loadError = webModel.loadError {
                VStack(spacing: 16) {
                    Image(systemName: "wifi.exclamationmark")
                        .font(.largeTitle)
                        .foregroundStyle(.secondary)
                    Text(loadError)
                        .multilineTextAlignment(.center)
                    Button("再読み込み") {
                        webModel.loadError = nil
                        webModel.reload()
                    }
                    .buttonStyle(.borderedProminent)
                }
                .padding(24)
            }
        }
        .alert("ログインエラー", isPresented: Binding(
            get: { auth.errorMessage != nil },
            set: { if !$0 { auth.errorMessage = nil } }
        )) {
            Button("OK") { auth.errorMessage = nil }
        } message: {
            Text(auth.errorMessage ?? "")
        }
    }
}

#Preview {
    ContentView()
}
