// Pictures in numbered files as an animation: walk1.png, walk2.png … A strip to go from one to the next, add, copy, move and delete them, with a preview. A part of the editor for pictures.
import { askFields, button, drawChequers, make, stem } from "./edit-parts.js";
import { blank } from "./pixels.js";
import { animationsOf, patternOf, writeAnimation } from "./stage-code.js";

const FRAME = 52;

export class FramesPanel {
  #o; #T; #fields = {}; #strip; #preview; #pictures = new Map(); #at = 0; #timer = 0; #isPlaying = true; #owners = []; #isBusy = false; #tinted = new Map(); #fps = 8;

  /**
   * `path`: the file, `codePath`: as a program names it; `project`: { list(), bytes(path), put({ path: bytes | null }), show(path) } for pictures of the project; `current()`: a canvas with the
   * picture as it is now; `encode(picture)`; `flush()`; `sources()`, `edit(path, changes)`, `isLocked(path)`; `changed()`; `say(text)`.
   */
  constructor(options) {
    this.#o = options;
    const T = this.#T = options.T, f = this.#fields, count = (label, max, value) => make("input", { type: "number", min: 0, max, step: 1, value, title: label, ariaLabel: label });
    f.play = button("pause", T.pause, () => this.#play(!this.#isPlaying));
    f.fps = count(T.perSecond, 60, 8);
    f.fps.min = 1;
    f.fps.oninput = () => {
      this.#fps = Math.max(1, Math.min(60, Math.round(f.fps.valueAsNumber) || 1));
      this.#play(this.#isPlaying);
    };
    f.before = count(T.onionBefore, 5, 1);
    f.after = count(T.onionAfter, 5, 0);
    f.before.oninput = f.after.oninput = () => options.changed();
    f.add = button("add", T.addFrame, () => this.#insert(this.paths.length, null));
    f.copy = button("copy", T.copyFrame, () => this.#insert(this.#number, this.#number));
    f.left = button("left", T.frameLeft, () => this.#move(-1));
    f.right = button("right", T.frameRight, () => this.#move(1));
    f.remove = button("remove", T.deleteFrame, () => this.#remove());
    f.owner = make("select", { title: T.animationClass, ariaLabel: T.animationClass });
    f.write = button("code", T.writeCode, () => this.#write(), { text: true });
    f.write.classList.add("go");
    f.begin = button("add", T.makeFrames, () => this.#begin(), { text: true });
    this.#strip = make("div", { className: "frames", role: "list", ariaLabel: T.frames });
    this.#preview = make("canvas", { width: 184, height: 184, className: "playing", role: "img", ariaLabel: T.animation });
    this.element = make("section", { className: "animation-panel frames-panel", ariaLabel: T.frameFiles, hidden: true },
      make("div", { className: "animation-preview" }, this.#preview, make("label", {}, f.play, f.fps, T.perSecondShort)),
      make("div", { className: "animation-parts" }, this.#strip,
        make("div", {}, f.begin, f.add, f.copy, f.left, f.right, f.remove, make("label", { className: "onion", title: T.onion }, T.onionShort, f.before, "|", f.after), make("span", { className: "space" }), f.owner, f.write)));
  }

  get isOpen() { return !this.element.hidden; }
  set isOpen(on) {
    this.element.hidden = !on;
    if (on) this.refresh();
    this.#play(this.#isPlaying);
  }

  get #pattern() { return patternOf(this.#o.path); }
  /** The files of the sequence, up to the first gap. A number alone does not make one: picture-2024.png. */
  get paths() {
    const p = this.#pattern, all = new Set(this.#o.project.list()), found = [];
    if (!p) return [];
    const first = all.has(p.pattern.replace("%d", "1")) ? 1 : all.has(p.pattern.replace("%d", "0")) ? 0 : p.number;
    for (let i = first; all.has(p.pattern.replace("%d", i)); i++) found.push(p.pattern.replace("%d", i));
    return found.includes(this.#o.path) ? found : [];
  }
  get #number() { return this.paths.indexOf(this.#o.path) + 1; }
  #path(i) { return this.#pattern.pattern.replace("%d", i); }
  get #first() { return this.paths[0] ? patternOf(this.paths[0]).number : 1; }

  async refresh() {
    if (!this.isOpen) return;
    const { owner } = this.#fields, before = owner.value, paths = this.paths, known = new Map(this.#pictures);
    this.#owners = animationsOf(this.#o.sources(), this.#o.codePath).filter(o => !this.#o.isLocked(o.path));
    owner.replaceChildren(...this.#owners.map(o => make("option", { value: o.name }, o.name)));
    owner.value = this.#owners.some(o => o.name === before) ? before : (this.#owners.find(o => o.animations.some(a => a.pattern)) ?? this.#owners.find(o => o.isUsing) ?? this.#owners[0])?.name ?? "";
    this.#buttons();
    this.#pictures = new Map(await Promise.all(paths.map(async path => {
      const bytes = await this.#o.project.bytes(path), old = known.get(path);
      return [path, old?.bytes === bytes ? old : { bytes, image: await createImageBitmap(new Blob([bytes])).catch(() => null) }];
    })));
    this.#tinted.clear();
    this.#show();
    this.#o.changed();
  }

  #buttons() {
    const f = this.#fields, n = this.paths.length, has = n > 0;
    f.begin.hidden = has;
    for (const e of [f.add, f.copy, f.left, f.right, f.remove, f.write, f.owner, f.before.parentElement]) e.hidden = !has;
    f.left.disabled = this.#number < 2;
    f.right.disabled = this.#number >= n;
    f.remove.disabled = n < 2;
    f.write.disabled = !this.#owners.length;
  }

  /** The picture of a frame; the one being painted as it is now. */
  #image(path) { return path === this.#o.path ? this.#o.current() : this.#pictures.get(path)?.image ?? null; }
  #paint(canvas, image) {
    const c = canvas.getContext("2d");
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, canvas.width, canvas.height);
    if (!image) return;
    const scale = Math.min(canvas.width / image.width, canvas.height / image.height);
    c.imageSmoothingEnabled = scale < 1;
    c.setTransform(scale, 0, 0, scale, (canvas.width - image.width * scale) / 2, (canvas.height - image.height * scale) / 2);
    drawChequers(c, image.width, image.height, 1 / scale);
    c.drawImage(image, 0, 0);
  }

  #show() {
    const T = this.#T, { paths } = this;
    this.#strip.replaceChildren(...paths.map((path, i) => {
      const canvas = make("canvas", { width: FRAME * 2, height: FRAME * 2 }), isMine = path === this.#o.path, cell = make("div", { className: "frame" + (isMine ? " mine" : ""), role: "listitem" }, make("button", { type: "button", title: path, ariaPressed: String(isMine), onclick: () => isMine || this.#go(path) }, canvas, make("small", {}, String(i + this.#first))));
      this.#paint(canvas, this.#image(path));
      return cell;
    }));
    if (!paths.length) this.#strip.append(make("p", {}, T.framesOfFiles));
    this.#strip.children[this.#number - 1]?.scrollIntoView({ block: "nearest", inline: "nearest" });
    this.#tick();
  }
  #tick() {
    const { paths } = this;
    this.#paint(this.#preview, paths.length ? this.#image(paths[this.#at % paths.length]) : this.#o.current());
    [...this.#strip.children].forEach((e, i) => e.classList.toggle("now", paths.length > 1 && i === this.#at % paths.length));
  }
  #play(on) {
    const { play } = this.#fields;
    clearInterval(this.#timer);
    if (on !== this.#isPlaying) {
      this.#isPlaying = on;
      play.replaceChildren(...button(on ? "pause" : "play", "").childNodes);
      play.title = play.ariaLabel = on ? this.#T.pause : this.#T.play;
    }
    if (on && this.isOpen) this.#timer = setInterval(() => {
      if (!this.element.isConnected || this.paths.length < 2) return;
      this.#at = (this.#at + 1) % this.paths.length;
      this.#tick();
    }, 1000 / this.#fps);
    if (!on) {
      this.#at = Math.max(0, this.#number - 1);
      this.#tick();
    }
  }
  pictureChanged() {
    if (!this.isOpen) return;
    const mine = this.#strip.children[this.#number - 1]?.querySelector("canvas");
    if (mine) this.#paint(mine, this.#o.current());
    this.#tick();
  }

  /** The frames around this one, faintly: red those before it, blue those after it. */
  drawOnion(c) {
    if (!this.isOpen || !this.paths.length) return;
    const { paths } = this, at = this.#number - 1, f = this.#fields;
    for (const [n, step, colour] of [[f.before.valueAsNumber || 0, -1, "#e03131"], [f.after.valueAsNumber || 0, 1, "#1d4ed8"]]) {
      for (let i = Math.min(5, n); i >= 1; i--) {
        const path = paths[at + i * step], image = path && this.#pictures.get(path)?.image;
        if (!image) continue;
        const key = path + colour;
        if (!this.#tinted.has(key)) {
          const canvas = make("canvas", { width: image.width, height: image.height }), k = canvas.getContext("2d");
          k.drawImage(image, 0, 0);
          k.globalCompositeOperation = "source-atop";
          k.globalAlpha = 0.5;
          k.fillStyle = colour;
          k.fillRect(0, 0, image.width, image.height);
          this.#tinted.set(key, canvas);
        }
        c.globalAlpha = 0.4 / i;
        c.drawImage(this.#tinted.get(key), 0, 0);
        c.globalAlpha = 1;
      }
    }
  }

  // ---- changing the sequence. The numbers stay without gaps.

  async #change(job) {
    if (this.#isBusy) return;
    this.#isBusy = true;
    try {
      await this.#o.flush();
      await job();
    } finally { this.#isBusy = false; }
  }
  #go(path) { return this.#change(() => this.#o.project.show(path)); }
  /** One more frame behind the first `at` frames: a copy of frame `from`, or an empty one. */
  #insert(at, from) {
    return this.#change(async () => {
      const { paths } = this, first = this.#first, all = await Promise.all(paths.map(p => this.#o.project.bytes(p))), { width, height } = this.#o.current();
      all.splice(at, 0, from === null ? await this.#o.encode(blank(width, height)) : all[from - 1].slice());
      this.#put(all.map((bytes, i) => [i, bytes]).filter(([i]) => i >= at), first);
      await this.#o.project.show(this.#path(first + at));
    });
  }
  #put(entries, first) { this.#o.project.put(Object.fromEntries(entries.map(([i, bytes]) => [this.#path(first + i), bytes]))); }
  #move(by) {
    return this.#change(async () => {
      const i = this.#number - 1, first = this.#first, [a, b] = await Promise.all([i, i + by].map(n => this.#o.project.bytes(this.paths[n])));
      this.#put([[i, b], [i + by, a]], first);
      await this.#o.project.show(this.#path(first + i + by));
    });
  }
  async #remove() {
    const T = this.#T, n = this.#number;
    if (!await askFields(this.element, { title: T.deleteFrameQuestion(this.#o.path), ok: T.delete, cancel: T.cancel, fields: [] })) return;
    await this.#change(async () => {
      const { paths } = this, first = this.#first, all = await Promise.all(paths.map(p => this.#o.project.bytes(p)));
      all.splice(n - 1, 1);
      this.#put([...all.map((bytes, i) => [i, bytes]).filter(([i]) => i >= n - 1), [paths.length - 1, null]], first);
      await this.#o.project.show(this.#path(first + Math.min(n - 1, all.length - 1)));
    });
  }
  /** hero.png becomes the first two frames hero1.png and hero2.png; the file itself stays. */
  #begin() {
    return this.#change(async () => {
      const { path, project } = this.#o, bytes = await project.bytes(path), all = new Set(project.list()), base = path.replace(/(\d*)\.[^.]+$/, "");
      let name = base;
      for (let i = 0; all.has(name + "1.png") || all.has(name + "2.png"); i++) name = base + "-" + String.fromCharCode(97 + i);
      project.put({ [name + "1.png"]: bytes.slice(), [name + "2.png"]: bytes.slice() });
      await project.show(name + "1.png");
    });
  }

  #write() {
    const T = this.#T, owner = animationsOf(this.#o.sources(), this.#o.codePath).find(o => o.name === this.#fields.owner.value), first = this.#first;
    if (!owner) return this.#o.say(T.noSprites);
    const pattern = patternOf(this.#o.codePath).pattern, old = owner.animations.find(a => a.pattern) ?? null, name = old?.name ?? (stem(pattern).replace(/[^\p{L}\p{N}]*%d$/u, "") || "animation");
    this.#o.edit(owner.path, writeAnimation(owner, old, { name, pattern, first, last: first + this.paths.length - 1, seconds: Math.round(1000 / this.#fps) / 1000 }));
    this.#o.say(T.written(owner.name, `this.playAnimation(${JSON.stringify(name)});`));
  }

  destroy() { clearInterval(this.#timer); }
}
