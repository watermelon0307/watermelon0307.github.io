// Exercise the public how-to on a private loopback server. Optionally
// create a single offline HTML file and a mobile size, tagged PDF.
import {localBrowser} from './browser-fixture.mjs';
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {join} from 'node:path';
// Newest first to preserve the old flag precedence when more than one
// guide is enabled. Each guide has one name, switch and output edition.
const guides=[
  ['GROUP_REPLY','group-reply','v1711'],
  ['ROOM_BOND','room-role-name','v1746'],
  ['ROOM_PACE','room-pace','v1746'],
  ['ROOM_AT','room-at','v1746'],
  ['PHONE_NOTE','phone-note','v1710'],
  ['PHONE_HOURS','phone-hours','v1709'],
  ['SAME_GUEST','same-guest','v1707'],
  ['VOTE_TIME','vote-time','v1704'],
  ['STATION_BOOK','station-book','v1700'],
  ['ROLE_PAIR','role-pair','v1699'],
  ['PHONE_FIND','phone-find','v1697'],
  ['KEEP_NAMES','keep-names','v1696'],
  ['COMPARE_DAYS','compare-days','v1694'],
  ['ROOM_NAMES','room-names','v1693'],
  ['FLOW_REVIEW','flow-review','v1691'],
  ['ROOM_COMPARE','room-compare','v1690'],
  ['ROOM_BRIEF','room-brief','v1689'],
  ['CLOUD_BOARDS','cloud-boards','v1688',790],
  ['LAYOUT_MERGE','layout-merge','v1687'],
  ['CITY_PARTY','city-party','v1685'],
  ['STATION_GARDEN','station-garden','v1674'],
  ['TURN_SPEED','turn-speed','v1673'],
  ['STATION_MEET','station-meet','v1672'],
  ['FLOW_TIMING','flow-timing','v1670'],
  ['SAVED_MEMORY','saved-memory','v1667'],
  ['SAVED_TEXT','saved-text','v1665'],
  ['MOOD_LOG','mood-log','v1663'],
  ['TWO_CLOCKS','two-clocks','v1662'],
  ['TIME_CHECK','time-check','v1661'],
  ['FREE_TIME','free-time','v1660'],
  ['SOUL_REVIEW','soul-review','v1658'],
  ['MEMORY_REVIEW','memory-review','v1657'],
  ['SAVED_BOOK','saved-book','v1684'],
  ['ASK_TWO','ask-two','v1682'],
  ['SHARED_TIME','shared-time','v1681'],
  ['TRY_GROUP','try-group','v1680'],
  ['CALENDAR_CHECK','calendar-check','v1678'],
  ['CALENDAR_MONTH','calendar-month','v1677'],
  ['CALENDAR_SERIES','calendar-series','v1669'],
  ['CALENDAR_IMPORT','calendar-import','v1656'],
  ['CALENDAR_FIND','calendar-find','v1654'],
  ['KITCHEN','kitchen','v1653'],
  ['TASK_FIND','task-find','v1652'],
  ['RESTORE_ITEMS','restore-items','v1651'],
  ['LINK_FIND','link-find','v1650'],
  ['ROOM_FIND','room-find','v1649'],
  ['FIND','find','v1648'],
  ['LOOK_EDIT','look-edit','v1647'],
  ['WARDROBE','wardrobe','v1646'],
  ['DREAM_SHARING','dream-sharing','v1645'],
  ['IMPACT','activity-check','v1644'],
  ['ONEDAY','oneday','v1643'],
  ['WEEKLY','weekly','v1642'],
  ['RELATIONS','relations','v1641'],
  ['TOPICS','topics','v1640'],
  ['CORRECTION','correction','v1638'],
  ['HISTORY','history','v1637'],
  ['JOIN','join','v1636'],
  ['PLANS','plans','v1635'],
  ['PRACTICE','practice','v1634'],
  ['NOTE_TASK','notetasks','v1633'],
  ['READING','reading','v1632'],
  ['MEMO','memo','v1631'],
  ['AGENDA','agenda','v1630'],
  ['CALENDAR','calendar','v1629'],
  ['TASKS','tasks','v1628'],
  ['EVENTS','events','v1627'],
  ['DIALOGUE','dialogue','v1626'],
  ['OUTINGS','outings','v1626'],
  ['CLUB','club','v1624'],
];
const [flag,name,edition,photoHeight=844]=guides.find(([flag])=>process.env[flag+'_GUIDE']==='1')||guides.at(-1);
const slug='warmth-'+name;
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
      assert(await el.evaluate(async (step,height)=>{
        const img=step.querySelector('img');
        await img.decode();
        return img.alt.trim() && img.naturalWidth===390 && img.naturalHeight===height &&
          img.clientWidth>=260 && document.documentElement.scrollWidth<=innerWidth;
      },photoHeight));
    }
    console.log('✓',width,'six steps and complete images');
  }
  assert.deepEqual(errors,[]);
  const dest=process.env[flag+'_GUIDE_DIR'];
  if(dest && process.env.CHECK_WEBKIT!=='1'){
    const root=new URL('../../docs/',import.meta.url);
    let html=await readFile(new URL(slug+'.html',root),'utf8');
    const images=[...html.matchAll(/src="(warmth-[a-z]+(?:-[a-z]+)*\/[a-z]+(?:-[a-z]+)*\.png)"/g)];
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
