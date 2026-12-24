// 一輪交換：兩個袋子面對面。寫好的放進去、把線繞起來；兩邊都到了才拆，拆開就是兩張清單卡。
// 群組先在袋子上簽名報名，抽一張摺起來的紙條看自己寫給誰。
import { h, icon, btn, avatar } from '../../social/kit.mjs';
import { prefs, rpc } from '../../social/net.mjs';
import { myMark } from '../store.mjs';
import { called, facts, frozen, look, names, reader, say, short, signed, theme } from './deal.mjs';
import { bag, button } from './bag.mjs';
import { editRound, opened } from './home.mjs';
import { card, cardMenu } from './card.mjs';
import { draftOf, openSlip } from './slip.mjs';

const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('wk-lite');
const drew = (id) => !!prefs.peek('swap:drew:' + id);

export function openRound(app, id) {
  const { store: s, stage } = app; let move = null, tab = null, pickOf = null, target = null, asking = false, timer = 0;
  return app.page((v) => {
    v.on(prefs.on('swap:', () => v.redraw())).on(prefs.on('draft:swap:', () => v.redraw())).on(() => clearTimeout(timer));
    const go = (m, ms, after) => { move = m; v.redraw(); clearTimeout(timer); timer = setTimeout(() => { move = null; after?.(); v.redraw(); }, still() ? 0 : ms); };
    const openBag = () => { if (move) return; go('open', 980, () => prefs.set('swap:open:' + id, 1, 200)); };
    const seal = () => go('seal', 900);
    const top = () => s.get(id), write = () => openSlip(app, id, target, seal);
    // 抽籤的結果只問自己的；抽完、重抽都再問一次
    const ask = async (r) => { if (asking || target !== null) return; asking = true; try { target = (await rpc('swap_to', { p_id: r.id })).to || ''; } catch { target = null; } finally { asking = false; v.redraw(); } };
    const remind = app.run(() => app.share(top(), theme(app, top())));
    const draw = stage.run(async () => { const l = look(app, top()), few = l.all ? 2 : 3; if (l.here.length < few) return; if (!(await stage.confirm({ title: l.all ? `就這 ${l.here.length} 個人？` : `${l.here.length} 個人，開始抽？`, text: l.all ? '開始之後就不能再報名了。' : '抽完每個人只看得到自己抽到誰。開始之後就不能再報名了。', ok: l.all ? '開始' : '抽籤' }))) return; const got = await rpc('swap_draw', { p_id: id }); target = got.to || ''; await s.sync(); });

    v.right(app.more(() => {
      const r = top(); if (!r) return []; const l = look(app, r), boss = (app.lead || r.author === app.me) && !frozen(app), shown = l.open && opened(id) ? current(l) : null;
      return [...(shown ? cardMenu(app, shown, () => v.el.querySelector('.swap-card')) : []),
        !frozen(app) && l.open && { icon: 'repeat', label: '再換一次', run: () => editRound(app, null, { n: r.data.n, mode: r.data.mode }) },
        { icon: 'share', label: '把這輪發到聊天', run: remind },
        ...(boss ? ['-', !l.open && { icon: 'pencil', label: '改題目和期限', run: () => editRound(app, r) },
          !l.pair && r.state === 'drawn' && !l.picks.length && { icon: 'undo', label: '退回去重新報名', run: app.run(async () => { await rpc('swap_draw', { p_id: id, p_back: true }); target = null; prefs.set('swap:drew:' + id, null, 50); await s.sync(); }) },
          !l.pair && r.state === 'drawn' && l.picks.length > 0 && !l.lack.includes(app.me) && { icon: 'mail', label: l.over ? '不等了，收掉名單' : '不等了，先拆開', sub: l.lack.length ? say`${names(l.lack.map((p) => called(app, p)))}還沒交` : null, run: app.run(async () => { if (await stage.confirm({ title: '現在就拆？', text: '還沒交的人這一輪就不能再交了。', ok: '拆開' })) await s.save(id, { state: 'done' }); }) },
          { icon: 'trash', label: '收掉這一輪', bad: true, run: app.run(async () => { if (!(await stage.confirm({ title: '收掉這一輪？', text: l.picks.length ? '裡面的清單會一起收起來。' : '', ok: '收掉', danger: true }))) return; await s.drop(id); v.close(); app.toast('收掉了', { action: { label: '放回來', run: () => s.restore(id).catch((e) => stage.fail(e)) } }); }) }] : []), '-'].filter(Boolean);
    }));

    /** 拆開之後現在看著哪一張 */
    function current(l) { if (tab === 'out') return l.mine; if (tab === 'ring') return null; if (l.all) return l.toMe.find((p) => p.author === pickOf) || l.toMe[0]; return l.toMe[0]; }

    v.draw(() => {
      const r = top(); if (!r) { v.title(''); v.foot(); return h('div.so-empty', h('h2', '這一輪已經收掉了')); }
      const l = look(app, r), stop = frozen(app), other = l.pair ? app.room.people.find((p) => !p.me)?.id : null; v.title(app.meta.name);
      const head = h('header.swap-hd', { key: 'hd' }, h('h1', { 'data-no-hans': '' }, theme(app, r)), h('p', facts(app, r)));
      if (l.open && opened(id) && !move) return [head, lists(l, stop)];
      const sig = (x) => signed(app, x), kept = draftOf(id), say1 = (t) => h('p.swap-say', { key: 'say' }, t);

      // ── 兩個人 ──
      if (l.pair) {
        const theirs = l.rest[0], he = called(app, other), ready = l.open;
        v.foot(...(stop ? [] : ready ? [btn('拆開', openBag, { kind: 'main', icon: 'mail', key: 'open', disabled: !!move })] : l.mine ? (theirs ? [] : [btn('拿出來改', write, { key: 'edit' }), btn('提醒他一聲', remind, { key: 'nudge' })]) : [btn(kept ? `接著寫（放了 ${kept} 樣）` : '寫我的片單', write, { kind: 'main', key: 'write' })]));
        return [head, h('div.swap-two', { key: 'two' },
          bag({ key: 'b', to: sig(app.me), from: sig(other), full: !!theirs, tight: !!theirs && move !== 'open', up: false, move: move === 'open' ? 'open' : null, note: theirs ? `${short(theirs.made)} 放好了` : '還在挑' }),
          bag({ key: 'a', to: sig(other), from: sig(app.me), full: !!l.mine, tight: !!l.mine && move !== 'open', move, note: l.mine ? `${short(l.mine.made)} 放好了` : kept ? `寫到第 ${kept} 樣` : '還是空的' })),
          say1(ready ? '兩個袋子都到了。拆開之後，兩份清單都不能再改。' : l.mine && theirs ? '兩個袋子都到了，連上網路就能拆。' : l.mine ? say`${he}放進來之前，兩邊都還看不到裡面寫什麼。` : theirs ? say`${he}已經放好了。你也放一份進去，兩個袋子就能一起拆。` : '各寫一份給對方。兩份都放好了，才能一起拆。')];
      }

      // ── 群組：報名 ──
      if (l.step === 'join') {
        const boss = app.lead || r.author === app.me, few = l.all ? 2 : 3, miss = Math.max(0, few - l.here.length), join = app.run(() => s.mark(id, 'join', l.inn ? null : true));
        v.foot(...(boss ? [btn(l.inn ? '這次我不換' : '我也要換', join, { key: 'join' }), btn(miss ? `還差 ${miss} 個人` : l.all ? '開始' : '抽籤', draw, { kind: 'main', key: 'draw', disabled: miss > 0 })] : [btn(l.inn ? '這次我不換了' : '我也要換', join, { kind: l.inn ? 'ghost' : 'main', key: 'join' })]));
        return [head, h('div.swap-big.sign', { key: 'sign' }, h('div.fp', button()), h('div.ft', button(), h('header', h('b', l.all ? '寫給大家' : '抽籤交換'), h('span', l.all ? '每個人各出一份，拆開之後大家都看得到。' : '一個人只寫給一個人。誰寫給誰，拆開才知道。')),
          h('div.tb', h('div.th', h('span', ''), h('span', '要換的人在這裡簽名')), l.here.map((p, i) => h('div.ln', { key: p }, h('span.no', String(i + 1)), avatar(app.room.person(p), 28), h('span.tx', h('b', { 'data-no-hans': '' }, called(app, p)), p === r.author && h('small', '發起的人')))),
            Array.from({ length: Math.max(1, few - l.here.length) }, (_, i) => h('div.ln.no', { key: 'e' + i, 'aria-hidden': 'true' }, h('span.no', String(l.here.length + 1 + i))))))),
          say1(miss ? `至少要 ${few} 個人。` : boss ? '人到齊了就可以開始。' : say`等${called(app, r.author)}開始。`)];
      }

      // ── 群組：抽好了，各自寫 ──
      const draws = !l.all && l.inn; if (draws && target === null) ask(r);
      const goal = target || (l.mine && reader(app, l.mine)) || '', folded = draws && !drew(id) && !l.mine && !l.open;
      const gone = draws && target === '' && !l.mine;
      const rack = h('div.swap-rack', { key: 'rack' }, l.who.map((p) => { const full = l.picks.some((x) => x.author === p), left = !l.here.includes(p); return h('div', { key: p, 'aria-label': say`${called(app, p)}${full ? '放好了' : left ? '離開了' : '還在寫'}` }, h('i.mini', { class: full && 'has' }, h('i'), h('i'), h('i')), h('b', { 'data-no-hans': '' }, called(app, p)), h('small', full ? '放好了' : left ? '離開了' : '還在寫')); }));
      const ready = l.open, main = stop || (!ready && !l.inn) ? null : ready ? btn('拆開', openBag, { kind: 'main', icon: 'mail', key: 'open', disabled: !!move }) : folded || gone ? null : l.mine ? btn('拿出來改', write, { key: 'edit' }) : btn(kept ? `接著寫（放了 ${kept} 樣）` : l.all ? '寫一份給大家' : say`寫給${called(app, goal)}`, write, { kind: 'main', key: 'write', disabled: draws && !goal });
      v.foot(...(main ? [main] : []));
      const slip = draws && !ready && h('button.swap-lot', { key: 'lot', class: [!folded && 'out', target === null && 'wait'], disabled: !folded || target === null, onclick: () => prefs.set('swap:drew:' + id, 1, 200), 'aria-label': folded ? '打開紙條，看你抽到誰' : say`你抽到${called(app, goal)}` },
        folded ? h('span.f', { key: 'f' }, h('i'), h('i'), h('i'), h('b', '你抽到的人')) : h('span.o', { key: 'o' }, h('small', '你抽到'), goal ? avatar(app.room.person(goal), 48) : null, h('b', { 'data-no-hans': '' }, goal ? called(app, goal) : '那個人離開了'), h('small', '只有你看得到')));
      return [head, slip,
        ready ? h('div.swap-two.one', { key: 'one' }, bag({ key: 'in', to: l.all ? '大家' : sig(app.me), from: l.all ? `${l.picks.length} 份` : '拆開才知道', full: true, tight: move !== 'open', move, sheets: l.all ? l.picks.length : 1, note: l.over && l.lack.length ? `還有 ${l.lack.length} 份沒到` : '都到了' })) : null,
        rack, say1(ready ? '每一份都到了。拆開之後就不能再改。' : !l.inn ? '你這次沒有參加，等他們拆開就看得到。' : folded ? '點開紙條，看你要寫給誰。' : gone ? '這一輪你沒有要寫的人。' : l.mine ? `還差 ${l.lack.length} 個人。${r.due ? '時間到也會一起拆。' : ''}` : '清單放進袋子之後，拆開以前都還能拿出來改。')];
    });

    /** 拆開之後：給我的、我寫的、誰寫給誰 */
    function lists(l, stop) {
      const tabs = [l.toMe.length || l.inn ? ['in', l.all ? '大家寫的' : '給我的'] : null, l.mine ? ['out', '我寫的'] : null, !l.pair && !l.all ? ['ring', '誰寫給誰'] : null].filter(Boolean);
      if (!tabs.some(([k]) => k === tab)) tab = tabs[0]?.[0]; const p = current(l), late = l.step === 'late' && !stop, thanks = p && p.author !== app.me && !stop && (l.pair || reader(app, p) === app.me || l.all);
      v.foot(...(late ? [btn(l.all ? '補上我的那一份' : '補上我寫的那一份', write, { kind: 'main', key: 'late', disabled: !l.all && !target })] : [])); if (late && !l.all && target === null) ask(l.r);
      return h('div.swap-open', { key: 'open' },
        tabs.length > 1 && h('div.swap-tabs', { key: 'tabs', role: 'tablist', 'aria-label': '看哪一份' }, tabs.map(([k, label]) => h('button', { key: k, role: 'tab', 'aria-selected': tab === k, onclick: () => { tab = k; v.redraw(); } }, label))),
        tab === 'in' && l.all && l.toMe.length > 1 && h('div.swap-faces', { key: 'faces', role: 'tablist', 'aria-label': '誰寫的' }, l.toMe.map((x) => h('button', { key: x.author, role: 'tab', 'aria-selected': x === p, 'aria-label': called(app, x.author), onclick: () => { pickOf = x.author; v.redraw(); } }, avatar(app.room.person(x.author), 40), h('span', { 'data-no-hans': '' }, called(app, x.author))))),
        tab === 'ring' ? h('div.swap-ring', { key: 'ring' }, l.who.map((a) => { const x = l.picks.find((y) => y.author === a), to = x && reader(app, x); return x ? h('button', { key: a, onclick: () => openCard(app, id, x.id) }, avatar(app.room.person(a), 40), h('b', { 'data-no-hans': '' }, called(app, a)), icon('arrow-right'), to && avatar(app.room.person(to), 40), h('b', { 'data-no-hans': '' }, called(app, to)), h('small', `${x.data.items.length} 樣`)) : h('div', { key: a }, avatar(app.room.person(a), 40), h('b', { 'data-no-hans': '' }, called(app, a)), h('small', '沒有交')); }))
          : p ? card(app, p, l) : h('div.swap-none', { key: 'none' }, h('h2', '寫給你的那一份還沒來'), h('p', l.step === 'late' || l.r.state === 'drawn' ? '等他補上，這裡就看得到。' : '這一輪他沒有交。')),
        thanks && h('button.swap-thx', { key: 'thx', 'aria-pressed': !!myMark(p, 'like'), onclick: app.run(() => s.mark(p.id, 'like', myMark(p, 'like') ? null : true)) }, icon('hand-heart'), myMark(p, 'like') ? '說過謝謝了' : say`跟${called(app, p.author)}說謝謝`),
        p && p.author === app.me && p.marks.some((m) => m.k === 'like') && h('p.swap-say', { key: 'got' }, say`${names(p.marks.filter((m) => m.k === 'like').map((m) => called(app, m.p)))}說謝謝。`));
    }
  });
}

/** 群組裡別人寫給別人的那一張 */
function openCard(app, rid, pid) {
  return app.page((v) => {
    v.title(app.meta.name).draw(() => { const r = app.store.get(rid), p = app.store.get(pid); return r && p ? card(app, p, look(app, r)) : h('div.so-empty', h('h2', '這一張已經不在了')); });
  });
}
