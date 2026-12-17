// 観コレ iOS ラッパー: Geolocation ブリッジ（ドキュメント開始時に注入される）
//
// WKWebView 単体では navigator.geolocation がアプリの位置情報許可と
// うまくつながらないため、Geolocation API をネイティブ
// （CLLocationManager）へ橋渡しする形に差し替える。
//
// ネイティブ側（GeolocationBridge.swift）との取り決め:
// - 要求: webkit.messageHandlers.geolocationBridge.postMessage({
//     action: "getCurrentPosition" | "watchPosition" | "clearWatch" | "cancel",
//     id: <連番>, enableHighAccuracy: bool, timeout: ms, maximumAge: ms
//   })
// - 応答: ネイティブが以下の関数を evaluateJavaScript で呼ぶ
//     __KankoreGeo._resolve(id, position)     … ワンショット成功
//     __KankoreGeo._reject(id, error)         … ワンショット失敗
//     __KankoreGeo._watchUpdate(id, position) … 購読中の更新
//     __KankoreGeo._watchError(id, error)     … 購読中の失敗
//   position / error は Geolocation API の Position / GeolocationPositionError
//   と同じ形（{coords:{...}, timestamp} / {code, message}）。
(function () {
    "use strict";
    if (window.__kankoreGeoInstalled) { return; }
    window.__kankoreGeoInstalled = true;

    var oneShots = {};  // id -> {success, error}
    var watchers = {};  // id -> {success, error}
    var nextId = 1;

    function post(message) {
        window.webkit.messageHandlers.geolocationBridge.postMessage(message);
    }

    function makeError(code, message) {
        return {
            code: code,
            message: message,
            PERMISSION_DENIED: 1,
            POSITION_UNAVAILABLE: 2,
            TIMEOUT: 3
        };
    }

    window.__KankoreGeo = {
        _resolve: function (id, position) {
            var entry = oneShots[id];
            if (entry) {
                delete oneShots[id];
                entry.success(position);
            }
        },
        _reject: function (id, error) {
            var entry = oneShots[id];
            if (entry) {
                delete oneShots[id];
                if (entry.error) { entry.error(error); }
            }
        },
        _watchUpdate: function (id, position) {
            var entry = watchers[id];
            if (entry) { entry.success(position); }
        },
        _watchError: function (id, error) {
            var entry = watchers[id];
            if (entry && entry.error) { entry.error(error); }
        }
    };

    if (!navigator.geolocation) { return; }

    navigator.geolocation.getCurrentPosition = function (success, error, options) {
        options = options || {};
        var id = nextId++;
        oneShots[id] = { success: success, error: error };
        // TIMEOUT の意味論は JS 側でも保証する（ネイティブが応答しない場合の保険）
        if (options.timeout && isFinite(options.timeout)) {
            setTimeout(function () {
                if (oneShots[id]) {
                    delete oneShots[id];
                    post({ action: "cancel", id: id });
                    if (error) { error(makeError(3, "Position acquisition timed out")); }
                }
            }, options.timeout);
        }
        post({
            action: "getCurrentPosition",
            id: id,
            enableHighAccuracy: !!options.enableHighAccuracy,
            timeout: options.timeout || 0,
            maximumAge: options.maximumAge || 0
        });
    };

    navigator.geolocation.watchPosition = function (success, error, options) {
        options = options || {};
        var id = nextId++;
        watchers[id] = { success: success, error: error };
        post({
            action: "watchPosition",
            id: id,
            enableHighAccuracy: !!options.enableHighAccuracy,
            timeout: options.timeout || 0,
            maximumAge: options.maximumAge || 0
        });
        return id;
    };

    navigator.geolocation.clearWatch = function (id) {
        delete watchers[id];
        post({ action: "clearWatch", id: id });
    };
})();
