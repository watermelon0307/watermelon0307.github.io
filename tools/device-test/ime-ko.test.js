/* 內建輸入法 · 韓文（os/ime/ko.js）：두벌식 組字、拆字、一次退一個字母 */
'use strict';
const L = require('./ime-lib.js');

module.exports = async function (t) {
  const K = L.mod('ko');
  const CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ', JUNG = 'ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ', JONG = ['', 'ㄱ', 'ㄲ', 'ㄳ', 'ㄴ', 'ㄵ', 'ㄶ', 'ㄷ', 'ㄹ', 'ㄺ', 'ㄻ', 'ㄼ', 'ㄽ', 'ㄾ', 'ㄿ', 'ㅀ', 'ㅁ', 'ㅂ', 'ㅄ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'];
  const SPLIT = { 'ㅘ': 'ㅗㅏ', 'ㅙ': 'ㅗㅐ', 'ㅚ': 'ㅗㅣ', 'ㅝ': 'ㅜㅓ', 'ㅞ': 'ㅜㅔ', 'ㅟ': 'ㅜㅣ', 'ㅢ': 'ㅡㅣ', 'ㄳ': 'ㄱㅅ', 'ㄵ': 'ㄴㅈ', 'ㄶ': 'ㄴㅎ', 'ㄺ': 'ㄹㄱ', 'ㄻ': 'ㄹㅁ', 'ㄼ': 'ㄹㅂ', 'ㄽ': 'ㄹㅅ', 'ㄾ': 'ㄹㅌ', 'ㄿ': 'ㄹㅍ', 'ㅀ': 'ㄹㅎ', 'ㅄ': 'ㅂㅅ' };
  /* 一個音節要按哪些鍵（複合母音、複合終聲拆成兩鍵；雙子音是 Shift 的一鍵） */
  const keysOf = (s) => { const c = s.charCodeAt(0) - 0xac00, f = c % 28, v = ((c - f) / 28) % 21, i = Math.floor(c / 588); return CHO[i] + (SPLIT[JUNG[v]] || JUNG[v]) + (SPLIT[JONG[f]] || JONG[f]); };
  const type = (keys) => { const e = K.create(); let out = ''; const seen = []; for (const k of keys) { const r = e.feed(k === '\b' ? 'BS' : k === ' ' ? 'SPACE' : k); out += r.commit || ''; if (k === ' ' && !r.handled) out += ' '; seen.push(out + r.preedit); } return { text: seen[seen.length - 1] || '', seen }; };

  t.section('每個音節都組得出來');
  let n = 0, bad = [];
  for (let c = 0xac00; c <= 0xd7a3; c += 23) { const s = String.fromCharCode(c); n++; if (type(keysOf(s)).text !== s) bad.push(s + '←' + keysOf(s) + '→' + type(keysOf(s)).text); }
  t.eq(bad.slice(0, 5), [], '每隔 23 個取一個音節，共 ' + n + ' 個（含各種初聲、複合母音、複合終聲）');
  bad = []; n = 0;
  for (let f = 0; f < 28; f++) for (let v = 0; v < 21; v += 4) { const s = String.fromCharCode(0xac00 + (11 * 21 + v) * 28 + f); n++; if (type(keysOf(s)).text !== s) bad.push(s); }
  t.eq(bad, [], '28 種終聲 × 6 種母音（' + n + ' 個）');

  t.section('兩個音節連著打：終聲會自動讓給下一個音節');
  bad = []; n = 0;
  const R = L.rng(20261205), pick = () => String.fromCharCode(0xac00 + Math.floor(R() * 11172));
  for (let i = 0; i < 600; i++) { const w = pick() + pick() + (i % 3 ? '' : pick()); n++; const got = type([...w].map(keysOf).join('')).text; if (got !== w) bad.push(w + '→' + got); }
  t.eq(bad.slice(0, 5), [], '隨機 ' + n + ' 個兩三個音節的組合，打出來要一模一樣');

  t.section('常見的詞與容易錯的地方');
  const W = { '안녕하세요': 'ㅇㅏㄴㄴㅕㅇㅎㅏㅅㅔㅇㅛ', '감사합니다': 'ㄱㅏㅁㅅㅏㅎㅏㅂㄴㅣㄷㅏ', '값': 'ㄱㅏㅂㅅ', '값이': 'ㄱㅏㅂㅅㅇㅣ', '갑시': 'ㄱㅏㅂㅅㅣ', '닭고기': 'ㄷㅏㄹㄱㄱㅗㄱㅣ', '읽어': 'ㅇㅣㄹㄱㅇㅓ', '일거': 'ㅇㅣㄹㄱㅓ',
    '없어요': 'ㅇㅓㅂㅅㅇㅓㅇㅛ', '많이': 'ㅁㅏㄴㅎㅇㅣ', '꽃': 'ㄲㅗㅊ', '뭐': 'ㅁㅜㅓ', '의사': 'ㅇㅡㅣㅅㅏ', '왜': 'ㅇㅗㅐ', '까치': 'ㄲㅏㅊㅣ', '있어요': 'ㅇㅣㅆㅇㅓㅇㅛ', '얘기': 'ㅇㅒㄱㅣ', '예뻐요': 'ㅇㅖㅃㅓㅇㅛ',
    '한국어': 'ㅎㅏㄴㄱㅜㄱㅇㅓ', '사랑해': 'ㅅㅏㄹㅏㅇㅎㅐ', '괜찮아요': 'ㄱㅗㅐㄴㅊㅏㄴㅎㅇㅏㅇㅛ', '뭐 해': 'ㅁㅜㅓ ㅎㅐ', 'ㅋㅋㅋ': 'ㅋㅋㅋ', 'ㅠㅠ': 'ㅠㅠ', 'ㅎㅎ': 'ㅎㅎ', '각가': 'ㄱㅏㄱㄱㅏ', '가까': 'ㄱㅏㄲㅏ' };
  for (const w in W) t.eq(type(W[w]).text, w, w + '（' + W[w] + '）');
  t.eq(type('ㄱㅏㅂㅅ').seen, ['ㄱ', '가', '갑', '값'], '값：一鍵一鍵看得到組字的過程');
  t.eq(type('ㄱㅏㅂㅅㅣ').seen.slice(-1), ['갑시'], '값＋ㅣ → 갑시（ㅅ 讓給下一個音節）');

  t.section('刪除：一次退一個字母');
  t.eq(type('ㄱㅏㅂㅅ\b\b\b\b').seen.slice(4), ['갑', '가', 'ㄱ', ''], '값 → 갑 → 가 → ㄱ → 空');
  t.eq(type('ㅇㅗㅏ\b').text, '오', '와 退一格是 오（複合母音也是一次一個）');
  t.eq(type('ㅎㅏㄴㄱㅡㄹ\b\b\b').text, '한', '한글 退三格剩 한（前一個音節已經定下來，不再拆）');
  const e = K.create(); e.feed('ㄱ'); e.feed('ㅏ'); e.feed('BS'); e.feed('BS');
  t.eq(e.feed('BS').handled, false, '沒有在組字時，刪除鍵交回鍵盤（刪前面的字）');

  t.section('空白、換行、其他字');
  const e2 = K.create(); e2.feed('ㅎ'); e2.feed('ㅏ'); e2.feed('ㄴ');
  const r = e2.feed('SPACE');
  t.eq([r.commit, r.handled, r.preedit], ['한', false, ''], '空白：先送出組到一半的字，空白交給鍵盤照平常處理');
  const e3 = K.create(); e3.feed('ㄴ'); e3.feed('ㅔ');
  t.eq(e3.feed('?').commit, '네?', '標點：連同組到一半的字一起送出');
  t.eq(e3.inline, true, '韓文是直接在輸入框裡組字（不經過候選列）');
};
