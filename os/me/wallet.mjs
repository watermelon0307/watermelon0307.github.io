/* 我的 → 虹幣錢包：餘額和常用的四個入口。數字只認餘溫官方帳號回來的，讀不到就說讀不到。 */
export function mount(el, ctx) {
  const { W, H, T } = ctx, { esc, line } = H;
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
  const check = document.createElement('button');
  check.type = 'button';
  check.className = 'me-btn';
  check.dataset.balanceCheck = '';
  check.addEventListener('click', () => H.balance.read(true));
  el.querySelector('.me-act').append(check);
  function paint() {
    const w = H.balance.snapshot(), st = w.status, c = w.coins;
    const on = H.official()?.signedIn && W.isCurrentProfile?.() !== false;
    const s = el.querySelector('.s'), p = H.plan();
    el.querySelector('.me-bal > b').textContent = c == null ? '—' : num(c);
    el.querySelector('.me-bal').classList.toggle('no', c == null);
    check.disabled = !on || st === 'load';
    check.textContent = T(st === 'bad' ? 'me.retry' : 'me.w.check');
    if (!on) s.textContent = T('me.w.out');
    else if (st === 'bad') s.textContent = T('me.w.fail');
    else if (st === 'pending') s.textContent = T('me.w.pending');
    else if (st === 'load') s.textContent = T('me.load');
    else s.textContent = w.paid == null ? '' : T('me.w.split', { a: num(w.paid), b: num(w.bonus) });
    H.say(card.querySelector('[data-wos="w-plan"]'), p ? T('me.member.now', { n: p }) : T('me.member.s'));
  }
  document.addEventListener('me:balance', paint);
  paint();
  return { show() { H.balance.read(); paint(); } };
}
