// 群組工坊：成員把作品與自己做的小工具放上來，大家看、按讚、留言。
//   work.data = { t: 'art|text|link|tool', pics: [照片編號], url, tool: 自訂小程式的編號, tags: [], wip }
//   work.body 說明或全文（Markdown）；say.parent = 作品。按讚＝like，收進自己的收藏＝star
// 一定要成立的事：連結只收 https，點了先看得到網址才打開；工具只能是這個群做好的自訂小程式（在它自己的沙盒裡跑），這裡不執行任何程式。
import { h, icon, btn, iconBtn, avatar, pic, segmented, chips, field, input, area, section, empty, name, time, css } from '../social/kit.mjs';
import { rpc } from '../social/net.mjs';
import { md, plain, safeURL } from '../social/markdown.mjs';
import { Shots, shotRow, photo, look, who } from './memory-kit.mjs';
import { oops } from './parts.mjs';
await css(import.meta.url, './works.css');

const KIND = { art: ['圖像', 'image'], text: ['文字', 'feather'], link: ['連結', 'link'], tool: ['工具', 'wand'] };
const type = (x) => (KIND[x.data.t] ? x.data.t : 'text'), n = (x, k) => x.marks.filter((m) => m.k === k).length, mine = (app, x, k) => x.marks.some((m) => m.k === k && m.p === app.me);
const host = (u) => { try { return new URL(u).host.replace(/^www\./, ''); } catch { return ''; } };

export default {
  brief: (app) => { const x = app.store.list('work').at(-1); return x ? x.title : ''; },
  open(app, item) {
    const s = app.store; let on = '', best = false;
    const card = (x) => { const t = type(x), p = app.room.person(x.author); return h('button.gw-card', { key: x.id, onclick: () => one(app, x.id) },
      x.data.pics?.length ? h('span.cover', photo(x.data.pics[0], { alt: '' }), x.data.pics.length > 1 && h('i', '1/' + x.data.pics.length)) : t === 'text' ? h('span.words', { 'data-no-hans': '' }, plain(x.body, 70) || x.title) : h('span.sign', icon(KIND[t][1], 30), t === 'link' && h('small', host(x.data.url))),
      h('span.tx', h('b', { 'data-no-hans': '' }, x.title), h('small', avatar(p, 20), h('span', name(x.author === app.me ? '我' : p.name || p.nickname)), h('em', icon('heart', 13), String(n(x, 'like')))))); };
    app.page((v) => {
      v.title('工坊'); v.right(app.more());
      v.draw(() => {
        const all = s.list('work').sort((a, b) => b.made - a.made), kinds = Object.keys(KIND).filter((k) => all.some((x) => type(x) === k)), tabs = [['', '全部'], ...(kinds.length > 1 ? kinds.map((k) => [k, KIND[k][0]]) : []), ...(all.some((x) => mine(app, x, 'star')) ? [['star', '收藏']] : [])], pickable = tabs.length > 1, many = all.length > 3;
        if (!tabs.some(([k]) => k === on)) on = ''; const show = all.filter((x) => (on === 'star' ? mine(app, x, 'star') : !on || type(x) === on));
        if (best) show.sort((a, b) => n(b, 'like') - n(a, 'like') || b.made - a.made);
        v.foot(btn('發布', () => write(app), { kind: 'main', icon: 'plus', block: true }));
        if (!all.length) return empty({ icon: 'wand', title: '還沒有作品', text: '放作品，或做好的小工具' });
        const col = [[], []], tall = [0, 0]; for (const x of show) { const i = tall[0] <= tall[1] ? 0 : 1; col[i].push(x); tall[i] += x.data.pics?.length ? 250 : 130 + Math.min(90, x.body.length); }
        return [(pickable || many) && h('div.gw-bar', { key: 'bar' }, pickable ? chips(tabs, on, (x) => { on = x || ''; v.redraw(); }, { line: true, label: '類型' }) : h('span'), many && h('button.so-tb', { 'aria-pressed': best, onclick: () => { best = !best; v.redraw(); } }, best ? '最多讚' : '最新')),
          show.length ? h('div.gw-wall', { key: 'wall' }, col.map((c, i) => h('div', { key: i }, c.map(card)))) : empty({ small: true, title: '沒有符合的作品' })];
      });
    });
    if (item) queueMicrotask(() => { const x = s.get(item?.id || item); if (x) one(app, x.kind === 'say' ? x.parent : x.id); });
  }
};

function one(app, id) {
  const s = app.store; let text = '';
  app.page((v) => {
    const like = (x, k) => app.run(async () => { try { await s.mark(x.id, k, mine(app, x, k) ? null : true); } catch (e) { oops(app, v.redraw)(e); } });
    v.draw(() => {
      const x = s.get(id); if (!x) { v.foot(); return empty({ title: '作品已刪除' }); }
      const t = type(x), p = app.room.person(x.author), my = x.author === app.me, says = s.list('say', { parent: id }), url = t === 'link' ? safeURL(x.data.url) : '', tool = t === 'tool' && x.data.tool;
      v.title(KIND[t][0]);
      v.right(app.more([(my || app.lead) && { icon: 'pencil', label: '編輯', run: () => write(app, x) }, { icon: 'star', label: mine(app, x, 'star') ? '取消收藏' : '收藏', run: () => like(x, 'star')() }, (my || app.lead) && { icon: 'trash', label: '刪除', bad: true, run: async () => { if (!(await app.stage.confirm({ title: '刪除作品', text: '作品與底下的留言會一起刪除。', ok: '刪除', danger: true }))) return; try { await s.drop(id); v.close(); app.toast('已刪除', { action: { label: '復原', run: () => s.restore(id).catch((e) => app.stage.fail(e)) } }); } catch (e) { app.stage.fail(e); } } }], { share: () => x }));
      const send = app.run(async () => { const b = text.trim(); if (!b) return; text = ''; v.redraw(); try { await s.add('say', { parent: id, body: b }); v.body.scrollTo({ top: v.body.scrollHeight, behavior: 'smooth' }); } catch (e) { text = b; v.redraw(); throw e; } });
      v.foot(h('div.gw-say', { key: 'say' }, h('div', input({ key: 'in', value: text, max: 500, raw: true, placeholder: '留言', label: '留言', oninput: (z) => { const had = !!text.trim(); text = z; if (had !== !!z.trim()) v.redraw(); }, onenter: send })), text.trim() ? h('button.go', { key: 'go', 'aria-label': '送出', onclick: send }, icon('send', 19)) : h('button.like', { key: 'like', class: mine(app, x, 'like') && 'on', 'aria-pressed': mine(app, x, 'like'), 'aria-label': '讚', onclick: like(x, 'like') }, icon('heart', mine(app, x, 'like') ? 'fill' : undefined), n(x, 'like') ? h('b', String(n(x, 'like'))) : null)));
      return [x.data.pics?.length ? h('div.gw-pics', { key: 'pics' }, x.data.pics.map((q, i) => photo(q, { alt: x.title, onclick: () => look(app.stage, x.data.pics, i) }))) : null,
        h('article.gw-one', { key: 'one' }, h('h2', { 'data-no-hans': '' }, x.title), h('p.by', avatar(p, 28), h('b', name(who(app, x.author))), h('span', time.ago(x.made))), x.body && h('div.md', { 'data-no-hans': '' }, md(x.body)),
          url && h('a.gw-link', { href: url, target: '_blank', rel: 'noopener noreferrer nofollow' }, icon('link'), h('span', h('b', host(url)), h('small', { 'data-no-hans': '' }, url)), icon('chevron-right', 'chev')),
          tool && btn('打開', app.run(async () => { const r = await rpc('mini_get', { p_ids: [tool] }); if (!r.items?.some((i) => !i.gone)) { app.toast('這個工具已經被收回'); return; } await app.open('forge', tool); }), { kind: 'main', block: true, icon: 'wand' })),
        says.length > 0 && section(says.length + ' 則留言', { key: 'says' }, says.map((y) => { const q = app.room.person(y.author); return h('div.gw-re', { key: y.id }, avatar(q, 32), h('div', h('header', h('b', name(who(app, y.author))), h('time', time.ago(y.made)), (y.author === app.me || app.lead) && iconBtn('trash', '刪除留言', app.run(async () => { if (await app.stage.confirm({ title: '刪除留言', text: '刪除後無法復原。', ok: '刪除', danger: true })) await s.drop(y.id); }))), h('p', { 'data-no-hans': '' }, y.body))); }))];
    });
  });
}

function write(app, x) {
  const s = app.store, f = { t: x ? type(x) : 'art', title: x?.title || '', body: x?.body || '', url: x?.data.url || '', tool: x?.data.tool || '' }, shots = new Shots(x?.data.pics, 9); let tools = null, asked = false;
  app.push((v) => {
    v.title(x ? '編輯作品' : '發布作品');
    const pick = (k) => { f.tool = k || ''; if (k && !f.title.trim()) f.title = tools.find((i) => i.id === k).title || ''; };
    // 去「製作」做完回來：重讀一次，新做的那個直接選好
    const load = async () => { asked = true; const was = tools, r = await rpc('mini', { p_room: app.room.id, p_app: 'forge', p_since: 0 }).catch(() => null); if (!v.alive) return; tools = r ? r.items.filter((i) => i.kind === 'app' && !i.gone) : was || []; const fresh = was && tools.filter((i) => !was.some((w) => w.id === i.id)); if (fresh?.length === 1 && !f.tool) pick(fresh[0].id); v.redraw(); };
    v.onShow(() => { if (asked) load(); }); const make = () => app.open('forge');
    v.draw(() => {
      const dirty = f.title !== (x?.title || '') || f.body !== (x?.body || '') || shots.touched, ready = f.title.trim() && (f.t === 'art' ? shots.list.length : f.t === 'text' ? f.body.trim() : f.t === 'link' ? safeURL(f.url.trim()) : f.tool);
      v.ask = dirty ? () => app.stage.confirm({ title: '放棄編輯', text: '填好的內容不會保留。', ok: '放棄', danger: true }) : null;
      v.foot(btn(x ? '儲存' : '發布', app.run(async () => {
        const pics = f.t === 'tool' || f.t === 'art' || f.t === 'text' ? await shots.up(app.room.id) : [], p = { title: f.title.trim(), body: f.body.trim(), data: { t: f.t, pics: pics.length ? pics : null, url: f.t === 'link' ? safeURL(f.url.trim()) : null, tool: f.t === 'tool' ? f.tool : null } };
        if (x) await s.save(x.id, p); else await s.add('work', p); v.ask = null; v.close(); app.toast(x ? '已儲存' : '作品已發布');
      }), { kind: 'main', block: true, disabled: !ready }));
      if (f.t === 'tool' && !asked) load();
      return [h('div', { key: 'seg', style: { padding: '0 var(--pad) 18px' } }, segmented(Object.entries(KIND).map(([k, [label]]) => [k, label]), f.t, (k) => { f.t = k; v.redraw(); }, { label: '類型' })),
        f.t !== 'link' && f.t !== 'tool' && h('div.gw-shots', { key: 'shots' }, shotRow(app, shots, v.redraw)),
        f.t === 'link' && field('網址', input({ value: f.url, max: 600, raw: true, mode: 'url', placeholder: 'https://', oninput: (z) => { f.url = z; v.redraw(); } }), { key: 'url' }),
        f.t === 'tool' && h('div.so-fld', { key: 'tool' }, h('div.lb', '選擇工具'), !tools?.length ? h('div.gw-none', h('p', tools ? '這個群還沒有自訂小程式' : '讀取中…'), tools && btn('製作', make, { small: true })) : chips(tools.map((i) => [i.id, i.title || '未命名']), f.tool, (k) => { pick(k); v.redraw(); }, { off: true, label: '工具', tail: h('button.so-chip', { key: '+', onclick: make }, icon('plus'), '製作') })),
        field('名稱', input({ value: f.title, max: 60, raw: true, oninput: (z) => { f.title = z; v.redraw(); } }), { key: 'title' }),
        field(f.t === 'text' ? '內容' : '介紹', area({ value: f.body, max: 8000, rows: f.t === 'text' ? 9 : 4, tall: 440, raw: true, placeholder: f.t === 'text' ? '支援 Markdown' : '選填', oninput: (z) => { f.body = z; v.redraw(); } }), { key: 'body' })];
    });
  });
}
