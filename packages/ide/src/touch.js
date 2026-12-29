// Keys on the screen for games, on devices that are used with fingers: only those the program asks for.
const LABELS = { ArrowLeft: "←", ArrowRight: "→", ArrowUp: "↑", ArrowDown: "↓", Space: "␣", Enter: "⏎", Escape: "Esc" };
const ORDER = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"];

/** The key codes that programs name: `KeyCode.LEFT`, `pygame.K_LEFT` and `onkey(f, "Left")` are "ArrowLeft", in assembler `LEFT`. */
export function keysOf(files) {
  const found = new Set();
  for (const [path, text] of Object.entries(files)) {
    if (/\.asm$/i.test(path)) {
      if (/\bKEY\b/.test(text)) for (const [, name, letter] of text.replace(/;.*/g, "").matchAll(/\b(LEFT|RIGHT|UP|DOWN|SPACE|ENTER)\b|'([A-Z])'/g)) found.add(letter ? "Key" + letter : (/^(SPACE|ENTER)$/.test(name) ? "" : "Arrow") + name[0] + name.slice(1).toLowerCase());
      continue;
    }
    for (const [, found1, found2, found3] of text.matchAll(/\bKeyCode\.([A-Z][A-Z_0-9]*)\b|\bK_(\w+)|\bon(?:key|keypress|keyrelease)\s*\([^,\n]+,\s*(?:key\s*=\s*)?["']([\w ]+)["']/g)) {
      const name = (found1 ?? found2 ?? found3).toUpperCase().replace("RETURN", "ENTER");
      if (/^(LEFT|RIGHT|UP|DOWN)$/.test(name)) found.add("Arrow" + name[0] + name.slice(1).toLowerCase());
      else if (/^[A-Z]$/.test(name)) found.add("Key" + name);
      else if (/^(SPACE|ENTER|ESCAPE)$/.test(name)) found.add(name[0] + name.slice(1).toLowerCase());
    }
  }
  const place = c => ORDER.includes(c) ? ORDER.indexOf(c) : 9;
  return [...found].sort((a, b) => place(a) - place(b)).slice(0, 14);
}

export const isTouch = () => matchMedia("(any-pointer: coarse)").matches;

/** Buttons that press keys on `canvas`. */
export function keyPad(codes, canvas) {
  const pad = document.createElement("div");
  pad.className = "keypad";
  for (const code of codes) {
    const button = document.createElement("button"), key = code.startsWith("Key") ? code[3].toLowerCase() : code === "Space" ? " " : code;
    button.textContent = LABELS[code] ?? code[3];
    button.ariaLabel = code.replace(/^Key/, "");
    const send = type => canvas.dispatchEvent(new KeyboardEvent(type, { code, key, bubbles: false }));
    let down = false;
    const up = () => {
      if (down) send("keyup");
      down = false;
    };
    button.onpointerdown = e => {
      e.preventDefault(); // the game keeps the focus
      button.setPointerCapture(e.pointerId);
      if (!down) send("keydown");
      down = true;
    };
    button.onpointerup = button.onpointercancel = button.onlostpointercapture = up;
    button.oncontextmenu = e => e.preventDefault();
    pad.append(button);
    if (!ORDER.includes(code) && !pad.querySelector(".first")) button.className = "first"; // in full screen, on the right
  }
  return pad;
}
