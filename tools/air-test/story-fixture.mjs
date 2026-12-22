import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import assert from 'node:assert/strict';
export const width=Number(process.env.AIR_WIDTH||390);
export const viewport={width,height:width>500?1080:844};
export const path=fileURLToPath(new URL('../../os/air/letters.mp3',import.meta.url));
export const second=fileURLToPath(new URL('../../os/air/weather.mp3',import.meta.url));
export const third=fileURLToPath(new URL('../../os/air/platform.mp3',import.meta.url));
const recordings=await Promise.all([readFile(path),readFile(second),readFile(third)]);
export function storyServer(){
  const service={
    mobileTouch:true,fail:false,requests:[],editions:[],blocked:[],
    async serve(req,res,name){
      const index=['os/air/letters.mp3','os/air/weather.mp3','os/air/platform.mp3'].indexOf(name.split('?')[0]);
      if(index<0)return;
      const audio=recordings[index];
      service.editions.push('tide'+(index+1));
      service.requests.push(req.headers.range||'all');
      if(service.fail){res.writeHead(503).end();return true;}
      const m=/^bytes=(\d+)-(\d*)$/.exec(req.headers.range||'');
      const start=m?Number(m[1]):0;
      const last=Math.min(Number(m?.[2]||audio.length-1),audio.length-1);
      if(start>last){res.writeHead(416).end();return true;}
      const headers={'Content-Type':'audio/mpeg','Cache-Control':'no-store','Accept-Ranges':'bytes','Content-Length':last-start+1};
      if(m)headers['Content-Range']=`bytes ${start}-${last}/${audio.length}`;
      res.writeHead(m?206:200,headers).end(audio.subarray(start,last+1));
      return true;
    }
  };
  return service;
}
export async function inspect(page,f,name){
  const root=f.locator('.af-story');
  const bad=await root.evaluate(el=>[el,...el.querySelectorAll('button,select,.af-actions label,a,.af-scale,.af-caption,[data-save]')]
    .filter(b=>b.clientWidth&&(b.getBoundingClientRect().right>innerWidth+1||
      b.scrollWidth>b.clientWidth+2||b.matches('button,select,a,label')&&b.clientHeight<42))
    .map(b=>[b.tagName,b.dataset.story||b.className,b.textContent.slice(0,18),b.clientWidth,b.scrollWidth,b.clientHeight]));
  if(process.env.FM_SHOTS)await page.screenshot({path:join(process.env.FM_SHOTS,'story-'+width+'-'+name+'.png'),scale:'css'});
  assert.deepEqual(bad,[]);
}
export async function waitPosition(f,at,max=at+5){
  const ready=Date.now()+11000;
  const a=f.locator('.af-story audio');
  let state;
  do{
    state=await a.evaluate(el=>[el.currentTime,el.paused,el.readyState,el.error?.code]);
    if(!state[1]&&state[2]>=2&&state[0]>=at&&state[0]<max)return;
    await new Promise(done=>setTimeout(done,55));
  }while(Date.now()<ready);
  throw Error(JSON.stringify({at,max,state,note:await f.locator('[data-phase]').textContent()}));
}
