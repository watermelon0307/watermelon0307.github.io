// 本機短期取樣，不寫入儲存空間或錯誤回報。
let live, last, panel
function sampleHeap(s) {
  const size=performance.memory?.usedJSHeapSize
  if(Number.isFinite(size)) s.heap.push(size)
}
// 量測期間才查看餘溫自己的視窗。只累加數值，沒有 URL、使用者改名、
// 回應內容或跨網站 iframe。每個應用的 Resource Timing 都有自己的時間原點。
function watchApps(s) {
  const active=new Map(), rows=new Map(), start=performance.timeOrigin+s.start
  const selector='.wos-win iframe.wos-frame'
  if(!Number.isFinite(start)||!window.WarmthOS?.diagnosticApp)return
  function detach(frame){
    const watch=active.get(frame)
    if(!watch)return
    active.delete(frame)
    try{watch.stop()}catch{ /* navigating out of this origin */ }
  }
  function attach(frame){
    const doc=frame.contentDocument
    if(active.has(frame)){
      if(doc && active.get(frame).doc===doc)return
      detach(frame)
    }
    if(!doc || !frame.isConnected)return
    const name=window.WarmthOS.diagnosticApp(frame)
    if(name==null)return
    const child=doc.defaultView
    const timing=child?.performance
    if(!child?.PerformanceObserver || !Number.isFinite(timing?.timeOrigin))return
    const since=start-timing.timeOrigin
    const add=entries=>{
      for(const entry of entries){
        if(!(entry.startTime>=since))continue
        let row=rows.get(name)
        if(!row){
          row={n:0,bytes:0,slow:0,max:0,known:0}
          rows.set(name,row)
        }
        row.n++
        if(Number.isFinite(entry.transferSize)){
          row.known++
          row.bytes+=entry.transferSize
        }
        row.max=Math.max(row.max,entry.duration||0)
        if(entry.duration>=1000)row.slow++
      }
    }
    const observer=new child.PerformanceObserver(list=>add(list.getEntries()))
    function leave(){detach(frame)}
    function stop(){
      try{add(observer.takeRecords())}catch{}
      observer.disconnect()
      child.removeEventListener('pagehide',leave)
    }
    try{
      // Register and inspect history in the same task. Responses can arrive
      // before the iframe's load event, particularly on a cold start.
      observer.observe({entryTypes:['resource']})
      add(timing.getEntriesByType('resource'))
      child.addEventListener('pagehide',leave,{once:true})
      active.set(frame,{doc,stop})
    }catch{try{stop()}catch{}}
  }
  function connect(frame){
    try{attach(frame)}catch{detach(frame)}
  }
  function loaded(event){
    if(event.target?.localName==='iframe' && event.target.matches(selector))connect(event.target)
  }
  document.addEventListener('load',loaded,true)
  document.querySelectorAll(selector).forEach(connect)
  return {
    removed:detach,
    finish(){
      document.removeEventListener('load',loaded,true)
      // Include a frame still loading when the user stops the probe.
      document.querySelectorAll(selector).forEach(connect)
      for(const frame of active.keys())detach(frame)
      return [...rows].sort(([,a],[,b])=>b.bytes-a.bytes || b.n-a.n)
    }
  }
}

function start(){
  if(live) return
  const s=live={start:performance.now(),frames:0,intervals:[],late:0,maxFrame:0,resources:0,bytes:0,slowNetwork:0,maxNetwork:0,heap:[],queries:{}}
  function frame(time){
    if(live!==s)return
    if(s.previous!=null){
      const delta=time-s.previous
      s.frames++
      if(s.intervals.length<8192)s.intervals.push(delta)
      if(delta>34)s.late++
      s.maxFrame=Math.max(s.maxFrame,delta)
    }
    s.previous=time
    s.raf=requestAnimationFrame(frame)
  }
  function resources(entries){
    for(const item of entries){
      if(item.startTime<s.start)continue
      s.resources++
      if(item.duration>=1000)s.slowNetwork++
      s.maxNetwork=Math.max(s.maxNetwork,item.duration||0)
      s.bytes+=item.transferSize||0
    }
  }
  if(window.PerformanceObserver)try{
    s.observer=new PerformanceObserver(list=>resources(list.getEntries()))
    s.observer.observe({entryTypes:['resource']})
    s.drain=()=>resources(s.observer.takeRecords())
  }catch{s.observer=null}
  s.apps=watchApps(s)
  // Removed frames are retained only via weak references. Don't count a
  // window moved to a different workspace as an eviction.
  if(window.MutationObserver){
    if(window.WeakRef)s.framesRemoved=new Map()
    const seen=new WeakSet()
    s.dom=new MutationObserver(records=>{
      for(const record of records)for(const node of record.removedNodes){
        if(node.nodeType!==1)continue
        const frames=node.matches('iframe')?[node]:node.querySelectorAll('iframe')
        for(const frame of frames){
          if(frame.isConnected)continue
          s.apps?.removed(frame)
          if(!s.framesRemoved||seen.has(frame)||s.framesRemoved.size>=128)continue
          seen.add(frame)
          s.framesRemoved.set(new WeakRef(frame),performance.now())
        }
      }
    })
    s.dom.observe(document.body,{subtree:true,childList:true})
  }
  window.ywMeasureSQL=s.measure=(kind,ms)=>{
    if(live!==s || (kind!=='get' && kind!=='all' && kind!=='run') || !Number.isFinite(ms) || ms<0)return
    const row=s.queries[kind] ||= {count:0,slow:0,max:0}
    row.count++
    if(ms>=16)row.slow++
    row.max=Math.max(row.max,ms)
  }
  sampleHeap(s)
  s.interval=setInterval(()=>sampleHeap(s),5000)
  s.raf=requestAnimationFrame(frame)
  s.timer=setTimeout(stop,30000)
  document.addEventListener('visibilitychange',stopHidden)
  window.addEventListener('pagehide',stop)
  panel.close()
}
function stopHidden(){if(document.hidden)stop()}
function stop(){
  if(!live)return
  const s=live
  live=null
  if(window.ywMeasureSQL===s.measure)delete window.ywMeasureSQL
  cancelAnimationFrame(s.raf)
  clearTimeout(s.timer)
  clearInterval(s.interval)
  document.removeEventListener('visibilitychange',stopHidden)
  window.removeEventListener('pagehide',stop)
  s.drain?.()
  s.observer?.disconnect()
  s.dom?.disconnect()
  const apps=s.apps?.finish()
  sampleHeap(s)
  const duration=performance.now()-s.start
  const lines=[
    '量測時間 '+(duration/1000).toFixed(2)+' 秒',
    '外殼繪製回呼 '+s.frames+' 次間隔，超過 34 ms 共 '+s.late+' 次，最長 '+s.maxFrame.toFixed(1)+' ms',
    s.observer?'外殼資源 '+s.resources+' 筆，瀏覽器回報傳輸 '+s.bytes+' bytes':'瀏覽器未提供資源統計'
  ]
  if(s.observer)lines.push('資源請求超過或等於 1 秒共 '+s.slowNetwork+' 筆，最長 '+s.maxNetwork.toFixed(1)+' ms')
  if(s.intervals.length){
    const v=s.intervals.sort((a,b)=>a-b)
    const p=q=>v[Math.ceil(q*v.length)-1].toFixed(1)
    lines.push('外殼幀間隔 · P50 '+p(.5)+' ms · P75 '+p(.75)+' ms · P95 '+p(.95)+' ms')
  }
  if(apps?.length){
    lines.push('','應用資源 · 依回報傳輸量排列')
    for(const [name,r] of apps){
      const size=r.known ? (r.bytes/1024).toFixed(1)+' KiB' : '未提供傳輸量'
      lines.push(name+' · '+r.n+' 筆 · '+size+' · ≥ 1 秒 '+r.slow+' 筆 · 最長 '+r.max.toFixed(1)+' ms')
    }
  }
  if(s.framesRemoved){
    const older=[...s.framesRemoved].filter(([,time])=>performance.now()-time>=5000)
    const retained=older.filter(([ref])=>ref.deref()?.isConnected===false).length
    lines.push('已移除超過 5 秒的視窗 '+older.length+' 個，仍可參照 '+retained+' 個。垃圾回收時機不固定，請重複測試確認。')
    s.framesRemoved.clear()
  }
  lines.push('','本機資料庫 · 慢查詢門檻 16 ms')
  for(const [key,name] of [['get','單筆'],['all','列表'],['run','寫入']]){
    const q=s.queries[key]||{count:0,slow:0,max:0}
    lines.push(name+' '+q.count+' 次，慢 '+q.slow+' 次，最長 '+q.max.toFixed(2)+' ms')
  }
  if(s.heap.length){
    const increasing=s.heap.length>=5 && s.heap.every((v,i)=>!i||v>s.heap[i-1])
    lines.push('JS 堆積取樣（MiB） '+s.heap.map(x=>(x/1048576).toFixed(1)).join(' → '))
    if(increasing)lines.push('記憶體連續增加，建議重複相同操作再檢查。單次趨勢不能確認洩漏。')
  }else lines.push('瀏覽器未提供 JS 記憶體取樣')
  last=lines.join('\n')
  if(panel.open)render()
}
function discard(){
  stop()
  last=null
  if(panel.open)panel.close()
  render()
}
function render(){
  const output=panel.querySelector('output')
  output.textContent=live?'量測中，可關閉視窗繼續操作。':last||'尚無量測紀錄'
  const action=panel.querySelector('button')
  action.textContent=live?'停止並查看':'開始量測'
  action.onclick=live?stop:start
  const clear=panel.querySelector('[data-clear]')
  clear.hidden=!!live||!last
  clear.onclick=()=>{last=null;render()}
}
export function open(){
  if(!panel){
    panel=document.createElement('dialog')
    panel.id='yw-perf'
    panel.style.cssText='width:min(88vw,430px);max-height:82dvh;overflow:auto;box-sizing:border-box;border:1px solid #60768d;border-radius:22px;background:#152236;color:#eef5ff;padding:22px;font:15px/1.6 system-ui'
    panel.innerHTML='<strong id="yw-perf-title">本機效能診斷</strong><p>開始後請操作要測試的功能。30 秒後或切到背景即停止，回到這裡查看。僅本頁暫存統計，不會上傳。</p><output aria-live="polite" style="white-space:pre-wrap;display:block;overflow-wrap:anywhere"></output><p>只統計外殼與同源應用視窗可見的請求，包含背景視窗。快取及跨站限制可能讓傳輸量顯示為零。幀間隔取自瀏覽器回呼。</p><button></button> <button data-clear>清除</button> <button data-close>關閉</button>'
    for(const b of panel.querySelectorAll('button'))b.style.cssText='padding:11px;border:0;border-radius:12px;background:#d6edff;color:#142133;font:inherit'
    panel.querySelector('[data-close]').onclick=()=>panel.close()
    panel.setAttribute('aria-labelledby','yw-perf-title')
    document.addEventListener('yowen:logout',discard)
    document.addEventListener('yw:owner-leaving',discard)
    window.addEventListener('storage',event=>{
      if(!event.key){discard();return}
      if(event.key!=='yowen_session')return
      try{
        const before=JSON.parse(event.oldValue)?.id
        if(before && before===JSON.parse(event.newValue)?.id)return
      }catch{}
      discard()
    })
    document.body.append(panel)
  }
  render()
  if(!panel.open)panel.showModal()
}
