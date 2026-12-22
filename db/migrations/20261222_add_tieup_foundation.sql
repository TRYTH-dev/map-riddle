-- 通知関連のマイグレーション適用後に実行してください。
-- 実行前に必ずバックアップを取得してください。
SET NAMES utf8mb4;

CREATE TABLE IF NOT EXISTS partners (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(191) NOT NULL,
  contact_email VARCHAR(191) NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS partner_members (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  partner_id BIGINT NOT NULL,
  user_id BIGINT NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_partner_members (partner_id, user_id),
  KEY idx_partner_members_user (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS partner_spots (
  partner_id BIGINT NOT NULL,
  spot_id BIGINT NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (partner_id, spot_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS surveys (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  partner_id BIGINT NULL,
  title VARCHAR(191) NOT NULL,
  description TEXT NULL,
  reward_coins INT NOT NULL DEFAULT 20,
  status VARCHAR(16) NOT NULL DEFAULT 'draft' COMMENT 'draft|published|closed',
  starts_at DATETIME NULL,
  ends_at DATETIME NULL,
  created_by BIGINT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_surveys_partner (partner_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS survey_questions (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  survey_id BIGINT NOT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  type VARCHAR(16) NOT NULL COMMENT 'single|multi|text|rating',
  title VARCHAR(191) NOT NULL,
  options_json TEXT NULL,
  is_required TINYINT(1) NOT NULL DEFAULT 1,
  KEY idx_survey_questions_survey (survey_id, sort_order)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS survey_responses (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  survey_id BIGINT NOT NULL,
  user_id BIGINT NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_survey_responses (survey_id, user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS survey_answers (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  response_id BIGINT NOT NULL,
  question_id BIGINT NOT NULL,
  value_text TEXT NULL,
  KEY idx_survey_answers_response (response_id),
  KEY idx_survey_answers_question (question_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
