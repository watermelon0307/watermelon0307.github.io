// 自訂小程式：挑範本或請 AI 做一個工具，放進這個聊天室一起用。
//   清單 → 打開（第一次先問）→ 用　　新增：描述或範本 → 預覽 → 取名 → 加入
// 程式放在伺服器的 warmth_mini_programs，跑在 forge-box.mjs 的沙盒裡；誰做的、第幾版由伺服器寫，這裡只是照著顯示。
import { h, icon, btn, iconBtn, section, empty, broken, waiting, field, area, input, avatar, tag, chips, time, css } from '../social/kit.mjs';
import { rpc, uuid, cache } from '../social/net.mjs';
import { vault } from '../social/media.mjs';
import { locked, lockBar, oops } from './parts.mjs';
import { run, room as real, memory } from './forge-box.mjs';
import { TPL, isTpl } from './forge-tpl.mjs';
await css(import.meta.url, './forge.css');

const ICONS = ['wand', 'receipt', 'ticket', 'hourglass', 'calendar-check', 'trophy', 'repeat', 'split', 'timer', 'list-checks', 'heart', 'star', 'map', 'camera', 'book', 'gift', 'flag', 'coins'], TONES = ['t0', 't1', 't2', 't3', 't4', 't5', 't6', 't7'];
const tile = (d, cls) => h('span.so-tile', { class: [d.tone || 't4', cls] }, icon(d.icon || 'wand'));

/** 拿程式碼：看過的留在這台裝置，沒網路也打得開 */
async function code(id, v) {
  const key = 'forge:' + id + ':' + v, old = await vault.get('kv', key); if (old?.html) return old;
  const r = await rpc('forge_code', { p_id: id, p_v: v }); vault.set('kv', key, r); return r;
}

export default {
  open(app, item) {
    const s = app.store, who = (id) => (id === app.me ? '我' : app.room.nameOf(id)), mine = (x) => x.author === app.me || app.lead, fail = oops(app);
    const home = (v) => {
      v.title('自訂小程式', { sub: app.room.title }); v.right(app.more());
      v.draw(() => {
        const all = s.list('app').sort((a, b) => b.changed - a.changed), can = !locked(app); v.foot(can && all.length ? btn('新增', () => make(), { kind: 'main', block: true, icon: 'plus' }) : null);
        return [lockBar(app), all.length ? section(null, { key: 'all', tight: true }, h('div.so-list', all.map((x) => h('button.so-row.wrap', { key: x.id, onclick: () => use(x.id) }, tile(x.data), h('span.so-row-x', h('b', h('span.so-clip', { 'data-no-hans': '' }, x.title)), h('small', { 'data-no-hans': '' }, [x.data.about, who(x.data.maker || x.author) + '做的'].filter(Boolean).join('・'))), icon('chevron-right', 'chev')))))
          : can ? starts() : empty({ icon: 'wand', title: '還沒有小程式' })];
      });
    };
    const kinds = () => h('div.mk-tpl', { key: 'tpl' }, Object.entries(TPL).map(([k, [name, ic, tone, about]]) => h('button', { key: k, onclick: () => preview({ html: TPL[k][4], title: name, about, icon: ic, tone, tpl: k }) }, h('span.so-tile', { class: tone }, icon(ic)), h('b', name), h('small', about))));
    const starts = () => [h('div.mk-lead', { key: 'lead' }, h('h2', '做一個只給這裡用的工具'), btn('描述想要的', () => make(), { kind: 'main', icon: 'wand', block: true })), section('範本', { key: 'tp' }, kinds())];

    // ---------- 新增、修改 ----------
    /** x＝要改的小程式；沒有就是新的 */
    function make(x) {
      let want = '', fee = null, busy = false;
      app.push((v) => {
        v.title(x ? '修改' : '新增小程式');
        const go = app.run(async () => {
          const t = want.trim(); if (t.length < 4) throw new Error('再說清楚一點'); busy = true; v.redraw();
          try { const ai = await import('./forge-ai.mjs'), old = x ? await code(x.id, x.data.v) : null, r = await ai.make({ want: t, html: old?.html }); if (!v.alive) return; busy = false; v.ask = null; v.close(); preview({ ...r, title: x?.title || r.title, about: x?.data.about || r.about, icon: x?.data.icon, tone: x?.data.tone, tpl: x?.data.tpl, ai: true, note: t }, x); }
          finally { busy = false; if (v.alive) v.redraw(); }
        });
        import('./forge-ai.mjs').then((m) => m.price(x ? 'x'.repeat(x.data.size || 4000) : '')).then((p) => { fee = p; if (v.alive) v.redraw(); }, () => { fee = { ready: false }; if (v.alive) v.redraw(); });
        v.draw(() => {
          v.ask = busy ? () => app.stage.confirm({ title: '還在製作', text: '離開就看不到結果，已經用掉的額度不會退回。', ok: '離開', danger: true }) : null;
          v.foot(busy ? null : btn('製作', go, { kind: 'main', block: true, icon: 'wand', disabled: !fee?.ready || want.trim().length < 4 }));
          if (busy) return h('div.mk-busy', { key: 'busy', role: 'status' }, h('i'), h('i'), h('i'), h('b', '正在製作'), h('small', '大約一到三分鐘'));
          return [field(x ? '想改什麼' : '想做什麼', area({ value: want, max: 1200, rows: 5, placeholder: x ? '把日期改成可以選範圍' : '一起記錄看過的電影，每個人給星星，排出最喜歡的十部', oninput: (t) => { want = t; v.redraw(); } }), { key: 'want' }),
            fee && h('p.mk-fee', { key: 'fee' }, fee.ready ? [fee.text, '只會送出描述，不含聊天內容。'] : ['還沒有可用的 AI。', x ? '' : '可以先用範本。']),
            fee && !fee.ready && h('div.mk-set', { key: 'set' }, btn('設定 AI', () => window.WOS?.go?.('Settings.dc.html#ai'), { small: true })), !x && section('範本', { key: 'tp' }, kinds())];
        });
      });
    }

    /** 先在自己這裡試，滿意才放進聊天室 */
    function preview(d, x) {
      let bug = '';
      app.push((v) => {
        v.title(d.title || '預覽', { sub: '預覽，只有我看得到' });
        const box = h('div.mk-stage'); let r = null; const start = () => { r?.stop(); bug = ''; r = run(box, { html: d.html, data: memory(app.room.me?.nick || app.room.me?.nickname || '我'), toast: (t) => app.toast(t), error: (t) => { bug = t; v.redraw(); } }); };
        const leave = () => app.stage.confirm({ title: '不要這個結果', text: '離開之後這一版不會保留。', ok: '離開', danger: true }); let busy = false;
        v.on(() => r?.stop()); v.ask = d.ai ? leave : null; v.right(iconBtn('refresh', '重新開始', () => { start(); v.redraw(); }));
        // 改、修都會再用一次額度：先說要花多少，按了才送
        const again = (ask) => app.run(async () => {
          const ai = await import('./forge-ai.mjs'), p = await ai.price(d.html); if (!p.ready) throw new Error('還沒有可用的 AI，先到設定裡選一個');
          const t = await ask(p.text); if (!t || !v.alive) return; busy = true; v.redraw();
          try { const q = await ai.make({ html: d.html, want: t === true ? '' : t, error: t === true ? bug : '' }); if (!v.alive) return; Object.assign(d, { html: q.html, ai: true, tpl: null, note: t === true ? '修正錯誤' : t }); v.ask = leave; start(); } finally { busy = false; if (v.alive) v.redraw(); }
        });
        const fix = again(async (fee) => app.stage.confirm({ title: '請 AI 修正', text: fee, ok: '修正' })), tweak = again((fee) => app.stage.ask({ title: '想改什麼', placeholder: '把按鈕放到上面', max: 600, multi: true, allowEmpty: false, ok: '修改', hint: fee }));
        v.draw(() => { v.foot(btn(busy ? '修改中' : '修改', tweak, { icon: 'wand', class: 'fit', disabled: busy }), btn(x ? '換成這一版' : '加入聊天室', () => (x ? put() : naming()), { kind: 'main', disabled: busy })); return [bug && h('div.mk-bug', { key: 'bug', role: 'alert' }, h('span', '執行時出錯：' + bug), !busy && btn('請 AI 修', fix, { small: true })), box]; }); queueMicrotask(start);
        const put = app.run(async () => {
          const id = x?.id || uuid(), q = await rpc('forge_save', { p_room: app.room.id, p_id: id, p_item: { title: d.title, about: d.about || '', icon: d.icon || 'wand', tone: d.tone || 't4', html: d.html, tpl: isTpl(d.html) ? d.tpl || null : null, ai: !!d.ai, note: String(d.note || '').slice(0, 100) }, p_ver: x ? s.get(x.id)?.ver : null });
          if (q.conflict) throw new Error('有人剛改過，回去看看最新的'); await s.sync(); seen(id, q.item?.data?.v || 1); v.ask = null; v.close(); app.toast(x ? '已換成新的一版' : '已加入', x ? undefined : { action: { label: '發到聊天', run: () => app.share({ id, title: d.title }).catch(fail) } }); if (!x) use(id);
        });
        const naming = () => { const l = app.stage.sheet({ title: '加入聊天室', body: () => [field('名稱', input({ value: d.title, max: 16, placeholder: '2 到 8 個字', oninput: (t) => { d.title = t; } }), { key: 't' }), field('說明', input({ value: d.about, max: 40, placeholder: '選填', oninput: (t) => { d.about = t; } }), { key: 'a' }), look(d, () => l.redraw())], foot: () => [btn('加入', app.stage.run(async () => { d.title = d.title.trim(); if (!d.title) throw new Error('先取個名字'); await put(); l.close(); }), { kind: 'main', block: true })] }); };
      });
    }
    const look = (d, draw) => h('div.so-fld', { key: 'look' }, h('div.lb', '圖示'), h('div.mk-icons', { role: 'radiogroup' }, ICONS.map((k) => h('button', { key: k, role: 'radio', 'aria-checked': (d.icon || 'wand') === k, 'aria-label': k, onclick: () => { d.icon = k; draw(); } }, h('span.so-tile', { class: d.tone || 't4' }, icon(k))))), h('div.mk-tones', { role: 'radiogroup' }, TONES.map((k) => h('button', { key: k, class: k, role: 'radio', 'aria-checked': (d.tone || 't4') === k, 'aria-label': '顏色 ' + (+k[1] + 1), onclick: () => { d.tone = k; draw(); } }, h('i')))));

    // ---------- 打開 ----------
    const okay = cache('forge.ok.' + app.room.id), stuck = cache('forge.run'), seen = (id, v) => okay.set({ ...(okay.get() || {}), [id]: v });
    function use(id) {
      app.push((v) => {
        const box = h('div.mk-stage'); let r = null, on = 0, state = 'load', err = null, bug = '', got = null; const x = () => s.get(id);
        const end = () => { r?.stop(); r = null; on = 0; if (stuck.get()?.id === id) stuck.set(null); };
        const start = () => { const y = x(); if (!y || !got) return; end(); bug = ''; on = got.v; state = 'on'; stuck.set({ id, v: got.v }); r = run(box, { html: got.html, data: real(app, y), toast: (t) => app.toast(t), error: (t) => { bug = t; v.redraw(); }, ready: () => setTimeout(() => { if (stuck.get()?.id === id) stuck.set(null); }, 1500) }); v.redraw(); };
        const load = async () => {
          const y = x(); if (!y) { state = 'gone'; v.redraw(); return; } state = 'load'; err = null; v.redraw();
          try { got = await code(id, y.data.v); } catch (e) { err = e; state = 'err'; if (v.alive) v.redraw(); return; } if (!v.alive) return;
          const bad = stuck.get(); if (bad?.id === id && bad.v === got.v) { state = 'stuck'; v.redraw(); return; }
          if (got.author === app.me || isTpl(got.html) || okay.get()?.[id] === got.v) start(); else { state = 'ask'; v.redraw(); }
        };
        v.on(end); v.on(s.on(() => { const y = x(); if (!y) { if (state !== 'gone') { end(); state = 'gone'; v.redraw(); } } else if (on && y.data.v !== on) { end(); load(); } else v.redraw(); }));
        const more = () => { const y = x(), can = y && !locked(app); return y ? [can && { icon: 'send', label: '發到聊天', run: () => app.share(y).catch(fail) }, { icon: 'history', label: '版本', sub: '第 ' + y.data.v + ' 版', run: () => past(id) }, can && mine(y) && { icon: 'wand', label: '請 AI 修改', run: () => make(y) }, can && mine(y) && { icon: 'pencil', label: '名稱與圖示', run: () => rename(y) },
          y.data.maker !== app.me && { icon: 'flag', label: '檢舉', run: () => report(y) }, can && mine(y) && '-', can && mine(y) && { icon: 'trash', label: '移除', bad: true, run: () => drop(y) }].filter(Boolean) : []; };
        v.right(iconBtn('more', '更多', (e) => app.stage.menu(e.currentTarget, more())));
        v.draw(() => {
          const y = x(); v.title(y?.title || '小程式'); const p = y && app.room.person(got?.author || y.data.maker || y.author);
          if (state === 'gone') return empty({ icon: 'package', title: '這個小程式已經移除', action: { label: '看其他的', onclick: () => { app.page(home); v.close(); } } }); if (state === 'err') return broken(err, load); if (state === 'load') return waiting();
          if (state === 'stuck') return empty({ icon: 'circle-alert', title: '上次打開時沒有回應', text: '可能是程式寫壞了。', action: { label: '再試一次', onclick: () => { stuck.set(null); load(); } } });
          if (state === 'ask') return h('div.mk-ask', { key: 'ask' }, tile(y.data, 'xl'), h('h2', { 'data-no-hans': '' }, y.title), h('p.by', avatar(p, 24), h('span', { 'data-no-hans': '' }, who(p.id) + '做的' + (y.data.ai ? '，AI 產生' : '') + '・第 ' + got.v + ' 版')),
            h('dl', h('div', h('dt', '看得到'), h('dd', '成員暱稱、在這裡填的內容')), h('div', h('dt', '看不到'), h('dd', '聊天、帳號、其他小程式、網路'))), h('p.warn', '不要在裡面輸入密碼或付款資料。'), btn('打開', () => { seen(id, got.v); start(); }, { kind: 'main', block: true }));
          return [h('button.mk-by', { key: 'by', onclick: () => past(id) }, avatar(p, 22), h('span', { 'data-no-hans': '' }, who(p.id) + '做的' + (isTpl(got.html) ? '・內建範本' : y.data.ai ? '・AI 產生' : '')), h('em', '第 ' + got.v + ' 版')), bug && h('div.mk-bug', { key: 'bug', role: 'alert' }, h('span', '執行時出錯：' + bug)), box];
        }); load();
      });
    }
    const rename = (y) => { const d = { title: y.title, about: y.data.about || '', icon: y.data.icon, tone: y.data.tone }; const l = app.stage.sheet({ title: '名稱與圖示', body: () => [field('名稱', input({ value: d.title, max: 16, oninput: (t) => { d.title = t; } }), { key: 't' }), field('說明', input({ value: d.about, max: 40, placeholder: '選填', oninput: (t) => { d.about = t; } }), { key: 'a' }), look(d, () => l.redraw())], foot: () => [btn('儲存', app.run(async () => { const t = d.title.trim(); if (!t) throw new Error('先取個名字'); await s.save(y.id, { title: t, data: { about: d.about.trim() || null, icon: d.icon || null, tone: d.tone || null } }); l.close(); }), { kind: 'main', block: true })] }); };
    const drop = async (y) => { const n = s.list('store', { parent: y.id }).length; if (!await app.stage.confirm({ title: '移除「' + y.title + '」', text: '大家都不能再用' + (n ? '，裡面的 ' + n + ' 筆資料也會一起收走' : '') + '。30 天內可以復原。', ok: '移除', danger: true })) return; try { await s.drop(y.id); app.toast('已移除', { action: { label: '復原', run: () => s.restore(y.id).catch(fail) } }); } catch (e) { fail(e); } };
    const report = async (y) => { try { const { openReport } = await import('../social/report.mjs'); const p = app.room.person(y.data.maker || y.author); openReport(app.stage, { user: p.gone ? null : p.id, kind: 'forge', ref: y.id, name: y.title }); } catch (e) { fail(e); } };
    /** 版本：誰、什麼時候、改了什麼；管理者和作者可以退回 */
    async function past(id) {
      let r = null, err = null; const l = app.stage.sheet({ title: '版本', full: false, body: () => (err ? broken(err) : !r ? waiting() : h('div.mk-past', r.past.map((p) => h('div', { key: p.v }, avatar(app.room.person(p.author), 34), h('span', h('b', '第 ' + p.v + ' 版', p.v === r.now && tag('使用中')), h('small', { 'data-no-hans': '' }, who(p.author) + '寫的・' + time.ago(Date.parse(p.at)) + (p.note ? '・' + p.note : ''))), p.v !== r.now && s.get(id) && mine(s.get(id)) && !locked(app) ? btn('退回', app.run(async () => { const q = await rpc('forge_back', { p_id: id, p_v: p.v }); if (q.conflict) throw new Error('有人剛改過，再看一次'); await s.sync(); l.close(); app.toast('已退回第 ' + p.v + ' 版'); }), { small: true }) : null)))) });
      try { r = await rpc('forge_past', { p_id: id }); } catch (e) { err = e; } l.redraw();
    }

    if (item && s.get(item)?.kind === 'app') use(item); else { app.page(home); if (item) app.toast('這個小程式已經移除'); }
  }
};
