// Check node numbering, text-only keys and compiled output against a
// straightforward DOM traversal. TEMPLATE_BASE optionally times a second
// checkout, on the same page, in alternating order. No app data is loaded.
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {join} from 'node:path';
import {localBrowser} from '../check/browser-fixture.mjs';
const read=path=>readFileSync(path,'utf8');
function instrument(root,key) {
  const runtime=read(join(root,'os/lib/dc-runtime.js'));
  const marker='Vn(),Kn().then(Xn)';
  assert(runtime.includes(marker));
  return runtime.slice(0,runtime.indexOf(marker))+`
    window.${key}={
      parse:html=>Fe(new DOMParser().parseFromString(html,'text/html')).template,
      annotate:src=>wDcAnnot(src,{draft:false}),
      normalize:at,key:rn,
      compile:(src,helmet=()=>()=>null)=>Zt(src,{draft:false,omelette:false,helmet,pseudoClass:()=>''})
    };
  })();`;
}
const base=process.env.TEMPLATE_BASE;
const {browser,page,srv}=await localBrowser();
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
try {
  const add=content=>page.addScriptTag({content});
  await add(read('os/lib/react.production.min.js'));
  await add(read('os/lib/react-dom.production.min.js'));
  if(base)await add(instrument(base,'before'));
  await add(instrument('.','current'));
  // The fast scan must not treat markup inside quoted values, raw-text
  // nodes, comments, or ordinary attribute values as attributes.
  await page.evaluate(()=>{
    const cases=[
      ['<svg viewBox="0 0 2 2"><path strokeWidth = "1"/></svg>',
       '<svg sc-camel-view-box="0 0 2 2"><path sc-camel-stroke-width = "1"/></svg>'],
      ['<TABLE><tBody><TR><th>A</th><td>字</td></TR></tBody></TABLE>',
       '<sc-raw-table><sc-raw-tbody><sc-raw-tr><sc-raw-th>A</sc-raw-th><sc-raw-td>字</sc-raw-td></sc-raw-tr></sc-raw-tbody></sc-raw-table>'],
      ['<Select ariaLabel="選擇"><option>one</option></Select>',
       '<sc-raw-select sc-camel-aria-label="選擇"><option>one</option></sc-raw-select>'],
      ['<helMet><title>X</title></helMet><x-import name="A"/>',
       '<sc-helmet><title>X</title></sc-helmet><x-import name="A"></x-import>']
    ];
    for(const value of ['<i title=" keyOne=字" data-tag=ok> aB=1</i>',
      "<q title=' ariaLabel=中文'>文字</q>",'<textarea>note aB=2</textarea>',
      '<!-- <i aB="x"> -->','<script>const aB=1</script>','<tableau>字</tableau>']){
      cases.push([value,value]);
    }
    for(const [src,want] of cases){
      if(current.normalize(src)!==want || (window.before && before.normalize(src)!==want))
        throw Error('normalization changed for '+src);
    }
  });
  const files=readdirSync('os').filter(f=>f.endsWith('.dc.html'));
  const totals={count:0,numbered:0,keys:0};
  for(const path of [...files,'sample']){
    const html=path==='sample'?`<x-dc>
      <!-- skip comment --><div data-dc-defer> 訊息 <b title="目錄">台北🌉</b>
      <br><template><p>nested &amp; inert</p></template>
      <span>  </span><i title="例">{{value}}</i>
      <svg><g><text y="12">線索</text></g></svg>
      <sc-if value="{{open}}"><strong>在這裡</strong></sc-if><span> 結束 </span>
      </div></x-dc>`:read(join('os',path));
    // A few legacy .dc.html paths are plain redirect documents.
    if (!/<x-dc[\s>]/i.test(html))continue;
    // Compare the previous opt-in state without comparing unrelated page edits.
    const defer=base && path!=='sample' && html.includes(' data-dc-defer') &&
      !read(join(base,'os',path)).includes(' data-dc-defer');
    const result=await page.evaluate(({html,path,defer})=>{
      const src=current.parse(html);
      const oldSrc=defer?src.replace(/ data-dc-defer(?:="")?/,""):src;
      const t=document.createElement('template');
      const normalized=current.normalize(src);
      if(window.before && before.normalize(src)!==normalized)throw Error(path+' source changed');
      t.innerHTML=normalized;
      let numbered=0,keys=0;
      function oldKey(el){
        const detached=el.cloneNode(true);
        for(const child of detached.querySelectorAll('*'))
          for(const attr of [...child.attributes])child.removeAttribute(attr.name);
        const s=detached.innerHTML;
        let hash=5381;
        for(let i=0;i<s.length;i++)hash=((hash<<5)+hash+s.charCodeAt(i))|0;
        return s.length+'.'+(hash>>>0).toString(36);
      }
      function visit(node){
        if (node.nodeType===1) {
          node.setAttribute('data-dc-tpl',String(numbered++));
          if(node.firstChild && (!node.firstElementChild || node.localName==='span')){
            if(current.key(node)!==oldKey(node)) throw Error(path+' key '+node.localName);
            keys++;
          }
        }
        node.childNodes.forEach(visit);
      }
      visit(t.content);
      if(t.innerHTML!==current.annotate(src)) throw Error(path+' annotation');
      const dynamic=current.compile(src);
      const field=fn=>Object.getOwnPropertyDescriptor(fn,'__annotated');
      const expected=field(dynamic).value;
      if(!expected) throw Error(path+' unmarked page must support eager sync');
      const marker=document.createElement('script');
      marker.type='application/json';
      marker.setAttribute('data-dc-static','');
      document.head.appendChild(marker);
      try {
        const heads=[];
        const render=current.compile(src,element=>{
          heads.push(element);
          return ()=>null;
        });
        if(heads.some(el=>el.parentNode?.nodeType===Node.DOCUMENT_FRAGMENT_NODE))
          throw Error(path+' header still retains the entire template');
        if(!field(render).get)throw Error(path+' eagerly retained debug markup');
        if(render.__annotated!==expected || field(render).value!==expected)
          throw Error(path+' lazy annotation differs or was not cached');
        if(window.before){
          const output=before.compile(oldSrc).__annotated;
          const compare=oldSrc===src?expected:expected.replace(' data-dc-defer=""','');
          if(output!==compare)throw Error(path+' output mismatch');
        }
        if(!window.before || !['Home.dc.html','Main.dc.html','FirstChat.dc.html','Settings.dc.html'].includes(path))
          return {numbered,keys};
        const data={before:[],current:[]};
        const repeats=path==='FirstChat.dc.html'?10:2;
        for(let i=0;i<15;i++) {
          for(const name of i%2?['before','current']:['current','before']){
            const version=window[name];
            const start=performance.now();
            for(let j=0;j<repeats;j++)version.compile(version===current?src:oldSrc);
            if(i)data[name].push((performance.now()-start)/repeats);
          }
        }
        const pct=(v,p)=>+v.slice().sort((a,b)=>a-b)[Math.ceil(v.length*p)-1].toFixed(2);
        const summary=Object.fromEntries(Object.entries(data).map(([k,v])=>[k,[pct(v,.5),pct(v,.75),pct(v,.95)]]));
        return {numbered,keys,summary};
      } finally {marker.remove();}
    },{html,path,defer});
    if (result.summary) console.log(path,'compile ms p50/p75/p95',JSON.stringify(result.summary));
    totals.count++;
    totals.numbered+=result.numbered;
    totals.keys+=result.keys;
  }
  assert.deepEqual(errors,[]);
  assert(totals.numbered>1000 && totals.keys>500);
  console.log('PASS templates',JSON.stringify(totals));
} finally { await browser.close();srv.close(); }
