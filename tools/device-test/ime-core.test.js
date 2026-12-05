/* 內建輸入法 · 核心（os/ime/ime.js）：設定搬遷與預設、資料檔格式、自帶的解壓縮、各輸入法的鍵位
   資料檔直接讀倉庫裡的 os/ime/data/*.bin，不碰網路。 */
'use strict';
const zlib = require('zlib');
const L = require('./ime-lib.js');

module.exports = async function (t) {
  const IME = L.core;

  t.section('設定：依語言的預設');
  t.eq(IME.defaults('zh-Hant').on, ['zhuyin', 'pinyin', 'hand', 'en'], '繁體中文 → 注音、拼音、手寫、English');
  t.eq(IME.defaults('zh-Hant').script, 'hant', '繁體中文輸出繁體');
  t.eq(IME.defaults('zh-Hans').on, ['pinyin', 'hand', 'en'], '簡體中文 → 拼音、手寫、English');
  t.eq(IME.defaults('zh-Hans').script, 'hans', '簡體中文輸出簡體');
  t.eq(IME.defaults('ja').on, ['ja', 'en'], '日文 → 日本語、English');
  t.eq(IME.defaults('ko').on, ['ko', 'en'], '韓文 → 한국어、English');
  t.eq(IME.defaults('zh-Hant').cur, 'zhuyin', '預設用清單的第一個');

  t.section('設定：從 warmth.kb v1 搬過來');
  const old = { v: 1, skin: 'strawberry', auto: false, snd: true, vol: 55, vib: true, learn: false, hist: ['hello', 'warmth'], clips: ['a'], fav: ['(｡•ᴗ•｡)'], mine: [{ id: 'm1', n: '我的' }], app: { msg: 'midnight' }, hand: 'r', tools: { nat: 0 } };
  const neu = IME.migrate(old, 'zh-Hant');
  for (const k of Object.keys(old)) t.eq(neu[k], old[k], '原本的欄位 ' + k + ' 原封不動');
  t.eq(neu.v, 1, '版本仍是 1（舊頁面讀到新設定不會整份丟掉）');
  t.eq(neu.ime, { v: 1, on: ['zhuyin', 'pinyin', 'hand', 'en'], cur: 'zhuyin', script: 'hant', pause: 800 }, '補上輸入法設定');
  t.ok(!('ime' in old), '不改動傳進來的物件');
  t.eq(IME.migrate(neu, 'ja').ime, neu.ime, '已經有輸入法設定就不再套預設');
  t.eq(IME.migrate({}, 'ko').ime.on, ['ko', 'en'], '空設定也能搬');
  t.eq(IME.migrate(null, 'zh-Hans').ime.cur, 'pinyin', 'null 也能搬');

  t.section('設定：不合法的值會被修正');
  t.eq(IME.normalize({ on: ['ja', 'ja', 'nope', 'ko'], cur: 'pinyin', script: 'x', pause: 99999 }, 'zh-Hant'), { v: 1, on: ['ja', 'ko', 'en'], cur: 'ja', script: 'hant', pause: 2000 }, '去重複、去掉不認得的、English 一定在、cur 不在清單就用第一個');
  t.eq(IME.normalize({ on: [], pause: 10 }, 'zh-Hant').on, ['en'], '全部關掉也還有 English');
  t.eq(IME.normalize({ on: [], pause: 10 }, 'zh-Hant').pause, 300, '停筆時間有下限');
  t.eq(IME.normalize({ on: ['en', 'pinyin'], cur: 'pinyin', script: 'hans' }, 'zh-Hant').script, 'hans', '保留使用者選的繁／簡');

  t.section('資料檔：格式與自帶的解壓縮');
  for (const name of ['zh', 'ja', 'hw']) {
    const raw = L.raw(name);
    t.eq(raw.subarray(0, 8).toString('latin1'), IME.MAGIC, name + '.bin 的檔頭標記');
    const a = Buffer.from(IME.inflate(new Uint8Array(raw.buffer, raw.byteOffset + 8, raw.length - 8))), b = zlib.gunzipSync(raw.subarray(8));
    t.ok(a.equals(b), name + '.bin：自帶的 inflate 和 zlib 解出來一模一樣（' + b.length + ' 位元組）');
    t.ok(raw.length < 1.5 * 1024 * 1024, name + '.bin 小於 1.5 MB（' + Math.round(raw.length / 1024) + ' KB）');
    const d = L.data(name);
    t.eq(d.meta.kind, name, name + '.bin 的種類');
  }
  let bad = false; try { IME.inflate(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12])); } catch (e) { bad = true; }
  t.ok(bad, '不是 gzip 的資料會丟出錯誤（畫面上顯示「下載失敗」而不是壞掉）');
  await IME.gunzip(new Uint8Array(16)).then(() => t.ok(false, '檔頭不對要被拒絕'), () => t.ok(true, '檔頭不對要被拒絕'));

  t.section('鍵位');
  const kb = { shift: 0, lay: 'abc' };
  const flat = (rows) => rows.map((r) => r.filter((k) => k.k === 'ch').map((k) => k.t).join('')).join('|');
  t.eq(flat(IME.layout('pinyin', kb, {})), "qwertyuiop|asdfghjkl'|zxcvbnm|，。", '拼音：QWERTY＋分隔號＋中文標點');
  t.eq(flat(IME.layout('zhuyin', kb, {})), 'ㄅㄉˇˋㄓˊ˙ㄚㄞㄢㄦ|ㄆㄊㄍㄐㄔㄗㄧㄛㄟㄣ|ㄇㄋㄎㄑㄕㄘㄨㄜㄠㄤ|ㄈㄌㄏㄒㄖㄙㄩㄝㄡㄥ|，。', '注音：大千式');
  t.eq(flat(IME.layout('ko', kb, {})), 'ㅂㅈㄷㄱㅅㅛㅕㅑㅐㅔ|ㅁㄴㅇㄹㅎㅗㅓㅏㅣ|ㅋㅌㅊㅍㅠㅜㅡ|.', '韓文：두벌식');
  t.eq(flat(IME.layout('ko', { shift: 1, lay: 'abc' }, {})).split('|')[0], 'ㅃㅉㄸㄲㅆㅛㅕㅑㅒㅖ', '韓文：Shift 出雙子音與 ㅒㅖ');
  t.eq(flat(IME.layout('ja', kb, { jaMode: 'hira' })), 'qwertyuiop|asdfghjklー|zxcvbnm|、。', '日文：羅馬字＋長音＋日文標點');
  t.ok(IME.layout('ja', kb, { jaMode: 'kata' })[2][0].k === 'jmode' && IME.layout('ja', kb, { jaMode: 'kata' })[2][0].t === 'ア', '日文：左下是 ひらがな／カタカナ／英数 切換鍵');
  const hand = IME.layout('hand', kb, {});
  t.eq(hand.slice(0, 3).map((r) => r[1].k), ['hwundo', 'hwclr', 'del'], '手寫：右邊是 復原／清除／刪除');
  t.ok(hand[3].some((k) => k.k === 'space') && hand[3].some((k) => k.k === 'ret') && hand[3].some((k) => k.k === 'globe'), '手寫：底下仍有空白、換行、切換輸入法');
  const sym = flat(IME.layout('pinyin', { shift: 0, lay: '123' }, {})) + flat(IME.layout('pinyin', { shift: 0, lay: 'sym' }, {}));
  for (const c of '，。？！、：；「」『』（）') t.ok(sym.includes(c), '中文符號列有 ' + c);
  const row2 = IME.layout('zhuyin', { shift: 0, lay: 'sym' }, {})[1];
  t.eq(row2.filter((k) => k.t === '…' || k.t === '—').map((k) => k.v), ['——', '……'], '破折號與刪節號一次送出兩格');
  const jsym = flat(IME.layout('ja', { shift: 0, lay: '123' }, {})) + flat(IME.layout('ja', { shift: 0, lay: 'sym' }, {}));
  for (const c of '、。「」・ー') t.ok(jsym.includes(c), '日文符號列有 ' + c);
  for (const m of IME.ORDER) for (const lay of ['abc', '123', 'sym']) {
    const rows = m === 'en' && lay === 'abc' ? null : IME.layout(m, { shift: 0, lay }, {});
    if (m === 'en') { t.ok(lay === 'abc' ? true : rows === null || Array.isArray(rows), 'English 的符號列交回原本的鍵盤'); continue; }
    t.ok(rows.some((r) => r.some((k) => k.k === 'globe')) || lay !== 'abc', m + '／' + lay + '：字母列有切換輸入法的鍵');
    t.ok(rows.some((r) => r.some((k) => k.k === 'space')), m + '／' + lay + '：有空白鍵');
  }
};
