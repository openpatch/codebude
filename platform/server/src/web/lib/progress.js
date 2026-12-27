// A task while the class works on it: one tile for each student, always up to date.
const MINUTE = 6e4, QUIET = 5, GONE = 60;

/** { kind: "open" | "working" | "ready" (all tests pass, but it is not handed in) | "quiet" | "away" | "new" | "accepted", text } of a student at the server's time `now`. */
export function stateOf(T, { work, submission }, now) {
  // what is written after handing in is work again
  if (submission?.state === "accepted") return { kind: "accepted", text: T.states.accepted };
  if (submission?.state === "new" && !(work?.received > submission.time + 5000)) return { kind: "new", text: T.states.new };
  if (!work) return { kind: "open", text: T.states.open };
  const minutes = Math.floor((now - (work.received ?? 0)) / MINUTE), { progress } = work;
  if (minutes >= QUIET && progress?.all && progress.passed === progress.all && !(work.received > progress.at)) return { kind: "ready", text: T.isReady };
  return minutes < 1 ? { kind: "working", text: T.changedNow } : minutes < QUIET ? { kind: "working", text: T.changedBefore(minutes) } : minutes < GONE ? { kind: "quiet", text: T.quietFor(minutes) } : { kind: "away", text: T.notHere };
}
/** How many tests passed the last time. */
export function progressOf(make, T, { progress, received }) {
  if (!progress?.all) return make("small", { className: "soft", textContent: T.noTestsYet });
  const isOld = received > progress.at;
  return make("div", { className: `progress${isOld ? " old" : ""}`, title: isOld ? T.changedSince : "" }, make("span", { className: "bar", ariaHidden: "true" }, Object.assign(document.createElement("span"), { style: `width: ${100 * progress.passed / progress.all}%` })), make("small", { textContent: T.tests(progress) + (isOld ? ` · ${T.changedSince}` : "") }));
}
