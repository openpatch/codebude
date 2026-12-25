// The frame around every page but the IDE: header with one menu for the person, navigation at the side, one column of content.

const svg = paths => {
  const box = document.createElement("template");
  box.innerHTML = `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${paths}</svg>`;
  return box.content.firstChild;
};
export const symbols = {
  down: () => svg('<path d="m6 9 6 6 6-6"/>'), burger: () => svg('<path d="M4 6h16M4 12h16M4 18h16"/>'),
};

/**
 * A button that opens a list. `entries()`: null is a line, { label } a heading, { text, action, checked, className } an entry
 * (`checked` for a choice).
 */
export function dropdown(make, button, entries) {
  const list = make("div", { className: "list", role: "menu", hidden: true }), box = make("div", { className: "dropdown" }, button, list);
  const close = () => {
    list.hidden = true;
    button.ariaExpanded = "false";
    removeEventListener("pointerdown", outside, true);
  };
  const outside = e => { if (!box.isConnected || !e.composedPath().includes(box)) close(); };
  button.ariaHasPopup = "menu";
  button.ariaExpanded = "false";
  button.onclick = () => {
    if (!list.hidden) return close();
    list.replaceChildren(...entries().map(e => !e ? make("hr") : e.label ? make("small", { textContent: e.label }) : make("button", {
      type: "button", role: e.checked === undefined ? "menuitem" : "menuitemradio", ...e.checked === undefined ? {} : { ariaChecked: String(e.checked) }, textContent: e.text, onclick: () => {
        close();
        e.action();
      },
    })));
    list.hidden = false;
    button.ariaExpanded = "true";
    addEventListener("pointerdown", outside, true);
    list.querySelector("button")?.focus();
  };
  box.onkeydown = e => {
    if (list.hidden) return;
    const items = [...list.querySelectorAll("button")], at = items.indexOf(document.activeElement);
    if (e.key === "Escape") {
      close();
      button.focus();
    } else if (e.key === "ArrowDown") items[(at + 1) % items.length].focus();
    else if (e.key === "ArrowUp") items[(at <= 0 ? items.length : at) - 1].focus();
    else return;
    e.preventDefault();
  };
  box.onfocusout = e => { if (e.relatedTarget && !box.contains(e.relatedTarget)) close(); };
  return box;
}

/**
 * Fills `box`. `home`: what the logo does. `user`: name shown on the menu, or none. `entries`: see `dropdown`.
 * `nav`: [{ text, action, isActive }], without it there is no side. `state`: something for the header.
 * With `isQuiet`, only navigation and content change, so that open menus stay and nothing scrolls.
 */
export function showShell(make, box, { name, home, user = "", menuLabel, entries, nav = null, foot = "", state = "", isQuiet = false }, ...content) {
  const items = nav?.map(n => make("li", {}, make("button", { type: "button", textContent: n.text, ...n.isActive ? { ariaCurrent: "page" } : {}, onclick: n.action }))), old = box.querySelector(".page");
  if (isQuiet && old && !!nav === !!box.querySelector(".side")) {
    box.querySelector(".side ul")?.replaceChildren(...items);
    return old.replaceChildren(...content);
  }
  const side = nav && make("aside", { className: "side", id: "side" }, make("nav", { ariaLabel: menuLabel }, make("ul", {}, ...items)), make("div", { className: "foot" }, foot));
  const open = isOpen => {
    side.classList.toggle("open", isOpen);
    burger.ariaExpanded = String(isOpen);
  };
  const burger = nav && make("button", { type: "button", className: "burger", ariaLabel: menuLabel, ariaExpanded: "false", onclick: () => open(!side.classList.contains("open")) }, symbols.burger());
  const person = make("button", { type: "button", className: "person", ariaLabel: user || menuLabel }, ...user ? [make("span", { className: "first", ariaHidden: "true", textContent: [...user.trim()][0] ?? "" }), make("span", { className: "name", textContent: user })] : [make("span", { textContent: menuLabel })], symbols.down());
  box.onkeydown = e => {
    if (e.key !== "Escape" || !side?.classList.contains("open")) return;
    open(false);
    burger.focus();
  };
  box.replaceChildren(
    make("header", { className: "top" }, burger || "", make("button", { type: "button", className: "home", onclick: home }, make("img", { src: new URL("logo-small.svg", import.meta.url).href, alt: "" }), make("span", { textContent: name })), state, dropdown(make, person, entries)),
    make("div", { className: "body" }, ...side ? [side, make("div", { className: "shade", onclick: () => open(false) })] : [], make("main", { className: "page" }, ...content)),
  );
}
