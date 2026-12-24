// 一句話裡說的是哪一張畫布、哪一面牆、哪一本試算表：指名的照名稱找；沒說就用眼前打開的，再不然用最近動過的。
// 指了名卻找不到時不猜，問要哪一張，或說出現在有哪些。畫布、便利貼牆、試算表、簡報、專案的工具都用這一份。
import { store } from '../core/store.mjs';
import { titleOf } from '../core/registry.mjs';
import { route } from '../core/router.mjs';
import { foldText, warmFind } from '../core/find.mjs';
import { place } from '../ai/context.mjs';

// 每一種怎麼叫：nouns 句子裡會說的字、one 量詞、pages 在哪些頁面打開、tail 名稱後面可以省略的字（「靈感牆」找得到「靈感」）
export const CANVAS = { kind: 'canvas', noun: '畫布', nouns: '畫布|白板', one: '張', pages: ['canvas', 'flowroom'] };
export const WALL = { kind: 'wall', noun: '便利貼牆', nouns: '便利貼牆|牆面|牆', one: '面', pages: ['sticky'], tail: /(?:便利貼)?牆$/ };
export const SHEET = { kind: 'sheet', noun: '試算表', nouns: '試算表|表格|工作表|表', one: '本', pages: ['sheet'], tail: /(?:試算)?表$/ };
export const DECK = { kind: 'slides', noun: '簡報', nouns: '簡報|投影片', one: '份', pages: ['slides'], tail: /簡報$/ };
export const PROJECT = { kind: 'project', noun: '專案', nouns: '專案', one: '個', pages: ['projects'], tail: /專案$/ };

/** 去掉「幫我」「請」和句尾的語氣，剩下真正要做的事 */
export const plain = (t) => String(t ?? '').trim().replace(/^(?:請|麻煩|拜託|幫忙|幫我|替我|芝芝|可以|能不能|[，,\s])+/, '').replace(/(?:一下|好嗎|可以嗎|吧|嗎|謝謝|[。.!！?？~～\s])+$/, '');
/** 「牛奶、雞蛋、吐司」→ 一項一項 */
export const pieces = (t) => String(t ?? '').split(/[、；;\n]|[，,](?=\S)/).map((x) => x.trim().replace(/^(?:和|跟|還有|以及)\s*|^[「『"](.*)[」』"]$/g, '$1').trim()).filter(Boolean);

const live = (o) => (o && !o.deletedAt ? o : null);
/** 這一種現在有哪些，最近動過的在前。別的頁面裡面嵌著的畫布不算一張 */
export const allOf = (w) => store.all(w.kind, { archived: false }).filter((o) => o.mode !== 'embed').sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
/** 眼前打開的那一個 */
export function openOne(w) {
  const is = (id) => { const o = id && live(store.peek(id)); return o?.kind === w.kind ? o : null; }, at = route.peek();
  return (w.pages.includes(at?.id) && is(at.path?.[0])) || (place.peek()?.ids || []).map(is).find(Boolean) || null;
}
/** 照編號或名稱找；只說了一部分也可以，一樣像的挑最近動過的 */
export function named(w, name) {
  const byId = live(store.peek(name)); if (byId) return byId.kind === w.kind ? byId : null;
  const list = allOf(w), said = String(name ?? '').trim(), tries = [...new Set([said, w.tail ? said.replace(w.tail, '') : said].map(foldText).filter(Boolean))], title = (o) => foldText(titleOf(o));
  const same = (k) => list.find((o) => title(o) === k), like = (k) => k.length > 1 && list.find((o) => title(o).includes(k) || (title(o).length > 1 && k.includes(title(o))));
  return tries.map(same).find(Boolean) || tries.map(like).find(Boolean) || null;
}
/** 工具要動的那一個。真的沒有就說清楚：有指名的說出現在有哪些，沒指名的說還沒有 */
export async function whichOne(w, ref) {
  await warmFind(); const o = ref ? named(w, ref) : openOne(w) || allOf(w)[0]; if (o) return o;
  const l = allOf(w); throw new Error(!ref ? `還沒有${w.noun}。先開一${w.one}，再說一次` : `沒有「${ref}」這${w.one}${w.noun}。${l.length ? `現在有：${l.slice(0, 6).map(titleOf).join('、')}` : `還沒有任何${w.noun}`}`);
}
/** 給人看的名稱（確認卡、一句話說明用）：沒說是哪一個就是工具會挑到的那一個 */
export const nameAt = (w, ref) => { const o = ref ? named(w, ref) : openOne(w) || allOf(w)[0]; return o ? titleOf(o) : String(ref || ''); };

// ---------- 句子裡的那一段 ----------
const QUOTED = /[「『《〈"“]([^「」『』《》〈〉"“”]{1,60})[」』》〉"”]/, OWN = /^(?:我的|我們的|那[張面本份個]|這[張面本份個]|名叫|叫做?)+/;
const HERE = /^(?:我)?(?:目前|現在|正在|眼前|剛剛|剛才|最近|最新|上次)?(?:打開|開著|看|用|改|做)?(?:好|過)?的?(?:這|那|整|同)?(?:一)?[張面本份個塊]?的?$/;
/** 「『上線計畫』這張畫布」→ 上線計畫；「這張畫布」「畫布」→ 空字串 */
export function nameIn(raw, w) {
  const text = String(raw ?? '').trim(), quoted = QUOTED.exec(text)?.[1]; if (quoted) return quoted.trim();
  const rest = text.replace(new RegExp(`(?:的)?(?:這|那)?(?:一)?[${w.one}個]?(?:${w.nouns})(?:上面?|裡面?|中)?(?:的)?$`), '').trim(); return HERE.test(rest) ? '' : rest.replace(OWN, '').replace(/的$/, '').trim();
}
/** 給 match 用 → { args, ask }。指名的找得到就填編號；找不到就問是哪一個；沒說就不填，由工具挑打開的或最近的 */
export async function oneArg(raw, field, w, verb = '用') {
  const name = nameIn(raw, w); if (!name) return { args: {} }; await warmFind(); const o = named(w, name), l = allOf(w); if (o) return { args: { [field]: o.id } };
  return l.length ? { args: {}, ask: [{ field, text: `找不到「${name}」，要${verb}哪一${w.one}${w.noun}？`, options: l.slice(0, 5).map((x) => ({ value: x.id, label: titleOf(x) })) }] } : { args: { [field]: name } };
}
