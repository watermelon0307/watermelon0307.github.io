// Exercise real per-seat projections. No hand-built view data or remote
// writes are used to vary viewport size and language.
import {join} from 'node:path';
import assert from 'node:assert/strict';
const sizes=[[320,620],[390,844],[768,1024],[1365,768],[844,390]];
const langs=['zh-Hant','zh-Hans','ja','ko','en'];
const dir=process.env.CASE_SHOTS,prefix=process.env.TABLE_WEBKIT?'wk-':'c-';
const issues=[];
let count=0;
export async function layout(u,stage){
  if(process.env.CASE_LAYOUT!=='1')return;
  const {p,el}=u;
  const start=p.viewportSize();
  const lang=async l=>{
    await el('#cases').evaluate((root,l)=>root.ownerDocument.defaultView.WarmthI18n.setLang(l),l);
    await el('html[lang="'+l+'"]').waitFor();
  };
  const modelBefore=u.calls.filter(([op])=>['act','offer','context'].includes(op)).length;
  for(const [w,height] of sizes){
    await p.setViewportSize({width:w,height});
    for(const l of langs){
      await lang(l);
      await u.ready();
      const report=await el('#cases').evaluate(async root=>{
        const win=root.ownerDocument.defaultView;
        await new Promise(resolve=>win.requestAnimationFrame(()=>win.requestAnimationFrame(resolve)));
        const errors=[];
        for(const n of [root,...root.querySelectorAll('main,#scroll,.stack,.row,.box,#top,.story,.tile,.intro,.plate,.record,.tag,.clue,.case-card,.map,button,.heard,.log,.terminal,input,nav,form')]){
          if(!n.clientWidth)continue;
          if(n.clientWidth+1<n.scrollWidth)errors.push([n.id||n.tagName,n.clientWidth,n.scrollWidth,n.textContent.slice(0,18)]);
          if(n.tagName==='BUTTON'&&(n.offsetHeight<42||n.offsetWidth<40))errors.push(['button',n.dataset.act,n.offsetHeight,n.offsetWidth]);
        }
        if(root.querySelector('#scroll').clientHeight<150)errors.push(['min-height']);
        if(!root.querySelector('#pages [data-phase],.stories'))errors.push(['missing']);
        return {errors,width:win.innerWidth};
      });
      count++;
      if(report.errors.length)issues.push([stage,w,report.width,l,report.errors.slice(0,2)]);
      if(dir&&(report.errors.length&&issues.length<=3||l==='en'&&[320,1365].includes(w))){
        await p.screenshot({path:join(dir,prefix+'layout-'+stage+'-'+w+'-'+l+'.png'),scale:'css'});
      }
    }
  }
  await p.setViewportSize(start);await lang('zh-Hant');
  assert.equal(u.calls.filter(([op])=>['act','offer','context'].includes(op)).length,modelBefore);
  console.log('Checked',count,'case views,',issues.length,'problems',stage);
  if(stage==='solved')assert.deepEqual(issues.slice(0,4),[]);
}
