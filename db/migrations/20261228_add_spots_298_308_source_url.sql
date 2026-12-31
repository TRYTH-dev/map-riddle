-- 2026-12-28 日次バッチ（スポット298〜308）のクイズ出典URL設定
-- 前提: 20261216_add_quiz_source_url.sql 適用済み。スポット/クイズ本体は seed_spots_quiz.sql の 298〜308 INSERT を先に適用すること。
SET NAMES utf8mb4;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E6%99%BA%E7%A9%8D%E5%AF%BA_(%E5%8D%97%E3%81%82%E3%82%8F%E3%81%98%E5%B8%82)' WHERE spot_id = 298 AND question_order = 1;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E6%99%BA%E7%A9%8D%E5%AF%BA_(%E5%8D%97%E3%81%82%E3%82%8F%E3%81%98%E5%B8%82)' WHERE spot_id = 298 AND question_order = 2;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E6%B7%A1%E8%B7%AF%E5%9B%BD%E5%88%86%E5%AF%BA' WHERE spot_id = 299 AND question_order = 1;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E6%B7%A1%E8%B7%AF%E5%9B%BD%E5%88%86%E5%AF%BA' WHERE spot_id = 299 AND question_order = 2;
UPDATE quizzes SET source_url = 'https://o-museum.or.jp/publics/index/17/' WHERE spot_id = 300 AND question_order = 1;
UPDATE quizzes SET source_url = 'https://o-museum.or.jp/publics/index/26/' WHERE spot_id = 300 AND question_order = 2;
UPDATE quizzes SET source_url = 'https://www.uzunomichi.jp/eddy/' WHERE spot_id = 301 AND question_order = 1;
UPDATE quizzes SET source_url = 'https://www.uzunomichi.jp/eddy/' WHERE spot_id = 301 AND question_order = 2;
UPDATE quizzes SET source_url = 'https://www.awanavi.jp/spot/20324.html' WHERE spot_id = 302 AND question_order = 1;
UPDATE quizzes SET source_url = 'https://www.awanavi.jp/spot/20324.html' WHERE spot_id = 302 AND question_order = 2;
UPDATE quizzes SET source_url = 'https://88shikokuhenro.jp/01ryozenji/' WHERE spot_id = 303 AND question_order = 1;
UPDATE quizzes SET source_url = 'https://88shikokuhenro.jp/01ryozenji/' WHERE spot_id = 303 AND question_order = 2;
UPDATE quizzes SET source_url = 'https://www.ooasahikojinja.jp/' WHERE spot_id = 304 AND question_order = 1;
UPDATE quizzes SET source_url = 'https://www.ooasahikojinja.jp/' WHERE spot_id = 304 AND question_order = 2;
UPDATE quizzes SET source_url = 'https://doitsukan.com/' WHERE spot_id = 305 AND question_order = 1;
UPDATE quizzes SET source_url = 'https://doitsukan.com/' WHERE spot_id = 305 AND question_order = 2;
UPDATE quizzes SET source_url = 'https://www.kurukurunaruto.com/' WHERE spot_id = 306 AND question_order = 1;
UPDATE quizzes SET source_url = 'https://www.kurukurunaruto.com/' WHERE spot_id = 306 AND question_order = 2;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E8%B3%80%E5%B7%9D%E8%B1%8A%E5%BD%A6' WHERE spot_id = 307 AND question_order = 1;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E6%AD%BB%E7%B7%9A%E3%82%92%E8%B6%8A%E3%81%88%E3%81%A6' WHERE spot_id = 307 AND question_order = 2;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E6%92%AB%E9%A4%8A%E5%9F%8E' WHERE spot_id = 308 AND question_order = 1;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E6%92%AB%E9%A4%8A%E5%9F%8E' WHERE spot_id = 308 AND question_order = 2;
