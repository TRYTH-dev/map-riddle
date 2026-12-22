-- 2026-12-23 日次バッチ（スポット244〜256）のクイズ出典URL設定
-- 前提: 20261216_add_quiz_source_url.sql 適用済み。スポット/クイズ本体は seed_spots_quiz.sql の 244〜256 INSERT を先に適用すること。
SET NAMES utf8mb4;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E5%A4%A7%E6%B5%9C%E6%B5%B7%E5%B2%B8_(%E6%B4%B2%E6%9C%AC%E5%B8%82)' WHERE spot_id = 244 AND question_order = 1;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E5%A4%A7%E6%B5%9C%E6%B5%B7%E5%B2%B8_(%E6%B4%B2%E6%9C%AC%E5%B8%82)' WHERE spot_id = 244 AND question_order = 2;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E6%B4%B2%E6%9C%AC%E3%82%A2%E3%83%AB%E3%83%81%E3%82%B6%E3%83%B3%E3%82%B9%E3%82%AF%E3%82%A8%E3%82%A2' WHERE spot_id = 245 AND question_order = 1;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E6%B4%B2%E6%9C%AC%E3%82%A2%E3%83%AB%E3%83%81%E3%82%B6%E3%83%B3%E3%82%B9%E3%82%AF%E3%82%A8%E3%82%A2' WHERE spot_id = 245 AND question_order = 2;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E6%B4%B2%E6%9C%AC%E3%82%A2%E3%83%AB%E3%83%81%E3%82%B6%E3%83%B3%E3%82%B9%E3%82%AF%E3%82%A8%E3%82%A2' WHERE spot_id = 246 AND question_order = 1;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E6%B4%B2%E6%9C%AC%E3%82%A2%E3%83%AB%E3%83%81%E3%82%B6%E3%83%B3%E3%82%B9%E3%82%AF%E3%82%A8%E3%82%A2' WHERE spot_id = 246 AND question_order = 2;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E6%B4%B2%E6%9C%AC%E5%B8%82%E7%AB%8B%E6%B7%A1%E8%B7%AF%E6%96%87%E5%8C%96%E5%8F%B2%E6%96%99%E9%A4%A8' WHERE spot_id = 247 AND question_order = 1;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E6%B4%B2%E6%9C%AC%E5%B8%82%E7%AB%8B%E6%B7%A1%E8%B7%AF%E6%96%87%E5%8C%96%E5%8F%B2%E6%96%99%E9%A4%A8' WHERE spot_id = 247 AND question_order = 2;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E6%97%A7%E7%9B%8A%E7%BF%92%E9%A4%A8%E5%BA%AD%E5%9C%92' WHERE spot_id = 248 AND question_order = 1;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E6%97%A7%E7%9B%8A%E7%BF%92%E9%A4%A8%E5%BA%AD%E5%9C%92' WHERE spot_id = 248 AND question_order = 2;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E5%8E%B3%E5%B3%B6%E7%A5%9E%E7%A4%BE_(%E6%B4%B2%E6%9C%AC%E5%B8%82)' WHERE spot_id = 249 AND question_order = 1;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E5%8E%B3%E5%B3%B6%E7%A5%9E%E7%A4%BE_(%E6%B4%B2%E6%9C%AC%E5%B8%82)' WHERE spot_id = 249 AND question_order = 2;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E8%8A%9D%E5%8F%B3%E8%A1%9B%E9%96%80%E7%8B%B8' WHERE spot_id = 250 AND question_order = 1;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E8%8A%9D%E5%8F%B3%E8%A1%9B%E9%96%80%E7%8B%B8' WHERE spot_id = 250 AND question_order = 2;
UPDATE quizzes SET source_url = 'https://monkey-center.jp/' WHERE spot_id = 251 AND question_order = 1;
UPDATE quizzes SET source_url = 'https://monkey-center.jp/' WHERE spot_id = 251 AND question_order = 2;
UPDATE quizzes SET source_url = 'https://takataya.jp/' WHERE spot_id = 252 AND question_order = 1;
UPDATE quizzes SET source_url = 'https://takataya.jp/' WHERE spot_id = 252 AND question_order = 2;
UPDATE quizzes SET source_url = 'https://takataya.jp/onsen/' WHERE spot_id = 253 AND question_order = 1;
UPDATE quizzes SET source_url = 'https://takataya.jp/onsen/' WHERE spot_id = 253 AND question_order = 2;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E9%AB%98%E7%94%B0%E5%B1%8B%E9%A1%95%E5%BD%B0%E9%A4%A8%E3%83%BB%E6%AD%B4%E5%8F%B2%E6%96%87%E5%8C%96%E8%B3%87%E6%96%99%E9%A4%A8' WHERE spot_id = 254 AND question_order = 1;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E9%AB%98%E7%94%B0%E5%B1%8B%E9%A1%95%E5%BD%B0%E9%A4%A8%E3%83%BB%E6%AD%B4%E5%8F%B2%E6%96%87%E5%8C%96%E8%B3%87%E6%96%99%E9%A4%A8' WHERE spot_id = 254 AND question_order = 2;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E6%88%90%E3%83%B6%E5%B3%B6' WHERE spot_id = 255 AND question_order = 1;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E6%88%90%E3%83%B6%E5%B3%B6' WHERE spot_id = 255 AND question_order = 2;
UPDATE quizzes SET source_url = 'https://www.miketsu.jp/' WHERE spot_id = 256 AND question_order = 1;
UPDATE quizzes SET source_url = 'https://www.miketsu.jp/' WHERE spot_id = 256 AND question_order = 2;
