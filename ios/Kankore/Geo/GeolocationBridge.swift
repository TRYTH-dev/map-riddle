import CoreLocation
import Foundation
import WebKit

/// WKScriptMessageHandler の循環参照を避けるための弱参照プロキシ。
final class WeakScriptMessageHandler: NSObject, WKScriptMessageHandler {
    weak var delegate: WKScriptMessageHandler?
    init(_ delegate: WKScriptMessageHandler) { self.delegate = delegate }
    func userContentController(_ controller: WKUserContentController,
                               didReceive message: WKScriptMessage) {
        delegate?.userContentController(controller, didReceive: message)
    }
}

/// Web 側の Geolocation API を CLLocationManager へ橋渡しする。
///
/// 注入スクリプト（geolocation-bridge.js）が `navigator.geolocation` を
/// 差し替え、要求を WKScriptMessageHandler 経由でここへ送る。
/// 応答は evaluateJavaScript で `__KankoreGeo._resolve` 等を呼んで返す。
/// エラーコードは GeolocationPositionError の規約
/// （1=PERMISSION_DENIED, 2=POSITION_UNAVAILABLE, 3=TIMEOUT）に合わせる。
final class GeolocationBridge: NSObject, WKScriptMessageHandler, CLLocationManagerDelegate {
    static let handlerName = "geolocationBridge"

    private let manager = CLLocationManager()
    private weak var webView: WKWebView?

    /// 応答待ちのワンショット要求（id の集合。1回の requestLocation で全件に応答する）
    private var pendingOneShots: Set<Int> = []
    /// 購読中の watch id
    private var activeWatches: Set<Int> = []
    /// 許可ダイアログの結果待ちキュー（未決定の間だけ使う）
    private var queuedActions: [() -> Void] = []
    private var lastLocation: CLLocation?

    override init() {
        super.init()
        manager.delegate = self
        manager.desiredAccuracy = kCLLocationAccuracyBest
    }

    func attach(to webView: WKWebView) {
        self.webView = webView
    }

    // MARK: - WKScriptMessageHandler

    func userContentController(_ controller: WKUserContentController,
                               didReceive message: WKScriptMessage) {
        guard message.name == Self.handlerName,
              let body = message.body as? [String: Any],
              let action = body["action"] as? String,
              let id = body["id"] as? Int else { return }

        switch action {
        case "getCurrentPosition":
            let maximumAge = (body["maximumAge"] as? Double) ?? 0
            if maximumAge > 0,
               let last = lastLocation,
               Date().timeIntervalSince(last.timestamp) * 1000 <= maximumAge {
                resolveOneShot(id: id, location: last)
                return
            }
            pendingOneShots.insert(id)
            withAuthorization { [weak self] granted in
                guard let self else { return }
                if granted {
                    self.manager.requestLocation()
                } else {
                    self.pendingOneShots.remove(id)
                    self.rejectOneShot(id: id, code: 1, message: "Location permission denied")
                }
            }
        case "watchPosition":
            activeWatches.insert(id)
            withAuthorization { [weak self] granted in
                guard let self else { return }
                if granted {
                    self.manager.startUpdatingLocation()
                    if let last = self.lastLocation {
                        self.deliverWatchUpdate(id: id, location: last)
                    }
                } else {
                    self.activeWatches.remove(id)
                    self.deliverWatchError(id: id, code: 1, message: "Location permission denied")
                }
            }
        case "clearWatch", "cancel":
            if action == "clearWatch" {
                activeWatches.remove(id)
                if activeWatches.isEmpty {
                    manager.stopUpdatingLocation()
                }
            } else {
                pendingOneShots.remove(id)
            }
        default:
            break
        }
    }

    // MARK: - 許可

    /// 位置情報の利用可否を確認し、未決定なら許可ダイアログを出して結果を待つ。
    private func withAuthorization(completion: @escaping (Bool) -> Void) {
        switch manager.authorizationStatus {
        case .authorizedAlways, .authorizedWhenInUse:
            completion(true)
        case .denied, .restricted:
            completion(false)
        case .notDetermined:
            queuedActions.append { [weak self] in
                guard let self else { return }
                let granted = self.manager.authorizationStatus == .authorizedAlways
                    || self.manager.authorizationStatus == .authorizedWhenInUse
                completion(granted)
            }
            manager.requestWhenInUseAuthorization()
        @unknown default:
            completion(false)
        }
    }

    func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
        guard manager.authorizationStatus != .notDetermined else { return }
        let actions = queuedActions
        queuedActions.removeAll()
        actions.forEach { $0() }
    }

    // MARK: - CLLocationManagerDelegate

    func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
        guard let location = locations.last else { return }
        lastLocation = location
        let oneShots = pendingOneShots
        pendingOneShots.removeAll()
        oneShots.forEach { resolveOneShot(id: $0, location: location) }
        activeWatches.forEach { deliverWatchUpdate(id: $0, location: location) }
    }

    func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) {
        let oneShots = pendingOneShots
        pendingOneShots.removeAll()
        oneShots.forEach { rejectOneShot(id: $0, code: 2, message: "Position unavailable") }
        activeWatches.forEach { deliverWatchError(id: $0, code: 2, message: "Position unavailable") }
    }

    // MARK: - JS への応答

    private func resolveOneShot(id: Int, location: CLLocation) {
        callJS("__KankoreGeo._resolve", id: id, payload: Self.positionPayload(location))
    }

    private func rejectOneShot(id: Int, code: Int, message: String) {
        callJS("__KankoreGeo._reject", id: id, payload: Self.errorPayload(code: code, message: message))
    }

    private func deliverWatchUpdate(id: Int, location: CLLocation) {
        callJS("__KankoreGeo._watchUpdate", id: id, payload: Self.positionPayload(location))
    }

    private func deliverWatchError(id: Int, code: Int, message: String) {
        callJS("__KankoreGeo._watchError", id: id, payload: Self.errorPayload(code: code, message: message))
    }

    private func callJS(_ function: String, id: Int, payload: [String: Any]) {
        guard let webView,
              let data = try? JSONSerialization.data(withJSONObject: payload),
              let json = String(data: data, encoding: .utf8) else { return }
        let script = "window.__KankoreGeo && window.\(function)(\(id), \(json));"
        DispatchQueue.main.async {
            webView.evaluateJavaScript(script, completionHandler: nil)
        }
    }

    // MARK: - ペイロード整形（Geolocation API の形に合わせる）

    private static func positionPayload(_ location: CLLocation) -> [String: Any] {
        [
            "coords": [
                "latitude": location.coordinate.latitude,
                "longitude": location.coordinate.longitude,
                "accuracy": location.horizontalAccuracy,
                "altitude": location.verticalAccuracy >= 0 ? location.altitude : NSNull(),
                "altitudeAccuracy": location.verticalAccuracy >= 0 ? location.verticalAccuracy : NSNull(),
                "heading": location.course >= 0 ? location.course : NSNull(),
                "speed": location.speed >= 0 ? location.speed : NSNull(),
            ] as [String: Any],
            "timestamp": location.timestamp.timeIntervalSince1970 * 1000,
        ]
    }

    private static func errorPayload(code: Int, message: String) -> [String: Any] {
        [
            "code": code,
            "message": message,
            "PERMISSION_DENIED": 1,
            "POSITION_UNAVAILABLE": 2,
            "TIMEOUT": 3,
        ]
    }
}
