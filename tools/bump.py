#!/usr/bin/env python3
"""Move every ?v= tag to the next number, so an update never mixes old and new files."""
import pathlib, re
root = pathlib.Path(__file__).resolve().parent.parent
files = [root / f for f in ('index.html', 'app.js', 'sw.js')]
text = {f: f.read_text(encoding='utf-8') for f in files}
new = max(int(n) for s in text.values() for n in re.findall(r'\?v=(\d+)', s)) + 1
for f, s in text.items():
    f.write_text(re.sub(r'\?v=\d+', f'?v={new}', s), encoding='utf-8')
print(f'All files now use ?v={new}')
