// Multiple clean browser contexts spend much of each run waiting for
// delayed layout changes. Overlap that wait, not the probes themselves.
export function contextLimit({ requested, ci, cpus, memory }) {
  const override = Number(requested);
  if (override) return Math.min(8, Math.max(1, Math.floor(override)));
  const cores = Math.max(1, Math.floor(cpus || 1));
  // Keep the conservative local default for software WebGL, and for
  // workers with little headroom. A user-provided --jobs always wins.
  if (!ci || cores < 2 || !(memory >= 6 * 1024 ** 3)) return Math.min(3, cores);
  return cores >= 4 && memory >= 10 * 1024 ** 3 ? 6 : 5;
}

// Visit different pages before the next combination of the same page.
// Retain the original full-site index, including when --pages is in use.
export function rotateCases(pages, combinations, makeJob) {
  const groups = pages.map(page => combinations(page.index));
  const count = groups.reduce((max, list) => Math.max(max, list.length), 0);
  const jobs = [];
  for (let i = 0; i < count; i++) {
    groups.forEach((group, n) => {
      if (i < group.length) jobs.push(makeJob(pages[n], group[i]));
    });
  }
  return jobs;
}

// Each job is taken once. Failures are recorded by the caller and
// remaining pages still run, so one broken page cannot hide another.
export async function drain(jobs, limit, run) {
  let next = 0;
  const size = Math.min(limit, jobs.length);
  await Promise.all(Array.from({ length: size }, async () => {
    while (next < jobs.length) await run(jobs[next++]);
  }));
}
