-- 2026-12-26 日次バッチ（スポット274〜283）のクイズ出典URL設定
-- 前提: 20261216_add_quiz_source_url.sql 適用済み。スポット/クイズ本体は seed_spots_quiz.sql の 274〜283 INSERT を先に適用すること。
SET NAMES utf8mb4;
UPDATE quizzes SET source_url = 'http://ajisaien.net/' WHERE spot_id = 274 AND question_order = 1;
UPDATE quizzes SET source_url = 'http://ajisaien.net/' WHERE spot_id = 274 AND question_order = 2;
UPDATE quizzes SET source_url = 'https://www.awaji.ac.jp/about' WHERE spot_id = 275 AND question_order = 1;
UPDATE quizzes SET source_url = 'https://www.awaji.ac.jp/' WHERE spot_id = 275 AND question_order = 2;
UPDATE quizzes SET source_url = 'https://www.awajishimahighwayoasis.com/' WHERE spot_id = 276 AND question_order = 1;
UPDATE quizzes SET source_url = 'https://www.awajishima-kanko.jp/manual/detail.html?bid=438' WHERE spot_id = 276 AND question_order = 2;
UPDATE quizzes SET source_url = 'https://nojima-scuola.com/' WHERE spot_id = 277 AND question_order = 1;
UPDATE quizzes SET source_url = 'https://nojima-scuola.com/zoo/' WHERE spot_id = 277 AND question_order = 2;
UPDATE quizzes SET source_url = 'https://awaji-resort.com/hellokittysmile/' WHERE spot_id = 278 AND question_order = 1;
UPDATE quizzes SET source_url = 'https://awaji-resort.com/hellokittysmile/' WHERE spot_id = 278 AND question_order = 2;
UPDATE quizzes SET source_url = 'https://awajicraftcircus.com/kitchen/' WHERE spot_id = 279 AND question_order = 1;
UPDATE quizzes SET source_url = 'https://awajicraftcircus.com/kitchen/' WHERE spot_id = 279 AND question_order = 2;
UPDATE quizzes SET source_url = 'https://www.fukimodosi.org/' WHERE spot_id = 280 AND question_order = 1;
UPDATE quizzes SET source_url = 'https://www.fukimodosi.org/' WHERE spot_id = 280 AND question_order = 2;
UPDATE quizzes SET source_url = 'http://www.sennenichi.co.jp/' WHERE spot_id = 281 AND question_order = 1;
UPDATE quizzes SET source_url = 'http://www.sennenichi.co.jp/' WHERE spot_id = 281 AND question_order = 2;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E6%B5%A6%E7%9C%8C%E6%B0%91%E3%82%B5%E3%83%B3%E3%83%93%E3%83%BC%E3%83%81' WHERE spot_id = 282 AND question_order = 1;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E6%B5%A6%E7%9C%8C%E6%B0%91%E3%82%B5%E3%83%B3%E3%83%93%E3%83%BC%E3%83%81' WHERE spot_id = 282 AND question_order = 2;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E8%87%AA%E5%87%9D%E5%B3%B6%E7%A5%9E%E7%A4%BE' WHERE spot_id = 283 AND question_order = 1;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E8%87%AA%E5%87%9D%E5%B3%B6%E7%A5%9E%E7%A4%BE' WHERE spot_id = 283 AND question_order = 2;
