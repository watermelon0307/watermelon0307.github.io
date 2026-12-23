# 用 Anki 官方的程式庫做一個新版牌組檔（cards-new.apkg），給 cards-anki-new.test.mjs 用。
# 用法：先 pip install --target <資料夾> anki，再 PYTHONPATH=<資料夾> python3 cards-apkg-new.py <輸出資料夾>
import json, os, shutil, sys, tempfile
from anki.collection import Collection, ExportAnkiPackageOptions
out = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(__file__))
CRT = 1766433600            # 2025-12-23 04:00（台北）
work = tempfile.mkdtemp(); col = Collection(os.path.join(work, 'collection.anki2'))
col.db.execute('update col set crt = ?', CRT)
PNG = bytes.fromhex('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360f8cfc0f01f0005000201a5c1f0c20000000049454e44ae426082')
for name, data in (('玉山 1.png', PNG), ('cell.png', PNG + bytes(8)), ('taberu.mp3', b'ID3' + bytes(3000)), ('沒用到.png', PNG + bytes(4))): col.media.write_data(name, data)

mm = col.models
word = mm.new('德文單字'); word['css'] = '.card { font-family: arial; color: black; background-color: white; }\n.der { color: #1e5fd0; }\n.die { color: #d6303c }\n.memo { display: none }\n.note, i.x { font-style: italic; font-weight: 700 }\n@media (max-width: 400px) { .note { display: none } }\n.nightMode .der { color: #9cf }'
for f in ('字', '意思', '發音', '備註'): mm.add_field(word, mm.new_field(f))
t = mm.new_template('看字'); t['qfmt'] = '<div class="w">{{字}}</div>{{發音}}'; t['afmt'] = '{{FrontSide}}\n\n<hr id=answer>\n\n<span class="note">{{意思}}</span>{{#備註}}<br><small style="text-decoration: underline">{{備註}}</small>{{/備註}}<div class="memo">作者的話</div>'; mm.add_template(word, t); mm.add(word)

deck = lambda name: col.decks.id(name)
def add(kind, where, *fields, tags=()):
  note = col.new_note(mm.by_name(kind) if isinstance(kind, str) else kind)
  for i, v in enumerate(fields): note.fields[i] = v
  note.tags = list(tags); col.add_note(note, deck(where)); return [col.get_card(c) for c in note.card_ids()]
def put(card, **k):
  data = k.pop('data', None)
  sets = ', '.join('%s = ?' % x for x in k); col.db.execute('update cards set %s where id = ?' % sets, *k.values(), card.id)
  if data: col.db.execute('update cards set data = ? where id = ?', json.dumps(data), card.id)

a = add('Basic', '地理', '法國的<b>首都</b>？', '巴黎&nbsp;Paris', tags=['國家', '首都::歐洲'])[0]; put(a, type=2, queue=2, due=370, ivl=10, factor=2500, reps=5, lapses=1)
b = add('Basic (and reversed card)', 'Default', 'apple', '蘋果'); put(b[1], type=2, queue=-1, due=400, ivl=30, factor=1900, reps=12, lapses=7)
c = add('Cloze', '地理', '台灣最高的山是{{c1::玉山}}，海拔 {{c2::3952::數字}} 公尺', '圖：<img src="玉山 1.png">')
put(c[1], type=1, queue=1, due=CRT + 86400 * 365, reps=1)
d = add(word, '日文::N5', '<span class="die">die Katze</span>', '貓', '[sound:taberu.mp3]', '')[0]
put(d, type=2, queue=2, due=380, ivl=25, factor=2500, reps=6, data={'s': 31.5, 'd': 4.25, 'dr': 0.9, 'lrt': CRT + 86400 * 355})
add(word, '日文::文法::助詞', '<span class="der">der Hund</span>', '狗', '', '複數 Hunde')
add('Basic', '地理', '缺圖 <img src="lost.png">', '沒有這張圖')
occ = mm.by_name('Image Occlusion'); add(occ, '生物', '{{c1::image-occlusion:rect:left=.1:top=.2:width=.3:height=.15:oi=1}}<br>{{c2::image-occlusion:ellipse:left=.5:top=.5:rx=.1:ry=.05:oi=1}}', '<img src="cell.png">', '細胞', '')
for i in range(150): add('Basic', '地理', '第 %d 題' % i, '答案 %d，%s' % (i, '這是一段比較長的說明。' * (60 if i == 7 else 1)))
f = add('Basic', '日文::文法::助詞', '自訂學習裡的卡', '回到原本那副')[0]; put(f, type=2, queue=2, due=366, ivl=4, factor=2300, reps=3)
dyn = col.decks.new_filtered('自訂學習'); put(f, did=dyn, odid=deck('日文::文法::助詞'), odue=366, due=-100000)
for i, (at, ease, ivl, last, typ, ms) in enumerate([(CRT + 3000, 3, -600, 0, 0, 5200), (CRT + 90000, 3, 3, 1, 1, 6100), (CRT + 86400 * 4, 1, -600, 3, 1, 9000), (CRT + 86400 * 4 + 700, 3, 10, -600, 2, 3000), (CRT + 86400 * 5, 0, 10, 10, 4, 0)]):
  col.db.execute('insert into revlog values (?,?,0,?,?,?,2500,?,?)', at * 1000 + i, a.id, ease, ivl, last, ms, typ)

made = os.path.join(out, 'cards-new.apkg')
n = col.export_anki_package(out_path=made, options=ExportAnkiPackageOptions(with_scheduling=True, with_deck_configs=True, with_media=True, legacy=False), limit=None)
if '--all' in sys.argv: col.export_collection_package(os.path.join(out, 'cards-new.colpkg'), include_media=True, legacy=False)
else: col.close()
shutil.rmtree(work, ignore_errors=True); print(n, '則筆記，', os.path.getsize(made), 'bytes')
