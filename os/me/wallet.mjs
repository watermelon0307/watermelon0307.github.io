/* 我的 → 虹幣錢包：餘額和常用的四個入口。數字只認餘溫官方帳號回來的，讀不到就說讀不到。 */
export function mount(el, ctx) {
  const { W, H, T } = ctx, { esc, line } = H;
  let w = null, st = '', turn = 0;
  el.innerHTML = '<section class="gc me-bal"><small>' + esc(T('me.w.bal')) + '</small><b></b><small class="s" role="status"></small><div class="me-act"><button type="button" class="me-btn p" data-g="topup">' + esc(T('me.w.top')) + '</button><button type="button" class="me-btn" data-g="code">' + esc(T('me.w.code')) + '</button></div></section>';
  const go = (h) => (b) => W.go('Store.html#' + h, b), card = document.createElement('div');
  card.className = 'gc';
  card.append(
    line('w-bill', 'M6 3.5h12v17l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6', T('me.w.bill'), '', go('wallet-chat-bill')),
    line('w-plan', 'M4 8l4.2 3.4L12 5.5l3.8 5.9L20 8l-1.6 10H5.6z', T('me.w.plan'), '', go('member')),
    line('w-use', 'M4 20V10M10 20V4M16 20v-7M21 20H3', T('me.w.use'), '', go('usage'))
  );
  el.append(card);
  el.querySelector('.me-act').addEventListener('click', (e) => { const b = e.target.closest('[data-g]'); if (b) go(b.dataset.g)(b); });
  const num = (n) => Math.round(n).toLocaleString('en-US');
  function paint() {
    const O = H.official(), on = !!(O && O.signedIn), c = w ? w.coins : H.coins(), s = el.querySelector('.s'), p = H.plan();
    el.querySelector('.me-bal > b').textContent = c == null ? '—' : num(c); el.querySelector('.me-bal').classList.toggle('no', c == null);
    s.textContent = !on ? T('me.w.out') : st === 'bad' ? T('me.w.fail') : w && Number.isFinite(w.paid) && Number.isFinite(w.bonus) ? T('me.w.split', { a: num(w.paid), b: num(w.bonus) }) : st === 'load' ? T('me.load') : '';
    H.say(card.querySelector('[data-wos="w-plan"]'), p ? T('me.member.now', { n: p }) : T('me.member.s'));
  }
  async function load() {
    const t = ++turn, O = H.official();
    if (!O || !O.signedIn || !O.wallet) { w = null; st = ''; paint(); return; }
    if (!w) st = 'load';
    paint();
    let r = null; try { r = await O.wallet(); } catch (e) { r = null; }
    if (t !== turn) return;
    if (r) w = r;
    st = r ? '' : 'bad';
    paint();
  }
  W.listenHost('yw-official-account', () => { w = null; load(); });
  paint();
  return { show: load };
}
