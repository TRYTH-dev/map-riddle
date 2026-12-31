-- 2026-12-25 日次バッチ（スポット266〜273）のクイズ出典URL設定
-- 前提: 20261216_add_quiz_source_url.sql 適用済み。スポット/クイズ本体は seed_spots_quiz.sql の 266〜273 INSERT を先に適用すること。
SET NAMES utf8mb4;
UPDATE quizzes SET source_url = 'https://nijigennomori.com/godzilla_awaji/' WHERE spot_id = 266 AND question_order = 1;
UPDATE quizzes SET source_url = 'https://nijigennomori.com/dragonquestisland/' WHERE spot_id = 266 AND question_order = 2;
UPDATE quizzes SET source_url = 'https://www.nojima-danso.co.jp/' WHERE spot_id = 267 AND question_order = 1;
UPDATE quizzes SET source_url = 'https://www.nojima-danso.co.jp/' WHERE spot_id = 267 AND question_order = 2;
UPDATE quizzes SET source_url = 'https://www.city.awaji.lg.jp/soshiki/shakai/nekobijutsukan.html' WHERE spot_id = 268 AND question_order = 1;
UPDATE quizzes SET source_url = 'https://www.city.awaji.lg.jp/soshiki/shakai/nekobijutsukan.html' WHERE spot_id = 268 AND question_order = 2;
UPDATE quizzes SET source_url = 'https://www.awajishitougeikan.com/' WHERE spot_id = 269 AND question_order = 1;
UPDATE quizzes SET source_url = 'https://www.awajishitougeikan.com/' WHERE spot_id = 269 AND question_order = 2;
UPDATE quizzes SET source_url = 'https://www.kkr.mlit.go.jp/road/michi_no_eki/contents/hyogo/higasiura.html' WHERE spot_id = 270 AND question_order = 1;
UPDATE quizzes SET source_url = 'https://www.kkr.mlit.go.jp/road/michi_no_eki/contents/hyogo/higasiura.html' WHERE spot_id = 270 AND question_order = 2;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E4%BA%94%E6%96%97%E9%95%B7%E5%9E%A3%E5%86%85%E9%81%BA%E8%B7%A1' WHERE spot_id = 271 AND question_order = 1;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E4%BA%94%E6%96%97%E9%95%B7%E5%9E%A3%E5%86%85%E9%81%BA%E8%B7%A1' WHERE spot_id = 271 AND question_order = 2;
UPDATE quizzes SET source_url = 'https://kunishitei.bunka.go.jp/heritage/detail/102/2069' WHERE spot_id = 272 AND question_order = 1;
UPDATE quizzes SET source_url = 'https://kunishitei.bunka.go.jp/heritage/detail/102/2069' WHERE spot_id = 272 AND question_order = 2;
UPDATE quizzes SET source_url = 'https://www.japan47go.travel/en/detail/cee68805-45dd-4ccb-a895-dd37dc5cec03' WHERE spot_id = 273 AND question_order = 1;
UPDATE quizzes SET source_url = 'https://www.japan47go.travel/en/detail/cee68805-45dd-4ccb-a895-dd37dc5cec03' WHERE spot_id = 273 AND question_order = 2;
