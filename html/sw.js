const CACHE_NAME = 'map-riddle-v11';
const PRECACHE_URLS = [
  '/',
  '/index.html',
  '/map.html',
  '/badge.html',
  '/mypage.html',
  '/quiz.html',
  '/manifest.json',
  '/ico/ico.png?v=2',
  '/data/lp-updates.json'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      for (const url of PRECACHE_URLS) {
        try {
          const response = await fetch(url, { cache: 'reload' });
          if (response && response.ok) {
            await cache.put(url, response);
          }
        } catch (err) {
          // 個別のキャッシュ失敗で install 全体を止めない
        }
      }
    }).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key.startsWith('map-riddle-') && key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') {
    return;
  }

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) {
    return;
  }

  // /api/ へのリクエストはキャッシュを使わず常にネットワーク
  if (url.pathname.startsWith('/api/')) {
    event.respondWith(fetch(req));
    return;
  }

  // ページ遷移（navigate）は network-first
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
          }
          return res;
        })
        .catch(async () => {
          const cached = (await caches.match(req)) || (await caches.match(url.pathname));
          if (cached) return cached;
          throw new Error('Network unavailable and page not cached');
        })
    );
    return;
  }

  // 更新情報・お知らせJSON（/data/）は network-first（オフライン時はキャッシュへフォールバック）
  if (url.pathname.startsWith('/data/')) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
          }
          return res;
        })
        .catch(async () => {
          const cached = (await caches.match(req)) || (await caches.match(url.pathname));
          if (cached) return cached;
          throw new Error('Network unavailable and data not cached');
        })
    );
    return;
  }

  // JS・CSS は network-first（デプロイした更新を既存ブラウザへ確実に届けるため。
  // オフライン時のみキャッシュへフォールバックする）
  // ※ CSS を cache-first にしていたため、インストール済み PWA に CSS 修正が
  //    届かない問題があった（Issue #176）。CSS も network-first に統一する。
  if (url.pathname.endsWith('.js') || url.pathname.endsWith('.css')) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
          }
          return res;
        })
        .catch(async () => {
          const cached = await caches.match(req);
          if (cached) return cached;
          throw new Error('Network unavailable and script not cached');
        })
    );
    return;
  }

  // LPプレビュー画像（/indexdata/）は network-first（差し替えを既存ブラウザへ
  // 確実に届けるため。オフライン時のみキャッシュへフォールバックする）
  if (url.pathname.startsWith('/indexdata/')) {
    event.respondWith(
      fetch(req, { cache: 'no-cache' })
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
          }
          return res;
        })
        .catch(async () => {
          const cached = (await caches.match(req)) || (await caches.match(url.pathname));
          if (cached) return cached;
          throw new Error('Network unavailable and image not cached');
        })
    );
    return;
  }

  // それ以外の同一オリジン GET（画像・SQL等）は cache-first
  event.respondWith(
    caches.match(req).then((cached) => {
      if (cached) return cached;
      return fetch(req).then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
        }
        return res;
      });
    })
  );
});
