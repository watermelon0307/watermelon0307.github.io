import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../../os/Home.dc.html',import.meta.url),'utf8');
// Test the launcher's actual methods and v1 layout shape without a renderer.
const simulate=(s,assert)=>{
 const part=(from,to)=>{
   const start=s.indexOf(from),end=s.indexOf(to,start+from.length);
   if(start<0||end<0)throw Error(from+'..'+to);
   return s.slice(start,end);
 };
 const actions=part('  gridTop(', '  CATS =')+part('  isF(id)','  tapApp(id)');
 const doc=Object.assign(new EventTarget(),{getElementById:()=>null,querySelectorAll:()=>[]});
 let opened=0;
 doc.addEventListener('wos:folder',()=>opened++);
 const Home=new Function("document",'return class Launcher{'+actions+'}')(doc);
 let saves=0,cases=0;
 for(const dock of [false,true])for(const count of [2,3,8,9,10,17,18,19,35,63,72,81])for(const action of ['detach','dissolve','empty']) {
   const apps=Array.from({length:count},(_,i)=>'item'+i), others=Array.from({length:18},(_,i)=>'app'+i);
   const all=apps.concat(others).sort().join(' ');
   const h=new Home();
   h.lastPos={};
   h.A=Object.fromEntries(apps.concat(others).map(id=>[id,{n:id}]));
   const L={pages:[others.slice(0,14),others.slice(14,15)],dock:others.slice(15)};
   (dock?L.dock:L.pages[0]).splice(1,0,'fd1');
   h.state={L,F:{fd1:{n:'原本',apps}},page:0,fseq:0,wl:[],lib:[],fo:null,edit:false};
   const same=(l=h.state.L,f=h.state.F)=>{
     const present=l.pages.flat().concat(l.dock).flatMap(id=>f[id]?.apps||[id]);
     assert(present.sort().join(' ')===all,'lost or duplicated app');
     assert(l.dock.length<=4,'dock capacity');
     assert(l.pages.every((page,p)=>page.length<=h.cap(p)),'page overflow');
   };
   Object.assign(h,{
     setState(patch,cb){Object.assign(this.state,patch);cb?.()},
     flash(){},saveLay(l,f){same(l,f);saves++;},
     wRows:()=>0,wTop:()=>0,trimW:(L,wl)=>({L,wl})
   });
   const beforeOpen=opened;
   h.openFolder('fd1');
   assert(opened===beforeOpen+1,'pause chat hint once on open');
   assert(h.state.foP===0&&h.state.fo==='fd1','open');
   h.fdPageTo(10000);
   const last=Math.ceil(count/9)-1;
   assert(h.state.foP===last,'page bound');
   h.setState({foN:'閱讀清單',foLook:{tone:'mist',opacity:61}});
   h.fdOrder('item0',count-1);
   assert(h.state.F.fd1.apps.at(-1)==='item0','move forward');
   h.fdOrder('item0',0);
   assert(h.state.foP===0&&h.state.F.fd1.apps[0]==='item0','move back');
   assert(h.fdLook({tone:'url(foo)',opacity:1234}).tone==='auto'&&h.fdLook({opacity:-2}).opacity===30,'untrusted appearance');
   h.closeFolder();h.openFolder('fd1');
   assert(opened===beforeOpen+2,'pause chat hint on reopen');
   assert(h.state.foN==='閱讀清單'&&h.state.foLook.opacity===61,'persist appearance');
   assert(h.canMerge('app0','fd1')===(count<72),'merge limit');
   assert(!h.canMerge('item1','fd1'),'no duplicate');
   const initial=JSON.stringify(h.state), commits=saves;
   const cut=h.fdDetach('item0');
   assert(commits===saves&&JSON.stringify(h.state)===initial,'detach modifies persistent state');
   assert(!h.fdDetach('absent'),'no unknown app');
   if(action==='detach') {
     const dest=h.targetAt(66,452,'item0',0,cut.L);
     const preview=h.preview(cut.L,'item0',dest);
     same(preview,cut.F);
     const snap={...h.state};
     h.setState({...cut,edit:true,fo:null,dr:{id:'item0',tg:dest}});
     h.g={mode:'drag',base:snap,drop:dest,id:'item0',pid:35};
     h.cancelHomePointer();
     assert(commits===saves&&h.state.F===snap.F&&h.state.L===snap.L&&h.state.fo==='fd1','cancelled detach');
     h.setState({...cut,edit:true,fo:null,dr:{id:'item0',tg:dest}});
     h.g={mode:'drag',base:snap,drop:{z:'dock',full:true},id:'item0',pid:36};
     h.csLiveUp=()=>{};
     h.hpu({type:'pointerup',pointerId:36});
     assert(commits===saves&&h.state.F===snap.F&&h.state.L===snap.L,'full dock rollback');
   } else if(action==='dissolve') {
     h.dissolveFolder('fd1');
     assert(!h.state.F.fd1,'dissolve');
   } else {
     for(const id of apps.slice(1))h.moveOut(id);
     assert(!h.state.fo&&!h.state.F.fd1,'auto dissolve');
   }
   same();cases++;
 }
 return {cases,saves};
};
console.log('✓ folder operations',simulate(source,assert));
