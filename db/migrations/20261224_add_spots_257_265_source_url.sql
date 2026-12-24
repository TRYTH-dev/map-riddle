-- 2026-12-24 日次バッチ（スポット257〜265）のクイズ出典URL設定
-- 前提: 20261216_add_quiz_source_url.sql 適用済み。スポット/クイズ本体は seed_spots_quiz.sql の 257〜265 INSERT を先に適用すること。
SET NAMES utf8mb4;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E6%B4%B2%E6%9C%AC%E6%B8%A9%E6%B3%89' WHERE spot_id = 257 AND question_order = 1;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E6%B4%B2%E6%9C%AC%E6%B8%A9%E6%B3%89' WHERE spot_id = 257 AND question_order = 2;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E9%95%B7%E6%9E%97%E5%AF%BA_(%E6%B4%B2%E6%9C%AC%E5%B8%82)' WHERE spot_id = 258 AND question_order = 1;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E9%95%B7%E6%9E%97%E5%AF%BA_(%E6%B4%B2%E6%9C%AC%E5%B8%82)' WHERE spot_id = 258 AND question_order = 2;
UPDATE quizzes SET source_url = 'https://www.suntopiamarina.jp/' WHERE spot_id = 259 AND question_order = 1;
UPDATE quizzes SET source_url = 'https://www.suntopiamarina.jp/' WHERE spot_id = 259 AND question_order = 2;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E6%9B%B2%E7%94%B0%E5%B1%B1' WHERE spot_id = 260 AND question_order = 1;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E6%9B%B2%E7%94%B0%E5%B1%B1' WHERE spot_id = 260 AND question_order = 2;
UPDATE quizzes SET source_url = 'https://michinoekiawaji.shopselect.net/' WHERE spot_id = 261 AND question_order = 1;
UPDATE quizzes SET source_url = 'https://michinoekiawaji.shopselect.net/' WHERE spot_id = 261 AND question_order = 2;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E6%B1%9F%E5%B4%8E%E7%81%AF%E5%8F%B0' WHERE spot_id = 262 AND question_order = 1;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E6%B1%9F%E5%B4%8E%E7%81%AF%E5%8F%B0' WHERE spot_id = 262 AND question_order = 2;
UPDATE quizzes SET source_url = 'https://matsuho.com/' WHERE spot_id = 263 AND question_order = 1;
UPDATE quizzes SET source_url = 'https://matsuho.com/' WHERE spot_id = 263 AND question_order = 2;
UPDATE quizzes SET source_url = 'https://www.yumebutai.co.jp/' WHERE spot_id = 264 AND question_order = 1;
UPDATE quizzes SET source_url = 'https://tadao-ando-archive.com/awaji-yumebutai/' WHERE spot_id = 264 AND question_order = 2;
UPDATE quizzes SET source_url = 'https://awaji-botanicalgarden.com/' WHERE spot_id = 265 AND question_order = 1;
UPDATE quizzes SET source_url = 'https://awaji-botanicalgarden.com/about/' WHERE spot_id = 265 AND question_order = 2;
