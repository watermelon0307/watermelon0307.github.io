// Keep frontend and SQL identical. Never changes a database.
import { readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { planets, tags, listing } from '../../os/social/stars/catalog.mjs';
const filename = new URL('../../supabase/migrations/20270317_warmth_interests.sql', import.meta.url);
const src = readFileSync(filename, 'utf8');
assert(!listing.includes('$stars$'));
assert.equal(planets.length, 20);
assert.equal(planets.flatMap((p) => p.sections).length, 250);
assert.equal(tags.size, planets.flatMap((p) => p.tags).length);
for (const p of planets) {
  assert.match(p.id, /^[a-z]+$/);
  assert(p.name && p.title && p.prompt && p.about && p.icon && Number.isInteger(p.hue));
  for (const t of p.tags) assert(t.label.trim() === t.label && t.label.length > 0 && t.section);
}
const seed =
  '-- BEGIN generated interests\n' +
  [
    'do $seed$',
    'declare line_ text; a text[]; world text; raw text:=$stars$' + listing + '$stars$;',
    'begin',
    ' foreach line_ in array string_to_array(raw,chr(10)) loop',
    "   a:=string_to_array(line_,'|');",
    "   if left(line_,1)='@' then",
    '     world:=substr(a[1],2);',
    '     insert into warmth_stars.planets(id,category,title,about,symbol,topic,prompt,hue,approved)',
    '       values(world,a[2],a[3],a[4],a[5],a[6],a[7],a[8]::int,true)',
    '       on conflict(id) do update set title=excluded.title,about=excluded.about,category=excluded.category,',
    '         symbol=excluded.symbol,topic=excluded.topic,prompt=excluded.prompt,hue=excluded.hue;',
    '   else',
    '     insert into warmth_stars.catalog(id,planet,section,label)',
    "       select world||'/'||t,world,a[1],t from unnest(string_to_array(a[2],'、')) t",
    '       on conflict(id) do update set section=excluded.section;',
    '   end if;',
    ' end loop;',
    'end $seed$;',
    '-- END generated interests',
  ].join('\n');
const expected = src.replace(/-- BEGIN generated interests[\s\S]*?-- END generated interests/, () => seed);
assert(expected.includes(seed));
if (process.argv.includes('--write')) writeFileSync(filename, expected);
else assert(src === expected, 'Rebuild the SQL seed before deployment');
console.log(
  'PASS 20 categories · 250 sections · ' +
    tags.size +
    ' classified tags · ' +
    new Set([...tags.values()].map((t) => t.label)).size +
    ' distinct names',
);
