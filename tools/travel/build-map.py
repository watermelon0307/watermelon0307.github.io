#!/usr/bin/env python3
"""把 Natural Earth（公有領域）的 GeoJSON 變成旅行頁用的小檔。
用法：python3 tools/travel/build-map.py <放 GeoJSON 的資料夾>
需要：ne_110m_land.json、ne_50m_land.json、ne_50m_lakes.json、ne_10m_populated_places.json
      （natural-earth-vector v5.1.2 的 geojson/，副檔名改成 .json）；另外要 opencc-python-reimplemented（簡繁對照）。
產出：os/travel/land-110.mjs（先畫的粗線）、os/travel/land-50.mjs（放大後才載）、os/travel/places.mjs（城市座標表）。
只畫海岸線和大湖，不畫國界。"""
import base64, json, math, os, sys
import opencc
SRC = sys.argv[1]
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'os', 'travel')
HEAD = '// 由 tools/travel/build-map.py 產生，不要手改。資料：Natural Earth（公有領域），見 THIRD_PARTY_NOTICES.md\n'
# 地名裡一簡對多繁、不該換的字
KEEP = str.maketrans('託裏幹佔佈鹹鬆羣峯巖餘剋於鬥釐嶽乾臺', '托里干占布咸松群峰岩余克于斗厘岳干台')
S2T, T2S = opencc.OpenCC('s2t'), opencc.OpenCC('t2s')
load = lambda n: json.load(open(os.path.join(SRC, n + '.json'), encoding='utf-8'))['features']

def simplify(pts, tol):
    keep = [False] * len(pts); keep[0] = keep[-1] = True
    stack = [(0, len(pts) - 1)]
    while stack:
        a, b = stack.pop()
        if b - a < 2: continue
        (x0, y0), (x1, y1) = pts[a], pts[b]
        dx, dy = x1 - x0, y1 - y0; L = math.hypot(dx, dy); best, at = -1, a
        for i in range(a + 1, b):
            x, y = pts[i]
            d = abs(dy * (x - x0) - dx * (y - y0)) / L if L else math.hypot(x - x0, y - y0)
            if d > best: best, at = d, i
        if best > tol: keep[at] = True; stack += [(a, at), (at, b)]
    return [p for p, k in zip(pts, keep) if k]

def rings(features):
    for f in features:
        g = f['geometry']
        for poly in ([g['coordinates']] if g['type'] == 'Polygon' else g['coordinates']):
            for r in poly: yield [(p[0], p[1]) for p in r]

def pack(groups, q, tol, small):
    out = bytearray()
    def varint(n):
        n = n * 2 if n >= 0 else -n * 2 - 1
        while n > 127: out.append(n & 127 | 128); n >>= 7
        out.append(n)
    total = 0
    varint(q)
    for kind, src in groups:   # 0＝陸地、1＝湖
        got = []
        for r in src:
            xs, ys = [p[0] for p in r], [p[1] for p in r]
            if max(xs) - min(xs) < small and max(ys) - min(ys) < small: continue
            pts, last = [], None
            for x, y in simplify(r[:-1] if len(r) > 60 else r, tol):
                p = (round(x * q), round(y * q))
                if p != last: pts.append(p); last = p
            if len(pts) > 1 and pts[0] == pts[-1]: pts.pop()
            if len(pts) > 2: got.append(pts)
        varint(len(got))
        for pts in got:
            varint(len(pts)); px = py = 0
            for x, y in pts: varint(x - px); varint(y - py); px, py = x, y
            total += len(pts)
    return bytes(out), total

def land(name, src, q, tol, small, lakeRank):
    lakes = [f for f in load('ne_50m_lakes') if f['properties']['scalerank'] <= lakeRank and 'Reservoir' not in (f['properties'].get('featurecla') or '')]
    data, n = pack([(0, rings(load(src))), (1, rings(lakes))], q, tol, small)
    open(os.path.join(OUT, name), 'w', encoding='utf-8').write(HEAD + 'export default "' + base64.b64encode(data).decode() + '"\n')
    print(name, n, 'points', os.path.getsize(os.path.join(OUT, name)), 'bytes')

land('land-110.mjs', 'ne_110m_land', 50, 0.05, 0, 0)
land('land-50.mjs', 'ne_50m_land', 100, 0.012, 0.09, 2)

# ---------- 城市 ----------
ASIA = ('CN', 'TW', 'HK', 'MO', 'JP', 'KR')
FIX = {'丹帕沙': '峇里島', '伊州': '哈密', '林芝地區': '林芝', '昌都地區': '昌都', '霑益': '沾益', '結古街道': '玉樹', '海拉爾區': '海拉爾', '泰恩河畔紐卡素': '紐卡斯爾', '卡地夫': '卡迪夫', '錫菲': '雪菲爾', '諾定咸': '諾丁漢', '修咸頓': '南安普敦', '順化市社': '順化'}
# 資料裡中文名對錯地方的，照「地區＋英文」改
EN = dict((k.rsplit('=', 1)) for k in '''CN Jiaojing=台州
CN Hami=哈密
CN Ninde=寧德
CN Hangu=漢沽
CN Changping=昌平
CN Jinxi=葫蘆島
CN Jianmen=天門
CN Bose=百色
CN Simao=普洱
CN Nancha=南岔
CN Xinqing=新青
CN Bugt=博克圖
CN Linchuan=撫州
CN Yishan=鄒城
CN Yingkow=營口
US Washington, D.C.=華盛頓
TH Samut Prakan=北欖
ES Santa Cruz de Tenerife=聖克魯斯（特內里費）
VN Thái Nguyên=太原（越南）
MY Butterworth=北海（檳城）
BR Belo Horizonte=貝洛奧里藏特
GA Libreville=自由市
AE Dubai=杜拜
SA Medina=麥地那
PK Sheikhu Pura=謝胡布拉'''.split('\n'))
# 常去、但人口少而沒有選進來的地方：名字、英文、地區、緯度、經度
MORE = '''雷克雅維克|Reykjavik|IS|64.15|-21.95
聖托里尼|Santorini|GR|36.39|25.46
因特拉肯|Interlaken|CH|46.69|7.86
采爾馬特|Zermatt|CH|46.02|7.75
哈修塔特|Hallstatt|AT|47.56|13.65
薩爾茲堡|Salzburg|AT|47.80|13.04
因斯布魯克|Innsbruck|AT|47.27|11.39
威尼斯|Venice|IT|45.44|12.33
比薩|Pisa|IT|43.72|10.40
五漁村|Cinque Terre|IT|44.13|9.71
阿瑪菲|Amalfi|IT|40.63|14.60
龐貝|Pompeii|IT|40.75|14.49
布魯日|Bruges|BE|51.21|3.22
科爾馬|Colmar|FR|48.08|7.36
亞維儂|Avignon|FR|43.95|4.81
亞爾|Arles|FR|43.68|4.63
聖米歇爾山|Mont Saint-Michel|FR|48.64|-1.51
霞慕尼|Chamonix|FR|45.92|6.87
波爾多|Bordeaux|FR|44.84|-0.58
牛津|Oxford|GB|51.75|-1.26
劍橋|Cambridge|GB|52.21|0.12
巴斯|Bath|GB|51.38|-2.36
天空島|Isle of Skye|GB|57.41|-6.19
杜布羅夫尼克|Dubrovnik|HR|42.65|18.09
布萊德湖|Bled|SI|46.37|14.11
庫倫洛夫|Český Krumlov|CZ|48.81|14.32
托萊多|Toledo|ES|39.86|-4.03
哥多華|Córdoba|ES|37.88|-4.78
隆達|Ronda|ES|36.74|-5.17
辛特拉|Sintra|PT|38.80|-9.38
卑爾根|Bergen|NO|60.39|5.32
特羅姆瑟|Tromsø|NO|69.65|18.96
朗伊爾城|Longyearbyen|SJ|78.22|15.65
羅瓦涅米|Rovaniemi|FI|66.50|25.73
奧爾堡|Aalborg|DK|57.05|9.92
卡帕多奇亞|Cappadocia|TR|38.64|34.83
以弗所|Ephesus|TR|37.94|27.34
佩特拉|Petra|JO|30.33|35.44
路克索|Luxor|EG|25.69|32.64
亞斯文|Aswan|EG|24.09|32.90
馬拉喀什|Marrakesh|MA|31.63|-7.99
舍夫沙萬|Chefchaouen|MA|35.17|-5.27
菲斯|Fez|MA|34.03|-5.00
廷巴克圖|Timbuktu|ML|16.77|-3.01
桑吉巴|Zanzibar|TZ|-6.16|39.20
暹粒（吳哥）|Siem Reap|KH|13.36|103.86
龍坡邦|Luang Prabang|LA|19.89|102.13
蒲甘|Bagan|MM|21.17|94.86
清邁|Chiang Mai|TH|18.79|98.98
清萊|Chiang Rai|TH|19.91|99.83
普吉|Phuket|TH|7.89|98.40
大叻|Da Lat|VN|11.94|108.44
會安|Hoi An|VN|15.88|108.33
檳城|George Town|MY|5.41|100.33
烏布|Ubud|ID|-8.51|115.26
加德滿都|Kathmandu|NP|27.72|85.32
博卡拉|Pokhara|NP|28.21|83.99
列城|Leh|IN|34.16|77.58
瓦拉納西|Varanasi|IN|25.32|82.97
齋浦爾|Jaipur|IN|26.91|75.79
馬爾地夫（馬利）|Malé|MV|4.18|73.51
皇后鎮|Queenstown|NZ|-45.03|168.66
瓦納卡|Wanaka|NZ|-44.70|169.13
凱恩斯|Cairns|AU|-16.92|145.77
烏魯魯|Uluru|AU|-25.34|131.04
大溪地（帕皮提）|Papeete|PF|-17.54|-149.57
復活節島|Easter Island|CL|-27.15|-109.43
庫斯科|Cusco|PE|-13.53|-71.97
馬丘比丘|Machu Picchu|PE|-13.16|-72.55
烏尤尼|Uyuni|BO|-20.46|-66.83
烏斯懷亞|Ushuaia|AR|-54.80|-68.30
坎昆|Cancún|MX|21.16|-86.85
瓦哈卡|Oaxaca|MX|17.07|-96.73
班夫|Banff|CA|51.18|-115.57
魁北克城|Québec City|CA|46.81|-71.21
黃刀鎮|Yellowknife|CA|62.45|-114.37
大峽谷|Grand Canyon|US|36.05|-112.14
檀香山|Honolulu|US|21.31|-157.86
費爾班克斯|Fairbanks|US|64.84|-147.72
伊爾庫茨克|Irkutsk|RU|52.29|104.28
敦煌|Dunhuang|CN|40.14|94.66
鳳凰古城|Fenghuang|CN|27.95|109.60
張家界|Zhangjiajie|CN|29.12|110.48
黃山|Huangshan|CN|29.71|118.34
烏鎮|Wuzhen|CN|30.75|120.49
陽朔|Yangshuo|CN|24.78|110.49
香格里拉|Shangri-La|CN|27.83|99.71
景德鎮|Jingdezhen|CN|29.27|117.18
平遙|Pingyao|CN|37.19|112.18
泉州|Quanzhou|CN|24.87|118.68
曲阜|Qufu|CN|35.58|116.99
漠河|Mohe|CN|52.97|122.54
稻城|Daocheng|CN|29.04|100.30
奈良|Nara|JP|34.69|135.83
鎌倉|Kamakura|JP|35.32|139.55
箱根|Hakone|JP|35.23|139.11
輕井澤|Karuizawa|JP|36.35|138.60
日光|Nikko|JP|36.72|139.70
高山|Takayama|JP|36.15|137.25
白川鄉|Shirakawa-go|JP|36.26|136.91
伊勢|Ise|JP|34.49|136.71
富良野|Furano|JP|43.34|142.38
由布院|Yufuin|JP|33.27|131.36
姬路|Himeji|JP|34.82|134.69
石垣島|Ishigaki|JP|24.34|124.16
屋久島|Yakushima|JP|30.35|130.52
九份|Jiufen|TW|25.11|121.84
墾丁|Kenting|TW|21.95|120.80
日月潭|Sun Moon Lake|TW|23.86|120.92
阿里山|Alishan|TW|23.51|120.80
金門|Kinmen|TW|24.43|118.32
開羅|Cairo|EG|30.04|31.24
雅典|Athens|GR|37.98|23.73'''

def strip(n):
    for s in ('特級市', '特別市', '廣域市', '市社', '市', '鎮'):
        if n.endswith(s) and len(n) - len(s) >= 2: n = n[:-len(s)]; break
    return FIX.get(n, n)
def dist(a, b): return math.hypot((a[3] - b[3]) * 111, (a[4] - b[4]) * 111 * math.cos(math.radians(a[3])))
rows = [(z, e, c, float(la), float(lo), 5e5) for z, e, c, la, lo in (l.split('|') for l in MORE.split('\n'))]
got = []
for f in load('ne_10m_populated_places'):
    p = f['properties']; iso = p['ISO_A2'] if len(p['ISO_A2']) == 2 and p['ISO_A2'].isalpha() else {'Kosovo': 'XK', 'Somaliland': 'SO'}.get(p['ADM0NAME'], '')
    if not (iso in ASIA or p['SCALERANK'] <= 4 or p['POP_MAX'] >= 300000 or p['ADM0CAP'] == 1): continue
    n = strip(S2T.convert(p['NAME_ZHT'] or p['NAME_ZH'] or p['NAME']).translate(KEEP))
    n = EN.get(iso + ' ' + ' '.join(p['NAME'].split()), n)
    if iso == 'CN' and p['NAME'] == 'Dali' and p['LONGITUDE'] > 105: n = '大荔'
    if iso == 'BR' and p['NAME'] == 'Vila Velha' and p['LATITUDE'] > 0: continue   # 這一筆座標是錯的
    if iso in ('CN', 'TW') and len(n) >= 3 and n[-1] in '區縣': n = n[:-1]
    got.append((n, p['NAME'].strip().replace('‎', '').replace('  ', ' '), iso, p['LATITUDE'], p['LONGITUDE'], max(p['POP_MAX'], 0) * (1.6 if p['ADM0CAP'] == 1 else 1)))
got.sort(key=lambda r: -r[5])
for r in got:
    if any(dist(r, o) < 25 and (r[0] == o[0] or r[1].lower() == o[1].lower() or o[1].lower() in r[1].lower()) for o in rows): continue
    rows.append(r)
rows.sort(key=lambda r: -r[5])
lines = []
for z, e, c, la, lo, pop in rows:
    s = T2S.convert(z)
    lines.append('|'.join([z, '' if s == z else s, e, c, f'{la:.2f}'.rstrip('0').rstrip('.'), f'{lo:.2f}'.rstrip('0').rstrip('.'), str(min(9, max(0, round(math.log2(max(pop, 1e4) / 1e4)))))]))
text = '\n'.join(lines)
assert '`' not in text and '\\' not in text and '$' not in text
open(os.path.join(OUT, 'places.mjs'), 'w', encoding='utf-8').write(HEAD + '// 每行：名字｜簡體（一樣就空）｜英文｜地區代碼｜緯度｜經度｜大小 0–9（由大到小排）。座標是城市的大概位置\nexport default `' + text + '`\n')
print('places', len(lines), os.path.getsize(os.path.join(OUT, 'places.mjs')))
