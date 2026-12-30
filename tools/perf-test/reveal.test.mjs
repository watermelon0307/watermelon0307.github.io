// Test display timing independently of model or transcript storage.
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {runInNewContext} from 'node:vm'
import {readFileSync} from 'node:fs'
const code=readFileSync(new URL('../../os/chat-reveal.js',import.meta.url),'utf8')
function setup({segment=true}={}){
  let time=0,seq=0,visible,still=false,instances=0
  const rafs=new Map(),timers=new Map()
  const document=Object.assign(new EventTarget(),{hidden:false,documentElement:{classList:{contains:()=>false}}})
  const intl=segment?{Segmenter:class extends Intl.Segmenter{constructor(...args){super(...args);instances++}}}:{}
  const window=Object.assign(new EventTarget(),{
    Intl:intl,WarmthMotion:{still:()=>still,ms:n=>still?0:n},
    WOS:{onVisibility:fn=>{visible=fn;fn(true)}},
    requestAnimationFrame:fn=>{rafs.set(++seq,fn);return seq},
    cancelAnimationFrame:id=>rafs.delete(id)
  })
  runInNewContext(code,{
    window,document,Intl:intl,performance:{now:()=>time},
    requestAnimationFrame:window.requestAnimationFrame,cancelAnimationFrame:window.cancelAnimationFrame,
    matchMedia:()=>({matches:false}),localStorage:{getItem:()=>null},
    setTimeout(fn,ms){timers.set(++seq,{fn,when:time+ms});return seq},
    clearTimeout(id){timers.delete(id)}
  })
  return {api:window.YWReveal,get pending(){return rafs.size+timers.size},get instances(){return instances},
    cover(active){visible?.(active);document.dispatchEvent(new Event(active?'wos:uncovered':'wos:covered'))},
    hide(){document.hidden=true;document.dispatchEvent(new Event('visibilitychange'))},
    calm(){still=true;window.dispatchEvent(new Event('wos:motion'))},
    pass(ms,render=true){
      time+=ms
      if(render)for(const [id,cb] of [...rafs])if(rafs.delete(id))cb(time)
      for(const [id,entry] of [...timers])if(entry.when<=time && timers.delete(id))entry.fn()
    }
  }
}

test('cover, background, motion change or manual stop always finish once',()=>{
  for(const action of ['cover','hide','calm','stop']){
    const s=setup(),pieces=[]
    let done=0
    const stop=s.api.run('漫步走過長長的橋。'.repeat(45),part=>pieces.push(part),()=>done++)
    assert.ok(pieces.length)
    if(action==='stop')stop()
    else s[action](false)
    assert.equal(done,1,action)
    assert.equal(s.pending,0)
    const count=pieces.length
    s.pass(3000);stop()
    assert.equal(done,1)
    assert.equal(count,pieces.length)
    if(action!=='stop')assert.equal(s.api.ok('另一條訊息'),false)
    if(action==='cover'){s.cover(true);assert.ok(s.api.ok('回到原來的畫面'))}
  }
})
test('frames advance monotonically, omit missed work and respect joined emoji',()=>{
  for(const hz of [60,90,120]){
    const s=setup(),pieces=[]
    let ended=0
    const text='今天👩🏽‍💻看🇹🇼的Café下雨。'.repeat(44)
    const edges=new Set(Array.from(new Intl.Segmenter('zh').segment(text),item=>item.index))
    const stop=s.api.run(text,p=>pieces.push(p),()=>ended++)
    for(let i=0;i<hz/2;i++)s.pass(1000/hz)
    const before=pieces.length
    s.pass(510)
    assert.equal(pieces.length,before+1,'one frame catches up')
    for(let i=0;i<hz;i++)s.pass(1000/hz)
    assert.equal(ended,1)
    assert.ok(pieces.length>25 && pieces.length<=64)
    assert.ok(pieces.every((p,i)=>text.startsWith(p)&&edges.has(p.length)&&(!i||p.length>pieces[i-1].length)))
    assert.equal(s.pending,0)
    stop()
    assert.equal(ended,1)
  }
})
test('a suspended frame clock, missing grapheme support or interruption during paint cannot leave a stale callback',()=>{
  let done=0
  const s=setup()
  s.api.run('畫面停住時仍然要完成',()=>{},()=>done++)
  s.pass(4000,false)
  assert.equal(done,1)
  assert.equal(s.pending,0)
  s.api.run('在第一個字立刻收回',()=>s.api.finishAll(),()=>done++)
  assert.equal(s.pending,0)
  assert.equal(done,2)
  s.api.run('已卸載的文字節點',()=>{throw Error('unmounted')},()=>done++)
  assert.equal(s.pending,0)
  assert.equal(done,3)
  const fallback=setup({segment:false})
  let partial=0
  fallback.api.run('👩🏽‍💻🇹🇼',()=>partial++,()=>done++)
  assert.equal(done,4)
  assert.equal(partial,0)
})
test('ordinary CJK needs no segmentation and mixed text shares one segmenter',()=>{
  const s=setup(),plain='歡迎來到餘溫。今天想去哪裡？'.repeat(108)
  let updates=0
  const start=performance.now()
  for(let n=0;n<200;n++)s.api.run(plain,()=>updates++,()=>{})()
  console.log('200 starts and interrupts',Math.round(performance.now()-start),'ms','segmenters',s.instances)
  assert.equal(s.instances,0)
  for(let n=0;n<12;n++)s.api.run(plain+' 🏞️',()=>{},()=>{})()
  assert.equal(s.instances,1)
  assert.equal(updates,200)
  assert.equal(s.pending,0)
})
