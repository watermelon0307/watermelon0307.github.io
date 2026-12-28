// Exercise the actual bootstrap script without opening a real network connection.
import {strict as assert} from 'node:assert'
import {readFileSync} from 'node:fs'
import vm from 'node:vm'
const shell = readFileSync(new URL('../../index.html',import.meta.url),'utf8')
const script = [...shell.matchAll(/<script>([\s\S]*?)<\/script>/g)].find(m=>m[1].includes('__ywLocalReady'))?.[1]
assert.ok(script)
const base = 'https://local.invalid/'
function site() {
  const distant=[],local=[],timers=new Map()
  const document = Object.assign(new EventTarget(),{baseURI:base+'index.html'})
  const window = Object.assign(new EventTarget(),{
    fetch(input,init){ distant.push([input,init]);return Promise.resolve(new Response()) }
  })
  let id=0
  vm.runInNewContext(script,{
    window,document,location:new URL(document.baseURI),URL,Request,Response,Promise,DOMException,
    setTimeout(fn,ms){timers.set(++id,{fn,ms});return id},
    clearTimeout(key){timers.delete(key)}
  })
  const release = () => {
    window.__yuwenLocal={ok:true}
    window.__ywLocalReady.dispatch=async(path,init)=>{
      local.push([path,init])
      return new Response('ok')
    }
    window.dispatchEvent(new Event('warmth:startup-ready'))
  }
  return {window,document,release,local,distant,fetch:window.fetch,timers}
}
for(const reason of ['timeout','warmth:startup-failed','warmth:startup-blocked','yw:owner-leaving']){
  const {window,document,fetch,release,distant,local,timers}=site()
  const pending=[
    fetch('/api/user',{method:'PUT',body:'fixture'}),
    fetch(base+'uploads/local.jpg'),
    fetch(new URL('./api/characters',base)),
    fetch(new Request(base+'api/user',{method:'PUT',body:'queued'})),
    fetch('./uploads/local.jpg')
  ]
  assert.equal(distant.length,0)
  assert.equal(timers.size,1)
  if(reason==='timeout'){
    const timer=[...timers.values()][0]
    assert.equal(timer.ms,90000)
    timer.fn()
  }else (reason.startsWith('yw:')?document:window).dispatchEvent(new Event(reason))
  for(const r of await Promise.all(pending)){
    assert.equal(r.status,503)
    assert.equal(r.headers.get('cache-control'),'no-store')
  }
  assert.equal(timers.size,0)
  assert.equal((await fetch('/api/user')).status,503)
  release()
  await Promise.resolve()
  assert.equal(distant.length,0)
  assert.equal(local.length,0)
  // A very slow but healthy boot may accept a new request. None is replayed.
  assert.equal((await fetch('/api/user')).status,reason==='timeout'?200:503)
  console.log('PASS',reason,'no forwarding or automatic replay')
}
{
  const {fetch,release,distant,local,timers}=site()
  const abort=new AbortController()
  const cancelled=fetch('/api/user',{method:'PUT',body:'ignore',signal:abort.signal})
  abort.abort()
  await assert.rejects(cancelled,{name:'AbortError'})
  const stop=new AbortController()
  const late=fetch('/api/user',{method:'PUT',body:'ignore',signal:stop.signal})
  const queue=Array.from({length:32},(_,n)=>fetch('api/characters?test='+n+'#discard'))
  const req=fetch(new Request(base+'api/user',{method:'PUT',body:'once'}),{headers:{'X-Test':'ok'}})
  const media=fetch(new URL('/uploads/image.png#preview',base))
  await fetch('https://other.invalid/api/user')
  await fetch('/api-public/file')
  await fetch('/assets/index.app.js')
  assert.equal(distant.length,3)
  assert.equal(local.length,0)
  release()
  stop.abort()
  await assert.rejects(late,{name:'AbortError'})
  await Promise.all([...queue,req,media])
  assert.equal(local.length,34)
  assert.equal(distant.length,3)
  assert.equal(timers.size,0)
  assert.deepEqual(local.slice(0,32).map(row=>row[0]),queue.map((_,i)=>'/api/characters?test='+i))
  const [path,init]=local[32]
  assert.equal(path,'/api/user')
  assert.equal(init.method,'PUT')
  assert.equal(init.headers.get('X-Test'),'ok')
  assert.equal(await init.text(),'once')
  assert.equal(local[33][0],'/uploads/image.png')
  console.log('PASS one deadline, independent abort, original requests, route and origin isolation')
}
