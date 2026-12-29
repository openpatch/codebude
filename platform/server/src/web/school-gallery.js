// The gallery: what teachers have made public; and the studio of each class, where its students show their projects first.
import { createElement } from "react";
import { withChanges } from "./standalone/codebude-files.js";
import { loadIde } from "./lib/ide-lib.js";
import { decodeProject, encodeProject } from "./lib/server-store.js";
import { Gallery } from "./pages/gallery";
import { addressOf, root } from "./routes";

export class SchoolGallery {
  /** @type {import("./school-desk.js").Desk} */ #desk;
  /** `desk`: what school.js lends. */
  constructor(desk) { this.#desk = desk; }

  /** `studio`: only what is in it. */
  async draw(studio = "") {
    const { make } = this.#desk.app, T = this.#desk.T, get = (search, from) => this.#desk.call("GET", "gallery?" + new URLSearchParams({ ...studio ? { studio } : {}, search, from })), found = await get("", 0);
    this.#desk.shownName = found.studio?.name ?? "";
    const s = found.studio;
    if (s?.isClosed) {
      const password = this.#desk.input({ type: "password", required: true, autocomplete: "off", maxLength: 200 }), problem = make("p", { className: "problem", role: "alert" });
      return [make("div", { className: "title" }, make("h1", { textContent: s.name }), make("a", { className: "back", href: addressOf("gallery"), textContent: T.toGallery })), make("form", { className: "login", onsubmit: async e => {
        e.preventDefault();
        problem.textContent = "";
        try {
          await this.#desk.call("POST", `studios/${s.id}/open`, { password: password.value });
          this.#desk.draw();
        } catch (e) {
          if (e.code === "session") return this.#desk.again();
          problem.textContent = this.#desk.words(e.code);
          password.select();
        }
      } }, make("p", { textContent: T.studioClosed }), this.#desk.labelled({ label: T.password }, password), problem, make("button", { className: "main", textContent: T.enter }))];
    }
    return [createElement(Gallery, {
      ...this.#desk.galleryLabels(), initial: found, guest: this.#desk.isGuest, student: this.#desk.isStudent,
      search: (text, from) => this.#desk.attempt(() => get(text, from)),
      edit: () => this.#editStudio(s),
      remove: async () => {
        if (await this.#desk.ask({ title: T.deleteStudio.replace(" …", ""), text: T.deleteStudioText(s.name), ok: T.remove })) await this.#desk.attempt(async () => {
          await this.#desk.call("DELETE", `studios/${s.id}`);
          await this.#desk.app.go(addressOf("gallery"));
        });
      },
    })];
  }
  /** Makes or changes a studio; returns its id. */
  async #editStudio(studio = null) {
    const T = this.#desk.T, v = await this.#desk.ask({ title: (studio ? T.editStudio : T.newStudio).replace(" …", ""), ok: T.save, fields: [{ id: "name", label: T.name, value: studio?.name ?? "", maxLength: 60 }, { id: "text", label: T.studioText, type: "area", rows: 3, value: studio?.text ?? "" }, { id: "password", label: studio?.isPrivate ? T.newStudioPassword : T.studioPassword, type: "text", autocomplete: "off", minLength: 4, maxLength: 200 }, ...studio?.isPrivate ? [{ id: "isOpen", label: T.noPassword, type: "checkbox" }] : []] });
    if (v && studio) {
      // an empty field changes nothing
      if (v.isOpen) v.password = "";
      else if (!v.password) delete v.password;
    }
    if (v) await this.#desk.attempt(async () => {
      const made = studio ? await this.#desk.call("PATCH", `studios/${studio.id}`, v) : await this.#desk.call("POST", "studios", v);
      await this.#desk.app.go(addressOf("studios", studio?.id ?? made.id));
    });
  }

  /** One project: its name, what it is about, and Run. */
  async drawExhibit(id) {
    await loadIde();
    const { make } = this.#desk.app, T = this.#desk.T, e = await this.#desk.call("GET", `gallery/${id}`), project = decodeProject(e.content), player = document.createElement("codebude-ide");
    this.#desk.shownName = e.name;
    player.setAttribute("layout", "player");
    player.setAttribute("name", e.name);
    player.setAttribute("lang", this.#desk.app.language);
    player.setAttribute("theme", this.#desk.app.theme);
    if (project.libraries) player.setAttribute("libraries", project.libraries.join(" "));
    player.open({ files: project.files, assets: Object.fromEntries(Object.entries(project.assets).map(([p, a]) => [p, typeof a === "string" ? new URL(a, root).href : a])) });
    const poster = make("button", { type: "button", slot: "poster", className: "poster", title: T.run, onclick: () => player.run() }, e.picture ? make("img", { src: e.picture, alt: "" }) : "", make("span", { className: "play", ariaHidden: "true" }));
    poster.disabled = true;
    this.#desk.ready(player).then(() => { poster.disabled = false; });
    player.append(poster);
    return [
      make("div", { className: "title" }, make("h1", { textContent: e.name }), e.state !== "accepted" && e.class ? make("a", { className: "back", href: addressOf("studios", e.class.id), textContent: T.studioOf(e.class.name) }) : make("a", { className: "back", href: addressOf("gallery"), textContent: T.toGallery })),
      e.state !== "accepted" && (e.isMine || e.mayDecide) && make("p", { className: "notice", textContent: e.mayDecide && e.isUpdate && e.state === "new" ? T.isUpdate : e.state === "new" ? T.onlyClass(e.class?.name) : T.exhibitStates[e.state] + (e.note ? ` ${e.note}` : "") }),
      make("div", { className: "stage-place" }, player),
      make("p", { className: "words", textContent: e.text }),
      make("p", { className: "soft" }, `${e.author ? `${T.by(this.#desk.nameOf(e.user, e.author))} · ` : ""}${new Intl.DateTimeFormat(this.#desk.app.language, { dateStyle: "medium" }).format(e.time)}`, ...e.studios.flatMap(s => [" · ", make("a", { href: addressOf("studios", s.id), textContent: s.name })])),
      e.mayDecide ? await this.#decision(e) : e.isMine && make("p", { className: "actions" }, this.#desk.button(T.takeOut, () => this.#takeOut(e))),
    ];
  }
  async #takeOut(e) {
    const T = this.#desk.T;
    if (await this.#desk.ask({ title: T.takeOut.replace(" …", ""), text: T.takeOutText(e.name), ok: T.remove })) await this.#desk.attempt(async () => {
      await this.#desk.call("DELETE", `gallery/${e.id}`);
      await this.#desk.app.go(addressOf("gallery"));
    });
  }
  /** For teachers, below the project: who sees it, and in which studios it is. */
  async #decision(e) {
    const { make } = this.#desk.app, T = this.#desk.T, { studios } = await this.#desk.call("GET", "gallery"), chosen = new Set(e.studios.map(s => s.id)), mine = studios.filter(s => !s.isClosed), isShown = e.state === "accepted";
    const box = make("div", { className: "choice-of-studios" }), tick = s => make("label", { className: "tick" }, make("input", { type: "checkbox", checked: chosen.has(s.id), onchange: x => { chosen[x.target.checked ? "add" : "delete"](s.id); } }), (s.isPrivate ? "🔒 " : "") + s.name);
    box.append(...mine.map(tick));
    const fresh = this.#desk.input({ placeholder: T.newStudio.replace(" …", ""), ariaLabel: T.newStudio.replace(" …", ""), maxLength: 60 }), save = (state, more = {}) => this.#desk.attempt(async () => {
      if (fresh.value.trim()) {
        const { id } = await this.#desk.call("POST", "studios", { name: fresh.value });
        chosen.add(id);
        box.append(tick({ id, name: fresh.value.trim() }));
        fresh.value = "";
      }
      const { id } = await this.#desk.call("PATCH", `gallery/${e.id}`, { ...state ? { state } : {}, studios: [...chosen], ...more });
      await this.#desk.app.go(addressOf("gallery", id), true);
      this.#desk.app.toast(state === "accepted" ? T.isAccepted : T.changesSaved); // the next page says it
    });
    const now = isShown || e.state === "returned" ? e.state : e.isDecided ? "new" : "", answers = {
      ...e.class ? { new: () => save("new") } : {}, accepted: () => save("accepted"),
      ...e.isMine ? {} : { returned: async () => {
        const v = await this.#desk.ask({ title: T.giveBack.replace(" …", ""), text: T.giveBackText, ok: T.giveBack.replace(" …", ""), fields: [{ id: "note", label: T.why, type: "area", rows: 3 }] });
        if (v) await save("returned", { note: v.note });
      } },
    };
    return make("section", { className: "deciding" }, make("h2", { textContent: T.whoSeesIt }), e.task && make("p", { className: "notice", textContent: T.fromTask(e.task) }) || "",
      make("div", { className: "decision", role: "group", ariaLabel: T.whoSeesIt }, ...Object.keys(answers).map(state => make("button", { type: "button", className: state, ariaPressed: String(state === now), onclick: answers[state] }, make("b", { textContent: T.shownTo[state][0] }), make("small", { textContent: T.shownTo[state][1] })))),
      make("div", { className: "fields narrow" }, make("div", {}, make("span", { textContent: T.inStudios }), box, fresh, make("small", { className: "soft", textContent: T.whoSees }))),
      make("p", { className: "actions" }, ...isShown ? [this.#desk.button(T.save, () => save(), "main")] : [], this.#desk.button(T.seeCode, () => this.#desk.app.openProject({ id: "", name: e.name, ...decodeProject(e.content), changes: null, isLoose: true })), this.#desk.button(T.takeOut, () => this.#takeOut(e))));
  }

  /** From the menu of a project. */
  async askFor(project) {
    const { make, ide } = this.#desk.app, T = this.#desk.T;
    await ide.save();
    await this.#desk.store.flush();
    const list = await this.#desk.attempt(() => this.#desk.call("GET", `projects/${project.id}/gallery`));
    if (!list) return;
    const last = list[0], isShown = list.some(e => e.state === "accepted"), shot = await ide.picture();
    // to which class it is shown first; the one of a task is known
    const classes = this.#desk.isStudent && !project.task ? await this.#desk.attempt(() => this.#desk.call("GET", "classes")) ?? [] : [], group = this.#desk.input({ options: classes.map(c => ({ value: c.id, text: c.name })) });
    const name = this.#desk.input({ value: last?.name ?? project.name, maxLength: 60, required: true }), text = this.#desk.input({ type: "area", rows: 4, value: last?.text ?? "", maxLength: 2000, placeholder: T.aboutHint });
    const state = last && make("p", { className: "notice" }, last.state === "accepted" ? T.exhibitStates.accepted : last.state === "new" ? T.onlyClass() : T.exhibitStates[last.state] + (last.note ? ` ${last.note}` : ""), " ", make("a", { href: addressOf("gallery", last.id), textContent: T.look, onclick: () => document.querySelector("dialog").close("") }));
    const isDone = await this.#desk.app.dialog({
      title: T.askTitle, text: this.#desk.isStudent ? T.askText : T.putText, ok: last || isShown ? T.update : T.put,
      content: make("div", { className: "fields" }, state ?? "", this.#desk.labelled({ label: T.name }, name), this.#desk.labelled({ label: T.about }, text), classes.length > 1 ? this.#desk.labelled({ label: T.toClass }, group) : "", shot ? make("img", { className: "shot", src: shot, alt: T.pictureOf }) : make("p", { className: "soft", textContent: T.noShot })),
    });
    if (!isDone) return;
    await this.#desk.attempt(async () => {
      const { files, assets } = withChanges(project, ide.changes), hidden = new Set(project.hidden ?? []), mine = o => Object.fromEntries(Object.entries(o).filter(([p]) => !hidden.has(p)));
      const { state } = await this.#desk.call("POST", `projects/${project.id}/gallery`, { name: name.value.trim() || project.name, text: text.value, picture: shot, ...group.value ? { class: group.value } : {}, content: encodeProject({ files: mine(files), assets: mine(assets), libraries: project.libraries }) });
      this.#desk.app.toast(state === "new" ? T.asked : T.isAccepted);
    });
  }
}
