// Shaders (.frag) with what they do to a picture beside them, as Scratch for Java draws it.
import { History, button, gap, make } from "./edit-parts.js";

export const newShader = () => `// costume: the picture, uv: where in it, from (0, 0) top left to (1, 1), time: seconds
void main() {
  vec4 c = texture(costume, uv);
  float grey = (c.r + c.g + c.b) / 3.0;
  color = vec4(grey, grey, grey, c.a);
}
`;
const HEAD = `#version 300 es
precision highp float;
precision highp int;
uniform sampler2D costume;
uniform vec2 resolution;
uniform float time;
in vec2 uv;
out vec4 fragColor;
vec4 color;
#define main _student
#line 1
`, TAIL = `
#undef main
void main() {
  color = vec4(0.0);
  _student();
  fragColor = vec4(color.rgb * color.a, color.a);
}
`, VERTEX = `#version 300 es
in vec2 at;
out vec2 uv;
void main() {
  uv = vec2(at.x, 1.0 - at.y);
  gl_Position = vec4(at * 2.0 - 1.0, 0.0, 1.0);
}
`;
const OWN = new Set(["costume", "resolution", "time"]);

/** The uniforms a shader declares: [{ type, name, isArray }]. */
export function uniformsOf(source) {
  const text = source.replace(/\/\*[^]*?\*\/|\/\/.*/g, "");
  return [...text.matchAll(/\buniform\s+(?:(?:low|medium|high)p\s+)?(\w+)\s*(\[[^\]]*\])?\s*([^;]+);/g)].flatMap(([, type, array, names]) => names.split(",").map(n => {
    const m = /^\s*(\w+)\s*(\[[^\]]*\])?/.exec(n);
    return m && !OWN.has(m[1]) ? { type, name: m[1], isArray: !!(array || m[2]) } : null;
  })).filter(Boolean);
}
/** Values the project's Java sets with plain numbers: name → [numbers]. */
export function valuesIn(sources) {
  const found = new Map();
  for (const text of Object.values(sources)) {
    for (const [, name, args] of text.matchAll(/\.\s*set\s*\(\s*"(\w+)"\s*,\s*([^;]*?)\)\s*;/g)) {
      const parts = args.replace(/^new\s+(Vector2|Color)\s*\(/, "").replace(/\)$/, "").split(",").map(p => p.trim()), scale = /^new\s+Color/.test(args) ? 1 / 255 : 1;
      const numbers = parts.map(p => p === "true" ? 1 : p === "false" ? 0 : /^-?(\d+\.?\d*|\.\d+)[fd]?$/i.test(p) ? parseFloat(p) * scale : NaN);
      if (numbers.every(Number.isFinite)) found.set(name, scale < 1 && numbers.length === 3 ? [...numbers, 1] : numbers);
    }
  }
  return found;
}

export class ShaderEditor {
  #T; #o; #history; #source; #canvas; #gl = null; #program = null; #texture = null; #size = [1, 1]; #uniforms; #values = new Map(); #problem; #picture; #frame = 0; #isDestroyed = false; #undo; #redo; #isPaused = false; #time = 0; #last = 0; #typing = 0;

  static async open(text, options) {
    const editor = new ShaderEditor(text, options);
    await editor.#showPicture();
    editor.#compile();
    return editor;
  }

  constructor(text, options) {
    const T = this.#T = options.T;
    this.#o = options;
    this.#history = new History(text, s => s.length * 2);
    this.#source = make("textarea", { value: text, spellcheck: false, autocapitalize: "off", autocomplete: "off", ariaLabel: T.shaderSource, wrap: "off" });
    this.#source.oninput = () => {
      clearTimeout(this.#typing);
      this.#typing = setTimeout(() => this.#commit(), 350);
    };
    this.#source.onchange = () => this.#commit();
    this.#source.onkeydown = e => {
      if (e.key !== "Tab" || e.shiftKey) return;
      e.preventDefault();
      this.#source.setRangeText("  ", this.#source.selectionStart, this.#source.selectionEnd, "end");
      this.#source.oninput();
    };
    this.#canvas = make("canvas", { ariaLabel: T.shaderPicture, role: "img" });
    this.#uniforms = make("div", { className: "uniforms" });
    this.#problem = make("div", { className: "shader-problems", role: "status" });
    const pictures = options.pictures();
    this.#picture = make("select", { ariaLabel: T.picture, title: T.picture, onchange: () => this.#showPicture().then(() => this.#start()) }, make("option", { value: "" }, T.testPicture), ...pictures.map(p => make("option", { value: p }, p)));
    // the picture the code draws with this shader, if it names one near it
    const user = Object.values(options.sources()).find(t => t.includes(JSON.stringify(options.codePath)));
    this.#picture.value = pictures.find(p => user?.includes(p.slice(p.lastIndexOf("/") + 1))) ?? pictures[0] ?? "";
    for (const [name, value] of valuesIn(options.sources())) this.#values.set(name, value);
    this.#undo = button("undo", T.undo, () => this.undo());
    this.#redo = button("redo", T.redo, () => this.redo());
    const pause = button("pause", T.shaderPause, () => {
      this.#isPaused = !this.#isPaused;
      pause.ariaPressed = String(this.#isPaused);
      this.#start();
    });
    pause.ariaPressed = "false";
    this.element = make("section", { className: "tool shader-editor" },
      make("div", { className: "tool-bar" }, this.#undo, this.#redo, gap(), pause, this.#picture, make("span", { className: "space" }), button("code", T.copyCode, () => this.#copy(), { text: true })),
      make("div", { className: "shader-parts" }, this.#source, make("div", { className: "shader-side" }, make("div", { className: "shader-picture" }, this.#canvas), this.#uniforms)), this.#problem);
    this.#buttons();
  }

  #copy() {
    const name = this.#o.codePath.slice(this.#o.codePath.lastIndexOf("/") + 1).replace(/\.\w+$/, ""), code = `this.getShaders().add(${JSON.stringify(name)}, ${JSON.stringify(this.#o.codePath)});`;
    navigator.clipboard?.writeText(code).catch(() => { });
    this.#tell([this.#T.codeCopied(code)]);
  }
  #commit() {
    clearTimeout(this.#typing);
    const text = this.#source.value;
    if (this.#isDestroyed || text === this.#history.state) return;
    this.#history.push(text);
    this.#o.onChange(text);
    this.#compile();
    this.#buttons();
  }
  undo() { this.#step(() => this.#history.undo()); }
  redo() { this.#step(() => this.#history.redo()); }
  #step(go) {
    this.#commit();
    if (!go()) return;
    this.#source.value = this.#history.state;
    this.#o.onChange(this.#history.state);
    this.#compile();
    this.#buttons();
  }
  #buttons() {
    this.#undo.disabled = !this.#history.canUndo;
    this.#redo.disabled = !this.#history.canRedo;
  }
  #tell(lines) { this.#problem.replaceChildren(...lines.map(l => make("p", {}, l))); }

  // ---- the picture

  async #showPicture() {
    const path = this.#picture.value, image = path && await this.#o.files.image(path).catch(() => null), c = make("canvas", { width: 160, height: 120 });
    if (image) {
      const k = Math.min(1, 1024 / Math.max(image.naturalWidth, image.naturalHeight));
      Object.assign(c, { width: Math.max(1, Math.round(image.naturalWidth * k)), height: Math.max(1, Math.round(image.naturalHeight * k)) });
      c.getContext("2d").drawImage(image, 0, 0, c.width, c.height);
    } else {
      const g = c.getContext("2d"), sky = g.createLinearGradient(0, 0, 0, 120);
      sky.addColorStop(0, "#4d96ff");
      sky.addColorStop(1, "#ffd93d");
      g.fillStyle = sky;
      g.fillRect(0, 0, 160, 120);
      g.fillStyle = "#e03131";
      g.beginPath();
      g.arc(55, 60, 30, 0, 7);
      g.fill();
      g.fillStyle = "#1f7a3a";
      g.fillRect(95, 45, 45, 55);
    }
    const gl = this.#open();
    if (!gl) return;
    this.#size = [c.width, c.height];
    // small pixel art is shown larger
    const shown = Math.max(1, Math.min(8, Math.floor(260 / Math.max(c.width, c.height))));
    Object.assign(this.#canvas, { width: c.width * shown, height: c.height * shown });
    gl.bindTexture(gl.TEXTURE_2D, this.#texture ??= gl.createTexture());
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
    for (const [key, value] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, shown > 1 ? gl.NEAREST : gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, key, value);
    this.#start();
  }
  #open() {
    if (this.#gl) return this.#gl;
    const gl = this.#gl = this.#canvas.getContext("webgl2", { premultipliedAlpha: true, preserveDrawingBuffer: true });
    if (!gl) return this.#tell([this.#T.noShaders]), null;
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    return gl;
  }
  #compile() {
    const gl = this.#open(), source = this.#source.value;
    if (!gl) return;
    const shader = (type, text) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, text);
      gl.compileShader(s);
      return s;
    };
    const program = gl.createProgram(), parts = [shader(gl.VERTEX_SHADER, VERTEX), shader(gl.FRAGMENT_SHADER, HEAD + source + TAIL)];
    for (const s of parts) gl.attachShader(program, s);
    gl.bindAttribLocation(program, 0, "at");
    gl.linkProgram(program);
    const log = gl.getProgramParameter(program, gl.LINK_STATUS) ? null : gl.getShaderInfoLog(parts[1]) || gl.getProgramInfoLog(program) || "?";
    for (const s of parts) gl.deleteShader(s);
    if (log) {
      // the last one that worked stays in sight
      gl.deleteProgram(program);
      const lines = [...log.matchAll(/ERROR:\s*\d+:(\d+):\s*(.*)/g)].map(([, line, text]) => this.#T.shaderLine(line, text.replaceAll("_student", "main")));
      return this.#tell(lines.length ? lines : [log.trim()]);
    }
    if (this.#program) gl.deleteProgram(this.#program);
    this.#program = program;
    this.#tell([]);
    this.#showUniforms();
    this.#start();
  }
  #showUniforms() {
    const T = this.#T, sizes = { float: 1, int: 1, uint: 1, bool: 1, vec2: 2, vec3: 3, vec4: 4 };
    this.#uniforms.replaceChildren(...uniformsOf(this.#source.value).map(({ type, name, isArray }) => {
      const n = sizes[type];
      if (!n || isArray) return make("p", {}, T.uniformByCode(`${type} ${name}`));
      const value = this.#values.get(name) ?? Array(n).fill(type === "float" || type === "vec4" ? 1 : 0);
      while (value.length < n) value.push(0);
      this.#values.set(name, value);
      const set = (i, v) => {
        value[i] = v;
        this.#start();
      };
      const colour = n > 2 && /colou?r|farbe|tint/i.test(name) ? make("input", { type: "color", ariaLabel: name, value: "#" + value.slice(0, 3).map(v => Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, "0")).join(""), oninput: e => [1, 3, 5].forEach((at, i) => set(i, parseInt(e.target.value.slice(at, at + 2), 16) / 255)) }) : null;
      return make("label", {}, make("span", {}, name), ...colour ? [colour] : type === "bool" ? [make("input", { type: "checkbox", checked: !!value[0], onchange: e => set(0, e.target.checked ? 1 : 0) })]
        : Array.from({ length: n }, (_, i) => make("input", { type: "number", step: type === "float" || n > 1 ? 0.1 : 1, value: Math.round(value[i] * 1000) / 1000, ariaLabel: n > 1 ? `${name} ${"xyzw"[i]}` : name, oninput: e => Number.isFinite(e.target.valueAsNumber) && set(i, e.target.valueAsNumber) })));
    }));
  }
  #start() {
    this.#last = 0;
    this.#frame ||= requestAnimationFrame(t => this.#draw(t));
  }
  #draw(now) {
    this.#frame = 0;
    const gl = this.#gl, p = this.#program;
    if (this.#isDestroyed || !gl || !p || gl.isContextLost()) return;
    if (!this.#isPaused && this.#last) this.#time += (now - this.#last) / 1000;
    this.#last = now;
    gl.viewport(0, 0, this.#canvas.width, this.#canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(p);
    const at = name => gl.getUniformLocation(p, name);
    gl.uniform1i(at("costume"), 0);
    gl.uniform2f(at("resolution"), ...this.#size);
    gl.uniform1f(at("time"), this.#time);
    for (const { type, name, isArray } of uniformsOf(this.#source.value)) {
      const v = this.#values.get(name), place = at(name);
      if (!v || !place || isArray) continue;
      if (type === "int" || type === "bool") gl.uniform1i(place, Math.round(v[0]));
      else if (type === "uint") gl.uniform1ui(place, Math.max(0, Math.round(v[0])));
      else gl[{ float: "uniform1f", vec2: "uniform2f", vec3: "uniform3f", vec4: "uniform4f" }[type]]?.(place, ...v.slice(0, { float: 1, vec2: 2, vec3: 3, vec4: 4 }[type]));
    }
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    // only a shader with time moves, and only while it is seen
    if (at("time") && !this.#isPaused && this.element.isConnected && this.#canvas.offsetParent) this.#frame = requestAnimationFrame(t => this.#draw(t));
  }

  refresh() { this.#start(); }
  async flush() { this.#commit(); }
  hide() { }
  destroy() {
    this.#commit();
    this.#isDestroyed = true;
    cancelAnimationFrame(this.#frame);
    this.#gl?.getExtension("WEBGL_lose_context")?.loseContext();
  }
}
