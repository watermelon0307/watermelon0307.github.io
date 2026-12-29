// Same-task owner checks must still notice a write before any storage
// notification arrives. Count JSON decoding only, never record credentials.
import assert from 'node:assert/strict'
import {localBrowser} from './browser-fixture.mjs'

const {page,browser,base,srv}=await localBrowser()
const errors=[],rotations=[]
page.on('pageerror',e=>errors.push(e.name))
try {
  await page.route(base+'/owner-view',r=>r.fulfill({contentType:'text/html',
    body:'<!doctype html><title>Account reads</title>'}))
  await page.route(base+'/rest/v1/rpc/warmth_idn_read_probe',async r=>{
    const auth=await r.request().headerValue('authorization')
    rotations.push(auth==='Bearer fixture-new')
    await r.fulfill({json:{}})
  })
  await page.goto(base+'/owner-view')
  await page.evaluate(()=>{
    window.YOWEN_AUTH_CONFIG={supabaseUrl:location.origin}
    const P=Storage.prototype,read=P.getItem,write=P.setItem
    const auth='yowen_supabase_auth_v1',mirror='yowen_session'
    const user=(id,label)=>JSON.stringify({currentSession:{
      user:{id,metadata:{profile:'x'.repeat(2048)}},access_token:label
    }})
    const profile=id=>JSON.stringify({id,nick:'Tester'})
    const keys=[auth,mirror]
    const put=(k,v)=>write.call(localStorage,k,v)
    put(auth,user('owner-one','fixture-old'))
    put(mirror,profile('owner-one'))
    const reads=[0,0],decoded=[0,0]
    P.getItem=function(k){
      const i=keys.indexOf(k)
      if(i!==-1&&this===localStorage)reads[i]++
      return read.call(this,k)
    }
    const parse=JSON.parse
    JSON.parse=function(text,...args){
      if(typeof text==='string'){
        if(text.startsWith('{"currentSession":'))decoded[0]++
        if(text.startsWith('{"id":"owner-'))decoded[1]++
      }
      return parse.call(this,text,...args)
    }
    window.fixture={auth,mirror,user,profile,put,reads,decoded}
  })
  await page.addScriptTag({url:base+'/yw-idn.js'})
  const actual=await page.evaluate(async()=>{
    const {auth,mirror,user,profile,put,reads,decoded}=fixture
    const current=()=>YWIdn.isCurrent()
    const name=()=>localStorage.getItem(mirror)
    const tests=[]
    await Promise.resolve()
    reads.fill(0);decoded.fill(0)
    for(let i=0;i<300;i++) {
      if(!current()||name()!==profile('owner-one'))throw Error('owner changed during read')
    }
    const batch={reads:reads.slice(),decoded:decoded.slice()}
    await Promise.resolve()
    tests.push(current(),name()===profile('owner-one'))
    const afterYield=decoded.slice()
    // The unwrapped setter acts like another same-origin document. Identical
    // lengths must not hide a different account, nickname or access token.
    put(auth,user('owner-two','fixture-old'))
    tests.push(!current())
    put(mirror,profile('owner-two'))
    tests.push(name()===null)
    put(auth,user('owner-one','fixture-old'))
    tests.push(current(),name()===null)
    put(auth,user('owner-one','fixture-new'))
    const pending=YWIdn.rpc('read_probe',{})
    await pending
    put(auth,JSON.stringify({user:{id:'owner-two'}}))
    tests.push(!current())
    put(auth,'{')
    tests.push(!current(),!YWIdn.online())
    put(mirror,profile('owner-one'))
    tests.push(current())
    put(mirror,'not json')
    tests.push(!current(),name()===null)
    localStorage.removeItem(auth)
    localStorage.removeItem(mirror)
    tests.push(!current(),name()===null)
    put(mirror,profile('owner-one'))
    decoded.fill(0);reads.fill(0)
    for(let i=0;i<300;i++)if(!current())throw Error('missing mirror owner')
    return {batch,afterYield,tests,mirrorBatch:{reads,decoded}}
  })
  assert.ok(actual.tests.length>=14&&actual.tests.every(Boolean),JSON.stringify(actual.tests))
  assert.deepEqual(rotations,[true])
  assert.deepEqual(errors,[])
  console.log(JSON.stringify({checks:300,...actual.batch,mirror:actual.mirrorBatch}))
  assert.deepEqual(actual.batch,{reads:[300,300],decoded:[1,1]})
  assert.deepEqual(actual.afterYield,[2,2])
  assert.deepEqual(actual.mirrorBatch,{reads:[300,300],decoded:[0,1]})
} finally {await browser.close();srv.close()}
