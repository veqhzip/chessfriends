#!/usr/bin/env python3
"""Génère sw.js : liste des fichiers de l'appli à garder sur le téléphone + numéro de version (empreinte du code).
À lancer avant chaque mise en ligne : python3 tools/build_sw.py"""
import hashlib, os, re
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
code = ['index.html', 'styles.css', 'manifest.webmanifest']
for d, _, fs in os.walk(os.path.join(ROOT, 'js')):
    for f in fs:
        if f.endswith('.js'): code.append(os.path.relpath(os.path.join(d, f), ROOT).replace(os.sep, '/'))
code = sorted(set(code))
h = hashlib.sha256()
for f in code: h.update(f.encode()); h.update(open(os.path.join(ROOT, f), 'rb').read())
version = h.hexdigest()[:12]
tpl = open(os.path.join(ROOT, 'tools', 'sw.template.js')).read()
out = tpl.replace('__VERSION__', version).replace('__PRECACHE__', ',\n  '.join(f"'{f}'" for f in code))
open(os.path.join(ROOT, 'sw.js'), 'w').write(out)
print('sw.js', version, len(code), 'fichiers')
