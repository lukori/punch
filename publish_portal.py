"""Copies Portals from here into its own repository, ../Portal (https://lukori.github.io/portal/).
Portals is edited here, never there. Run: python3 publish_portal.py, then commit and push in ../Portal."""
import re
import shutil
from pathlib import Path

HERE = Path(__file__).parent
THERE = HERE.parent / 'Portal'
FILES = ['input.mjs', 'hits.mjs', 'sound.mjs', 'space/voyage.mjs', 'space/duo.mjs', 'space/ink.mjs', 'space/score.mjs',
         'vendor/three.module.js', 'microbit/main.py']

for name in FILES:
    (THERE / name).parent.mkdir(parents=True, exist_ok=True)
    shutil.copy(HERE / name, THERE / name)
page = (HERE / 'portal/index.html').read_text()
page = re.sub(r"<script>\n  // moved:.*\n.*\n</script>\n", '', page)             # the way from the old address
(THERE / 'index.html').write_text(page.replace("from '../", "from './"))
have = {str(p.relative_to(THERE)) for p in THERE.rglob('*.mjs')}
used = {str((f.parent / m.split('?')[0]).resolve().relative_to(THERE.resolve())) for f in [THERE / 'index.html', *THERE.rglob('*.mjs')]
        for m in re.findall(r"from '(\.[^']+)'", f.read_text())}
missing = sorted(u for u in used if not (THERE / u).exists())
print('Missing: %s' % missing if missing else 'Portal is up to date (%d files)' % (len(FILES) + 1))
