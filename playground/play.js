// The test page: the IDE with examples to choose from.
import "/ide/codebude-ide.js";

const ide = document.querySelector("codebude-ide"), select = document.getElementById("examples");
const examples = await (await fetch("/examples.json")).json();

const groups = Map.groupBy(Object.keys(examples), name => name.split("/")[0]);
for (const [label, names] of groups) {
  const group = document.createElement("optgroup");
  group.label = label;
  group.append(...names.map(name => new Option(name.split("/")[1], name)));
  select.append(group);
}

function open(name) {
  select.value = name;
  ide.open(examples[name]);
}
select.onchange = () => open(select.value);
open(Object.keys(examples)[0]);

/** For the scripts next to this file. */
window.play = {
  ide, open, names: Object.keys(examples),
  $: id => ide.shadowRoot.getElementById(id),
  get state() { return ide.state; },
  run: () => ide.run(),
  test: () => ide.test(),
  stop: () => ide.stop(),
  set: (file, text) => ide.setFile(file, text),
  breakpoint: (file, line) => ide.setBreakpoints({ [file]: [line] }),
};
