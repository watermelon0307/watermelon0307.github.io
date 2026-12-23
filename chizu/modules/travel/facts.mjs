// 旅行的純函式：國家小卡、時差、行李起草、讀地圖連結、讀訂位信、一天的順序。不碰資料庫，測試直接叫。
import { isoToZoned, zonedToISO } from '../../cal/tz.mjs';
import { addDays, diffDays } from '../../core/time.mjs';

const p2 = (n) => String(n).padStart(2, '0');
// ── 國家：時區、貨幣、插座型式、電壓、報警、救護車 ──
const c = (tz, cur, plug, volt, police, ambulance = police) => ({ tz, cur, plug, volt, police, ambulance });
const eu = (city, plug = 'C F', cur = 'EUR') => c('Europe/' + city, cur, plug, 230, '112');
export const COUNTRY = {
  TW: c('Asia/Taipei', 'TWD', 'A B', 110, '110', '119'), JP: c('Asia/Tokyo', 'JPY', 'A B', 100, '110', '119'), KR: c('Asia/Seoul', 'KRW', 'C F', 220, '112', '119'), CN: c('Asia/Shanghai', 'CNY', 'A C I', 220, '110', '120'),
  HK: c('Asia/Hong_Kong', 'HKD', 'G', 220, '999'), MO: c('Asia/Macau', 'MOP', 'G', 220, '999'), SG: c('Asia/Singapore', 'SGD', 'G', 230, '999', '995'), MY: c('Asia/Kuala_Lumpur', 'MYR', 'G', 240, '999'),
  TH: c('Asia/Bangkok', 'THB', 'A B C O', 230, '191', '1669'), VN: c('Asia/Ho_Chi_Minh', 'VND', 'A C', 220, '113', '115'), PH: c('Asia/Manila', 'PHP', 'A B', 220, '911'), ID: c('Asia/Jakarta', 'IDR', 'C F', 230, '110', '119'),
  KH: c('Asia/Phnom_Penh', 'KHR', 'A C G', 230, '117', '119'), IN: c('Asia/Kolkata', 'INR', 'C D M', 230, '112'), NP: c('Asia/Kathmandu', 'NPR', 'C D M', 230, '100', '102'), LK: c('Asia/Colombo', 'LKR', 'D G', 230, '119', '1990'), AE: c('Asia/Dubai', 'AED', 'G', 230, '999', '998'),
  GB: c('Europe/London', 'GBP', 'G', 230, '999'), IE: c('Europe/Dublin', 'EUR', 'G', 230, '112'), FR: eu('Paris', 'C E'), DE: eu('Berlin'), IT: eu('Rome', 'C F L'), ES: eu('Madrid'), PT: eu('Lisbon'), NL: eu('Amsterdam'), BE: eu('Brussels', 'C E'), AT: eu('Vienna'), GR: eu('Athens'), HR: eu('Zagreb'), SI: eu('Ljubljana'), SK: eu('Bratislava', 'C E'), FI: eu('Helsinki'),
  CZ: eu('Prague', 'C E', 'CZK'), HU: eu('Budapest', 'C F', 'HUF'), PL: eu('Warsaw', 'C E', 'PLN'), CH: eu('Zurich', 'C J', 'CHF'), SE: eu('Stockholm', 'C F', 'SEK'), NO: eu('Oslo', 'C F', 'NOK'), DK: eu('Copenhagen', 'C E F K', 'DKK'), TR: eu('Istanbul', 'C F', 'TRY'), IS: c('Atlantic/Reykjavik', 'ISK', 'C F', 230, '112'),
  US: c('America/New_York', 'USD', 'A B', 120, '911'), CA: c('America/Toronto', 'CAD', 'A B', 120, '911'), MX: c('America/Mexico_City', 'MXN', 'A B', 127, '911'), GU: c('Pacific/Guam', 'USD', 'A B', 120, '911'), PW: c('Pacific/Palau', 'USD', 'A B', 120, '911'),
  AU: c('Australia/Sydney', 'AUD', 'I', 230, '000'), NZ: c('Pacific/Auckland', 'NZD', 'I', 230, '111'), EG: c('Africa/Cairo', 'EGP', 'C F', 220, '122', '123')
};
// 一個國家好幾個時區的：用經度分
const WIDE = {
  US: [[-155, 'Pacific/Honolulu'], [-140, 'America/Anchorage'], [-114.5, 'America/Los_Angeles'], [-101, 'America/Denver'], [-86.5, 'America/Chicago'], [0, 'America/New_York']], CA: [[-120, 'America/Vancouver'], [-102, 'America/Edmonton'], [-88, 'America/Winnipeg'], [-67, 'America/Toronto'], [0, 'America/Halifax']],
  AU: [[129, 'Australia/Perth'], [141, 'Australia/Adelaide'], [180, 'Australia/Sydney']], ID: [[115, 'Asia/Jakarta'], [125, 'Asia/Makassar'], [180, 'Asia/Jayapura']]
};
export function zoneOf(spot) { if (!spot) return null; if (spot.tz) return spot.tz; const { iso, lng, lat } = spot; if (iso === 'AU' && lng > 141 && lat > -28.2) return 'Australia/Brisbane'; return WIDE[iso] && Number.isFinite(lng) ? WIDE[iso].find(([max]) => lng <= max)[1] : COUNTRY[iso]?.tz || null; }
const offset = (tz, date) => { const o = isoToZoned(zonedToISO(date, '12:00', tz), tz)?.offset, m = /([+-])(\d\d):?(\d\d)/.exec(o || ''); return m ? (m[1] === '-' ? -1 : 1) * (+m[2] * 60 + +m[3]) : 0; };
/** 比家裡快幾分鐘（夏令時間照那一天算） */
export const timeGap = (tz, home, date) => (tz && home ? offset(tz, date) - offset(home, date) : 0);
export function gapText(min) { if (!min) return '跟家裡同一個時間'; const n = Math.abs(min), h = Math.floor(n / 60), m = n % 60; return `比家裡${min > 0 ? '快' : '慢'}${h ? ` ${h} 小時` : ''}${m ? ` ${m} 分鐘` : ''}`; }
/** 台灣的插頭插不插得進去、電壓差多少 */
export function plugText(iso) { const x = COUNTRY[iso]; if (!x) return ''; const fits = x.plug.split(' ').includes('A'); return (fits ? '台灣的插頭可以直接插' : `要帶轉接頭（${x.plug.replace(/ /g, '、')} 型）`) + (x.volt > 130 ? `。電壓 ${x.volt}V，吹風機先看有沒有寫 100–240V` : ''); }
export const needsPlug = (iso) => !!COUNTRY[iso] && !COUNTRY[iso].plug.split(' ').includes('A');

// ── 日期與階段 ──
export const daysOfTrip = (t) => (t?.start && t.end && t.end >= t.start ? Array.from({ length: Math.min(120, diffDays(t.start, t.end) + 1) }, (_, i) => addDays(t.start, i)) : []);
export const phase = (t, day) => (!t.start ? 'wish' : day < t.start ? 'ahead' : day > t.end ? 'past' : 'now');

/** 一天的順序：有寫時間的照時間，沒寫的留在自己拖的位置 */
export function sortDay(list) { const row = [...list].sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || (a.at || '99').localeCompare(b.at || '99')), timed = row.filter((s) => s.at).sort((a, b) => a.at.localeCompare(b.at)); return row.map((s) => (s.at ? timed.shift() : s)); }
/** 兩點的直線距離（公里） */
export function km(a, b) { if (!a || !b) return null; const r = Math.PI / 180, x = Math.sin(((b.lat - a.lat) * r) / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lng - a.lng) * r) / 2) ** 2; return 2 * 6371 * Math.asin(Math.sqrt(x)); }
export const kmText = (n) => (n < 0.95 ? `${Math.max(1, Math.round(n * 10)) * 100} 公尺` : n < 10 ? `${n.toFixed(1)} 公里` : `${Math.round(n)} 公里`);

// ── 地圖連結：Google、Apple 地圖貼過來的，或直接貼座標 ──
export function readPlace(text) {
  const t = String(text || '').trim(); if (!t) return null; if (/(?:maps\.app\.goo\.gl|goo\.gl\/maps)\//.test(t)) return { short: true };
  let s = t; try { s = decodeURIComponent(t.replace(/\+/g, ' ')); } catch { /* 有些網址帶著壞掉的百分號，照原樣讀 */ }
  const N = '(-?\\d{1,3}\\.\\d{2,})', at = (re) => new RegExp(re.replaceAll('#', N)).exec(s), m = at('!3d#!4d#') || at('@#,#') || at('[?&](?:q|ll|query|center|destination)=#,\\s*#') || at('^geo:#,#') || at('^#\\s*[,，\\s]\\s*#$'); if (!m) return null;
  const lat = +m[1], lng = +m[2]; if (Math.abs(lat) > 85 || Math.abs(lng) > 180) return null; const name = /\/place\/([^/@?]+)/.exec(s)?.[1] || /[?&]q=([^&\d-][^&]*)/.exec(s)?.[1] || ''; return { lat, lng, name: name.trim() };
}
export const mapURL = (s, name = s?.name) => (s && Number.isFinite(s.lat) ? `https://www.google.com/maps/search/?api=1&query=${s.lat},${s.lng}` : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(name || '')}`);
export const routeURL = (list) => { const p = list.map((s) => `${s.lat},${s.lng}`); return p.length < 2 ? mapURL(list[0]) : `https://www.google.com/maps/dir/?api=1&origin=${p[0]}&destination=${p.at(-1)}${p.length > 2 ? `&waypoints=${encodeURIComponent(p.slice(1, -1).slice(0, 9).join('|'))}` : ''}`; };

/** 快速加一個地方：「10:00 清水寺」「下午三點 錦市場」「https://maps…」 */
const HAN = { 一: 1, 二: 2, 兩: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10, 十一: 11, 十二: 12 };
export function readStop(text) {
  const link = /(?:https?:\/\/|geo:)\S+/.exec(text)?.[0], spot = link ? readPlace(link) : null; let s = String(text).replace(link || /$^/, ' '), at = null; const m = /(早上|上午|中午|下午|傍晚|晚上|凌晨)?\s*(?:(\d{1,2})\s*[:：]\s*(\d{2})|(\d{1,2}|十[一二]?|[一二兩三四五六七八九])\s*點\s*(半|\d{1,2}分?)?)/.exec(s);
  if (m) { let h = m[2] ? +m[2] : +m[4] || HAN[m[4]]; const min = m[3] ? +m[3] : m[5] === '半' ? 30 : parseInt(m[5], 10) || 0; if (/下午|傍晚|晚上/.test(m[1] || '') && h < 12) h += 12; if (h < 24 && min < 60) { at = `${p2(h)}:${p2(min)}`; s = s.replace(m[0], ' '); } }
  const title = s.replace(/^[\s:：,，、.・\-–去到]+|[\s,，。]+$/g, '').trim() || spot?.name || ''; return { title, at, spot: spot && !spot.short ? { ...spot, name: spot.name || title } : null, short: !!spot?.short };
}

// ── 行李：天數、氣溫、會不會下雨、去做什麼，決定帶什麼帶幾件 ──
export const PURPOSES = ['城市走走', '海邊玩水', '爬山', '露營', '泡湯', '滑雪', '出差', '看表演', '帶小孩', '帶毛孩'];
export const GROUPS = ['證件和錢', '衣服', '盥洗', '電子', '藥', '這次特別要帶', '其他'];
const EXTRA = {
  海邊玩水: ['泳衣', '拖鞋', '防水袋', '毛巾'], 爬山: ['登山鞋', '水壺', '頭燈', '雨衣', '行動糧'], 露營: ['睡袋', '頭燈', '防蚊液', '垃圾袋'], 泡湯: ['泳衣', '髮圈', '小毛巾'], 滑雪: ['防水手套', '雪鏡', '厚襪子 ×2', '護唇膏'], 出差: ['筆電和充電器', '名片', '一套正式的衣服', '簡報備份'], 看表演: ['票', '望遠鏡', '應援小物'], 帶小孩: ['尿布和濕紙巾', '換洗衣服多兩套', '點心和水壺', '兒童手冊'], 帶毛孩: ['牽繩和外出籠', '飼料和碗', '疫苗本', '撿便袋']
};
export function draftPack({ days = 3, low, high, wet, abroad, iso, purpose = [], clothes = null, always = [] }) {
  const out = [], put = (group, title, qty = 1) => { if (!out.some((x) => x.title === title)) out.push({ group, title, ...(qty > 1 && { qty }) }); }, cold = low ?? 20, hot = high ?? 25;
  (abroad ? ['護照', '外幣現金', '信用卡', '機票和住宿的憑證', '旅平險資料'] : ['身分證、健保卡', '現金和信用卡']).forEach((t) => put('證件和錢', t));
  if (clothes?.length) clothes.forEach((t) => put('衣服', t)); else { put('衣服', '上衣', Math.min(6, days)); put('衣服', '褲子或裙子', Math.max(1, Math.min(4, Math.ceil(days / 2)))); if (cold < 20) put('衣服', cold < 12 ? '保暖的外套' : '薄外套'); }
  put('衣服', '內衣褲', Math.min(8, days + 1)); put('衣服', '襪子', Math.min(7, days)); put('衣服', '睡衣'); if (cold < 12) put('衣服', '發熱衣', Math.min(4, Math.ceil(days / 2))); if (cold < 6) ['毛帽', '手套', '圍巾'].forEach((t) => put('衣服', t)); if (hot >= 28) ['帽子', '太陽眼鏡'].forEach((t) => put('衣服', t)); if (days > 5) put('衣服', '洗衣袋');
  ['牙刷牙膏', '洗面乳、保養品'].forEach((t) => put('盥洗', t)); if (hot >= 25 || purpose.includes('海邊玩水')) put('盥洗', '防曬');
  ['手機充電器', '行動電源', '耳機'].forEach((t) => put('電子', t)); if (abroad) put('電子', '網卡或 eSIM'); if (needsPlug(iso)) put('電子', `轉接頭（${COUNTRY[iso].plug.replace(/ /g, '、')} 型）`);
  ['平常在吃的藥', '腸胃藥、止痛藥', 'OK 繃'].forEach((t) => put('藥', t)); if (wet) put('這次特別要帶', '雨傘'); purpose.forEach((p) => (EXTRA[p] || []).forEach((t) => put('這次特別要帶', t))); always.forEach((t) => put('其他', t)); return out;
}
/** 重新起草不能把已經裝好的、自己加的弄不見 */
export function mergePack(old, fresh, uid) { const have = new Map(old.map((x) => [x.title, x])), keep = old.filter((x) => x.done || x.own || fresh.some((f) => f.title === x.title)); return [...keep.map((x) => { const f = fresh.find((y) => y.title === x.title); return f && !x.done ? { ...x, qty: f.qty, group: f.group } : x; }), ...fresh.filter((f) => !have.has(f.title)).map((f) => ({ ...f, id: uid(), done: false }))]; }
export const packedOf = (list = []) => ({ done: list.filter((x) => x.done).length, all: list.length });

// ── 訂位信、簡訊、截圖認出來的字 → 一張票 ──
const PORTS = Object.fromEntries('TPE桃園TW TSA松山TW KHH高雄TW RMQ台中TW TNN台南TW HUN花蓮TW TTT台東TW MZG澎湖TW KNH金門TW LZN南竿TW HND羽田JP NRT成田JP KIX關西JP ITM伊丹JP UKB神戶JP NGO名古屋JP CTS新千歲JP HKD函館JP SDJ仙台JP FUK福岡JP KOJ鹿兒島JP KMJ熊本JP HIJ廣島JP OKJ岡山JP TAK高松JP OKA那霸JP ISG石垣JP KMQ小松JP KIJ新潟JP ICN仁川KR GMP金浦KR PUS釜山KR CJU濟州KR TAE大邱KR HKG香港HK MFM澳門MO PVG上海浦東CN SHA上海虹橋CN PEK北京首都CN PKX北京大興CN CAN廣州CN SZX深圳CN XMN廈門CN CTU成都CN BKK曼谷蘇凡納布TH DMK曼谷廊曼TH CNX清邁TH HKT普吉TH USM蘇美TH SIN新加坡SG KUL吉隆坡MY PEN檳城MY BKI亞庇MY DPS峇里島ID CGK雅加達ID MNL馬尼拉PH CEB宿霧PH MPH長灘島PH HAN河內VN SGN胡志明市VN DAD峴港VN PQC富國島VN CXR芽莊VN PNH金邊KH DXB杜拜AE IST伊斯坦堡TR LHR倫敦希斯洛GB CDG巴黎戴高樂FR FRA法蘭克福DE MUC慕尼黑DE AMS阿姆斯特丹NL VIE維也納AT PRG布拉格CZ FCO羅馬IT MXP米蘭IT BCN巴塞隆納ES MAD馬德里ES ZRH蘇黎世CH HEL赫爾辛基FI KEF雷克雅維克IS LAX洛杉磯US SFO舊金山US SEA西雅圖US JFK紐約甘迺迪US ONT安大略US HNL檀香山US GUM關島GU ROR帛琉PW YVR溫哥華CA YYZ多倫多CA SYD雪梨AU MEL墨爾本AU BNE布里斯本AU PER伯斯AU AKL奧克蘭NZ'.split(' ').map((x) => [x.slice(0, 3), { code: x.slice(0, 3), name: x.slice(3, -2), iso: x.slice(-2) }]));
const PORT_TZ = { LAX: 'America/Los_Angeles', SFO: 'America/Los_Angeles', SEA: 'America/Los_Angeles', ONT: 'America/Los_Angeles', HNL: 'Pacific/Honolulu', YVR: 'America/Vancouver', DPS: 'Asia/Makassar', BNE: 'Australia/Brisbane', PER: 'Australia/Perth' };
export const portOf = (text) => { const code = /\b([A-Z]{3})\b/.exec(String(text || '').toUpperCase())?.[1]; return PORTS[code] || null; };
export const portTz = (text) => { const p = portOf(text); return p ? PORT_TZ[p.code] || COUNTRY[p.iso]?.tz || null : null; };
const AIRLINES = Object.fromEntries('BR長榮 CI華航 JX星宇 IT台灣虎航 AE華信 B7立榮 MM樂桃 GK捷星日本 JL日航 NH全日空 7G星悅 BC天馬 CX國泰 UO香港快運 HX香港航空 NX澳門航空 KE大韓 OZ韓亞 7C濟州 TW德威 LJ真航空 BX釜山航空 TG泰航 SL泰獅 FD泰亞航 VZ泰越捷 AK亞航 D7亞航長程 VJ越捷 VN越南航空 SQ新航 TR酷航 MH馬航 OD峇迪 PR菲航 5J宿霧太平洋 GA印尼鷹航 EK阿聯酋 QR卡達 TK土耳其航空 UA聯合 DL達美 AA美國航空 AC加航 HA夏威夷 NZ紐航 QF澳航 JQ捷星 KL荷航 AF法航 LH漢莎 OS奧航 BA英航 AY芬航 CZ南航 MU東航 CA國航 MF廈航 HO吉祥 9C春秋'.split(' ').map((x) => [x.slice(0, 2), x.slice(2)]));
const MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
/** 文字裡的日期，依出現的位置：[{ date, at }]。沒寫年的，過去太久就當明年 */
export function datesIn(text, day) {
  const out = [], put = (at, y, m, d) => { if (m < 1 || m > 12 || d < 1 || d > 31) return; let date = `${y || day.slice(0, 4)}-${p2(m)}-${p2(d)}`; if (!y && diffDays(date, day) > 60) date = `${+day.slice(0, 4) + 1}-${p2(m)}-${p2(d)}`; if (!out.some((x) => Math.abs(x.at - at) < 4)) out.push({ date, at }); };
  for (const m of text.matchAll(/(\d{4})\s*[-/.年]\s*(\d{1,2})\s*[-/.月]\s*(\d{1,2})/g)) put(m.index, +m[1], +m[2], +m[3]);
  for (const m of text.matchAll(/(\d{1,2})[\s-]?(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?,?[\s-]*(\d{4}|\d{2}(?!:))?/gi)) put(m.index, m[3] ? (m[3].length === 2 ? 2000 + +m[3] : +m[3]) : null, MON[m[2].toLowerCase()], +m[1]);
  for (const m of text.matchAll(/(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?!\d|:),?\s*(\d{4})?/gi)) put(m.index, m[3] ? +m[3] : null, MON[m[1].toLowerCase()], +m[2]);
  for (const m of text.matchAll(/(?:^|[^\d/.-])(\d{1,2})\s*[/月]\s*(\d{1,2})(?!\d|[/.]\d)/g)) { const at = m.index + m[0].search(/\d/); if (!/\d{4}\s*[-/.年]\s*$/.test(text.slice(Math.max(0, at - 7), at))) put(at, null, +m[1], +m[2]); }
  return out.sort((a, b) => a.at - b.at);
}
const timesIn = (text) => [...text.matchAll(/(?:(上午|下午|晚上|早上|AM|PM)\s*)?\b(\d{1,2})[:：](\d{2})(?!\d)\s*(AM|PM)?/gi)].map((m) => { let h = +m[2]; const pm = /下午|晚上|PM/i.test(`${m[1] || ''}${m[4] || ''}`), am = /上午|早上|AM/i.test(`${m[1] || ''}${m[4] || ''}`); if (pm && h < 12) h += 12; if (am && h === 12) h = 0; return h < 24 && +m[3] < 60 ? { t: `${p2(h)}:${m[3]}`, at: m.index } : null; }).filter(Boolean);
const codeIn = (t) => /(?:訂位代[號碼]|訂位編號|預[訂約](?:代碼|編號|號碼)|訂單(?:編號|號碼)|確認(?:號碼|碼|編號)|取票(?:號碼|序號|代碼)|booking\s*(?:reference|ref|number|no|id|code)|reservation\s*(?:number|no|code)|confirmation\s*(?:number|no|code)?|PNR|record locator)\s*(?:[:：#.]|是|為)?\s*#?\s*([A-Z0-9][A-Z0-9-]{4,17})/i.exec(t)?.[1] || '';
const after = (t, re) => { const m = re.exec(t); return m ? m[1].split(/\n|，|,(?=\s*\d)|\s{3,}/)[0].trim().slice(0, 80) : ''; };
/** 讀不出來回 null */
export function readBooking(text, day) {
  const t = String(text || '').replace(/\r/g, ''), dates = datesIn(t, day), times = timesIn(t), code = codeIn(t), seat = after(t, /(?:座位|座號|seat)\s*[:：]?\s*(\d{1,2}\s?車\s?\d{1,2}\s?[A-K]?|\d{1,3}\s?[A-K]\b)/i), price = +(/(?:總(?:金額|價|計)|票價|合計|total|TWD|NT\$?)\s*[:：]?\s*(?:TWD|NT\$?)?\s*([\d,]{3,})/i.exec(t)?.[1] || '').replace(/,/g, '') || null;
  const fl = [...t.matchAll(/\b([A-Z]\d|\d[A-Z]|[A-Z]{2})[\s-]?(\d{2,4})\b/g)].find((m) => AIRLINES[m[1]]), base = { code, seat, price, date: dates[0]?.date || null };
  if (fl) { const ports = [...t.matchAll(/\b([A-Z]{3})\b/g)].map((m) => m[1]).filter((x, i, l) => PORTS[x] && l.indexOf(x) === i), next = dates.find((d) => dates[0] && d.date !== dates[0].date && diffDays(dates[0].date, d.date) === 1); return { ...base, type: 'flight', title: `${AIRLINES[fl[1]]} ${fl[1]}${fl[2]}`, from: ports[0] || '', to: ports[1] || '', at: times[0]?.t || null, toAt: times[1]?.t || null, toDate: next?.date || base.date, score: (ports.length > 1 ? 0.5 : 0.2) + (dates.length ? 0.3 : 0) + (times.length ? 0.15 : 0) }; }
  if (/入住|check[\s-]?in|退房|check[\s-]?out/i.test(t)) {
    const near = (re, list) => { const m = re.exec(t); return m ? list.filter((x) => x.at >= m.index).sort((a, b) => a.at - b.at)[0] : null; }, a = near(/入住|check[\s-]?in/i, dates) || dates[0], b = near(/退房|check[\s-]?out/i, dates) || dates[1];
    const name = after(t, /(?:飯店|旅館|民宿|住宿|hotel|property)(?:名稱|name)?\s*[:：]\s*(.+)/i) || (t.split('\n').map((x) => x.trim()).find((x) => x.length < 50 && /飯店|酒店|旅館|旅店|民宿|會館|hotel|hostel|inn|resort/i.test(x) && !/訂|確認|感謝|thank/i.test(x)) || ''); return { ...base, type: 'stay', title: name || '住宿', address: after(t, /(?:地址|address)\s*[:：]?\s*(.+)/i), phone: after(t, /(?:電話|tel|phone)\s*[:：]?\s*([+\d][\d\s()-]{6,})/i), date: a?.date || null, at: times[0]?.t || null, toDate: b?.date || null, toAt: times[1]?.t || null, score: 0.4 + (dates.length > 1 ? 0.4 : 0.1) + (name ? 0.1 : 0) };
  }
  const rail = /(高鐵|台鐵|自強|莒光|普悠瑪|太魯閣|新幹線|のぞみ|ひかり|さくら|KTX|JR)/.exec(t);
  if (rail) { const no = /(?:車次|第)\s*[:：]?\s*(\d{2,4})|(\d{3,4})\s*(?:次|車次)/.exec(t), way = /([\u4e00-\u9fff]{2,4}?)站?\s*(?:→|->|－|—|往|到|至|>)\s*([\u4e00-\u9fff]{2,4}?)(?:站|\s|$|，|,|\d)/.exec(t); return { ...base, type: 'train', title: `${rail[1]}${no ? ` ${no[1] || no[2]}` : ''}`, from: way?.[1] || '', to: way?.[2] || '', at: times[0]?.t || null, toAt: times[1]?.t || null, toDate: base.date, score: (way ? 0.45 : 0.15) + (dates.length ? 0.3 : 0) + (times.length ? 0.15 : 0) }; }
  return null;
}
/** 護照：很多國家要回來那天之後還有六個月 */
export function passportText(until, end) { if (!until) return null; const left = diffDays(end, until); return left < 0 ? { bad: true, text: '回來之前就過期了，要先換' } : left < 183 ? { bad: true, text: `回來那天只剩 ${Math.max(1, Math.round(left / 30.4))} 個月，很多國家要六個月以上` } : { bad: false, text: '夠用' }; }
