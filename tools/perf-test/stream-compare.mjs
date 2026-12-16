// node tools/perf-test/stream-compare.mjs before-*.json -- after-*.json
// Pool samples, not precomputed percentiles. No messages or account keys.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const args = process.argv.slice(2), split = args.indexOf("--");
assert.ok(split > 0 && split < args.length - 1, "Pass baseline files, -- and candidate files");
function summarize(values) {
  const a = values.toSorted((a,b) => a-b);
  if (!a.length) return {n:0};
  const rank = p => a[Math.ceil(a.length * p) - 1];
  return {n:a.length,p50:rank(.5),p95:rank(.95),p99:rank(.99),max:a.at(-1)};
}
function compare(paths) {
  const runs = paths.map(file => JSON.parse(readFileSync(file,"utf8")));
  for (const d of runs) {
    assert.equal(d.count, 10000);
    assert.equal(d.inputs.length, 62);
    assert.equal(d.check.length, 5);
    assert.ok(d.check.every(c => c.same && c.rows === 1) && d.idle);
    assert.deepEqual(d.errors, []);
    assert.ok(d.frames.length && d.storage && d.timeline);
  }
  const frames = runs.flatMap(d => d.frames);
  const timing = key => summarize(runs.flatMap(d => d.storage[key] ?? []));
  return {
    runs: runs.map(d => ({
      frames:d.frame, input:d.input, mounted:d.maxMounted, over33point5:d.over33,
      finalizationMs:d.timeline.marks.committed-d.timeline.marks.finishing,
      saved:d.check.length, workerCommits:d.storage.commits?.length ?? 0,
    })),
    frames:summarize(frames), input:summarize(runs.flatMap(d => d.inputs)),
    over33point5:frames.filter(x=>x>33.5).length, over50:frames.filter(x=>x>50).length,
    sqliteExport:timing("snapshots"), foregroundPut:timing("puts"),
    postMessageOnly:timing("dispatch"), workerCommit:timing("commits"),
  };
}
console.log(JSON.stringify({before:compare(args.slice(0,split)),after:compare(args.slice(split+1))},null,2));
