// The page with a teacher's tasks that belong to no class yet, and how to work on them with git.

/** `p`: what school.js lends. `git()` opens the dialog about git. */
export function libraryPage(p, { isAvailable, tasks }, git) {
  const { make, T, button } = p;
  const title = make("div", { className: "title" }, make("h1", { textContent: T.library }), make("div", { className: "actions" }, ...!isAvailable ? [] : [...tasks.length > 8 ? [make("input", { type: "search", className: "search", placeholder: T.searchTasks, ariaLabel: T.searchTasks, oninput: e => draw(e.target.value) })] : [], button(T.newTask, p.create, "main"), button(T.withGit, git)]));
  if (!isAvailable) return [title, make("p", { className: "notice", textContent: T.problems.git })];
  const list = make("div", { className: "library" }), none = make("p", { className: "soft" });
  const row = t => {
    const newer = t.uses.filter(u => u.isNewer).map(u => u.className);
    return make("li", {}, p.typeIcon(t.type), make("span", { className: "what" }, make("a", { href: p.addressOf("item", "", { path: t.path }), textContent: t.title }), make("small", { textContent: [t.path.split("/").at(-1), t.uses.length && T.usedIn([...new Set(t.uses.map(u => u.className))].join(", "))].filter(Boolean).join(" · ") }),
      ...t.problems.map(x => make("small", { className: "over", textContent: T.itemProblems[x.code](x.file, x.other) })), ...newer.length ? [make("small", { className: "over", textContent: T.olderIn([...new Set(newer)].join(", ")) })] : []),
      button(T.assign, async () => { if (await p.assign(t)) p.again(); }));
  };
  const draw = (wanted = "") => {
    const words = wanted.trim().toLowerCase(), found = tasks.filter(t => (t.title + " " + t.path + " " + p.typeName(t.type)).toLowerCase().includes(words));
    const groups = Map.groupBy(found.toSorted((a, b) => a.path.localeCompare(b.path, undefined, { numeric: true })), t => t.path.split("/").slice(0, -1).join("/"));
    list.replaceChildren(...[...groups].flatMap(([folder, inside]) => [make("h2", { textContent: folder || T.noFolder }), make("ul", {}, ...inside.map(row))]));
    none.textContent = found.length ? "" : tasks.length ? T.nothingFound : T.libraryEmpty;
  };
  draw();
  return [title, make("p", { className: "soft", textContent: T.libraryText }), list, none];
}

/** The address for git, and the keys it logs in with. */
export function gitDialog(p, keys) {
  const { make, T, button } = p, address = new URL("git/library.git", p.addressOf("home")), list = make("ul", { className: "keys" }), fresh = make("div", { role: "status" });
  address.username = "git";
  const copied = text => make("div", { className: "copied" }, make("code", { textContent: text }), button(T.copy, async () => {
    await navigator.clipboard.writeText(text);
    p.toast(T.isCopied);
  }));
  const draw = () => list.replaceChildren(...keys.map(k => make("li", {}, make("span", {}, make("b", { textContent: k.name }), make("small", { textContent: k.used ? T.keyUsed(p.time(k.used)) : T.keyUnused })), button(T.takeBack, () => p.attempt(async () => {
    await p.call("DELETE", `keys/${k.id}`);
    keys.splice(keys.indexOf(k), 1);
    draw();
  })))));
  const name = make("input", { placeholder: T.keyName, ariaLabel: T.keyName, maxLength: 60, onkeydown: e => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    add();
  } }), add = () => {
    if (name.value.trim()) p.attempt(async () => {
      const { key, ...row } = await p.call("POST", "keys", { name: name.value });
      keys.unshift({ ...row, used: null });
      name.value = "";
      draw();
      fresh.replaceChildren(make("p", { className: "notice" }, T.keyOnce, copied(key)));
    });
    else name.focus();
  }, form = make("div", { className: "new-key" }, name, button(T.newKey, add));
  draw();
  const step = (title, ...parts) => [make("h3", { textContent: title }), ...parts];
  return p.dialog({ title: T.withGit.replace(" …", ""), text: T.gitText, only: true, ok: T.close, content: make("div", { className: "git" },
    ...step(T.gitKey, form, fresh, list), ...step(T.gitClone, copied(`git clone ${address.href} codebude`), make("p", { className: "soft", textContent: T.gitPassword })),
    ...step(T.gitFolders, make("pre", { textContent: T.gitTree }), make("p", { className: "soft", textContent: T.gitPush }))) });
}
