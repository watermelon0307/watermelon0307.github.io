// Optional, local name matching. Neither labels nor queries belong in the
// dictionary cache, and there is no transliteration request to a service.
const glyph=/^[\u3400-\u9fff]+$/u
export function makeIndex(data){
  if(data?.version!==1||!Array.isArray(data.syllables)||data.syllables.length>600)throw Error('readings')
  const chars=new Map()
  for(const row of data.syllables){
    if(!Array.isArray(row)||row.length!==2)throw Error('syllable')
    const [py,letters]=row
    if(typeof py!=='string'||!/^[a-z]{1,6}$/.test(py)||typeof letters!=='string'||
        letters.length>4096||!glyph.test(letters))throw Error('syllable')
    for(const char of letters){
      let entry=chars.get(char)
      if(!entry)chars.set(char,entry={sounds:[],initials:''})
      entry.sounds.push(py)
      if(!entry.initials.includes(py[0]))entry.initials+=py[0]
    }
  }
  if(!chars.size)throw Error('empty')
  return chars
}

// Track the offsets still reachable after each syllable, not the Cartesian
// product of a name's pronunciations. Equal offsets share the same future.
// Return whole spelling > whole initials > partial spelling > partial initials.
export function compile(index,query){
  if(!/^[a-z]{2,64}$/.test(query))return null
  const n=query.length
  const a=new Uint8Array(n+1),b=new Uint8Array(n+1)
  return function rank(title){
    if(!title||!/[\u3400-\u9fff]/u.test(title))return 0
    const name=title.replace(/[\s·・'’\-]+/gu,'')
    let score=0
    for(const initials of [false,true]){
      if(initials&&name.length<n)break
      let prev=a,next=b,high=-1
      for(let j=0;j<name.length;j++){
        const entry=index.get(name[j])
        if(!entry){high=-1;continue}
        const end=high
        high=-1
        // Position zero may restart at each character. A prefix from the
        // first character is worth more than one from the middle.
        if(end<0&&!entry.initials.includes(query[0]))continue
        next.fill(0)
        prev[0]=j===0?2:1
        for(let i=0;i<=Math.max(0,end);i++){
          const origin=prev[i]
          if(!origin||!entry.initials.includes(query[i]))continue
          if(initials){
            next[i+1]=Math.max(next[i+1],origin)
            high=i+1
          }else for(const py of entry.sounds){
            if(query.startsWith(py,i)){
              const k=i+py.length
              next[k]=Math.max(next[k],origin)
              if(high<k)high=k
            }
          }
        }
        if(high===n){
          if(next[n]===2&&j===name.length-1)return initials?3:4
          score=Math.max(score,initials?1:2)
          high--
        }
        const tmp=prev;prev=next;next=tmp
      }
    }
    return score
  }
}

let index,loading
export async function prepare(){
  if(index)return index
  if(loading)return loading
  const controller=new AbortController()
  const timeout=setTimeout(()=>controller.abort(),2500)
  loading=(async()=>{
    const response=await fetch(new URL('./readings.json',import.meta.url),{signal:controller.signal})
    if(!response.ok)throw Error('readings unavailable')
    index=makeIndex(await response.json())
    return index
  })().finally(()=>{clearTimeout(timeout);loading=null})
  return loading
}
