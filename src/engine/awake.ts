/**
 * React wakes the ready-made page one section at a time, and a section can still change height as it
 * wakes. Anything that travels to a place on the page waits for the last one.
 */
const asleep = new Set<number>();
let begun = false;
const waiting: (() => void)[] = [];

export function putToSleep(count: number) {
  if (begun) return;
  begun = true;
  for (let i = 0; i < count; i++) asleep.add(i);
}
export function woke(i: number) {
  if (asleep.delete(i) && !asleep.size) waiting.splice(0).forEach((fn) => fn());
}
export function whenAwake(fn: () => void) {
  if (asleep.size) waiting.push(fn);
  else fn();
}
