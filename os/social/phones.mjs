// 手機聯絡人：電話簿的一頁。號碼在這台裝置上認出來、排好，按下比對才送出去；伺服器只比對，不存號碼。
//   來源：Android Chrome 可以直接從聯絡人挑；其他手機貼上號碼，或選一個匯出的聯絡人檔案（.vcf、.csv）。
import { h, icon, btn, row, list, switchRow, name, nameOf, avatar, empty, css } from './kit.mjs';
import { rpc, minor, prefs } from './net.mjs';
import { pick, readText } from './media.mjs';
import { apply, chat, openPerson } from './person.mjs';
import { go } from './go.mjs';

/* ---------- 認號碼 ---------- */
const LANDS = [['886', '台灣'], ['852', '香港'], ['853', '澳門'], ['86', '中國大陸'], ['65', '新加坡'], ['60', '馬來西亞'], ['81', '日本'], ['82', '韓國'], ['1', '美國、加拿大'], ['44', '英國'], ['61', '澳洲'], ['64', '紐西蘭'], ['49', '德國'], ['33', '法國']];
const ZONES = { 'Asia/Hong_Kong': '852', 'Asia/Macau': '853', 'Asia/Shanghai': '86', 'Asia/Urumqi': '86', 'Asia/Singapore': '65', 'Asia/Kuala_Lumpur': '60', 'Asia/Tokyo': '81', 'Asia/Seoul': '82', 'Europe/London': '44', 'Europe/Berlin': '49', 'Europe/Paris': '33', 'Pacific/Auckland': '64' };
const here = () => { let z = ''; try { z = Intl.DateTimeFormat().resolvedOptions().timeZone; } catch { /* 舊瀏覽器 */ } return ZONES[z] || (z.startsWith('Australia/') ? '61' : /^(America\/(New_York|Chicago|Denver|Los_Angeles|Phoenix|Toronto|Vancouver|Anchorage)|Pacific\/Honolulu)$/.test(z) ? '1' : '886'); };
/** 一個號碼 → +886912345678；不是電話回空字串。cc＝沒寫國碼的時候當成哪裡的號碼 */
export function tidyPhone(raw, cc = '886') {
  const text = String(raw || '').normalize('NFKC').replace(/^\s*tel:/i, '').split(/#|;|,|ext|轉|分機/i)[0], plus = /^[\s(]*\+/.test(text); let s = text.replace(/\D/g, '');
  if (/^\s*(19|20)\d\d([-/.])\d{1,2}\2\d{1,2}\s*$/.test(text)) return '';   // 日期
  if (!plus && s.startsWith('00')) s = s.slice(2);
  else if (!plus) {
    if (cc === '1') s = s.length === 10 ? '1' + s : s.length === 11 && s[0] === '1' ? s : '';
    else if (cc === '86') s = /^1\d{10}$/.test(s) ? '86' + s : /^861\d{10}$/.test(s) ? s : /^0\d{9,11}$/.test(s) ? '86' + s.slice(1) : '';
    else if (!(s.startsWith(cc) && s.length >= cc.length + 8)) s = s.length >= 7 ? cc + s.replace(/^0+/, '') : '';
  }
  s = s.replace(/^(886|81|82|44|61|64|49|33|60)0+/, '$1'); return /^[1-9]\d{8,14}$/.test(s) ? '+' + s : '';
}
const NUM = /(?:\+|00)?[(\d][\d\s().\-–—]{5,22}\d/g, DAY = /^\(?(19|20)\d\d[-/.]\d{1,2}[-/.]\d{1,2}/;
/** 貼上來的一段字 → [{ phone, name }]：一行裡面號碼以外的字當名字 */
export function readNumbers(text, cc) {
  const out = [];
  for (const line of String(text || '').normalize('NFKC').split(/[\r\n]+/)) {
    const got = [...line.matchAll(NUM)].map((m) => m[0]).filter((x) => !DAY.test(x.trim())).map((x) => [x, tidyPhone(x, cc)]).filter((x) => x[1]); if (!got.length) continue;
    const cells = line.split(/[,\t]/), rest = (cells.length > 3 ? cells.find((c) => /[\p{L}]/u.test(c) && !/@|^\*/.test(c)) || '' : got.reduce((s, [x]) => s.replace(x, ' '), line)).replace(/^[\s"':,.、|\-–—*]+|[\s"':,.、|\-–—*]+$/g, '').replace(/\s+/g, ' ').slice(0, 24);
    for (const [, phone] of got) out.push({ phone, name: rest });
  }
  return out;
}
const quoted = (s, set) => { const b = []; s.replace(/=([0-9A-F]{2})|([\s\S])/gi, (_, x, c) => { if (x) b.push(parseInt(x, 16)); else b.push(...new TextEncoder().encode(c)); return ''; }); try { return new TextDecoder(set || 'utf-8').decode(new Uint8Array(b)); } catch { return new TextDecoder().decode(new Uint8Array(b)); } };
const plain = (s) => s.replace(/\\n/gi, ' ').replace(/\\([,;\\])/g, '$1').trim();
/** 聯絡人檔案（vCard 2.1、3.0、4.0）→ [{ phone, name }] */
export function readCards(text, cc) {
  const out = [], lines = String(text || '').replace(/\r\n?/g, '\n').replace(/\n[ \t]/g, '').split('\n'); let fn = '', n = '', tel = [];
  for (let i = 0; i < lines.length; i++) {
    let line = lines[i]; const at = line.indexOf(':'), head = line.slice(0, at), key = head.replace(/^[\w-]+\./, '').split(';')[0].toUpperCase(); if (at < 1) continue;
    if (key === 'BEGIN') { fn = ''; n = ''; tel = []; continue; }
    if (/QUOTED-PRINTABLE/i.test(head)) { while (line.endsWith('=') && i + 1 < lines.length) line = line.slice(0, -1) + lines[++i]; }
    const val = /QUOTED-PRINTABLE/i.test(head) ? quoted(line.slice(at + 1), /CHARSET=([\w-]+)/i.exec(head)?.[1]) : line.slice(at + 1);
    if (key === 'FN') fn = plain(val); else if (key === 'N') { const [a = '', b = ''] = val.split(/(?<!\\);/).map(plain); n = /[\u2e80-\u9fff]/.test(a + b) ? a + b : (b + ' ' + a).trim(); } else if (key === 'TEL') tel.push(val);
    else if (key === 'END') for (const t of tel) { const phone = tidyPhone(t, cc); if (phone) out.push({ phone, name: (fn || n).slice(0, 24) }); }
  }
  return out;
}
/** +886 912 345 678 */
const pretty = (p) => { const cc = LANDS.map((x) => x[0]).sort((a, b) => b.length - a.length).find((x) => p.startsWith('+' + x)) || p.slice(1, 3), s = p.slice(1 + cc.length), cut = { 8: [4, 4], 9: [3, 3, 3], 10: [3, 3, 4], 11: [3, 4, 4] }[s.length] || [3, 3, 3, 3, 3]; let i = 0; return '+' + cc + ' ' + cut.map((k) => s.slice(i, i += k)).filter(Boolean).join(' '); };

/* ---------- 匯出的步驟 ---------- */
const STEPS = () => (/iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  ? ['打開「聯絡資訊」，點左上角的「列表」', '按住「所有聯絡資訊」，點「輸出」', '存到「檔案」，回來選它'] : /Android/i.test(navigator.userAgent)
    ? ['打開「聯絡人」，在設定裡找「匯出」', '存成 .vcf 檔案', '回來選它'] : ['從手機或 Google 聯絡人匯出 .vcf 或 .csv', '傳到這台電腦', '回來選它']);
const picker = () => { try { const c = window.top.navigator.contacts; return typeof c?.select === 'function' ? c : null; } catch { return null; } };   // 只有最外層的頁面能叫出聯絡人

/* ---------- 畫面 ---------- */
export async function openPhones(stage) {
  await css(import.meta.url, './reach.css');
  return stage.push((v) => {
    v.title('手機聯絡人');
    if (minor()) { v.draw(() => empty({ icon: 'phone', title: '受保護帳號不用號碼找人', text: '掃對方的二維碼，或請對方給你邀請連結。', action: { label: '掃一掃', onclick: () => go(stage, 'scan') } })); return; }
    const book = new Map(), hits = new Map(), asked = new Set(); let cc = prefs.peek('phones')?.cc || here(), bare = false, draft = '', all = false, set = null, busy = false;
    const put = (got, quiet) => { let n = 0; for (const x of got) if (!book.has(x.phone)) { book.set(x.phone, x.name); n++; } else if (!book.get(x.phone) && x.name) book.set(x.phone, x.name); if (!got.length && !quiet) stage.toast('沒有認出電話號碼'); else if (got.length && !n && !quiet) stage.toast('這些號碼已經在上面了'); v.redraw(); return n; };
    const local = (t) => { if (/(^|[^\d+])0?\d{6,}/.test(t)) bare = true; };
    const write = (t) => { local(t); return put(readNumbers(t, cc)); };
    const file = stage.run(async () => { const [f] = await pick({ accept: '.vcf,.csv,.txt,text/vcard,text/x-vcard,text/csv,text/plain' }); if (!f || !v.alive) return; if (f.size > 40e6) throw new Error('這個檔案太大了，分成幾次匯出再試。'); const t = await readText(f), got = /BEGIN:VCARD/i.test(t) ? readCards(t, cc) : readNumbers(t, cc); if (v.alive) { local(t); put(got); } });
    const choose = stage.run(async () => { const got = await picker().select(['name', 'tel'], { multiple: true }).catch((e) => { if (/abort|InvalidState/i.test(e.name)) return []; throw e; }); if (got.length && v.alive) { const t = got.flatMap((p) => (p.tel || []).map((x) => [x, p.name?.[0] || ''])); t.forEach(([x]) => local(x)); put(t.map(([x, who]) => ({ phone: tidyPhone(x, cc), name: who.slice(0, 24) })).filter((x) => x.phone)); } });
    const land = stage.run(async () => { const id = await stage.choose({ title: '沒寫國碼的號碼', value: cc, items: LANDS.map(([c, n]) => ({ id: c, title: n + ' +' + c })) }); if (!id || id === cc || !v.alive) return; const old = cc; cc = id; prefs.set('phones', { cc }); for (const [p, who] of [...book]) if (p.startsWith('+' + old) && !asked.has(p)) { const q = tidyPhone(p.slice(1 + old.length), cc); book.delete(p); if (q && !book.has(q)) book.set(q, who); } v.redraw(); });
    const compare = stage.run(async () => {
      if (draft.trim() && write(draft)) draft = ''; const todo = [...book.keys()].filter((p) => !asked.has(p)); if (!todo.length || busy) return; busy = true; v.redraw();
      try { for (let i = 0; i < todo.length && v.alive; i += 200) { const part = todo.slice(i, i + 200), r = await rpc('phones', { p_phones: part }); part.forEach((p) => asked.add(p)); r.people.forEach((x) => hits.set(x.phone, x.person)); v.redraw(); } if (!hits.size) stage.toast('沒有找到用這些號碼的人'); }
      finally { busy = false; if (v.alive) v.redraw(); }
    });
    const add = (phone, p) => stage.run(async () => { const r = await apply(stage, p); if (!r || !v.alive) return; hits.set(phone, { ...p, state: r.state === 'not_found' ? 'none' : r.state }); v.redraw(); stage.toast(r.state === 'friend' ? '你們是好友了' : r.state === 'not_found' ? '對方現在不接受申請' : '申請已送出'); });
    const act = (phone, p) => (p.state === 'friend' ? btn('傳訊息', stage.run(async () => chat((await rpc('direct', { p_friend: p.id })).room)), { small: true }) : p.state === 'pending_out' ? h('span.done', '等對方通過') : p.state === 'pending_in' ? btn('去通過', () => openPerson(stage, { person: p }), { small: true }) : btn('加好友', add(phone, p), { small: true, kind: 'soft' }));
    const load = async () => { try { set = await rpc('privacy'); } catch { set = null; } if (v.alive) v.redraw(); };
    const line = ([p, who]) => h('div.ln', { key: p, class: asked.has(p) && 'miss' }, h('span.nm', who ? name(who) : null), h('i.dots', { 'aria-hidden': 'true' }), h('b', pretty(p)), h('button.so-ib', { 'aria-label': '拿掉 ' + (who || pretty(p)), disabled: busy, onclick: () => { book.delete(p); v.redraw(); } }, icon('x', 16)));
    v.draw(() => {
      const lines = [...book].filter(([p]) => !hits.has(p)), fresh = lines.filter(([p]) => !asked.has(p)), old = lines.filter(([p]) => asked.has(p)), show = all ? fresh : fresh.slice(0, 40);
      v.right(bare || cc !== here() ? h('button.so-tb', { onclick: () => land(), 'aria-label': '沒寫國碼的號碼當成哪裡的' }, LANDS.find((x) => x[0] === cc)[1] + ' +' + cc) : null);
      v.foot(fresh.length || draft.trim() ? btn(busy ? '比對中…' : fresh.length ? `比對 ${fresh.length} 個號碼` : '比對', compare, { kind: 'main', block: true, disabled: busy }) : null);
      return h('div.re-tel', h('div.re-book', { key: 'book' },
        hits.size > 0 && h('h2', { key: 'h' }, '找到 ' + hits.size + ' 位'),
        [...hits].map(([phone, p]) => h('div.hit', { key: 'h' + phone }, h('button.who', { onclick: () => openPerson(stage, { person: p }) }, avatar(p, 40), h('span', h('b', name(nameOf(p))), h('small', book.get(phone) ? ['通訊錄裡叫', name(book.get(phone))] : pretty(phone)))), act(phone, p))),
        show.map(line), fresh.length > show.length && h('button.more', { key: 'more', onclick: () => { all = true; v.redraw(); } }, '還有 ' + (fresh.length - show.length) + ' 個'),
        h('div.ln.in', { key: 'in' }, h('input', { value: draft, inputmode: 'tel', placeholder: book.size ? '再加一個' : '寫上或貼上號碼', 'aria-label': '電話號碼', autocomplete: 'off', enterkeyhint: 'done', disabled: busy, oninput: (e) => { draft = e.currentTarget.value; v.redraw(); }, onkeydown: (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); if (draft.trim() && write(draft)) { draft = ''; v.redraw(); } } }, onpaste: (e) => { const t = e.clipboardData?.getData('text') || ''; if (/[\r\n]/.test(t) || tidyPhone(t, cc)) { e.preventDefault(); if (write(t)) { draft = ''; v.redraw(); } } } })),
        old.length > 0 && h('p.miss', { key: 'miss' }, `另外 ${old.length} 個沒有找到，可能還沒用 WARMTH，或是關掉了手機號碼搜尋。`),
        h('i.rest', { key: 'rest', 'aria-hidden': 'true' })),
      h('p.so-note.so-safe', icon('shield-check'), '號碼只拿來比對，不會存起來'),
      h('div.re-from', { key: 'from' }, picker() && btn('從聯絡人挑', choose, { icon: 'contact' }), btn('選聯絡人檔案', file, { icon: 'file' }), h('button.how', { onclick: () => stage.sheet({ title: '匯出聯絡人', body: h('ol.re-steps', STEPS().map((t) => h('li', t))) }) }, '怎麼匯出')),
      set && list(set.tel ? switchRow({ key: 'me', title: '別人能用我的號碼找到我', sub: ['尾號 ', name(set.tel)], on: set.phone, onchange: async (on) => { set = await rpc('privacy', { p_options: { phone: on } }); } }) : row({ key: 'bind', title: '讓別人用號碼找到我', value: '先綁定手機', onclick: () => window.WOS.go('Account') })));
    });
    load();
  });
}
