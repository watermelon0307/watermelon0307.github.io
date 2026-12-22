"""掃 os/academy/*.json，把每種語言實際有的數量寫成 os/academy-index.js（語伴學院首頁、買斷說明用這份，不寫死數字）。

  python3 -I tools/academy/index.py
"""
import glob, json, os, hashlib

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
# 顯示順序與中文名稱（商城的說明也用這份）
NAMES = [('ja', '日文'), ('ko', '韓文'), ('en', '英文'), ('zh', '國文'), ('fr', '法文'), ('de', '德文'), ('es', '西班牙文'), ('it', '義大利文'), ('pt', '葡萄牙文'), ('ru', '俄文'), ('th', '泰文'), ('vi', '越南文'), ('id', '印尼文')]
ORDER = [k for k, _ in NAMES]
out, tot = {}, {'vocab': 0, 'q': 0}
files = glob.glob(os.path.join(ROOT, 'os', 'academy', '*.json'))
files.sort(key=lambda f: ORDER.index(os.path.basename(f)[:-5]) if os.path.basename(f)[:-5] in ORDER else 99)
for f in files:
    d = json.load(open(f, encoding='utf-8'))
    if d['meta'].get('release') == 'review':
        raise SystemExit('審校稿不可加入正式課程索引 ' + os.path.basename(f))
    c = d['meta'].get('counts', {})
    lang = d['meta']['lang']
    with open(f, 'rb') as bank:
        digest = hashlib.sha256(bank.read().replace(b'\r\n', b'\n')).hexdigest()
    out[lang] = {'n': dict(NAMES).get(lang, lang), 'digest': digest}
    extra = d.get('extra', {})
    # Word-card progress includes alphabet, phonology and specialist cards.
    # Japanese kana and the old trial chapters still come from academy-data.js.
    out[lang]['cards'] = len(d.get('vocab', [])) + sum(
        len(extra.get(key, [])) for key in ('alphabet', 'phonology', 'specialty'))
    if d['meta'].get('developing'):
        out[lang]['developing'] = d['meta']['developing']
    out[lang].update({k: c[k] for k in ('vocab', 'q', 'authored', 'grammar', 'reading', 'dialog', 'alpha') if c.get(k)})
    tot['vocab'] += c.get('vocab', 0); tot['q'] += c.get('q', 0)
    print('%-3s %s' % (lang, out[lang]))
dst = os.path.join(ROOT, 'os', 'academy-index.js')
open(dst, 'w', encoding='utf-8').write('/* 每種語言實際的教材數量。由 tools/academy/index.py 產生，不要手改。 */\nwindow.AcademyIndex = ' + json.dumps(out, ensure_ascii=False, separators=(',', ':')) + ';\n')
print('共 %d 種語言、%d 單字、%d 題 → os/academy-index.js' % (len(out), tot['vocab'], tot['q']))
