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
  const key = (code, name, down) => events.push(H => H.key$int$String$boolean(code, name, down));
  const release = () => {
    for (const [code, name] of pressed) key(code, name, false);
    pressed.clear();
  };
  const move = e => {
    const box = canvas.getBoundingClientRect(), scale = width / (canvas.clientWidth || width);
    const x = (e.clientX - box.left - canvas.clientLeft) * scale - width / 2, y = height / 2 - (e.clientY - box.top - canvas.clientTop) * scale;
    events.push(H => H.move$double$double(x, y));
  };
  // the library counts the right button before the middle one
  const button = (e, down) => {
    const b = e.button === 1 ? 2 : e.button === 2 ? 1 : e.button;
    move(e);
    events.push(H => H.button$int$boolean(b, down));
  };
  const on = (type, f, options) => canvas.addEventListener(type, f, options);

  on("keydown", e => {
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
  on("blur", release); // otherwise a key would stay pressed
  on("pointermove", move);
  on("pointerdown", e => {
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
    deliver(H) {
      const now = events;
      events = [];
      for (const e of now) e(H);
    },
  };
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
