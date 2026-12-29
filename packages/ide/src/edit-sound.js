// The editor for sounds: record, cut, effects.
import { History, askFields, button, copyCode, foot, gap, isTyping, javaString, make, stem } from "./edit-parts.js";
import { echo, fadeIn, fadeOut, faster, lengthOf, louder, normalize, part, readWav, replace, reverse, robot, secondsOf, silence, writeWav } from "./sound.js";

let clipboard = null, audio = null;
const context = () => audio ??= new AudioContext();

async function decode(bytes, rate = 44100) {
  const found = await new OfflineAudioContext(1, 1, rate).decodeAudioData(bytes.slice().buffer);
  return { rate: found.sampleRate, channels: Array.from({ length: found.numberOfChannels }, (_, i) => found.getChannelData(i).slice()) };
}
/** The sound in a file of any kind that the browser knows. */
export const soundOf = async bytes => readWav(bytes) ?? decode(bytes);
export { silence, writeWav };

const time = (s, digits = 2) => `${s >= 60 ? Math.floor(s / 60) + ":" : ""}${(s % 60).toFixed(digits).padStart(s >= 60 ? 3 + digits : 0, "0")}${s >= 60 ? "" : " s"}`;

export class SoundEditor {
  #T; #options; #history; #canvas; #watch; #from = 0; #to = 0; #start = 0; #span = 1; #timer = 0; #isDirty = false; #anchor = null;
  #player = null; #recording = null; #level = []; #frame = 0; #isLooping = false; #needRange = []; #needSound = []; #isDestroyed = false;
  #play; #record; #undo; #redo; #paste; #status; #scope; #loop; #message = ""; #microphone;

  static async open(bytes, options) { return new SoundEditor(await soundOf(bytes), options); }

  constructor(sound, options) {
    const T = this.#T = options.T;
    this.#options = options;
    this.#history = new History(sound, s => lengthOf(s) * s.channels.length * 4);
    this.#canvas = make("canvas", { className: "surface wave", tabIndex: 0, ariaLabel: T.wave });
    this.#play = button("play", T.play, () => this.#toggle(), { text: true });
    this.#record = button("record", T.record, () => this.#toggleRecording(), { text: true });
    this.#play.classList.add("go");
    this.#record.classList.add("red");
    // only shown when there is a choice
    this.#microphone = make("select", { title: T.microphone, ariaLabel: T.microphone, hidden: true });
    this.#listMicrophones();
    this.#undo = button("undo", T.undo, () => this.undo());
    this.#redo = button("redo", T.redo, () => this.redo());
    this.#loop = button("loop", T.loop, () => {
      this.#isLooping = !this.#isLooping;
      this.#loop.ariaPressed = String(this.#isLooping);
      if (this.#player) this.#startPlaying(this.#position());
    });
    this.#loop.ariaPressed = "false";
    const plain = (label, action, needs) => {
      const b = make("button", { type: "button", onclick: action }, label);
      needs?.push(b);
      return b;
    };
    const effect = (label, f) => plain(label, () => {
      const [a, b] = this.#range(), before = lengthOf(this.sound), next = f(this.sound, a, b);
      if (next === this.sound) return;
      const wasPart = this.#from !== this.#to, longer = lengthOf(next) - before;
      this.#set(next, wasPart ? a : 0, wasPart ? b + longer : 0);
    }, this.#needSound);
    const group = (label, ...buttons) => make("div", { className: "group", role: "group", ariaLabel: label }, make("b", {}, label), ...buttons);
    this.#paste = plain(T.paste, () => this.#insert(clipboard));
    this.#status = make("span", { role: "status" });
    this.#scope = make("p", { className: "scope" });
    this.element = make("section", { className: "tool sound-editor", onkeydown: e => this.#key(e) },
      make("div", { className: "tool-bar" }, this.#undo, this.#redo, gap(), button("start", T.toStart, () => this.#toStart()), this.#play, this.#loop, gap(), this.#record, this.#microphone),
      this.#canvas,
      make("div", { className: "effects" }, this.#scope,
        group(T.edit, plain(T.cut, () => this.#cut(), this.#needRange), plain(T.copy, () => this.#copy(), this.#needRange), this.#paste, plain(T.delete, () => this.#delete(), this.#needRange), plain(T.trim, () => this.#set(part(this.sound, this.#from, this.#to)), this.#needRange), plain(T.silence, () => this.#addSilence())),
        group(T.volume, effect(T.louder, (s, a, b) => louder(s, a, b, 1.25)), effect(T.softer, (s, a, b) => louder(s, a, b, 0.8)), effect(T.fadeIn, fadeIn), effect(T.fadeOut, fadeOut), effect(T.normalize, normalize)),
        ...options.hasScratch ? [group(T.inCode, plain(T.copyCode, () => copyCode(`this.addSound(${javaString(stem(options.codePath))}, ${javaString(options.codePath)});`, text => this.#say(text), T)))] : [],
        group(T.effects, effect(T.faster, (s, a, b) => faster(s, a, b, 1.25)), effect(T.slower, (s, a, b) => faster(s, a, b, 0.8)), effect(T.reverse, reverse), effect(T.echo, echo), effect(T.robot, robot))),
      foot(T, this.#status, { smaller: () => this.#zoom(1 / 1.6), bigger: () => this.#zoom(1.6), fit: () => this.#fit() }));
    this.#listen();
    this.#fit();
    this.#buttons();
  }

  get sound() { return this.#history.state; }
  /** What effects change: the selection, or everything. */
  #range() { return this.#from === this.#to ? [0, lengthOf(this.sound)] : [this.#from, this.#to]; }

  #set(sound, from = 0, to = from) {
    this.#stopPlaying();
    this.#history.push(sound);
    this.#changed(from, to);
  }

  #changed(from = 0, to = from) {
    const all = lengthOf(this.sound);
    this.#from = Math.min(from, all);
    this.#to = Math.min(to, all);
    this.#message = "";
    this.#show(this.#start, this.#span);
    this.#buttons();
    this.#isDirty = true;
    clearTimeout(this.#timer);
    this.#timer = setTimeout(() => this.flush(), 300);
  }

  async flush() {
    clearTimeout(this.#timer);
    if (!this.#isDirty || this.#isDestroyed) return;
    this.#isDirty = false;
    this.#options.onChange(writeWav(this.sound));
  }

  undo() {
    this.#stopPlaying();
    if (this.#history.undo()) this.#changed();
  }
  redo() {
    this.#stopPlaying();
    if (this.#history.redo()) this.#changed();
  }

  #label(b, icon, text) {
    const fresh = button(icon, text, null, { text: true });
    b.replaceChildren(...fresh.childNodes);
    b.title = b.ariaLabel = text;
  }

  #buttons() {
    const T = this.#T, hasRange = this.#from !== this.#to, all = lengthOf(this.sound), isRecording = !!this.#recording;
    this.#undo.disabled = isRecording || !this.#history.canUndo;
    this.#redo.disabled = isRecording || !this.#history.canRedo;
    for (const b of this.#needRange) b.disabled = isRecording || !hasRange;
    for (const b of this.#needSound) b.disabled = isRecording || !all;
    this.#paste.disabled = isRecording || !clipboard;
    this.#play.disabled = isRecording || !all;
    this.#label(this.#play, this.#player ? "pause" : "play", this.#player ? T.pause : T.play);
    this.#label(this.#record, isRecording ? "stop" : "record", isRecording ? T.stopRecording : T.record);
    this.#scope.textContent = hasRange ? T.onSelection(time((this.#to - this.#from) / this.sound.rate)) : T.onAll;
    this.#say(this.#message);
  }

  #say(text) {
    const s = this.sound, at = this.#from / s.rate;
    this.#message = text;
    this.#status.textContent = text || [lengthOf(s) ? time(secondsOf(s)) : this.#T.emptySound, `${s.rate} Hz`, s.channels.length === 1 ? this.#T.mono : this.#T.stereo, this.#from === this.#to ? time(at, 3) : `${time(at, 3)} – ${time(this.#to / s.rate, 3)}`].join("  ·  ");
  }

  // ---- editing

  #copy() {
    if (this.#from !== this.#to) clipboard = part(this.sound, this.#from, this.#to);
    this.#buttons();
  }
  #cut() {
    this.#copy();
    this.#delete();
  }
  #delete() { if (this.#from !== this.#to) this.#set(replace(this.sound, this.#from, this.#to), this.#from); }
  #insert(sound) {
    if (!sound) return;
    const at = this.#from, before = lengthOf(this.sound), next = replace(this.sound, at, this.#to, sound);
    this.#set(next, at, at + lengthOf(next) - before + this.#to - at);
    if (!before) this.#fit();
  }
  async #addSilence() {
    const T = this.#T, answer = await askFields(this.element, { title: T.silence, ok: T.ok, cancel: T.cancel, fields: [{ name: "ms", label: T.milliseconds, type: "number", value: 500, min: 1, max: 60000 }] });
    if (!answer) return;
    this.#to = this.#from;
    this.#insert(silence(this.sound.rate, Math.round(answer.ms / 1000 * this.sound.rate)));
  }

  // ---- playing

  /** The sample that is heard now. */
  #position() {
    const p = this.#player;
    if (!p) return this.#from;
    const passed = Math.max(0, (p.context.currentTime - p.time)) * this.sound.rate, at = p.at + passed;
    return this.#isLooping && at >= p.to ? p.from + (at - p.from) % (p.to - p.from) : Math.min(at, p.to);
  }
  #startPlaying(at = null) {
    this.#stopPlaying(false);
    const [from, to] = this.#from === this.#to && !this.#isLooping ? [this.#from >= lengthOf(this.sound) ? 0 : this.#from, lengthOf(this.sound)] : this.#range(), s = this.sound;
    if (to <= from) return;
    const c = context(), buffer = c.createBuffer(s.channels.length, lengthOf(s), s.rate), node = c.createBufferSource();
    s.channels.forEach((data, i) => buffer.copyToChannel(data, i));
    c.resume();
    Object.assign(node, { buffer, loop: this.#isLooping, loopStart: from / s.rate, loopEnd: to / s.rate });
    node.connect(c.destination);
    const begin = at !== null && at >= from && at < to ? at : from;
    if (this.#isLooping) node.start(0, begin / s.rate);
    else node.start(0, begin / s.rate, (to - begin) / s.rate);
    const player = this.#player = { node, context: c, time: c.currentTime, at: begin, from, to };
    node.onended = () => { if (this.#player === player) this.#stopPlaying(); };
    this.#buttons();
    this.#redraw();
  }
  #stopPlaying(shows = true) {
    const p = this.#player;
    if (!p) return;
    this.#player = null;
    p.node.onended = null;
    p.node.stop();
    p.node.disconnect();
    if (shows) this.#buttons();
    this.#redraw();
  }
  #toggle() {
    if (!this.#player) return this.#startPlaying();
    // a pause: playing goes on from here, unless a part is selected
    const at = Math.round(this.#position());
    this.#stopPlaying(false);
    if (this.#from === this.#to) this.#from = this.#to = at;
    this.#buttons();
  }
  #toStart() {
    const wasPlaying = !!this.#player;
    this.#stopPlaying(false);
    if (this.#from === this.#to) this.#from = this.#to = 0;
    this.#show(this.#from / this.sound.rate, this.#span);
    if (wasPlaying) this.#startPlaying();
    this.#buttons();
  }

  // ---- recording

  async #listMicrophones() {
    const all = (await navigator.mediaDevices?.enumerateDevices().catch(() => []) ?? []).filter(d => d.kind === "audioinput" && d.deviceId && !["default", "communications"].includes(d.deviceId)), chosen = this.#microphone.value;
    this.#microphone.replaceChildren(make("option", { value: "" }, this.#T.defaultMicrophone), ...all.map((d, i) => make("option", { value: d.deviceId }, d.label || `${this.#T.microphone} ${i + 1}`)));
    this.#microphone.value = all.some(d => d.deviceId === chosen) ? chosen : "";
    this.#microphone.hidden = all.length < 2;
  }
  async #toggleRecording() {
    if (this.#recording) return this.#recording.recorder?.stop();
    this.#stopPlaying(false);
    const mine = this.#recording = {};
    this.#level = [];
    this.#buttons();
    try {
      const stream = mine.stream = await navigator.mediaDevices.getUserMedia({ audio: this.#microphone.value ? { deviceId: { ideal: this.#microphone.value } } : true });
      // their names are only told once the microphone is allowed
      this.#listMicrophones();
      if (this.#recording !== mine) return stream.getTracks().forEach(t => t.stop());
      const c = context(), analyser = c.createAnalyser(), recorder = mine.recorder = new MediaRecorder(stream), parts = [];
      c.resume();
      (mine.source = c.createMediaStreamSource(stream)).connect(analyser);
      mine.analyser = analyser;
      mine.time = performance.now();
      recorder.ondataavailable = e => parts.push(e.data);
      recorder.onstop = async () => {
        this.#endRecording();
        try {
          const found = await decode(new Uint8Array(await new Blob(parts).arrayBuffer()), this.sound.rate);
          if (!this.#isDestroyed) this.#insert(found);
        } catch { this.#say(this.#T.noRecording); }
      };
      recorder.start();
      this.#redraw();
    } catch (e) {
      console.warn("Codebude:", e);
      this.#endRecording();
      this.#say(this.#T.noMicrophone);
    }
  }
  #endRecording() {
    const r = this.#recording;
    this.#recording = null;
    r?.source?.disconnect();
    r?.stream?.getTracks().forEach(t => t.stop());
    if (!this.#isDestroyed) {
      this.#buttons();
      this.#redraw();
    }
  }

  // ---- the part of time that is seen

  get #length() { return Math.max(0.5, secondsOf(this.sound)); }
  #show(start, span) {
    this.#span = Math.max(Math.min(0.5, 50 / this.sound.rate), Math.min(this.#length, span));
    this.#start = Math.max(0, Math.min(this.#length - this.#span, start));
    this.#redraw();
  }
  #fit() { this.#show(0, this.#length); }
  #zoom(factor, x = this.#canvas.clientWidth / 2) {
    const share = x / this.#canvas.clientWidth, at = this.#start + share * this.#span, span = this.#span / factor;
    this.#show(at - share * Math.min(span, this.#length), span);
  }

  #listen() {
    const canvas = this.#canvas, sample = e => {
      const box = canvas.getBoundingClientRect(), at = Math.round((this.#start + (e.clientX - box.left) / box.width * this.#span) * this.sound.rate);
      return Math.max(0, Math.min(lengthOf(this.sound), at));
    };
    this.#watch = new ResizeObserver(() => this.#redraw());
    this.#watch.observe(canvas);
    canvas.onpointerdown = e => {
      if (e.button || this.#recording) return;
      canvas.focus({ preventScroll: true });
      e.preventDefault();
      try { canvas.setPointerCapture(e.pointerId); } catch { } // a simulated pointer
      this.#stopPlaying(false);
      const at = sample(e);
      // the Shift key moves the end that is nearer
      this.#anchor = e.shiftKey ? (at - this.#from > this.#to - at ? this.#from : this.#to) : at;
      this.#choose(this.#anchor, at);
    };
    canvas.onpointermove = e => { if (this.#anchor !== null) this.#choose(this.#anchor, sample(e)); };
    canvas.onpointerup = canvas.onpointercancel = () => {
      if (this.#anchor === null) return;
      // a click that shook a little selects nothing
      if ((this.#to - this.#from) / this.sound.rate / this.#span * canvas.clientWidth < 3) this.#choose(this.#anchor, this.#anchor);
      this.#anchor = null;
    };
    canvas.ondblclick = () => this.#choose(0, lengthOf(this.sound));
    canvas.addEventListener("wheel", e => {
      e.preventDefault();
      const unit = e.deltaMode === 1 ? 30 : 1;
      if (e.ctrlKey || e.metaKey) this.#zoom(Math.exp(-Math.max(-60, Math.min(60, e.deltaY * unit)) / 180), e.clientX - canvas.getBoundingClientRect().left);
      else this.#show(this.#start + (e.deltaX + e.deltaY) * unit / canvas.clientWidth * this.#span, this.#span);
    }, { passive: false });
  }

  #choose(a, b) {
    this.#from = Math.min(a, b);
    this.#to = Math.max(a, b);
    this.#message = "";
    this.#buttons();
    this.#redraw();
  }

  #key(e) {
    if (isTyping(e)) return;
    const key = e.key.toLowerCase(), isOnButton = e.composedPath()[0].localName === "button";
    if (e.ctrlKey || e.metaKey) {
      const action = { z: () => e.shiftKey ? this.redo() : this.undo(), y: () => this.redo(), a: () => this.#choose(0, lengthOf(this.sound)), c: () => this.#copy(), x: () => this.#cut(), v: () => this.#insert(clipboard), "+": () => this.#zoom(1.6), "=": () => this.#zoom(1.6), "-": () => this.#zoom(1 / 1.6), 0: () => this.#fit() }[key];
      if (!action) return;
      if (!this.#recording) action();
    } else if (key === " " && !isOnButton) {
      if (!this.#play.disabled) this.#toggle();
    } else if ((key === "delete" || key === "backspace") && !this.#recording) this.#delete();
    else if (key === "home") this.#toStart();
    else return;
    e.preventDefault();
    e.stopPropagation();
  }

  // ---- drawing

  #redraw() { this.#frame ||= requestAnimationFrame(() => this.#draw()); }

  #draw() {
    this.#frame = 0;
    const canvas = this.#canvas, ratio = devicePixelRatio || 1, w = canvas.clientWidth, h = canvas.clientHeight, s = this.sound, all = lengthOf(s);
    if (!w || !h) return;
    if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) Object.assign(canvas, { width: Math.round(w * ratio), height: Math.round(h * ratio) });
    const c = canvas.getContext("2d"), css = getComputedStyle(canvas), colour = name => css.getPropertyValue("--" + name).trim(), x = i => (i / s.rate - this.#start) / this.#span * w, ruler = 20;
    c.setTransform(ratio, 0, 0, ratio, 0, 0);
    c.clearRect(0, 0, w, h);
    if (this.#recording) {
      const r = this.#recording;
      if (r.analyser) {
        const data = new Float32Array(r.analyser.fftSize);
        r.analyser.getFloatTimeDomainData(data);
        this.#level.push(data.reduce((m, v) => Math.max(m, Math.abs(v)), 0));
        const seen = this.#level.slice(-w);
        c.fillStyle = colour("error");
        seen.forEach((v, i) => c.fillRect(i, h / 2 - v * h / 2, 1, Math.max(1, v * h)));
        this.#status.textContent = this.#T.recording(time((performance.now() - r.time) / 1000, 1));
      }
      return this.#redraw();
    }
    const each = (h - ruler) / s.channels.length, step = this.#span / w * s.rate;
    if (this.#from !== this.#to) {
      c.fillStyle = colour("selection");
      c.fillRect(x(this.#from), 0, x(this.#to) - x(this.#from), h - ruler);
    }
    s.channels.forEach((data, ch) => {
      const middle = each * (ch + 0.5), high = each / 2 - 3;
      c.fillStyle = colour("line");
      c.fillRect(0, middle, w, 1);
      c.fillStyle = colour("accent");
      for (let px = 0; px < w; px++) {
        const from = Math.floor((this.#start + px / w * this.#span) * s.rate), to = Math.min(all, Math.max(from + 1, Math.ceil(from + step))), jump = Math.max(1, Math.floor((to - from) / 60));
        if (from >= all) break;
        let low = 1, top = -1;
        for (let i = from; i < to; i += jump) {
          if (data[i] < low) low = data[i];
          if (data[i] > top) top = data[i];
        }
        c.fillRect(px, middle - top * high, 1, Math.max(1, (top - low) * high));
      }
    });
    // the ruler
    let tick = 10 ** Math.floor(Math.log10(this.#span / w * 70));
    tick *= [1, 2, 5, 10].find(f => f * tick / this.#span * w >= 70) ?? 10;
    c.fillStyle = colour("panel");
    c.fillRect(0, h - ruler, w, ruler);
    c.fillStyle = colour("soft");
    c.font = "11px system-ui, sans-serif";
    const digits = Math.max(0, -Math.floor(Math.log10(tick) + 1e-9));
    for (let i = Math.ceil(this.#start / tick - 1e-9); i * tick <= this.#start + this.#span; i++) {
      const at = (i * tick - this.#start) / this.#span * w;
      c.fillRect(at, h - ruler, 1, 5);
      c.fillText(time(i * tick, digits), at + 3, h - 5);
    }
    const line = (at, name) => {
      c.fillStyle = colour(name);
      c.fillRect(Math.min(w - 2, Math.max(0, x(at) - 1)), 0, 2, h - ruler);
    };
    if (this.#from === this.#to) line(this.#from, "text");
    if (!all) {
      c.fillStyle = colour("soft");
      c.font = "14px system-ui, sans-serif";
      c.fillText(this.#T.emptyHint, 14, 26, w - 28);
    }
    if (this.#player) {
      const at = this.#position(), seconds = at / s.rate;
      line(at, "error");
      if (seconds > this.#start + this.#span || seconds < this.#start) this.#show(seconds - this.#span * 0.05, this.#span);
      this.#redraw();
    }
  }

  hide() {
    this.#stopPlaying();
    if (this.#recording) this.#recording.recorder?.stop();
    this.flush();
  }
  destroy() {
    this.hide();
    this.#isDestroyed = true;
    if (this.#recording) this.#endRecording();
    this.#watch.disconnect();
    cancelAnimationFrame(this.#frame);
  }
}
