// Loaded only when opened from Settings.
const sheet = document.createElement('link');
sheet.rel = 'stylesheet';
sheet.href = new URL('fluid-panel.css',import.meta.url).href;
document.head.append(sheet);

export function openPanel() {
  const fluid = window.WarmthFluid;
  if (!fluid || document.querySelector('.wf-panel')) return;
  const t = k => window.WarmthI18n.t('fluid.'+k);
  const dialog = document.createElement('dialog');
  dialog.className = 'wf-panel';
  dialog.setAttribute('aria-labelledby','wf-name');
  const names = ['eco','balanced','fast','ultra'];
  const icons = ['M19 4C6 4 3 10 6 17S21 18 19 4ZM4 21l10-11',
    'M2 12h4l3-8 6 16 3-8h4','M14 2 4 14h7l-1 8 10-12h-7z',
    'M12 2l2.6 7.4L22 12l-7.4 2.6L12 22l-2.6-7.4L2 12l7.4-2.6Z'];
  const options = ['motion','glass','preload'];
  dialog.innerHTML = `
    <header><div><small>WARMTH / FLUID</small><h2 id="wf-name">${t('title')}</h2></div>
      <button type="button" class="wf-x" aria-label="${t('close')}">×</button></header>
    <div class="wf-modes">${names.map((mode,i)=>`<button type="button" data-mode="${mode}">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="${icons[i]}"/></svg>${t(mode)}</button>`).join('')}</div>
    <div class="wf-options">${options.map(k=>`<label>${t(k)}<input name="${k}" type="checkbox" role="switch"></label>`).join('')}
      <label>${t('hz')}<select name="hz">${[0,60,90,120].map(v=>`<option value="${v}">${v?v+' Hz':t('auto')}</option>`).join('')}</select></label>
    </div>
    <p class="wf-note">${t('note')}</p>
    <p class="wf-limit">${t('limit')}</p>
    <details><summary>${t('monitor')}</summary>
      <div class="wf-data"></div>
      <button class="wf-sample" type="button">${t('measure')}</button>
    </details>
    <footer><span role="status"></span><button type="button" class="wf-copy">${t('copy')}</button></footer>`;
  document.body.append(dialog);
  const get = sel => dialog.querySelector(sel);
  const status = get('[role=status]');
  function sync() {
    const cfg = fluid.config;
    for (const b of dialog.querySelectorAll('[data-mode]')) b.setAttribute('aria-pressed',String(b.dataset.mode===cfg.mode));
    for (const k of options) get('[name='+k+']').checked=cfg[k];
    get('select').value=String(cfg.hz);
    get('.wf-limit').hidden=!fluid.policy.limited;
  }
  function apply(next) {
    status.textContent=fluid.save(next)?'':t('failed');
    sync();
  }
  for (const b of dialog.querySelectorAll('[data-mode]')) b.onclick=()=>apply(fluid.preset(b.dataset.mode));
  dialog.onchange=({target})=>apply({...fluid.config,[target.name]:target.name==='hz'?Number(target.value):target.checked});
  get('.wf-copy').onclick=async()=>{
    try {
      await navigator.clipboard.writeText(JSON.stringify(fluid.config,null,2));
      status.textContent=t('copied');
    } catch { status.textContent=t('copyfail'); }
  };
  let timer;
  function measure() {
    clearTimeout(timer);
    const btn=get('.wf-sample');
    btn.textContent=t('sample');
    fluid.sample(true);
    timer=setTimeout(()=>{
      const data=fluid.snapshot();
      const metrics=['frame','longtask','navigation','warm','api','inbox','roles','memories','social','save','ttft','db','chat-render','stream','input','search-index','queue','job'];
      const rows=metrics.filter(k=>data[k]).map(k=>{
        const d=data[k];
        return `<tr><th scope="row">${t(k)}</th><td>${d.n}</td><td>${d.p50}</td><td>${d.p95}</td><td>${d.p99}</td></tr>`;
      });
      get('.wf-data').innerHTML=`
        <p>${data.fps ? data.fps+' FPS · >50 ms × '+data.over50 : t('empty')}
        ${data.heapMiB ? ' · JS '+data.heapMiB+' MiB' : ''}</p>
        ${data.reads ? '<p>'+t('merged')+' '+data.merged+' / '+data.reads+'</p>' : ''}
        ${data.tasks ? '<p>'+t('tasks')+' · '+[data.tasks.active,data.tasks.pending,data.tasks.cancelled,data.tasks.failed].join(' / ')+'</p>' : ''}
        <table><thead><tr><th>ms</th><th>n</th><th>P50</th><th>P95</th><th>P99</th></tr></thead>
        <tbody>${rows.join('')}</tbody></table>`;
      btn.textContent=t('measure');
    },2000);
  }
  get('details').ontoggle=event=>{ if(event.target.open) measure(); else clearTimeout(timer); };
  get('.wf-sample').onclick=measure;
  get('.wf-x').onclick=()=>dialog.close();
  const hide=()=>dialog.close();
  document.addEventListener('wos:hidden',hide);
  window.addEventListener('wos:fluid',sync);
  dialog.onclose=()=>{
    clearTimeout(timer);
    window.removeEventListener('wos:fluid',sync);
    document.removeEventListener('wos:hidden',hide);
    dialog.remove();
  };
  sync();
  dialog.showModal();
}
