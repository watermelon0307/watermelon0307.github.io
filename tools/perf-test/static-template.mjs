// Check each opt-in with the production template normalizer and this browser's
// parser. No app scripts or user data are run to compare the two templates.
import { readFileSync,readdirSync } from 'node:fs'
import {templateApps as pinned} from '../check/offline-entry-set.mjs'
import { chromium, webkit } from 'playwright'
import assert from 'node:assert/strict'
const files = readdirSync('os').filter(f=>f.endsWith('.dc.html') &&
  /<script(?: defer)?(?: fetchpriority="high")? src="lib\/dc-runtime\.js(?:\?v=[a-f0-9]{20})?" data-dc-static>/.test(readFileSync('os/'+f,'utf8'))).map(f=>f.split('.')[0])
assert.ok(pinned.every(app=>files.includes(app)))
const runtime = readFileSync('os/lib/dc-runtime.js','utf8')
const marker = 'Vn(),Kn().then(Xn)'
assert.ok(runtime.includes(marker))
const instrument = runtime.slice(0, runtime.indexOf(marker)) + `
window.probeHtml = input => {
  const doc = new DOMParser().parseFromString(input, 'text/html')
  const raw = wDcRawTpl(input), parsed = Fe(doc).template
  const a = wDcAnnot(raw,{draft:false}), b = wDcAnnot(parsed,{draft:false})
  const block=doc.querySelector('x-dc > script[type="text/x-dc-template"]')
  let counts=null
  if(block){
    // Compare the opt-in source against the actual previous DOM path too.
    const legacy=input.replace('<script type="text/x-dc-template">','').replace('</script></x-dc>','</x-dc>')
    const original=new DOMParser().parseFromString(legacy,'text/html')
    counts=[original,doc].map(d=>d.querySelector('x-dc').getElementsByTagName('*').length)
    const value=Fe(original).template
    const before=wDcAnnot(value,{draft:false})
    if(before!==a||raw!==block.textContent)throw Error('Template migration changed rendering')
  }
  return [a===b, raw===parsed, counts]
}
})();`
const name=process.env.TEMPLATE_BROWSER || 'chromium'
const browser=await ({chromium,webkit})[name].launch({headless:true})
try {
  const p=await browser.newPage()
  await p.addScriptTag({content:instrument})
  const failures=[]
  let bytes=0
  for(const app of files) {
    const html = readFileSync('os/'+app+'.dc.html','utf8')
    const [ok,equal,counts] = await p.evaluate(html=>window.probeHtml(html),html)
    if(pinned.includes(app)){
      assert.ok(counts && counts[0]>1 && counts[1]===1,'no duplicate controls '+app)
      console.log(name,app,'elements inside hidden template before mount',...counts)
    }
    if(!ok) failures.push(app)
    console.log(name,app,ok?'ok':'DIFFERENT',Buffer.byteLength(html),equal?'identical':'normalized')
    bytes+=Buffer.byteLength(html)
  }
  assert.deepEqual(failures,[],'templates must have equal output')
  console.log(files.length+' verified documents, '+bytes+' source bytes')
}finally{await browser.close()}
