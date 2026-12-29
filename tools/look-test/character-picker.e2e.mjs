// Race the native close event, a double tap and a conversation change.
// No sleeps between the interactions under test, including on WebKit.
import assert from 'node:assert/strict';
import {start} from './rig.mjs';

const r=await start();
try {
  const m=await r.chatWith(0);
  const ids=r.ids.map(x=>x.id);
  const before=await m.evaluate(ids=>ids.map(id=>YWPreferences.chat.theme(id)),ids);
  const opens=await m.evaluate(()=>{
    const choose=()=>YWCharacterTheme.choose();
    const picker=()=>document.getElementById('ct-picker');
    const state=()=>[document.querySelectorAll('#ct-picker').length,document.querySelectorAll('#ct-picker[open]').length];
    choose();
    const original=picker();
    choose();
    const double=state(),same=original===picker();
    original.close();
    choose();
    const next=picker(),reopened=state();
    // A stale event must not apply the theme or close the new picker.
    original.querySelector('.ct-grid button').click();
    const retained=next.isConnected && next.open;
    window.oldThemeButton=next.querySelector('.ct-grid button');
    return {double,same,reopened,retained};
  });
  assert.deepEqual(opens,{double:[1,1],same:true,reopened:[1,1],retained:true});
  await r.chatWith(1);
  const switched=await m.evaluate(ids=>{
    const current=WOS.instance();
    const who=current.__live.charOf[current.state.who].id;
    YWCharacterTheme.choose();
    const d=document.getElementById('ct-picker');
    const changed=!d.contains(oldThemeButton);
    oldThemeButton.click();
    const alive=d.isConnected && d.open && document.querySelectorAll('#ct-picker').length===1;
    const selected=d.querySelectorAll('[aria-pressed="true"]').length;
    [...d.querySelectorAll('button')].find(x=>x.textContent==='取消').click();
    const closed=!document.getElementById('ct-picker');
    return {who,changed,alive,selected,closed,after:ids.map(id=>YWPreferences.chat.theme(id))};
  },ids);
  assert.deepEqual(switched,{who:ids[1],changed:true,alive:true,selected:1,closed:true,after:before});
  assert.deepEqual(r.errs,[]);
  console.log('✓ rapid open, close/reopen, stale activation and switching characters keep a single live picker');
} finally { await r.close(); }
