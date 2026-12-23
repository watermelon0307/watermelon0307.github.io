# 做一個小的 Anki 舊版牌組檔（cards-small.apkg），給 cards-anki.test.mjs 用。用法：python3 cards-apkg.py <輸出資料夾>
import json, os, sqlite3, sys, tempfile, zipfile
out = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.abspath(__file__))
CRT = 1766433600            # 2025-12-23 04:00（台北）
db_path = os.path.join(tempfile.mkdtemp(), 'collection.anki2'); db = sqlite3.connect(db_path); db.execute('PRAGMA page_size=1024')
db.executescript('''
CREATE TABLE col (id integer primary key, crt integer not null, mod integer not null, scm integer not null, ver integer not null, dty integer not null, usn integer not null, ls integer not null, conf text not null, models text not null, decks text not null, dconf text not null, tags text not null);
CREATE TABLE notes (id integer primary key, guid text not null, mid integer not null, mod integer not null, usn integer not null, tags text not null, flds text not null, sfld integer not null, csum integer not null, flags integer not null, data text not null);
CREATE TABLE cards (id integer primary key, nid integer not null, did integer not null, ord integer not null, mod integer not null, usn integer not null, type integer not null, queue integer not null, due integer not null, ivl integer not null, factor integer not null, reps integer not null, lapses integer not null, left integer not null, odue integer not null, odid integer not null, flags integer not null, data text not null);
CREATE TABLE revlog (id integer primary key, cid integer not null, usn integer not null, ease integer not null, ivl integer not null, lastIvl integer not null, factor integer not null, time integer not null, type integer not null);
CREATE TABLE graves (usn integer not null, oid integer not null, type integer not null);
CREATE INDEX ix_notes_usn on notes (usn); CREATE INDEX ix_cards_nid on cards (nid);''')
fld = lambda *n: [{'name': x, 'ord': i} for i, x in enumerate(n)]
tm = lambda *t: [{'name': 'Card %d' % (i + 1), 'ord': i, 'qfmt': q, 'afmt': a} for i, (q, a) in enumerate(t)]
BACK = '{{FrontSide}}\n\n<hr id=answer>\n\n'
models = {
 '1001': {'id': 1001, 'name': 'Basic', 'type': 0, 'flds': fld('Front', 'Back'), 'tmpls': tm(('{{Front}}', BACK + '{{Back}}'))},
 '1002': {'id': 1002, 'name': 'Basic (and reversed card)', 'type': 0, 'flds': fld('Front', 'Back'), 'tmpls': tm(('{{Front}}', BACK + '{{Back}}'), ('{{Back}}', BACK + '{{Front}}'))},
 '1003': {'id': 1003, 'name': 'Cloze', 'type': 1, 'flds': fld('Text', 'Extra'), 'tmpls': tm(('{{cloze:Text}}', '{{cloze:Text}}<br>{{Extra}}'))},
 '1004': {'id': 1004, 'name': '日文單字', 'type': 0, 'flds': fld('Word', 'Reading', 'Meaning', 'Audio'), 'tmpls': tm(('<div class=w>{{Word}}</div>{{Audio}}', '{{FrontSide}}<hr id="answer">{{#Reading}}<i>{{Reading}}</i><br>{{/Reading}}{{Meaning}}{{^Reading}}（沒有讀音）{{/Reading}}'))},
 '1005': {'id': 1005, 'name': 'Type', 'type': 0, 'flds': fld('Q', 'A'), 'tmpls': tm(('{{Q}} {{type:A}}', '{{FrontSide}}<hr id=answer>{{A}}'))},
 '1006': {'id': 1006, 'name': 'Image Occlusion', 'type': 1, 'flds': fld('Occlusion', 'Image', 'Header', 'Back Extra'), 'tmpls': tm(('{{#Header}}<div>{{Header}}</div>{{/Header}}{{cloze:Occlusion}}{{Image}}', '{{cloze:Occlusion}}{{Image}}{{Back Extra}}'))}}
decks = {'1': {'id': 1, 'name': 'Default'}, '20': {'id': 20, 'name': '日文::N5'}, '21': {'id': 21, 'name': '日文::文法'}, '22': {'id': 22, 'name': '生物'}, '99': {'id': 99, 'name': '自訂學習', 'dyn': 1}}
db.execute('INSERT INTO col VALUES (1,?,?,?,11,0,0,0,?,?,?,?,?)', (CRT, 0, 0, '{}', json.dumps(models, ensure_ascii=False), json.dumps(decks, ensure_ascii=False), '{}', '{}'))
note = lambda i, mid, tags, *f: db.execute('INSERT INTO notes VALUES (?,?,?,0,0,?,?,?,0,0,"")', (i, 'g%d' % i, mid, tags, '\x1f'.join(f), f[0]))
def card(i, nid, did, ord=0, type=0, queue=0, due=0, ivl=0, factor=0, reps=0, lapses=0, odue=0, odid=0, data=''):
  db.execute('INSERT INTO cards VALUES (?,?,?,?,?,0,?,?,?,?,?,?,?,0,?,?,0,?)', (i, nid, did, ord, CRT, type, queue, due, ivl, factor, reps, lapses, odue, odid, data))
note(501, 1001, ' 國家 首都::歐洲 ', '法國的<b>首都</b>？<br>（<i>歐洲</i>）', '巴黎&nbsp;Paris'); card(901, 501, 22, type=2, queue=2, due=370, ivl=10, factor=2500, reps=5, lapses=1)
note(502, 1002, '', 'apple', '蘋果'); card(902, 502, 1, type=0, due=3); card(903, 502, 1, ord=1, type=2, queue=-1, due=400, ivl=30, factor=1900, reps=12, lapses=7)
note(503, 1003, ' leech ', '台灣最高的山是{{c1::玉山}}，海拔 {{c2::3952::數字}} 公尺', '圖：<img src="mountain 1.png">'); card(904, 503, 22, type=0, due=1); card(905, 503, 22, ord=1, type=1, queue=1, due=CRT + 86400 * 365, reps=1)
note(504, 1004, '', '食べる', 'たべる', '吃', '[sound:taberu.mp3]'); card(906, 504, 20, type=2, queue=2, due=380, ivl=25, reps=6, data='{"s":31.5,"d":4.25}')
note(505, 1004, '', 'テレビ', '', '電視', ''); card(907, 505, 20)
note(506, 1005, '', '1+1 = ?', '2'); card(908, 506, 99, type=2, queue=2, due=-100000, ivl=4, factor=2300, reps=3, odue=366, odid=21)
note(507, 1006, '', '{{c1::image-occlusion:rect:left=.1:top=.2:width=.3:height=.15:oi=1}}<br>{{c2::image-occlusion:ellipse:left=.5:top=.5:rx=.1:ry=.05:oi=1}}', '<img src="cell.png">', '細胞', ''); card(909, 507, 22); card(910, 507, 22, ord=1)
note(508, 1001, '', '長內容 ' + '這是一段很長的說明。' * 700, '面積 \\(\\pi r^2\\)<ul><li>一</li><li>二</li></ul>'); card(911, 508, 22, due=9)
for i in range(300): note(2000 + i, 1001, ' 大量 ', '第 %d 題' % i, '答案 %d' % i); card(5000 + i, 2000 + i, 22, due=100 + i)
for i, (t, cid, ease, ivl, last, typ, ms) in enumerate([(CRT + 3000, 901, 3, -600, 0, 0, 5200), (CRT + 3700, 901, 3, 1, -600, 0, 4100), (CRT + 90000, 901, 3, 3, 1, 1, 6100), (CRT + 86400 * 4, 901, 1, -600, 3, 1, 9000), (CRT + 86400 * 4 + 700, 901, 3, 10, -600, 2, 3000)]):
  db.execute('INSERT INTO revlog VALUES (?,?,0,?,?,?,2500,?,?)', (t * 1000 + i, cid, ease, ivl, last, ms, typ))
db.commit(); db.close()
PNG = bytes.fromhex('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360f8cfc0f01f0005000201a5c1f0c20000000049454e44ae426082')
with zipfile.ZipFile(os.path.join(out, 'cards-small.apkg'), 'w', zipfile.ZIP_DEFLATED) as z:
  z.write(db_path, 'collection.anki2'); z.writestr('media', json.dumps({'0': 'mountain 1.png', '1': 'taberu.mp3', '2': 'cell.png'})); z.writestr('0', PNG); z.writestr('1', b'ID3fake'); z.writestr('2', PNG)
print(os.path.getsize(os.path.join(out, 'cards-small.apkg')), 'bytes')
