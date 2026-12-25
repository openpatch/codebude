// The menu at a right click.

let shut = null;
/** Closes the open menu, if there is one. */
export const closeMenu = () => shut?.();

/**
 * Opens a menu at a point of the window. `entries`: null is a line, { text, hint, action, disabled } an entry.
 * `root`: the shadow root the menu goes into.
 */
export function openMenu(root, x, y, entries) {
  closeMenu();
  const before = root.activeElement, menu = document.createElement("div");
  menu.className = "context";
  menu.role = "menu";
  menu.setAttribute("part", "menu");
  menu.append(...entries.map(e => {
    if (!e) return document.createElement("hr");
    const button = document.createElement("button"), hint = document.createElement("kbd");
    button.type = "button";
    button.role = "menuitem";
    button.disabled = !!e.disabled;
    hint.textContent = e.hint ?? "";
    button.append(e.text, hint);
    button.onclick = () => {
      close();
      e.action();
    };
    return button;
  }));
  const outside = e => { if (!e.composedPath().includes(menu)) close(false); };
  const close = (isBack = true) => {
    if (shut !== close) return;
    shut = null;
    menu.remove();
    for (const type of ["pointerdown", "wheel"]) removeEventListener(type, outside, true);
    for (const type of ["blur", "resize"]) removeEventListener(type, close);
    if (isBack) before?.focus({ preventScroll: true });
  };
  shut = close;
  menu.oncontextmenu = e => e.preventDefault();
  menu.onkeydown = e => {
    const items = [...menu.querySelectorAll("button:enabled")], at = items.indexOf(root.activeElement);
    if (e.key === "Escape" || e.key === "Tab") close();
    else if (e.key === "ArrowDown") items[(at + 1) % items.length]?.focus();
    else if (e.key === "ArrowUp") items.at(at <= 0 ? -1 : at - 1)?.focus();
    else if (e.key === "Home") items[0]?.focus();
    else if (e.key === "End") items.at(-1)?.focus();
    else return;
    e.preventDefault();
    e.stopPropagation();
  };
  root.append(menu);
  // where 0, 0 is depends on what is around the element
  const box = menu.getBoundingClientRect();
  menu.style.left = Math.max(4, Math.min(x, innerWidth - box.width - 4)) - box.left + "px";
  menu.style.top = Math.max(4, Math.min(y, innerHeight - box.height - 4)) - box.top + "px";
  menu.tabIndex = -1;
  menu.focus({ preventScroll: true });
  for (const type of ["pointerdown", "wheel"]) addEventListener(type, outside, true);
  for (const type of ["blur", "resize"]) addEventListener(type, close);
}

/** Calls `open(target, x, y)` for a right click, the menu key and, as iPads have no right click, for a long press. */
export function onContext(box, open) {
  let timer, pressed = false;
  box.addEventListener("contextmenu", e => {
    clearTimeout(timer);
    if (pressed || open(e.target, e.clientX, e.clientY) !== false) e.preventDefault();
  });
  box.addEventListener("pointerdown", e => {
    pressed = false;
    clearTimeout(timer);
    if (e.pointerType !== "touch") return;
    const target = e.composedPath()[0], { clientX: x, clientY: y } = e;
    timer = setTimeout(() => { pressed = open(target, x, y) !== false; }, 550);
  });
  for (const type of ["pointerup", "pointercancel", "pointermove"]) box.addEventListener(type, e => { if (type !== "pointermove" || Math.hypot(e.movementX, e.movementY) > 3) clearTimeout(timer); });
  // the finger that opened the menu does not also choose the file
  box.addEventListener("click", e => {
    if (pressed) e.stopPropagation();
    pressed = false;
  }, true);
}
