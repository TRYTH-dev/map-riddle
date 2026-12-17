(() => {
  'use strict';

  const SUPPORTED_LANGS = ['ja', 'en', 'zh-CN', 'ko'];
  const SVG_NS = 'http://www.w3.org/2000/svg';

  const UI_LABELS = {
    versionPrefix: {
      ja: 'バージョン ',
      en: 'Version ',
      'zh-CN': '版本 ',
      ko: '버전 '
    },
    latestBadge: {
      ja: '最新',
      en: 'NEW',
      'zh-CN': '最新',
      ko: '최신'
    },
    spotArea: {
      ja: (n) => `全国 観光スポット${n}箇所`,
      en: (n) => `${n} sightseeing spots across Japan`,
      'zh-CN': (n) => `日本全国 观光景点 ${n} 处`,
      ko: (n) => `전국 관광 명소 ${n}곳`
    },
    installedLabel: {
      ja: 'ホーム画面に追加済み',
      en: 'Added to Home Screen',
      'zh-CN': '已添加到主屏幕',
      ko: '홈 화면에 추가됨'
    },
    installLabel: {
      ja: 'ホーム画面に追加',
      en: 'Add to Home Screen',
      'zh-CN': '添加到主屏幕',
      ko: '홈 화면에 추가'
    },
    shareTitle: {
      ja: '観コレ（観光地コレクション）',
      en: 'Landmark Collection',
      'zh-CN': '観コレ（観光地コレクション）',
      ko: '観コレ(観光地コレクション)'
    },
    shareText: {
      ja: '全国の観光地を巡ってクイズとバッジを集めよう！',
      en: 'Explore landmarks across Japan, take quizzes, and collect stamps!',
      'zh-CN': '漫步日本街头，挑战景点问答并收集印章！',
      ko: '전국을 둘러보며 관광지 퀴즈와 스탬프를 모아보세요!'
    },
    shareCopied: {
      ja: 'アプリのURLをコピーしました',
      en: 'App link copied to clipboard',
      'zh-CN': '已复制应用链接',
      ko: '앱 링크가 복사되었습니다'
    },
    shareFailed: {
      ja: 'URLをコピーできませんでした',
      en: 'Could not copy app link',
      'zh-CN': '无法复制链接',
      ko: '링크를 복사하지 못했습니다'
    },
    emptyUpdates: {
      ja: '現在表示できる更新情報はありません。',
      en: 'No release notes available yet.',
      'zh-CN': '暂无更新记录。',
      ko: '표시할 업데이트 내역이 없습니다.'
    },
    starAria: {
      ja: (n) => `5つ星中${n}`,
      en: (n) => `${n} out of 5 stars`,
      'zh-CN': (n) => `满分 5 星中的 ${n} 星`,
      ko: (n) => `5점 만점에 ${n}점`
    }
  };

  let cachedFeed = null;
  let liveSpotCount = null;
  let deferredInstallPrompt = null;
  let activeModal = null;
  let lastFocusedElement = null;
  let toastTimer = null;

  function normalizeLang(raw) {
    if (SUPPORTED_LANGS.includes(raw)) return raw;
    if (raw === 'zh') return 'zh-CN';
    return 'ja';
  }

  function getCurrentLang() {
    const select = document.querySelector('[data-language]');
    if (select && select.value) {
      return normalizeLang(select.value);
    }
    return normalizeLang(document.documentElement.lang);
  }

  function pickLocalized(value, lang) {
    if (typeof value === 'string') return value;
    if (!value || typeof value !== 'object') return '';
    if (typeof value[lang] === 'string' && value[lang].trim() !== '') {
      return value[lang];
    }
    if (typeof value.ja === 'string' && value.ja.trim() !== '') {
      return value.ja;
    }
    for (const key of Object.keys(value)) {
      if (typeof value[key] === 'string' && value[key].trim() !== '') {
        return value[key];
      }
    }
    return '';
  }

  function sanitizeLinkUrl(rawUrl) {
    if (typeof rawUrl !== 'string') return '';
    const trimmed = rawUrl.trim();
    if (!trimmed) return '';
    if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
      return trimmed;
    }
    try {
      const parsed = new URL(trimmed, window.location.origin);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return parsed.href;
      }
    } catch (_) {
      return '';
    }
    return '';
  }

  function createStarSvg(sizeClass) {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('class', sizeClass);
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'currentColor');
    svg.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute(
      'd',
      'M12 2.25l2.95 5.98 6.6.96-4.77 4.65 1.13 6.57L12 17.31l-5.91 3.1 1.13-6.57L2.45 9.19l6.6-.96L12 2.25z'
    );
    svg.appendChild(path);
    return svg;
  }

  function showToast(message) {
    const toast = document.getElementById('lp-toast');
    if (!toast || !message) return;
    toast.textContent = message;
    toast.classList.remove('opacity-0', 'pointer-events-none', 'translate-y-2');
    toast.classList.add('opacity-100', 'translate-y-0');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toast.classList.add('opacity-0', 'pointer-events-none', 'translate-y-2');
      toast.classList.remove('opacity-100', 'translate-y-0');
    }, 2600);
  }

  // 既存ログイン状態確認 & Google OAuthログイン導線
  function initAuthFlow() {
    fetch('/api/retarn.php', {
      method: 'GET',
      credentials: 'include',
      cache: 'no-store',
      headers: {
        Accept: 'application/json'
      }
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!data) return;
        const hasFlag =
          data.isLinked === true ||
          data.isLinked === 1 ||
          data.isLinked === '1' ||
          data.loggedIn === true ||
          data.status === 'ok' ||
          data.status === 'success';
        const hasUser = Boolean(
          (data.user &&
            (data.user.id ||
              data.user.email ||
              data.user.sub ||
              Object.keys(data.user).length > 0)) ||
            data.email ||
            data.user_id
        );
        if (hasFlag && hasUser) {
          window.location.replace('/map.html');
        }
      })
      .catch(() => {
        // 未ログインまたはエラー時は通常のログイン画面を表示
      });

    const btn = document.getElementById('google-signin-btn');
    const spinner = document.getElementById('loading-spinner');

    if (btn) {
      btn.addEventListener('click', () => {
        if (spinner) {
          spinner.classList.remove('hidden');
        }
        btn.classList.add('opacity-90', 'pointer-events-none');
        window.location.href = '/api/auth/google/login.php';
      });
    }

    const appleBtn = document.getElementById('apple-signin-btn');
    const appleSpinner = document.getElementById('apple-loading-spinner');

    if (appleBtn) {
      appleBtn.addEventListener('click', () => {
        if (appleSpinner) {
          appleSpinner.classList.remove('hidden');
        }
        appleBtn.classList.add('opacity-90', 'pointer-events-none');
        window.location.href = '/api/auth/apple/login.php';
      });
    }
  }

  // お知らせバナー描画
  function renderAnnouncement(announcement, lang) {
    const slot = document.getElementById('lp-announcement-slot');
    if (!slot) return;

    if (!announcement || announcement.enabled !== true) {
      slot.classList.add('hidden');
      slot.replaceChildren();
      return;
    }

    const titleText = pickLocalized(announcement.title, lang);
    const bodyText = pickLocalized(announcement.body, lang);
    if (!titleText && !bodyText) {
      slot.classList.add('hidden');
      slot.replaceChildren();
      return;
    }

    const isWarning = announcement.type === 'warning';
    const card = document.createElement('div');
    card.className = isWarning
      ? 'rounded-lg border border-star/40 bg-amber-50 px-gutter-md py-gutter-sm flex flex-col gap-gutter-xs'
      : 'rounded-lg border border-light-primary/25 bg-light-primary-container/60 px-gutter-md py-gutter-sm flex flex-col gap-gutter-xs';

    const topRow = document.createElement('div');
    topRow.className = 'flex items-center justify-between gap-gutter-sm';

    const titleEl = document.createElement('p');
    titleEl.className = isWarning
      ? 'font-label text-label-md text-amber-900'
      : 'font-label text-label-md text-light-on-primary-container';
    titleEl.textContent = titleText || bodyText;
    topRow.appendChild(titleEl);

    if (typeof announcement.date === 'string' && announcement.date.trim() !== '') {
      const dateEl = document.createElement('span');
      dateEl.className = 'font-body text-label-sm text-light-on-surface-variant shrink-0 tabular-nums';
      dateEl.textContent = announcement.date.trim();
      topRow.appendChild(dateEl);
    }

    card.appendChild(topRow);

    if (titleText && bodyText) {
      const bodyEl = document.createElement('p');
      bodyEl.className = 'font-body text-body-sm text-light-on-surface text-pretty';
      bodyEl.textContent = bodyText;
      card.appendChild(bodyEl);
    }

    const safeHref = sanitizeLinkUrl(announcement.linkUrl);
    if (safeHref) {
      const linkEl = document.createElement('a');
      linkEl.href = safeHref;
      linkEl.className = 'self-start font-label text-label-sm text-light-primary hover:underline mt-0.5';
      linkEl.textContent = pickLocalized(announcement.linkLabel, lang) || '詳しく見る';
      card.appendChild(linkEl);
    }

    slot.replaceChildren(card);
    slot.classList.remove('hidden');
  }

  function buildUpdateEntryNode(entry, lang, options) {
    const { compactDivider, showAllHighlights } = options;
    const wrapper = document.createElement('article');
    wrapper.className = compactDivider
      ? 'pt-gutter-sm border-t border-light-outline-variant flex flex-col gap-gutter-xs'
      : 'flex flex-col gap-gutter-xs';

    const headerRow = document.createElement('div');
    headerRow.className = 'flex items-center justify-between gap-gutter-sm';

    const versionWrap = document.createElement('div');
    versionWrap.className = 'flex items-center gap-gutter-sm';

    const versionEl = document.createElement('span');
    versionEl.className = 'font-label text-label-md text-light-on-surface-variant tabular-nums';
    const verStr = typeof entry.version === 'string' ? entry.version : '';
    versionEl.textContent = `${UI_LABELS.versionPrefix[lang] || UI_LABELS.versionPrefix.ja}${verStr}`;
    versionWrap.appendChild(versionEl);

    if (entry.isNew === true) {
      const badge = document.createElement('span');
      badge.className =
        'inline-flex items-center px-2 py-0.5 rounded-full bg-light-primary-container text-light-on-primary-container font-label text-label-sm';
      badge.textContent = UI_LABELS.latestBadge[lang] || UI_LABELS.latestBadge.ja;
      versionWrap.appendChild(badge);
    }

    headerRow.appendChild(versionWrap);

    const dateText = pickLocalized(entry.date, lang);
    if (dateText) {
      const dateEl = document.createElement('span');
      dateEl.className = 'font-body text-body-sm text-light-on-surface-variant tabular-nums shrink-0';
      dateEl.textContent = dateText;
      headerRow.appendChild(dateEl);
    }

    wrapper.appendChild(headerRow);

    const summaryText = pickLocalized(entry.summary, lang);
    if (summaryText) {
      const summaryEl = document.createElement('p');
      summaryEl.className = compactDivider
        ? 'font-body text-body-sm text-light-on-surface-variant text-pretty'
        : 'font-body text-body-md text-light-on-surface text-pretty';
      summaryEl.textContent = summaryText;
      wrapper.appendChild(summaryEl);
    }

    if (showAllHighlights && Array.isArray(entry.highlights) && entry.highlights.length > 0) {
      const list = document.createElement('ul');
      list.className = 'mt-1 pl-4 list-disc space-y-1 text-body-sm text-light-on-surface-variant';
      for (const item of entry.highlights) {
        const itemText = pickLocalized(item, lang);
        if (!itemText) continue;
        const li = document.createElement('li');
        li.textContent = itemText;
        list.appendChild(li);
      }
      if (list.childNodes.length > 0) {
        wrapper.appendChild(list);
      }
    }

    return wrapper;
  }

  function renderUpdates(updates, lang) {
    const inlineContainer = document.getElementById('lp-updates-list');
    const modalContainer = document.getElementById('version-history-list');
    const list = Array.isArray(updates) ? updates : [];

    if (inlineContainer) {
      if (list.length === 0) {
        const emptyEl = document.createElement('p');
        emptyEl.className = 'font-body text-body-sm text-light-on-surface-variant';
        emptyEl.textContent = UI_LABELS.emptyUpdates[lang] || UI_LABELS.emptyUpdates.ja;
        inlineContainer.replaceChildren(emptyEl);
      } else {
        const nodes = [];
        nodes.push(
          buildUpdateEntryNode(list[0], lang, {
            compactDivider: false,
            showAllHighlights: true
          })
        );
        if (list[1]) {
          nodes.push(
            buildUpdateEntryNode(list[1], lang, {
              compactDivider: true,
              showAllHighlights: false
            })
          );
        }
        inlineContainer.replaceChildren(...nodes);
      }
    }

    if (modalContainer) {
      if (list.length === 0) {
        const emptyEl = document.createElement('p');
        emptyEl.className = 'font-body text-body-sm text-light-on-surface-variant';
        emptyEl.textContent = UI_LABELS.emptyUpdates[lang] || UI_LABELS.emptyUpdates.ja;
        modalContainer.replaceChildren(emptyEl);
      } else {
        const nodes = list.map((entry, idx) =>
          buildUpdateEntryNode(entry, lang, {
            compactDivider: idx > 0,
            showAllHighlights: true
          })
        );
        modalContainer.replaceChildren(...nodes);
      }
    }
  }

  function renderMeta(meta, lang) {
    if (!meta || typeof meta !== 'object') return;

    // スポット数は health 取得後にのみ表示する。
    // 取得前・取得失敗時は初期表示の「—」を維持し、古い件数を表示しない。
    if (liveSpotCount !== null) {
      applySpotCount(liveSpotCount, lang);
    }

    const providerText = pickLocalized(meta.provider, lang);
    if (providerText) {
      document.querySelectorAll('[data-lp-provider]').forEach((el) => {
        el.textContent = providerText;
      });
    }

    const ratingCfg = meta.rating;
    const stripGrid = document.getElementById('lp-info-strip-grid');
    const stripItem = document.getElementById('lp-rating-strip-item');
    const reviewsSection = document.getElementById('lp-reviews-section');
    const reviewsDivider = document.getElementById('lp-reviews-divider');

    if (ratingCfg && ratingCfg.enabled === false) {
      if (stripItem) stripItem.classList.add('hidden');
      if (stripGrid) {
        stripGrid.classList.remove('grid-cols-5');
        stripGrid.classList.add('grid-cols-4');
      }
      if (reviewsSection) reviewsSection.classList.add('hidden');
      if (reviewsDivider) reviewsDivider.classList.add('hidden');
      return;
    }

    if (stripItem) stripItem.classList.remove('hidden');
    if (stripGrid) {
      stripGrid.classList.remove('grid-cols-4');
      stripGrid.classList.add('grid-cols-5');
    }
    if (reviewsSection) reviewsSection.classList.remove('hidden');
    if (reviewsDivider) reviewsDivider.classList.remove('hidden');

    if (ratingCfg && typeof ratingCfg.score === 'string' && ratingCfg.score.trim() !== '') {
      const score = ratingCfg.score.trim();
      const stripScore = document.getElementById('lp-strip-rating-score');
      const mainScore = document.getElementById('lp-rating-score');
      if (stripScore) stripScore.textContent = score;
      if (mainScore) mainScore.textContent = score;
    }

    if (ratingCfg && Array.isArray(ratingCfg.bars) && ratingCfg.bars.length === 5) {
      const barsContainer = document.getElementById('lp-rating-bars');
      if (barsContainer) {
        const rowNodes = ratingCfg.bars.map((pct, idx) => {
          const starNum = 5 - idx;
          const clamped = Math.max(0, Math.min(100, Number(pct) || 0));

          const row = document.createElement('div');
          row.className = 'flex items-center gap-gutter-sm';

          const label = document.createElement('span');
          label.className = 'font-label text-label-sm text-light-on-surface-variant w-3 text-right tabular-nums';
          label.textContent = String(starNum);

          const track = document.createElement('div');
          track.className = 'flex-1 h-1.5 rounded-full bg-light-surface-container overflow-hidden';

          const fill = document.createElement('div');
          fill.className = 'h-full rounded-full bg-light-on-surface transition-all duration-300';
          fill.style.width = `${clamped}%`;

          track.appendChild(fill);
          row.appendChild(label);
          row.appendChild(track);
          return row;
        });
        barsContainer.replaceChildren(...rowNodes);
      }
    }
  }

  function renderReviews(reviews, lang) {
    const container = document.getElementById('lp-reviews-list');
    if (!container || !Array.isArray(reviews) || reviews.length === 0) return;

    const cards = reviews.map((rev) => {
      const article = document.createElement('article');
      article.className =
        'snap-start shrink-0 w-[290px] md:w-[320px] rounded-lg bg-light-surface-container p-gutter-lg flex flex-col gap-gutter-sm';

      const header = document.createElement('header');
      header.className = 'flex flex-col gap-gutter-xs';

      const topRow = document.createElement('div');
      topRow.className = 'flex items-center justify-between gap-gutter-sm';

      const titleEl = document.createElement('h3');
      titleEl.className = 'font-title text-title-md text-light-on-surface';
      titleEl.textContent = pickLocalized(rev.title, lang);

      const dateEl = document.createElement('span');
      dateEl.className = 'font-label text-label-sm text-light-on-surface-variant shrink-0';
      dateEl.textContent = pickLocalized(rev.dateLabel, lang);

      topRow.appendChild(titleEl);
      topRow.appendChild(dateEl);

      const metaRow = document.createElement('div');
      metaRow.className = 'flex items-center justify-between';

      const starsWrap = document.createElement('div');
      const starCount = Math.max(1, Math.min(5, Number(rev.rating) || 5));
      starsWrap.className = 'flex items-center gap-0.5 text-star';
      const starAria = UI_LABELS.starAria[lang] || UI_LABELS.starAria.ja;
      starsWrap.setAttribute('aria-label', starAria(starCount));
      for (let i = 0; i < starCount; i++) {
        starsWrap.appendChild(createStarSvg('w-3.5 h-3.5'));
      }

      const authorEl = document.createElement('span');
      authorEl.className = 'font-label text-label-sm text-light-on-surface-variant';
      authorEl.textContent = typeof rev.author === 'string' ? rev.author : '';

      metaRow.appendChild(starsWrap);
      metaRow.appendChild(authorEl);

      header.appendChild(topRow);
      header.appendChild(metaRow);

      const bodyWrap = document.createElement('div');
      const bodyEl = document.createElement('p');
      bodyEl.className = 'font-body text-body-sm text-light-on-surface text-pretty';
      bodyEl.textContent = pickLocalized(rev.body, lang);
      bodyWrap.appendChild(bodyEl);

      article.appendChild(header);
      article.appendChild(bodyWrap);
      return article;
    });

    container.replaceChildren(...cards);
  }

  function renderFeed(feed, lang) {
    if (!feed || typeof feed !== 'object') return;
    renderAnnouncement(feed.announcement, lang);
    renderMeta(feed.meta, lang);
    renderUpdates(feed.updates, lang);
    renderReviews(feed.reviews, lang);
  }

  function applySpotCount(spotCount, lang) {
    if (!Number.isFinite(spotCount) || spotCount <= 0) return;
    document.querySelectorAll('[data-lp-spot-count]').forEach((el) => {
      el.textContent = String(spotCount);
    });
    document.querySelectorAll('[data-lp-spot-area]').forEach((el) => {
      const formatter = UI_LABELS.spotArea[lang] || UI_LABELS.spotArea.ja;
      el.textContent = formatter(spotCount);
    });
  }

  function loadLiveSpotCount() {
    fetch('/api/health.php', {
      method: 'GET',
      cache: 'no-cache',
      headers: {
        Accept: 'application/json'
      }
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!data) return;
        const count = Number(data.spot_count);
        if (Number.isFinite(count) && count > 0) {
          liveSpotCount = count;
          applySpotCount(count, getCurrentLang());
        }
      })
      .catch(() => {
        // 取得できない場合は初期表示の「—」を維持（誤った件数を表示しない）
      });
  }

  function loadUpdatesFeed() {
    fetch('/data/lp-updates.json', {
      method: 'GET',
      cache: 'no-cache',
      headers: {
        Accept: 'application/json'
      }
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!data) return;
        cachedFeed = data;
        renderFeed(cachedFeed, getCurrentLang());
      })
      .catch(() => {
        // フォールバックの静的HTML表示を維持
      });
  }

  // モーダル制御
  function openModal(modalId) {
    const modal = document.getElementById(modalId);
    if (!modal) return;
    if (activeModal && activeModal !== modal) {
      closeModal(activeModal);
    }
    lastFocusedElement = document.activeElement;
    modal.classList.remove('hidden');
    modal.setAttribute('aria-hidden', 'false');
    document.body.classList.add('overflow-hidden');
    activeModal = modal;

    const closeBtn = modal.querySelector('[data-modal-close]');
    if (closeBtn && typeof closeBtn.focus === 'function') {
      closeBtn.focus();
    }
  }

  function closeModal(modal) {
    if (!modal) return;
    modal.classList.add('hidden');
    modal.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('overflow-hidden');
    if (activeModal === modal) {
      activeModal = null;
    }
    if (lastFocusedElement && typeof lastFocusedElement.focus === 'function') {
      lastFocusedElement.focus();
      lastFocusedElement = null;
    }
  }

  function initModals() {
    const historyBtn = document.getElementById('btn-version-history');
    if (historyBtn) {
      historyBtn.addEventListener('click', () => {
        openModal('version-history-modal');
      });
    }

    document.querySelectorAll('[data-modal-close]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const modal = btn.closest('[role="dialog"]');
        closeModal(modal);
      });
    });

    document.querySelectorAll('[data-modal-backdrop]').forEach((backdrop) => {
      backdrop.addEventListener('click', () => {
        const modal = backdrop.closest('[role="dialog"]');
        closeModal(modal);
      });
    });

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && activeModal) {
        closeModal(activeModal);
      }
    });
  }

  // PWA ホーム画面に追加 & アプリ共有
  function updateInstallButtonState(isStandalone, lang) {
    const installBtn = document.getElementById('btn-install-pwa');
    const installLabelEl = document.getElementById('btn-install-pwa-label');
    if (!installBtn || !installLabelEl) return;

    if (isStandalone) {
      installLabelEl.textContent = UI_LABELS.installedLabel[lang] || UI_LABELS.installedLabel.ja;
      installBtn.classList.remove('bg-light-primary', 'text-light-on-primary');
      installBtn.classList.add('bg-light-surface-container', 'text-light-on-surface-variant');
      installBtn.setAttribute('aria-disabled', 'true');
    } else {
      installLabelEl.textContent = UI_LABELS.installLabel[lang] || UI_LABELS.installLabel.ja;
      installBtn.classList.add('bg-light-primary', 'text-light-on-primary');
      installBtn.classList.remove('bg-light-surface-container', 'text-light-on-surface-variant');
      installBtn.removeAttribute('aria-disabled');
    }
  }

  function isStandaloneMode() {
    return (
      (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
      window.navigator.standalone === true
    );
  }

  function initPwaAndShare() {
    const installBtn = document.getElementById('btn-install-pwa');
    const shareBtn = document.getElementById('btn-share-app');

    updateInstallButtonState(isStandaloneMode(), getCurrentLang());

    window.addEventListener('beforeinstallprompt', (event) => {
      event.preventDefault();
      deferredInstallPrompt = event;
    });

    window.addEventListener('appinstalled', () => {
      deferredInstallPrompt = null;
      updateInstallButtonState(true, getCurrentLang());
    });

    if (installBtn) {
      installBtn.addEventListener('click', async () => {
        if (isStandaloneMode()) {
          showToast(UI_LABELS.installedLabel[getCurrentLang()] || UI_LABELS.installedLabel.ja);
          return;
        }
        if (deferredInstallPrompt) {
          const promptEvent = deferredInstallPrompt;
          deferredInstallPrompt = null;
          try {
            await promptEvent.prompt();
            const choice = await promptEvent.userChoice;
            if (choice && choice.outcome === 'accepted') {
              updateInstallButtonState(true, getCurrentLang());
            }
          } catch (_) {
            openModal('pwa-install-modal');
          }
          return;
        }
        openModal('pwa-install-modal');
      });
    }

    if (shareBtn) {
      shareBtn.addEventListener('click', async () => {
        const lang = getCurrentLang();
        const shareUrl = `${window.location.origin}/`;
        const title = UI_LABELS.shareTitle[lang] || UI_LABELS.shareTitle.ja;
        const text = UI_LABELS.shareText[lang] || UI_LABELS.shareText.ja;

        if (navigator.share) {
          try {
            await navigator.share({ title, text, url: shareUrl });
            return;
          } catch (err) {
            if (err && err.name === 'AbortError') return;
          }
        }

        try {
          if (navigator.clipboard && navigator.clipboard.writeText) {
            await navigator.clipboard.writeText(shareUrl);
            showToast(UI_LABELS.shareCopied[lang] || UI_LABELS.shareCopied.ja);
            return;
          }
        } catch (_) {
          // fallback below
        }

        try {
          const temp = document.createElement('textarea');
          temp.value = shareUrl;
          temp.setAttribute('readonly', '');
          temp.style.position = 'fixed';
          temp.style.opacity = '0';
          document.body.appendChild(temp);
          temp.select();
          const copied = document.execCommand('copy');
          document.body.removeChild(temp);
          showToast(
            copied
              ? UI_LABELS.shareCopied[lang] || UI_LABELS.shareCopied.ja
              : UI_LABELS.shareFailed[lang] || UI_LABELS.shareFailed.ja
          );
        } catch (_) {
          showToast(UI_LABELS.shareFailed[lang] || UI_LABELS.shareFailed.ja);
        }
      });
    }
  }

  function initLanguageSync() {
    document.addEventListener('change', (event) => {
      if (!event.target || !event.target.matches('[data-language]')) return;
      const nextLang = normalizeLang(event.target.value);
      window.requestAnimationFrame(() => {
        updateInstallButtonState(isStandaloneMode(), nextLang);
        if (cachedFeed) {
          renderFeed(cachedFeed, nextLang);
        }
      });
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    initAuthFlow();
    initModals();
    initPwaAndShare();
    initLanguageSync();
    loadUpdatesFeed();
    loadLiveSpotCount();
  });
})();
