"""Bundle dist/ into one self-contained HTML file that runs by double-clicking
(no server needed). Run after `npm run build`:  python scripts/make_standalone.py"""
import base64, json, os, re
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
dist = os.path.join(root, 'dist')
html = open(os.path.join(dist, 'index.html'), encoding='utf-8').read()
def css(m):
    return '<style>' + open(os.path.join(dist, m.group(1)), encoding='utf-8').read() + '</style>'
html = re.sub(r'<link rel="stylesheet"[^>]*href="\./([^"]+)"[^>]*>', css, html)
js_m = re.search(r'<script type="module" crossorigin src="\./([^"]+)"></script>', html)
js = open(os.path.join(dist, js_m.group(1)), encoding='utf-8').read().replace('</script', '<\\/script')
html = html.replace(js_m.group(0), '')
panos = {}
pdir = os.path.join(dist, 'panos')
for f in sorted(os.listdir(pdir)):
    if f.endswith('_thumb.jpg'): continue
    panos[f] = 'data:image/jpeg;base64,' + base64.b64encode(open(os.path.join(pdir, f), 'rb').read()).decode()
inject = '<script>window.__PANOS=' + json.dumps(panos) + '</script>\n<script type="module">' + js + '</script>'
html = html.replace('</body>', inject + '\n</body>')
out = os.path.join(root, 'RIT-Kosovo-Virtual-Tour.html')
open(out, 'w', encoding='utf-8').write(html)
print(out, round(os.path.getsize(out) / 1e6, 1), 'MB')
