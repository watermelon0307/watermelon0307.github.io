// Exercise the production sql.js adapter in a disposable local profile.
// No timers or database instrumentation are installed by the application.
import assert from 'node:assert/strict'
import {withAngel} from '../check/angel-fixture.mjs'
const compare=process.env.SQL_READ_COMPARE==='1'

await withAngel(async page=>{
  const report=await page.evaluate(compare=>{
    const {db}=YWVecMemApp
    const sql=db.raw.db
    const check=(v,why)=>{if(!v)throw Error(why)}
    const names=Object.keys
    function equivalent(a,b){
      check(a.length===b.length,'length')
      for(let j=0;j<a.length;j++){
        const row=a[j],expected=b[j]
        check(names(row).join('|')===names(expected).join('|'),'fields')
        for(const k of names(expected)){
          const x=row[k],y=expected[k]
          if(y instanceof Uint8Array)
            check(x instanceof Uint8Array&&x.length===y.length&&x.every((v,i)=>v===y[i]),'bytes')
          else check(Object.is(x,y),'value')
        }
      }
    }
    function reference(text,...args){
      const cursor=sql.prepare(text),rows=[]
      try{
        if(args.length)cursor.bind(args)
        while(cursor.step())rows.push(cursor.getAsObject())
        return rows
      }finally{cursor.free()}
    }
    const many='WITH RECURSIVE seq(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM seq WHERE i<?) '+
      'SELECT i AS pos, i/4.0 AS part, -i AS n, NULL AS 空, '+
      "'測試🎧・試験 '||i AS title, x'0001ff80' AS clip, i%2 AS flag, i*41 AS stamp FROM seq"
    const expected=reference(many,5000)
    const initialPrepare=sql.prepare
    let lookups=0,freed=0,fail=false
    sql.prepare=function(...args){
      const stmt=initialPrepare.apply(this,args)
      const old=stmt.getColumnNames,release=stmt.free,get=stmt.get
      stmt.getColumnNames=function(){++lookups;return old.call(this)}
      stmt.free=function(){++freed;return release.call(this)}
      stmt.get=function(...args){
        if(fail)throw Error('test interrupted')
        return get.apply(this,args)
      }
      return stmt
    }
    const calls=[]
    try{
      for(const n of [1,5,5000]){
        const before=lookups
        const data=db.all(many,n)
        calls.push(lookups-before)
        equivalent(data,expected.slice(0,n))
        check(n<2||data[0].clip!==data[1].clip,'blob sharing')
      }
      const n=lookups
      check(db.all('SELECT ? AS empty WHERE 1=0',1).length===0&&lookups===n,'empty')
      fail=true
      let caught=false
      try{db.all('SELECT 1')}catch(error){caught=error.message==='test interrupted'}
      check(caught&&freed===5,'statement leak')
    }finally{sql.prepare=initialPrepare}
    const duplicates='SELECT ? AS tag, ? AS tag, ? AS "0", ? AS val, ? AS a, ? AS "外觀", ? AS "two words"'
    const args=['not last','last',3,null,'',new Uint8Array([0,1,127,255]),'㐀']
    equivalent(db.all(duplicates,...args),reference(duplicates,...args))
    equivalent(db.all('SELECT ? AS a,? AS b',undefined,23n),[{a:null,b:23}])
    const special=db.all('SELECT 3 AS constructor, 9 AS hasOwnProperty, 17 AS "__proto__"')[0]
    check(Object.getPrototypeOf(special)===Object.prototype&&special.constructor===3&&special.hasOwnProperty===9,'prototype')
    if(!compare)check(Object.hasOwn(special,'__proto__')&&special.__proto__===17,'special alias')
    const temp=new db.raw.constructor(':memory:')
    try{
      const query='SELECT * FROM shape'
      temp.exec('CREATE TABLE shape(a TEXT); INSERT INTO shape VALUES ("alpha")')
      equivalent(temp.prepare(query).all(),[{a:'alpha'}])
      temp.exec('ALTER TABLE shape ADD COLUMN b INTEGER DEFAULT 23')
      equivalent(temp.prepare(query).all(),[{a:'alpha',b:23}])
    }finally{temp.close()}
    // Alternate the two paths on the same engine and do not include checks,
    // JSON conversion or startup in the query measurement.
    const elapsed=[[],[]]
    for(let i=0;i<9;i++)for(const j of i%2?[0,1]:[1,0]){
      const begin=performance.now()
      const data=j?db.all(many,5000):reference(many,5000)
      const ms=performance.now()-begin
      if(i)elapsed[j].push(ms)
      equivalent(data,expected)
    }
    return {calls,rows:expected.length,elapsed:elapsed.map(nums=>nums.map(n=>+n.toFixed(2)))}
  },compare)
  assert.deepEqual(report.calls,compare?[1,5,5000]:[1,1,1])
  console.log('SQL local',JSON.stringify(report))
})
