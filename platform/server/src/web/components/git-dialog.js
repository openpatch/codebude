/** The address for git, and the keys it logs in with. `p.words`: what is different for another repository than the library; `p.repository`: its name. */
export function gitDialog(p, keys) {
  const { make, button, repository = "library" } = p, T = { ...p.T, ...p.words }, address = new URL(`git/${repository}.git`, p.addressOf("home")), list = make("ul", { className: "keys" }), fresh = make("div", { role: "status" });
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
    ...step(T.gitKey, form, fresh, list), ...step(T.gitClone, copied(`git clone ${address.href} ${repository === "library" ? "codebude" : `codebude-${repository}`}`), make("p", { className: "soft", textContent: T.gitPassword })),
    ...step(T.gitFolders, make("pre", { textContent: T.gitTree }), make("p", { className: "soft", textContent: T.gitPush }))) });
}
