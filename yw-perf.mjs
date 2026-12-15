// 本機短期取樣，不寫入儲存空間或錯誤回報。
let live, last, panel
function sampleHeap(s) {
  const size=performance.memory?.usedJSHeapSize
  if(Number.isFinite(size)) s.heap.push(size)
}
function start(){
  if(live) return
  const s=live={start:performance.now(),frames:0,late:0,maxFrame:0,resources:0,bytes:0,slowNetwork:0,maxNetwork:0,heap:[],queries:{}}
  function frame(time){
    if(live!==s)return
    if(s.previous!=null){
      const delta=time-s.previous
      s.frames++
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
  // 只記弱參照，不保留頁面內容、網址或名稱。移除後再插回的視窗不計入。
  if(window.WeakRef && window.MutationObserver){
    s.framesRemoved=new Map()
    const seen=new WeakSet()
    s.dom=new MutationObserver(records=>{
      for(const record of records)for(const node of record.removedNodes){
        if(node.nodeType!==1)continue
        const frames=node.matches('iframe')?[node]:node.querySelectorAll('iframe')
        for(const frame of frames){
          if(seen.has(frame)||frame.isConnected||s.framesRemoved.size>=128)continue
          seen.add(frame)
          s.framesRemoved.set(new WeakRef(frame),performance.now())
        }
      }
    })
    s.dom.observe(document.body,{subtree:true,childList:true})
  }
  window.ywMeasureSQL=(kind,ms)=>{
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
  delete window.ywMeasureSQL
  cancelAnimationFrame(s.raf)
  clearTimeout(s.timer)
  clearInterval(s.interval)
  document.removeEventListener('visibilitychange',stopHidden)
  window.removeEventListener('pagehide',stop)
  s.drain?.()
  s.observer?.disconnect()
  s.dom?.disconnect()
  sampleHeap(s)
  const duration=performance.now()-s.start
  const lines=[
    '量測時間 '+(duration/1000).toFixed(2)+' 秒',
    '外殼繪製回呼 '+s.frames+' 次間隔，超過 34 ms 共 '+s.late+' 次，最長 '+s.maxFrame.toFixed(1)+' ms',
    s.observer?'外殼資源 '+s.resources+' 筆，瀏覽器回報傳輸 '+s.bytes+' bytes':'瀏覽器未提供資源統計',
    '本機資料庫 · 慢查詢門檻 16 ms'
  ]
  if(s.observer)lines.push('資源請求超過或等於 1 秒共 '+s.slowNetwork+' 筆，最長 '+s.maxNetwork.toFixed(1)+' ms')
  if(s.framesRemoved){
    const older=[...s.framesRemoved].filter(([,time])=>performance.now()-time>=5000)
    const retained=older.filter(([ref])=>ref.deref()?.isConnected===false).length
    lines.push('已移除超過 5 秒的視窗 '+older.length+' 個，仍可參照 '+retained+' 個。垃圾回收時機不固定，請重複測試確認。')
    s.framesRemoved.clear()
  }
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
    panel.innerHTML='<strong>本機效能診斷</strong><p>開始後請操作要測試的功能。30 秒後或切到背景即停止，回到這裡查看。僅本頁暫存統計，不會上傳。</p><output style="white-space:pre-wrap;display:block;overflow-wrap:anywhere"></output><p>資源統計只含外殼可觀測的請求。快取及跨站限制可能讓傳輸量顯示為零。</p><button></button> <button data-clear>清除</button> <button data-close>關閉</button>'
    for(const b of panel.querySelectorAll('button'))b.style.cssText='padding:11px;border:0;border-radius:12px;background:#d6edff;color:#142133;font:inherit'
    panel.querySelector('[data-close]').onclick=()=>panel.close()
    document.body.append(panel)
  }
  render()
  if(!panel.open)panel.showModal()
}
