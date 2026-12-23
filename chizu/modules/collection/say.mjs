// 沒有模型時也聽得懂的說法。只放句型，不引用畫面。
import { chineseNumber } from '../../nl/index.mjs';

const KIND = [['anime', /動畫|番劇|新番|番$/], ['movie', /電影|影集|片單|紀錄片|劇集/], ['comic', /漫畫/], ['book', /書(?!桌|包|房|法|籤)|小說|書單/], ['music', /專輯|唱片|歌單/], ['game', /遊戲/], ['trpg', /跑團|TRPG|模組/i], ['web', /網頁|文章/]].map(([k, r]) => [k, r]);
const kindIn = (t) => KIND.find(([, r]) => r.test(t))?.[0], num = (s) => { const n = /^[\d.]+$/.test(s) ? +s : chineseNumber(s); return Number.isFinite(n) ? n : null; }, NUM = '(\\d+(?:\\.\\d+)?|[零一二兩三四五六七八九十百]+)';
const quoted = (t) => /[《「『]([^》」』]{1,60})[》」』]/.exec(t)?.[1], tidy = (s) => String(s || '').replace(/^[\s，,：:]+|[\s，,。！!？?]+$/g, '').replace(/^(?:這部|那部|這本|那本|一部|一本|一張|一款|一套|部|本|張|款)/, '').replace(/^(?:電影|動畫|漫畫|書|專輯|遊戲|小說|影集)(?=.{2,})/, '').trim(), HOME = /收藏館|收藏|書單|片單|歌單|追番/;
const lead = '^(?:請|幫我|麻煩|我想|我要|把)*';

export function addItem(text) {
  const t = text.trim(); if (t.length > 70 || /冰箱|購物|願望|待辦|提醒|倒數|展覽|借/.test(t)) return null; const name = quoted(t); let m;
  if (name && (HOME.test(t) || /^(?:我)?(?:想看|想讀|想玩|想聽|看完|讀完|玩完|剛看完|看過)/.test(t))) return { args: { title: name, ...(kindIn(t.replace(name, '')) && { kind: kindIn(t.replace(name, '')) }), state: /完|過/.test(t.replace(name, '')) ? 'done' : /正在|在看|在讀|在玩|在追/.test(t) ? 'doing' : 'want' }, score: 0.92 };
  if ((m = new RegExp(lead + '(.{1,40}?)(?:加到|加進|收進|放進|存到)(?:我的)?(收藏館|收藏|書單|片單|想看清單)(?:裡)?$').exec(t))) return { args: { title: tidy(m[1]), kind: kindIn(t) || undefined, state: 'want' }, score: 0.92 };
  if ((m = new RegExp(lead + '(?:收藏|收一?[部本張款])(?!館|夾|清單|裡|的)(.{1,40})$').exec(t)) && tidy(m[1])) return { args: { title: tidy(m[1]), kind: kindIn(t), state: 'want' }, score: 0.88 };
  if ((m = /^(?:我)?(剛|今天|昨天)?(?:剛)?(看完|讀完|玩完|追完|聽完)(?:了)?(.{2,40}?)(?:了)?$/.exec(t)) && kindIn(m[3])) return { args: { title: tidy(m[3]), kind: kindIn(m[3]), state: 'done' }, score: 0.86 };
  return null;
}
export function progress(text) {
  const t = text.trim(); if (t.length > 60) return null; let m = new RegExp(`^(?:我|把|幫我)*[《「]?(.{1,40}?)[》」]?(?:的進度)?(?:已經)?(?:看到|追到|讀到|翻到|更新到|改成|到)(?:了)?第?\\s*${NUM}\\s*(集|話|回|頁|卷)(?:了)?$`).exec(t); if (m) return { args: { title: tidy(m[1]), at: num(m[2]) }, score: 0.94 };
  if ((m = /^[《「]?(.{1,40}?)[》」]?\s*(?:\+|＋|加)\s*(\d+|一|兩|二|三)\s*(?:集|話|頁)?$/.exec(t)) && !/元|分鐘|塊|天/.test(t)) return { args: { title: tidy(m[1]), step: num(m[2]) }, score: /集|話|頁/.test(t) ? 0.92 : 0.78 };
  if ((m = new RegExp(`^(?:我)?(?:今天|剛|又)*(?:看了|追了|讀了)\\s*${NUM}\\s*(集|話|頁)[《「]?(.{1,40}?)[》」]?$`).exec(t))) return { args: { title: tidy(m[3]), step: num(m[1]) }, score: 0.9 }; return null;
}
export function rate(text) {
  const t = text.trim(); if (t.length > 60) return null; const star = new RegExp(`${NUM}\\s*(顆星|星|分)`), m = star.exec(t); if (!m || !/^(?:請|幫我|幫|給|把|替)|評|打|[》」]/.test(t)) return null;
  const raw = num(m[1]), score = m[2] === '分' ? raw : raw * 2, title = quoted(t) || tidy(t.replace(m[0], '').replace(/^(?:請|幫我|幫|給|把|替)+/, '').replace(/(?:評分|評|打分|打|的分數|改成|為|是)+/g, '')); return raw !== null && score <= 10 && title.length > 0 && title.length < 40 ? { args: { title, score }, score: quoted(t) || /顆星|評|打/.test(t) ? 0.92 : 0.8 } : null;
}
export function list(text) {
  const t = text.trim(); if (t.length > 40 || /新增|加|買|提醒|刪|照片/.test(t)) return null; const kind = kindIn(t), year = /(20\d\d)\s*年/.exec(t)?.[1] || (/今年/.test(t) ? new Date().getFullYear() : /去年/.test(t) ? new Date().getFullYear() - 1 : null);
  if (/(?:這週|本週|今天|這禮拜).{0,8}(?:更新|播).{0,4}(?:動畫|番|什麼|哪些)|(?:動畫|番).{0,8}(?:這週|今天|本週).{0,4}更新/.test(t)) return { args: { kind: 'anime', week: true }, score: 0.93 };
  if (/(?:在追|在看|在讀|在玩|追到哪)/.test(t) && /什麼|哪些|哪幾|有哪|嗎|？|\?|清單|列/.test(t)) return { args: { ...(kind && { kind }), state: 'doing' }, score: 0.88 };
  if (kind && /(?:看過|讀過|看完|讀完|玩過|聽過).{0,6}(?:哪些|什麼|幾)|(?:哪些|幾[部本張款]).{0,4}(?:看過|讀過|看完|讀完)/.test(t)) return { args: { kind, state: 'done', ...(year && { year: +year }) }, score: 0.9 };
  if (/(?:想看|想讀|想玩|待看|待讀).{0,6}(?:有哪些|有什麼|清單|哪些)|(?:書單|片單)(?:有哪些|有什麼|裡有什麼|$)/.test(t)) return { args: { ...(kind && { kind }), state: 'want' }, score: 0.88 };
  if (/(?:評分|分數)最高.{0,6}(?:是|有|哪|的)/.test(t) && kind) return { args: { kind, sort: 'score' }, score: 0.88 }; return null;
}
export function lend(text) {
  const t = text.trim(); let m = /^(?:我|把)*[《「]?(.{1,40}?)[》」]?(?:這本|這片)?(?:借給|借給了|借)(.{1,12}?)(?:了)?$/.exec(t); if (m && /借給/.test(t)) return { args: { title: tidy(m[1]), who: m[2].trim() }, score: 0.9 };
  m = /^(.{1,12}?)(?:還我|把)?[《「](.{1,40}?)[》」](?:還我了|還來了|還回來了)$/.exec(t) || /^()[《「]?(.{1,40}?)[》」]?(?:還回來了|還來了|已經還了)$/.exec(t); return m ? { args: { title: tidy(m[2]), back: true }, score: 0.86 } : null;
}
