<?php
declare(strict_types=1);

const FIRST_CLEAR_BONUS_COINS = 50;

session_start();
header('Content-Type: application/json; charset=utf-8');


// 1. JSONデータの受け取りと検証
$data = json_decode(file_get_contents('php://input'), true);

if (!$data || !isset($data['spot_id'], $data['answers']) || !is_array($data['answers'])) {
    http_response_code(400);
    echo json_encode(['status' => 'error', 'message' => '送信データが不正です'], JSON_UNESCAPED_UNICODE);
    exit;
}

$spotId = (int)$data['spot_id'];
$answers = $data['answers'];

// 2. DB接続（正規設定）
require_once __DIR__ . '/config/db.php';
require_once __DIR__ . '/lib/geo.php';
require_once __DIR__ . '/lib/progress.php';
require_once __DIR__ . '/lib/bonus.php';

try {
    $pdo = getDbConnection();

    // 3. get_user_badges.php と同じルールで正規の user_id を解決（email 最優先）
    $userId = null;
    $email = $_SESSION['user']['email'] ?? $_SESSION['email'] ?? null;

    if (!empty($email)) {
        $uStmt = $pdo->prepare('SELECT id FROM users WHERE email = :email LIMIT 1');
        $uStmt->execute([':email' => trim((string)$email)]);
        $userRow = $uStmt->fetch();
        if ($userRow && isset($userRow['id'])) {
            $userId = (int)$userRow['id'];
            $_SESSION['user_id'] = $userId;
        }
    }

    if ($userId === null) {
        foreach ([
            $_SESSION['user']['id'] ?? null,
            $_SESSION['user_id'] ?? null,
            $_SESSION['id'] ?? null,
        ] as $candidateUserId) {
            if (
                $candidateUserId !== null &&
                $candidateUserId !== '' &&
                ctype_digit((string)$candidateUserId) &&
                (int)$candidateUserId > 0 &&
                (int)$candidateUserId < 2147483647
            ) {
                $userId = (int)$candidateUserId;
                break;
            }
        }
    }

    // 3-2. サーバー側GPS位置検証（未ログインでも400/403を先に判定。管理者 tryth.dev@gmail.com のみスキップ）
    $sessionEmail = strtolower(trim((string)$email));
    // ステージング専用デバッグモードが ON のアカウントも距離判定をスキップする。
    // debugIsOn() は本番ホスト・本番 DB では常に false になる（lib/debug_guard.php 参照）。
    require_once __DIR__ . '/lib/debug_guard.php';
    $debugBypass = ($userId !== null) && debugIsOn($pdo, $userId);
    if ($debugBypass) {
        debugAudit($pdo, $userId, 'radius_bypass', 'spot:' . $spotId, null);
    }
    if ($sessionEmail !== 'tryth.dev@gmail.com' && !$debugBypass) {
        if (!isset($data['lat'], $data['lng']) || !is_numeric($data['lat']) || !is_numeric($data['lng'])) {
            http_response_code(400);
            echo json_encode(['status' => 'error', 'message' => 'location required'], JSON_UNESCAPED_UNICODE);
            exit;
        }
        $userLat = (float)$data['lat'];
        $userLng = (float)$data['lng'];
        if (
            !is_finite($userLat) || !is_finite($userLng) ||
            $userLat < -90.0 || $userLat > 90.0 ||
            $userLng < -180.0 || $userLng > 180.0
        ) {
            http_response_code(400);
            echo json_encode(['status' => 'error', 'message' => 'location required'], JSON_UNESCAPED_UNICODE);
            exit;
        }

        $stmtSpot = $pdo->prepare("
            SELECT latitude, longitude, checkin_radius_m
            FROM spots
            WHERE id = :spot_id
            LIMIT 1
        ");
        $stmtSpot->execute([':spot_id' => $spotId]);
        $spotRow = $stmtSpot->fetch();
        if (!$spotRow) {
            http_response_code(400);
            echo json_encode(['status' => 'error', 'message' => 'spot not found'], JSON_UNESCAPED_UNICODE);
            exit;
        }

        $baseRadius = (isset($spotRow['checkin_radius_m']) && is_numeric($spotRow['checkin_radius_m']) && (float)$spotRow['checkin_radius_m'] > 0.0)
            ? (float)$spotRow['checkin_radius_m']
            : 50.0;
        if ($userId !== null) {
            $radiusInfo = progressResolveRadiusForSubmit($pdo, $userId, $spotId, $baseRadius);
            $effectiveRadius = (float)$radiusInfo['radius_m'];
            if ($radiusInfo['effect_id'] !== null) {
                progressMarkEffectUsedForSubmit($pdo, (int)$radiusInfo['effect_id'], (bool)$radiusInfo['via_snapshot']);
            }
        } else {
            $effectiveRadius = $baseRadius;
        }

        $distanceMeters = calculateDistanceMeters(
            $userLat,
            $userLng,
            (float)$spotRow['latitude'],
            (float)$spotRow['longitude']
        );
        if ($distanceMeters > $effectiveRadius) {
            http_response_code(403);
            echo json_encode(['status' => 'error', 'message' => 'out of range'], JSON_UNESCAPED_UNICODE);
            exit;
        }
    }

    if ($userId !== null) {
        $pdo->beginTransaction();
    }

    // quiz_id から正解番号・解説を取得するステートメント（spot_id 一致も確認）
    $stmtGetQuiz = $pdo->prepare("
        SELECT id, question_order, correct_choice, explanation
        FROM quizzes
        WHERE id = :quiz_id AND spot_id = :spot_id
        LIMIT 1
    ");

    // quiz_id 補完用ステートメント（spot_id と question_order から検索）
    $stmtFindQuiz = $pdo->prepare("
        SELECT id, question_order, correct_choice, explanation
        FROM quizzes
        WHERE spot_id = :spot_id AND question_order = :question_order
        LIMIT 1
    ");

    // スポットのクイズ総数を取得
    $stmtTotal = $pdo->prepare("
        SELECT COUNT(*) AS total
        FROM quizzes
        WHERE spot_id = :spot_id
    ");
    $stmtTotal->execute([':spot_id' => $spotId]);
    $totalSpotQuizzes = (int)($stmtTotal->fetch()['total'] ?? 0);
    $scorePerCorrect = $totalSpotQuizzes > 0 ? (int)round(100 / $totalSpotQuizzes) : 0;

    // 4. 解答履歴を quiz_logs に登録（正誤・score_earnedはサーバー側で再計算）
    $stmtLog = $pdo->prepare("
        INSERT INTO quiz_logs
            (user_id, quiz_id, selected_choice, is_correct, score_earned)
        VALUES
            (:user_id, :quiz_id, :selected_choice, :is_correct, :score_earned)
    ");

    $savedCount = 0;
    $evaluatedCount = 0;
    $allCorrect = true;
    $correctQuizIds = [];
    $results = [];

    // 今回の回答を記録する前に、スポット内の回答履歴とヒント使用履歴を確認する。
    $firstAttempt = false;
    $noHint = false;
    if ($userId !== null) {
        $stmtAttempts = $pdo->prepare('SELECT COUNT(*) FROM quiz_logs l
            JOIN quizzes q ON q.id = l.quiz_id WHERE l.user_id = ? AND q.spot_id = ?');
        $stmtAttempts->execute([$userId, $spotId]);
        $firstAttempt = (int)$stmtAttempts->fetchColumn() === 0;

        $stmtHints = $pdo->prepare('SELECT COUNT(*) FROM quiz_hint_uses h
            JOIN quizzes q ON q.id = h.quiz_id WHERE h.user_id = ? AND q.spot_id = ?');
        $stmtHints->execute([$userId, $spotId]);
        $noHint = (int)$stmtHints->fetchColumn() === 0;
    }

    foreach ($answers as $ans) {
        $quizId = isset($ans['quiz_id']) && (int)$ans['quiz_id'] > 0 ? (int)$ans['quiz_id'] : null;
        $questionOrder = (int)($ans['question_order'] ?? 0);
        $quizRow = null;

        if ($quizId !== null) {
            $stmtGetQuiz->execute([
                ':quiz_id' => $quizId,
                ':spot_id' => $spotId,
            ]);
            $quizRow = $stmtGetQuiz->fetch() ?: null;
        }
        if (!$quizRow && $questionOrder > 0) {
            $stmtFindQuiz->execute([
                ':spot_id' => $spotId,
                ':question_order' => $questionOrder,
            ]);
            $quizRow = $stmtFindQuiz->fetch() ?: null;
        }

        if (!$quizRow || !isset($quizRow['id'], $quizRow['correct_choice'])) {
            error_log(sprintf(
                'save_quiz_result: quiz not found (spot_id=%d, quiz_id=%s, question_order=%d)',
                $spotId,
                $quizId !== null ? (string)$quizId : 'null',
                $questionOrder
            ));
            $allCorrect = false;
            continue;
        }

        $resolvedQuizId = (int)$quizRow['id'];
        $dbCorrectChoice = (int)$quizRow['correct_choice'];
        $selectedChoice = (int)($ans['selected_choice'] ?? 0);
        $isCorrect = ($selectedChoice === $dbCorrectChoice) ? 1 : 0;
        $scoreEarned = ($isCorrect === 1) ? $scorePerCorrect : 0;
        $evaluatedCount++;

        if ($isCorrect === 1) {
            $correctQuizIds[$resolvedQuizId] = true;
        } else {
            $allCorrect = false;
        }

        if ($userId !== null) {
            $stmtLog->execute([
                ':user_id'         => $userId,
                ':quiz_id'         => $resolvedQuizId,
                ':selected_choice' => $selectedChoice,
                ':is_correct'      => $isCorrect,
                ':score_earned'    => $scoreEarned,
            ]);
            $savedCount++;
        }

        $results[] = [
            'quiz_id'        => $resolvedQuizId,
            'question_order' => (int)($quizRow['question_order'] ?? $questionOrder),
            'is_correct'     => ($isCorrect === 1),
            'correct_choice' => $dbCorrectChoice,
            'explanation'    => (string)($quizRow['explanation'] ?? ''),
        ];
    }

    // サーバー側再計算：全解答が正解かつスポット内の全クイズに解答している場合のみクリア
    $isCleared = ($totalSpotQuizzes > 0 && $evaluatedCount > 0 && $allCorrect && count($correctQuizIds) === $totalSpotQuizzes);

    // アカウント未連携（未ログイン）の場合はDBへ保存しない
    if ($userId === null) {
        echo json_encode([
            'status'      => 'guest',
            'logged_in'   => false,
            'message'     => 'アカウント未連携のためDBには保存されませんでした',
            'saved_count' => 0,
            'is_cleared'  => $isCleared,
            'results'     => $results,
        ], JSON_UNESCAPED_UNICODE);
        exit;
    }

    // 5. 全問正解（クリア）なら user_badges にバッジを登録（重複時はスキップ）
    if ($isCleared) {
        $stmtBadge = $pdo->prepare("
            INSERT IGNORE INTO user_badges (user_id, spot_id)
            VALUES (:user_id, :spot_id)
        ");
        $stmtBadge->execute([
            ':user_id' => $userId,
            ':spot_id' => $spotId,
        ]);
    }

    // 6. XP・レベル・コイン・報酬のサーバー側付与
    progressEnsure($pdo, $userId);
    $stmtProgressLock = $pdo->prepare('SELECT level FROM user_progress WHERE user_id = :user_id LIMIT 1 FOR UPDATE');
    $stmtProgressLock->execute([':user_id' => $userId]);
    $progressLockRow = $stmtProgressLock->fetch();
    $oldLevel = $progressLockRow ? max(1, (int)$progressLockRow['level']) : 1;

    $boost = progressBoostMultiplierForSubmit($pdo, $userId);
    $quizXp = ($boost === 1.0) ? 30 : (int)ceil(30 * $boost);
    $spotClearXp = ($boost === 1.0) ? 50 : (int)ceil(50 * $boost);

    $xpGained = 0;
    $rewardCoins = 0;
    $firstClearBonus = 0;
    $rewardItemsMap = [];
    $bonuses = [];
    $newlyUnlocked = [];

    foreach (array_keys($correctQuizIds) as $correctQuizId) {
        $xpGained += progressAwardXp($pdo, $userId, 'quiz_correct', $spotId, (int)$correctQuizId, $quizXp);
    }

    if ($isCleared) {
        $spotClearAwarded = progressAwardXp($pdo, $userId, 'spot_clear', $spotId, 0, $spotClearXp);
        $xpGained += $spotClearAwarded;

        if ($spotClearAwarded > 0) {
            $stmtClearCount = $pdo->prepare("
                SELECT COUNT(*)
                FROM xp_events
                WHERE user_id = :user_id AND event_type = 'spot_clear'
            ");
            $stmtClearCount->execute([':user_id' => $userId]);
            $clearedCount = (int)$stmtClearCount->fetchColumn();

            foreach (progressAchievementThresholds() as $threshold => $thresholdXp) {
                if ($clearedCount >= $threshold) {
                    $xpGained += progressAwardXp($pdo, $userId, 'achievement', $threshold, 0, $thresholdXp);
                }
            }

            progressGrantCoins($pdo, $userId, 10, 'spot_clear', $spotId);
            $rewardCoins += 10;

            if ($sessionEmail !== 'tryth.dev@gmail.com' && !$debugBypass) {
                // 同時クリアでも主キーを取得した1件だけに付与。退会後も再配布しない。
                $claim = $pdo->prepare('INSERT IGNORE INTO spot_first_clears (spot_id) VALUES (?)');
                $claim->execute([$spotId]);
                if ($claim->rowCount() === 1) {
                    $firstClearBonus = FIRST_CLEAR_BONUS_COINS;
                    progressGrantCoins($pdo, $userId, $firstClearBonus, 'spot_first_clear', $spotId);
                    $rewardCoins += $firstClearBonus;
                }
            }

            $bonuses = bonusEvaluateOnClear($pdo, $userId, $spotId, [
                'firstAttempt' => $firstAttempt,
                'noHint' => $noHint,
            ]);
            foreach ($bonuses as $bonus) {
                $xpGained += $bonus['xp'];
                $rewardCoins += $bonus['coins'];
                foreach ($bonus['items'] as $item) {
                    $code = $item['code'];
                    $rewardItemsMap[$code] = ($rewardItemsMap[$code] ?? 0) + $item['quantity'];
                }
            }
        }
    }

    $stmtXpTotal = $pdo->prepare('SELECT xp_total FROM user_progress WHERE user_id = :user_id LIMIT 1');
    $stmtXpTotal->execute([':user_id' => $userId]);
    $xpTotal = (int)$stmtXpTotal->fetchColumn();

    $newLevel = progressCappedLevel($pdo, $xpTotal);
    $levelUp = ($newLevel > $oldLevel);
    $finalLevel = max($oldLevel, $newLevel);

    if ($levelUp) {
        $stmtUpdateLevel = $pdo->prepare('UPDATE user_progress SET level = :level WHERE user_id = :user_id');
        $stmtUpdateLevel->execute([
            ':level'   => $finalLevel,
            ':user_id' => $userId,
        ]);

        $lvlRewards = progressApplyLevelUps($pdo, $userId, $oldLevel, $finalLevel);
        $rewardCoins += (int)$lvlRewards['coins'];
        foreach ($lvlRewards['items'] as $itemCode => $itemQty) {
            $rewardItemsMap[$itemCode] = ($rewardItemsMap[$itemCode] ?? 0) + (int)$itemQty;
        }
        foreach ($lvlRewards['avatars'] as $avatarCode) {
            $newlyUnlocked[] = $avatarCode;
        }
    }

    $badgeAvatars = progressCheckBadgeAvatars($pdo, $userId);
    foreach ($badgeAvatars as $avatarCode) {
        $newlyUnlocked[] = $avatarCode;
    }
    $newlyUnlocked = array_values(array_unique($newlyUnlocked));

    $itemNameMap = progressGetItemNameMap($pdo, array_keys($rewardItemsMap));
    $rewardItems = [];
    foreach ($rewardItemsMap as $itemCode => $itemQty) {
        $rewardItems[] = [
            'code'     => $itemCode,
            'name'     => $itemNameMap[$itemCode] ?? $itemCode,
            'quantity' => $itemQty,
        ];
    }

    // 表示用には重複防止キーから箇所数・日数だけを取り出す。
    $rewardBonuses = [];
    foreach ($bonuses as $bonus) {
        if (in_array($bonus['code'], ['daily_spots', 'streak'], true)) {
            $bonus['ref'] = (int)explode(':', $bonus['ref'], 2)[1];
        } elseif (in_array($bonus['code'], ['no_hint_clear', 'first_try_clear'], true)) {
            $bonus['ref'] = '';
        }
        foreach ($bonus['items'] as $index => $item) {
            $code = $item['code'];
            $bonus['items'][$index] = [
                'code' => $code,
                'name' => $itemNameMap[$code] ?? $code,
                'quantity' => $item['quantity'],
            ];
        }
        $rewardBonuses[] = $bonus;
    }

    $pdo->commit();

    echo json_encode([
        'status'         => 'success',
        'logged_in'      => true,
        'user_id'        => $userId,
        'saved_count'    => $savedCount,
        'is_cleared'     => $isCleared,
        'results'        => $results,
        'xp_gained'      => $xpGained,
        'xp_total'       => $xpTotal,
        'level'          => $finalLevel,
        'level_up'       => $levelUp,
        'rewards'        => [
            'coins'   => $rewardCoins,
            'first_clear_bonus_coins' => $firstClearBonus,
            'items'   => $rewardItems,
            'bonuses' => $rewardBonuses,
            'avatars' => $newlyUnlocked,
        ],
        'newly_unlocked' => $newlyUnlocked,
    ], JSON_UNESCAPED_UNICODE);

} catch (Throwable $e) {
    if (isset($pdo) && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    http_response_code(500);
    echo json_encode([
        'status'  => 'error',
        'message' => 'DB保存エラー: ' . $e->getMessage()
    ], JSON_UNESCAPED_UNICODE);
}