// 共通モーダル基盤 (Issue #406)
// モーダルの閉じる操作 (Esc / 背景タップ) を画面ごとに実装せず、
// この registerModal に寄せることで挙動を統一する。
// 使い方:
//   KankoreModal.registerModal(overlayEl, { onClose: closeFn });
// - overlayEl: 背景全体を覆う要素 (クリック対象が overlay 自身のときだけ閉じる)
// - onClose: 閉じる処理 (各画面の既存の閉じる関数をそのまま渡す)
// - options.closeOnEscape / closeOnBackdrop: 既定はどちらも true
(function () {
  if (window.KankoreModal) return;

  var registrations = [];

  function isVisible(el) {
    if (!el) return false;
    if (el.classList && el.classList.contains("hidden")) return false;
    var style = window.getComputedStyle ? window.getComputedStyle(el) : null;
    if (style && (style.display === "none" || style.visibility === "hidden")) return false;
    return true;
  }

  // Esc は一度だけ登録し、表示中の登録モーダルすべてへ配送する
  document.addEventListener("keydown", function (event) {
    if (event.key !== "Escape") return;
    registrations.slice().forEach(function (reg) {
      if (reg.closeOnEscape && isVisible(reg.overlay)) {
        reg.onClose();
      }
    });
  });

  function registerModal(overlay, options) {
    if (!overlay || !options || typeof options.onClose !== "function") return null;
    var reg = {
      overlay: overlay,
      onClose: options.onClose,
      closeOnEscape: options.closeOnEscape !== false,
      closeOnBackdrop: options.closeOnBackdrop !== false,
    };
    if (reg.closeOnBackdrop) {
      overlay.addEventListener("click", function (event) {
        if (event.target === overlay) reg.onClose();
      });
    }
    registrations.push(reg);
    return {
      close: function () { reg.onClose(); },
      unregister: function () {
        var idx = registrations.indexOf(reg);
        if (idx >= 0) registrations.splice(idx, 1);
      },
    };
  }

  window.KankoreModal = { registerModal: registerModal, isVisible: isVisible };
})();
