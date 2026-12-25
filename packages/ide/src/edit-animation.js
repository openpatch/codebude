// Animations from a picture with frames side by side: which tiles, in which order, how fast, and the Java for it. A part of the editor for pictures.
import { History, button, copyCode, drawChequers, make, stem } from "./edit-parts.js";
import { animationCode, animationsOf, writeAnimation } from "./stage-code.js";

const PREVIEW = 92, FRAME = 44;

/** How large the tiles of a picture probably are. */
export function guessTile(width, height) {
  if (width > height && width % height === 0) return [height, height];
  if (height > width && height % width === 0) return [width, width];
  const size = [128, 96, 64, 48, 32, 24, 16, 8].find(s => width % s === 0 && height % s === 0 && width / s * (height / s) >= 4);
  return size ? [size, size] : [width, height];
}

/** The tiles from one to another, along the row or the column that they share most. */
export function run(columns, from, to) {
  const [x0, y0, x1, y1] = [from % columns, Math.floor(from / columns), to % columns, Math.floor(to / columns)], dx = x1 - x0, dy = y1 - y0, isRow = Math.abs(dx) >= Math.abs(dy);
  return Array.from({ length: Math.abs(isRow ? dx : dy) + 1 }, (_, i) => isRow ? y0 * columns + x0 + i * Math.sign(dx) : (y0 + i * Math.sign(dy)) * columns + x0);
}

export class AnimationPanel {
  #o; #T; #history = new History([]); #owners = []; #old = null; #fields = {}; #strip; #preview; #at = 0; #timer = 0; #isPlaying = true; #pressed = null; #run = null; #hover = -1; #hasGuess = false;

  /**
   * `size()`: [width, height] of the picture, `paint(c)` draws it as it is now, `sources()`: the project's Java, `edit(path, changes)`, `isLocked(path)`,
   * `codePath`: the picture as a program names it, `changed()`: the surface is to be drawn again, `say(text)`.
   */
  constructor(options) {
    this.#o = options;
    const T = this.#T = options.T, f = this.#fields, number = (label, max) => make("input", { type: "number", min: 1, max, step: 1, title: label, ariaLabel: label, oninput: () => this.#setUp() });
    f.known = make("select", { title: T.animation, ariaLabel: T.animation, onchange: () => this.#pick(f.known.value) });
    f.name = make("input", { type: "text", title: T.animationName, ariaLabel: T.animationName, autocomplete: "off", spellcheck: false, maxLength: 60, oninput: () => this.#buttons() });
    f.width = number(T.tileWidth, 4096);
    f.height = number(T.tileHeight, 4096);
    f.fps = number(T.perSecond, 60);
    f.owner = make("select", { title: T.animationClass, ariaLabel: T.animationClass });
    f.play = button("pause", T.pause, () => this.#play(!this.#isPlaying));
    f.clear = button("remove", T.noFrames, () => this.#set([]));
    f.write = button("code", T.writeCode, () => this.#write(), { text: true });
    f.write.classList.add("go");
    f.copy = button("copy", T.copyCode, () => copyCode(animationCode(this.#animation), options.say, T));
    this.#strip = make("div", { className: "frames", role: "list", ariaLabel: T.frames });
    this.#preview = make("canvas", { width: PREVIEW * 2, height: PREVIEW * 2, className: "playing", role: "img", ariaLabel: T.animation });
    this.element = make("section", { className: "animation-panel", ariaLabel: T.animation, hidden: true },
      make("div", { className: "animation-preview" }, this.#preview, make("label", {}, f.play, f.fps, T.perSecondShort)),
      make("div", { className: "animation-parts" },
        make("div", {}, f.known, f.name, make("label", {}, T.tile, f.width, "×", f.height)),
        this.#strip,
        make("div", {}, f.clear, make("span", { className: "space" }), f.copy, f.owner, f.write)));
    f.fps.value = 8;
  }

  get isOpen() { return !this.element.hidden; }
  set isOpen(on) {
    this.element.hidden = !on;
    if (on) {
      if (!this.#hasGuess) [this.#fields.width.value, this.#fields.height.value] = guessTile(...this.#o.size());
      const isFirst = !this.#hasGuess;
      this.#hasGuess = true;
      this.refresh();
      // the animation that is there is what one wants to see
      const known = this.#owners.flatMap(o => o.animations.map(a => `${o.name}/${a.name}`))[0];
      if (isFirst && known) this.#pick(this.#fields.known.value = known);
    }
    this.#play(this.#isPlaying);
  }

  /** The code may have changed since. */
  refresh() {
    if (!this.isOpen) return;
    const { known, owner } = this.#fields, T = this.#T, before = owner.value;
    this.#owners = animationsOf(this.#o.sources(), this.#o.codePath).filter(o => !this.#o.isLocked(o.path));
    known.replaceChildren(make("option", { value: "" }, T.newAnimation), ...this.#owners.flatMap(o => o.animations.map(a => make("option", { value: `${o.name}/${a.name}` }, `${a.name} (${o.name})`))));
    known.value = this.#old ?? "";
    if (known.selectedIndex < 0) known.value = this.#old = "";
    owner.replaceChildren(...this.#owners.map(o => make("option", { value: o.name }, o.name)));
    owner.value = this.#owners.some(o => o.name === before) ? before : (this.#owners.find(o => o.isUsing) ?? this.#owners.find(o => o.name.toLowerCase() === stem(this.#o.codePath).toLowerCase()) ?? this.#owners[0])?.name ?? "";
    owner.hidden = !this.#owners.length;
    this.#buttons();
  }

  /** An animation of the code, as "Class/name", or "" for a new one. */
  #pick(key) {
    const f = this.#fields, owner = this.#owners.find(o => o.animations.some(a => `${o.name}/${a.name}` === key)), found = owner?.animations.find(a => `${owner.name}/${a.name}` === key);
    this.#old = found ? key : "";
    f.owner.disabled = !!found;
    if (!found) {
      f.name.value = "";
      return this.#set([]);
    }
    f.owner.value = owner.name;
    f.name.value = found.name;
    f.width.value = found.width;
    f.height.value = found.height;
    if (owner.seconds > 0) f.fps.value = Math.max(1, Math.min(60, Math.round(1 / owner.seconds)));
    this.#history = new History(found.frames);
    this.#show();
  }

  get #tile() { return [this.#fields.width, this.#fields.height].map(i => Math.max(1, Math.round(i.valueAsNumber) || 1)); }
  get #fps() { return Math.max(1, Math.min(60, Math.round(this.#fields.fps.valueAsNumber) || 1)); }
  get #columns() { return Math.floor(this.#o.size()[0] / this.#tile[0]); }
  get #count() { return this.#columns * Math.floor(this.#o.size()[1] / this.#tile[1]); }
  get #animation() { return { name: this.#fields.name.value.trim() || this.#freeName(), picture: this.#o.codePath, width: this.#tile[0], height: this.#tile[1], frames: this.frames, seconds: Math.round(1000 / this.#fps) / 1000 }; }
  get frames() { return this.#history.state; }

  #freeName() {
    const taken = this.#owners.find(o => o.name === this.#fields.owner.value)?.animations.map(a => a.name) ?? [];
    for (let i = 1; ; i++) if (!taken.includes("animation" + (i > 1 ? i : ""))) return "animation" + (i > 1 ? i : "");
  }

  #set(frames) {
    if (String(frames) !== String(this.frames)) this.#history.push(frames);
    this.#show();
  }
  get canUndo() { return this.#history.canUndo; }
  get canRedo() { return this.#history.canRedo; }
  undo() { if (this.#history.undo()) this.#show(); }
  redo() { if (this.#history.redo()) this.#show(); }

  /** The tile size or the speed is another one. */
  #setUp() {
    this.#show();
    this.#play(this.#isPlaying);
  }

  #buttons() {
    const f = this.#fields, hasFrames = this.frames.length > 0 && this.frames.every(n => n < this.#count);
    f.write.disabled = !hasFrames || !this.#owners.length;
    f.write.title = this.#owners.length ? this.#T.writeCode : this.#T.noSprites;
    f.copy.disabled = !hasFrames;
    f.clear.disabled = !this.frames.length;
    f.name.placeholder = this.#freeName();
  }

  #show() {
    const T = this.#T, { frames } = this, move = (from, to) => {
      if (from === to || to < 0 || to >= frames.length) return false;
      const next = [...frames];
      next.splice(to, 0, ...next.splice(from, 1));
      this.#set(next);
      return true;
    }, drop = i => this.#set(frames.toSpliced(i, 1));
    this.#at = Math.min(this.#at, Math.max(0, frames.length - 1));
    this.#strip.replaceChildren(...frames.map((n, i) => {
      const canvas = make("canvas", { width: FRAME * 2, height: FRAME * 2 }), cell = make("div", { className: "frame", role: "listitem", tabIndex: 0, title: T.frameAt(i + 1, n) }, canvas, make("small", {}, String(n)), button(null, T.removeFrame, () => drop(i)));
      cell.lastChild.textContent = "×";
      cell.lastChild.tabIndex = -1;
      this.#paint(canvas, n);
      cell.onkeydown = e => {
        const to = { ArrowLeft: i - 1, ArrowRight: i + 1 }[e.key];
        if (to !== undefined) move(i, to) && this.#strip.children[to].focus();
        else if (e.key === "Delete" || e.key === "Backspace") {
          drop(i);
          this.#strip.children[Math.min(i, this.frames.length - 1)]?.focus();
        } else return;
        e.preventDefault();
        e.stopPropagation();
      };
      cell.onpointerdown = e => {
        if (e.button || e.target.closest("button")) return;
        const x = e.clientX;
        let to = i, isMoved = false;
        cell.setPointerCapture(e.pointerId);
        cell.onpointermove = e => {
          isMoved ||= Math.abs(e.clientX - x) > 5;
          if (!isMoved) return;
          cell.style.translate = `${e.clientX - x}px`;
          cell.classList.add("moved");
          const others = [...this.#strip.children].filter(c => c !== cell).map(c => c.getBoundingClientRect());
          to = others.filter(b => b.left + b.width / 2 < e.clientX).length;
        };
        cell.onpointerup = () => {
          cell.onpointermove = cell.onpointerup = null;
          if (isMoved) move(i, to) || this.#show();
          else {
            // to look at one frame
            this.#play(false);
            this.#at = i;
            this.#tick();
          }
        };
        cell.onpointercancel = () => this.#show();
      };
      return cell;
    }));
    if (!frames.length) this.#strip.append(make("p", {}, T.framesHint));
    this.#buttons();
    this.#tick();
    if (frames.some(n => n >= this.#count)) this.#o.say(T.outside(this.#count));
    else this.#o.changed();
  }

  // ---- the preview, painted from the picture as it is now

  #paint(canvas, n) {
    const c = canvas.getContext("2d"), [w, h] = this.#tile, scale = Math.min(canvas.width / w, canvas.height / h), columns = this.#columns;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, canvas.width, canvas.height);
    if (!(n < this.#count)) return;
    c.imageSmoothingEnabled = scale < 1;
    c.setTransform(scale, 0, 0, scale, (canvas.width - w * scale) / 2, (canvas.height - h * scale) / 2);
    c.beginPath();
    c.rect(0, 0, w, h);
    c.save();
    c.clip();
    drawChequers(c, w, h, 1 / scale);
    c.translate(-(n % columns) * w, -Math.floor(n / columns) * h);
    this.#o.paint(c);
    c.restore();
  }
  #tick() {
    this.#paint(this.#preview, this.frames[this.#at]);
    [...this.#strip.children].forEach((e, i) => e.classList.toggle("now", i === this.#at && this.frames.length > 0));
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
      if (!this.element.isConnected || this.frames.length < 2) return;
      this.#at = (this.#at + 1) % this.frames.length;
      this.#tick();
    }, 1000 / this.#fps);
  }
  /** Somebody has painted. */
  pictureChanged() {
    if (!this.isOpen) return;
    this.frames.forEach((n, i) => this.#paint(this.#strip.children[i].firstChild, n));
    this.#tick();
    this.#buttons();
  }

  // ---- choosing tiles on the picture

  #tileAt({ x, y }) {
    const [w, h] = this.#tile, i = Math.floor(x / w), j = Math.floor(y / h), n = j * this.#columns + i;
    return x >= 0 && y >= 0 && i < this.#columns && n < this.#count ? n : -1;
  }
  hover(p) { this.#hover = p ? this.#tileAt(p) : -1; }
  get hint() { return this.#hover >= 0 ? this.#T.tileNumber(this.#hover) : this.#T.framesHint; }
  down(p) {
    const n = this.#tileAt(p);
    this.#pressed = n < 0 ? null : n;
    this.#run = n < 0 ? null : [n];
  }
  move(p) {
    const n = this.#tileAt(p);
    if (this.#pressed !== null && n >= 0) this.#run = run(this.#columns, this.#pressed, n);
  }
  /** A click adds a tile or takes it away, dragging makes a row of tiles the animation; `isMore` adds in any case. */
  up(isMore) {
    const tiles = this.#run, { frames } = this;
    this.cancel();
    if (!tiles) return;
    if (tiles.length > 1) this.#set(isMore ? [...frames, ...tiles] : tiles);
    else this.#set(!isMore && frames.includes(tiles[0]) ? frames.filter(n => n !== tiles[0]) : [...frames, ...tiles]);
  }
  cancel() { this.#pressed = this.#run = null; }

  /** The tiles on the surface, those of the animation with their places. */
  draw(c, pixel) {
    const [w, h] = this.#tile, columns = this.#columns, rows = columns && this.#count / columns, places = new Map();
    if (Math.min(w, h) / pixel >= 4) {
      c.beginPath();
      for (let x = 0; x <= columns; x++) c.moveTo(x * w, 0), c.lineTo(x * w, rows * h);
      for (let y = 0; y <= rows; y++) c.moveTo(0, y * h), c.lineTo(columns * w, y * h);
      c.lineWidth = pixel;
      c.strokeStyle = "rgb(0 120 100 / .8)";
      c.stroke();
    }
    const chosen = this.#run && this.#run.length > 1 ? this.#run : this.frames;
    chosen.forEach((n, i) => places.set(n, [...places.get(n) ?? [], i + 1]));
    const box = n => [n % columns * w, Math.floor(n / columns) * h, w, h];
    if (this.#hover >= 0) {
      c.fillStyle = "rgb(0 120 100 / .18)";
      c.fillRect(...box(this.#hover));
    }
    for (const [n, at] of places) {
      if (n >= this.#count) continue;
      const [x, y] = box(n), text = at.join(", ");
      c.lineWidth = 2.5 * pixel;
      c.strokeStyle = "#007864";
      c.strokeRect(x + 1.5 * pixel, y + 1.5 * pixel, w - 3 * pixel, h - 3 * pixel);
      if (Math.min(w, h) / pixel < 20) continue;
      c.font = `600 ${12 * pixel}px system-ui, sans-serif`;
      const wide = c.measureText(text).width + 8 * pixel;
      c.fillStyle = "#007864";
      c.fillRect(x + pixel, y + pixel, wide, 17 * pixel);
      c.fillStyle = "#fff";
      c.fillText(text, x + 5 * pixel, y + 13.5 * pixel);
    }
  }

  // ---- the code

  #write() {
    const T = this.#T, animation = this.#animation, name = this.#fields.owner.value;
    this.refresh(); // positions in the code of this moment
    const owner = this.#owners.find(o => o.name === name);
    if (!owner) return this.#o.say(T.noSprites);
    const old = this.#old ? owner.animations.find(a => `${owner.name}/${a.name}` === this.#old) ?? null : null;
    if (owner.animations.some(a => a !== old && a.name === animation.name)) return this.#o.say(T.nameTaken(animation.name));
    this.#o.edit(owner.path, writeAnimation(owner, old, animation).map(({ from, to, insert }) => ({ from, to, insert })));
    this.#fields.name.value = animation.name;
    this.#old = `${owner.name}/${animation.name}`;
    this.#fields.owner.disabled = true;
    this.refresh();
    this.#o.say(T.written(owner.name, `this.playAnimation(${JSON.stringify(animation.name)});`));
  }

  destroy() { clearInterval(this.#timer); }
}
