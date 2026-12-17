// node tools/perf-test/stream-compare.mjs before-*.json -- after-*.json
// Pool samples, not precomputed percentiles. No messages or account keys.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const args = process.argv.slice(2), split = args.indexOf("--");
assert.ok(split > 0 && split < args.length - 1, "Pass baseline files, -- and candidate files");
function summarize(values) {
  assert.ok(values.every(ms=>Number.isFinite(ms) && ms>=0),"Invalid timing sample");
  const a = values.toSorted((a,b) => a-b);
  if (!a.length) return {n:0};
  const rank = p => a[Math.ceil(a.length * p) - 1];
  return {n:a.length,p50:rank(.5),p95:rank(.95),p99:rank(.99),max:a.at(-1)};
}
// A long animation frame (LoAF) and an rAF gap measure different things.
// Attribute by start time only. A script may span multiple UI phases.
function phases({marks, frames, gaps, supported}) {
  const edges = ["typing", "scrolling", "settling", "finishing", "settled"];
  const out = {};
  for (const [i, name] of edges.slice(0,-1).entries()) {
    const from = marks[name], to = marks[edges[i+1]];
    assert.ok(Number.isFinite(from) && Number.isFinite(to) && to >= from);
    const inPhase = entry => entry.t >= from && entry.t < to;
    const late = gaps.filter(inPhase);
    const slow = frames.filter(inPhase);
    const worst = slow.reduce((prev,f) => prev && prev.ms >= f.ms ? prev : f, null);
    const script = worst?.scripts.reduce((prev,s) => prev && prev.ms >= s.ms ? prev : s, null);
    out[name] = {
      elapsedMs:to-from, over33point5:late.length,
      largestGapOver33point5Ms:late.reduce((max,s) => Math.max(max,s.ms),0) || null,
      longAnimationFrames:supported ? slow.length : null,
      longestAnimationFrameMs:worst?.ms ?? null,
      longestScriptInThatFrame:script ? {
        source:/^[a-z0-9_.-]+\.m?js$/i.test(script.source) ? script.source : null,
        offset:script.offset, durationMs:script.ms, forcedLayoutMs:script.forced,
      } : null,
    };
  }
  return out;
}
let environment;
function compare(paths) {
  const runs = paths.map(file => JSON.parse(readFileSync(file,"utf8")));
  for (const d of runs) {
    const setup = {browser:d.browser, cpuThrottle:d.cpuThrottle, gesturesMode:d.gesturesMode};
    assert.ok(setup.browser && setup.cpuThrottle >= 1 && setup.gesturesMode, "Missing browser, CPU rate or input mode");
    environment ??= setup;
    assert.deepEqual(setup, environment, "Mismatched performance test conditions");
    assert.equal(d.count, 10000);
    assert.equal(d.inputs.length, 62);
    assert.equal(d.check.length, 5);
    assert.ok(d.check.every(c => c.same && c.rows === 1) && d.idle);
    assert.deepEqual(d.errors, []);
    assert.ok(d.frames.length && d.storage && d.timeline);
    // Per-run numbers are shown next to the pooled sample. Reject an
    // incomplete export or a summary copied from a different recording.
    for(const [samples,report] of [[d.frames,d.frame],[d.inputs,d.input]]){
      const {n,...stats}=summarize(samples);
      assert.deepEqual(report,{count:n,...stats},"Run summary disagrees with individual timings");
    }
    assert.ok(d.timeline.marks.committed >= d.timeline.marks.finishing);
    assert.equal(d.timeline.gaps.length, d.frames.filter(x=>x>33.5).length);
    assert.equal(d.over33,d.timeline.gaps.length);
  }
  const frames = runs.flatMap(d => d.frames);
  const timing = key => summarize(runs.flatMap(d => d.storage[key] ?? []));
  return {
    environment,
    runs: runs.map(d => ({
      frames:d.frame, input:d.input, longTasks:d.long, mounted:d.maxMounted, over33point5:d.over33,
      phases:phases(d.timeline),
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
