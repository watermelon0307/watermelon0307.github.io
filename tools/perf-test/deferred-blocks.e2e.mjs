// Compare eager and on-demand compilation, including the nested blocks
// in each shipped opt-in. No user data or app scripts are loaded.
import {readFileSync,readdirSync} from 'node:fs'
import assert from 'node:assert/strict'
import {localBrowser} from '../check/browser-fixture.mjs'

const read=f=>readFileSync(new URL('../../os/'+f,import.meta.url),'utf8')
const runtime=read('lib/dc-runtime.js')
const marker='Vn(),Kn().then(Xn)'
assert.ok(runtime.includes(marker))
const js=runtime.slice(0,runtime.indexOf(marker))
  .replace('function pn(e,n){','function pn(e,n){tracked.n++;')+`
let tracked
window.inspectBlocks = (html, lazy) => {
  const calls=tracked={n:0}
  const opt = {draft:false,omelette:false,helmet:()=>()=>null,pseudoClass:()=>''}
  const doc = new DOMParser().parseFromString(html, 'text/html')
  const src=Fe(doc).template
  const old=Element.prototype.setAttribute
  let writes=0, render
  Element.prototype.setAttribute=function(name,value){
    if(name==='data-dc-tpl')writes++
    return old.call(this,name,value)
  }
  try { render=Zt(lazy?src:src.replace('data-dc-defer','data-dc-eager'),opt) }
  finally { Element.prototype.setAttribute=old }
  const host = document.createElement('div')
  const root=ReactDOM.createRoot(host)
  return {
    compiled:()=>calls.n,
    writes,
    annotated:render.__annotated.replace('data-dc-eager','data-dc-defer'),
    paint(values) {
      tracked=calls
      ReactDOM.flushSync(()=>root.render(React.createElement(React.Fragment,null,...render(values,{}))))
      return host.innerHTML
    },
    dispose:()=>root.unmount()
  }
}
})();`
const {browser,page,srv}=await localBrowser()
try {
  await page.addScriptTag({content:read('lib/react.production.min.js')})
  await page.addScriptTag({content:read('lib/react-dom.production.min.js')})
  await page.addScriptTag({content:js})
  // Force all branches open, collapse them, and open them again. This is
  // a markup-only fixture. It does not run page scripts or read user data.
  await page.evaluate(()=>{
    const script=document.createElement('script')
    script.type='application/json'
    script.setAttribute('data-dc-static','')
    document.head.appendChild(script)
  })
  const optIn=readdirSync(new URL('../../os/',import.meta.url))
    .filter(file=>file.endsWith('.dc.html') && read(file).includes(' data-dc-defer'))
  for(const file of ['Home','Main','Settings','FirstChat']) assert.ok(optIn.includes(file+'.dc.html'))
  for(const name of optIn) {
    const stats=await page.evaluate(html=>{
      const doc=new DOMParser().parseFromString(html,'text/html')
      // An inert script has no element children in the live document.
      // Expand it in an isolated template to force *all* nested cases,
      // then put the test markup back through the production parser.
      const sourceBlock=doc.querySelector('x-dc > script[type="text/x-dc-template"]')
      const fixture=doc.createElement('template')
      if(sourceBlock)fixture.innerHTML=sourceBlock.textContent
      const target=sourceBlock?fixture.content:doc
      for(const node of target.querySelectorAll('sc-if'))node.setAttribute('value','{{testOpen}}')
      for(const node of target.querySelectorAll('sc-for'))node.setAttribute('list','{{testRows}}')
      if(sourceBlock)sourceBlock.textContent=fixture.innerHTML
      const source=doc.documentElement.outerHTML
      const comps=[inspectBlocks(source,false),inspectBlocks(source,true)]
      const [a,b]=comps
      if(a.annotated!==b.annotated)throw Error('template differs')
      const before=a.compiled(), after=b.compiled()
      let opened, total
      for(const testOpen of [false,true,false,true]){
        const cfg={testOpen,testRows:testOpen?[{xid:'01'}]:[]}
        const [ea,la]=comps.map(r=>r.paint(cfg).replace('data-dc-eager','data-dc-defer'))
        if(ea!==la)throw Error('branch output differs')
        if(testOpen){
          opened=b.compiled()
          if(total && total!==opened)throw Error('recompiled a branch')
          total=opened
        }
      }
      comps.forEach(r=>r.dispose())
      return {before,after,opened,numbered:a.writes,assigned:b.writes,head:target.querySelectorAll("helmet,helmet *,sc-helmet,sc-helmet *").length}
    },read(name))
    console.log(name,stats)
    assert.equal(stats.opened,stats.before,name)
    assert.ok(stats.after<stats.before,name)
    assert.ok(stats.numbered>=stats.before,name)
    assert.equal(stats.assigned,stats.head,name+' eagerly numbered the inert tree')
  }
  const sample=`<x-dc><div data-dc-defer><p>{{label}}</p>
    <sc-if value="{{open}}"><sc-for list="{{items}}" as="it">
      <div><span>{{it.name}}</span><sc-if value="{{it.info}}"><b>{{label}} · {{it.info}}</b></sc-if></div>
    </sc-for></sc-if>
    <sc-if value="{{second}}"><div>Second</div></sc-if></div></x-dc>`
  const result=await page.evaluate(({sample,home})=>{
    const summary={}
    function pair(html) {
      const a=inspectBlocks(html,false), b=inspectBlocks(html,true)
      if (a.annotated!==b.annotated)throw Error('template changed')
      return [a,b]
    }
    // Open siblings in reverse order, with nested inert template content
    // and namespaces. Missing blocks must never shift a later element ID.
    const check=(html,fast)=>{
      const [early,late]=pair(html)
      if((late.writes===0)!==fast)throw Error('unsafe identifier shortcut')
      for(const [a,b] of [[false,false],[false,true],[true,true],[false,true],[true,false],[true,true]]){
        const state={a,b,rows:b?[{title:'展覽'},{title:'未讀'}]:[]}
        const ref=early.paint(state).replace('data-dc-eager','data-dc-defer')
        if(late.paint(state)!==ref)throw Error('IDs changed as a hidden branch opened')
      }
      early.dispose();late.dispose()
    }
    const order='<x-dc><div data-dc-defer><b>0</b><!-- inert -->'+
      '<sc-if value="{{a}}"><svg><g><path d="M0 0"/></g></svg>'+
      '<template><i>inert</i></template><u>A</u></sc-if>'+
      '<sc-if value="{{b}}"><sc-for list="{{rows}}" as="row"><p>{{row.title}}</p></sc-for>'+
      '<sc-if value="{{a}}"><b>AB</b></sc-if><span>B</span></sc-if>'+
      '<footer>done</footer></div></x-dc>'
    check(order,true)
    check(order.replace('<b>0','<b data-dc-tpl="fake">0'),false)
    check(order.replace('<b>0','<sc-helmet><title>fixture</title></sc-helmet><b>0'),false)
    const h=pair(home)
    summary.home=h.map(r=>r.compiled())
    h.forEach(r=>r.dispose())
    const use=pair(sample)
    const count=()=>use[1].compiled()
    summary.before=count()
    const counts=[]
    for(const state of [
      {label:'原本'},
      {open:true,items:[]},
      {open:true,items:[{name:'一'}]},
      {open:true,label:'新值',items:[{name:'一',info:'內容'},{name:'二'}]},
      {open:true,label:'現在',items:[{name:'二',info:'🌿'}],second:true},
      {open:false,second:false},
      {open:true,label:'後來',items:[{name:'另一筆',info:'<b>不解譯</b>'}]}
    ]){
      const [plain,later]=use.map(r=>r.paint(state).replace('data-dc-eager','data-dc-defer'))
      if(plain!==later)throw Error('rendered content diverged')
      summary.last=later
      counts.push(count())
    }
    summary.counts=counts
    summary.total=use[0].compiled()
    use.forEach(r=>r.dispose())
    const styles=pair(sample.replace('<b>', '<b style-hover="color:red">'))
    summary.styles=styles.map(r=>r.compiled())
    styles.forEach(r=>r.dispose())
    return summary
  },{sample,home:read('Home.dc.html')})
  const {counts,home,styles}=result
  assert.match(result.last,/後來<\/span> · <span class="sc-interp">&lt;b&gt;不解譯&lt;\/b&gt;/)
  assert.ok(counts[0]===result.before&&counts[0]===counts[1])
  assert.ok(counts[2]>counts[1]&&counts[3]>counts[2]&&counts[4]>counts[3])
  assert.deepEqual(counts.slice(-3),Array(3).fill(result.total))
  assert.equal(styles[0],styles[1])
  console.log('Initial element factories, eager/deferred',home, 'nested render counts',counts)
  assert.ok(home[0]>0&&home[1]<home[0]*.7)
}finally{await browser.close();srv.close()}
