const HOST = "zeichnen.internal.ZeichnenHost.";
/** Milliseconds of Java callback work per animation frame. */
const STEP = 40;

const now = () => performance.now();
const color = (r, g, b) => "#" + ((r << 16) + (g << 8) + b).toString(16).padStart(6, "0");
const points = (xs, ys, n) => Array.from({ length: n }, (_, i) => `(${xs[i]}|${ys[i]})`);

/** The char AWT's keyTyped would report for a browser key, or undefined. */
export function keyChar(key, withCtrlOrAlt = false) {
  if (withCtrlOrAlt) return undefined;
  if ([...key].length === 1) return key;
  return {
    Enter: "\n",
    Tab: "\t",
    Backspace: "\b",
    Escape: "\u001b",
    Delete: "\u007f",
  }[key];
}

function canvas2d(width, height) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, width);
  canvas.height = Math.max(1, height);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("This browser has no 2D canvas.");
  return { canvas, context };
}

function editable(target) {
  return target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName || ""));
}

/**
 * The browser half of Zeichnen mit Java. Java owns the figures and calls the
 * natives below; this object owns canvases, callback coroutines and DOM input.
 */
export function create(session) {
  let J = null;
  let host = null;
  let root = null;
  let visible = null;
  let visibleContext = null;
  let shown = false;
  let screenDirty = false;
  let nextId = 1;
  let ended = false;
  let paintTask = null;
  let keyTask = null;
  let listening = false;
  const surfaces = new Map();
  const tasks = new Set();
  const timerTasks = new Map();
  const keyQueue = [];

  const natives = {
    [HOST + "registerNative"](id, object) {
      const surface = surfaces.get(id);
      if (surface) surface.java = object;
    },
    [HOST + "createSurface"](width, height, persistent) {
      const id = nextId++;
      const surface = {
        id, width, height, persistent, java: null,
        canvas: null, context: null, operations: [],
        dirty: true, version: 0, painting: false, destroyed: false,
        interval: 0, nextTick: 0, timerBusy: false, keys: false,
        title: "", info: "", infoVisible: false, infoElement: null,
      };
      if (typeof document !== "undefined") {
        const layer = canvas2d(width, height);
        surface.canvas = layer.canvas;
        surface.context = layer.context;
      }
      surfaces.set(id, surface);
      clear(surface);
      resize();
      return id;
    },
    [HOST + "destroySurface"](id) {
      const surface = surfaces.get(id);
      if (!surface) return;
      surface.destroyed = true;
      surface.java = null;
      surface.interval = 0;
      surface.keys = false;
      surface.infoElement?.remove();
      if (surface.canvas) {
        surface.canvas.width = 1;
        surface.canvas.height = 1;
      }
      surfaces.delete(id);
      timerTasks.delete(id);
      updateKeyListener();
      resize();
    },
    [HOST + "invalidate"](id) {
      const surface = surfaces.get(id);
      if (!surface || surface.destroyed) return;
      // A repaint requested from inside paint remains dirty for the next pass.
      surface.dirty = true;
      surface.version++;
    },
    [HOST + "beginPaint"](id) {
      const surface = surfaces.get(id);
      if (!surface) return;
      surface.painting = true;
      // Turtle strokes are persistent. Ordinary figures are reconstructed.
      if (!surface.persistent) clear(surface);
    },
    [HOST + "endPaint"](id) {
      const surface = surfaces.get(id);
      if (!surface) return;
      surface.painting = false;
      screenDirty = true;
    },
    [HOST + "setTimer"](id, milliseconds, on) {
      const surface = surfaces.get(id);
      if (!surface) return;
      if (!on) {
        surface.interval = 0;
        surface.nextTick = 0;
        surface.timerBusy = false;
        timerTasks.delete(id);
        return;
      }
      surface.interval = Math.max(1, milliseconds);
      surface.nextTick = now() + surface.interval;
    },
    [HOST + "listenKeys"](id, on) {
      const surface = surfaces.get(id);
      if (!surface) return;
      surface.keys = on;
      updateKeyListener();
    },
    [HOST + "setTitle"](id, title) {
      const surface = surfaces.get(id);
      if (!surface) return;
      surface.title = title;
      updateTitle();
    },
    [HOST + "setInfo"](id, text, visible) {
      const surface = surfaces.get(id);
      if (!surface) return;
      surface.info = text;
      surface.infoVisible = visible;
      updateInfo(surface);
    },
  };

  function record(surface, operation, rgb, values) {
    // As in the old runtime, the operation log is the headless backend.
    if (!surface.context) surface.operations.push(`${operation} ${values.join(" ")} ${color(...rgb)}`.replace("  ", " "));
    screenDirty = true;
  }

  function clear(surface) {
    surface.operations = [];
    if (surface.context) {
      surface.context.save();
      surface.context.globalAlpha = 1;
      surface.context.fillStyle = "#ffffff";
      surface.context.fillRect(0, 0, surface.width, surface.height);
      surface.context.restore();
    }
    screenDirty = true;
  }

  function line(surface, x1, y1, x2, y2, rgb) {
    record(surface, "drawLine", rgb, [x1, y1, x2, y2]);
    const c = surface.context;
    if (!c) return;
    c.save();
    c.fillStyle = c.strokeStyle = color(...rgb);
    c.lineWidth = 1;
    if (x1 === x2 && y1 === y2) c.fillRect(x1, y1, 1, 1);
    else {
      c.beginPath();
      c.moveTo(x1 + 0.5, y1 + 0.5);
      c.lineTo(x2 + 0.5, y2 + 0.5);
      c.stroke();
    }
    c.restore();
  }

  function rect(surface, x, y, width, height, rgb, filled) {
    record(surface, filled ? "fillRect" : "drawRect", rgb, [x, y, width, height]);
    const c = surface.context;
    if (!c || (filled ? width <= 0 || height <= 0 : width < 0 || height < 0)) return;
    c.save();
    c.fillStyle = c.strokeStyle = color(...rgb);
    c.lineWidth = 1;
    c.beginPath();
    c.rect(x + (filled ? 0 : 0.5), y + (filled ? 0 : 0.5), width, height);
    if (filled) c.fill(); else c.stroke();
    c.restore();
  }

  function oval(surface, x, y, width, height, rgb, filled) {
    record(surface, filled ? "fillOval" : "drawOval", rgb, [x, y, width, height]);
    const c = surface.context;
    if (!c || (filled ? width <= 0 || height <= 0 : width < 0 || height < 0)) return;
    c.save();
    c.fillStyle = c.strokeStyle = color(...rgb);
    c.lineWidth = 1;
    c.beginPath();
    c.ellipse(x + width / 2 + (filled ? 0 : 0.5), y + height / 2 + (filled ? 0 : 0.5),
      Math.max(0, width / 2), Math.max(0, height / 2), 0, 0, 2 * Math.PI);
    if (filled) c.fill(); else c.stroke();
    c.restore();
  }

  function polygon(surface, xs, ys, n, rgb, mode) {
    n = Math.min(n, xs.length, ys.length);
    const operation = mode === "fill" ? "fillPolygon" : mode === "closed" ? "drawPolygon" : "drawPolyline";
    record(surface, operation, rgb, points(xs, ys, Math.max(0, n)));
    const c = surface.context;
    if (!c || n < 1 || mode === "fill" && n < 3) return;
    c.save();
    c.fillStyle = c.strokeStyle = color(...rgb);
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(xs[0] + (mode === "fill" ? 0 : 0.5), ys[0] + (mode === "fill" ? 0 : 0.5));
    for (let i = 1; i < n; i++) c.lineTo(xs[i] + (mode === "fill" ? 0 : 0.5), ys[i] + (mode === "fill" ? 0 : 0.5));
    if (mode !== "open") c.closePath();
    if (mode === "fill") c.fill(); else c.stroke();
    c.restore();
  }

  function arc(surface, x, y, width, height, startAngle, arcAngle, rgb, filled) {
    record(surface, filled ? "fillArc" : "drawArc", rgb, [x, y, width, height, startAngle, arcAngle]);
    const c = surface.context;
    if (!c || width <= 0 || height <= 0 || arcAngle === 0) return;
    // AWT angles run counterclockwise, with zero degrees at three o'clock.
    const cx = x + width / 2, cy = y + height / 2;
    const steps = Math.max(4, Math.ceil(Math.abs(arcAngle) / 5));
    const ps = filled ? [[cx, cy]] : [];
    for (let i = 0; i <= steps; i++) {
      const a = (startAngle + arcAngle * i / steps) / 180 * Math.PI;
      ps.push([cx + Math.cos(a) * width / 2, cy - Math.sin(a) * height / 2]);
    }
    c.save();
    c.fillStyle = c.strokeStyle = color(...rgb);
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(ps[0][0] + (filled ? 0 : 0.5), ps[0][1] + (filled ? 0 : 0.5));
    for (let i = 1; i < ps.length; i++) c.lineTo(ps[i][0] + (filled ? 0 : 0.5), ps[i][1] + (filled ? 0 : 0.5));
    if (filled) { c.closePath(); c.fill(); } else c.stroke();
    c.restore();
  }

  function text(surface, value, x, y, rgb) {
    record(surface, "drawString", rgb, [JSON.stringify(value), x, y]);
    const c = surface.context;
    if (!c) return;
    c.save();
    c.fillStyle = color(...rgb);
    c.font = "12px Arial, sans-serif";
    c.textBaseline = "alphabetic";
    c.fillText(value, x, y);
    c.restore();
  }

  Object.assign(natives, {
    [HOST + "drawLine"]: (id, x1, y1, x2, y2, r, g, b) => withSurface(id, s => line(s, x1, y1, x2, y2, [r, g, b])),
    [HOST + "drawRect"]: (id, x, y, w, h, r, g, b) => withSurface(id, s => rect(s, x, y, w, h, [r, g, b], false)),
    [HOST + "fillRect"]: (id, x, y, w, h, r, g, b) => withSurface(id, s => rect(s, x, y, w, h, [r, g, b], true)),
    [HOST + "drawOval"]: (id, x, y, w, h, r, g, b) => withSurface(id, s => oval(s, x, y, w, h, [r, g, b], false)),
    [HOST + "fillOval"]: (id, x, y, w, h, r, g, b) => withSurface(id, s => oval(s, x, y, w, h, [r, g, b], true)),
    [HOST + "drawPolyline"]: (id, xs, ys, n, r, g, b) => withSurface(id, s => polygon(s, xs, ys, n, [r, g, b], "open")),
    [HOST + "drawPolygon"]: (id, xs, ys, n, r, g, b) => withSurface(id, s => polygon(s, xs, ys, n, [r, g, b], "closed")),
    [HOST + "fillPolygon"]: (id, xs, ys, n, r, g, b) => withSurface(id, s => polygon(s, xs, ys, n, [r, g, b], "fill")),
    [HOST + "drawArc"]: (id, x, y, w, h, start, arcAngle, r, g, b) => withSurface(id, s => arc(s, x, y, w, h, start, arcAngle, [r, g, b], false)),
    [HOST + "fillArc"]: (id, x, y, w, h, start, arcAngle, r, g, b) => withSurface(id, s => arc(s, x, y, w, h, start, arcAngle, [r, g, b], true)),
    [HOST + "drawString"]: (id, value, x, y, r, g, b) => withSurface(id, s => text(s, value, x, y, [r, g, b])),
  });

  function withSurface(id, body) {
    const surface = surfaces.get(id);
    if (surface && !surface.destroyed) body(surface);
  }

  function size() {
    let width = 1, height = 1;
    for (const surface of surfaces.values()) {
      width = Math.max(width, surface.width);
      height = Math.max(height, surface.height);
    }
    return { width, height };
  }

  function resize() {
    if (typeof document === "undefined") return;
    const { width, height } = size();
    if (!root) {
      root = document.createElement("div");
      root.tabIndex = 0;
      root.style.position = "relative";
      root.style.overflow = "hidden";
      root.style.background = "white";
      const screen = canvas2d(width, height);
      visible = screen.canvas;
      visibleContext = screen.context;
      visible.style.display = "block";
      visible.tabIndex = 0;
      root.append(visible);
      root.addEventListener("pointerdown", () => visible.focus());
      for (const surface of surfaces.values()) makeInfo(surface);
    } else {
      if (visible.width !== width || visible.height !== height) {
        visible.width = width;
        visible.height = height;
        screenDirty = true;
      }
    }
    root.style.width = width + "px";
    root.style.height = height + "px";
    visible.style.width = width + "px";
    visible.style.height = height + "px";
    updateTitle();
  }

  function makeInfo(surface) {
    if (!root || surface.infoElement) return;
    const element = document.createElement("pre");
    element.style.position = "absolute";
    element.style.left = "8px";
    element.style.top = "8px";
    element.style.margin = "0";
    element.style.padding = "4px";
    element.style.border = "1px solid #777";
    element.style.background = "rgba(255,255,255,0.88)";
    element.style.font = "12px monospace";
    element.style.whiteSpace = "pre";
    element.style.pointerEvents = "none";
    surface.infoElement = element;
    root.append(element);
    updateInfo(surface);
  }

  function updateInfo(surface) {
    if (surface.infoElement) {
      surface.infoElement.textContent = surface.info ?? "";
      surface.infoElement.style.display = surface.infoVisible ? "block" : "none";
    } else if (root) makeInfo(surface);
  }

  function updateTitle() {
    if (root) root.title = [...surfaces.values()].map(s => s.title).filter(Boolean).join(" — ");
  }

  function composite() {
    if (!screenDirty) return;
    if (visibleContext) {
      const { width, height } = size();
      visibleContext.save();
      visibleContext.globalAlpha = 1;
      visibleContext.fillStyle = "#ffffff";
      visibleContext.fillRect(0, 0, width, height);
      for (const surface of surfaces.values()) {
        if (surface.canvas) visibleContext.drawImage(surface.canvas, 0, 0);
        makeInfo(surface);
        updateInfo(surface);
      }
      visibleContext.restore();
    }
    // The record-only backend has no visible canvas, but is still complete.
    screenDirty = false;
  }

  function ensureScreen() {
    if (typeof document === "undefined" || !surfaces.size) return;
    resize();
    if (!shown) {
      shown = true;
      session.show(root, size());
    }
    composite();
  }

  function invoke(name, ...args) {
    const pausable = host?.[name + "$$g"];
    if (pausable) return pausable.apply(host, args);
    return (function* () { host[name](...args); })();
  }

  function addTask(task) {
    tasks.add(task);
    return task;
  }

  function* paintAll(list) {
    for (const surface of list) {
      if (surface.destroyed || !surface.dirty) continue;
      surface.dirty = false;
      const version = surface.version;
      surface.painting = true;
      try {
        yield* invoke("paint$int", surface.id);
      } finally {
        surface.painting = false;
        if (surface.version !== version) surface.dirty = true;
      }
    }
  }

  function* tick(surface) {
    yield* invoke("tick$int", surface.id);
  }

  function* keys(character) {
    for (const surface of [...surfaces.values()]) {
      if (surface.keys && !surface.destroyed) yield* invoke("key$int$char", surface.id, character);
    }
  }

  function finish(task) {
    tasks.delete(task);
    if (task === paintTask) paintTask = null;
    if (task === keyTask) keyTask = null;
    if (task.surface) {
      task.surface.timerBusy = false;
      if (timerTasks.get(task.surface.id) === task) timerTasks.delete(task.surface.id);
    }
  }

  function onKey(event) {
    const path = event.composedPath?.() ?? [], origin = path[0] ?? event.target;
    if (ended || editable(origin)) return;
    const stageHost = root?.getRootNode?.().host;
    const inside = root && origin && origin !== window
      && (root.contains(origin) || path.includes(root) || origin === stageHost);
    if (root && origin && origin !== window && !inside
        && origin !== document.body && origin !== document.documentElement) return;
    const character = keyChar(event.key, event.ctrlKey || event.altKey);
    if (character === undefined || ![...surfaces.values()].some(s => s.keys && !s.destroyed)) return;
    keyQueue.push(character.charCodeAt(0));
    // Do not turn browser editing keys into page navigation while drawing.
    if (["Enter", "Tab", "Backspace", "Escape", "Delete"].includes(event.key)) event.preventDefault();
  }

  function updateKeyListener() {
    if (typeof window === "undefined") return;
    const wanted = !ended && [...surfaces.values()].some(s => s.keys && !s.destroyed);
    if (wanted === listening) return;
    listening = wanted;
    if (wanted) window.addEventListener("keydown", onKey);
    else window.removeEventListener("keydown", onKey);
  }

  return {
    natives,
    begin(module) {
      J = module;
      host = J.zeichnen_internal_ZeichnenHost;
      host?.$clinit?.();
      updateKeyListener();
    },
    get active() {
      return !ended && (screenDirty || tasks.size > 0 || keyQueue.length > 0
        || [...surfaces.values()].some(s => !s.destroyed && (s.dirty || s.interval > 0)));
    },
    frame(timestamp) {
      if (ended) return;
      ensureScreen();
      if (!host) return;

      if (!paintTask) {
        const dirty = [...surfaces.values()].filter(s => s.dirty && !s.destroyed);
        if (dirty.length) paintTask = addTask({ name: "zeichnen: paint", gen: paintAll(dirty), frames: [], wake: 0 });
      }
      for (const surface of surfaces.values()) {
        if (surface.interval > 0 && !surface.timerBusy && timestamp >= surface.nextTick && !timerTasks.has(surface.id)) {
          surface.timerBusy = true;
          surface.nextTick = timestamp + surface.interval;
          const task = addTask({ name: "zeichnen: agiere", gen: tick(surface), frames: [], wake: 0, surface });
          timerTasks.set(surface.id, task);
        }
      }
      if (!keyTask && keyQueue.length) {
        const character = keyQueue.shift();
        keyTask = addTask({ name: "zeichnen: keyTyped", gen: keys(character), frames: [], wake: 0 });
      }

      for (const task of [...tasks]) {
        if (timestamp < task.wake) continue;
        if (session.advance(task, STEP)) finish(task);
        if (session.paused) break;
      }
      composite();
    },
    roots: () => [...surfaces.values()].map(s => s.java).filter(Boolean),
    describe(object) {
      const surface = [...surfaces.values()].find(s => s.java === object);
      return surface ? [["Fläche", `${surface.width}x${surface.height}`], ["Operationen", String(surface.operations.length)]] : [];
    },
    resumed() {
      const timestamp = now();
      for (const surface of surfaces.values()) if (surface.interval > 0) surface.nextTick = timestamp + surface.interval;
    },
    end() {
      ended = true;
      tasks.clear();
      timerTasks.clear();
      keyQueue.length = 0;
      paintTask = keyTask = null;
      for (const surface of surfaces.values()) { surface.interval = 0; surface.timerBusy = false; }
      updateKeyListener();
    },
    dispose() {
      this.end();
      for (const surface of surfaces.values()) {
        surface.infoElement?.remove();
        if (surface.canvas) { surface.canvas.width = 1; surface.canvas.height = 1; }
      }
      surfaces.clear();
      root?.remove();
      root = visible = visibleContext = null;
      shown = false;
      host = J = null;
    },
    /** Headless tests and debugging: a snapshot of one surface's recorded work. */
    inspect(id) {
      const surface = surfaces.get(id);
      return surface && {
        width: surface.width, height: surface.height, persistent: surface.persistent,
        operations: surface.operations.slice(), dirty: surface.dirty, version: surface.version,
        timer: surface.interval, keys: surface.keys, title: surface.title,
        info: surface.info, infoVisible: surface.infoVisible,
      };
    },
  };
}
