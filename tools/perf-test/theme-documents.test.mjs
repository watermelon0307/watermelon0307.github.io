// Direct public APIs, identical registry for OS and the full editor.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {
  createOfficialThemes,compileTheme,contrastRatio,forkTheme,resolveTheme,updateToken,validateDocument
} from '../../theme-studio/core.mjs';
import {applyCompiledTheme} from '../../theme-studio/runtime-bridge.mjs';
import {desktopCss} from '../skin/desktop.mjs';

const read=p=>readFileSync(new URL('../../'+p,import.meta.url),'utf8');
const registry=JSON.parse(read('design-system/theme-index.json'));
const official=createOfficialThemes(registry);
const profiles=registry.themes.filter(e=>e.desktop);
const themes={themes:official};
const shell=read('warmth-os.js'), frame=read('os/bridge.js'), editor=read('os/Studio.dc.html');
const labels=read('os/i18n.js'), settings=read('os/settings-hub.js');
assert.deepEqual(profiles.map(e=>e.name),['Anime Glass','Y2K Silver','Darkroom','Pure White','Dear Diary','像素機','雜誌','膠囊','淨白']);
for(const id of ['warmth-original','mint-diary','strawberry-letter','midnight-dream','black-ribbon','liquid-aurora','neon-system','aether-grimoire']) assert.ok(official[id]);
assert.equal(desktopCss(profiles),read('design-system/desktop.css'));
assert.throws(()=>desktopCss([{...profiles[0],text:profiles[0].background}]));
for(const source of [frame,shell]) {
  assert.deepEqual(JSON.parse(source.match(/PROFILE_MODES = (\{.+\});/)[1]),Object.fromEntries(profiles.map(e=>[e.id,e.defaultMode])));
}
for(const entry of registry.themes) {
  const doc=official[entry.id];
  assert.ok(Object.isFrozen(doc));
  assert.ok(validateDocument(doc,themes).valid);
  const fork=forkTheme(doc,'test-'+doc.id);
  for(const mode of ['dark','light']){
    const resolved=resolveTheme(fork,{mode},themes);
    const compiled=compileTheme(resolved);
    assert.equal(resolved.mode,mode);
    assert.ok(!resolved.diagnostics.some(d=>d.severity==='error'));
    const vars=compiled.variables;
    assert.ok(contrastRatio(vars['--ink'],vars['--bg'])>=4.5,entry.id+' '+mode);
    if(!entry.desktop || mode!==entry.defaultMode) continue;
    assert.ok(editor.includes('["'+entry.id+'","'+entry.name+'"'));
    assert.ok(settings.includes(entry.id+": '"+entry.name+"'"));
    for(const key of [entry.id,entry.id+'.d']){
      const row=labels.split('\n').find(line=>line.includes("'tone."+key+"':"));
      assert.ok(row);
      for(const locale of ['zh-Hant','zh-Hans','ja','ko','en']) assert.ok(JSON.parse(row.slice(row.indexOf('{'),row.lastIndexOf('}')+1))[locale]);
    }
    assert.equal(vars['--accent'],entry.accent);
    assert.equal(vars['--bg'],entry.background);
    assert.equal(resolved.tokens['component.card.radius'],entry.desktop.radius);
    assert.equal(resolved.tokens['component.button.primary.radius'],entry.desktop.control);
    assert.equal(resolved.tokens['primitive.material.default'].blurPx,entry.desktop.blur);
    const override=updateToken(fork,'primitive.color.accent',{type:'color',value:'#8495AF'});
    assert.equal(doc.tokens.primitive['color.accent'].value,entry.accent);
    assert.equal(override.tokens.primitive['color.accent'].value,'#8495AF');
  }
}
const vars=new Map(), ops=[];
const root={style:{getPropertyValue:k=>vars.get(k),removeProperty(k){vars.delete(k);ops.push(k);},setProperty(k,v){ops.push(k);vars.set(k,String(v));}},dataset:{}};
const request=compileTheme(resolveTheme(official.darkroom,{},themes));
applyCompiledTheme(request,root);
ops.length=0;
applyCompiledTheme(request,root);
assert.deepEqual(ops,[]);
const delta={...request,variables:{...request.variables,'--ink':'#000000'}};
applyCompiledTheme(delta,root);
assert.deepEqual(ops,['--ink']);
console.log(Object.keys(official).length+' themes × 2 modes, contrast, selectors, localization, immutable forks and selective updates passed.');
