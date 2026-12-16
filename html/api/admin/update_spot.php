<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

require_once dirname(__DIR__) . '/config/db.php';
require_once dirname(__DIR__) . '/lib/admin_guard.php';

/**
 * JSON レスポンスを出力して終了する。
 *
 * @param array<string, mixed> $payload
 */
function updateSpotRespondJson(array $payload, int $status): void
{
    http_response_code($status);
    echo json_encode($payload, JSON_UNESCAPED_UNICODE);
    exit;
}

/**
 * UTF-8 の文字数を取得する。
 */
function updateSpotUtf8Len(string $value): int
{
    if (function_exists('mb_strlen')) {
        return mb_strlen($value, 'UTF-8');
    }
    $count = preg_match_all('/./us', $value);
    return is_int($count) ? $count : strlen($value);
}

/**
 * UTF-8 の部分文字列を取得する。
 */
function updateSpotUtf8Substr(string $value, int $start, int $length): string
{
    if (function_exists('mb_substr')) {
        return mb_substr($value, $start, $length, 'UTF-8');
    }
    $chars = preg_split('//u', $value, -1, PREG_SPLIT_NO_EMPTY);
    if (!is_array($chars)) {
        return substr($value, $start, $length);
    }
    return implode('', array_slice($chars, $start, $length));
}

/**
 * DB上の現在値が「もともと空」（NULL または trim 後が空文字）か判定する。
 */
function updateSpotIsEmptyValue(mixed $value): bool
{
    return $value === null || trim((string)$value) === '';
}

/**
 * テキスト項目の入力検証と既存値フォールバックを解決する。
 *
 * @param array<int, string> $errors
 */
function updateSpotResolveTextField(
    string $input,
    bool $allowEmptyIfOriginallyEmpty,
    mixed $existingValue,
    ?int $maxLen,
    string $errorMessage,
    array &$errors
): ?string {
    if ($input === '') {
        if ($allowEmptyIfOriginallyEmpty && updateSpotIsEmptyValue($existingValue)) {
            return $existingValue === null ? null : (string)$existingValue;
        }
        $errors[] = $errorMessage;
        return $input;
    }

    if ($maxLen !== null && updateSpotUtf8Len($input) > $maxLen) {
        $errors[] = $errorMessage;
    }

    return $input;
}

/**
 * information_schema.columns で必要カラムが存在するか確認する。
 */
function updateSpotVerifySchema(PDO $pdo): bool
{
    $stmtQuiz = $pdo->query("
        SELECT COUNT(*)
        FROM information_schema.columns
        WHERE table_schema = DATABASE()
          AND table_name = 'quizzes'
          AND column_name = 'source_url'
    ");
    if ((int)$stmtQuiz->fetchColumn() < 1) {
        error_log('update_spot.php error: quizzes.source_url column is missing');
        return false;
    }

    $stmtGeo = $pdo->query("
        SELECT COUNT(DISTINCT column_name)
        FROM information_schema.columns
        WHERE table_schema = DATABASE()
          AND table_name = 'spots'
          AND column_name IN ('prefecture', 'city')
    ");
    if ((int)$stmtGeo->fetchColumn() !== 2) {
        error_log('update_spot.php error: spots.prefecture or spots.city column is missing');
        return false;
    }

    return true;
}

if (strtoupper((string)($_SERVER['REQUEST_METHOD'] ?? '')) !== 'POST') {
    spotAdminNotFound();
}

$pdo = getDbConnection();
$adminUser = requireSpotAdminUser($pdo);
$config = spotAdminConfig();

$maxDim = (int)($config['badge_max_dimension'] ?? 512);
$maxBytes = (int)($config['badge_max_bytes'] ?? 204800);

$rawSpotId = $_POST['spot_id'] ?? null;
if (!is_string($rawSpotId)) {
    spotAdminNotFound();
}
$trimmedSpotId = trim($rawSpotId);
if ($trimmedSpotId === '' || !ctype_digit($trimmedSpotId)) {
    spotAdminNotFound();
}
$spotId = (int)$trimmedSpotId;
if ($spotId <= 0 || $spotId >= 2147483647) {
    spotAdminNotFound();
}

if (!updateSpotVerifySchema($pdo)) {
    updateSpotRespondJson([
        'status'  => 'error',
        'message' => 'データベーススキーマが最新ではありません。管理者にお問い合わせください。',
    ], 500);
}

$stmtExisting = $pdo->prepare('
    SELECT id, name, description, category, latitude, longitude, prefecture, city, badge_image_url
    FROM spots
    WHERE id = :id
    LIMIT 1
');
$stmtExisting->execute([':id' => $spotId]);
$existingSpot = $stmtExisting->fetch();
if (!$existingSpot) {
    spotAdminNotFound();
}

$stmtExistingQuizzes = $pdo->prepare('
    SELECT id, question_order, question_text, choice_1, choice_2, choice_3, choice_4, correct_choice, explanation, source_url
    FROM quizzes
    WHERE spot_id = :spot_id
    ORDER BY question_order ASC, id ASC
');
$stmtExistingQuizzes->execute([':spot_id' => $spotId]);
$existingQuizRows = $stmtExistingQuizzes->fetchAll();
$existingQuizzesByOrder = [];
foreach ($existingQuizRows as $qRow) {
    $order = (int)$qRow['question_order'];
    if (!isset($existingQuizzesByOrder[$order])) {
        $existingQuizzesByOrder[$order] = $qRow;
    }
}

$errors = [];

$nameInput = isset($_POST['name']) && is_string($_POST['name']) ? trim($_POST['name']) : '';
$descriptionInput = isset($_POST['description']) && is_string($_POST['description']) ? trim($_POST['description']) : '';
$categoryInput = isset($_POST['category']) && is_string($_POST['category']) ? trim($_POST['category']) : '';
$prefectureInput = isset($_POST['prefecture']) && is_string($_POST['prefecture']) ? trim($_POST['prefecture']) : '';
$cityInput = isset($_POST['city']) && is_string($_POST['city']) ? trim($_POST['city']) : '';
$latRaw = isset($_POST['latitude']) && is_string($_POST['latitude']) ? trim($_POST['latitude']) : '';
$lngRaw = isset($_POST['longitude']) && is_string($_POST['longitude']) ? trim($_POST['longitude']) : '';
$quizzesRaw = isset($_POST['quizzes']) && is_string($_POST['quizzes']) ? $_POST['quizzes'] : '';

$name = updateSpotResolveTextField(
    $nameInput,
    true,
    $existingSpot['name'] ?? null,
    100,
    'スポット名称は1〜100文字で入力してください。',
    $errors
);
$category = updateSpotResolveTextField(
    $categoryInput,
    true,
    $existingSpot['category'] ?? null,
    50,
    'カテゴリは1〜50文字で入力してください。',
    $errors
);
$prefecture = updateSpotResolveTextField(
    $prefectureInput,
    true,
    $existingSpot['prefecture'] ?? null,
    20,
    '都道府県は1〜20文字で入力してください。',
    $errors
);
$city = updateSpotResolveTextField(
    $cityInput,
    true,
    $existingSpot['city'] ?? null,
    50,
    '市区町村は1〜50文字で入力してください。',
    $errors
);
$description = updateSpotResolveTextField(
    $descriptionInput,
    true,
    $existingSpot['description'] ?? null,
    null,
    '紹介文を入力してください。',
    $errors
);

$lat = null;
if ($latRaw === '' || !is_numeric($latRaw)) {
    $errors[] = '緯度は数値で入力してください。';
} else {
    $latVal = (float)$latRaw;
    if (!is_finite($latVal) || $latVal < -90.0 || $latVal > 90.0) {
        $errors[] = '緯度は -90〜90 の範囲で入力してください。';
    } else {
        $lat = $latVal;
    }
}

$lng = null;
if ($lngRaw === '' || !is_numeric($lngRaw)) {
    $errors[] = '経度は数値で入力してください。';
} else {
    $lngVal = (float)$lngRaw;
    if (!is_finite($lngVal) || $lngVal < -180.0 || $lngVal > 180.0) {
        $errors[] = '経度は -180〜180 の範囲で入力してください。';
    } else {
        $lng = $lngVal;
    }
}

$validatedQuizzes = [];
$decodedQuizzes = json_decode($quizzesRaw, true);
if (!is_array($decodedQuizzes) || !array_is_list($decodedQuizzes) || count($decodedQuizzes) !== 2) {
    $errors[] = 'クイズはちょうど2問の配列形式で指定してください。';
} else {
    foreach ($decodedQuizzes as $idx => $quizItem) {
        $qNum = $idx + 1;
        if (!is_array($quizItem)) {
            $errors[] = "クイズ{$qNum}の形式が不正です。";
            continue;
        }

        $existingQuiz = $existingQuizzesByOrder[$qNum] ?? null;
        $hasExistingQuiz = is_array($existingQuiz);

        $qTextInput = isset($quizItem['question_text']) && is_string($quizItem['question_text'])
            ? trim($quizItem['question_text'])
            : '';
        $qText = updateSpotResolveTextField(
            $qTextInput,
            $hasExistingQuiz,
            $hasExistingQuiz ? ($existingQuiz['question_text'] ?? null) : null,
            null,
            "クイズ{$qNum}の問題文を入力してください。",
            $errors
        );

        $choices = [];
        for ($c = 1; $c <= 4; $c++) {
            $key = "choice_{$c}";
            $cValInput = isset($quizItem[$key]) && is_string($quizItem[$key]) ? trim($quizItem[$key]) : '';
            $choices[$key] = updateSpotResolveTextField(
                $cValInput,
                $hasExistingQuiz,
                $hasExistingQuiz ? ($existingQuiz[$key] ?? null) : null,
                255,
                "クイズ{$qNum}の選択肢{$c}は1〜255文字で入力してください。",
                $errors
            );
        }

        $rawCorrect = $quizItem['correct_choice'] ?? null;
        $isEmptyCorrectInput = ($rawCorrect === null || (is_string($rawCorrect) && trim($rawCorrect) === ''));
        $correctChoice = null;
        if ($isEmptyCorrectInput) {
            if ($hasExistingQuiz && updateSpotIsEmptyValue($existingQuiz['correct_choice'] ?? null)) {
                $correctChoice = $existingQuiz['correct_choice'] ?? null;
            } else {
                $errors[] = "クイズ{$qNum}の正解番号は1〜4の整数で指定してください。";
            }
        } else {
            if (is_int($rawCorrect)) {
                $correctChoice = $rawCorrect;
            } elseif (is_string($rawCorrect) && ctype_digit(trim($rawCorrect))) {
                $correctChoice = (int)trim($rawCorrect);
            }
            if ($correctChoice === null || $correctChoice < 1 || $correctChoice > 4) {
                $errors[] = "クイズ{$qNum}の正解番号は1〜4の整数で指定してください。";
            }
        }

        $explanationInput = isset($quizItem['explanation']) && is_string($quizItem['explanation'])
            ? trim($quizItem['explanation'])
            : '';
        $explanation = updateSpotResolveTextField(
            $explanationInput,
            $hasExistingQuiz,
            $hasExistingQuiz ? ($existingQuiz['explanation'] ?? null) : null,
            null,
            "クイズ{$qNum}の解説を入力してください。",
            $errors
        );

        $sourceUrlInput = isset($quizItem['source_url']) && is_string($quizItem['source_url'])
            ? trim($quizItem['source_url'])
            : '';
        if ($sourceUrlInput === '') {
            if ($hasExistingQuiz && updateSpotIsEmptyValue($existingQuiz['source_url'] ?? null)) {
                $existingSourceUrl = $existingQuiz['source_url'] ?? null;
                $sourceUrl = $existingSourceUrl === null ? null : (string)$existingSourceUrl;
            } else {
                $errors[] = "クイズ{$qNum}の出典URLは http:// または https:// で始まる500文字以内の有効なURLを入力してください。";
                $sourceUrl = '';
            }
        } else {
            $hasHttpScheme = (strncmp($sourceUrlInput, 'http://', 7) === 0 || strncmp($sourceUrlInput, 'https://', 8) === 0);
            $urlHost = parse_url($sourceUrlInput, PHP_URL_HOST);
            if (
                updateSpotUtf8Len($sourceUrlInput) > 500 ||
                !$hasHttpScheme ||
                filter_var($sourceUrlInput, FILTER_VALIDATE_URL) === false ||
                !is_string($urlHost) ||
                $urlHost === ''
            ) {
                $errors[] = "クイズ{$qNum}の出典URLは http:// または https:// で始まる500文字以内の有効なURLを入力してください。";
            }
            $sourceUrl = $sourceUrlInput;
        }

        $validatedQuizzes[] = [
            'question_order' => $qNum,
            'question_text'  => $qText,
            'choice_1'       => $choices['choice_1'],
            'choice_2'       => $choices['choice_2'],
            'choice_3'       => $choices['choice_3'],
            'choice_4'       => $choices['choice_4'],
            'correct_choice' => $correctChoice,
            'explanation'    => $explanation,
            'source_url'     => $sourceUrl,
        ];
    }
}

$hasNewBadge = false;
$badgeTmpName = '';
if (isset($_FILES['badge_image'])) {
    if (!is_array($_FILES['badge_image']) || !isset($_FILES['badge_image']['error']) || is_array($_FILES['badge_image']['error'])) {
        $errors[] = 'バッジ画像のアップロードに失敗しました。';
    } elseif ((int)$_FILES['badge_image']['error'] === UPLOAD_ERR_NO_FILE) {
        $hasNewBadge = false;
    } elseif ((int)$_FILES['badge_image']['error'] !== UPLOAD_ERR_OK) {
        $errors[] = 'バッジ画像のアップロードに失敗しました。';
    } else {
        $tmp = isset($_FILES['badge_image']['tmp_name']) && is_string($_FILES['badge_image']['tmp_name'])
            ? $_FILES['badge_image']['tmp_name']
            : '';
        if ($tmp === '' || !is_uploaded_file($tmp)) {
            $errors[] = 'バッジ画像のアップロードデータが不正です。';
        } else {
            $fileSize = filesize($tmp);
            if (!is_int($fileSize) || $fileSize <= 0 || $fileSize > $maxBytes) {
                $errors[] = 'バッジ画像のファイルサイズは200KB以内にしてください。';
            } else {
                $imageInfo = @getimagesize($tmp);
                if (
                    !is_array($imageInfo) ||
                    !isset($imageInfo[0], $imageInfo[1], $imageInfo[2]) ||
                    (int)$imageInfo[2] !== IMAGETYPE_PNG
                ) {
                    $errors[] = 'バッジ画像は PNG 形式で指定してください。';
                } elseif (
                    (int)$imageInfo[0] < 1 ||
                    (int)$imageInfo[0] > $maxDim ||
                    (int)$imageInfo[1] < 1 ||
                    (int)$imageInfo[1] > $maxDim
                ) {
                    $errors[] = "バッジ画像のサイズは {$maxDim}x{$maxDim}px 以内にしてください。";
                } else {
                    $hasNewBadge = true;
                    $badgeTmpName = $tmp;
                }
            }
        }
    }
}

if ($errors !== []) {
    updateSpotRespondJson([
        'status'  => 'error',
        'message' => $errors[0],
        'errors'  => $errors,
    ], 400);
}

$badgeDir = dirname(__DIR__, 2) . '/assets/badges';
if ($hasNewBadge) {
    if (!is_dir($badgeDir) && !@mkdir($badgeDir, 0755, true)) {
        error_log('update_spot.php error: failed to create badge directory: ' . $badgeDir);
        updateSpotRespondJson([
            'status'  => 'error',
            'message' => 'サーバー設定エラーが発生しました。',
        ], 500);
    }
    if (!is_writable($badgeDir)) {
        error_log('update_spot.php error: badge directory is not writable: ' . $badgeDir);
        updateSpotRespondJson([
            'status'  => 'error',
            'message' => 'サーバー設定エラーが発生しました。',
        ], 500);
    }
}

$tempBadgePath = null;

try {
    $pdo->beginTransaction();

    $nameForBadge = (string)($name ?? '');
    $badgeName = $nameForBadge . ' バッジ';
    if (updateSpotUtf8Len($badgeName) > 100) {
        $badgeName = updateSpotUtf8Substr($nameForBadge, 0, 96) . ' バッジ';
    }

    $fileName = sprintf('spot_%02d.png', $spotId);
    $newBadgeImageUrl = 'assets/badges/' . $fileName;

    if ($hasNewBadge) {
        $stmtSpot = $pdo->prepare('
            UPDATE spots
            SET name = :name,
                description = :description,
                category = :category,
                latitude = :latitude,
                longitude = :longitude,
                badge_name = :badge_name,
                badge_image_url = :badge_image_url,
                prefecture = :prefecture,
                city = :city
            WHERE id = :id
        ');
        $stmtSpot->execute([
            ':name'            => $name,
            ':description'     => $description,
            ':category'        => $category,
            ':latitude'        => sprintf('%.7F', (float)$lat),
            ':longitude'       => sprintf('%.7F', (float)$lng),
            ':badge_name'      => $badgeName,
            ':badge_image_url' => $newBadgeImageUrl,
            ':prefecture'      => $prefecture,
            ':city'            => $city,
            ':id'              => $spotId,
        ]);
    } else {
        $stmtSpot = $pdo->prepare('
            UPDATE spots
            SET name = :name,
                description = :description,
                category = :category,
                latitude = :latitude,
                longitude = :longitude,
                badge_name = :badge_name,
                prefecture = :prefecture,
                city = :city
            WHERE id = :id
        ');
        $stmtSpot->execute([
            ':name'        => $name,
            ':description' => $description,
            ':category'    => $category,
            ':latitude'    => sprintf('%.7F', (float)$lat),
            ':longitude'   => sprintf('%.7F', (float)$lng),
            ':badge_name'  => $badgeName,
            ':prefecture'  => $prefecture,
            ':city'        => $city,
            ':id'          => $spotId,
        ]);
    }

    $stmtFindQuiz = $pdo->prepare('
        SELECT id
        FROM quizzes
        WHERE spot_id = :spot_id AND question_order = :question_order
        ORDER BY id ASC
        LIMIT 1
    ');
    $stmtUpdateQuiz = $pdo->prepare('
        UPDATE quizzes
        SET question_text = :question_text,
            choice_1 = :choice_1,
            choice_2 = :choice_2,
            choice_3 = :choice_3,
            choice_4 = :choice_4,
            correct_choice = :correct_choice,
            explanation = :explanation,
            source_url = :source_url
        WHERE id = :id
    ');
    $stmtInsertQuiz = $pdo->prepare('
        INSERT INTO quizzes
            (spot_id, question_order, question_text, choice_1, choice_2, choice_3, choice_4, correct_choice, explanation, source_url)
        VALUES
            (:spot_id, :question_order, :question_text, :choice_1, :choice_2, :choice_3, :choice_4, :correct_choice, :explanation, :source_url)
    ');

    foreach ($validatedQuizzes as $q) {
        $stmtFindQuiz->execute([
            ':spot_id'        => $spotId,
            ':question_order' => $q['question_order'],
        ]);
        $quizRow = $stmtFindQuiz->fetch();
        if ($quizRow && isset($quizRow['id'])) {
            $stmtUpdateQuiz->execute([
                ':question_text'  => $q['question_text'],
                ':choice_1'       => $q['choice_1'],
                ':choice_2'       => $q['choice_2'],
                ':choice_3'       => $q['choice_3'],
                ':choice_4'       => $q['choice_4'],
                ':correct_choice' => $q['correct_choice'],
                ':explanation'    => $q['explanation'],
                ':source_url'     => $q['source_url'],
                ':id'             => (int)$quizRow['id'],
            ]);
        } else {
            $stmtInsertQuiz->execute([
                ':spot_id'        => $spotId,
                ':question_order' => $q['question_order'],
                ':question_text'  => $q['question_text'],
                ':choice_1'       => $q['choice_1'],
                ':choice_2'       => $q['choice_2'],
                ':choice_3'       => $q['choice_3'],
                ':choice_4'       => $q['choice_4'],
                ':correct_choice' => $q['correct_choice'],
                ':explanation'    => $q['explanation'],
                ':source_url'     => $q['source_url'],
            ]);
        }
    }

    $stmtFindBadge = $pdo->prepare('SELECT id FROM badge WHERE id = :id LIMIT 1');
    $stmtFindBadge->execute([':id' => $spotId]);
    $badgeRow = $stmtFindBadge->fetch();

    if ($badgeRow) {
        if ($hasNewBadge) {
            $stmtUpdateBadge = $pdo->prepare('
                UPDATE badge
                SET spot_name = :spot_name,
                    file_name = :file_name,
                    image_path = :image_path
                WHERE id = :id
            ');
            $stmtUpdateBadge->execute([
                ':spot_name'  => $nameForBadge,
                ':file_name'  => $fileName,
                ':image_path' => $newBadgeImageUrl,
                ':id'         => $spotId,
            ]);
        } else {
            $stmtUpdateBadge = $pdo->prepare('
                UPDATE badge
                SET spot_name = :spot_name
                WHERE id = :id
            ');
            $stmtUpdateBadge->execute([
                ':spot_name' => $nameForBadge,
                ':id'        => $spotId,
            ]);
        }
    } else {
        $existingUrl = trim((string)($existingSpot['badge_image_url'] ?? ''));
        $badgeImagePath = $hasNewBadge
            ? $newBadgeImageUrl
            : ($existingUrl !== '' ? $existingUrl : $newBadgeImageUrl);

        $stmtInsertBadge = $pdo->prepare('
            INSERT INTO badge
                (id, spot_name, file_name, image_path)
            VALUES
                (:id, :spot_name, :file_name, :image_path)
        ');
        $stmtInsertBadge->execute([
            ':id'         => $spotId,
            ':spot_name'  => $nameForBadge,
            ':file_name'  => $fileName,
            ':image_path' => $badgeImagePath,
        ]);
    }

    if ($hasNewBadge) {
        $tempName = sprintf('.spot_%02d.tmp-%s.png', $spotId, bin2hex(random_bytes(8)));
        $tempBadgePath = $badgeDir . '/' . $tempName;
        if (!move_uploaded_file($badgeTmpName, $tempBadgePath)) {
            throw new RuntimeException('failed to move uploaded badge image to temporary path');
        }
        @chmod($tempBadgePath, 0644);
    }

    $pdo->commit();

    if ($hasNewBadge && $tempBadgePath !== null) {
        $destPath = $badgeDir . '/' . $fileName;
        if (!@rename($tempBadgePath, $destPath)) {
            @unlink($tempBadgePath);
            $tempBadgePath = null;
            error_log('update_spot.php error: failed to rename temporary badge image to ' . $destPath);
            updateSpotRespondJson([
                'status'  => 'error',
                'message' => 'バッジ画像の差し替えに失敗しました。',
            ], 500);
        }
        @chmod($destPath, 0644);
        $tempBadgePath = null;
    }

    error_log(sprintf('update_spot.php success: admin=%s spot_id=%d', $adminUser['email'], $spotId));

    updateSpotRespondJson([
        'status'  => 'ok',
        'spot_id' => $spotId,
    ], 200);
} catch (Throwable $e) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    if ($tempBadgePath !== null && is_file($tempBadgePath)) {
        @unlink($tempBadgePath);
    }
    error_log('update_spot.php error: ' . $e->getMessage());
    updateSpotRespondJson([
        'status'  => 'error',
        'message' => 'スポットの更新に失敗しました。時間をおいて再度お試しください。',
    ], 500);
}
