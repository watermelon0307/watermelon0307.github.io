// Exercise ownership of a request, independent of any provider or real timer.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import test from 'node:test'
import vm from 'node:vm'

const html=readFileSync(new URL('../../index.html',import.meta.url),'utf8')
const [,roster,source]=html.match(/<script data-yw-roster="([^"]+)">([\s\S]*?)<\/script>/)
function setup(){
  const requests=new Map(), timers=new Map()
  const document=Object.assign(new EventTarget(),{
    currentScript:{dataset:{ywRoster:roster}},createElement:()=>({}),head:{appendChild(){}}
  })
  const fetch=(path,init)=>{
    requests.set(path,init.signal)
    return Promise.resolve(new Response())
  }
  const window=Object.assign(new EventTarget(),{fetch,AbortController})
  vm.runInNewContext(source,{
    window,document,location:{protocol:'https:'},AbortController,fetch,
    setTimeout(fn,ms) {timers.set(fn,ms);return fn},
    clearTimeout(id) {timers.delete(id)}
  })
  assert.equal(requests.size,2)
  return {window,document,requests,timers}
}

test('a deferred module can claim work before the document timer starts',()=>{
  const {window,document,requests,timers}=setup()
  assert.equal(timers.size,0)
  const engine=window.__ywTakeBoot('./yw-sqlite.wasm')
  assert.equal(engine.ctrl.signal,requests.get('./yw-sqlite.wasm'))
  assert.equal(window.__ywTakeBoot('./yw-sqlite.wasm'),undefined)
  assert.equal(window.__ywTakeBoot(roster).ctrl.signal,requests.get(roster))
  document.dispatchEvent(new Event('DOMContentLoaded'))
  assert.equal(timers.size,0)
  assert.equal(window.__ywTakeBoot,undefined)
  assert.ok([...requests.values()].every(signal=>!signal.aborted))
})

test('the watchdog cancels only unclaimed requests after DOMContentLoaded',()=>{
  const {window,document,requests,timers}=setup()
  document.dispatchEvent(new Event('DOMContentLoaded'))
  assert.deepEqual([...timers.values()],[30000])
  const owned=window.__ywTakeBoot(roster)
  for(const fn of timers.keys()) fn()
  assert.equal(owned.ctrl.signal.aborted,false)
  assert.ok(requests.get('./yw-sqlite.wasm').aborted)
  assert.equal(window.__ywTakeBoot,undefined)
})

for(const name of ['pagehide','warmth:startup-ready','warmth:startup-failed','warmth:startup-blocked']){
  test(name+' releases abandoned requests and does not leave a timer',()=>{
    const {window,document,requests,timers}=setup()
    window.dispatchEvent(Object.assign(new Event('pagehide'),{persisted:true}))
    assert.ok([...requests.values()].every(signal=>!signal.aborted))
    window.dispatchEvent(new Event(name))
    document.dispatchEvent(new Event('DOMContentLoaded'))
    assert.ok([...requests.values()].every(signal=>signal.aborted))
    assert.equal(window.__ywTakeBoot,undefined)
    assert.equal(timers.size,0)
  })
}
