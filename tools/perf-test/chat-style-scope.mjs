import assert from 'node:assert/strict'

// Exercise the real list renderer. Change the local view only. No transfer,
// synthesis or wallpaper download should be necessary to lay out a row.
export async function verifyStyles(frame) {
  await frame.waitForFunction(()=>document.querySelector('#msglist .yvp + .xp-bub'))
  const result=await frame.evaluate(async()=>{
    const inst=WOS.instance(),s=inst.state,who=s.who
    const room=document.querySelector('.cr-room'),list=document.getElementById('msglist')
    const style=(el,key)=>el&&getComputedStyle(el)[key]
    const tick=()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
    const snapshots=[]
    function sample(){
      const voice=list.querySelector('.yvp + .xp-bub')?.parentElement
      const wallpaper=room.querySelector(':scope > [style*="filter"][style*="opacity: 1"]')
      const cards=Array.from(list.querySelectorAll('.mcard'),card=>{
        const row=card.closest('.in'),tail=card.previousElementSibling
        return [row.className,tail.className,style(tail,'display'),style(row,'marginTop'),tail.style.background,card.style.background.slice(0,56)]
      })
      return {root:room.parentElement.dataset.wosRoot,voice:voice&&[voice.dataset.crVoice,voice.dataset.crBubble,style(voice,'display'),style(voice.querySelector('.yvp'),'gridColumnStart')],num:list.querySelectorAll('.yvp + .xp-bub').length,
        photo:[room.dataset.crWall,!!wallpaper,room.querySelector('.cr-meta')&&style(room.querySelector('.cr-meta'),'paddingTop')],cards,
        nodes:[list.childNodes.length,list.children.length],preset:document.documentElement.dataset.chatStyle}
    }
    await tick()
    snapshots.push(sample())
    const fixture=s.threads[who],last=fixture.at(-1)
    const extra=['red','orange','mint'].map((skin,i)=>({...last,type:i===1?'tf':'rp',st:'got',skin,amount:8,id:'shape_'+i,sid:'style_'+i,text:'',from:'me'}))
    const look=s.look,wall=inst.WALLS.find(w=>w[0]!=='theme'&&w[2]&&!w[2].includes('url('))
    inst.setState({threads:{...s.threads,[who]:fixture.concat(extra)},look:{...look,wall:{...look.wall,[who]:{k:wall[0],blur:2,dim:9}}}})
    await tick()
    snapshots.push(sample())
    const html=document.documentElement
    for(const name of ['letter','glass','mint','warmth']){
      html.dataset.chatStyle=name
      await tick()
      snapshots.push(sample())
    }
    inst.setState({threads:{...s.threads,[who]:fixture},look})
    await tick()
    snapshots.push(sample())
    return snapshots
  })
  for(const sample of result) {
    assert.equal(sample.root,'Main')
    assert.ok(sample.nodes[1]>10)
    assert.ok(sample.nodes[0]<sample.nodes[1]+12,'indentation nodes should not grow with the history')
    assert.deepEqual(sample.voice,['true','true','grid','2'])
    assert.ok(sample.num>0)
    assert.equal(sample.photo[0],sample.photo[1]?'1':'0')
  }
  assert.equal(result[0].photo[1],false)
  assert.equal(result[1].photo[1],true)
  assert.equal(result.at(-1).photo[1],false)
  assert.deepEqual(result.map(x=>x.cards.length),[0,3,3,3,3,3,0])
  assert.deepEqual(result[1].cards.map(c=>c[2]),['block','block','block'])
  for(const s of result.slice(2,4)) {
    assert.ok(s.cards.every(c=>c[2]==='none' && c[3]==='14px'))
    assert.equal(s.photo[2],'2px')
  }
  assert.deepEqual(result[4].cards.map(c=>c[2]),['none','none','block'])
  assert.equal(result[0].photo[2],result.at(-1).photo[2])
  console.log('List nodes, elements',result[0].nodes)
  console.log('PASS style scope, wallpaper reset, playback beside text, original and custom cards')
  const text='週日  14:30\n東京　読書会  한글  Café 🥭'
  await frame.evaluate(async()=>{
    Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async t=>{window.testCopied=t}}})
    await WOS.api('/api/conversations/room_1',{method:'PUT',body:{settings:{burst:'manual'}}})
    await WOS.instance().__threadReady(WOS.instance().state.who)
  })
  await frame.locator('#draft').fill(text)
  await frame.locator('.cr-send').click()
  const bubble=frame.locator('#msglist .cr-mine .xp-bub').last()
  await bubble.waitFor()
  await frame.waitForFunction(()=>{
    const s=WOS.instance().state
    const last=s.threads[s.who].at(-1)
    return last.from==='me' && !!last.sid
  })
  assert.ok((await bubble.textContent()).includes(text))
  await bubble.dispatchEvent('contextmenu',{bubbles:true,cancelable:true})
  await frame.locator('.xm-sheet.in button[data-xm="copy"]').click()
  assert.equal(await frame.evaluate(()=>testCopied),text)
  console.log('PASS sent and copied mixed scripts, line breaks, repeated spaces and emoji')
  return result
}
