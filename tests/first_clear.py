"""Run against a disposable test DB with two fresh sessions and a new spot."""
import json
import os
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from threading import Barrier
from urllib.request import Request, urlopen

url = os.environ['TEST_BASE_URL'].rstrip('/') + '/api/save_quiz_result.php'
cookies = [os.environ['COOKIE_A'], os.environ['COOKIE_B']]
payload = json.loads(Path(os.environ['QUIZ_JSON']).read_text(encoding='utf8'))
gate = Barrier(2)

def submit(cookie, body, race=False):
    headers = {'Content-Type': 'application/json'}
    if cookie:
        headers['Cookie'] = cookie
    req = Request(url, json.dumps(body).encode(), headers)
    if race:
        gate.wait(timeout=10)
    with urlopen(req, timeout=30) as res:
        data = json.load(res)
    assert data['status'] == ('success' if cookie else 'guest'), data
    return data

guest = submit(None, payload)
assert guest['is_cleared'] and 'rewards' not in guest
wrong = submit(cookies[0], dict(payload, answers=[dict(a, selected_choice=0) for a in payload['answers']]))
assert not wrong['is_cleared'] and wrong['rewards']['first_clear_bonus_coins'] == 0
with ThreadPoolExecutor(2) as pool:
    results = list(pool.map(lambda c: submit(c, payload, True), cookies))
assert len({r['user_id'] for r in results}) == 2
assert all(r['is_cleared'] for r in results)
assert sorted(r['rewards']['first_clear_bonus_coins'] for r in results) == [0, 10], results
for cookie, result in zip(cookies, results):
    rewards = result['rewards']
    assert rewards['coins'] >= 10 + rewards['first_clear_bonus_coins']
    retry = submit(cookie, payload)['rewards']
    assert retry['first_clear_bonus_coins'] == retry['coins'] == 0
print('PASS')
