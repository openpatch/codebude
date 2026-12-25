// The report of a test run: how many tests passed, a bar with one part per test, and what each test printed or what went wrong.
const element = (name, className, text) => {
  const node = document.createElement(name);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};

export class Report {
  #rows = new Map(); #title; #box; #text;

  /** `tests`: [{ suite, test, name }] in the order they run. */
  constructor(box, tests, text) {
    this.#box = box;
    this.#text = text;
    this.#title = element("div", "title");
    this.#title.role = "status";
    const bar = element("div", "segments"), list = element("ol", ""), several = new Set(tests.map(t => t.suite)).size > 1;
    bar.ariaHidden = "true";
    let suite = null;
    for (const t of tests) {
      if (several && t.suite !== suite) list.append(element("li", "suite", (suite = t.suite).replace(/^.*\./, "")));
      const segment = element("span", ""), row = element("li", "test"), head = element("div", "head"), status = element("span", "status"), icon = element("span", "sign"), body = element("div", "body");
      icon.ariaHidden = "true";
      head.append(icon, element("span", "name", t.name), status);
      body.hidden = true;
      row.append(head, body);
      bar.append(segment);
      list.append(row);
      const entry = {
        ...t, body, state: "pending", message: null,
        set: state => {
          entry.state = row.dataset.state = segment.dataset.state = state;
          status.textContent = text.testStates[state];
        },
      };
      entry.set("pending");
      this.#rows.set(t.suite + "#" + t.test, entry);
    }
    box.replaceChildren(this.#title, bar, list);
    this.#count();
  }

  get results() { return [...this.#rows.values()].map(({ suite, test, name, state, message }) => ({ suite, test, name, state, message })); }

  /** The test that runs now: the first one without a result. */
  get #current() { return [...this.#rows.values()].find(r => r.state === "pending" || r.state === "running"); }

  next() {
    this.#current?.set("running");
    this.#count();
  }

  /** What the running test prints. */
  print(text, kind) {
    const row = this.#current;
    if (!row) return false;
    let last = row.body.querySelector("pre:last-child");
    if (last?.className !== kind) row.body.append(last = element("pre", kind));
    if (last.textContent.length < 20000) last.append(text);
    row.body.hidden = false;
    return true;
  }

  /** `state`: "passed", "failed" (an assertion) or "error" (anything else). `more`: nodes below the message. */
  result(suite, test, state, message = null, more = []) {
    const row = this.#rows.get(suite + "#" + test);
    if (!row) return;
    row.set(state);
    row.message = message;
    if (message !== null) {
      const box = element("div", "message", message || this.#text.testStates[state]);
      box.append(...more);
      row.body.append(box);
      row.body.hidden = false;
    }
    this.next();
  }

  /** Tests that did not run are marked as such. */
  end() {
    for (const row of this.#rows.values()) if (row.state === "pending" || row.state === "running") row.set("stopped");
    this.#count();
  }

  #count() {
    const states = [...this.#rows.values()].map(r => r.state), passed = states.filter(s => s === "passed").length, open = states.filter(s => s === "pending" || s === "running").length;
    this.#box.dataset.state = open ? "running" : passed === states.length ? "passed" : "failed";
    this.#title.textContent = open ? this.#text.testRunning(states.length - open + 1, states.length) : passed === states.length ? this.#text.allPassed(passed) : this.#text.testsPassed(passed, states.length);
  }
}
