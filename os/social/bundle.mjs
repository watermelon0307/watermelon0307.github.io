// 合併轉發的聊天記錄：像劇本一樣讀。名字在左邊的欄外，說的話在右邊；隔了一段時間才寫一次時間。
//   openBundle(stage, { id })            聊天室裡的那張卡片
//   openBundle(stage, { id, via: [外層的編號] })   記錄裡面夾著的另一份：看得到外層才看得到它
// 這是一份不會再變的副本：這裡沒有誰的編號，名字也不能點。
import { h, icon, iconBtn, pic, name, waiting, broken, copy, time } from './kit.mjs';
import { rpc } from './net.mjs';
import { shareCard } from './share.mjs';
import { style, prose, sticker, bytes, bundlePic } from './chatkit.mjs';

const GAP = 10 * 6e4;   // 隔十分鐘以上才再寫一次時間
const TYPES = { person: '名片', bundle: '聊天記錄', moment: '動態', list: '坑單', work: '作品', home: '個人主頁', intro: '自我介紹卡', oshi: '推角', goods: '周邊', theme: '主題', room: '群聊邀請', score: '遊戲成績' };
const span = (d) => { const a = d.items[0]?.at, b = d.items.at(-1)?.at; if (!a) return ''; const same = time.dayKey(a) === time.dayKey(b); return same ? time.date(a) + ' ' + time.clock(a) + (time.clock(a) === time.clock(b) ? '' : ' 到 ' + time.clock(b)) : time.date(a) + ' 到 ' + time.date(b); };

/** 卡片上的內容：標題、前三行、幾則。聊天室、收藏、記錄裡面夾著的都用這一個 */
export const bundleCard = (c) => [h('b.t', c.title || '聊天記錄'), (c.lines || []).length > 0 && h('span.ls', c.lines.map((x, i) => h('span.so-clip', { key: i, 'data-no-hans': '' }, x))), h('small', (c.n || c.lines?.length || 0) + ' 則訊息')];

export async function openBundle(stage, o = {}) {
  await style(); const text = await prose(), via = o.via || [];
  return stage.push((v) => {
    let d = null, error = null;
    const load = async () => { error = null; try { d = await rpc('bundle', { p_id: o.id, p_via: via }); } catch (e) { error = e; } if (v.alive) { tools(); v.redraw(); } };
    const pics = () => d.items.map((x, i) => [x, i]).filter(([x]) => x.pic && x.kind !== 'sticker');
    const look = (at) => { const all = pics(); stage.viewer(all.map(([, i]) => ({ src: () => bundlePic(d.id, i, via) })), Math.max(0, all.findIndex(([, i]) => i === at))); };
    const plain = () => d.items.filter((x) => x.kind !== 'gone').map((x) => d.people[x.by] + ' ' + time.clock(x.at) + '\n' + (x.text || '')).join('\n\n');
    const tools = () => v.right(d && iconBtn('more', '更多', (e) => stage.menu(e.currentTarget, [
      !via.length && { icon: 'forward', label: '傳給別人', run: () => shareCard(stage, { t: 'bundle', id: d.id }, '').catch((x) => stage.fail(x)) },
      { icon: 'copy', label: '複製文字', run: async () => stage.toast((await copy(plain())) ? '複製好了' : '這個瀏覽器不讓複製') }
    ])));

    /** 一則說的話 */
    const said = (x, i) => {
      if (x.kind === 'gone') return h('p.quiet', '已撤回');
      if (x.kind === 'image' || (x.kind === 'asset' && x.pic)) {
        if (!x.pic) return h('p.quiet', icon('image', 16), '圖片'); const r = Math.max(.6, Math.min(2.4, (x.w || 4) / (x.h || 3)));
        return pic(() => bundlePic(d.id, i, via), { key: 'pic' + i, class: 'ch-shot', ratio: r, onclick: () => look(i), alt: '看圖片' });
      }
      if (x.kind === 'sticker') { const e = sticker(x.sid); return e ? h('p.emo', { role: 'img', 'aria-label': '表情' }, e) : x.pic ? pic(() => bundlePic(d.id, i, via), { key: 'stk' + i, class: 'ch-stk', ratio: 1, alt: '表情' }) : h('p.quiet', icon('smile', 16), x.name || '表情'); }
      if (x.kind === 'asset') return h('p.quiet', icon(/^video/.test(x.mime) ? 'film' : /^audio/.test(x.mime) ? 'music' : 'file', 16), h('span.fn', { 'data-no-hans': '' }, x.name || '檔案'), h('small', bytes(x.size)));
      if (x.kind === 'voice') return h('p.v', icon('mic', 15), h('span', x.text));
      if (x.kind === 'card' && x.card) {
        const c = x.card, inner = c.t === 'bundle' ? bundleCard(c) : [h('small', TYPES[c.t] || '卡片'), h('b.t', c.title || x.text), c.sub && h('small', c.sub)];
        return c.t === 'bundle' && c.id ? h('button.ch-inset', { onclick: () => openBundle(stage, { id: c.id, via: [...via, d.id] }) }, inner) : h('div.ch-inset', inner);
      }
      return x.kind === 'text' || x.kind === 'bot' ? text.say(x.text, { act: x.kind === 'bot' }) : h('p.quiet', x.text.replace(/^\[|\]$/g, ''));
    };

    const lines = () => {
      const out = []; let who = null, at = 0, day = '';
      d.items.forEach((x, i) => {
        const t = +new Date(x.at), k = time.dayKey(t), first = !i;
        if (k !== day && !first) { out.push(h('p.day', { key: 'd' + k }, h('b', time.date(t)), h('span', time.weekday(t)))); who = null; }
        if (first || k !== day || t - at > GAP) { out.push(h('p.at', { key: 't' + i }, h('time', time.clock(t)))); who = null; }
        const same = who === x.by; who = x.by; at = t; day = k;
        out.push(h('div.ln', { key: i, role: 'listitem', class: same && 'same' }, h('span.who', { class: same && 'so-sr' }, name(d.people[x.by], { class: 'so-clip2' }), x.kind === 'bot' && h('small', 'AI')),
          h('div.say', { 'data-no-hans': '' }, x.quote && h('p.q', name(x.quote.name), h('span.so-clip2', x.quote.text)), said(x, i))));
      });
      return out;
    };

    v.title('聊天記錄');
    v.draw(() => (error ? broken(error, load) : !d ? waiting() : h('article.ch-script', { key: d.id }, h('header', h('h2', d.title), h('p', span(d))), h('div.b', { role: 'list' }, lines()))));
    load();
  });
}
