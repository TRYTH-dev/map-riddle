<?php
declare(strict_types=1);

function renderAdminNav(string $current, ?array $user): void
{
    $pages = [
        'spot' => 'スポット管理',
        'notify' => 'お知らせ・プッシュ管理',
        'partner' => 'パートナー管理',
    ];
    ?>
    <style>
    .tryth-admin-nav, .tryth-admin-nav > div {
        display: flex; align-items: center; flex-wrap: wrap; gap: 4px;
    }
    .tryth-admin-nav {
        background: white; color: #475569; border-bottom: 1px solid #e2e8f0;
        padding: 6px 12px; font-size: 13px; overflow-wrap: anywhere;
    }
    .tryth-admin-nav > div { margin-left: auto; }
    .tryth-admin-nav a {
        color: #334155; background: transparent; padding: 5px 8px;
        border-radius: 6px; text-decoration: none;
    }
    .tryth-admin-nav a:hover, .tryth-admin-nav a[aria-current] {
        color: #115e59; background: #ccfbf1;
    }
    .tryth-admin-nav a[aria-current] { font-weight: 700; }
    </style>
    <nav class="tryth-admin-nav" aria-label="管理メニュー">
        <?php foreach ($pages as $key => $label): ?>
            <a href="<?= $key ?>_admin.php"<?= $key === $current ? ' aria-current="page"' : '' ?>><?= $label ?></a>
        <?php endforeach; ?>
        <div>
            <?php if (!empty($user['email'])): ?>
                <span><?= htmlspecialchars($user['email'], ENT_QUOTES, 'UTF-8') ?></span>
            <?php endif; ?>
            <a href="api/auth/google/login.php?return_to=<?= rawurlencode($_SERVER['REQUEST_URI']) ?>">アカウント切替</a>
            <a href="api/auth/logout.php">ログアウト</a>
        </div>
    </nav>
    <?php
}
