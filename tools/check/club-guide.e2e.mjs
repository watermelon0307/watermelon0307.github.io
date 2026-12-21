// Exercise the public how-to on a private loopback server. Optionally
// create a single offline HTML file and a mobile size, tagged PDF.
import {localBrowser} from './browser-fixture.mjs';
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {join} from 'node:path';
const outings=process.env.OUTINGS_GUIDE==='1', dialogue=process.env.DIALOGUE_GUIDE==='1';
const events=process.env.EVENTS_GUIDE==='1',tasks=process.env.TASKS_GUIDE==='1';
const calendar=process.env.CALENDAR_GUIDE==='1';
const agenda=process.env.AGENDA_GUIDE==='1';
const memo=process.env.MEMO_GUIDE==='1';
const reading=process.env.READING_GUIDE==='1';
const noteTasks=process.env.NOTE_TASK_GUIDE==='1';
const practice=process.env.PRACTICE_GUIDE==='1';
const plans=process.env.PLANS_GUIDE==='1';
const joinPlans=process.env.JOIN_GUIDE==='1';
const slug=joinPlans?'warmth-join':plans?'warmth-plans':practice?'warmth-practice':noteTasks?'warmth-notetasks':reading?'warmth-reading':memo?'warmth-memo':agenda?'warmth-agenda':calendar?'warmth-calendar':tasks?'warmth-tasks':events?'warmth-events':dialogue?'warmth-dialogue':outings?'warmth-outings':'warmth-club';
const edition=joinPlans?'v1636':plans?'v1635':practice?'v1634':noteTasks?'v1633':reading?'v1632':memo?'v1631':agenda?'v1630':calendar?'v1629':tasks?'v1628':events?'v1627':dialogue || outings?'v1626':'v1624';
const {browser,page,base,srv}=await localBrowser({width:390,height:844},[],{mobileTouch:true});
try{
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('response',r=>{if(!r.ok())errors.push(r.status()+' '+r.url());});
  await page.goto(base+'/docs/'+slug+'.html');
  const sections=page.locator('main > section'),links=page.locator('nav a');
  assert.equal(await sections.count(),6);
  for(const width of [320,390,820,1280]){
    await page.setViewportSize({width,height:844});
    for(let i=0;i<6;i++){
      const el=sections.nth(i);
      const id=await el.getAttribute('id');
      await links.nth(i).tap();
      await page.waitForURL('**/'+slug+'.html#'+id);
      assert(await el.evaluate(async step=>{
        const img=step.querySelector('img');
        await img.decode();
        return img.alt.trim() && img.naturalWidth===390 && img.naturalHeight===844 &&
          img.clientWidth>=260 && document.documentElement.scrollWidth<=innerWidth;
      }));
    }
    console.log('✓',width,'six steps and complete images');
  }
  assert.deepEqual(errors,[]);
  const dest=joinPlans?process.env.JOIN_GUIDE_DIR:plans?process.env.PLANS_GUIDE_DIR:practice?process.env.PRACTICE_GUIDE_DIR:noteTasks?process.env.NOTE_TASK_GUIDE_DIR:reading?process.env.READING_GUIDE_DIR:memo?process.env.MEMO_GUIDE_DIR:agenda?process.env.AGENDA_GUIDE_DIR:calendar?process.env.CALENDAR_GUIDE_DIR:tasks?process.env.TASKS_GUIDE_DIR:events?process.env.EVENTS_GUIDE_DIR:dialogue?process.env.DIALOGUE_GUIDE_DIR:outings?process.env.OUTINGS_GUIDE_DIR:process.env.CLUB_GUIDE_DIR;
  if(dest && process.env.CHECK_WEBKIT!=='1'){
    const root=new URL('../../docs/',import.meta.url);
    let html=await readFile(new URL(slug+'.html',root),'utf8');
    const images=[...html.matchAll(/src="(warmth-(?:club|outings|dialogue|events|tasks|calendar|agenda|memo|reading|notetasks|practice|plans|join)\/[a-z]+\.png)"/g)];
    assert.equal(images.length,6);
    for(const [,file] of images){
      assert(file.startsWith(slug+'/'));
      const bytes=await readFile(new URL(file,root));
      html=html.replace('src="'+file+'"','src="data:image/png;base64,'+bytes.toString('base64')+'"');
    }
    html=html.replace('href="../index.html"','href="https://watermelon0307.github.io/"')
      .replaceAll('href="warmth-','href="https://watermelon0307.github.io/docs/warmth-');
    const offline=await page.context().newPage();
    await offline.setViewportSize({width:446,height:880});
    await offline.context().setOffline(true);
    const urls=[];
    offline.on('request',r=>urls.push(r.url().slice(0,70)));
    await offline.setContent(html);
    await offline.emulateMedia({media:'print'});
    const sizes=await offline.evaluate(async()=>{
      await document.fonts.ready;
      await Promise.all(Array.from(document.images,img=>img.decode()));
      return Array.from(document.querySelectorAll('main > section'),el=>{
        const pic=el.querySelector('img').getBoundingClientRect(),note=el.querySelector('.note').getBoundingClientRect();
        const footer=el.querySelector('footer').getBoundingClientRect();
        return [el.id,el.scrollHeight,el.scrollWidth,Math.round(note.top-pic.bottom),Math.round(footer.top-note.bottom)];
      });
    });
    console.log(sizes);
    assert.deepEqual(urls,[]);
    assert(sizes.every(([,h,w,top,bottom])=>h<=880&&w<=446&&top>=7&&bottom>=5));
    await mkdir(dest,{recursive:true});
    await writeFile(join(dest,slug+'-'+edition+'.html'),html);
    await offline.pdf({path:join(dest,slug+'-'+edition+'.pdf'),tagged:true,printBackground:true,preferCSSPageSize:true});
  }
}finally{await browser.close();srv.close();}
