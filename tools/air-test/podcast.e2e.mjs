// A separate RSS client over local copies of all the public resources.
// Use native XML, TextTrack and HTML audio decoders. No external host,
// app profile or vendor service ever receives the test request.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {localBrowser} from '../check/browser-fixture.mjs';
import {width,viewport,storyServer} from './story-fixture.mjs';
import {storyList} from '../../os/air/letters.mjs';
const service=storyServer(),serve=service.serve;
const errors=[],outbound=[],origin='https://watermelon0307.github.io';
const docs=origin+'/docs/',feed=docs+'angel-fm-tide.xml';
const stories=storyList();
service.serve=async(req,res,name)=>{
  if(name==='reader.html'){
    res.writeHead(200,{'content-type':'text/html;charset=utf-8'}).end('<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><title>Podcast reader</title>');
    return true;
  }
  const type=name.endsWith('.vtt')?'text/vtt':/\.(opml|xml)$/.test(name)?'application/xml':'';
  if(type&&/^docs\/angel-fm-[a-z-]+\.[a-z]+$/.test(name)){
    const data=await readFile(new URL('../../'+name,import.meta.url));
    res.writeHead(200,{'content-type':type+';charset=utf-8'}).end(data);return true;
  }
  return serve(req,res,name);
};
const {browser,page,base,srv}=await localBrowser(viewport,[],service);
page.on('pageerror',e=>errors.push(e.message));
page.on('request',req=>{if(new URL(req.url()).origin!==base)outbound.push(req.url());});
const local=address=>{
  const u=new URL(address);
  assert.equal(u.origin,origin);
  assert.equal(u.username+u.password+u.search,'');
  return base+u.pathname+u.hash;
};
try{
  await page.goto(base+'/reader.html');
  const parsed=await page.evaluate(async()=>{
    const xml=async path=>{
      const req=await fetch('/docs/angel-fm-tide.'+path);
      const doc=new DOMParser().parseFromString(await req.text(),'application/xml');
      if(!req.ok||doc.querySelector('parsererror'))throw Error('Invalid XML '+path);
      return doc;
    };
    const opml=await xml('opml');
    const rss=await xml('xml'),ch=rss.querySelector('rss > channel');
    const atom='http://www.w3.org/2005/Atom',apple='http://www.itunes.com/dtds/podcast-1.0.dtd',pod='https://podcastindex.org/namespace/1.0';
    const one=(node,ns,key)=>node.getElementsByTagNameNS(ns,key)[0];
    const plain=(node,key)=>one(node,null,key).textContent;
    const outline=opml.querySelector('body > outline');
    return {
      rss:rss.documentElement.getAttribute('version'),
      opml:opml.querySelectorAll('outline').length,subscription:outline.getAttribute('xmlUrl'),home:outline.getAttribute('htmlUrl'),
      self:one(ch,atom,'link').getAttribute('href'),image:one(ch,apple,'image').getAttribute('href'),
      language:plain(ch,'language'),title:plain(ch,'title'),url:plain(ch,'link'),description:plain(ch,'description'),
      items:[...ch.querySelectorAll('item')].map(node=>{
        const enclosure=node.querySelector('enclosure'),vtt=one(node,pod,'transcript'),chap=one(node,pod,'chapters');
        return {title:plain(node,'title'),link:plain(node,'link'),guid:plain(node,'guid'),date:Date.parse(plain(node,'pubDate')),
          explicit:one(node,apple,'explicit').textContent,duration:Number(one(node,apple,'duration').textContent),
          number:Number(one(node,apple,'episode').textContent),
          file:enclosure.getAttribute('url'),bytes:Number(enclosure.getAttribute('length')),type:enclosure.getAttribute('type'),
          vtt:vtt.getAttribute('url'),text:vtt.getAttribute('type'),chapters:chap.getAttribute('url'),json:chap.getAttribute('type')};
      })
    };
  });
  assert.equal(parsed.opml,1);assert.equal(parsed.subscription,feed);assert.equal(parsed.self,feed);
  assert.equal(parsed.language,'zh-TW');assert.equal(parsed.rss,'2.0');
  assert.match(parsed.description,/AI/);assert.equal(parsed.title,'潮線郵局 · ANGEL FM');
  assert.equal(parsed.url,docs+'angel-fm-guide.html#podcast');
  assert.equal(parsed.home,parsed.url);assert.equal(parsed.image,docs+'angel-fm-tide.png');
  assert.equal(parsed.items.length,stories.length);
  assert.equal(new Set(parsed.items.map(e=>e.guid)).size,stories.length);
  const img=await page.evaluate(async url=>{
    const art=new Image();art.src=url;await art.decode();return [art.naturalWidth,art.naturalHeight];
  },local(parsed.image));
  assert.deepEqual(img,[1600,1600]);assert.deepEqual(service.editions,[]);
  for(const [n,item] of parsed.items.entries()){
    const episode=stories[stories.length-1-n];
    assert.equal(item.title,episode.title);
    assert.equal(item.link,docs+episode.slug+'.html');assert.equal(item.guid,item.link);
    assert.equal(item.file,origin+'/os/air/'+episode.src);
    assert.equal(item.bytes,episode.bytes);assert.equal(item.type,'audio/mpeg');
    assert.equal(item.vtt,docs+episode.slug+'.vtt');assert.equal(item.text,'text/vtt');
    assert.equal(item.chapters,docs+episode.slug+'.chapters.json');assert.equal(item.json,'application/json+chapters');
    assert.equal(item.explicit,'false');assert.equal(item.number,Number(episode.no));
    assert.equal(item.duration,episode.total/1000);
    assert(Number.isFinite(item.date)&&(!n||item.date<parsed.items[n-1].date));
    const metadata=await page.evaluate(async({url,vtt,chapters})=>{
      const track=document.createElement('track'),audio=document.createElement('audio');
      const json=await (await fetch(chapters)).json();
      audio.controls=true;audio.preload='metadata';
      track.kind='captions';track.srclang='zh-Hant';track.default=true;
      const ready=new Promise((resolve,reject)=>{
        track.onload=resolve;track.onerror=()=>reject(Error('captions'));
      });
      const metadata=new Promise((resolve,reject)=>{
        audio.onloadedmetadata=resolve;audio.onerror=()=>reject(Error('audio'));
      });
      track.src=vtt;audio.src=url;audio.append(track);document.body.append(audio);
      track.track.mode='hidden';
      let timer;
      try{
        await Promise.race([Promise.all([ready,metadata]),new Promise((_,reject)=>{
          timer=setTimeout(()=>reject(Error('Native reader timed out '+audio.readyState+' '+track.readyState)),12000);
        })]);
      }finally{clearTimeout(timer);}
      const cues=Array.from(track.track.cues,c=>({from:Math.round(c.startTime*1000),to:Math.round(c.endTime*1000),text:c.text.trim()}));
      return {json,cues};
    },{url:local(item.file),vtt:local(item.vtt),chapters:local(item.chapters)});
    await page.waitForFunction(seconds=>Math.abs(document.querySelector('audio').duration-seconds)<.5,item.duration);
    assert.equal(metadata.json.title,item.title);
    assert.deepEqual(metadata.json.chapters,episode.chapters.map(c=>({title:c.name,startTime:c.from/1000})));
    assert.deepEqual(metadata.cues,episode.cues.map(({from,to,text})=>({from,to,text})));
    await page.evaluate(()=>{
      const el=document.querySelector('audio');el.remove();el.removeAttribute('src');el.load();
    });
  }
  assert.deepEqual([...new Set(service.editions)],['tide3','tide2','tide1']);
  const before=service.editions.slice();
  await page.goto(local(parsed.home));
  await page.locator('#podcast[open]').waitFor();
  const poster=page.locator('#podcast img');
  await poster.evaluate(el=>el.decode());
  assert(await page.locator('#podcast').evaluate(el=>el.clientWidth>=el.scrollWidth-1));
  assert.equal(await page.locator('#podcast textarea').inputValue(),feed);
  if(process.env.FM_SHOTS)await page.screenshot({path:join(process.env.FM_SHOTS,'podcast-'+width+'.png'),scale:'css'});
  for(const item of parsed.items){
    await page.goto(local(item.link));
    assert.equal(await page.locator('h1').textContent(),item.title);
    assert.equal(await page.locator('link[rel=alternate][type="application/rss+xml"]').getAttribute('href'),feed);
    assert.equal(await page.locator('meta[property="og:image"]').getAttribute('content'),parsed.image);
    assert.equal(await page.locator('audio').getAttribute('src'),null);
  }
  assert.deepEqual(before,service.editions);
  assert.deepEqual(errors,[]);assert.deepEqual(outbound,[]);
  console.log('Podcast reader',width,'RSS + OPML point to three stable episodes, 3 MP3s, 84 decoded captions, 12 chapters, no account or extras.');
}finally{await browser.close();srv.close();}
