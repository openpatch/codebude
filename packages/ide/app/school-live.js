// A task while the class works on it: one tile for each student, always up to date.
const MINUTE = 6e4, QUIET = 5, GONE = 60, EVERY = 5000;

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

/** `p`: what school.js lends; `p.load()` asks again. */
export function livePage(p, found) {
  const { make, T } = p, chips = make("div", { className: "chips", role: "group", ariaLabel: T.live }), grid = make("div", { className: "live-grid" }), none = make("p", { className: "soft" }), kinds = ["open", "working", "quiet", "ready", "away", "new", "accepted"];
  let wanted = "", drawn = "";
  const draw = () => {
    const all = found.students.map(s => ({ ...s, state: stateOf(T, s, found.now), shown: p.nameOf(s) })).sort((a, b) => a.shown.localeCompare(b.shown, p.language, { numeric: true })), now = JSON.stringify([wanted, all]);
    // nothing flickers, and the focus stays, as long as nothing is different
    if (now === drawn) return;
    drawn = now;
    const focused = document.activeElement?.closest?.("[data-key]")?.dataset.key;
    chips.replaceChildren(...["", ...kinds].filter(k => !k || k === wanted || all.some(s => s.state.kind === k)).map(k => {
      const chip = make("button", { type: "button", ariaPressed: String(k === wanted), onclick: () => {
        wanted = k;
        draw();
      } }, k ? T.liveKinds[k] : T.wholeClass, " ", make("b", { textContent: k ? all.filter(s => s.state.kind === k).length : all.length }));
      chip.dataset.key = "chip " + k;
      return chip;
    }));
    const some = all.filter(s => !wanted || s.state.kind === wanted);
    grid.replaceChildren(...some.map(s => {
      const inside = [make("b", { textContent: s.shown }), make("span", { textContent: s.state.text }), ...s.work ? [progressOf(make, T, s.work)] : []], isIn = s.state.kind === "new" || s.state.kind === "accepted";
      const tile = make(s.work || isIn ? "a" : "div", { className: `tile ${s.state.kind}`, ...s.work || isIn ? { href: isIn ? p.addressOf("submissions", s.submission.id) : p.addressOf("work", `${found.id}/${s.id}`) } : {} }, ...inside);
      tile.dataset.key = s.id;
      return tile;
    }));
    none.textContent = !all.length ? T.noStudents : some.length ? "" : T.nothingFound;
    if (focused !== undefined) [...document.querySelectorAll("[data-key]")].find(e => e.dataset.key === focused)?.focus();
  };
  draw();
  const timer = setInterval(async () => {
    if (!grid.isConnected) return clearInterval(timer);
    if (document.hidden) return;
    try {
      const next = await p.load();
      lost.hidden = true;
      Object.assign(found, next);
      draw();
    } catch { lost.hidden = false; }
  }, EVERY), lost = make("p", { className: "notice", textContent: T.offline, hidden: true });
  return [
    make("div", { className: "title" }, make("h1", { textContent: found.title }), make("div", { className: "actions" }, make("a", { className: "back", href: p.addressOf("tasks", found.id), textContent: T.editTask }), make("a", { className: "back", href: p.addressOf("classes", found.class), textContent: found.className }))),
    make("p", { className: "soft", textContent: [T.liveText, found.due && T.until(p.time(found.due))].filter(Boolean).join(" · ") }), lost, chips, grid, none,
  ];
}
