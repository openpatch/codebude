// The frame around every page but the IDE: one header with where to go and the menu of the person, below it one column of content.
// Where there is little room, the places to go to lie at the bottom, near the thumbs.

export const svg = paths => {
  const box = document.createElement("template");
  box.innerHTML = `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${paths}</svg>`;
  return box.content.firstChild;
};
export const symbols = {
  home: () => svg('<path d="m4 11 8-7 8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z"/>'), people: () => svg('<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.5 3-6 6.5-6s6.5 2.5 6.5 6M16 4.8a3.5 3.5 0 0 1 0 6.4M18 14.5c2 .9 3.5 2.900 3.5 5.5"/>'),
  gallery: () => svg('<rect x="3" y="4" width="18" height="16" rx="2"/><path d="m3 17 5-5 4 4 3-3 6 5"/><circle cx="15.5" cy="8.5" r="1.200"/>'), admin: () => svg('<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>'),
  library: () => svg('<path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3zM5 17a3 3 0 0 1 3-3h11M9 8h6"/>'),
  down: () => svg('<path d="m6 9 6 6 6-6"/>'), burger: () => svg('<path d="M4 6h16M4 12h16M4 18h16"/>'),
};

/**
 * A button that opens a list. `entries()`: null is a line, { label } a heading, { text, action or href, checked } an entry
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
    list.replaceChildren(...entries().map(e => !e ? make("hr") : e.label ? make("small", { textContent: e.label }) : make(e.href ? "a" : "button", {
      ...e.href ? { href: e.href } : { type: "button" }, role: e.checked === undefined ? "menuitem" : "menuitemradio", ...e.checked === undefined ? {} : { ariaChecked: String(e.checked) }, textContent: e.text, onclick: () => {
        close();
        e.action?.();
      },
    })));
    list.hidden = false;
    button.ariaExpanded = "true";
    addEventListener("pointerdown", outside, true);
    list.querySelector("button, a")?.focus();
  };
  box.onkeydown = e => {
    if (list.hidden) return;
    const items = [...list.querySelectorAll("button, a")], at = items.indexOf(document.activeElement);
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
 * Fills `box`. `home`: address behind the logo. `user`: name shown on the menu, or none. `entries`: see `dropdown`.
 * `nav`: [{ text, icon, href, isActive }], or `entries` instead of `href` for a list. `state`: something for the header.
 * With `isQuiet`, only navigation and content change, so that open menus stay and nothing scrolls.
 */
export function showShell(make, box, { name, home, user = "", menuLabel, entries, nav = null, state = "", isQuiet = false }, ...content) {
  const known = JSON.stringify(nav?.map(n => [n.text, n.href, n.isActive, n.entries?.()])), old = box.querySelector(".page"), places = box.querySelector(".places ul");
  const items = () => nav.map(n => {
    const inside = [symbols[n.icon](), make("span", { textContent: n.text })], current = n.isActive ? { ariaCurrent: "page" } : {};
    return make("li", {}, n.entries ? dropdown(make, make("button", { type: "button", ...current }, ...inside, symbols.down()), n.entries) : make("a", { href: n.href, ...current }, ...inside));
  });
  if (isQuiet && old && !!nav === !!places) {
    if (places && places.dataset.known !== known) {
      places.replaceChildren(...items());
      places.dataset.known = known;
    }
    return old.replaceChildren(...content);
  }
  const list = nav && make("ul", {}, ...items());
  if (list) list.dataset.known = known;
  const person = make("button", { type: "button", className: "person", ariaLabel: user || menuLabel }, ...user ? [make("span", { className: "first", ariaHidden: "true", textContent: [...user.trim()][0] ?? "" }), make("span", { className: "name", textContent: user })] : [make("span", { className: "burger" }, symbols.burger()), make("span", { textContent: menuLabel })], symbols.down());
  box.replaceChildren(
    make("header", { className: "top" }, make("a", { className: "home", href: home }, make("img", { src: new URL("logo-small.svg", import.meta.url).href, alt: "" }), make("span", { textContent: name })), list ? make("nav", { className: "places", ariaLabel: menuLabel }, list) : "", make("div", { className: "right" }, state, dropdown(make, person, entries))),
    make("main", { className: "page" }, ...content),
  );
}
