// Check each opt-in with the production template normalizer and this browser's
// parser. No app scripts or user data are run to compare the two templates.
import { readFileSync,readdirSync } from 'node:fs'
import { chromium, webkit } from 'playwright'
import assert from 'node:assert/strict'
const files = readdirSync('os').filter(f=>f.endsWith('.dc.html') &&
  /<script(?: defer)? src="lib\/dc-runtime\.js" data-dc-static>/.test(readFileSync('os/'+f,'utf8'))).map(f=>f.split('.')[0])
assert.ok(['Home','Main','Settings','FirstChat'].every(app=>files.includes(app)))
const runtime = readFileSync('os/lib/dc-runtime.js','utf8')
const marker = 'Vn(),Kn().then(Xn)'
assert.ok(runtime.includes(marker))
const instrument = runtime.slice(0, runtime.indexOf(marker)) + `
window.probeHtml = input => {
  const doc = new DOMParser().parseFromString(input, 'text/html')
  const raw = wDcRawTpl(input), parsed = Fe(doc).template
  const a = wDcAnnot(raw,{draft:false}), b = wDcAnnot(parsed,{draft:false})
  return [a===b, raw===parsed]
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
    const [ok,equal] = await p.evaluate(html=>window.probeHtml(html),html)
    if(!ok) failures.push(app)
    console.log(name,app,ok?'ok':'DIFFERENT',Buffer.byteLength(html),equal?'identical':'normalized')
    bytes+=Buffer.byteLength(html)
  }
  assert.deepEqual(failures,[],'templates must have equal output')
  console.log(files.length+' verified documents, '+bytes+' source bytes')
}finally{await browser.close()}
