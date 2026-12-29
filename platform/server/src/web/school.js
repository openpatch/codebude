import { createElement } from "react";
import { Login } from "./pages/login";
import { StudentOverview, TeacherOverview } from "./pages/overview";
import "./school.css";
// The app on a server (platform/server): the gallery for everybody; and with an account classes, tasks, handing in, answers.
// app.js stays in charge of projects and the IDE; this file draws the start page and the panel beside the IDE.
import { saveAs, withChanges, zip } from "./standalone/codebude-files.js";
import { ideLib, loadIde } from "./lib/ide-lib.js";
import { Problem, decodeProject, decodeSolution, encodeProject, located, serverStore, talkTo } from "./lib/server-store.js";
import { schoolWords } from "./school-words.js";
import { TYPES, hasEntry, hasSprites, isTutorial } from "./lib/types.js";
import { testTasks } from "./lib/unit-test.js";
import { addressOf, routeOf, root } from "./routes";
import { gitDialog } from "./components/git-dialog.js";
import { Admin } from "./pages/admin";
import { Classroom } from "./pages/classroom";
import { Library } from "./pages/library";
import { Collection, Collections } from "./pages/collections";
import { join, nameFor, openSources, portions, safe } from "./lib/collections.js";
import { Live } from "./pages/live";
import { progressOf, stateOf } from "./lib/progress.js";
import { Featured, Gallery } from "./pages/gallery";
import { browserStore } from "./lib/store.js";

const PATIENCE = 30000;
const wait = time => new Promise(done => setTimeout(done, time));

export class School {
  /** Nobody is logged in: projects stay in this browser, and of the gallery there is what everybody may see. */
  #isGuest = false;
  #sending = new Set(); #app; #api; #user = null; #server = { name: "" }; #store = null; #page = { name: "home" }; #entered = null; #login = "login"; #edit = null; #review = null; #class = null; #classes = null; #drawing = 0;
  /** `app`: what app.js lends, see there. */
  constructor(address, app) {
    this.#app = app;
    const talk = talkTo(new URL(address, document.baseURI));
    this.#api = (method, ...more) => {
      const answer = talk(method, ...more);
      if (method !== "GET") {
        this.#sending.add(answer);
        answer.catch(() => { }).finally(() => this.#sending.delete(answer));
      }
      return answer;
    };
    setInterval(() => { if (!this.#isGallery && (this.#page.name === "class" || this.isStudent && this.#user && !this.#user.fresh) && !this.#app.current && !document.hidden && !document.querySelector("dialog").open) this.draw(true); }, 30000);
    document.addEventListener("visibilitychange", async () => {
      if (!this.#store) return;
      if (document.hidden) {
        const review = this.#review;
        if (review?.isChanged) {
          review.isChanged = false;
          this.#call("PATCH", `submissions/${review.found.id}`, { feedback: review.feedback }, { keepalive: true }).catch(() => { review.isChanged = true; });
        }
        await this.#app.ide?.save();
        if (this.#marking?.ide === this.#app.ide) this.#marking.send().catch(() => { });
        this.#store.flush({ keepalive: true }).catch(() => { });
      } else {
        await this.#store.refresh(this.#app.current);
        if (this.#taskBox?.isConnected) this.#drawTask(this.#taskBox, this.#app.current);
        if (!this.#isGallery && !this.#app.current && !document.querySelector("dialog").open) this.draw(true);
      }
    });
    addEventListener("beforeunload", e => { if (this.#edit?.isChanged) e.preventDefault(); });
  }
  get #T() { return schoolWords[this.#app.language]; }
  /** Pages that are not drawn again by themselves: somebody may be playing. */
  get #isGallery() { return ["gallery", "studio", "exhibit"].includes(this.#page.name); }
  get hasAccount() { return !this.#isGuest; }
  get isStudent() { return this.#user?.role === "student"; }

  /** The store as soon as somebody is logged in; null for the one of this browser, which needs no account. */
  async enter() {
    const { settings } = this.#app;
    let found = null;
    try { found = await this.#api("GET", "me"); } catch (e) {
      if (e.code !== "offline") throw e;
      // without a connection, whoever was logged in here goes on with the copies on this device
      try { this.#user = JSON.parse(settings.get("user", "null")); } catch { }
    }
    if (found) {
      this.#server = found.server;
      this.#user = found.user;
      if (found.setup) this.#login = "setup";
    }
    const page = routeOf(location.href)?.name ?? "home";
    // whoever was logged in here wants to go on with that; other pages than these belong to accounts
    if (!this.#user && !found?.setup && ["home", "projects", "gallery"].includes(page) && settings.get("user", "null") === "null") {
      this.#isGuest = true;
      return null;
    }
    document.getElementById("start").hidden = false;
    while (!this.#user || this.#user.fresh) {
      const entered = new Promise(done => { this.#entered = done; });
      this.#app.look();
      await entered;
    }
    settings.set("user", JSON.stringify(this.#user));
    if (page === "login") history.replaceState(history.state, "", addressOf("home"));
    this.#store = await serverStore(this.#api, this.#user, {
      state: () => this.drawState(), blocked: () => { }, problem: code => code === "session" ? this.#again() : this.#app.toast(this.#words(code)),
      replaced: project => {
        if (this.#app.current !== project) return;
        this.#app.ide.storage = null; // or it would save its own state when it leaves
        this.#app.openProject(project);
      },
    });
    return this.#store;
  }
  /** Everything is with the server, or it takes too long; then it is sent from the next page. */
  async settle() {
    const review = this.#review;
    if (review?.isChanged) {
      await this.#call("PATCH", `submissions/${review.found.id}`, { feedback: review.feedback });
      review.isChanged = false;
    }
    await Promise.race([Promise.allSettled([this.#marking?.ide === this.#app.ide ? this.#marking.send() : null, ...this.#sending, this.#store?.flush()]), wait(3000)]);
  }
  get hasUnsavedTask() { return !!this.#edit?.isChanged; }

  leavePage() {
    this.#drawing++;
    this.#edit = this.#review = this.#work = this.#taskBox = this.#marking = null;
    this.#shownName = "";
    this.#page = { name: "home" };
  }

  /** Shows the page of an address. */
  async open({ name, id, query }) {
    const page = { home: "home", classes: "class", admin: "admin", gallery: id ? "exhibit" : "gallery", studios: "studio", library: "library", live: "live", collections: id ? "collection" : "collections" }[name];
    // the login is a page of its own, which is loaded
    if (name === "login" || this.#isGuest && !["home", "gallery"].includes(name)) return location.assign(addressOf(name, id));
    if (page) {
      this.#page = { name: page, id };
      return this.#app.showStart();
    }
    try {
      if (name === "tasks") await (this.isStudent ? this.#openTask(id) : this.#editTask(id));
      else if (name === "submissions") await this.#openReview(id);
      else if (name === "work") await this.#openWork(...id.split("/"));
      else if (name === "item" && query.has("path")) await this.#editItem(query.get("path"));
      else await this.#makeTask(name === "item" ? null : id, query.get("from") ?? "", query.get("title") ?? "");
    } catch (e) {
      if (!(e instanceof Problem)) console.error(e);
      return this.#app.showLost(this.#words(e.code));
    }
  }
  #words(code) { return this.#T.problems[code] ?? this.#T.problems.server; }
  /** Does something on the server and says what went wrong; then the answer is undefined. */
  async #try(job) {
    try { return await job(); } catch (e) {
      if (!(e instanceof Problem)) console.error(e);
      if (e.code === "session") this.#again();
      else this.#app.toast(this.#words(e.code));
    }
  }
  #call(...what) { return this.#store ? this.#store.call(...what) : this.#api(...what); }

  #isAsking = false;
  /** The session is over, the work goes on. */
  async #again() {
    if (this.#isAsking) return;
    this.#isAsking = true;
    const T = this.#T;
    for (let text = T.sessionText; ;) {
      const answer = await this.#ask({ title: T.login, text, ok: T.login, fields: [this.isStudent ? { id: "code", label: T.loginCode, autocomplete: "off" } : { id: "password", label: `${T.password} (${this.#user.name})`, type: "password", autocomplete: "current-password" }] });
      if (!answer) break;
      try {
        const { user } = await this.#api("POST", "login", this.isStudent ? answer : { name: this.#user.name, ...answer });
        // somebody else's code: that person gets a page of their own, the work here stays with its owner
        if (user.id !== this.#user.id) return location.reload();
        await this.#store.flush();
        if (!this.#app.current) location.reload();
        break;
      } catch (e) { text = this.#words(e.code); }
    }
    this.#isAsking = false;
  }

  // ---- who the students are: the server only knows "Otter 482", the real names stay in this browser
  get #names() { try { return JSON.parse(this.#app.settings.get(`names/${this.#user.id}`, "{}")) ?? {}; } catch { return {}; } }
  /** `changes`: { id: name, or "" to forget it } */
  #setNames(changes) {
    const names = this.#names;
    for (const id in changes) {
      const name = changes[id].replace(/[\s;"]+/g, " ").trim().slice(0, 80);
      if (name) names[id] = name;
      else delete names[id];
    }
    this.#app.settings.set(`names/${this.#user.id}`, JSON.stringify(names));
  }
  #nameOf(id, pseudonym) { return this.#names[id] ?? pseudonym; }
  async #nameList() {
    const { make } = this.#app, T = this.#T, { students, name } = this.#class, input = make("input", { type: "file", accept: ".csv,.txt,text/csv", hidden: true, onchange: async () => {
      const found = new Map((await input.files[0].text()).replace(/^\uFEFF/, "").split(/\r?\n/).map(line => line.split(/[;\t]/).map(x => x.trim().replace(/^"|"$/g, ""))).filter(l => l[1]).map(([real, pseudonym]) => [pseudonym.toLowerCase(), real]));
      const known = students.filter(s => found.get(s.name.toLowerCase()));
      this.#setNames(Object.fromEntries(known.map(s => [s.id, found.get(s.name.toLowerCase())])));
      document.querySelector("dialog").close("");
      this.#app.toast(T.namesLoaded(known.length));
      this.draw(true);
    } });
    await this.#app.dialog({ title: T.nameList.replace(" …", ""), text: T.nameListText, only: true, content: make("p", { className: "actions" }, this.#button(T.saveNames, () => {
      const names = this.#names;
      saveAs(new Blob(["\uFEFF" + students.map(s => `${names[s.id] ?? ""};${s.name}\r\n`).join("")], { type: "text/csv" }), `${name.replace(/[\\/:*?"<>|]+/g, " ")} – ${T.nameFile}.csv`);
    }), this.#button(T.loadNames, () => input.click()), input) });
  }

  // ---- parts
  /** `fields`: [{ id, label, type, value, options }] → { id: value }, or null. */
  async #ask({ title, text = "", fields = [], ok, only = false }) {
    const inputs = fields.map(f => [f, this.#input(f)]), box = this.#app.make("div", { className: "fields" }, ...inputs.map(([f, i]) => this.#labelled(f, i)));
    const shown = this.#app.dialog({ title, text, content: fields.length ? box : null, ok, only });
    inputs[0]?.[1].focus();
    return await shown ? Object.fromEntries(inputs.map(([f, i]) => [f.id, f.type === "checkbox" ? i.checked : i.value])) : null;
  }
  #input({ type = "text", value = "", options = null, ...more }) {
    const { make } = this.#app;
    delete more.label;
    delete more.id;
    if (options) return make("select", { ...more }, ...options.map(o => o.group ? make("optgroup", { label: o.group }, ...o.options.map(x => make("option", { value: x.value, textContent: x.text, selected: x.value === value }))) : make("option", { value: o.value, textContent: o.text, selected: o.value === value })));
    return type === "area" ? make("textarea", { rows: 8, ...more, value }) : make("input", { type, ...more, ...type === "checkbox" ? { checked: !!value } : { value } });
  }
  #labelled({ label, type }, input) { return type === "checkbox" ? this.#app.make("label", { className: "tick" }, input, label) : this.#app.make("label", {}, this.#app.make("span", { textContent: label }), input); }
  #button(textContent, onclick, className = "") { return this.#app.make("button", { type: "button", textContent, onclick, className }); }
  #time(value) { return new Intl.DateTimeFormat(this.#app.language, { dateStyle: "medium", timeStyle: "short" }).format(value); }
  // ---- the start page
  /** `isQuiet`: only new data, so that nothing flickers. */
  async draw(isQuiet = false) {
    const mine = ++this.#drawing, { make } = this.#app, T = this.#T;
    if (!this.#isGuest && (!this.#user || this.#user.fresh)) return this.#app.showShell({ name: this.#server.name || "Codebude", home: addressOf("home"), menuLabel: T.settings, entries: this.#app.lookEntries, T }, this.#drawLogin());
    const { name, id } = this.#page, isHere = page => page.name === name && String(page.id ?? "") === String(id ?? ""), link = (text, page, href) => ({ text, isActive: isHere(page), href });
    const show = (...parts) => {
      if (mine !== this.#drawing) return;
      const classes = this.isStudent || this.#isGuest ? [] : this.#classes ?? [], person = this.#user;
      this.#app.showShell({
        name: this.#server.name || "Codebude", home: addressOf("home"), user: person?.name ?? "", menuLabel: person ? T.menu : T.settings, T,
        login: person ? undefined : addressOf("login"), status: () => this.drawState(),
        nav: [
          { ...link(T.overview, { name: "home" }, addressOf("home")), icon: "home" },
          ...!classes.length ? [] : classes.length === 1 ? [{ ...link(classes[0].name, { name: "class", id: classes[0].id }, addressOf("classes", classes[0].id)), icon: "people" }]
            : [{ text: T.classesMenu, icon: "people", isActive: name === "class", entries: () => classes.map(c => ({ text: c.name, href: addressOf("classes", c.id), checked: isHere({ name: "class", id: c.id }) })) }],
          ...!person || this.isStudent ? [] : [{ ...link(T.library, { name: "library" }, addressOf("library")), icon: "library" }, { ...link(T.assets, { name: "collections" }, addressOf("collections")), isActive: ["collections", "collection"].includes(name), icon: "assets" }],
          { ...link(T.gallery, { name: "gallery" }, addressOf("gallery")), isActive: this.#isGallery, icon: "gallery" },
          ...person?.role === "admin" ? [{ ...link("Server", { name: "admin" }, addressOf("admin")), icon: "admin" }] : [],
        ],
        entries: !person ? this.#app.lookEntries : () => [{ label: person.name }, ...this.isStudent ? [] : [{ text: T.account, action: () => this.#changePassword() }], ...this.#app.lookEntries(), null, { text: T.logout, action: () => this.#logout() }],
      }, ...parts.filter(Boolean));
      this.drawState();
      const title = name === "admin" ? T.admin : name === "library" ? T.library : name === "collections" ? T.assets : name === "collection" ? this.#shownName : name === "live" ? this.#shownName : this.#isGallery ? this.#shownName || T.gallery : name === "class" && this.#classes?.find(c => String(c.id) === String(id))?.name;
      document.title = title ? `${title} – Codebude` : "Codebude";
    };
    try {
      // the navigation lists the classes; the start page asks for them itself
      if (!this.isStudent && !this.#isGuest && this.#page.name !== "home") this.#classes = await this.#call("GET", "classes");
      const { lost } = this.#app;
      show(lost && make("p", { className: "notice", textContent: lost }), ...await { home: () => this.#drawHome(), class: () => this.#drawClass(), admin: () => this.#drawAdmin(), library: () => this.#drawLibrary(), collections: () => this.#drawCollections(), collection: () => this.#drawCollection(id), live: () => this.#drawLive(), gallery: () => this.#drawGallery(), studio: () => this.#drawGallery(id), exhibit: () => this.#drawExhibit(id) }[this.#page.name]());
    } catch (e) {
      if (mine !== this.#drawing) return;
      if (e.code === "missing" && this.#page.name !== "home") {
        this.#page = { name: "home" };
        return this.#app.showLost(this.#words(e.code));
      }
      if (e.code === "session") this.#again();
      else if (!(e instanceof Problem)) throw e;
      if (isQuiet) return;
      show(make("p", { className: "notice", textContent: e.code === "offline" ? T.offline : this.#words(e.code) }), ...this.#page.name === "home" ? this.#app.projectParts(() => true) : [this.#button(T.back, () => this.#app.go(addressOf("home")))]);
    }
  }
  drawState() {
    const T = this.#T, text = !this.#store ? "" : !this.#store.isOnline ? T.savedOffline : this.#store.unsent ? T.unsent : T.sent;
    for (const e of document.querySelectorAll("#server-state, .menus .server")) {
      e.textContent = e.className.startsWith("server") && this.#app.current?.isLoose ? "" : text;
      e.classList.toggle("lost", !!this.#store && !this.#store.isOnline);
      e.title = this.#store && !this.#store.isOnline ? T.offline : "";
    }
  }

  #drawLogin() {
    const { make } = this.#app, T = this.#T, kind = this.#user?.fresh ? "fresh" : this.#login;
    return createElement(Login, {
      key: kind, T, kind, school: this.#server.name, needsOldPassword: kind === "fresh" && !this.#first,
      change: next => this.#showLogin(next), logout: () => this.#logout(),
      guest: () => {
        this.#app.settings.set("user", "null");
        location.assign(addressOf("home"));
      },
      submit: async values => {
        try {
          if (kind === "fresh") {
            await this.#api("POST", "password", { old: this.#first || values.old, password: values.password });
            this.#user = { ...this.#user, fresh: false };
          } else {
            const { user, server, code } = await this.#api("POST", kind === "teacher" ? "login" : kind, { ...values, language: this.#app.language });
            this.#user = user;
            this.#server = server;
            this.#first = user.fresh ? values.password : null;
            if (code) await this.#app.dialog({ title: T.pseudonymTitle, text: T.pseudonymText(user.name), only: true, content: make("p", { className: "pseudonym", textContent: code }) });
          }
          if (!this.#user.fresh) this.#first = null;
          this.#entered();
        } catch (e) {
          if (!(e instanceof Problem)) console.error(e);
          return this.#words(e.code);
        }
      },
    });
  }
  #first = null;
  #showLogin(kind) {
    this.#login = kind;
    this.draw();
  }
  async #logout() {
    if (!await this.mayLeave()) return;
    const T = this.#T;
    await this.#app.ide?.save();
    await this.#store?.flush();
    if (this.#store?.unsent && !await this.#ask({ title: T.logout, text: T.logoutUnsent, ok: T.logout })) return;
    const known = Object.keys(this.#names).length;
    if (known) {
      const v = await this.#ask({ title: T.logout, text: T.namesStay(known), fields: [{ id: "keep", label: T.keepNames, type: "checkbox", value: true }], ok: T.logout });
      if (!v) return;
      if (!v.keep) this.#app.settings.set(`names/${this.#user.id}`, "{}");
    }
    if (await this.#try(async () => {
      await this.#api("POST", "logout");
      return true;
    }) === undefined) return;
    // the next person at this computer finds nothing
    this.#app.settings.set("user", "null");
    await this.#store?.erase();
    this.#edit = this.#review = null;
    location.replace(addressOf("home"));
  }
  async #changePassword() {
    const T = this.#T;
    for (let text = ""; ;) {
      const v = await this.#ask({ title: T.account.replace(" …", ""), text, ok: T.save, fields: [{ id: "old", label: T.oldPassword, type: "password", autocomplete: "current-password" }, { id: "password", label: T.newPassword, type: "password", autocomplete: "new-password" }, { id: "repeat", label: T.repeat, type: "password", autocomplete: "new-password" }] });
      if (!v) return;
      if (v.password !== v.repeat) text = T.differ;
      else try {
        await this.#call("POST", "password", v);
        return this.#app.toast(T.passwordChanged);
      } catch (e) { text = this.#words(e.code); }
    }
  }

  #galleryLabels() {
    return { T: this.#T, nameOf: (id, author) => this.#nameOf(id, author) };
  }
  /** The page for everybody: what can be made here, and what others have made. */
  async #drawFront() {
    const found = await this.#api("GET", "gallery").catch(e => {
      if (!(e instanceof Problem)) console.error(e);
      return null; // the rest works without the server
    });
    const first = found?.items.length ? createElement(Featured, { ...this.#galleryLabels(), items: found.items }) : null;
    return this.#app.projectParts(() => true, { first });
  }
  #local = null;
  /** The projects of this browser, if there ever were any. */
  async #withoutAccount() {
    if (this.#local || await indexedDB.databases?.().then(all => !all.some(d => d.name === "codebude-app"), () => false)) return this.#local;
    return this.#local = await browserStore();
  }
  /** Projects that were made in this browser without an account: whoever is logged in chooses which ones to take along. */
  async #takeAlong(local, list) {
    const { make } = this.#app, T = this.#T, chosen = new Set(), box = make("div", { className: "fields" }, ...list.toSorted((a, b) => b.time - a.time).map(p => make("label", { className: "tick" }, make("input", { type: "checkbox", onchange: e => { chosen[e.target.checked ? "add" : "delete"](p); } }), `${p.name} · ${this.#time(p.time)}`)));
    if (!await this.#app.dialog({ title: T.takeAlong.replace(" …", ""), text: T.takeAlongText, content: box, ok: T.takeAlongOk }) || !chosen.size) return;
    let n = 0;
    for (const p of chosen) {
      const mine = await this.#app.adoptProject(p);
      await this.#store.flush();
      // it only leaves this browser when it is safe on the server
      if (mine.dirty) break;
      if (await this.#try(async () => {
        for (const v of (await local.versions(p.id)).reverse()) await this.#call("POST", `projects/${mine.id}/versions`, { name: v.name, time: v.time, changes: v.changes });
        await local.delete(p.id);
        return true;
      }) === undefined) break;
      n++;
    }
    if (n === chosen.size) this.#app.toast(T.tookAlong(n));
    this.draw();
  }
  async #drawHome() {
    if (this.#isGuest) return this.#drawFront();
    const local = await this.#withoutAccount(), list = (await local?.projects() ?? []).filter(p => !p.folder); // a folder stays where it is
    const more = list.length ? { more: { text: this.#T.takeAlong, action: () => this.#takeAlong(local, list) } } : {};
    const classes = this.#classes = await this.#call("GET", "classes");
    const props = { T: this.#T, classes, user: this.#user.name };
    if (!this.isStudent) {
      const { waiting } = await this.#call("GET", "gallery");
      return [createElement(TeacherOverview, { ...props, waiting: waiting.length, create: () => this.#newClass() }),
        ...this.#app.projectParts(() => true, more)];
    }
    const shown = new Set(classes.flatMap(c => c.tasks.map(t => t.id)));
    return [createElement(StudentOverview, { ...props, join: () => this.#join(), time: value => this.#time(value) }),
      ...this.#app.projectParts(p => !shown.has(p.task), more)];
  }
  async #join() {
    const T = this.#T, v = await this.#ask({ title: T.joinTitle, text: T.joinText, fields: [{ id: "code", label: T.code, autocomplete: "off" }], ok: T.joinTitle });
    if (v) await this.#try(async () => {
      this.#app.toast(T.joined((await this.#call("POST", "join", v)).class));
      this.draw();
    });
  }
  async #newClass() {
    const T = this.#T, v = await this.#ask({ title: T.newClass.replace(" …", ""), fields: [{ id: "name", label: T.className, maxLength: 60 }], ok: T.save });
    if (v) await this.#try(async () => this.#app.go(addressOf("classes", (await this.#call("POST", "classes", v)).id)));
  }

  // ---- the gallery: what teachers have made public; and the studio of each class, where its students show their projects first
  #shownName = "";
  /** `studio`: only what is in it. */
  async #drawGallery(studio = "") {
    const { make } = this.#app, T = this.#T, get = (search, from) => this.#call("GET", "gallery?" + new URLSearchParams({ ...studio ? { studio } : {}, search, from })), found = await get("", 0);
    this.#shownName = found.studio?.name ?? "";
    const s = found.studio;
    if (s?.isClosed) {
      const password = this.#input({ type: "password", required: true, autocomplete: "off", maxLength: 200 }), problem = make("p", { className: "problem", role: "alert" });
      return [make("div", { className: "title" }, make("h1", { textContent: s.name }), make("a", { className: "back", href: addressOf("gallery"), textContent: T.toGallery })), make("form", { className: "login", onsubmit: async e => {
        e.preventDefault();
        problem.textContent = "";
        try {
          await this.#call("POST", `studios/${s.id}/open`, { password: password.value });
          this.draw();
        } catch (e) {
          if (e.code === "session") return this.#again();
          problem.textContent = this.#words(e.code);
          password.select();
        }
      } }, make("p", { textContent: T.studioClosed }), this.#labelled({ label: T.password }, password), problem, make("button", { className: "main", textContent: T.enter }))];
    }
    return [createElement(Gallery, {
      ...this.#galleryLabels(), initial: found, guest: this.#isGuest, student: this.isStudent,
      search: (text, from) => this.#try(() => get(text, from)),
      edit: () => this.#editStudio(s),
      remove: async () => {
        if (await this.#ask({ title: T.deleteStudio.replace(" …", ""), text: T.deleteStudioText(s.name), ok: T.remove })) await this.#try(async () => {
          await this.#call("DELETE", `studios/${s.id}`);
          await this.#app.go(addressOf("gallery"));
        });
      },
    })];
  }
  /** Makes or changes a studio; returns its id. */
  async #editStudio(studio = null) {
    const T = this.#T, v = await this.#ask({ title: (studio ? T.editStudio : T.newStudio).replace(" …", ""), ok: T.save, fields: [{ id: "name", label: T.name, value: studio?.name ?? "", maxLength: 60 }, { id: "text", label: T.studioText, type: "area", rows: 3, value: studio?.text ?? "" }, { id: "password", label: studio?.isPrivate ? T.newStudioPassword : T.studioPassword, type: "text", autocomplete: "off", minLength: 4, maxLength: 200 }, ...studio?.isPrivate ? [{ id: "isOpen", label: T.noPassword, type: "checkbox" }] : []] });
    if (v && studio) {
      // an empty field changes nothing
      if (v.isOpen) v.password = "";
      else if (!v.password) delete v.password;
    }
    if (v) await this.#try(async () => {
      const made = studio ? await this.#call("PATCH", `studios/${studio.id}`, v) : await this.#call("POST", "studios", v);
      await this.#app.go(addressOf("studios", studio?.id ?? made.id));
    });
  }

  /** One project: its name, what it is about, and Run. */
  async #drawExhibit(id) {
    await loadIde();
    const { make } = this.#app, T = this.#T, e = await this.#call("GET", `gallery/${id}`), project = decodeProject(e.content), player = document.createElement("codebude-ide");
    this.#shownName = e.name;
    player.setAttribute("layout", "player");
    player.setAttribute("name", e.name);
    player.setAttribute("lang", this.#app.language);
    player.setAttribute("theme", this.#app.theme);
    if (project.libraries) player.setAttribute("libraries", project.libraries.join(" "));
    player.open({ files: project.files, assets: Object.fromEntries(Object.entries(project.assets).map(([p, a]) => [p, typeof a === "string" ? new URL(a, root).href : a])) });
    const poster = make("button", { type: "button", slot: "poster", className: "poster", title: T.run, onclick: () => player.run() }, e.picture ? make("img", { src: e.picture, alt: "" }) : "", make("span", { className: "play", ariaHidden: "true" }));
    poster.disabled = true;
    this.#ready(player).then(() => { poster.disabled = false; });
    player.append(poster);
    return [
      make("div", { className: "title" }, make("h1", { textContent: e.name }), e.state !== "accepted" && e.class ? make("a", { className: "back", href: addressOf("studios", e.class.id), textContent: T.studioOf(e.class.name) }) : make("a", { className: "back", href: addressOf("gallery"), textContent: T.toGallery })),
      e.state !== "accepted" && (e.isMine || e.mayDecide) && make("p", { className: "notice", textContent: e.mayDecide && e.isUpdate && e.state === "new" ? T.isUpdate : e.state === "new" ? T.onlyClass(e.class?.name) : T.exhibitStates[e.state] + (e.note ? ` ${e.note}` : "") }),
      make("div", { className: "stage-place" }, player),
      make("p", { className: "words", textContent: e.text }),
      make("p", { className: "soft" }, `${e.author ? `${T.by(this.#nameOf(e.user, e.author))} · ` : ""}${new Intl.DateTimeFormat(this.#app.language, { dateStyle: "medium" }).format(e.time)}`, ...e.studios.flatMap(s => [" · ", make("a", { href: addressOf("studios", s.id), textContent: s.name })])),
      e.mayDecide ? await this.#decision(e) : e.isMine && make("p", { className: "actions" }, this.#button(T.takeOut, () => this.#takeOut(e))),
    ];
  }
  async #takeOut(e) {
    const T = this.#T;
    if (await this.#ask({ title: T.takeOut.replace(" …", ""), text: T.takeOutText(e.name), ok: T.remove })) await this.#try(async () => {
      await this.#call("DELETE", `gallery/${e.id}`);
      await this.#app.go(addressOf("gallery"));
    });
  }
  /** For teachers, below the project: who sees it, and in which studios it is. */
  async #decision(e) {
    const { make } = this.#app, T = this.#T, { studios } = await this.#call("GET", "gallery"), chosen = new Set(e.studios.map(s => s.id)), mine = studios.filter(s => !s.isClosed), isShown = e.state === "accepted";
    const box = make("div", { className: "choice-of-studios" }), tick = s => make("label", { className: "tick" }, make("input", { type: "checkbox", checked: chosen.has(s.id), onchange: x => { chosen[x.target.checked ? "add" : "delete"](s.id); } }), (s.isPrivate ? "🔒 " : "") + s.name);
    box.append(...mine.map(tick));
    const fresh = this.#input({ placeholder: T.newStudio.replace(" …", ""), ariaLabel: T.newStudio.replace(" …", ""), maxLength: 60 }), save = (state, more = {}) => this.#try(async () => {
      if (fresh.value.trim()) {
        const { id } = await this.#call("POST", "studios", { name: fresh.value });
        chosen.add(id);
        box.append(tick({ id, name: fresh.value.trim() }));
        fresh.value = "";
      }
      const { id } = await this.#call("PATCH", `gallery/${e.id}`, { ...state ? { state } : {}, studios: [...chosen], ...more });
      await this.#app.go(addressOf("gallery", id), true);
      this.#app.toast(state === "accepted" ? T.isAccepted : T.changesSaved); // the next page says it
    });
    const now = isShown || e.state === "returned" ? e.state : e.isDecided ? "new" : "", answers = {
      ...e.class ? { new: () => save("new") } : {}, accepted: () => save("accepted"),
      ...e.isMine ? {} : { returned: async () => {
        const v = await this.#ask({ title: T.giveBack.replace(" …", ""), text: T.giveBackText, ok: T.giveBack.replace(" …", ""), fields: [{ id: "note", label: T.why, type: "area", rows: 3 }] });
        if (v) await save("returned", { note: v.note });
      } },
    };
    return make("section", { className: "deciding" }, make("h2", { textContent: T.whoSeesIt }), e.task && make("p", { className: "notice", textContent: T.fromTask(e.task) }) || "",
      make("div", { className: "decision", role: "group", ariaLabel: T.whoSeesIt }, ...Object.keys(answers).map(state => make("button", { type: "button", className: state, ariaPressed: String(state === now), onclick: answers[state] }, make("b", { textContent: T.shownTo[state][0] }), make("small", { textContent: T.shownTo[state][1] })))),
      make("div", { className: "fields narrow" }, make("div", {}, make("span", { textContent: T.inStudios }), box, fresh, make("small", { className: "soft", textContent: T.whoSees }))),
      make("p", { className: "actions" }, ...isShown ? [this.#button(T.save, () => save(), "main")] : [], this.#button(T.seeCode, () => this.#app.openProject({ id: "", name: e.name, ...decodeProject(e.content), changes: null, isLoose: true })), this.#button(T.takeOut, () => this.#takeOut(e))));
  }

  /** From the menu of a project. */
  async askGallery(project) {
    const { make, ide } = this.#app, T = this.#T;
    await ide.save();
    await this.#store.flush();
    const list = await this.#try(() => this.#call("GET", `projects/${project.id}/gallery`));
    if (!list) return;
    const last = list[0], isShown = list.some(e => e.state === "accepted"), shot = await ide.picture();
    // to which class it is shown first; the one of a task is known
    const classes = this.isStudent && !project.task ? await this.#try(() => this.#call("GET", "classes")) ?? [] : [], group = this.#input({ options: classes.map(c => ({ value: c.id, text: c.name })) });
    const name = this.#input({ value: last?.name ?? project.name, maxLength: 60, required: true }), text = this.#input({ type: "area", rows: 4, value: last?.text ?? "", maxLength: 2000, placeholder: T.aboutHint });
    const state = last && make("p", { className: "notice" }, last.state === "accepted" ? T.exhibitStates.accepted : last.state === "new" ? T.onlyClass() : T.exhibitStates[last.state] + (last.note ? ` ${last.note}` : ""), " ", make("a", { href: addressOf("gallery", last.id), textContent: T.look, onclick: () => document.querySelector("dialog").close("") }));
    const isDone = await this.#app.dialog({
      title: T.askTitle, text: this.isStudent ? T.askText : T.putText, ok: last || isShown ? T.update : T.put,
      content: make("div", { className: "fields" }, state ?? "", this.#labelled({ label: T.name }, name), this.#labelled({ label: T.about }, text), classes.length > 1 ? this.#labelled({ label: T.toClass }, group) : "", shot ? make("img", { className: "shot", src: shot, alt: T.pictureOf }) : make("p", { className: "soft", textContent: T.noShot })),
    });
    if (!isDone) return;
    await this.#try(async () => {
      const { files, assets } = withChanges(project, ide.changes), hidden = new Set(project.hidden ?? []), mine = o => Object.fromEntries(Object.entries(o).filter(([p]) => !hidden.has(p)));
      const { state } = await this.#call("POST", `projects/${project.id}/gallery`, { name: name.value.trim() || project.name, text: text.value, picture: shot, ...group.value ? { class: group.value } : {}, content: encodeProject({ files: mine(files), assets: mine(assets), libraries: project.libraries }) });
      this.#app.toast(state === "new" ? T.asked : T.isAccepted);
    });
  }

  // ---- a class
  #latest(task) { return this.#sorted().map(s => this.#class.submissions.find(x => x.task === task && x.user === s.id)).filter(Boolean); }
  #sorted() {
    const names = this.#names;
    return this.#class.students.toSorted((a, b) => (names[a.id] ?? a.name).localeCompare(names[b.id] ?? b.name, this.#app.language, { numeric: true }));
  }
  async #drawClass() {
    const T = this.#T, c = this.#class = await this.#call("GET", `classes/${this.#page.id}`), names = this.#names, again = job => () => this.#try(async () => {
      if (await job() !== false) this.draw(true);
    });
    const patch = change => again(() => this.#call("PATCH", `classes/${c.id}`, change));
    return [createElement(Classroom, {
      T, room: c, students: this.#sorted(), names, time: value => this.#time(value),
      create: () => this.#newTask(c.id), add: () => this.#addStudents(), student: s => this.#student(s),
      roster: () => this.#nameList(), download: () => this.#download(), remove: () => this.#deleteClass(),
      newCode: patch({ code: true }), toggle: patch({ open: !c.open }),
      rename: again(async () => {
        const v = await this.#ask({ title: T.rename.replace(" …", ""), fields: [{ id: "name", label: T.className, value: c.name, maxLength: 60 }], ok: T.save });
        return v ? this.#call("PATCH", `classes/${c.id}`, v) : false;
      }),
    })];
  }
  async #addStudents() {
    const T = this.#T, v = await this.#ask({ title: T.addStudents.replace(" …", ""), text: T.addStudentsText, fields: [{ id: "names", label: T.names, type: "area" }], ok: T.addStudents.replace(" …", "") }), lines = v?.names.split("\n").map(n => n.trim()).filter(Boolean) ?? [];
    // only how many there are goes to the server; a number alone makes accounts without names
    const names = lines.length === 1 && /^\d+$/.test(lines[0]) ? Array(Math.min(100, Number(lines[0]))).fill("") : lines;
    if (names.length) await this.#try(async () => {
      const list = await this.#call("POST", `classes/${this.#class.id}/students`, { count: names.length, language: this.#app.language });
      this.#setNames(Object.fromEntries(list.map((s, i) => [s.id, names[i]])));
      await this.#cards(list);
      this.draw(true);
    });
  }
  /** First passwords, once. */
  async #cards(list) {
    const { make } = this.#app, T = this.#T, address = addressOf("home"), names = this.#names;
    const table = make("div", { className: "passwords" }, ...list.map(s => make("div", {}, names[s.id] ? make("span", { textContent: names[s.id] }) : "", make("b", { textContent: s.name }), make("code", { textContent: s.code ?? s.password }), make("small", { textContent: address }))));
    await this.#app.dialog({ title: list[0].code ? T.codesTitle : T.cardsTitle, text: list[0].code ? T.codesText : T.cardsText, only: true, content: make("div", { className: "printed" }, table, make("p", { className: "actions" }, this.#button(T.print, () => print()), this.#button(T.copy, async () => {
      await navigator.clipboard?.writeText(list.map(s => `${names[s.id] ?? ""}\t${s.name}\t${s.code ?? s.password}`).join("\n"));
      this.#app.toast(T.copied);
    }))) });
  }
  async #student(s) {
    const { make } = this.#app, T = this.#T, base = `classes/${this.#class.id}/students/${s.id}`, close = () => document.querySelector("dialog").close("");
    const real = this.#input({ value: this.#names[s.id] ?? "", maxLength: 80, autocomplete: "off" });
    const isDone = await this.#app.dialog({ title: s.name, text: s.fresh ? T.neverSeen : T.lastSeen(this.#time(s.seen)), only: true, content: make("div", { className: "fields" }, this.#labelled({ label: T.realName }, real), make("p", { className: "actions" }, this.#button(T.newLoginCode, () => {
      close();
      this.#try(async () => this.#cards([await this.#call("POST", `${base}/code`)]));
    }), this.#button(T.removeStudent, async () => {
      close();
      if (await this.#ask({ title: T.removeStudent, text: T.removeStudentText(this.#nameOf(s.id, s.name)), ok: T.remove })) await this.#try(async () => {
        await this.#call("DELETE", base);
        this.#setNames({ [s.id]: "" });
        this.draw(true);
      });
    }))) });
    if (!isDone) return;
    this.#setNames({ [s.id]: real.value });
    this.draw(true);
  }
  async #deleteClass() {
    const T = this.#T, v = await this.#ask({ title: T.deleteClass.replace(" …", ""), text: T.deleteClassText(this.#class.name), fields: [{ id: "accounts", label: T.deleteAccounts, type: "checkbox" }], ok: T.deleteClass.replace(" …", "") });
    if (v) await this.#try(async () => {
      await this.#call("DELETE", `classes/${this.#class.id}${v.accounts ? "?accounts=1" : ""}`);
      if (v.accounts) this.#setNames(Object.fromEntries(this.#class.students.map(s => [s.id, ""])));
      await this.#app.go(addressOf("home"));
    });
  }
  async #download() {
    const T = this.#T, list = await this.#try(() => this.#call("GET", `classes/${this.#class.id}/submissions`));
    if (!list) return;
    if (!list.length) return this.#app.toast(T.downloadNone);
    const names = this.#names, safe = n => n.replace(/[\\/:*?"<>|\p{C}]+/gu, " ").replace(/^\.+/, "").trim() || "_", out = [], bytes = t => new TextEncoder().encode(t);
    for (const s of list) {
      const folder = `${safe(s.task)}/${safe(names[s.user] ? `${names[s.user]} (${s.student})` : s.student)}/${new Date(s.time).toISOString().slice(0, 16).replace(/[T:]/g, "-")}`, { files, assets } = withChanges(decodeProject(s), s.changes);
      for (const [p, t] of Object.entries(files)) out.push([`${folder}/${p}`, bytes(t)]);
      for (const [p, a] of Object.entries(assets)) if (a instanceof Uint8Array) out.push([`${folder}/${p}`, a]);
      const about = [this.#time(s.time), T.states[s.state], s.results && T.tests(s.results), s.feedback?.text, ...(s.feedback?.comments ?? []).map(c => `${T.commentText(c.file, c.line)}: ${c.text}`)].filter(Boolean);
      out.push([`${folder}/${safe(T.review)}.txt`, bytes(about.join("\n\n") + "\n")]);
    }
    saveAs(zip(out), `${safe(this.#class.name)}.zip`);
  }

  // ---- the server
  async #drawAdmin() {
    const T = this.#T, data = await this.#call("GET", "admin");
    const update = job => this.#try(async () => {
      if (await job() !== false) this.draw(true);
    });
    return [createElement(Admin, {
      T, data, user: this.#user.id, time: value => this.#time(value),
      rename: name => update(async () => {
        await this.#call("PATCH", "admin", { name });
        this.#server.name = name.trim();
      }),
      retain: months => update(() => this.#call("PATCH", "admin", { months })),
      reset: teacher => this.#try(async () => this.#cards([await this.#call("POST", `admin/teachers/${teacher.id}/password`)])),
      remove: teacher => update(async () => await this.#ask({ title: T.remove, text: T.deleteTeacherText(teacher.name), ok: T.remove })
        ? this.#call("DELETE", `admin/teachers/${teacher.id}`) : false),
      add: async () => {
        const v = await this.#ask({ title: T.addTeacher.replace(" …", ""), fields: [{ id: "name", label: T.name, maxLength: 60 }], ok: T.save });
        if (v) await update(async () => this.#cards([await this.#call("POST", "admin/teachers", v)]));
      },
    })];
  }

  // ---- collections of pictures, sounds and other files, which are copied into projects
  /** Where the IDE finds what there is to choose from in a project; null for the small library of the app. */
  assetsFor(project) { return !this.hasAccount ? null : `api/assets${project.task && this.isStudent ? `?task=${encodeURIComponent(project.task)}` : ""}`; }
  async #drawCollections() {
    return [createElement(Collections, { T: this.#T, collections: await this.#call("GET", "collections"), create: () => this.#newCollection(), remote: () => this.#newFromAddress(), git: () => this.#try(async () => {
      await this.#showGit(await this.#call("GET", "keys"), { repository: "assets", words: this.#T.gitAssets });
      this.draw(true);
    }), open: files => this.#openSources(files), send: async (places, isReplacing, progress) => {
      const into = [...Map.groupBy(places, p => p.collection)];
      let sent = 0, last;
      const isDone = await this.#try(async () => {
        const known = new Map((await this.#call("GET", "collections")).filter(c => c.canFill).map(c => [c.name, c.id]));
        for (const [name, some] of into) {
          last = known.get(name) ?? (await this.#call("POST", "collections", { name, type: some[0].type })).id;
          known.set(name, last);
          await this.#import(last, some, isReplacing, n => progress(sent + n));
          sent += some.length;
          this.#app.toast(this.#T.added(sent));
        }
        return true;
      });
      if (isDone && into.length === 1) this.#app.go(addressOf("collections", last));
      else this.draw(true); // some collections can be there even if not everything went well
      return !!isDone;
    } })];
  }
  #typeField(value) { return { id: "type", label: this.#T.collectionType, value, options: Object.entries(this.#T.collectionTypes).map(([value, text]) => ({ value, text })) }; }
  /** Copies what is new from the address that a collection comes from; `name` is said while it lasts. Resolves to what has been done. */
  async #refresh(id, name) {
    const at = `collections/${id}/update`, T = this.#T;
    let r = await this.#call("POST", at, { isStart: true, language: this.#app.language });
    while (!r.isDone) {
      this.#app.toast(T.copying(name, r.done, r.total));
      r = await this.#call("POST", at, {});
    }
    return r;
  }
  /** Collections from another server. */
  async #newFromAddress() {
    const T = this.#T, title = T.fromAddress.replace(" …", ""), v = await this.#ask({ title, text: T.fromAddressText, fields: [{ id: "address", label: T.address, type: "url", placeholder: "https://…/library.json", maxLength: 1000 }], ok: T.goOn });
    if (!v?.address.trim()) return;
    await this.#try(async () => {
      this.#app.toast(T.opening);
      const { address, collections } = await this.#call("POST", "remote", { address: v.address, language: this.#app.language }), mine = await this.#call("GET", "collections"), taken = new Set(mine.map(c => c.name.toLowerCase()));
      const isThere = c => mine.find(m => m.canFill && m.source === address && m.part === c.part), nameOf = c => {
        const name = nameFor(c.name) || T.assets;
        for (let n = 1; ; n++) if (!taken.has((n > 1 ? `${name.slice(0, 56)} ${n}` : name).toLowerCase())) return n > 1 ? `${name.slice(0, 56)} ${n}` : name;
      };
      const [only] = collections, isOne = collections.length === 1, said = await this.#ask({ title, text: T.foundThere(collections.length), ok: T.copyAssets, fields: isOne && !isThere(only) ? [{ id: "name", label: T.name, value: nameOf(only), maxLength: 60 }]
        : collections.map((c, n) => ({ id: String(n), label: `${c.name} (${T.fileCount(c.count)}${isThere(c) ? ", " + T.isThereAlready : ""})`, type: "checkbox", value: !isThere(c) })) });
      if (!said) return;
      const chosen = collections.filter((_, n) => isOne && "name" in said || said[n]), sum = { added: 0, changed: 0, removed: 0, failed: [] };
      let last;
      try {
        for (const c of chosen) {
          const name = said.name ?? nameOf(c);
          last = isThere(c)?.id ?? (await this.#call("POST", "collections", { name, type: c.type, source: address, part: c.part })).id;
          taken.add(name.toLowerCase());
          const r = await this.#refresh(last, c.name);
          for (const k of ["added", "changed", "removed", "failed"]) sum[k] = sum[k] instanceof Array ? [...sum[k], ...r[k]] : sum[k] + r[k];
        }
        if (chosen.length) this.#app.toast(T.refreshed(sum));
      } finally {
        if (chosen.length === 1 && last) await this.#app.go(addressOf("collections", last));
        else await this.draw(true);
      }
    });
  }
  async #newCollection() {
    const T = this.#T, v = await this.#ask({ title: T.newCollection.replace(" …", ""), text: T.newCollectionText, fields: [{ id: "name", label: T.name, maxLength: 60 }, this.#typeField("general")], ok: T.create });
    if (v) await this.#try(async () => this.#app.go(addressOf("collections", (await this.#call("POST", "collections", v)).id)));
  }
  async #drawCollection(id) {
    const T = this.#T, c = await this.#call("GET", `collections/${id}`), at = `collections/${id}`, update = job => this.#try(async () => {
      if (await job() !== false) this.draw(true);
    });
    /** Says whether it has been done. */
    const both = async job => await this.#try(async () => await job() !== false && (await this.draw(true), true)) ?? false;
    // in a general one, the folders are only folders
    const isFree = c.type !== "blocks", kindOf = path => isFree ? "" : path.split("/")[0];
    this.#shownName = c.name;
    return [createElement(Collection, {
      T, collection: c, isAdmin: this.#user.role === "admin",
      rename: () => update(async () => {
        const v = await this.#ask({ title: T.renameCollection.replace(" …", ""), fields: [{ id: "name", label: T.name, value: c.name, maxLength: 60 }, this.#typeField(c.type)], ok: T.save });
        return v ? this.#call("PATCH", at, v) : false;
      }),
      refresh: () => update(async () => {
        const r = await this.#refresh(id, c.name);
        this.#app.toast(T.refreshed(r));
      }),
      share: everybody => update(() => this.#call("PATCH", at, { everybody })),
      remove: () => this.#try(async () => {
        if (!await this.#ask({ title: T.deleteCollection.replace(" …", ""), text: T.deleteCollectionText(c.name, c.tasks), ok: T.remove })) return;
        await this.#call("DELETE", at);
        await this.#app.go(addressOf("collections"));
      }),
      open: files => this.#openSources(files),
      send: async (places, isReplacing, progress) => {
        const isDone = await this.#try(async () => (await this.#import(id, places, isReplacing, progress), true));
        await this.draw(true);
        return !!isDone;
      },
      change: item => update(async () => {
        const isSprite = item.path.endsWith("/"), dot = isSprite ? -1 : item.name.lastIndexOf("."), ending = dot > 0 ? item.name.slice(dot) : "";
        const v = await this.#ask({ title: T.changeAsset, fields: [{ id: "name", label: T.name, value: dot > 0 ? item.name.slice(0, dot) : item.name, maxLength: 80 }, { id: "topic", label: isFree ? T.assetFolder : T.assetTopic, value: item.topic, maxLength: 80 }], ok: T.save });
        if (!v || !safe(v.name)) return false;
        const to = join(kindOf(item.path), ...v.topic.split("/").map(safe), safe(v.name)) + (isSprite ? "/" : ending);
        return to !== item.path ? this.#call("POST", `${at}/change`, { move: [{ from: item.path, to }] }) : false;
      }),
      move: (items, from) => both(async () => {
        const topics = isFree ? new Set([from]) : new Set(items.map(i => i.topic)), v = await this.#ask({ title: (isFree ? T.moveFiles : T.moveAssets).replace(" …", ""), text: isFree ? T.moveFilesText(items.length) : T.moveAssetsText(items.length), fields: [{ id: "topic", label: isFree ? T.assetFolder : T.assetTopic, value: topics.size === 1 ? [...topics][0] : "", maxLength: 80 }], ok: T.save });
        if (!v) return false;
        const topic = v.topic.split("/").map(safe), move = items.map(({ path: from, name, below = "" }) => ({ from, to: join(kindOf(from), ...topic, below, name) + (from.endsWith("/") ? "/" : "") })).filter(m => m.from !== m.to);
        if (move.length) await this.#call("POST", `${at}/change`, { move });
      }),
      drop: items => both(async () => {
        if (!await this.#ask({ title: T.removeAssets.replace(" …", ""), text: T.removeAssetsText(items.length, items[0].name), ok: T.remove })) return false;
        await this.#call("POST", `${at}/change`, { remove: items.map(i => i.path) });
      }),
    })];
  }
  #openSources(files) { return openSources(files, { unzip: this.#app.unzip, readScratch: this.#app.readScratch }); }
  /** `places`: [{ path, source }] of an import. Without `isReplacing`, what is there stays. */
  async #import(id, places, isReplacing, progress) {
    const there = new Set(isReplacing ? [] : (await this.#call("GET", `collections/${id}`)).files.map(f => f.path)), files = places.filter(p => !there.has(p.path));
    await this.#sendAssets(id, files.map(({ path, source }) => [path, { length: source.size, read: source.read }]), n => progress(places.length - files.length + n));
  }
  /** `files`: [[path, bytes or { length, read() }]]; they are only read when it is their turn. */
  async #sendAssets(id, files, progress = () => { }) {
    let sent = 0;
    for (const some of portions(files)) {
      const assets = Object.fromEntries(await Promise.all(some.map(async ([p, x]) => [p, x.read ? await x.read() : x])));
      await this.#call("POST", `collections/${id}/files`, { files: Object.fromEntries(Object.entries(encodeProject({ files: {}, assets }).assets).map(([p, a]) => [p, a.data])) });
      sent += some.length;
      progress(sent);
    }
    this.#app.toast(this.#T.added(files.length));
  }

  // ---- beside the IDE
  /** The panel for what is open, or null. */
  panel(project) {
    const { make } = this.#app;
    if (project !== this.#edit?.project) this.#edit = null;
    if (project !== this.#review?.project) this.#review = null;
    if (project !== this.#work?.project) this.#work = null;
    if (!this.#edit && !this.#review && !this.#work && !(project.task && this.isStudent)) return null;
    const box = make("aside", { id: "panel" });
    if (this.#edit) this.#drawEdit(box);
    else if (this.#review) this.#drawReview(box);
    else if (this.#work) this.#drawWork(box);
    else this.#drawTask(box, project);
    return box;
  }
  /** Asks before a task that is not saved is left. */
  async mayLeave() {
    const T = this.#T;
    if (!this.#edit?.isChanged) return true;
    if (!await this.#ask({ title: T.editTask, text: T.unsaved, ok: T.leave })) return false;
    this.#edit.isChanged = false;
    return true;
  }
  #ready(ide) { return ide.state.ready ? Promise.resolve() : new Promise(done => ide.addEventListener("codebude-ready", done, { once: true })); }
  /** Everything that can be checked: the unit tests, and how close a drawing is to its template. null if there is nothing, undefined if it did not end. */
  async #test(ide, project = null) {
    const units = !project || ideLib().hasTests({ ...project.files, ...project.changes?.files, ...ide.files }, project.libraries) ? await this.#runTests(ide) : null, T = this.#T;
    if (units === undefined) return undefined;
    await this.#ready(ide);
    const drawn = await Promise.race([ide.compare(), wait(PATIENCE)]);
    if (!drawn) return drawn === null ? units : undefined;
    return [...units ?? [], { suite: "", test: "template", name: T.likeTemplate, state: drawn.isSolved ? "passed" : "failed", message: T.closeness(drawn.score, drawn.pass) }];
  }
  /** The results of all tests, null without tests, undefined if they did not end. */
  async #runTests(ide) {
    await this.#ready(ide);
    while (ide.isConnected && ide.state.busy) await wait(100);
    let done;
    const finished = new Promise(resolve => { done = e => resolve(e.detail.tests); });
    ide.addEventListener("codebude-tests", done);
    ide.addEventListener("codebude-end", done);
    try {
      let result = Promise.race([finished, wait(PATIENCE)]);
      await ide.test();
      if (ide.state.errors) return [{ suite: "", test: "", name: "", state: "error", message: ide.state.status }];
      return Array.isArray(result = await result) ? result : undefined;
    } finally {
      ide.removeEventListener("codebude-tests", done);
      ide.removeEventListener("codebude-end", done);
      if (ide.state.running) ide.stop();
    }
  }
  /** The way to a comment, which stands in the code. */
  #comment(c, onTick = null) {
    const { make } = this.#app, T = this.#T, { file, line } = c.now ?? c;
    return make("div", { className: `comment${c.isDone ? " done" : ""}` }, this.#button(T.commentText(file, line), () => this.#app.ide.showComment(c), "link"), make("p", { textContent: c.text }),
      c.isDone ? make("p", { className: "soft" }, `✓ ${T.commentDone}`, ...onTick ? [" · ", this.#button(T.notDone, () => onTick(c), "link")] : []) : "");
  }
  #marking = null;
  /** The newest answer stands in the student's code. What becomes of its comments goes to the server: where they are, and which are done. */
  #markComments(ide, answer) {
    const box = this.#app.make("div", {}), draw = () => box.replaceChildren(...ide.comments.map(c => this.#comment(c, () => tick(c.id))));
    const marks = () => Object.fromEntries(ide.comments.map(c => [c.id, { ...c.now, isDone: !!c.isDone }]));
    if (this.#marking?.ide !== ide) {
      const mine = this.#marking = { ide, id: null, sent: "", timer: 0, draw: null, send: async () => {
        clearTimeout(mine.timer);
        const now = JSON.stringify(marks());
        if (!mine.id || now === mine.sent) return;
        const before = mine.sent;
        mine.sent = now;
        try { await this.#call("PATCH", `submissions/${mine.id}/marks`, { marks: JSON.parse(now) }, { keepalive: true }); } catch (e) {
          mine.sent = before; // with the next change
          throw e;
        }
      } };
      ide.addEventListener("codebude-comments", () => {
        mine.draw?.();
        this.#try(mine.send);
      });
      ide.addEventListener("codebude-change", () => {
        clearTimeout(mine.timer);
        mine.timer = setTimeout(() => {
          mine.draw?.();
          mine.send().catch(e => console.warn("Codebude:", e));
        }, 1500);
      });
    }
    const mine = this.#marking, tick = id => {
      ide.comments = ide.comments.map(c => c.id === id ? { ...c, isDone: false } : c);
      draw();
      this.#try(mine.send);
    };
    ide.canTick = true;
    ide.comments = answer?.feedback.comments ?? [];
    mine.draw = draw;
    if (mine.id !== answer?.id) Object.assign(mine, { id: answer?.id ?? null, sent: JSON.stringify(marks()) });
    draw();
    return box;
  }

  // ---- a task, for a student
  async #openTask(id) {
    const { projects } = this.#app, known = projects.find(p => p.task === id);
    if (known) return this.#app.openProject(known);
    const task = await this.#call("GET", `tasks/${id}`), project = { id: `task-${id}`, name: task.title, task: id, base: task.base, changes: null, time: Date.now(), versioned: Date.now(), folder: null, rev: 0, ...decodeProject(task) };
    projects.push(project);
    await this.#store.put(project);
    await this.#app.openProject(project);
  }
  #taskBox = null;
  #telling = null;
  #work = null;
  async #drawTask(box, project) {
    await loadIde(); // the task's text is markdown, and its checks need the IDE
    this.#taskBox = box;
    const { make } = this.#app, T = this.#T, ide = this.#app.ide;
    let task, list;
    try { [task, list] = await Promise.all([this.#call("GET", `tasks/${project.task}`), this.#call("GET", `tasks/${project.task}/submissions`)]); } catch (e) {
      if (e.code === "session") this.#again();
      return box.replaceChildren(make("h2", { textContent: project.name }), make("p", { className: "soft", textContent: e.code === "missing" ? T.gone : this.#words(e.code) }));
    }
    if (this.#telling !== ide) {
      this.#telling = ide;
      // for the live view of the teacher; what does not arrive is not worth a word
      const now = { passed: 0, all: 0, isLike: null }, tell = async () => {
        try {
          await ide.save();
          await this.#store.flush();
          await this.#call("POST", `tasks/${task.id}/progress`, { passed: now.passed + (now.isLike ? 1 : 0), all: now.all + (now.isLike === null ? 0 : 1) });
        } catch (problem) { console.warn("Codebude:", problem); }
      };
      ide.addEventListener("codebude-tests", e => {
        Object.assign(now, { passed: e.detail.passed, all: e.detail.tests.length });
        tell();
      });
      ide.addEventListener("codebude-compare", e => {
        if (now.isLike === e.detail.isSolved) return;
        now.isLike = e.detail.isSolved;
        tell();
      });
    }
    const isOver = task.due && task.due < Date.now(), last = list[0], submit = this.#button(last ? T.submitAgain : T.submit, async () => {
      submit.disabled = true;
      await this.#try(async () => {
        await ide.save();
        let results = null;
        if (project.template || ideLib().hasTests({ ...project.files, ...ide.files }, project.libraries)) {
          submit.textContent = T.submitting;
          results = await this.#test(ide, project) ?? null;
        }
        const { changes } = ide;
        await this.#call("POST", `tasks/${task.id}/submissions`, { changes, results });
        await this.#store.addVersion(project.id, changes, T.version);
        this.#app.toast(T.submitted);
      });
      if (box.isConnected) this.#drawTask(box, project);
    }, "main");
    const answer = list.find(s => s.feedback), marked = this.#markComments(ide, answer);
    box.replaceChildren(make("h2", { textContent: task.title }), make("p", { className: `soft${isOver ? " over" : ""}`, textContent: !task.due ? "" : isOver ? T.dueOver(this.#time(task.due)) : T.dueSoon(this.#time(task.due)) }),
      ...task.text ? [this.#text(task.text)] : [], make("p", { className: "actions" }, submit), make("p", { className: "soft small", textContent: T.isSeen }),
      ...list.map((s, i) => make("section", { className: `answer ${s.state}` }, make("h3", { textContent: T.handedIn(this.#time(s.time)) }), make("p", { className: "soft", textContent: [T.states[s.state], s.late && T.late, s.results && T.tests(s.results)].filter(Boolean).join(" · ") }),
        ...s.feedback ? [...s.feedback.text ? [this.#text(s.feedback.text)] : [], ...s === answer ? [marked] : s.feedback.comments.map(c => this.#comment(c))] : i === 0 && s.state === "new" ? [make("p", { className: "soft", textContent: T.noFeedback })] : [])));
  }
  /** Markdown without pictures of a project; HTML in it is only text. */
  #text(text) { return ideLib().markdown("", text, { url: async () => null, has: () => false }); }

  // ---- a task, for its teacher
  /** `room`: the class it is for; without one it goes into the library. */
  async #newTask(room = null) {
    const T = this.#T, { projects, templates, language } = this.#app, others = [], mine = room ? (await this.#try(() => this.#call("GET", "library")))?.tasks ?? [] : [];
    for (const c of this.#classes ?? await this.#call("GET", "classes")) if (c.tasks) await this.#try(async () => { for (const t of (await this.#call("GET", `classes/${c.id}`)).tasks) others.push({ value: "task " + t.id, text: `${t.title} (${c.name})` }); });
    const v = await this.#ask({
      title: T.newTask.replace(" …", ""), text: T.newTaskText, ok: T.editTask, fields: [{ id: "title", label: T.taskTitle, maxLength: 100 }, {
        id: "from", label: T.from, value: "test java", options: [...mine.length ? [{ group: T.library, options: mine.map(t => ({ value: "library " + t.path, text: `${t.title} (${t.path})` })) }] : [], { group: T.withTests, options: testTasks.map(t => ({ value: "test " + t.id, text: t.name[language] })) }, ...Object.keys(TYPES).map(type => ({ group: `${this.#app.typeName(type)} – ${T.examples}`, options: templates.filter(t => this.#app.typeOf(t) === type).map(t => ({ value: "example " + t.id, text: t.name[language] })) })), ...projects.length ? [{ group: T.own, options: projects.map(p => ({ value: "project " + p.id, text: p.name })) }] : [], ...others.length ? [{ group: T.otherTasks, options: others }] : []],
      }],
    });
    if (v) await this.#app.go(room ? addressOf("new", room, { from: v.from, title: v.title.trim() }) : addressOf("item", "", { from: v.from, title: v.title.trim() }));
  }
  /** A task that is not saved yet, in the class `to` or in the library. */
  async #makeTask(to, from, title) {
    const T = this.#T, { projects, templates, language } = this.#app, kind = from.split(" ")[0], id = from.slice(kind.length + 1), known = x => {
      if (!x) throw new Problem(404, "missing");
      return x;
    };
    if (this.isStudent) known(null);
    let found, more = {};
    if (kind === "test") {
      const start = known(testTasks.find(t => t.id === id)), { text, roles, solution, ...project } = start.make(language);
      found = { ...project, name: start.name };
      more = { text, roles, solution };
    } else if (kind === "example") found = known(templates.find(t => t.id === id));
    else if (kind === "project") {
      const project = known(projects.find(p => p.id === id));
      await this.#store.load(project);
      found = { ...withChanges(project, project.changes), libraries: project.libraries };
      for (const [p, bytes] of found.written) found.assets[p] = new Uint8Array(bytes.buffer);
    } else if (kind === "library") {
      const { text, roles, solution, offer, title: name, path, version, ...task } = await this.#call("GET", `library/task?path=${encodeURIComponent(id)}`);
      found = decodeProject(task);
      more = { text, roles, solution, offer, title: title || name, ...to ? { origin: { path, version } } : {} };
    } else {
      const { text, roles, solution, offer, ...task } = await this.#call("GET", `tasks/${id}`);
      found = decodeProject(task);
      more = { text, roles, solution, offer };
    }
    return this.#startEdit({ id: null, class: to, item: to ? null : { path: null, version: null }, title: title || found.name?.[language] || T.newTask.replace(" …", ""), text: "", start: null, due: null, published: false, roles: {}, offer: null, ...more }, found, true);
  }
  /** A task in the library: `item` says where it is and what was read. */
  async #editItem(at) {
    const { files, assets, libraries, path, version, problems, ...task } = await this.#call("GET", `library/task?path=${encodeURIComponent(at)}`);
    return this.#startEdit({ ...task, id: null, class: null, item: { path, version }, problems }, decodeProject({ files, assets, libraries }), false);
  }
  async #drawLibrary() {
    const T = this.#T, found = await this.#call("GET", "library");
    return [createElement(Library, {
      T, tasks: found.tasks ?? [], isAvailable: found.isAvailable, typeName: this.#app.typeName,
      create: () => this.#newTask(), assign: async item => { if (await this.#assign(item)) this.draw(true); },
      git: () => this.#showGit(found.keys),
    })];
  }
  #showGit(keys, more = {}) {
    return gitDialog({
      make: this.#app.make, T: this.#T, button: (...b) => this.#button(...b), addressOf,
      time: t => this.#time(t), toast: text => this.#app.toast(text), dialog: this.#app.dialog,
      call: (...c) => this.#call(...c), attempt: job => this.#try(job), ...more,
    }, keys);
  }
  /** Gives a task of the library to classes. */
  async #assign({ path, title }) {
    const T = this.#T, { make } = this.#app, classes = (await this.#try(() => this.#call("GET", "classes")))?.sort((a, b) => a.name.localeCompare(b.name, this.#app.language, { numeric: true }));
    if (!classes) return;
    if (!classes.length) return this.#app.toast(T.noClassYet);
    const ticks = classes.map(c => [c, this.#input({ type: "checkbox", value: classes.length === 1 })]), start = this.#input({ type: "datetime-local" }), due = this.#input({ type: "datetime-local" }), publish = this.#input({ type: "checkbox", value: true }), at = i => i.value ? new Date(i.value).getTime() : null;
    const box = make("div", { className: "fields" }, make("fieldset", { className: "choice-of-studios" }, make("legend", { textContent: T.forClasses }), ...ticks.map(([c, i]) => this.#labelled({ label: c.name, type: "checkbox" }, i))), this.#labelled({ label: T.publish, type: "checkbox" }, publish), this.#labelled({ label: T.start }, start), this.#labelled({ label: T.due }, due));
    if (!await this.#app.dialog({ title: T.assignTitle(title), text: T.assignText, content: box, ok: T.assign.replace(" …", "") })) return;
    const chosen = ticks.filter(([, i]) => i.checked).map(([c]) => c);
    if (!chosen.length) return this.#app.toast(T.problems.chooseClass);
    return this.#try(async () => {
      await this.#call("POST", "library/assign", { path, classes: chosen.map(c => c.id), start: at(start), due: at(due), published: publish.checked });
      this.#app.toast(T.assigned(chosen.map(c => c.name).join(", ")));
      return true;
    });
  }
  async #editTask(id) {
    const { files, assets, libraries, ...task } = await this.#call("GET", `tasks/${id}`);
    return this.#startEdit(task, decodeProject({ files, assets, libraries }), false);
  }
  #startEdit({ solution, ...task }, { files, assets, libraries = null }, isChanged) {
    const project = { id: "", name: task.title, files, assets, libraries, changes: null, isLoose: true };
    this.#edit = { task, project, isChanged, start: { files, assets }, solution: decodeSolution(solution), isSolution: false };
    return this.#app.openProject(project);
  }
  /**
   * Takes what is in the IDE into the task. `start` is what is there without the solution, `solution` what files with the same names are to become.
   * Beside the solution, tests and what is only read stay the same files, and new ones are only for the teacher.
   */
  #collect() {
    const edit = this.#edit, { ide } = this.#app, { solution, task: { roles } } = edit, now = { files: { ...ide.files }, assets: { ...ide.assets } }, has = (o, p) => Object.hasOwn(o.files, p) || Object.hasOwn(o.assets, p);
    const same = (a, b) => a === b || a instanceof Uint8Array && b instanceof Uint8Array && a.length === b.length && a.every((x, i) => x === b[i]);
    if (!edit.isSolution) {
      for (const kind of ["files", "assets"]) for (const p in solution[kind]) if (!has(now, p) || roles[p] === "teacher") {
        // students do not get this file any more: what is left is the solution
        delete now.files[p];
        delete now.assets[p];
        now[kind][p] = solution[kind][p];
        roles[p] = "teacher";
        delete solution[kind][p];
      }
      edit.start = now;
      return;
    }
    const start = { files: { ...edit.start.files }, assets: { ...edit.start.assets } };
    for (const kind of ["files", "assets"]) {
      for (const [p, value] of Object.entries(now[kind])) {
        if (!has(start, p)) roles[p] ??= "teacher";
        else if (Object.hasOwn(start[kind], p) && (!roles[p] || Object.hasOwn(solution[kind], p))) {
          if (same(value, start[kind][p])) delete solution[kind][p];
          else solution[kind][p] = value;
          continue;
        }
        start[kind][p] = value;
      }
      for (const p in start[kind]) if (roles[p] && !has(now, p) && !has(solution, p)) delete start[kind][p];
    }
    edit.start = start;
  }
  /** The picture a task is compared with, for the IDE. */
  #templateOf({ task }) {
    const { ide } = this.#app, path = Object.keys(task.roles).filter(p => task.roles[p] === "target" && ide.assets[p]).sort()[0];
    return path ? { picture: ide.assets[path] } : null;
  }
  /** Shows what students get, or the solution. */
  #showVariant(isSolution) {
    const edit = this.#edit, { ide } = this.#app, { cursor } = ide;
    if (edit.isSolution === isSolution) return;
    this.#collect();
    edit.isSolution = isSolution;
    const { files, assets } = edit.start, { solution } = edit;
    const { step } = ide;
    ide.open(isSolution ? { files: { ...files, ...solution.files }, assets: { ...assets, ...solution.assets }, step } : { files, assets, step });
    ide.compareWith(this.#templateOf(edit));
    // the solution is only in some files: one of them is to be seen
    const texts = Object.keys(solution.files).sort(), isThere = cursor && cursor.file in ide.files;
    if (isSolution && texts.length && !texts.includes(cursor?.file)) ide.showFile(texts[0]);
    else if (isThere) ide.showFile(cursor.file, cursor.line);
  }
  #drawEdit(box) {
    const { make } = this.#app, T = this.#T, ide = this.#app.ide, edit = this.#edit, { task } = edit, { item } = task, touch = () => { edit.isChanged = true; };
    const local = t => t ? new Date(t - new Date(t).getTimezoneOffset() * 6e4).toISOString().slice(0, 16) : "", at = text => text ? new Date(text).getTime() : null;
    const field = (f, input = this.#input(f)) => {
      input.addEventListener("input", touch);
      return [this.#labelled(f, input), input];
    };
    const [titleBox, title] = field({ label: T.taskTitle, value: task.title, maxLength: 100, oninput: () => { task.title = title.value; } }), [textBox] = field({ label: T.taskText, type: "area", rows: 10, value: task.text, oninput: e => { task.text = e.target.value; } });
    const [dueBox] = field({ label: T.due, type: "datetime-local", value: local(task.due), oninput: e => { task.due = at(e.target.value); } }), [publishBox, publish] = field({ label: T.publish, type: "checkbox", value: task.published, oninput: e => { task.published = e.target.checked; } });
    const [startBox] = field({ label: T.start, type: "datetime-local", value: local(task.start), oninput: e => {
      task.start = at(e.target.value);
      // a start says that the task is meant to be seen
      if (task.start) task.published = publish.checked = true;
    } }), withText = (box, text) => make("div", {}, box, make("small", { className: "soft", textContent: text }));
    const canCompare = ["java", "python", "web", "p5", "openscad", "pythonscad"].includes(this.#app.typeOf(edit.project)), template = () => this.#templateOf(edit);
    const setRole = (p, role) => {
      const was = task.roles[p];
      // there is one template
      if (role === "target") for (const other in task.roles) if (task.roles[other] === "target") task.roles[other] = "teacher";
      if (role === "edit") delete task.roles[p];
      else task.roles[p] = role;
      if (role === "target" || was === "target") ide.compareWith(template());
    };
    /** The tutorial: there is nothing to choose for it. */
    const fixedLines = () => Object.keys(ide.files).filter(isTutorial).sort().map(p => make("p", { className: "collected" }, make("b", { textContent: p }), make("small", { className: "soft", textContent: T.tutorialText })));
    const hasSolution = p => Object.hasOwn(edit.solution.files, p) || Object.hasOwn(edit.solution.assets, p), files = make("div", { className: "roles" }), drawFiles = () => files.replaceChildren(...fixedLines(), ...[...Object.keys(ide.files), ...Object.keys(ide.assets)].filter(p => !isTutorial(p)).sort().map(p => this.#labelled({ label: hasSolution(p) ? T.withSolution(p) : p }, this.#input({ value: task.roles[p] ?? "edit", options: Object.entries(T.roles).filter(([value]) => value !== "target" || canCompare && p in ide.assets && /\.(png|jpe?g|gif|webp|svg)$/i.test(p)).map(([value, text]) => ({ value, text })), onchange: e => {
      setRole(p, e.target.value);
      touch();
    } }))));
    const sides = make("div", { className: "chips", role: "group", ariaLabel: T.shownHere }), sideText = make("p", { className: "soft" }), outcome = make("div", { className: "outcome", role: "status" }), show = isSolution => {
      const wasChanged = edit.isChanged;
      this.#showVariant(isSolution);
      drawSides();
      drawFiles();
      edit.isChanged = wasChanged;
    }, drawSides = () => {
      sides.replaceChildren(...[[false, T.forStudents], [true, T.solution]].map(([is, text]) => {
        const chip = this.#button(text, () => {
          if (is === edit.isSolution) return;
          show(is);
          sides.querySelector("[aria-pressed=true]").focus();
        });
        chip.ariaPressed = String(is === edit.isSolution);
        return chip;
      }));
      sideText.textContent = edit.isSolution ? T.solutionText : T.forStudentsText;
    };
    const check = this.#button(T.checkSolution, () => this.#try(async () => {
      check.disabled = true;
      show(true);
      outcome.replaceChildren(make("p", { className: "soft", textContent: T.checking }));
      try {
        const found = await this.#test(ide, edit.project), wrong = found?.filter(t => t.state !== "passed") ?? [];
        if (this.#edit === edit) outcome.replaceChildren(make("p", { className: found?.length && !wrong.length ? "passed" : "failed", textContent: !found?.length ? T.checkedNothing : wrong.length ? T.solutionFails(wrong.length, found.length) : `✓ ${T.solutionPasses(found.length)}` }), ...wrong.map(t => make("p", { className: "failed" }, `✗ ${t.name || t.test}`, make("small", { textContent: t.message }))));
      } finally { check.disabled = false; }
    }));
    drawSides();
    let known = "";
    const watch = () => {
      const paths = [...Object.keys(ide.files), ...Object.keys(ide.assets)].sort(), now = paths.join("\n");
      // a tutorial is for the students, but they cannot change it
      for (const p of paths) if (isTutorial(p)) task.roles[p] = "readonly";
      // a new file of the solution is for nobody else
      if (edit.isSolution && now !== known && known) for (const p of paths) if (!Object.hasOwn(edit.start.files, p) && !Object.hasOwn(edit.start.assets, p)) task.roles[p] ??= "teacher";
      if (now !== known) drawFiles();
      known = now;
      check.hidden = !ideLib().hasTests(ide.files, edit.project.libraries) && !template();
    };
    ide.addEventListener("codebude-change", () => {
      touch();
      watch();
    });
    watch();
    const libraries = make("div"), drawLibraries = () => libraries.replaceChildren(this.#app.libraryChoice(edit.project.libraries, chosen => {
      edit.project.libraries = chosen;
      ide.setAttribute("libraries", chosen.join(" "));
      touch();
    }));
    drawLibraries();
    const addTest = this.#button(T.addTest, async () => {
      const path = await this.#app.newTest();
      if (!path) return;
      task.roles[path] = "hidden";
      touch();
      drawFiles();
      drawLibraries();
    });
    const addTutorial = this.#button(T.addTutorial, () => this.#try(async () => {
      // it belongs to what students get, and they only read it
      show(false);
      const before = new Set(Object.keys(ide.files));
      await ide.command("new-tutorial");
      for (const p of Object.keys(ide.files)) if (!before.has(p)) {
        task.roles[p] = "readonly";
        touch();
      }
      drawFiles();
    }));
    /** Which collections there are to choose from in this task. */
    const offers = make("div", { className: "offers" }), drawOffers = async () => {
      const all = await this.#call("GET", "collections"), given = () => task.offer ?? { server: true, collections: all.filter(c => c.everybody).map(c => c.id) };
      const tick = (label, isOn, change) => this.#labelled({ label, type: "checkbox" }, this.#input({ type: "checkbox", value: isOn, onchange: e => {
        task.offer = structuredClone(given());
        change(e.target.checked);
        touch();
      } }));
      const own = all.filter(c => !c.everybody && c.type === "blocks"), sprites = !hasSprites(edit.project.libraries) ? [] : Object.keys(ide.files).filter(p => /^[^/]+\/code\.scratch$/i.test(p) && !/^Stage\//i.test(p)).map(p => p.split("/")[0]).sort();
      offers.replaceChildren(make("p", { className: "soft", textContent: T.offerText }), tick(T.serverAssets, given().server, isOn => { task.offer.server = isOn; }), ...all.map(c => tick(c.everybody ? T.ofEverybody(c.name) : c.name, given().collections.includes(c.id), isOn => {
        task.offer.collections = [...task.offer.collections.filter(x => x !== c.id), ...isOn ? [c.id] : []];
      })), make("p", { className: "actions" }, make("a", { href: addressOf("collections"), textContent: T.toAssets }), ...!sprites.length ? [] : [this.#button(T.keepSprite, () => this.#try(async () => {
        // with its blocks
        const v = await this.#ask({ title: T.keepSprite.replace(" …", ""), text: T.keepSpriteText, fields: [{ id: "sprite", label: T.sprite, options: sprites.map(value => ({ value, text: value })) }, { id: "collection", label: T.collection, options: own.length ? own.map(c => ({ value: c.id, text: c.name })) : [{ value: "", text: T.assetKinds.sprites }] }], ok: T.add });
        if (!v) return;
        // the first one is made for it
        const into = v.collection || (await this.#call("POST", "collections", { name: T.assetKinds.sprites, type: "blocks" })).id;
        await this.#sendAssets(into, (await ide.readFiles()).filter(([p]) => p.startsWith(`${v.sprite}/`)).map(([p, bytes]) => [`sprites/${p}`, bytes]));
        if (!v.collection) await drawOffers();
      }))]));
    };
    const canChoose = hasEntry(this.#app.typeOf(edit.project), "assetLibrary") || hasSprites(edit.project.libraries);
    if (canChoose) this.#try(drawOffers);
    const makeTemplate = this.#button(T.makeTemplate, () => this.#try(async () => {
      makeTemplate.disabled = true;
      try {
        show(true);
        await this.#ready(ide);
        const picture = await ide.drawing();
        if (this.#edit !== edit) return;
        show(false);
        if (!picture) return this.#app.toast(T.noDrawing);
        const path = Object.keys(task.roles).find(p => task.roles[p] === "target") ?? T.templateFile;
        ide.setFile(path, picture);
        setRole(path, "target");
        touch();
        watch();
        drawFiles();
        this.#app.toast(T.templateMade(path));
      } finally { makeTemplate.disabled = false; }
    }));
    const type = this.#app.typeOf(edit.project), isJava = type === "java";
    const place = this.#input({ value: item?.path ?? "", placeholder: T.folderHint, spellcheck: false, autocapitalize: "none", oninput: touch }), encoded = () => {
      this.#collect();
      const { files, assets } = encodeProject(edit.solution);
      return { ...encodeProject({ ...edit.start, libraries: edit.project.libraries }), roles: task.roles, solution: { files, assets } };
    }, { language } = this.#app;
    /** Asks before it writes over what has been pushed in the meantime. `send(isForced)` */
    const careful = async send => {
      try { return await send(false); } catch (e) {
        if (e.code !== "changed") throw e;
        return await this.#ask({ title: T.changedTitle, text: T.changedText, ok: T.overwrite }) ? send(true) : null;
      }
    };
    const saveItem = async () => {
      const kept = await careful(isForced => this.#call("PUT", "library/task", { title: task.title, text: task.text, offer: task.offer, ...encoded(), from: item.path, path: place.value.trim(), version: isForced ? null : item.version, language }));
      if (!kept) return false;
      Object.assign(item, kept);
      place.value = kept.path;
      history.replaceState(history.state, "", addressOf("item", "", { path: kept.path }));
      edit.isChanged = false;
      remove.hidden = false;
      drawFiles();
      return true;
    };
    const save = this.#button(T.save, () => this.#try(async () => {
      save.disabled = true;
      if (item) try { return void (await saveItem() && this.#app.toast(T.savedItem)); } finally { save.disabled = false; }
      try {
        const { library, problems, item: _, ...values } = task, body = { ...values, ...encoded() };
        const { id } = task.id ? await this.#call("PUT", `tasks/${task.id}`, body) : await this.#call("POST", `classes/${task.class}/tasks`, body);
        if (!task.id) history.replaceState(history.state, "", addressOf("tasks", id));
        task.id = id;
        edit.isChanged = false;
        remove.hidden = false;
        drawFiles();
        this.#app.toast(!task.published ? T.savedDraft : task.start > Date.now() ? T.savedLater(this.#time(task.start)) : T.saved);
      } finally { save.disabled = false; }
    }), "main"), remove = this.#button(T.deleteTask, async () => {
      if (item) {
        if (await this.#ask({ title: T.deleteTask.replace(" …", ""), text: T.deleteItemText(task.title), ok: T.deleteTask.replace(" …", "") })) await this.#try(async () => {
          await this.#call("DELETE", `library/task?path=${encodeURIComponent(item.path)}&language=${language}`);
          edit.isChanged = false;
          await this.#app.go(addressOf("library"));
        });
        return;
      }
      if (await this.#ask({ title: T.deleteTask.replace(" …", ""), text: T.deleteTaskText(task.title), ok: T.deleteTask.replace(" …", "") })) await this.#try(async () => {
        await this.#call("DELETE", `tasks/${task.id}`);
        edit.isChanged = false;
        await this.#app.go(addressOf("classes", task.class));
      });
    });
    remove.hidden = !(item ? item.path : task.id);
    const more = item ? [this.#button(T.assign, () => this.#try(async () => {
      if ((edit.isChanged || !item.path) && !await saveItem()) return;
      await this.#assign({ path: item.path, title: task.title });
    }))] : [];
    const origin = item ? "" : make("div", { className: "origin" }), drawOrigin = () => {
      const { library } = task, keep = this.#button(library && !library.isGone ? T.backToLibrary : T.toLibrary, () => this.#try(async () => {
        if (edit.isChanged || !task.id) return this.#app.toast(T.saveFirst);
        const kept = await careful(isForced => this.#call("POST", `tasks/${task.id}/library`, { isForced, language }));
        if (!kept) return;
        task.library = { path: kept.path, isNewer: false, isGone: false };
        this.#app.toast(T.inLibrary(kept.path));
        drawOrigin();
      }), "link"), update = this.#button(T.takeNewer, async () => {
        if (await this.#ask({ title: T.takeNewer, text: T.takeNewerText, ok: T.takeNewer })) await this.#try(async () => {
          await this.#call("POST", `tasks/${task.id}/update`);
          edit.isChanged = false;
          location.reload();
        });
      });
      origin.replaceChildren(...library?.isNewer ? [make("p", { className: "notice" }, T.newerText + " ", update)] : [], make("p", { className: "soft" }, library && !library.isGone ? make("a", { href: addressOf("item", "", { path: library.path }), textContent: T.fromLibrary(library.path) }) : "", " ", keep));
    };
    if (!item) drawOrigin();
    box.replaceChildren(make("h2", { textContent: T.editTask }), make("section", { className: "sides tests" }, sides, sideText, make("p", { className: "actions" }, check), outcome), ...(task.problems ?? []).map(x => make("p", { className: "notice", textContent: T.itemProblems[x.code](x.file, x.other) })), make("div", { className: "fields" }, titleBox, textBox, ...item ? [withText(this.#labelled({ label: T.folder }, place), T.folderText)] : [publishBox, withText(startBox, T.startText), withText(dueBox, T.dueText)]), origin, ...!isJava ? [] : [make("h3", { textContent: T.libraries }), libraries], ...canChoose ? [make("h3", { textContent: T.offer }), offers] : [], make("h3", { textContent: T.files }), files, make("p", { className: "actions" }, addTutorial, ...hasEntry(type, "newTest") ? [addTest] : [], ...canCompare ? [makeTemplate] : []), make("p", { className: "soft", textContent: T.rolesText }), make("p", { className: "actions" }, save, ...more, remove, item ? this.#button(T.back, () => this.#app.go(addressOf("library"))) : this.#back(task.class)));
  }
  /** To the class. */
  #back(id) {
    return this.#button(this.#T.back, () => this.#app.go(addressOf("classes", id)));
  }

  // ---- a task while the class works on it
  async #drawLive() {
    const { id } = this.#page, found = await this.#call("GET", `tasks/${id}/live`);
    this.#shownName = found.title;
    return [createElement(Live, { initial: found, T: this.#T, time: t => this.#time(t), nameOf: s => this.#nameOf(s.id, s.name), language: this.#app.language, load: () => this.#call("GET", `tasks/${id}/live`) })];
  }
  /** What a student is writing, as it is saved. */
  async #openWork(task, user) {
    const found = await this.#call("GET", `tasks/${task}/works/${user}`), { changes, title, student } = found;
    const project = { id: "", name: `${title} – ${this.#nameOf(user, student)}`, ...decodeProject(found), changes, isLoose: true };
    this.#work = { found, project };
    await this.#app.openProject(project);
  }
  #drawWork(box) {
    const { make } = this.#app, T = this.#T, { ide } = this.#app, work = this.#work, { found, project } = work, about = make("p", { className: "soft" }), tests = make("div", {}), news = make("div", {}), address = `tasks/${found.task}/works/${found.user}`;
    let known = null, waiting = null;
    const draw = () => {
      about.textContent = stateOf(T, { work: found, submission: null }, found.now).text;
      tests.replaceChildren(progressOf(make, T, found));
    };
    /** Takes in what is new. Texts change in place, so that the cursor and a running program stay. */
    const take = () => {
      const { files, assets } = withChanges(project, waiting), now = ide.files, isSmall = Object.keys(now).every(p => p in files) && JSON.stringify(waiting?.assets ?? {}) === JSON.stringify(project.changes?.assets ?? {}) && JSON.stringify(waiting?.written ?? {}) === JSON.stringify(project.changes?.written ?? {});
      const { cursor } = ide;
      if (known !== null && isSmall && JSON.stringify(ide.changes) === known) for (const [p, text] of Object.entries(files)) { if (now[p] !== text) ide.setFile(p, text); }
      project.changes = waiting;
      if (known === null || !isSmall || JSON.stringify(ide.changes) !== JSON.stringify(waiting) && Object.entries(ide.files).some(([p, text]) => files[p] !== text)) {
        ide.open({ ...project, assets: located(project.assets) });
        if (cursor && cursor.file in ide.files) ide.showFile(cursor.file, cursor.line);
      }
      waiting = null;
      known = JSON.stringify(ide.changes);
      news.replaceChildren();
    };
    const look = async () => {
      if (document.hidden || !box.isConnected) return;
      let next;
      try { next = await this.#call("GET", `${address}?rev=${found.rev}`); } catch (e) {
        if (e.code === "session") this.#again();
        return;
      }
      if (this.#work !== work) return;
      const { changes, rev, received, progress, now } = next;
      Object.assign(found, { rev, received, progress, now });
      draw();
      if (changes === undefined) return;
      waiting = changes;
      if (known === JSON.stringify(ide.changes)) take();
      else news.replaceChildren(make("p", { className: "notice" }, T.workNews + " ", this.#button(T.showWork, take)));
    };
    this.#ready(ide).then(() => { known = JSON.stringify(ide.changes); });
    const timer = setInterval(() => {
      if (this.#work !== work) return clearInterval(timer);
      look();
    }, 4000);
    draw();
    box.replaceChildren(make("h2", { textContent: this.#nameOf(found.user, found.student) }), make("p", { className: "title", textContent: found.title }), about, tests, news, make("p", { className: "soft", textContent: T.workText }), make("p", { className: "actions" }, this.#button(T.toLive, () => this.#app.go(addressOf("live", found.task))), this.#back(found.class)));
  }

  // ---- what was handed in, for the teacher
  async #openReview(id) {
    const found = await this.#call("GET", `submissions/${id}`), { changes, title, student } = found;
    this.#class = await this.#call("GET", `classes/${found.class}`);
    const project = { id: "", name: `${title} – ${this.#nameOf(found.user, student)}`, ...decodeProject(found), changes, isLoose: true };
    this.#review = { found, project, // at the lines of what was handed in, not where the student has them by now
      feedback: { text: "", ...found.feedback, comments: (found.feedback?.comments ?? []).map(({ now, ...c }) => c) }, isChanged: false };
    await this.#app.openProject(project);
  }
  #drawReview(box) {
    const { make } = this.#app, T = this.#T, ide = this.#app.ide, review = this.#review, { found, feedback } = review, all = this.#latest(found.task), at = all.findIndex(s => s.user === found.user);
    const keep = async () => {
      review.isChanged = false;
      await this.#call("PATCH", `submissions/${found.id}`, { feedback });
    };
    const go = async step => {
      await this.#try(async () => {
        await keep();
        await this.#app.go(addressOf("submissions", all[at + step].id));
      });
    };
    const move = (text, step) => Object.assign(this.#button(text, () => go(step)), { disabled: !all[at + step] });
    // one decision with three answers: what holds now is marked, and another one can be chosen at any time
    const decision = make("div", { className: "decision", role: "group", ariaLabel: T.decision }), drawDecision = () => decision.replaceChildren(...["new", "returned", "accepted"].map(state => make("button", {
      type: "button", className: state, ariaPressed: String(found.state === state), onclick: () => this.#try(async () => {
        await this.#call("PATCH", `submissions/${found.id}`, { feedback, state });
        found.state = state;
        const mine = this.#class.submissions.find(s => s.id === found.id);
        if (mine) mine.state = state;
        status.textContent = about();
        const hadFocus = decision.contains(document.activeElement);
        drawDecision();
        if (hadFocus) decision.querySelector("[aria-pressed=true]").focus();
        this.#app.toast(state === "new" ? T.kept : T.answered);
      }),
    }, make("b", { textContent: T.decisions[state][0] }), make("small", { textContent: T.decisions[state][1] }))));
    drawDecision();
    const about = () => [this.#time(found.time), T.states[found.state], found.late && T.late].filter(Boolean).join(" · "), status = make("p", { className: "soft", textContent: about() });
    const tests = make("div", { className: "tests" }), claimed = found.results && { passed: found.results.filter(r => r.state === "passed").length, all: found.results.length };
    const drawTests = (results, text) => tests.replaceChildren(make("h3", { textContent: T.testsHere }), ...text ? [make("p", { className: "soft", textContent: text })] : results.map(r => make("p", { className: r.state, textContent: `${r.state === "passed" ? "✓" : "✗"} ${r.name || r.message}`, title: r.message })), ...claimed ? [make("p", { className: "soft", textContent: T.testsClaimed(claimed) })] : []);
    // everything this student has handed in for the task, if it is more than once
    const others = found.all.length < 2 ? [] : [make("h3", { textContent: T.allHandedIn }), make("ul", { className: "times" }, ...found.all.map((s, i) => make("li", {}, make("a", { href: addressOf("submissions", s.id), textContent: this.#time(s.time), ...s.id === found.id ? { ariaCurrent: "page" } : {} }), make("small", { className: "soft", textContent: [i === 0 && T.newest, T.states[s.state]].filter(Boolean).join(" · ") }))))];
    // they are written in the code
    const comments = make("div", {}), drawComments = () => comments.replaceChildren(...feedback.comments.length ? feedback.comments.map(c => this.#comment(c)) : [make("p", { className: "soft", textContent: T.howToComment })]);
    ide.canComment = true;
    ide.comments = feedback.comments;
    ide.addEventListener("codebude-comments", e => {
      feedback.comments = e.detail.comments;
      drawComments();
      this.#try(keep);
    });
    drawComments();
    const changed = [...Object.keys(found.changes?.files ?? {}), ...Object.keys(found.changes?.assets ?? {})], text = this.#input({ type: "area", rows: 5, value: feedback.text, oninput: e => { feedback.text = e.target.value; review.isChanged = true; }, onchange: () => this.#try(keep) });
    box.replaceChildren(make("h2", { textContent: this.#nameOf(found.user, found.student) }), make("p", { className: "title", textContent: found.title }), status, make("p", { className: "actions" }, move("← " + T.previous, -1), make("span", { className: "soft", textContent: T.ofAll(at + 1, all.length) }), move(T.next + " →", 1)), ...others, tests,
      ...found.before.length ? [make("h3", { textContent: T.commentsBefore }), ...found.before.map(c => this.#comment(c))] : [],
      make("h3", { textContent: T.changedFiles }), ...changed.length ? [make("p", { className: "changed" }, ...changed.map(p => this.#button(p, () => ide.showFile(p), "link")))] : [make("p", { className: "soft", textContent: T.noChanges })],
      make("h3", { textContent: T.comments }), comments, make("p", { className: "actions" }, this.#button(T.addComment, () => ide.cursor ? ide.command("comment") : this.#app.toast(T.noCursor))),
      make("div", { className: "fields" }, this.#labelled({ label: T.general }, text), make("small", { className: "soft", textContent: T.noNames })), make("h3", { textContent: T.decision }), decision, make("p", { className: "actions" }, this.#back(found.class)));
    // what counts is what comes out here, not what the student's browser says
    const { template } = decodeProject(found);
    if (!template && !ideLib().hasTests({ ...found.files, ...found.changes?.files }, found.libraries)) return drawTests(null, T.testsNone);
    drawTests(null, T.testsRunning);
    this.#test(ide, found).then(async results => {
      if (this.#review !== review) return;
      drawTests(results, results ? null : T.testsEndless);
      await this.#try(() => this.#call("PATCH", `submissions/${found.id}`, { checked: results ?? [{ state: "error", message: "endless" }] }));
    });
  }
}
