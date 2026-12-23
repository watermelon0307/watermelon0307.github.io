import { store } from '../../core/store.mjs';
import { addNotes, makeSite, publicNotes } from './data.mjs';
import { designOf } from './design/index.mjs';

// 話裡提到的用途 → 最合適的設計
const WORDS = [[/履歷|求職|resume|cv/i, 'resume'], [/展覽|美術館|展間|收藏/, 'museum'], [/知識庫|筆記網站|百科/, 'garden'], [/名片|連結頁/, 'card'], [/案例|接案/, 'cases'], [/雜誌|專欄/, 'magazine'], [/部落格|散文|文集|blog/i, 'book'], [/作品|攝影|插畫|portfolio/i, 'wall']];
export const guess = (t) => WORDS.find(([re]) => re.test(t))?.[1];
export function match(t) {
  if (!/(網站|作品集|部落格|portfolio|履歷網頁|線上履歷|個人網頁)/i.test(t) || !/(做|建|開一?個|弄|生成|變成|架)/.test(t) || /(怎麼|為什麼|是什麼|\?|？)/.test(t)) return null;
  const tag = /[#＃]([^\s#＃，。、]+)/.exec(t)?.[1] || /標籤(?:是|有|為)?「?([^」\s，。的]{1,12})」?的/.exec(t)?.[1], title = /(?:叫做?|名稱是|名字是)\s*「?([^」，。\s]{1,24})」?/.exec(t)?.[1], design = guess(t);
  return { args: { ...(title && { title }), ...(tag && { tag }), ...(design && { design }) }, score: 0.87 };
}
export function build({ title, design, tag, ids = [], tagline }) {
  const notes = tag ? publicNotes().filter((n) => (n.tags || []).some((x) => x === tag || x.startsWith(tag + '/'))) : [], all = [...ids, ...notes.map((n) => n.id)];
  if (tag && !notes.length) throw new Error(`沒有標籤是「${tag}」而且能公開的筆記`);
  return store.tx('做一個網站', () => {
    const s = makeSite({ title, design: designOf(design).id, tagline: tagline || '' }), n = all.length ? addNotes(s, all) : 0;
    return { message: `做好「${s.title}」了${n ? `，放了 ${n} 則筆記` : ''}。還沒有公開`, ids: [s.id], open: '#/site/' + s.id };
  });
}
