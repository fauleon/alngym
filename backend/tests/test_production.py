"""Smoke HTTP real: processo Uvicorn em produção com banco isolado."""
import json
import os
from pathlib import Path
import secrets
import socket
import subprocess
import sys
import time
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen


def test_production_server(tmp_path):
    backend = Path(__file__).resolve().parents[1]
    assert (backend.parent / 'frontend/dist/index.html').exists(), 'Execute npm run build em frontend primeiro'
    with socket.socket() as sock:
        sock.bind(('127.0.0.1', 0))
        port = sock.getsockname()[1]
    password = secrets.token_urlsafe(24)
    env = {**os.environ, 'APP_ENV': 'production', 'DATABASE_URL': f'sqlite:///{(tmp_path / "smoke.db").as_posix()}',
           'PUBLIC_URL': 'https://smoke.alngym.test', 'SECURE_COOKIES': 'true', 'SEED_DEMO': 'false',
           'OWNER_USERNAME': 'smoke.owner', 'OWNER_INITIAL_PASSWORD': password, 'FORWARDED_ALLOW_IPS': '*',
           'STATIC_DIR': str(backend.parent / 'frontend/dist')}
    with (tmp_path / 'server.log').open('w+') as log:
        proc = subprocess.Popen([sys.executable, '-m', 'uvicorn', 'app.main:app', '--host', '127.0.0.1',
                                 '--port', str(port), '--proxy-headers'], cwd=backend, env=env, stdout=log, stderr=log)
        base = f'http://127.0.0.1:{port}'
        try:
            deadline = time.monotonic() + 30
            while True:
                try:
                    with urlopen(base + '/api/health', timeout=1) as response:
                        assert json.load(response)['ok'] is True
                    break
                except (URLError, TimeoutError):
                    if proc.poll() is not None or time.monotonic() > deadline:
                        log.seek(0)
                        raise AssertionError(log.read())
                    time.sleep(0.1)
            for path in ('/', '/entrar', '/semana', '/manifest.webmanifest', '/sw.js'):
                with urlopen(base + path, timeout=5) as response:
                    assert response.status == 200
                    assert response.headers['Strict-Transport-Security'].startswith('max-age=')
                    assert response.headers['Content-Security-Policy']
                    assert response.headers['Cache-Control'] == 'no-cache'
            for path in ('/api/docs', '/api/openapi.json', '/api/p/me/week'):
                try:
                    urlopen(base + path, timeout=5)
                    raise AssertionError('Endpoint privado/documentação exposto')
                except HTTPError as response:
                    assert response.code == (401 if path.endswith('/week') else 404)
                    assert response.headers['Cache-Control'] == 'no-store'
            request = Request(base + '/api/auth/login', data=json.dumps({'username': 'smoke.owner', 'password': password}).encode(),
                              headers={'Content-Type': 'application/json', 'X-ALN-CSRF': '1',
                                       'Origin': 'https://smoke.alngym.test', 'Host': 'smoke.alngym.test', 'X-Forwarded-Proto': 'https'})
            with urlopen(request, timeout=5) as response:
                cookie = response.headers['Set-Cookie']
                assert 'Secure' in cookie and 'HttpOnly' in cookie
                assert json.load(response)['user']['must_change_password'] is True
        finally:
            proc.terminate()
            proc.wait(timeout=10)
