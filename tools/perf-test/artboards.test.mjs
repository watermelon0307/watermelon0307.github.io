import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as art from '../../theme-studio/boards.mjs';
import * as home from '../../theme-studio/home-scenes.mjs';
import {frameStyle} from '../../theme-studio/scene.mjs';
import {createOfficialThemes,forkTheme,validateDocument} from '../../theme-studio/core.mjs';
import {CommandHistory} from '../../theme-studio/history.mjs';
import {exportWarmthTheme,inspectWarmthTheme} from '../../theme-studio/package.mjs';

const registry=JSON.parse(readFileSync(new URL('../../design-system/theme-index.json',import.meta.url)));
const themes=createOfficialThemes(registry),base=themes['liquid-aurora'];
const draft=forkTheme(base,'test-motion','新增動態桌布'),project={...draft,artboards:[{kind:'old-format',id:'keep-my-data'}]};
const {createBoard,validateBoard,pose,layer,recordKey,dropKey}=art;
for(const format of Object.keys(art.FORMATS)){
  for(const template of Object.keys(art.PALETTES)){
    const b=createBoard(format,'test',template);
    assert.equal(b.format,format);
    for(const l of b.layers){
      for(let step=-25;step<125;step+=.5){
        const v=pose(l,step,b.smooth);
        assert.deepEqual(v,pose(l,step+100,b.smooth));
        assert.match(frameStyle(v).transform,/^translate\([^()a-z]+\) rotate\([-0-9.]+deg\) scale\([0-9.]+\)$/);
        for(const [field,[lo,hi]] of Object.entries(art.FIELDS))assert.ok(v[field]>=lo&&v[field]<=hi);
      }
    }
  }
}
const board=createBoard('phone','<靜物>','paper');
let l=layer('sun','light',20,22,10,0,100,{x:60,alpha:0});
assert.equal(pose(l,25).x,40);
assert.equal(pose(l,75).x,40);
assert.equal(pose(l,12.5).x,26.25);
assert.equal(pose(l,12.5,false).x,30);
const altered=recordKey(l,25,{y:-100});
assert.equal(altered.keys[1].x,40);
assert.equal(altered.keys[1].y,-40);
assert.deepEqual(dropKey(altered,25),l);
assert.throws(()=>dropKey(l,0));
for(let i=1;i<=14;i++)l=recordKey(l,i,{size:i*3});
assert.equal(l.keys.length,16);
assert.throws(()=>recordKey(l,16));
assert.equal(recordKey(l,10,{size:16}).keys[10].size,16);
assert.throws(()=>recordKey(l,0,{alpha:NaN}));
assert.throws(()=>recordKey(l,0,{time:20}));
const boards=[board,art.duplicate(board,'desktop','第二張'),art.duplicate(board,'phone','第三張')];
assert.throws(()=>art.replaceBoards(base,boards));
assert.throws(()=>art.replaceBoards(project,boards,0xffffffff));
const next=art.replaceBoards(project,boards);
assert.equal(next.revision,project.revision+1);
assert.deepEqual(art.boardsOf(next),boards);
assert.deepEqual(next.artboards[0],project.artboards[0]);
assert.deepEqual(art.boardsOf(project),[]);
assert.throws(()=>art.replaceBoards(project,[board,board]));
assert.throws(()=>art.replaceBoards(project,Array.from({length:9},()=>createBoard('tablet','test'))));
const history=new CommandHistory(project);
history.execute('New artwork',next);
assert.deepEqual(history.undo().artboards,project.artboards);
assert.deepEqual(history.redo().artboards,next.artboards);
const bytes=(await exportWarmthTheme(next)).bytes;
const imported=await inspectWarmthTheme(bytes,{themes});
assert.deepEqual(JSON.parse(JSON.stringify(imported.document.artboards)),next.artboards);
for(const mutate of [
  b=>b.version++, b=>b.layers=[], b=>b.layers.push(b.layers[0]), b=>b.layers[0].keys.reverse(),
  b=>b.layers[0].keys[0].alpha=137, b=>b.layers[0].keys[0].at=1, b=>b.layers[0].keys[0].size=1,
  b=>b.layers[0].shape='other', b=>b.layers[0].fill='constructor', b=>b.palette.sky='red',
  b=>b.palette.sky='#FFEEFF; background:red', b=>b.title='x\nz', b=>b.title='x'.repeat(37),
  b=>b.layers[0].css='opacity:1', b=>b.layers[0].keys[0].y=5.1, b=>b.duration=100000,
  b=>b.ink='none', b=>b.format='toString', b=>b.smooth=1,b=>b.id='has spaces'
]){
  const copy=structuredClone(next);
  mutate(copy.artboards[1]);
  assert.throws(()=>validateBoard(copy.artboards[1]));
  assert.equal(validateDocument(copy,{themes}).valid,false);
  await assert.rejects(exportWarmthTheme(copy));
}
const {palette}=board;
assert.deepEqual(art.parsePalette(art.paletteCSS(palette),palette),palette);
assert.deepEqual(art.parsePalette(' --horizon: #abcdEF',palette),{...palette,horizon:'#ABCDEF'});
for(const css of ['', '--sky: url(https://example.invalid)', '--sky:#000000;--sky:#000000',
  '--sky:#000', ' --sky: #000000 !important;', '--x:#010203','--shade:inherit','--sky:#010203;*{}']){
  assert.throws(()=>art.parsePalette(css,palette));
}
const store=new Map(),storage={getItem:key=>store.get(key)??null,setItem:(k,v)=>store.set(k,v),removeItem:key=>store.delete(key)};
const wall='warmth.wallpaper',expected=home.snapshot(storage);
storage.setItem(wall,'original:private');
await assert.rejects(home.publish(expected,[board],storage),{code:'CONFLICT'});
const before=home.snapshot(storage);
const both=home.homeSelection(boards,boards[2].id,true);
assert.deepEqual(both,[boards[2],boards[1]]);
assert.deepEqual(home.homeSelection(boards,board.id,false),[board]);
const stored=await home.publish(before,both,storage),data=home.read(stored);
assert.ok(!stored.includes('第三張')&&!stored.includes('private')&&!stored.includes('keep-my-data'));
assert.equal(data.boards.length,2);
assert.equal(data.base,await home.fingerprint(before.wall));
assert.equal(art.pick(data.boards,'desktop').id,boards[1].id);
assert.equal(art.pick(data.boards,'tablet').id,boards[2].id);
assert.equal(art.targetFormat(320,700),'phone');
assert.equal(art.targetFormat(820,1180),'tablet');
assert.equal(art.targetFormat(1440,900),'desktop');
assert.throws(()=>home.read(stored.slice(4)));
assert.throws(()=>home.read(JSON.stringify({...data,boards})));
await assert.rejects(home.publish(before,null,storage),{code:'CONFLICT'});
await assert.rejects(home.publish(home.snapshot(storage),boards,storage));
assert.equal(storage.getItem(home.SETTING),stored);
await home.publish(home.snapshot(storage),null,storage);
assert.deepEqual(home.snapshot(storage),before);
console.log('✓ 9 compositions, sampled motion, limits, legacy preservation, undo, package, palette and Home conflict handling');
