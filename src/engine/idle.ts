/**
 * Work that can wait until the page is on the screen. One job at a time, whenever the browser has
 * nothing better to do, so no single one holds up a tap or a scroll.
 */
const jobs = new Set<() => void>();
let asked = false;

/** Safari has no requestIdleCallback. */
const later: (fn: () => void) => void =
  'requestIdleCallback' in window ? (fn) => window.requestIdleCallback(fn, { timeout: 300 }) : (fn) => window.setTimeout(fn, 40);

function next() {
  asked = false;
  const [job] = jobs;
  if (!job) return;
  jobs.delete(job);
  if (jobs.size) ask();
  job();
}
function ask() {
  if (asked) return;
  asked = true;
  later(next);
}

/** Runs `job` once, soon. Returns a way to call it off. */
export function whenIdle(job: () => void): () => void {
  jobs.add(job);
  ask();
  return () => {
    jobs.delete(job);
  };
}
