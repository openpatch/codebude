// The browser side of Scratch for Java: canvas, input, sound, and the game loop.
import { glApi } from "./gl.js"; // from Scratch for Java's own browser version, see scripts/build.mjs
import { cursors, gamepads, listen, picture } from "./input.js";
import { sound } from "./sound.js";

const PLATFORM = "org.openpatch.scratch.play.";
/** Milliseconds a game step may take before the page gets its turn. */
const STEP = 40;

function openCanvas(js, width, height) {
  const canvas = document.createElement("canvas");
  canvas.tabIndex = 0;
  canvas.style.width = width + "px";
  canvas.style.aspectRatio = `${width} / ${height}`;
  const gl = canvas.getContext("webgl2", { antialias: false, alpha: false, preserveDrawingBuffer: true });
  if (!gl) throw new Error("This browser has no WebGL 2.");

  // the library calls OpenGL by its C names, with the parameter types behind them
  const api = glApi(gl), natives = {};
  for (const name of new Set(Array.from(js.matchAll(/\.(gl[A-Z]\w*\$[\w$]*)\(/g), m => m[1]))) {
    const plain = name.slice(2, name.indexOf("$"));
    let key = plain[0].toLowerCase() + plain.slice(1);
    if (!api[key]) key = key.replace(/s$/, "");
    natives[name] = {
      ReadPixels: (x, y, w, h, format, type, out) => out.set(api.readPixels(x, y, w, h)),
      GetIntegerv: (p, out) => out.set(api.getIntegerv(p)),
      BufferData: (target, data, count, usage) => api.bufferData(target, data.subarray(0, count), usage),
      VertexAttribPointer: (index, size, type, normalized, stride, offset) => api.vertexAttribPointer(index, size, type, normalized, stride, Number(offset)),
    }[plain] ?? api[key] ?? (() => { throw new Error("OpenGL: " + name); });
  }

  /** As many pixels as the screen has for the size the canvas is shown in. */
  const fit = () => {
    const w = Math.max(1, Math.round((canvas.clientWidth || width) * (devicePixelRatio || 1))), h = Math.max(1, Math.round(w * height / width));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
  };
  fit();
  return { canvas, natives, fit, input: listen(canvas, width, height), free: () => gl.getExtension("WEBGL_lose_context")?.loseContext() };
}

/** Channels, samples per second and number of samples of an Ogg Vorbis file. */
function readOgg(bytes) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let last = bytes.length - 14;
  while (last > 0 && v.getUint32(last) !== 0x4f676753) last--; // "OggS"
  return Int32Array.of(v.getUint8(39), v.getUint32(40, true), Number(v.getBigInt64(last + 6, true)));
}

/** The bytes of a PNG file. */
function png(canvas) {
  return Int8Array.from(atob(canvas.toDataURL("image/png").split(",")[1]), c => c.charCodeAt(0));
}

function download(bytes, name) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([bytes], { type: "image/png" }));
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10000);
}

export function create(session) {
  let host = null, screen = null, step = null;
  let last = 0, frames = 0, since = 0, fps = 0;
  /** milliseconds of work for one second of the game */
  let cost = 1;
  const { resources, images } = session.host;
  /** Pictures the program saved itself, by path. */
  const saved = new Map(), plain = path => path.replaceAll("\\", "/").split("/").filter(p => p && p !== ".").join("/");
  /** The compiled property of a Java field: "_name", "_name$Owner" when hidden, or the plain
   *  name in classes the runtime writes by hand (java.util.Random and its kin). */
  const fieldKey = (target, name) => "_" + name in target ? "_" + name
    : Object.keys(target).find(k => k.startsWith("_" + name + "$")) ?? (name in target ? name : "_" + name);
  const pointers = cursors(() => screen.canvas);
  const natives = {
    [PLATFORM + "PlayPlatform.gl0"]: () => screen.natives,
    [PLATFORM + "PlayPlatform.getField"]: (target, name) => target == null ? null : target[fieldKey(target, name)] ?? null,
    [PLATFORM + "PlayPlatform.setField"]: (target, name, value) => { if (target != null) target[fieldKey(target, name)] = value; },
    [PLATFORM + "PlayPlatform.setDouble"]: (target, name, value) => { if (target != null) target[fieldKey(target, name)] = value; },
    [PLATFORM + "PlayPlatform.image"]: name => saved.get(plain(name)) ?? images.get(name.replace(/^\//, "")) ?? null,
    [PLATFORM + "PlayPlatform.list"]: folder => [...resources.keys()].filter(f => f.startsWith(folder + "/")).map(f => f.slice(folder.length + 1)),
    [PLATFORM + "PlayPlatform.ogg"]: readOgg,
    [PLATFORM + "PlayPlatform.png"]: (path, width, height, argb) => {
      const bytes = png(picture(width, height, argb)), name = plain(path);
      const image = new Int32Array(argb.length + 2);
      image.set([width, height]);
      image.set(argb, 2);
      saved.set(name, image);
      if (!session.isSilent) download(bytes, name.split("/").at(-1));
      return bytes;
    },
    [PLATFORM + "PlayDisplay.gamepads"]: gamepads,
    [PLATFORM + "PlayDisplay.cursor"]: pointers.make,
    [PLATFORM + "PlayDisplay.useCursor"]: pointers.use,
    [PLATFORM + "PlayDisplay.dropCursor"]: pointers.drop,
    [PLATFORM + "PlayDisplay.copy"]: text => screen?.input.copy(text),
    [PLATFORM + "PlayDisplay.pasted"]: () => screen?.input.pasted() ?? "",
  };
  const audio = sound(PLATFORM, natives, session.isSilent);
  // browsers start sound only after a click or a key
  addEventListener("pointerdown", audio.unlock, true);
  addEventListener("keydown", audio.unlock, true);

  return {
    natives,
    begin(J) {
      J.org_openpatch_scratch_play_PlayPlatform.install$();
      host = J.org_openpatch_scratch_internal_window_WindowHost;
      host.$clinit?.();
    },
    get active() { return !!host?.isOpen$(); },
    /** Where the objects of the game hang: its window and with it the stage. */
    roots: () => host ? [session.module.$get("org_openpatch_scratch_internal_Game")._current] : [],
    /** Where a sprite is, although these attributes are not its own class's. */
    describe(object) {
      const Sprite = session.module.$get("org_openpatch_scratch_Sprite");
      if (!(object instanceof Sprite)) return [];
      return ["getX$", "getY$"].flatMap(m => Sprite.prototype[m] ? [[m[3].toLowerCase(), String(Math.round(Sprite.prototype[m].call(object) * 10) / 10)]] : []);
    },
    get sounds() { return audio.started; },

    frame(now) {
      if (!screen) {
        const width = host.width$(), height = host.height$();
        screen = openCanvas(session.js, width, height);
        session.show(screen.canvas, { width, height });
        last = since = now;
      }
      if (session.module.$get("org_openpatch_scratch_internal_Game")._current) {
        if (!step) {
          screen.input.deliver(host);
          // a slow game: at most about 40 ms of steps between two pictures, it then runs in slow motion
          const seconds = Math.min(0.25, Math.max(1 / 60, STEP / cost), (now - last) / 1000);
          last = now;
          const gen = host.frame$double$$g?.(seconds) ?? (function* () { host.frame$double(seconds); })();
          step = { name: "game", gen, frames: [], wake: 0, seconds, busy: 0 };
        }
        if (now >= step.wake) {
          const start = performance.now();
          let done = false;
          try { done = session.advance(step, STEP); } finally { step.busy += performance.now() - start; }
          if (done) {
            if (step.seconds > 0.01) cost = cost * 0.7 + 0.3 * step.busy / step.seconds;
            step = null;
            const wanted = host.takeFullScreenRequest$();
            if (wanted >= 0) session.askFullScreen(wanted === 1);
            screen.fit();
            host.draw$int$int$double(screen.canvas.width, screen.canvas.height, fps);
            frames++;
          }
        }
      }
      if (now - since > 1000) {
        fps = frames * 1000 / (now - since);
        frames = 0;
        since = now;
        session.framesPerSecond(fps);
      }
    },
    fullScreen(on) { if (screen) host.fullScreenChanged$boolean(on); },
    toggleDebug() { if (screen) host.toggleDebug$(); },
    /** After a breakpoint the game goes on where it was. */
    resumed() { last = performance.now(); },
    end() {
      audio.reset();
      removeEventListener("pointerdown", audio.unlock, true);
      removeEventListener("keydown", audio.unlock, true);
    },
    dispose() { screen?.free(); },
  };
}
