-- Run with quiz submissions paused before deploying the new API.
CREATE TABLE IF NOT EXISTS spot_first_clears (
    spot_id BIGINT PRIMARY KEY,
    FOREIGN KEY (spot_id) REFERENCES spots(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Reserve previously cleared spots without retroactive payouts.
INSERT IGNORE INTO spot_first_clears (spot_id)
SELECT spot_id FROM user_badges
UNION
SELECT e.ref_spot_id FROM xp_events e
JOIN spots s ON s.id = e.ref_spot_id
WHERE e.event_type = 'spot_clear';
