// Keyboard, mouse and gamepads for the game, as Scratch for Java expects them.

/** KeyboardEvent.code, the key's place, to GLFW's key codes. */
const codes = {
  Space: 32, Quote: 39, Comma: 44, Minus: 45, Period: 46, Slash: 47, Semicolon: 59, Equal: 61, BracketLeft: 91,
  Backslash: 92, BracketRight: 93, Backquote: 96, Escape: 256, Enter: 257, Tab: 258, Backspace: 259, Insert: 260,
  Delete: 261, ArrowRight: 262, ArrowLeft: 263, ArrowDown: 264, ArrowUp: 265, PageUp: 266, PageDown: 267, Home: 268,
  End: 269, CapsLock: 280, ScrollLock: 281, NumLock: 282, PrintScreen: 283, Pause: 284, NumpadDecimal: 330,
  NumpadDivide: 331, NumpadMultiply: 332, NumpadSubtract: 333, NumpadAdd: 334, NumpadEnter: 335, ShiftLeft: 340,
  ControlLeft: 341, AltLeft: 342, MetaLeft: 343, ShiftRight: 344, ControlRight: 345, AltRight: 346, MetaRight: 347,
  ContextMenu: 348,
};
for (let i = 0; i < 26; i++) codes["Key" + String.fromCharCode(65 + i)] = 65 + i;
for (let i = 0; i < 10; i++) {
  codes["Digit" + i] = 48 + i;
  codes["Numpad" + i] = 320 + i;
}
for (let i = 1; i <= 25; i++) codes["F" + i] = 289 + i;

/** Keys the page must not act on itself, for example by scrolling. */
const ours = new Set(["Space", "ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Backspace", "Slash", "Quote",
  "PageUp", "PageDown", "Home", "End", "F1", "F3", "F5", "F7", "F12"]);

/** Collects what happens on the canvas; `deliver` hands it to the game between two steps. */
export function listen(canvas, width, height) {
  let events = [];
  const pressed = new Map();
  const held = new Set(); // mouse buttons the game was told are down, so a lost release can be resynced
  const key = (code, name, down) => events.push(H => H.key$int$String$boolean(code, name, down));
  const release = () => {
    for (const [code, name] of pressed) key(code, name, false);
    pressed.clear();
    for (const b of held) events.push(H => H.button$int$boolean(b, false)); // a mouse button must not stay pressed either
    held.clear();
  };
  const move = e => {
    const box = canvas.getBoundingClientRect(), scale = width / (canvas.clientWidth || width);
    const x = (e.clientX - box.left - canvas.clientLeft) * scale - width / 2, y = height / 2 - (e.clientY - box.top - canvas.clientTop) * scale;
    events.push(H => H.move$double$double(x, y));
  };
  // the library counts the right button before the middle one
  const code = e => e.button === 1 ? 2 : e.button === 2 ? 1 : e.button;
  const button = (e, down) => {
    const b = code(e);
    move(e);
    // a press for a button already held means its release never arrived (a native popup over the
    // page, leaving the window): release it first, so the game does not take the new press for a
    // continuation of the old one
    if (down && held.has(b)) events.push(H => H.button$int$boolean(b, false));
    if (down) held.add(b); else held.delete(b);
    events.push(H => H.button$int$boolean(b, down));
  };
  /** A release without the move, and only for a button actually held. */
  const released = e => { const b = code(e); if (held.delete(b)) events.push(H => H.button$int$boolean(b, false)); };
  const on = (type, f, options) => canvas.addEventListener(type, f, options);
  // A release anywhere must reach the game, even outside the canvas; events the canvas itself sees
  // (pointer capture retargets them there) are left to its own listener. The hook drops itself once
  // the canvas is gone, so re-runs do not accumulate listeners.
  const anywhere = type => {
    const f = e => {
      if (!canvas.isConnected) { removeEventListener(type, f, true); return; }
      if (!e.composedPath().includes(canvas)) released(e);
    };
    addEventListener(type, f, true);
  };
  anywhere("pointerup");
  anywhere("pointercancel");
  // leaving the window mid-drag (alt-tab) must not leave a button pressed either
  {
    const f = () => { if (!canvas.isConnected) { removeEventListener("blur", f, true); return; } release(); };
    addEventListener("blur", f, true);
  }

  // ---- the clipboard ---------------------------------------------------------------------
  // The game copies and pastes a step after the click or key that caused it, outside the
  // gesture's task, where browsers refuse clipboard writes and cannot read synchronously. So
  // the buffer below is what pasted() returns: every gesture refreshes it from the system
  // clipboard (async, but usually back before the game's next step) and retries a copy the
  // browser refused, now inside the gesture's task, where writes are allowed.
  let clipboard = "";
  let pending = null; // a copy the system clipboard has not confirmed yet
  let inFlight = null; // a write the browser is still answering
  on("paste", e => { clipboard = e.clipboardData?.getData("text/plain") || clipboard; });

  /**
   * Reads the system clipboard into the buffer. A read can make the browser show a permission
   * prompt, and that native popup eats the release of the very click that caused it — the game
   * would then think the mouse button is still held. So a gesture reads only when the permission
   * is already granted (the query itself never prompts); an explicit paste key (Ctrl+V) reads
   * regardless, where a prompt is expected. The paste event and the game's own copies fill the
   * buffer without any read.
   */
  async function refresh(explicit = false) {
    if (!navigator.clipboard?.readText) return;
    if (!explicit) {
      try {
        const st = await navigator.permissions.query({ name: "clipboard-read" });
        if (st.state !== "granted") return;
      } catch {
        return; // no permission query for the clipboard here: rather no read than a prompt per click
      }
    }
    try {
      const t = await navigator.clipboard.readText();
      if (t && inFlight === null) clipboard = t;
    } catch { /* refused: the buffer keeps its old text */ }
  }

  /** Writes text to the system clipboard; clears pending once the write is confirmed. */
  function write(text) {
    if (navigator.clipboard?.writeText) {
      inFlight = text;
      navigator.clipboard.writeText(text).then(() => {
        if (inFlight === text) inFlight = null;
        if (pending === text) pending = null;
      }, () => { if (inFlight === text) inFlight = null; });
      return;
    }
    // no async clipboard API: a hidden textarea and execCommand, which needs no permission
    const area = document.createElement("textarea");
    area.value = text;
    area.style.cssText = "position:fixed;left:0;top:0;opacity:0";
    document.body.appendChild(area);
    area.select();
    let ok = false;
    try { ok = document.execCommand("copy"); } catch { }
    area.remove();
    canvas.focus(); // the textarea took the focus; the game keeps the keyboard
    if (ok && pending === text) pending = null;
  }

  /** Retries a copy the browser refused, inside the gesture's task where writes are allowed. */
  function flush() {
    if (pending !== null) write(pending);
  }

  on("keydown", e => {
    // an explicit paste key may read even without a granted permission (the browser may ask once,
    // which is expected there); every other gesture reads only when already granted
    refresh((e.ctrlKey || e.metaKey) && e.code === "KeyV");
    flush();
    const code = codes[e.code];
    if (code === undefined) return;
    if (ours.has(e.code)) e.preventDefault();
    const name = e.key.length === 1 ? e.key : null;
    if (!e.repeat) {
      pressed.set(code, name);
      key(code, name, true);
    }
    if ([...e.key].length === 1 && !e.ctrlKey && !e.metaKey) events.push(H => H.typed$int(e.key.codePointAt(0)));
  });
  on("keyup", e => {
    const code = codes[e.code];
    if (code === undefined) return;
    key(code, pressed.get(code) ?? (e.key.length === 1 ? e.key : null), false);
    pressed.delete(code);
  });
  on("blur", release); // otherwise a key or mouse button would stay pressed
  on("pointermove", move);
  on("pointerdown", e => {
    refresh(); flush();
    canvas.setPointerCapture(e.pointerId);
    button(e, true);
  });
  on("pointerup", e => button(e, false));
  on("pointercancel", e => button(e, false));
  on("contextmenu", e => e.preventDefault());
  on("wheel", e => {
    if (canvas.getRootNode().activeElement !== canvas) return; // the page scrolls until the game is in use
    e.preventDefault();
    const steps = e.deltaMode === 0 ? e.deltaY / 100 : e.deltaMode === 1 ? e.deltaY / 3 : e.deltaY;
    events.push(H => H.wheel$double(steps));
  }, { passive: false });

  return {
    /** What was pasted last, copied by the game, or read off the system clipboard on a gesture. */
    pasted: () => clipboard,
    copy(text) {
      clipboard = text;
      pending = text;
      write(text); // often refused outside a gesture's task; the next gesture retries (flush)
    },
    deliver(H) {
      const now = events;
      events = [];
      for (const e of now) e(H);
    },
  };
}

/** The game's own mouse pointers. */
export function cursors(canvas) {
  const all = new Map();
  let last = 0;
  return {
    make(width, height, argb, x, y) {
      // browsers ignore pointers larger than 128 pixels
      const scale = Math.min(1, 128 / Math.max(width, height));
      const small = document.createElement("canvas");
      small.width = Math.max(1, Math.round(width * scale));
      small.height = Math.max(1, Math.round(height * scale));
      small.getContext("2d").drawImage(picture(width, height, argb), 0, 0, small.width, small.height);
      all.set(++last, `url(${small.toDataURL()}) ${Math.round(x * scale)} ${Math.round(y * scale)}, auto`);
      return last;
    },
    use(number) { canvas().style.cursor = all.get(number) ?? ""; },
    drop(number) { all.delete(number); },
  };
}

/** A canvas with these pixels: 0xAARRGGBB. */
export function picture(width, height, argb) {
  const canvas = document.createElement("canvas"), pixels = new ImageData(width, height), { data } = pixels;
  canvas.width = width;
  canvas.height = height;
  for (let i = 0, to = 0; i < argb.length; i++) {
    const p = argb[i];
    data[to++] = p >> 16 & 255;
    data[to++] = p >> 8 & 255;
    data[to++] = p & 255;
    data[to++] = p >>> 24;
  }
  canvas.getContext("2d").putImageData(pixels, 0, 0);
  return canvas;
}

/** Seven numbers for each gamepad: buttons, left x and y, right x and y, both triggers. */
export function gamepads(max) {
  let pads = [];
  try { pads = navigator.getGamepads?.() ?? []; } catch { } // a page may be denied access
  return Float64Array.from([...pads].filter(p => p?.connected && p.mapping === "standard").slice(0, max).flatMap(p => [
    p.buttons.reduce((sum, b, i) => i < 17 && b.pressed ? sum | 1 << i : sum, 0),
    ...[0, 1, 2, 3].map(i => p.axes[i] ?? 0),
    p.buttons[6]?.value ?? 0,
    p.buttons[7]?.value ?? 0,
  ]));
}
