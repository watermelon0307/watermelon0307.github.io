import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {displayed,excerpt,openFinder} from '../../os/finder/catalog.mjs'

const fold=s=>s.normalize('NFKC').toLowerCase().replace(/[ァ-ヶヽヾ]/g,c=>String.fromCharCode(c.charCodeAt(0)-96))

test('composed letters, mixed widths and later matches stay inside a short well-formed excerpt',()=>{
  const query=fold('カモメ')
  for(const prefix of ['ｶﾞ','e\u0301','Ａ','🌊','각','️⛵️','㍿','ﬃ','\uD835\uDCBB']){
    const text=prefix.repeat(300)+'ｶﾓﾒ'+'🌊'.repeat(220)
    const result=excerpt(text,query,fold)
    assert.ok(result.includes('ｶﾓﾒ'),JSON.stringify(prefix))
    assert.ok([...result].length<=98)
    assert.equal(Buffer.from(result).toString(),result)
  }
  assert.equal(excerpt('whale','orca',fold),null)
  assert.equal(excerpt('whale','',fold),null)
  assert.equal(excerpt('カモメ',query,fold),'カモメ')
  const long='海'.repeat(96)
  const hit=excerpt('沙'.repeat(32000)+long+'林'.repeat(550),long,fold)
  assert.equal(hit,'…'+long+'…')
})

test('voice and action marker content stays out of snippets, original text and quote cards',()=>{
  assert.equal(displayed(' \n 窗外  \t\n海風 [[手機 代辦]] [[記帳 私有]]\n陽光 [[工具 {"物品":[1,2]}]] '),'窗外\n海風\n陽光')
  for(const kind of ['查崗','手机','工具','代購','美团','記帳']){
    assert.equal(displayed('早安[['+kind+' 未完成'),'早安')
    assert.equal(displayed('[['+kind+' 行動]]晚安'),'晚安')
  }
  assert.equal(displayed('甲'+' '.repeat(62000)+'\n乙'),'甲\n乙')
  assert.equal(displayed('甲'+' '.repeat(62000)+'乙').length,62002)
  assert.equal(displayed('晚安 [[工具 {"參數":[["x"]],"秘密":"不公開"}]]'),'晚安')
  assert.equal(displayed('早安[[手機 私人]][[查崗 x]]'), '早安')
  assert.equal(displayed('[[散步]]'),'[[散步]]')
})

function setup(){
  let time=0,serial=0,owner=true
  const rows=Array.from({length:30},(_,index)=>({
    id:'row-'+index,kind:'text',title:'海風 '+index,rev:2,parent:'',dir:'',updated:index
  }))
  const raw={findRevision:1}
  const find=openFinder({db:{raw},fold,
    hash:s=>createHash('sha256').update(s).digest('hex'),
    clock:()=>time,
    current:()=>owner,
    token:()=>(++serial).toString(16).padStart(40,'0'),
    titles:id=>rows.filter(r=>!id||r.id===id)
  })
  const search=after=>find({op:'search',group:'files',q:'海',after})
  const review=page=>find({op:'check',tokens:[page.review]})
  const open=page=>find({op:'open',ticket:page.items[0].ticket})
  const take=visit=>find({op:'take',...visit})
  return {find,search,review,open,take,rows,raw,wait:ms=>{time+=ms},switch:()=>{owner=false}}
}

test('paging keeps boundaries after release, never full file data or identifiers in the list',async()=>{
  const {find,search,open,review}=setup()
  const first=await search()
  assert.equal(first.items.length,12)
  assert.ok(!JSON.stringify(first).includes('row-'))
  assert.deepEqual(await review(first),{current:true})
  const second=await search(first.more)
  await find({op:'release',batch:first.batch})
  await assert.rejects(open(first),{status:409})
  await assert.rejects(search(first.more),{status:409})
  const last=await search(second.more)
  assert.equal(last.items.length,6)
  assert.equal(last.more,null)
  const back=await search(last.back)
  assert.equal(back.items[0].title,'海風 12')
  assert.equal((await search(back.back)).items[0].title,'海風 0')
})

test('result and visit expiry, owner switch, version change, cross-page use and repeated use',async()=>{
  const {search,open,review,take,find,wait,rows,raw,switch:leave}=setup()
  const first=await search(),visit=await open(first)
  await assert.rejects(take({...visit,page:'Main'}),{status:409})
  assert.equal((await take(visit)).id,'row-0')
  await assert.rejects(take(visit),{status:409})
  const late=await open(first)
  wait(30000)
  await assert.rejects(take(late),{status:409})
  const outdated=await open(first)
  raw.findRevision++
  rows[0].rev++
  assert.deepEqual(await review(first),{current:false})
  await assert.rejects(take(outdated),{status:409})
  await assert.rejects(open(first),{status:409})
  await assert.rejects(search(first.more),{status:409})
  wait(90000)
  await assert.rejects(review(first),{status:409})
  const second=await search(),ac=new AbortController()
  ac.abort()
  await assert.rejects(find({op:'open',ticket:second.items[0].ticket},ac.signal),{status:409})
  leave()
  await assert.rejects(open(second),{status:409})
  await assert.rejects(search(),{status:409})
})

test('long-running queries evict old references and fail closed on untrusted operations',async()=>{
  const {search,find,open}=setup()
  const first=await search()
  for(let n=0;n<26;n++)await search()
  await assert.rejects(open(first),{status:409})
  for(const bad of [null,[],{op:'check',tokens:[]},{op:'search',q:'無效'},{op:'query'},{op:'release',batch:4}]){
    await assert.rejects(find(bad),{status:400})
  }
})
