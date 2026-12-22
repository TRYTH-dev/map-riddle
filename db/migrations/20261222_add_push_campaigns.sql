-- プッシュ通知の配信予約と配信履歴
-- 事前に mysqldump でバックアップを取得すること。
-- 20261222_add_notification_foundation.sql の適用後に実行すること。
SET NAMES utf8mb4;

CREATE TABLE IF NOT EXISTS push_campaigns (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  announcement_id BIGINT NULL,
  title VARCHAR(191) NOT NULL,
  body TEXT NOT NULL,
  data_json TEXT NULL,
  audience VARCHAR(16) NOT NULL DEFAULT 'all',
  send_at DATETIME NOT NULL,
  status VARCHAR(16) NOT NULL DEFAULT 'scheduled' COMMENT 'scheduled|sending|sent|canceled|failed',
  target_count INT NOT NULL DEFAULT 0,
  success_count INT NOT NULL DEFAULT 0,
  failure_count INT NOT NULL DEFAULT 0,
  created_by BIGINT NULL,
  sent_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_push_campaigns_due (status, send_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS push_deliveries (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  campaign_id BIGINT NOT NULL,
  user_id BIGINT NOT NULL,
  token VARCHAR(255) NOT NULL,
  status VARCHAR(16) NOT NULL COMMENT 'sent|failed',
  error VARCHAR(255) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_push_deliveries_campaign (campaign_id),
  KEY idx_push_deliveries_user (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
