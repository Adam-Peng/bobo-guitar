#!/usr/bin/env python3
"""Writes files.json: every file of the page with a fingerprint, so that installed copies notice what is new (see sw.js).
The commit hook runs it by itself; `python3 stamp.py --hook` sets that hook up after a fresh clone."""
import hashlib, json, pathlib, subprocess, sys

HERE = pathlib.Path(__file__).resolve().parent
NOT = {'files.json', 'sw.js', 'stamp.py', 'README.md', '.gitignore', '.nojekyll'}          # the browser looks after sw.js itself

def listing(names, read):
    out = {'files': {}, 'voice': {}}
    for n in sorted(names):
        if n not in NOT and not n.startswith('test/'):
            out['voice' if n.endswith('.m4a') else 'files'][n] = hashlib.sha256(read(n)).hexdigest()[:16]
    return json.dumps(out, indent=0, ensure_ascii=False) + '\n'

def on_disk(root):
    root = pathlib.Path(root)
    names = [p.relative_to(root).as_posix() for p in root.rglob('*') if p.is_file() and not any(q.startswith('.') or q == '__pycache__' for q in p.relative_to(root).parts)]
    return listing(names, lambda n: (root / n).read_bytes())

def git(*a):
    return subprocess.run(['git', '-C', str(HERE), *a], check=True, capture_output=True).stdout

if __name__ == '__main__':
    if '--hook' in sys.argv:
        hook = HERE / '.git/hooks/pre-commit'
        hook.write_text('#!/bin/sh\nexec python3 "$(git rev-parse --show-toplevel)/stamp.py"\n'); hook.chmod(0o755)
    # What is about to be committed counts, not what happens to lie on the disk.
    (HERE / 'files.json').write_text(listing(git('ls-files', '-z').decode().strip('\0').split('\0'), lambda n: git('show', ':' + n)))
    git('add', 'files.json')
