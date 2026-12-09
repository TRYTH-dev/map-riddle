<?php
declare(strict_types=1);

session_start();
header('Content-Type: application/json; charset=utf-8');

require_once __DIR__ . '/config/db.php';

try {
    $pdo = getDbConnection();

    // 1. ユーザーIDの特定（email最優先 → セッションID → GETパラメータ）
    $userId = null;
    $email = $_SESSION['user']['email'] ?? $_SESSION['email'] ?? null;
    if (!empty($email)) {
        $stmtU = $pdo->prepare('SELECT id FROM users WHERE email = :email LIMIT 1');
        $stmtU->execute([':email' => trim((string)$email)]);
        $uRow = $stmtU->fetch();
        if ($uRow && isset($uRow['id'])) {
            $userId = (int)$uRow['id'];
            $_SESSION['user_id'] = $userId;
        }
    }

    if ($userId === null) {
        foreach ([
            $_SESSION['user']['id'] ?? null,
            $_SESSION['user_id'] ?? null,
            $_SESSION['id'] ?? null,
        ] as $candidateId) {
            if ($candidateId !== null && $candidateId !== '' && is_numeric($candidateId) && (int)$candidateId > 0) {
                $userId = (int)$candidateId;
                break;
            }
        }
    }

    if ($userId === null && !empty($_GET['user_id']) && is_numeric($_GET['user_id']) && (int)$_GET['user_id'] > 0) {
        $userId = (int)$_GET['user_id'];
    }

    if ($userId === null && !empty($_GET['email'])) {
        $stmtU = $pdo->prepare('SELECT id FROM users WHERE email = :email LIMIT 1');
        $stmtU->execute([':email' => trim((string)$_GET['email'])]);
        $uRow = $stmtU->fetch();
        if ($uRow && isset($uRow['id'])) {
            $userId = (int)$uRow['id'];
        }
    }

    // 2. スポット＆クイズ一覧の取得（spots.category をエリア名として使用）
    $rows = $pdo->query("
        SELECT
            s.id AS spot_id,
            s.name AS spot_name,
            s.category AS area_name,
            q.id AS quiz_id,
            q.question_order,
            q.question_text
        FROM spots s
        LEFT JOIN quizzes q ON s.id = q.spot_id
        ORDER BY s.id ASC, q.question_order ASC
    ")->fetchAll();

    // 3. quiz_logs からユーザーの解答履歴を取得
    $quizLogsByQuiz = []; // [quiz_id => list of log rows]
    if ($userId) {
        $stmtL = $pdo->prepare("
            SELECT quiz_id, is_correct, score_earned, answered_at
            FROM quiz_logs
            WHERE user_id = ?
            ORDER BY answered_at ASC, id ASC
        ");
        $stmtL->execute([$userId]);
        foreach ($stmtL->fetchAll() as $log) {
            $qid = (int)$log['quiz_id'];
            $quizLogsByQuiz[$qid][] = $log;
        }
    }

    // 4. エリア・スポット単位にグルーピング
    $areasMap = [];
    foreach ($rows as $row) {
        $areaName = $row['area_name'] ?: '神戸観光エリア';
        $spotId   = (int)$row['spot_id'];

        if (!isset($areasMap[$areaName])) {
            $areasMap[$areaName] = [
                'area_name' => $areaName,
                'spots'     => [],
            ];
        }
        if (!isset($areasMap[$areaName]['spots'][$spotId])) {
            $areasMap[$areaName]['spots'][$spotId] = [
                'spot_id'   => $spotId,
                'spot_name' => $row['spot_name'],
                'quizzes'   => [],
            ];
        }

        if ($row['quiz_id'] !== null) {
            $qid = (int)$row['quiz_id'];
            $logs = $quizLogsByQuiz[$qid] ?? [];
            $answered = count($logs) > 0;
            $isCorrect = false;
            $bestEarned = 0;
            $lastDate = null;

            foreach ($logs as $lg) {
                if ((int)$lg['is_correct'] === 1) {
                    $isCorrect = true;
                }
                if ((int)$lg['score_earned'] > $bestEarned) {
                    $bestEarned = (int)$lg['score_earned'];
                }
                if (!empty($lg['answered_at'])) {
                    $lastDate = $lg['answered_at'];
                }
            }

            $areasMap[$areaName]['spots'][$spotId]['quizzes'][] = [
                'quiz_id'        => $qid,
                'question_order' => (int)$row['question_order'],
                'question_text'  => $row['question_text'],
                'answered'       => $answered,
                'is_correct'     => $isCorrect,
                'attempt_count'  => count($logs),
                'best_earned'    => $bestEarned,
                'last_date'      => $lastDate,
            ];
        }
    }

    // 5. スポット・エリア単位の集計（得点・達成回数・受験回数・達成率）
    $areas = [];
    $areaIndex = 1;
    foreach ($areasMap as $area) {
        $spotsList = [];
        $areaTotalQuizzes = 0;
        $areaCorrectQuizzes = 0;
        $areaLatestDate = null;

        foreach ($area['spots'] as $sp) {
            $qTotal = count($sp['quizzes']);
            $qCorrect = 0;
            $qAnswered = 0;
            $spotLastDate = null;
            $maxAttempts = 0;
            $minCorrectAttempts = null;
            $sumBestEarned = 0;

            foreach ($sp['quizzes'] as $q) {
                $qid = $q['quiz_id'];
                $logs = $quizLogsByQuiz[$qid] ?? [];

                if ($q['answered']) {
                    $qAnswered++;
                }
                if ($q['is_correct']) {
                    $qCorrect++;
                }
                if ($q['attempt_count'] > $maxAttempts) {
                    $maxAttempts = $q['attempt_count'];
                }
                $sumBestEarned += $q['best_earned'];

                // この問題を正解した回数
                $correctTimes = 0;
                foreach ($logs as $lg) {
                    if ((int)$lg['is_correct'] === 1) {
                        $correctTimes++;
                    }
                }
                if ($minCorrectAttempts === null || $correctTimes < $minCorrectAttempts) {
                    $minCorrectAttempts = $correctTimes;
                }

                if ($q['last_date'] && (!$spotLastDate || $q['last_date'] > $spotLastDate)) {
                    $spotLastDate = $q['last_date'];
                }
            }

            // 得点：score_earned が記録されていればその合計（上限100）、0の場合は正答割合から100点換算
            $score = $sumBestEarned > 0
                ? min(100, $sumBestEarned)
                : ($qTotal > 0 ? (int)round(($qCorrect / $qTotal) * 100) : 0);

            $passed = ($qTotal > 0 && $qCorrect === $qTotal);
            $takenCount = $maxAttempts;
            $achievedCount = ($qTotal > 0 && $minCorrectAttempts !== null) ? $minCorrectAttempts : 0;

            $areaTotalQuizzes += $qTotal;
            $areaCorrectQuizzes += $qCorrect;

            if ($spotLastDate && (!$areaLatestDate || $spotLastDate > $areaLatestDate)) {
                $areaLatestDate = $spotLastDate;
            }

            $spotsList[] = [
                'spot_id'        => $sp['spot_id'],
                'spot_name'      => $sp['spot_name'],
                'quizzes'        => $sp['quizzes'],
                'total_count'    => $qTotal,
                'correct_count'  => $qCorrect,
                'answered_count' => $qAnswered,
                'score'          => $score,
                'passed'         => $passed,
                'achieved_count' => $achievedCount,
                'taken_count'    => $takenCount,
                'last_date'      => $spotLastDate ? date('Y/m/d', strtotime($spotLastDate)) : null,
            ];
        }

        $rate = $areaTotalQuizzes > 0 ? (int)round(($areaCorrectQuizzes / $areaTotalQuizzes) * 100) : 0;

        $areas[] = [
            'area_num'        => $areaIndex++,
            'area_name'       => $area['area_name'],
            'total_quizzes'   => $areaTotalQuizzes,
            'correct_quizzes' => $areaCorrectQuizzes,
            'rate'            => $rate,
            'last_date'       => $areaLatestDate ? date('Y/m/d', strtotime($areaLatestDate)) : null,
            'spots'           => $spotsList,
        ];
    }

    echo json_encode([
        'status'    => 'ok',
        'logged_in' => (bool)$userId,
        'user_id'   => $userId,
        'areas'     => $areas,
    ], JSON_UNESCAPED_UNICODE);
} catch (Throwable $e) {
    error_log('mypage_progress error: ' . $e->getMessage());
    http_response_code(500);
    echo json_encode([
        'status' => 'error',
        'error'  => 'Query or processing failed',
        'detail' => $e->getMessage(),
    ], JSON_UNESCAPED_UNICODE);
}
