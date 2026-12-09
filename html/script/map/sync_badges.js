(function () {
  const STAMPS_KEY = 'collectedStamps';
  const OWNER_KEY = 'collectedStampsOwnerId';

  async function syncWebsiteAccountData() {
    try {
      const res = await fetch('/api/get_user_badges.php', {
        credentials: 'same-origin',
        cache: 'no-store'
      });
      if (!res.ok) return null;

      const data = await res.json();

      // Webサイト側で未ログインなら端末内の古いキャッシュを完全削除
      if (!data.logged_in || !data.user_id) {
        localStorage.removeItem(STAMPS_KEY);
        localStorage.removeItem(OWNER_KEY);
        window.currentWebsiteUserId = null;
        window.currentWebsiteBadges = [];
        window.dispatchEvent(new CustomEvent('badgesSynced', { detail: { logged_in: false, badges: [] } }));
        return data;
      }

      // Webサイト側の user_id に紐づくDBデータだけを正本として保持
      const dbBadges = Array.isArray(data.badges) ? data.badges : [];
      window.currentWebsiteUserId = Number(data.user_id);
      window.currentWebsiteBadges = dbBadges;

      localStorage.setItem(OWNER_KEY, String(data.user_id));
      localStorage.setItem(STAMPS_KEY, JSON.stringify(dbBadges));

      window.dispatchEvent(new CustomEvent('badgesSynced', { detail: data }));
      return data;
    } catch (err) {
      console.error('Website account sync error:', err);
      return null;
    }
  }

  // 画面表示時・ブラウザバック・別端末で操作後にタブへ戻った瞬間に自動同期
  window.addEventListener('DOMContentLoaded', syncWebsiteAccountData);
  window.addEventListener('pageshow', syncWebsiteAccountData);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      syncWebsiteAccountData();
    }
  });

  window.syncWebsiteAccountData = syncWebsiteAccountData;
})();