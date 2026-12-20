"""Verify the original archived packages and their installed files, without executing them."""
from pathlib import Path
import hashlib
import json
import os
import zipfile

root=Path(__file__).parent
manifest=json.loads((root/'reference.json').read_text())
archives=Path(os.environ.get('SHEET_PACKAGES','output/sheet'))

def digest(data):
    return hashlib.sha256(data).hexdigest()

for name,meta in manifest['artifacts'].items():
    vg=name=='velt'
    path=Path('output/sheet/velt') if vg else archives/name
    archive=Path('dist/VeltGuard-v0.31.4-store.zip') if vg else path.with_suffix('.zip')
    assert digest(archive.read_bytes())==meta['sha256'],name
    actual={f.relative_to(path).as_posix():digest(f.read_bytes()) for f in path.rglob('*') if f.is_file() and '_metadata' not in f.parts}
    with zipfile.ZipFile(archive) as z:
        expected={n.removeprefix('./'):digest(z.read(n)) for n in z.namelist() if not n.endswith('/') and '_metadata/' not in n}
        if vg:
            a=json.loads((path/'manifest.json').read_text())
            b=json.loads(z.read(next(n for n in z.namelist() if n.removeprefix('./')=='manifest.json')))
            a['permissions'].remove('declarativeNetRequestFeedback')
            assert a==b
    diffs=sorted(n for n in actual.keys()|expected.keys() if actual.get(n)!=expected.get(n))
    assert diffs==(['PRIVACY.md','TERMS.md','manifest.json'] if vg else []),(name,diffs)
    assert len(actual)==meta['files']
    assert sum((path/f).stat().st_size for f in actual)==meta['bytes']
    print(name,len(actual),'files verified')

runner=(root/'run.mjs').read_text(encoding='utf-8-sig')
core=Path('output/sheet/velt/core.js').read_text(encoding='utf-8-sig')
for category,count in [('AD_DOMAINS',16),('TRACKER_DOMAINS',28),('THREAT_DOMAINS',9)]:
    group=runner.split('const '+category+' = [')[1].split(']')[0]
    hits=[s for s in group.split(',') if s.strip() in core]
    assert len(hits)==count
    print(category,count,'literal host matches')
