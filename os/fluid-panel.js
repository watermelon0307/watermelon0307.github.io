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
      <div class="wf-actions"><button class="wf-sample" type="button">${t('measure')}</button>
        <button class="wf-report" type="button" hidden>${t('report')}</button></div>
      <textarea class="wf-manual" readonly hidden aria-label="${t('report')}"></textarea>
    </details>
    <footer><span role="status"></span><button type="button" class="wf-copy">${t('copy')}</button></footer>`;
  document.body.append(dialog);
  const get = sel => dialog.querySelector(sel);
  const status = get('[role=status]');
  // The title may wrap under zoom or translation. Keep column labels below it.
  const header=get('header');
  const height=()=>dialog.style.setProperty('--wf-head',header.offsetHeight+'px');
  const resize=window.ResizeObserver && new ResizeObserver(height);
  resize?.observe(header);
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
  let timer, report='';
  const manual=get('.wf-manual');
  get('.wf-report').onclick=async()=>{
    const text=report;
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      status.textContent=t('copied');
      manual.hidden=true;
    } catch {
      if (text!==report || !dialog.open) return;
      status.textContent=t('copyfail');
      manual.value=text;
      manual.hidden=false;
      manual.focus();
      manual.select();
    }
  };
  function slowSources(data) {
    if (!data.recent?.length) return;
    const section=document.createElement('section');
    section.className='wf-sources';
    const heading=document.createElement('h3'), note=document.createElement('p');
    heading.textContent=t('sources');
    note.textContent=t('explain');
    section.append(heading,note);
    for (const row of data.recent.slice(0,8)) {
      const item=document.createElement('div'), number=document.createElement('strong');
      const source=document.createElement('span');
      number.textContent=row.ms+' ms';
      source.textContent=t(row.kind)+(row.label?' · '+row.label:'')+
        (row.extra==null?'':' ('+row.extra+' ms)');
      item.append(source,number);
      section.append(item);
    }
    get('.wf-data').append(section);
  }
  function measure() {
    clearTimeout(timer);
    manual.hidden=true;
    manual.value=report='';
    get('.wf-report').hidden=true;
    const btn=get('.wf-sample');
    btn.textContent=t('sample');
    fluid.sample(true);
    timer=setTimeout(()=>{
      const data=fluid.snapshot();
      const metrics=['frame','longtask','interaction','navigation','warm','api','inbox','roles','catalog','catalog-links','memories','social','save','ttft','db','chat-render','stream','input','send-visible','search-index','queue','job'];
      const delivery=data['send-visible'];
      const rows=metrics.filter(k=>data[k]).map(k=>{
        const d=data[k];
        return `<tr><th scope="row">${t(k)}</th><td>${d.n}</td><td>${d.p50}</td><td>${d.p95}</td><td>${d.p99}</td></tr>`;
      });
      get('.wf-data').innerHTML=`
        <p>${data.fps ? data.fps+' FPS · >50 ms × '+data.over50 : t('empty')}
        ${data.heapMiB ? ' · JS '+data.heapMiB+' MiB' : ''}</p>
        ${data.reads ? '<p>'+t('merged')+' '+data.merged+' / '+data.reads+'</p>' : ''}
        ${data.tasks ? '<p>'+t('tasks')+' · '+[data.tasks.active,data.tasks.pending,data.tasks.cancelled,data.tasks.failed].join(' / ')+'</p>' : ''}
        ${delivery ? `<section class="wf-delivery">
          <strong>${t('send-visible')}</strong>
          <div><b>P95 · ${delivery.p95} ms</b><span>&gt;100 ms · ${delivery.over100} / ${delivery.n}</span></div>
          <p>${t('send-help')}</p>
        </section>` : ''}
        <table><thead><tr><th scope="col">ms</th><th scope="col">n</th><th scope="col">P50</th><th scope="col">P95</th><th scope="col">P99</th></tr></thead>
        <tbody>${rows.join('')}</tbody></table>`;
      slowSources(data);
      report=JSON.stringify(data,null,2);
      get('.wf-report').hidden=false;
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
    resize?.disconnect();
    window.removeEventListener('wos:fluid',sync);
    document.removeEventListener('wos:hidden',hide);
    dialog.remove();
  };
  sync();
  dialog.showModal();
  height();
}
