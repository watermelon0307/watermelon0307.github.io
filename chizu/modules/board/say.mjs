// 一句話 → 參考板的哪個動作（沒有接模型時用）
import { nameIn, plain } from '../../canvas/which.mjs';
import { lastBoard, picsOf } from './data.mjs';

const BOARD = { nouns: '參考板', one: '塊' }, URL_ = /https?:\/\/[^\s「」、，,]+/g;
/** 句子裡說的板子：名稱照填（找不到時工具會說出現在有哪些），沒說就用最近打開的 */
const at = (raw) => { const name = nameIn(raw || '', BOARD); return name ? { board: name } : {}; };

export function create(t) {
  const s = plain(t), m = /^(?:開|新增|建立?|做|弄)(?:出)?(一?[塊個張面]|新的)?(?:新的?|空白的?)*(.{0,24}?)的?參考板(?:[，,\s]*(?:叫做?|名稱是)\s*|[：:「『\s]*)([^」』]*)[」』]?$/.exec(s); if (!m) return null;
  const about = m[2].replace(/^(?:關於|有關)/, '').trim(); return { args: { title: m[3].trim() || (about ? `${about}參考` : '新的參考板') }, score: 0.92 };
}
/** 「把 https://… 放到角色參考板」 */
export function add(t) {
  const s = String(t).trim(), urls = s.match(URL_); if (!urls || !/參考板/.test(s)) return null; const where = /(?:放到|放上|放進|加到|加進|存到|貼到|丟到)(.{0,30}?參考板)/.exec(s.replace(URL_, ' '));
  return { args: { urls, ...at(where?.[1]) }, score: 0.94 };
}
const COLORS = /^(?:(?:抓|取|吸|擷取|分析|看|找)(?:出|出來|一下)?|把|將|用)(.{0,40}?)的?(?:主要的?|主|全部的?)?(?:顏色|顔色|配色|色調)(?:抓出來|取出來|存成色票|做成色票|做成色卡|變成色票|放一張色卡)?$/;
/** 「抓出這張圖的顏色」：板子上真的有圖才算 */
export function palette(t) {
  const s = plain(t), m = COLORS.exec(s); if (!m || !/圖|照片|相片|參考/.test(m[1])) return null; const o = lastBoard(); if (!o || !picsOf(o.doc).length) return null;
  const name = m[1].replace(/^(?:參考板(?:上|裡)?(?:面)?的?)/, '').replace(/(?:這|那)?(?:一)?[張幅]?(?:參考)?(?:圖片?|照片|相片)$/, '').replace(/^[「『"]|[」』"]$|的$/g, '').trim(), pic = name && picsOf(o.doc).find((n) => (n.data.alt || '').includes(name)); if (name && !pic) return null;
  return { args: { ...(pic && { picture: pic.id }), ...(/色票/.test(s) && { save: true }), ...(/色卡/.test(s) && { place: true }) }, score: 0.93 };
}
