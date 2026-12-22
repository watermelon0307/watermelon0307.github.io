// Import a single explicit file as task suggestions, never as a feed.
// This module has no fetch, DOM, file, model or persistence capability.
export const MAX_BYTES=512*1024, MAX_EVENTS=200, MAX_SELECTED=20
export function fail(code,status=400){
  throw Object.assign(new Error(code),{status})
}
const validZone=/^[A-Za-z0-9_+.-]+(?:\/[A-Za-z0-9_+.-]+)*$/
const controls=/[\p{Cc}\p{Cs}\u2028\u2029\u202a-\u202e\u2066-\u2069]/u
const fields=new Set(['SUMMARY','UID','DTSTART','STATUS','RRULE','RDATE','EXDATE','EXRULE','RECURRENCE-ID'])
const recurring=['RRULE','RDATE','EXDATE','EXRULE','RECURRENCE-ID']
const skip=reason=>({reason})

function unfold(input){
  if(typeof input!=='string'||!input)fail('format')
  if(input.length>MAX_BYTES||new TextEncoder().encode(input).length>MAX_BYTES)fail('limit')
  if(/[\0\uFFFD\p{Cs}]/u.test(input))fail('encoding')
  const lines=[]
  for(const part of input.replace(/^\uFEFF/,'').split(/\r\n|\n|\r/)){
    if(/^[ \t]/.test(part)){
      if(!lines.length||!lines.at(-1))fail('format')
      lines[lines.length-1]+=part.slice(1)
    }else lines.push(part)
    if(lines.length>16384)fail('limit')
  }
  return lines
}

// Split parameters only outside a quoted string. Do not interpret a
// parameter, URI, alternate HTML representation or other property as text.
function property(line){
  let mark=false,start=0
  const pieces=[]
  for(let i=0;i<line.length;i++){
    if(line[i]==='"')mark=!mark
    if(!mark&&(line[i]===';'||line[i]===':')){
      pieces.push(line.slice(start,i))
      if(line[i]===':')return {name:pieces.shift().toUpperCase(),params:pieces,value:line.slice(i+1)}
      start=i+1
    }
  }
  fail('format')
}
function params(p,allow){
  const result=new Map()
  for(const raw of p.params){
    const m=/^([A-Za-z][\w-]*)=(?:"([^"]*)"|([^"=;:]+))$/.exec(raw)
    if(!m)return null
    const key=m[1].toUpperCase()
    if(!allow.includes(key)||result.has(key))return null
    result.set(key,m[2]??m[3])
  }
  return result
}
function textOf(item){
  // The longest eligible value is a 512-unit UID. Escaping may double it.
  if(item.value.length>1024)return ''
  const meta=params(item,['VALUE','LANGUAGE','ALTREP'])
  if(!meta||(meta.has('VALUE')&&meta.get('VALUE').toUpperCase()!=='TEXT'))return ''
  let out=''
  for(let i=0;i<item.value.length;i++){
    let c=item.value[i]
    if(c==='\\'){
      c=item.value[++i]
      if(c==='n'||c==='N')c=' '
      else if(c!==','&&c!==';'&&c!=='\\')return ''
    }
    out+=c
  }
  return controls.test(out)?'':out.trim()
}

function eventsOf(input){
  const stack=[],events=[]
  let root=false,version='',method='',ended=false,ev
  for(const line of unfold(input)){
    if(!line)continue
    const prop=property(line)
    const {name,value}=prop
    const level=stack.at(-1)
    if(!/^[A-Z0-9-]+$/.test(name)||ended)fail('format')
    if(name==='BEGIN'||name==='END'){
      const kind=value.toUpperCase()
      if(prop.params.length||!/^[A-Z0-9-]+$/.test(kind))fail('format')
      if(name==='END'){
        if(stack.pop()!==kind)fail('format')
        if(kind==='VEVENT'){events.push(ev);ev=null}
        if(kind==='VCALENDAR')ended=true
        continue
      }
      if(!stack.length){
        if(kind!=='VCALENDAR'||root)fail('format')
        root=true
      }else if(kind==='VCALENDAR'||stack.length>=8)fail('format')
      if(kind==='VEVENT'){
        if(level!=='VCALENDAR')fail('format')
        if(events.length>=MAX_EVENTS)fail('limit')
        ev=new Map()
      }
      stack.push(kind)
      continue
    }
    if(!level)fail('format')
    if(level==='VCALENDAR'){
      if(name==='VERSION'){
        if(version||prop.params.length||value!=='2.0')fail('format')
        version=value
      }
      if(name==='METHOD'){
        if(method||prop.params.length||!['PUBLISH','REQUEST'].includes(value.toUpperCase()))fail('method')
        method=value.toUpperCase()
      }
    }
    if(level==='VEVENT'&&fields.has(name)){
      if(ev.has(name))ev.set('INVALID',true)
      else ev.set(name,prop)
    }
  }
  if(!ended||stack.length||!version)fail('format')
  if(!events.length)fail('empty')
  return events
}

function ymdTime(n){
  const date=new Date(n)
  return [date.getUTCFullYear(),date.getUTCMonth()+1,date.getUTCDate(),
    date.getUTCHours(),date.getUTCMinutes(),date.getUTCSeconds()]
}
function same(a,b){return a.every((v,i)=>v===b[i])}
function formatter(zone,formats){
  if(!zone||zone.length>96||!validZone.test(zone))return null
  if(formats.has(zone))return formats.get(zone)
  if(formats.size>=32)fail('limit')
  let value=null
  try{
    const date=new Intl.DateTimeFormat('en-GB-u-ca-gregory-nu-latn',{
      timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',
      hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'
    })
    value=at=>{
      const m=new Map(date.formatToParts(at).map(x=>[x.type,Number(x.value)]))
      return [m.get('year'),m.get('month'),m.get('day'),m.get('hour')%24,m.get('minute'),m.get('second')]
    }
  }catch{}
  formats.set(zone,value)
  return value
}
function toUTC([y,m,d,h,min,s]){return Date.UTC(y,m-1,d,h,min,s)}
function resolveWall(parts,zone,formats){
  const at=toUTC(parts)
  if(!same(parts,ymdTime(at))||parts[0]<1970||parts[0]>2999)return skip('invalid')
  if(zone==='UTC')return {at}
  const local=formatter(zone,formats)
  if(!local)return skip('zone')
  // Require a unique UTC instant. Trying offsets on both sides of a
  // transition also handles half-hour DST and fully skipped local dates.
  const found=new Set()
  for(const delta of [-36,0,36]){
    const sample=at+delta*3600000
    const candidate=at-(toUTC(local(sample))-sample)
    if(same(parts,local(candidate)))found.add(candidate)
  }
  return found.size===1?{at:[...found][0]}:skip(found.size?'ambiguous':'gap')
}
function readDate(item,zone,dayTime,formats){
  const options=params(item,['VALUE','TZID'])
  if(!options)return skip('invalid')
  const type=(options.get('VALUE')??'DATE-TIME').toUpperCase()
  const allDay=type==='DATE',tz=options.get('TZID')
  if(!allDay&&type!=='DATE-TIME'||tz!==undefined&&(!tz||allDay))return skip('invalid')
  const value=item.value
  const m=/^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)(\d\d)(Z)?)?$/i.exec(value)
  if(!m||allDay===!!m[4]||tz&&m[7])return skip('invalid')
  const parts=m.slice(1,7).map(Number)
  if(allDay)parts.splice(3,3,...(dayTime||'12:00').split(':').map(Number),0)
  // CST, IST, etc. are ambiguous across regions even on hosts that accept
  // them as aliases. Require an explicit region or a universal time zone.
  if(tz&&!tz.includes('/')&&!/^(?:UTC|GMT)$/i.test(tz))return skip('zone')
  const source=m[7]?'UTC':tz||zone
  const wall=resolveWall(parts,source,formats)
  if(wall.reason)return wall
  if(wall.at<=0||wall.at>=Date.UTC(3000,0,1))return skip('invalid')
  if(allDay&&!dayTime)return {allDay:true,reason:'time',day:value.slice(0,4)+'-'+value.slice(4,6)+'-'+value.slice(6)}
  return {allDay,source,dueAt:wall.at}
}

function parseEvent(event,zone,dayTime,formats){
  const status=event.get('STATUS')?.value.trim().toUpperCase()
  if(status==='CANCELLED')return skip('cancelled')
  if(status!==undefined&&!['CONFIRMED','TENTATIVE'].includes(status))return skip('invalid')
  if(recurring.some(k=>event.has(k)))return skip('series')
  if(event.get('INVALID')||!event.has('DTSTART'))return skip('invalid')
  const uid=event.has('UID')?textOf(event.get('UID')):''
  if(!uid||uid.length>512)return skip('uid')
  const title=event.has('SUMMARY')?textOf(event.get('SUMMARY')):''
  if(!title||title.length>120)return skip('title')
  const date=readDate(event.get('DTSTART'),zone,dayTime,formats)
  if(date.reason&&date.reason!=='time')return skip(date.reason)
  return {uid,title,...date}
}
export function parse(input,zone,dayTime=''){
  if(typeof dayTime!=='string'||dayTime!==''&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(dayTime))fail('time')
  const formats=new Map(),events=eventsOf(input),byId=new Map(),byStart=new Set()
  for(const event of events){
    const id=event.has('UID')?textOf(event.get('UID')):''
    if(id)byId.set(id,(byId.get(id)||0)+1)
  }
  return events.map((event,slot)=>{
    const entry=parseEvent(event,zone,dayTime,formats)
    if(entry.uid&&byId.get(entry.uid)!==1)return {slot,reason:'repeat'}
    if(entry.dueAt){
      const key=JSON.stringify([entry.dueAt,entry.title])
      if(byStart.has(key))return {slot,reason:'repeat'}
      byStart.add(key)
    }
    return {slot,...entry}
  })
}
