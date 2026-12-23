// 檔案：企劃角色的個人檔案。左邊一條很高的羅馬字，照片衝出右上角，名字印在裁開的紙條上壓住照片；裡面是一頁一頁的資料表。
// 沒有照片的時候，羅馬字自己站滿整張海報。
import { h, css } from '../../social/kit.mjs';
import { fit, widthOf } from '../render.mjs';
await css(import.meta.url, './araku.css');

const EN = { intro: 'PROFILE', about: 'ABOUT ME', bars: 'INTERESTS', works: 'WORKS', oshi: 'FAVORITES', make: 'CREATION', oc: 'ORIGINAL', art: 'GALLERY', folio: 'PORTFOLIO', song: 'PLAYLIST', seek: 'CONTACT', bounds: 'BOUNDARY', quote: 'WORDS', qa: 'Q & A', resume: 'HISTORY', games: 'GAME ID', chars: 'CHARACTERS', talk: 'VOICE', links: 'LINKS', now: 'NOW', like: 'LIKES', traits: 'PERSONALITY' };
/** 大字用的羅馬字：自己寫的 → 帳號 → 名字本來就是英文就用名字 → 用途 */
const roman = (card, p) => { const ok = (s) => /^[\x20-\x7e\u00c0-\u024f]{2,}$/.test(s) && s; return (ok(p.v('roman').trim()) || ok(p.v('at').replace(/^[@＠]/, '').split(/[._\d]/)[0]) || ok(p.name) || { oc: 'ORIGINAL', anime: 'OTAKU', game: 'PLAYER', creator: 'CREATOR' }[card.purpose] || 'PROFILE').toUpperCase().slice(0, 16); };

export default {
  accent: '#8E2F3C', papers: ['#EFEBE3', '#212024'],
  build(card, p) {
    const face = p.portrait(), pic = p.bg || face, rm = roman(card, p), len = widthOf(rm), at = p.v('at');
    // 沒有照片時羅馬字最寬 148，右邊的字從它旁邊開始排，不會疊在一起
    const big = Math.round(Math.min(pic ? 104 : 164, (pic ? 452 : 440) / (len * 1.02))), left = pic ? 96 : Math.max(96, Math.round(big * .84) + 40), line = p.v('line'), two = widthOf(line) > (338 - left) / 14.5, size = fit(p.name, pic ? 218 : 336 - left, 66, 24);
    const id = at && p.raw('at', 'p.at', /^[@＠]/.test(at) ? at : '@' + at);
    const foot = typeof card.look?.opt?.foot === 'string' ? card.look.opt.foot : 'ANGEL.NET', facts = p.block('facts');
    return {
      cover: [
        p.bg && h('div.ak-photo', { key: 'bg', style: { '--dim': p.dim } }, p.shot(p.bg, { key: 'b' + p.bg })), !p.bg && face && h('div.ak-photo', { key: 'fc', class: card.look?.frame && 'fr' }, face),
        h('div.ak-roman', { key: 'rm', class: !pic && 'solo', 'aria-hidden': 'true', 'data-no-hans': '' }, h('b', { style: { fontSize: big + 'px' } }, rm)),
        h('div.ak-name', { key: 'nm', class: !pic && 'solo', style: pic ? null : { left: left + 'px' } }, p.bg && face && h('div.sm', face), h('div.pp', h('b.nm', { 'data-no-hans': '', data: { k: 'name' }, style: { fontSize: size + 'px' } }, p.name)), !pic && id),
        h('div.ak-low', { key: 'lo', class: [(line ? !(id && pic) && !two : true) && 'two', !pic && 'solo'], style: { marginLeft: left + 'px' } }, pic && id, p.text('line', 'p.ln'), p.tags('tags', { max: 6 }))
      ],
      inside: [
        facts && h('section.pc-b.facts', { key: 'facts', data: { b: 'facts' } }, facts),
        p.blocks().filter((b) => b.key !== 'facts').map((b) => h('section.pc-b', { key: b.key, data: { b: b.key } }, h('h3', h('i', { 'data-no-hans': '' }, EN[b.key]), h('span', b.title)), b.body)),
        h('p.ak-end', { key: 'end', 'data-no-hans': '' }, h('b', foot), h('span', 'PERSONAL PROFILE'))
      ]
    };
  }
};
