#!/usr/bin/env python3
"""Checks to run before every push. Uses the sample data in ?demo, never real entries."""
import functools, glob, http.server, pathlib, re, shutil, subprocess, sys, threading
root = pathlib.Path(__file__).resolve().parent.parent
bad = []
def ok(name, passed, note=''):
    print(('ok    ' if passed else 'FAIL  ') + name + (f'  ({note})' if note else ''))
    if not passed: bad.append(name)

# 1. File versions
tags = {f: re.findall(r'\?v=(\d+)', (root / f).read_text(encoding='utf-8')) for f in ('index.html', 'app.js', 'sw.js')}
ok('one ?v= number everywhere', all(tags.values()) and len({n for t in tags.values() for n in t}) == 1, str({f: sorted(set(t)) for f, t in tags.items()}))
def git(*a): return subprocess.run(['git', '-C', str(root), *a], capture_output=True, text=True, encoding='utf-8')
base = git('merge-base', 'origin/main', 'HEAD').stdout.strip()
if base:
    changed = git('diff', '--name-only', base).stdout.split()
    code = [f for f in changed if '/' not in f and f.endswith(('.js', '.css'))]
    was = re.findall(r'\?v=(\d+)', git('show', base + ':index.html').stdout)
    ok('version moved if code changed', not code or was != tags['index.html'], ', '.join(code) or 'no code changed')

# 2. Syntax
if shutil.which('node'):
    for f in ('app.js', 'store.js', 'importer.js', 'config.js', 'sw.js'):
        r = subprocess.run(['node', '--input-type=module', '--check'], input=(root / f).read_text(encoding='utf-8'), capture_output=True, text=True, encoding='utf-8')
        ok('syntax ' + f, r.returncode == 0, r.stderr.strip()[:200])

# 3. The pages in a browser
def browser(p):
    try: return p.chromium.launch()
    except Exception as first:
        for path in [shutil.which(x) for x in ('google-chrome', 'chromium', 'chromium-browser')] + glob.glob('/opt/pw-browsers/chromium*/chrome-linux*/chrome'):
            if path:
                try: return p.chromium.launch(executable_path=path)
                except Exception: pass
        raise first
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
def pages(b):
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=str(root)))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    url = f'http://127.0.0.1:{srv.server_port}/?demo'
    for size, (w, h) in {'phone': (390, 844), 'desktop': (1440, 900)}.items():
        errs = []; g = b.new_page(viewport={'width': w, 'height': h}); g.on('pageerror', lambda e: errs.append(str(e)))
        g.goto(url + '#month'); g.wait_for_function("/\\d/.test(document.getElementById('net').textContent)")
        for page in ('month', 'portfolio', 'add', 'trend', 'data'):
            g.evaluate('h => { location.hash = h }', page); g.wait_for_timeout(200)
            ok(f'{size} {page}', g.is_visible('#p-' + page) and g.evaluate('document.documentElement.scrollWidth <= innerWidth'))
        g.evaluate("location.hash = 'add'"); g.wait_for_timeout(200)
        name = 'ทดสอบ check'
        g.fill('#amt', '45'); g.fill('#name', name); g.click('#save'); g.wait_for_timeout(300)
        row = g.locator('#list .row', has_text=name)
        ok(f'{size} add an entry', row.count() == 1 and '45' in row.inner_text())
        row.click(); g.click('#del'); g.wait_for_timeout(300)
        ok(f'{size} delete it', g.locator('#list .row', has_text=name).count() == 0)
        g.evaluate("location.hash = 'data'"); g.wait_for_timeout(200)
        g.locator('#trash .tr', has_text=name).locator('button').click(); g.wait_for_timeout(300)
        g.evaluate("location.hash = 'add'"); g.wait_for_timeout(200)
        ok(f'{size} restore from trash', g.locator('#list .row', has_text=name).count() == 1)
        ok(f'{size} no script errors', not errs, '; '.join(errs)[:200]); g.close()
    srv.shutdown()
try: from playwright.sync_api import sync_playwright
except ImportError: sync_playwright = None
ran = False
if sync_playwright:
    with sync_playwright() as p:
        try: b = browser(p)
        except Exception as e: print('no browser:', str(e).splitlines()[0])
        else: ran = True; pages(b); b.close()
if not ran: print('SKIPPED  browser checks. Try: pip install playwright && playwright install chromium. If that fails, tell Miw the pages were not tested.')
print('\nFailed: ' + ', '.join(bad) if bad else '\nAll checks that ran passed'); sys.exit(bool(bad))
