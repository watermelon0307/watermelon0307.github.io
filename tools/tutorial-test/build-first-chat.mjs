// Compile the introduction from the production room. Only text bubbles,
// the composer, avatar and typing UI are needed. No adapters, SQL or models.
// Run with --write after changing the room template or the local script.
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
const file = name => new URL('../../os/'+name, import.meta.url)
const source = readFileSync(file('Main.dc.html'), 'utf8')
const revision = name => createHash('sha256').update(readFileSync(file(name))).digest('hex').slice(0,20)
// Keep the parser paired with the room the bubbles came from, including
// when an older service worker is still controlling the page.
const parser = source.match(/"lib\/dc-runtime\.js\?v=[a-f0-9]{20}"/)?.[0]
assert.ok(parser, 'Pin the Main template parser first')
const script = JSON.parse(readFileSync(file('first-chat.json'), 'utf8'))
assert.ok(Number.isSafeInteger(script.version) && script.version > 0)
assert.equal(script.ids.length, 9)
// Version numbers are local data. Preserve the order of each released
// script so interruption recovery does not need to store any message text.
for (const v of Object.keys(script.previous)) {
  assert.ok(/^(0|[1-9][0-9]*)$/.test(v) && Number(v)<script.version)
}
for (const idList of [script.ids,...Object.values(script.previous)]) {
  assert.ok(Array.isArray(idList) && idList.length>0)
  assert.ok(idList.every(id=>typeof id==='string' && /^[a-z][a-z0-9-]*$/.test(id)))
  assert.equal(new Set(idList).size,idList.length)
}
assert.ok(script.previous[script.version-1])
assert.deepEqual(Object.keys(script.locales).sort(), ['en','ja','ko','zh-Hans','zh-Hant'])
for (const lang of Object.values(script.locales)) {
  assert.deepEqual(Object.keys(lang).sort(), Object.keys(script.locales['zh-Hant']).sort())
  for (const [k,v] of Object.entries(lang)) {
    if (k !== 'lines' && k !== 'cards') assert.ok(typeof v === 'string' && v.trim(), k)
  }
  assert.equal(lang.lines.length, script.ids.length)
  assert.deepEqual(Object.keys(lang.cards).sort(), ['coins','folder','memory','roles'])
  for (const line of [...lang.lines, ...Object.values(lang.cards)]) {
    assert.ok(line.length === 2 && line.every(s => typeof s === 'string' && s.trim()))
  }
}
const rows = source.split('\n')
function where(token, after = 0) {
  const idx = rows.findIndex((line,i) => i >= after && line.includes(token))
  assert.ok(idx >= 0, 'Missing chat fragment '+token)
  return idx
}
function line(token) { return rows[where(token)] }
function block(start, end) {
  const i = where(start)
  return rows.slice(i, where(end, i+1)).join('\n')
}
function bubble(mine) {
  const id = mine ? 'mine' : 'theirs'
  const start = where('value="{{m.'+id+'}}"')
  const col = where('class="cr-col"',start)
  const content = where('value="{{m.bub}}"',col)
  const end = where('value="{{m.xMetaOn}}"',content)
  assert.ok(end < content + 15)
  const top = rows.slice(start,col+1).filter(x => !x.includes('m.bang')).join('\n')
    .replace(' data-cr-voice="{{m.yvOn}}" data-cr-bubble="{{m.bub}}"', '')
  const body = rows.slice(content,end).filter(x => !x.includes('m.hasQuote') &&
    (x.includes('class="xp-bub"') || x.includes('{{m.text}}'))).join('\n')
  assert.ok(body.includes('{{m.text}}') && body.includes('class="xp-bub"'))
  // No quote, refer, long press or edit control in this context. A still
  // bubble remains ordinary selectable text. Only the live reply is tappable.
  const head = body.split('><span aria-hidden="true"')[0]
    .replace('<button class="xp-bub"', '<span class="xp-bub"')
    .replace(/ sc-camel-on-click="[^"]+" aria-label="[^"]+"/,
      ' sc-camel-on-click="{{m.pick}}" aria-hidden="{{m.streaming}}"')
  const text = mine ? '{{m.text}}' : '<span class="xs-orig" lang="{{m.xLang}}">{{m.text}}</span>'
  return top+'\n'+head+'>'+text+'</span></sc-if>\n            </span>\n'+
    (mine ? line('class="cr-av cr-meav"')+'\n' : '')+'          </div>\n        </sc-if>'
}
const styles = [
  block('body{margin:0}', '.gls{'),
  line('@keyframes pop{'), line('@keyframes dot{'), line('@keyframes pulseG{'),
  block('.in{animation:pop', '.rip{animation:'),
  block('.cr-send { touch-action:', '</style>')
].join('\n')
const top = line('class="cr-top"')+'\n'+
  line('class="cr-back"').replace('回到消息列表','{{ui.back}}').replace('{{toInbox}}','{{back}}')+'\n'+
  block('sc-camel-on-click="{{openProfile}}" aria-label="查看 {{npc.name}}', '</button>')
    .replace(/<button .*?class="cr-who"/,'<div class="cr-who"')+'\n      </div>'
const intro = line('data-wos-root="Main"').replace('root="Main"', 'root="FirstChat"')
const room = line('class="cr-room ').replace(' data-cr-wall="{{wp.op}}"', '')
const list = line('id="msglist"').replace(/ sc-camel-on-wheel=.*? style=/,
  ' tabindex="0" aria-label="{{ui.title}}" style=')
const typing = block('<sc-if value="{{typing}}"', '<span class="cr-edge"')
  .replace('aria-label="對方輸入中"', 'aria-label="{{ui.typing}}"')
const composer = line('id="draft"').replace(/ sc-camel-on-change=.*? placeholder="{{ph}}"/,
  ' sc-camel-read-only="{{locked}}" sc-camel-input-mode="none" aria-label="{{ui.fixed}}"')
const send = line('class="cr-send" data-no-press').replace('aria-label="傳送"',
  'type="button" aria-label="{{ui.send}}" aria-disabled="{{blocked}}" aria-describedby="fc-prompt"')
const theme = line("mist: { name: '霧'").trim().replace(/^mist: /,'').replace(/,$/,'')
const content = `<!DOCTYPE html>
<!-- Generated from Main.dc.html and first-chat.json by tools/tutorial-test/build-first-chat.mjs. -->
<html lang="zh-Hant" data-chat-style="warmth"><head>
<meta charset="utf-8">
<script src="../yw-idn.js"></script>
<title>餘溫小助手</title>
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<link rel="stylesheet" href="bridge.css">
<link rel="stylesheet" href="chat-styles.css">
<script src="lib/react.production.min.js"></script>
<script src="lib/react-dom.production.min.js"></script>
<script src="bridge.js" data-page="FirstChat" data-fit="flex"></script>
<script src="i18n.js"></script>
<script src="first-chat.js?v=${revision('first-chat.js')}"></script>
<script src=${parser} data-dc-static></script>
<link rel="stylesheet" href="first-chat.css?v=${revision('first-chat.css')}">
</head>
<body>
<script type="application/json" id="lesson-script">${JSON.stringify(script).replaceAll('<','\\u003c')}</script>
<x-dc hidden><script type="text/x-dc-template">
<helmet>
<style>
${styles}
</style>
</helmet>
${intro}
${room}
${top}
      <sc-if value="{{learning}}" hint-placeholder-val="{{true}}">
        <button type="button" class="fc-skip" sc-camel-on-click="{{skip}}">{{ui.skip}}</button>
      </sc-if>
    </div>
    <div class="fc-track" role="progressbar" aria-label="{{ui.title}}" aria-valuemin="0" aria-valuemax="{{total}}" aria-valuenow="{{completed}}"><span style="transform: {{progress}}"></span></div>
${list}
      <div class="fc-note">{{ui.note}}</div>
${line('list="{{msgs}}" as="m"')}
${bubble(false)}
${bubble(true)}
        <sc-if value="{{m.card}}" hint-placeholder-val="{{false}}">
          <div class="fc-card" data-tip="{{m.card}}" role="group" aria-label="{{m.heading}}">
            <strong>{{m.heading}}</strong>
            <span>{{m.detail}}</span>
            <sc-if value="{{m.folder}}" hint-placeholder-val="{{false}}">
              <button type="button" class="fc-demo" sc-camel-on-click="{{example}}">
                <span class="fc-mini" aria-hidden="true">
                  <i><svg width="18" height="18" sc-camel-view-box="0 0 24 24" stroke="currentColor" stroke-width="2" fill="none"><path d="M5 2h14v20H5zM8 8h8m-8 4h6"/></svg></i>
                  <i><svg width="18" height="18" sc-camel-view-box="0 0 24 24" stroke="currentColor" stroke-width="2" fill="none"><path d="M3 6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v13H3zM7 2v4m10-4v4M3 9h18"/></svg></i>
                </span><span>{{demoText}}</span>
              </button>
            </sc-if>
          </div>
        </sc-if>
      </sc-for>
${typing}
${line('class="cr-foot"')}
      <span role="status" aria-atomic="true" class="sr">{{announcement}}</span>
      <span id="fc-prompt" hidden>{{draft}}</span>
      <sc-if value="{{notice}}" hint-placeholder-val="{{false}}"><div class="fc-notice">{{ui.lost}}</div></sc-if>
      <sc-if value="{{learning}}" hint-placeholder-val="{{true}}">
        <sc-if value="{{busy}}" hint-placeholder-val="{{false}}">
          <button type="button" class="fc-reveal" sc-camel-on-click="{{reveal}}">{{ui.reveal}}</button>
        </sc-if>
${line('class="cr-inbar"')}
${composer}
${send}
      </div>
      </sc-if>
      <sc-if value="{{complete}}" hint-placeholder-val="{{false}}">
        <div class="fc-finish">
          <button type="button" class="fc-start" sc-camel-on-click="{{exit}}">{{ui.start}}</button>
          <button type="button" class="fc-again" sc-camel-on-click="{{restart}}">{{ui.again}}</button>
        </div>
      </sc-if>
    </div>
  </div>
</div>
</script></x-dc>
<script type="text/x-dc" data-dc-script="" data-props="{}">
class Component extends DCLogic {
  __wos = window.WOS.attach(this);
  __textStreams = new Map();
  lesson = window.firstChat(this, ${theme});
  state = { tick: 0 };
  componentDidMount() { this.lesson.mount(); }
  componentWillUnmount() { this.lesson.dispose(); }
  componentDidUpdate() { this.lesson.painted(); }
  renderVals() { return this.lesson.values(); }
}
</script>
</body></html>
`
assert.ok(content.includes('class="xs-orig"') && !content.includes('m.hasQuote'))
assert.doesNotMatch(content, /<script[^>]+(?:adapters|chat-look|voice-stream|yw-cores|wall-lib|chat-search|chat-live)\.js|\/api\/|window\.fetch|undefined >|<button[^>]+m\.pick/)
const target = file('FirstChat.dc.html')
if (process.argv.includes('--write')) writeFileSync(target,content)
else assert.ok(readFileSync(target,'utf8') === content,'Run node tools/tutorial-test/build-first-chat.mjs --write')
console.log('First chat room matches Main.dc.html and 5 local scripts of 9 turns')
