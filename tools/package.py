"""Build the portal ZIP and extract a fresh copy for black-box browser tests."""
import json, re, tempfile, zipfile, hashlib
from pathlib import Path
root = Path(__file__).resolve().parent.parent
out = root / "release"
out.mkdir(exist_ok=True)
archive = out / 'Valet-Panic.zip'
models = set(re.findall(r"'([^'/]+\.glb)'", (root/'venues.js').read_text(encoding='utf8')))
def include(path):
    name = path.relative_to(root).as_posix()
    if name.startswith('assets/kenney-city-commercial/'):
        return path.name == 'License.txt' or ('/GLB format/' in name and path.name in models | {'colormap.png'})
    if name.startswith('assets/sounds/engines/loop_') or name == 'assets/sounds/engine_loop.ogg': return False
    if name.startswith('assets/ui/'):
        return re.fullmatch(r'venue-(?:[1-9]|10)\.webp',path.name) or path.name in ('valet-wheel.svg','bullhorn.svg','nocturne-lowpoly.webp','valet-panic.svg')
    return name.split('/')[1] in {'ambientcg-finale','ambientcg-marble','ambientcg-net','ambientcg-storm','fonts','sounds','three','utils','vehicles'}
files = [root/'index.html', *root.glob('*.js'), *[p for p in (root/'assets').rglob('*') if p.is_file() and include(p)]]
with zipfile.ZipFile(archive,'w',zipfile.ZIP_DEFLATED,compresslevel=9) as z:
    for p in sorted(files):
        data=p.read_bytes()
        if p.name=='analytics.js':
            data=re.sub(rb'export const debugEnabled = [^;]+;',b'export const debugEnabled = false;',data)
            assert b'debugEnabled = false;' in data
        if p.name=='game.js':
            data=data.split(b'if (debugEnabled) {')[0]
            assert data.strip().endswith(b'requestAnimationFrame(render);')
            data=re.sub(rb'const drawAuditEnabled = [^;]+;',b'const drawAuditEnabled = false;',data)
        z.writestr(p.relative_to(root).as_posix(),data)
    z.writestr('CREDITS.txt','Bullhorn from Font Awesome Free by Fonticons, Inc. https://github.com/FortAwesome/Font-Awesome/blob/6.x/svgs/solid/bullhorn.svg CC BY 4.0 https://creativecommons.org/licenses/by/4.0/\nKenney models and ambientCG textures CC0. See asset folders for credits and licenses.')
with zipfile.ZipFile(archive) as z:
    assert z.testzip() is None and 'index.html' in z.namelist()
    size=sum(p.file_size for p in z.infolist())
    assert size<=250_000_000 and len(z.namelist())<=1500
    qa=Path(tempfile.mkdtemp(prefix='valet-qa-'))
    z.extractall(qa)
    report=dict(files=len(z.namelist()),bytes=size,zipBytes=archive.stat().st_size,sha256=hashlib.sha256(archive.read_bytes()).hexdigest())
    (out/'build.json').write_text(json.dumps(report,indent=2))
    print(report)
    print(qa)
