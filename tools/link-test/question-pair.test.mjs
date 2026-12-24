import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import vm from 'node:vm'
import { batch, body, receipts } from '../../os/link-questions.mjs'

// Use exactly the receipt predicate used for the ordinary single-seat route.
const source = readFileSync(new URL('../../os/link.js', import.meta.url),'utf8')
const verify = vm.runInNewContext('(' + source.match(/function directReceipt\(p,m\) \{[^]+?\n  \}/)[0] + ')')
const room = 'club', sender = 'me', id = 'from_this_tab-0'
const a = { owner:'a', key:'one', name:'芽', label:'芽 · 山（A）帶來', epoch:'grant' }
const b = { ...a, owner:'b', label:'芽 · 山（B）帶來' }
const left = '想種花嗎？', right = '想摺船嗎？'
const build = () => batch({ room, sender }, id, a, b, left, right)
const records = () => build().rows.map(({destination:{owner,key,name},cid,body},i) => ({
  id: i + 6, room, sender, cid, body, kind: 'text', meta: { to_guest: { owner,key,name } }
}))

test('a single-seat receipt needs the requested quote, even when the two messages look identical',()=>{
  const row=build().rows[0], m=records()[0], quoted={...row,meta:{reply:3}};
  assert(verify(row,m));
  assert(verify({...row,meta:{}},{...m,reply:null}));
  assert(verify(quoted,{...m,reply:3}));
  for(const reply of [undefined,null,2,'3',4])assert(!verify(quoted,{...m,reply}));
  assert(!verify(row,{...m,reply:3}));
});

test('count characters consistently with PostgreSQL and keep the question literal', () => {
  for (const txt of ['🌸'.repeat(300), '📚\n好\t嗎？', '🏳️‍🌈', '<a href="#x">哪一頁？</a>', '去年 2025-10-19'])
    assert.equal(body('  ' + txt + ' \n'),txt)
  for (const bad of [null, 1, ['b'], {}, '', '\t\u3000', '\u200B\u200D\uFE0F', '🌸'.repeat(301),
    'a\u202eb', '\u2067b', 'a\u009Fb', 'a\u0000b', '\ud888', '\udf00', '\u0007b', 'a\rb'])
    assert.equal(body(bad),'')
})

test('two distinct inviters with the same role and key stay distinct without uploading labels', () => {
  const job = build()
  assert.deepEqual(job.args, {
    p_room:room, p_batch:id, p_epoch:'grant', p_first_owner:'a', p_first_key:'one', p_first_body:left,
    p_second_owner:'b', p_second_key:'one', p_second_body:right
  })
  assert.deepEqual(job.rows.map(x => x.cid), ['pair:'+id+':1','pair:'+id+':2'])
  assert.notEqual(job.rows[0].destination,a)
  assert.notEqual(job.rows[1].destination,b)
  assert.deepEqual(job,build())
})

test('reject stale, incomplete or colliding submissions before a request', () => {
  for (const seat of [null, a, { ...b, owner:'' }, { ...b, key:'' }, { ...b, epoch:'earlier' }, { ...b, epoch:'' }])
    assert.equal(batch({room,sender},id,a,seat,left,right),null)
  for (const args of [[{room},id,a,b,left,right],[{sender},id,a,b,left,right],
    [{room,sender},id,a,b,left,' '],[{room,sender},id,a,b,'',right]])
    assert.equal(batch(...args),null)
  for (const key of [null, [], 'x'.repeat(9), 'x'.repeat(49), id+':1', id+'\n', id+' '])
    assert.equal(batch({room,sender},key,a,b,left,right),null)
})

test('require two committed rows, restoring original order regardless of transport order', () => {
  const job = build(), [x,y] = records()
  assert.deepEqual(receipts(job,[null,y,{body:'unrelated'},x,y],verify),[x,y])
  for (const rows of [null, {}, [], [x], [y,y], [x,x], [x,{...y,id:x.id}],[x,{...y,id:x.id-1}]])
    assert.equal(receipts(job,rows,verify),null)
  assert.equal(receipts(null,[x,y],verify),null)
})

test('fail closed on recalled, quoted, rewritten, misdirected and cross-room receipts', () => {
  const job = build()
  for (const i of [0,1]) {
    const rows = records(), to = rows[i].meta.to_guest
    const change = [
      {id:0},{id:-1},{id:1.5},{id:'7'},{id:Number.MAX_SAFE_INTEGER+1},
      {room:'another'},{sender:'friend'},{body:'different'},{recalled:true},{kind:'bot'},
      {reply:123},{reply:0},{cid:rows[1-i].cid},{meta:null},
      ...[{owner:rows[1-i].meta.to_guest.owner},{key:'new'},{name:'other'}].map((edit) => ({
        meta:{to_guest:{...to,...edit}}
      }))
    ]
    for (const patch of change)
      assert.equal(receipts(job,rows.map((m,n)=>n===i?{...m,...patch}:m),verify),null)
  }
})
