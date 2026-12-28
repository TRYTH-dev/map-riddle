(function () {
  function show(item) {
    const overlay = document.createElement("div");
    overlay.style.cssText = "position:fixed;inset:0;background:rgba(0,0,0,0.5);display:flex;align-items:center;justify-content:center;padding:24px;z-index:100000";
    const card = document.createElement("div");
    card.setAttribute("role", "dialog");
    card.setAttribute("aria-modal", "true");
    card.setAttribute("aria-labelledby", "announcement-popup-title");
    card.style.cssText = "box-sizing:border-box;background:#fff;color:#0b1c30;width:100%;max-width:480px;max-height:80vh;overflow-y:auto;overflow-wrap:anywhere;border-radius:18px;padding:20px";
    const title = document.createElement("div");
    title.id = "announcement-popup-title";
    title.style.cssText = "font-size:20px;font-weight:700;margin-bottom:12px";
    title.textContent = item.title;
    const body = document.createElement("div");
    body.style.cssText = "line-height:1.7;white-space:pre-wrap";
    body.textContent = item.body;
    const close = document.createElement("button");
    close.type = "button";
    close.style.cssText = "display:block;margin:auto;border:0;background:none;color:#13805b;font:inherit;font-weight:700;padding:20px 12px 6px;cursor:pointer";
    close.textContent = "閉じる";
    close.addEventListener("click", () => {
      overlay.remove();
      fetch("api/announcements/read.php", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ announcement_id: item.id })
      }).catch(() => {});
    });
    card.append(title, body, close);
    overlay.appendChild(card);
    document.body.appendChild(overlay);
    close.focus({ preventScroll: true });
  }

  fetch("api/announcements/list.php", { credentials: "include", cache: "no-store" })
    .then(response => response.ok ? response.json() : null)
    .then(data => {
      const item = data?.announcements?.find(entry => entry.is_popup === true && !entry.is_read);
      if (item) show(item);
    })
    .catch(() => {});
})();
