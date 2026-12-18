"""Run from the extracted project directory with python test_bonus.py."""
import json
import os
from pathlib import Path
import secrets
import subprocess as sp
import sys
import tempfile
import time

def docker(*args, data=None, capture=False):
    proc = sp.run(['docker', *args], input=data, stdout=sp.PIPE if capture else None, check=True)
    if capture:
        return proc.stdout.decode().strip()

def run():
    for f in ['tests/first_clear.py', 'db/init.sql', 'html/api/save_quiz_result.php', 'docker/php/Dockerfile']:
        if not Path(f).is_file():
            sys.exit('Open PowerShell in the extracted map-riddle-develop folder. Missing: '+f)
    docker('info', '--format', '{{.ServerVersion}}')
    tag = 'bonus-'+secrets.token_hex(6)
    web, db = tag+'-web', tag+'-db'
    password = secrets.token_hex(16)
    docker('build','-t',tag,'docker/php')
    cleanup = [('image','rm',tag)]
    def php(code):
        return docker('exec','-i','-u','www-data',web,'php',data=('<?php require "api/config/db.php"; $pdo=getDbConnection(); '+code).encode(),capture=True)
    try:
        docker('network','create',tag)
        cleanup.append(('network','rm',tag))
        docker('run','-d','--name',db,'--network',tag,'--network-alias','db',
               '-e','MYSQL_ROOT_PASSWORD='+password,'-e','MYSQL_DATABASE=tryth_db',
               '-e','MYSQL_USER=tryth_user','-e','MYSQL_PASSWORD='+password,'mysql:8.0')
        cleanup.append(('rm','-fv',db))
        for _ in range(120):
            if sp.run(['docker','exec',db,'mysqladmin','ping','-h','127.0.0.1','--silent'],capture_output=True).returncode==0:
                break
            time.sleep(1)
        else:
            raise RuntimeError('MySQL startup timed out')
        docker('exec','-i',db,'sh','-c','MYSQL_PWD="$MYSQL_PASSWORD" mysql -u "$MYSQL_USER" "$MYSQL_DATABASE"',data=Path('db/init.sql').read_bytes())
        docker('run','-d','--name',web,'--network',tag,'-p','127.0.0.1::80','-e','DB_PASS='+password,tag)
        cleanup.append(('rm','-fv',web))
        docker('cp','html/api',web+':/var/www/html/api')
        docker('exec',web,'php','-l','api/save_quiz_result.php')
        port=docker('port',web,'80/tcp',capture=True).split(':')[-1]
        quiz=php("""
        $s=$pdo->query('SELECT s.id, s.latitude, s.longitude FROM spots s JOIN quizzes q ON q.spot_id=s.id ORDER BY s.id LIMIT 1')->fetch();
        if (!$s) throw new Exception('No quiz data');
        $a=$pdo->query('SELECT id AS quiz_id, correct_choice AS selected_choice FROM quizzes WHERE spot_id='.(int)$s['id'])->fetchAll();
        echo json_encode(['spot_id'=>$s['id'],'lat'=>$s['latitude'],'lng'=>$s['longitude'],'answers'=>$a]);
        """)
        spot=int(json.loads(quiz)['spot_id'])
        env=dict(os.environ,TEST_BASE_URL='http://127.0.0.1:'+port,NO_PROXY='127.0.0.1',PYTHONOPTIMIZE='0')
        for key in ('A','B'):
            env['COOKIE_'+key]=php("""
            $pdo->exec("INSERT INTO users (name,email) VALUES ('TestKEY','testKEY@example.invalid')");
            session_start();
            $_SESSION['user_id']=(int)$pdo->lastInsertId();
            echo session_name().'='.session_id();
            session_write_close();
            """.replace('KEY',key))
        with tempfile.TemporaryDirectory() as folder:
            path=Path(folder)/'quiz.json'
            path.write_text(quiz,encoding='utf8')
            env['QUIZ_JSON']=str(path)
            sp.run([sys.executable,'tests/first_clear.py'],env=env,check=True)
        rows=json.loads(php("""
        echo json_encode($pdo->query("SELECT user_id,delta FROM coin_logs WHERE reason='spot_first_clear' AND ref_id=SPOT")->fetchAll());
        """.replace('SPOT',str(spot))))
        if len(rows)!=1 or int(rows[0]['delta'])!=10:
            raise RuntimeError(rows)
        print('PASS: MySQL recorded exactly one +10 bonus for spot',spot,rows)
    except Exception:
        if ('rm','-fv',web) in cleanup:
            sp.run(['docker','logs','--tail','20',web])
        raise
    finally:
        for args in reversed(cleanup):
            sp.run(['docker',*args])

if __name__=='__main__':
    run()
