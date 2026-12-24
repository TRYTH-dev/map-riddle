CREATE TABLE IF NOT EXISTS bonus_claims (
    user_id BIGINT NOT NULL,
    bonus_code VARCHAR(40) NOT NULL,
    ref_key VARCHAR(100) NOT NULL,
    claimed_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, bonus_code, ref_key),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
