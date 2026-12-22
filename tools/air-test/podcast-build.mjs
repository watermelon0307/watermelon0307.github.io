// Static RSS and OPML over the published, authored series only. The output
// does not depend on the caller's machine, access tokens, profile or history.
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {storyList} from '../../os/air/letters.mjs';

const site='https://watermelon0307.github.io/';
const docs=site+'docs/';
const home=docs+'angel-fm-guide.html#podcast',feed=docs+'angel-fm-tide.xml';
const art=docs+'angel-fm-tide.png';
const title='潮線郵局 · ANGEL FM';
const synopsis='一張剪成小魚的車票，穿過海邊的郵局、山頂的氣象站和藏在圖書館裡的零號月台。每集三分多鐘，原創配樂和音效，中文 AI 合成配音。';
const catalog=[
  ['tide1','2026-12-20T22:06:55Z'],
  ['tide2','2026-12-21T00:42:59Z'],
  ['tide3','2026-12-21T02:57:58Z']
];
const list=storyList();
assert.deepEqual(list.map(s=>s.id),catalog.map(([id])=>id));
const root=new URL('../../',import.meta.url);
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const file=key=>new URL(key,root);
const artFile=await readFile(file('docs/angel-fm-tide.png'));
assert.equal(sha(artFile),'81fe29d475abb0e93d1e8847d874965123a95bf467e33e0006042e0f85e0519c');
assert.equal(artFile.readUInt32BE(16),1600);
assert.equal(artFile.readUInt32BE(20),1600);
assert.equal(artFile[25],2);
assert(artFile.length<512000);
const esc=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'","&apos;");
async function publish(key,data){
  assert(/^angel-fm-[a-z-]+(?:\.chapters)?\.(?:xml|vtt|opml|json)$/.test(key));
  const url=file('docs/'+key);
  if(process.argv.includes('--write'))await writeFile(url,data);
  else assert.equal(await readFile(url,'utf8'),data,key+' must match the public catalog');
  console.log(key,Buffer.byteLength(data),sha(data).slice(0,10));
}
const date=i=>new Date(catalog[i][1]).toUTCString();
const stamp=ms=>new Date(ms).toISOString().slice(11,23);
const items=[];
for(const [i,s] of list.entries()){
  assert.equal(s.no,String(i+1).padStart(2,'0'));
  assert(i===0||catalog[i-1][1]<catalog[i][1]);
  assert(/^angel-fm-[a-z]+$/.test(s.slug)&&/^[a-z]+\.mp3$/.test(s.src));
  const mp3=await readFile(file('os/air/'+s.src));
  assert.equal(mp3.length,s.bytes);assert.equal(sha(mp3),s.sha);
  const link=docs+s.slug+'.html',audio=site+'os/air/'+s.src;
  const webvtt='WEBVTT\n\n'+s.cues.map(({from,to,text},n)=>{
    assert(!/[\r\n]|-->/.test(text)&&from>=0&&to>from&&to<=s.total);
    assert(!n||s.cues[n-1].to<=from);
    return (n+1)+'\n'+stamp(from)+' --> '+stamp(to)+'\n'+esc(text);
  }).join('\n\n')+'\n';
  const chapters={version:'1.2.0',title:s.title,chapters:s.chapters.map(c=>({
    startTime:c.from/1000,title:c.name
  }))};
  const chapFile=s.slug+'.chapters.json',vttFile=s.slug+'.vtt';
  await publish(vttFile,webvtt);
  await publish(chapFile,JSON.stringify(chapters,null,2)+'\n');
  const desc=esc(s.lead+'　'+s.voices+'。本集有 '+s.chapters.length+' 個章節，網頁提供逐句定位和離線收聽。');
  items.push(`    <item>
      <title>${esc(s.title)}</title>
      <link>${link}</link>
      <guid isPermaLink="true">${link}</guid>
      <pubDate>${date(i)}</pubDate>
      <description>${desc}</description>
      <enclosure url="${audio}" type="audio/mpeg" length="${mp3.length}"/>
      <itunes:duration>${s.total/1000}</itunes:duration>
      <itunes:episode>${i+1}</itunes:episode>
      <itunes:episodeType>full</itunes:episodeType>
      <itunes:explicit>false</itunes:explicit>
      <podcast:transcript url="${docs+vttFile}" type="text/vtt" language="zh-Hant" rel="captions"/>
      <podcast:chapters url="${docs+chapFile}" type="application/json+chapters"/>
    </item>`);
}
const xml=`<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:itunes="http://www.itunes.com/dtds/podcast-1.0.dtd" xmlns:podcast="https://podcastindex.org/namespace/1.0">
  <channel>
    <title>${esc(title)}</title>
    <link>${home}</link>
    <atom:link href="${feed}" rel="self" type="application/rss+xml"/>
    <description>${esc(synopsis)}</description>
    <language>zh-TW</language>
    <lastBuildDate>${date(list.length-1)}</lastBuildDate>
    <itunes:author>ANGEL FM</itunes:author>
    <itunes:type>serial</itunes:type>
    <itunes:category text="Fiction"><itunes:category text="Drama"/></itunes:category>
    <itunes:explicit>false</itunes:explicit>
    <itunes:image href="${art}"/>
${items.reverse().join('\n')}
  </channel>
</rss>
`;
const opml=`<?xml version="1.0" encoding="UTF-8"?>
<opml version="2.0">
  <head><title>ANGEL FM</title></head>
  <body>
    <outline type="rss" text="${esc(title)}" title="${esc(title)}" xmlUrl="${feed}" htmlUrl="${home}"/>
  </body>
</opml>
`;
await publish('angel-fm-tide.xml',xml);
await publish('angel-fm-tide.opml',opml);
