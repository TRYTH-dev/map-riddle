-- クイズの正解数をユーザー×スポットごとに保存する新テーブル
CREATE TABLE IF NOT EXISTS user_quiz_scores (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,                          -- ユーザーID
  spot_id INT NOT NULL,                          -- スポットID（1〜39）
  correct_count INT NOT NULL DEFAULT 0,          -- 直近の正解数
  best_correct_count INT NOT NULL DEFAULT 0,     -- 過去の最高正解数
  total_questions INT NOT NULL DEFAULT 0,        -- 出題数（全何問か）
  is_cleared TINYINT(1) NOT NULL DEFAULT 0,      -- 全問正解クリア済みか（1=クリア, 0=未クリア）
  attempt_count INT NOT NULL DEFAULT 1,          -- 挑戦回数
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP, -- 最終更新日時
  UNIQUE KEY unique_user_spot_score (user_id, spot_id),
  CONSTRAINT chk_score_spot_id CHECK (spot_id BETWEEN 1 AND 39)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;