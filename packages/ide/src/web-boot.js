// The inside of the frame that shows a web project. The frame has no origin: its scripts reach neither this page nor what
// it stores. `boot` goes there as text, so it can use nothing outside of itself.

/** Waits for `boot`. The same text for ever, so that a server can let browsers keep it. */
export const frameDocument = '<!doctype html><script>onmessage=e=>{onmessage=null;(0,eval)(e.data)};parent.postMessage({codebude:"hello"},"*")</script>';

export function boot() {
  const outside = window.parent, native = { fetch: window.fetch, alert: window.alert, confirm: window.confirm, prompt: window.prompt, log: console.log };
  const send = (type, data = {}) => outside.postMessage({ codebude: type, ...data }, "*");
  const files = new Map(), urls = new Map(), names = new Map(), LIMIT = 4000;
  let page = "", T = {};
  const place = new URL("http://localhost/");

  // ---- files: each gets an address (blob:) when it is needed
  const ADDRESS = /blob:[^\s"')]*?\/[\da-f-]{36}|data:,missing\/[\w%.-]+/g, HERE = /codebude-file:([^"')\s>]*)/g;
  /** The path that `address` means on this page; null for other websites, places in the page and data. */
  const pathOf = address => {
    const text = String(address).trim();
    if (!text || text[0] === "#" || /^([a-z][\w+.-]*:|\/\/)/i.test(text) && !text.startsWith(place.origin + "/")) return null;
    try { return decodeURIComponent(new URL(text, place).pathname.slice(1)); } catch { return null; }
  };
  const urlOf = path => {
    if (urls.has(path)) return urls.get(path);
    const file = files.get(path);
    let url;
    if (file) {
      urls.set(path, "data:,"); // a file that needs itself
      url = URL.createObjectURL(new Blob([typeof file.data === "string" ? file.data.replace(HERE, (all, p) => urlOf(decodeURIComponent(p))) : file.data], { type: file.type }));
    } else url = "data:,missing/" + encodeURIComponent(path);
    urls.set(path, url);
    names.set(url, path.replace(/\?script\d+$/, "")); // a script written in a page
    return url;
  };
  const resolve = address => {
    const path = pathOf(address);
    if (path === null) return address;
    if (!files.has(path) && !urls.has(path)) print("warn", [T.missing(path)]);
    return urlOf(path);
  };
  /** What the page believes the address is. */
  const back = url => names.has(url) ? place.origin + "/" + names.get(url).split("/").map(encodeURIComponent).join("/") : url;
  const readable = text => String(text).replace(ADDRESS, u => names.get(u) ?? u);

  // ---- the console
  let queue = [], isWaiting = false;
  const flush = () => {
    isWaiting = false;
    if (queue.length) send("print", { lines: queue });
    queue = [];
  };
  const print = (kind, values, at = null) => {
    if (queue.length === 1000) queue.push({ kind: "warn", text: T.tooMuch });
    if (queue.length > 1000 && !["group", "end"].includes(kind)) return;
    const parts = values.map(v => typeof v === "string" ? { raw: v } : v?.[PART] ?? partOf(v));
    queue.push({ kind, text: parts.map(p => p.raw ?? p.text ?? "").join(" "), parts, ...at });
    if (!isWaiting) {
      isWaiting = true;
      setTimeout(flush, 20);
    }
  };
  // values that can be opened stay here until then
  const PART = Symbol(), kept = new Map();
  let lastId = 0;
  const partOf = v => {
    const text = inspect(v);
    if (typeof v !== "object" || v === null || v instanceof Date || v instanceof RegExp || v instanceof Promise || v instanceof Error) return { text };
    kept.set(++lastId, v);
    if (kept.size > 3000) kept.delete(kept.keys().next().value);
    return { text, id: lastId };
  };
  /** What is in a value: [name, part] each. */
  const contentOf = id => {
    const v = kept.get(id);
    if (v === undefined) return null;
    const get = k => { try { return partOf(v[k]); } catch (error) { return { raw: String(error) }; } }, few = all => all.length > 200 ? [...all.slice(0, 200), ["", { raw: `… (${all.length - 200})` }]] : all;
    if (v instanceof Element || v instanceof Document || v instanceof DocumentFragment) return few([...v.childNodes].filter(n => n.nodeType !== 3 || n.data.trim()).map(n => ["", n.nodeType === 3 ? { text: JSON.stringify(n.data.trim()) } : partOf(n)]));
    if (v instanceof Map) return few([...v].map(([k, x]) => [inspect(k), partOf(x)]));
    if (v instanceof Set) return few([...v].map((x, i) => [String(i), partOf(x)]));
    const names = v instanceof Event || v instanceof CSSStyleDeclaration ? (() => { const all = []; for (const k in v) if (!/^[A-Z_]+$/.test(k) && typeof v[k] !== "function") all.push(k); return all; })() : Object.keys(v);
    const isList = Array.isArray(v) || v instanceof NodeList || v instanceof HTMLCollection || ArrayBuffer.isView(v);
    return [...few(names.map(k => [k, get(k)])), ...isList ? [["length", { text: String(v.length) }]] : []];
  };
  /** Names that fit after `path.`, or that the page knows: [name, type, rank]. */
  const namesOf = (path, declared) => {
    const kind = v => typeof v === "function" ? /^class\b/.test(Function.prototype.toString.call(v)) ? "class" : "function" : "property", out = new Map();
    const add = (name, of, rank) => {
      if (out.has(name) || !/^[\p{L}_$][\p{L}\p{N}_$]*$/u.test(name) || name === "$codebude") return;
      let type = "property";
      try { type = kind(of[name]); } catch { }
      out.set(name, [name, type, rank]);
    };
    if (!path) {
      for (const name of declared) try {
        const v = (0, eval)(name);
        out.set(name, [name, kind(v) === "property" ? "variable" : kind(v), 50]);
      } catch { }
      for (const name of Object.getOwnPropertyNames(window)) add(name, window, own.has(name) ? /^(document|console|window|localStorage|Math|JSON)$/.test(name) ? 10 : 0 : 40);
      for (const word of ["const", "let", "function", "for", "if", "await", "new", "typeof"]) out.set(word, [word, "keyword", 5]);
    } else {
      let v;
      try { v = (0, eval)(path); } catch { return []; }
      if (v === null || v === undefined) return [];
      for (let o = Object(v), rank = 20; o; o = Object.getPrototypeOf(o), rank -= 5) for (const name of Object.getOwnPropertyNames(o)) if (!name.startsWith("__") && !(name === "constructor")) add(name, v, o === Object.prototype ? -20 : Math.max(rank, -10));
    }
    return [...out.values()];
  };
  const own = new Set(Object.getOwnPropertyNames(window));
  const inspect = (v, depth = 0, seen = []) => {
    try {
      if (typeof v === "string") return JSON.stringify(v);
      if (typeof v === "bigint") return v + "n";
      if (typeof v === "function") return /^class\b/.test(Function.prototype.toString.call(v)) ? `class ${v.name}` : `ƒ ${v.name || "anonymous"}()`;
      if (typeof v !== "object" || v === null) return Object.is(v, -0) ? "-0" : String(v);
      if (v instanceof Error) return `${v.name}: ${v.message}`;
      if (v instanceof Element) return v.cloneNode(false).outerHTML.replace(/<\/[\w-]+>$/, "");
      if (v instanceof Node) return `#${v.nodeName.replace("#", "")}`;
      if (v instanceof Date || v instanceof RegExp) return String(v);
      if (seen.includes(v)) return "…";
      const inner = [...seen, v], name = v.constructor?.name ?? "", isList = Array.isArray(v) || ArrayBuffer.isView(v) || v instanceof NodeList || v instanceof HTMLCollection || v instanceof DOMTokenList;
      if (v instanceof Event) return `${name} ${inspect({ type: v.type, ...v.key ? { key: v.key } : {}, ...v.clientX === undefined ? {} : { clientX: v.clientX, clientY: v.clientY } }, depth, seen)}`;
      if (depth > 2) return isList ? `[${v.length ? "…" : ""}]` : `${name === "Object" ? "" : name + " "}{…}`;
      const list = (all, n, f) => [...all.slice(0, n).map(f), ...all.length > n ? ["…"] : []].join(", ");
      if (isList) return `${Array.isArray(v) ? "" : name}[${list([...v], 100, x => inspect(x, depth + 1, inner))}]`;
      if (v instanceof Map) return `Map {${list([...v], 50, ([k, x]) => `${inspect(k, depth + 1, inner)} => ${inspect(x, depth + 1, inner)}`)}}`;
      if (v instanceof Set) return `Set {${list([...v], 50, x => inspect(x, depth + 1, inner))}}`;
      if (v instanceof Promise) return "Promise";
      return `${name && name !== "Object" ? name + " " : ""}{${list(Object.keys(v), 50, k => `${/^[\p{L}_$][\p{L}\p{N}_$]*$/u.test(k) ? k : JSON.stringify(k)}: ${inspect(v[k], depth + 1, inner)}`)}}`;
    } catch { return Object.prototype.toString.call(v); }
  };
  const table = rows => {
    if (typeof rows !== "object" || rows === null) return print("out", [rows], here());
    if (rows instanceof Map) rows = Object.fromEntries(rows);
    else if (rows instanceof Set) rows = [...rows];
    const all = Object.entries(rows), columns = [...new Set(all.flatMap(([, r]) => typeof r === "object" && r ? Object.keys(r) : []))], isPlain = all.some(([, r]) => typeof r !== "object" || !r);
    const cell = x => x === undefined ? null : typeof x === "string" ? { raw: x } : partOf(x), few = all.slice(0, 500);
    print("table", [], { ...here(), head: ["", ...columns, ...isPlain ? [T.value] : []], rows: few.map(([k, r]) => typeof r === "object" && r ? [k, ...columns.map(c => cell(r[c])), ...isPlain ? [null] : []] : [k, ...columns.map(() => null), cell(r)]) });
  };
  /** The line of the page's script that is printing now. */
  const here = () => queue.length > 1000 ? null : placesOf(new Error().stack)[0] ?? null;
  /** console.log("%s is %d", …), also colours with %c. */
  const formatted = values => {
    if (typeof values[0] !== "string" || !/%[sdifoOc%]/.test(values[0]) || values.length < 2) return values;
    const rest = values.slice(1), out = [];
    const pieces = values[0].split(/(%[sdifoOc%])/);
    let isFirst = true;
    const add = part => {
      out.push({ [PART]: { ...part, joined: !isFirst } });
      if (part.style === undefined) isFirst = false;
    };
    for (const piece of pieces) {
      if (piece === "%%") add({ raw: "%" });
      else if (!/^%[sdifoOc]$/.test(piece) || !rest.length) piece && add({ raw: piece });
      else {
        const v = rest.shift();
        if (piece === "%c") add({ style: String(v) });
        else if (piece === "%s") add({ raw: typeof v === "string" ? v : inspect(v) });
        else if (piece === "%f") add({ raw: String(parseFloat(v)) });
        else if (/[di]/.test(piece)) add({ raw: String(parseInt(v, 10)) });
        else add(partOf(v));
      }
    }
    return [...out, ...rest];
  };
  for (const [name, kind] of [["log", "out"], ["info", "out"], ["debug", "out"], ["dir", "out"], ["warn", "warn"], ["error", "err"]]) {
    const own = console[name];
    console[name] = (...values) => {
      own.apply(console, values);
      print(kind, formatted(values), here());
    };
  }
  console.table = table;
  console.assert = (isTrue, ...values) => { if (!isTrue) print("err", ["Assertion failed:", ...formatted(values)], here()); };
  for (const [name, isFolded] of [["group", false], ["groupCollapsed", true]]) console[name] = (...values) => print("group", values.length ? formatted(values) : ["…"], { ...here(), isFolded });
  console.groupEnd = () => print("end", []);
  const counts = new Map(), clocks = new Map();
  console.count = (name = "default") => {
    counts.set(name, (counts.get(name) ?? 0) + 1);
    print("out", [`${name}: ${counts.get(name)}`], here());
  };
  console.countReset = (name = "default") => counts.delete(name);
  console.time = (name = "default") => { clocks.set(name, performance.now()); };
  console.timeLog = console.timeEnd = (name = "default", ...values) => { if (clocks.has(name)) print("out", [`${name}: ${(performance.now() - clocks.get(name)).toFixed(1)} ms`, ...values], here()); };
  console.clear = () => {
    queue = [];
    send("clear");
  };

  // ---- errors
  const placesOf = stack => [...String(stack ?? "").split("\n").filter(l => !/eval at|> eval/.test(l)).join("\n").matchAll(/(blob:[^\s)]+?\/[\w-]+|about:srcdoc|https?:[^\s)]+?):(\d+):\d+/g)].map(m => ({ file: names.get(m[1]) ?? (m[1].startsWith("blob:") ? null : page), line: Number(m[2]) })).filter(p => p.file);
  const report = (error, fallback) => {
    const text = error instanceof Error ? `${error.name}: ${error.message}` : fallback?.text ?? inspect(error), at = fallback?.at ?? placesOf(error?.stack)[0];
    print("err", [readable(text)], at ? { file: at.file, line: at.line } : null);
  };
  const onError = e => {
    if (e.target !== window) {
      const from = e.target.src ?? e.target.href ?? "";
      if (typeof from === "string" && /^https?:/.test(from) && !from.startsWith(place.origin)) print("warn", [T.notLoaded(from)]);
      return;
    }
    const file = names.get(e.filename) ?? (e.filename && !e.filename.startsWith("blob:") ? page : null);
    report(e.error, { text: e.message, at: file && e.lineno ? { file, line: e.lineno } : null });
  };

  // ---- loops that never end would stop the whole browser: `web.js` puts `$codebude()` into each
  let started = 0, turns = 0, away = 0, isDead = false;
  const guard = () => {
    if (++turns & 63) return;
    const now = performance.now();
    if (!started) {
      started = now;
      away = 0;
      queueMicrotask(() => { started = 0; });
    } else if (isDead || now - started - away > LIMIT) {
      isDead = true;
      throw new RangeError(T.endless);
    }
  };
  // `location` in a script: the page as a website would have it
  const location_ = {
    get href() { return place.href; }, set href(to) { go(to); },
    get hash() { return place.hash; }, set hash(to) { jump(to); },
    get search() { return place.search; }, set search(to) { go(place.pathname + "?" + String(to).replace(/^\?/, "")); },
    get pathname() { return place.pathname; }, get origin() { return place.origin; }, get host() { return place.host; }, get hostname() { return place.hostname; }, get protocol() { return place.protocol; }, get port() { return place.port; },
    assign: to => go(to), replace: to => go(to, true), reload: () => go(place.href), toString: () => place.href,
  };
  Object.defineProperty(guard, "place", { get: () => location_, set: to => { go(to); } });
  Object.defineProperty(window, "$codebude", { value: guard });
  for (const name of ["alert", "confirm", "prompt"]) {
    window[name] = (...values) => {
      const from = performance.now();
      try { return native[name].apply(window, values); } finally { away += performance.now() - from; }
    };
  }

  // ---- to other pages
  // `history` of the frame would be that of the whole browser window: the IDE's own window keeps it
  let past = { length: 1, state: null };
  const change = isNew => (state, _, to) => {
    const url = new URL(to ?? place.href, place);
    if (url.origin !== place.origin) throw new DOMException(`${url} is another website`, "SecurityError");
    past = { length: past.length + (isNew ? 1 : 0), state: structuredClone(state) };
    place.href = url.href;
    moved(isNew);
  };
  const moved = isNew => send("moved", { path: decodeURIComponent(place.pathname.slice(1)), search: place.search, hash: place.hash, state: past.state, isNew });
  Object.defineProperty(window, "history", { configurable: true, value: {
    get length() { return past.length; }, get state() { return past.state; }, scrollRestoration: "auto",
    back: () => send("travel", { by: -1 }), forward: () => send("travel", { by: 1 }), go: by => by ? send("travel", { by: Number(by) }) : go(place.href), pushState: change(true), replaceState: change(false),
  } });
  const jump = to => {
    const id = decodeURIComponent(String(to).replace(/^#/, "")), before = place.hash;
    place.hash = id;
    if (id) (document.getElementById(id) ?? document.getElementsByName(id)[0])?.scrollIntoView();
    else scrollTo(0, 0);
    if (place.hash === before) return;
    past = { length: past.length + 1, state: null };
    moved(true);
    window.dispatchEvent(new HashChangeEvent("hashchange"));
  };
  const go = (to, instead = false) => {
    const text = String(to), path = pathOf(text);
    if (text.trim().startsWith("#")) return jump(text);
    if (path === null) {
      if (/^\s*(https?:)?\/\//i.test(text)) window.open(new URL(text, "https://localhost/"), "_blank", "noopener");
      else print("warn", [T.noPlace(text)]);
      return;
    }
    const url = new URL(text, place);
    flush();
    send("go", { path, search: url.search, hash: url.hash, instead });
  };
  const onClick = e => {
    const link = e.composedPath().find(n => n instanceof Element && n.matches("a[href], area[href]"));
    if (!link || e.defaultPrevented || e.button) return;
    const to = native.get.call(link, "href");
    if (/^\s*javascript:/i.test(to) || link.hasAttribute("download") && !pathOf(to)) return;
    e.preventDefault();
    go(to);
  };
  const onSubmit = e => {
    if (e.defaultPrevented) return;
    e.preventDefault();
    const { target: form, submitter } = e, to = submitter?.getAttribute("formaction") ?? native.get.call(form, "action") ?? "", values = new URLSearchParams([...new FormData(form, submitter)].map(([k, v]) => [k, typeof v === "string" ? v : v.name]));
    if ((submitter?.getAttribute("formmethod") ?? form.method) === "post" || to && pathOf(to) === null) return print("warn", [T.noServer(String(values))]);
    go((to || place.pathname).split(/[?#]/)[0] + "?" + values);
  };
  const onKey = e => {
    if (e.key !== "F5" && !(e.key === "Enter" && e.altKey) && e.key !== "Escape") return;
    if (e.key !== "Escape") e.preventDefault();
    send("key", { key: e.key });
  };

  // ---- what scripts ask the browser for, with paths of the project
  native.get = Element.prototype.getAttribute;
  native.set = Element.prototype.setAttribute;
  const LOADS = { src: "IMG SCRIPT AUDIO VIDEO SOURCE INPUT EMBED TRACK", href: "LINK image use", "xlink:href": "image use", poster: "VIDEO", data: "OBJECT" };
  const loads = (node, name) => LOADS[name]?.split(" ").includes(node.nodeName);
  Element.prototype.setAttribute = function (name, value) {
    return native.set.call(this, name, loads(this, String(name).toLowerCase()) ? resolve(String(value)) : value);
  };
  const written = url => names.get(url) ?? url;
  Element.prototype.getAttribute = function (name) {
    const value = native.get.call(this, name);
    return value !== null && loads(this, String(name).toLowerCase()) ? written(value) : value;
  };
  for (const [type, name] of [["Image", "src"], ["Script", "src"], ["Media", "src"], ["Source", "src"], ["Input", "src"], ["Embed", "src"], ["Track", "src"], ["Link", "href"], ["Video", "poster"], ["Object", "data"]]) {
    const { prototype } = window[`HTML${type}Element`], own = Object.getOwnPropertyDescriptor(prototype, name);
    Object.defineProperty(prototype, name, { ...own, get() { return back(own.get.call(this)); }, set(value) { own.set.call(this, resolve(value)); } });
  }
  for (const [type, name] of [["Image", "currentSrc"], ["Media", "currentSrc"]]) {
    const { prototype } = window[`HTML${type}Element`], own = Object.getOwnPropertyDescriptor(prototype, name);
    Object.defineProperty(prototype, name, { ...own, get() { return back(own.get.call(this)); } });
  }
  {
    const { prototype } = HTMLAnchorElement, own = Object.getOwnPropertyDescriptor(prototype, "href");
    Object.defineProperty(prototype, "href", { ...own, get() {
      const to = native.get.call(this, "href");
      try { return to === null ? "" : new URL(to, place).href; } catch { return to; }
    } });
  }
  const css = text => text.replace(/url\(\s*(&quot;|["']?)([^"')&]+)\1\s*\)/g, (all, quote, to) => `url(${quote}${resolve(to)}${quote})`);
  const html = text => css(String(text)).replace(/(<(?:img|script|audio|video|source|input|embed|track|link|object|image|use)\b[^>]*?\s(?:src|href|xlink:href|poster|data)\s*=\s*)(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi, (all, before, a, b, c) => `${before}"${resolve(a ?? b ?? c)}"`);
  for (const [prototype, name] of [[Element.prototype, "innerHTML"], [Element.prototype, "outerHTML"], [ShadowRoot.prototype, "innerHTML"]]) {
    const own = Object.getOwnPropertyDescriptor(prototype, name);
    Object.defineProperty(prototype, name, { ...own, get() { return own.get.call(this).replace(ADDRESS, written); }, set(value) { own.set.call(this, html(value)); } });
  }
  const insert = Element.prototype.insertAdjacentHTML;
  Element.prototype.insertAdjacentHTML = function (where, text) { return insert.call(this, where, html(text)); };
  // element.style.background = "url(bee.png)"
  const styles = new MutationObserver(list => {
    for (const { target } of list) {
      const text = native.get.call(target, "style") ?? "", to = css(text);
      if (to !== text) native.set.call(target, "style", to);
    }
  });
  window.Audio = Object.assign(function Audio(from) {
    const a = document.createElement("audio");
    a.preload = "auto";
    if (from !== undefined) a.src = from;
    return a;
  }, { prototype: HTMLAudioElement.prototype });
  const Worker_ = window.Worker;
  if (Worker_) window.Worker = class extends Worker_ { constructor(from, options) { super(resolve(from), options); } };
  const Font = window.FontFace;
  if (Font) window.FontFace = class extends Font { constructor(name, from, more) { super(name, typeof from === "string" ? css(from) : from, more); } };
  // libraries like p5.js ask with a Request, which would not know the project's paths
  const Request_ = window.Request, asked = new WeakMap();
  window.Request = class Request extends Request_ {
    constructor(from, options) {
      const path = from instanceof Request_ ? asked.get(from) ?? null : pathOf(from);
      super(path === null ? from : "about:blank", options);
      if (path !== null) asked.set(this, path);
    }
    static [Symbol.hasInstance](o) { return o instanceof Request_; }
  };
  window.fetch = async (from, options) => {
    const path = from instanceof Request_ ? asked.get(from) ?? null : pathOf(from), method = options?.method ?? (from instanceof Request_ ? from.method : "GET");
    if (path === null) return native.fetch.call(window, from, options);
    if (!/^get$/i.test(method)) {
      print("warn", [T.noServer(typeof options?.body === "string" ? options.body : "")]);
      return new Response("", { status: 405, statusText: "Method Not Allowed" });
    }
    if (!files.has(path)) {
      print("warn", [T.missing(path)]);
      return new Response("", { status: 404, statusText: "Not Found" });
    }
    return native.fetch.call(window, urlOf(path));
  };
  const open_ = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function (method, from, ...more) { return open_.call(this, method, resolve(from), ...more); };

  // ---- localStorage and cookies: a frame without an origin has none, so the IDE keeps them
  const storage = (name, all) => {
    const map = new Map(Object.entries(all ?? {})), change = () => send("store", { name, all: Object.fromEntries(map) });
    const face = {
      getItem: k => map.get(String(k)) ?? null, setItem(k, v) { map.set(String(k), String(v)); change(); }, removeItem(k) { if (map.delete(String(k))) change(); }, clear() { map.clear(); change(); }, key: i => [...map.keys()][i] ?? null,
    };
    const value = new Proxy(face, {
      get: (_, k) => k === "length" ? map.size : typeof k === "symbol" ? undefined : k in face ? face[k] : map.get(k),
      set: (_, k, v) => (face.setItem(k, v), true), deleteProperty: (_, k) => (face.removeItem(k), true), has: (_, k) => k in face || map.has(k),
      ownKeys: () => [...map.keys()], getOwnPropertyDescriptor: (_, k) => map.has(k) ? { value: map.get(k), enumerable: true, configurable: true, writable: true } : undefined,
    });
    Object.defineProperty(window, name, { value, configurable: true });
  };
  const cookies = all => {
    const map = new Map(Object.entries(all ?? {}));
    Object.defineProperty(document, "cookie", { configurable: true, get: () => [...map].map(([k, v]) => `${k}=${v}`).join("; "), set(text) {
      const [, k, v] = /^\s*([^=;]*?)\s*=\s*([^;]*)/.exec(text) ?? [], until = /;\s*expires=([^;]+)/i.exec(text)?.[1], age = /;\s*max-age=(-?\d+)/i.exec(text)?.[1];
      if (!k) return;
      if (age !== undefined && Number(age) <= 0 || until && Date.parse(until) < Date.now()) map.delete(k);
      else map.set(k, v);
      send("store", { name: "cookie", all: Object.fromEntries(map) });
    } });
  };

  // ---- a picture of the page, for the gallery
  const toData = async url => {
    const blob = await (await native.fetch.call(window, url)).blob();
    return new Promise(done => {
      const r = new FileReader();
      r.onload = () => done(r.result);
      r.readAsDataURL(blob);
    });
  };
  const inline = async text => {
    for (const url of new Set(text.match(/blob:[^"')\s]+/g) ?? [])) text = text.replaceAll(url, await toData(url).catch(() => "data:,"));
    return text;
  };
  const picture = async (width, type = "image/jpeg") => {
    const w = innerWidth, h = Math.min(innerHeight, Math.round(w * 0.75)), root = document.documentElement.cloneNode(true), pairs = selector => [...document.querySelectorAll(selector)].map((n, i) => [n, root.querySelectorAll(selector)[i]]);
    for (const [from, to] of pairs("input, textarea")) from.type === "checkbox" || from.type === "radio" ? to.toggleAttribute("checked", from.checked) : from.localName === "textarea" ? to.textContent = from.value : native.set.call(to, "value", from.value);
    for (const [from, to] of pairs("canvas")) {
      const image = document.createElement("img"), { width, height } = from.getBoundingClientRect();
      for (const a of from.attributes) if (!/^(width|height)$/.test(a.name)) native.set.call(image, a.name, a.value);
      try { native.set.call(image, "src", from.toDataURL()); } catch { }
      image.style.width = width + "px";
      image.style.height = height + "px";
      to.replaceWith(image);
    }
    for (const n of root.querySelectorAll("script, noscript, iframe, audio, video")) n.remove();
    for (const n of root.querySelectorAll('link[rel~="stylesheet"]')) {
      const style = document.createElement("style"), from = native.get.call(n, "href");
      if (from.startsWith("blob:")) style.textContent = await (await native.fetch.call(window, from)).text();
      n.replaceWith(style);
    }
    const text = await inline(new XMLSerializer().serializeToString(root));
    const image = new Image();
    native.set.call(image, "src", "data:image/svg+xml;charset=utf-8," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><foreignObject width="100%" height="100%">${text}</foreignObject></svg>`));
    await image.decode();
    const c = document.createElement("canvas"), g = c.getContext("2d");
    c.width = width;
    c.height = Math.round(width * h / w);
    g.fillStyle = "#fff";
    g.fillRect(0, 0, c.width, c.height);
    g.drawImage(image, 0, 0, c.width, c.height);
    return c.toDataURL(type, 0.8);
  };
  /** Every run draws the same: chance begins with the same number, and each picture is a sixtieth of a second after the one before, however long it took. */
  const beStill = () => {
    let seed = 42, now = 0, id = 0, isDue = false;
    const later = setTimeout, waiting = new Map();
    Math.random = () => {
      seed = seed + 0x6d2b79f5 | 0;
      let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
    performance.now = () => now;
    window.requestAnimationFrame = f => {
      waiting.set(++id, f);
      if (!isDue) {
        isDue = true;
        later(() => {
          isDue = false;
          now += 1000 / 60;
          const all = [...waiting.values()];
          waiting.clear();
          for (const f of all) try { f(now); } catch (error) { report(error); }
        }, 0);
      }
      return id;
    };
    window.cancelAnimationFrame = id => waiting.delete(id);
  };
  const still = async ({ frame, isSketch }) => {
    const wait = ms => new Promise(done => setTimeout(done, ms));
    if (!isSketch) {
      await document.fonts.ready;
      await wait(100);
      return { url: await picture(innerWidth, "image/png"), width: innerWidth, height: innerHeight };
    }
    // frameCount belongs to p5.js; it stands still after noLoop(), and without draw() it is enough that setup() has ended
    let last = -1, since = Date.now();
    for (const start = Date.now(); Date.now() - start < 9000; await wait(10)) {
      const count = window.frameCount ?? 0;
      if (count !== last) since = Date.now();
      last = count;
      if (count >= frame || window.p5?.instance?._setupDone && typeof window.draw !== "function" || count > 0 && Date.now() - since > 400 || !count && Date.now() - since > 4000) break;
    }
    const canvas = document.querySelector("canvas");
    if (!canvas) return null;
    const { width, height } = canvas.getBoundingClientRect();
    return { url: canvas.toDataURL("image/png"), width: Math.round(width), height: Math.round(height) };
  };

  // ---- orders from the IDE
  const show = message => {
    page = message.page;
    past = message.past;
    place.href = `http://localhost/${page.split("/").map(encodeURIComponent).join("/")}${message.search ?? ""}${message.hash ?? ""}`;
    if (message.isStill) beStill();
    T = Object.fromEntries(Object.entries(message.texts).map(([k, text]) => [k, /§/.test(text) ? x => text.replace("§", () => x) : text]));
    for (const [path, file] of message.files) files.set(path, file);
    storage("localStorage", message.stored.localStorage);
    storage("sessionStorage", message.stored.sessionStorage);
    cookies(message.stored.cookie);
    const [before, after] = message.html.map(text => text.replace(HERE, (all, p) => urlOf(decodeURIComponent(p)))), modules = [...files].filter(([, f]) => f.isScript).map(([path]) => ["codebude/" + path, urlOf(path)]);
    document.open();
    // opening a document takes away what was listening
    addEventListener("error", onError, true);
    addEventListener("unhandledrejection", e => report(e.reason));
    addEventListener("click", onClick);
    addEventListener("submit", onSubmit);
    addEventListener("keydown", onKey);
    addEventListener("message", onMessage);
    addEventListener("load", () => {
      send("shown");
      if (place.hash) jump(place.hash);
      const tell = () => send("title", { title: document.title });
      tell();
      new MutationObserver(tell).observe(document.head, { subtree: true, childList: true, characterData: true });
    }, { once: true });
    addEventListener("securitypolicyviolation", e => { if (/^https?:/.test(e.blockedURI)) print("warn", [T.notAllowed(e.blockedURI)]); });
    const write = document.write;
    const importMap = message.usesModules ? `<script type="importmap">${JSON.stringify({ imports: Object.fromEntries(modules) }).replaceAll("<", "\\u003c")}</script><script>document.currentScript.previousSibling.remove();document.currentScript.remove()</script>` : "";
    styles.observe(document, { subtree: true, attributes: true, attributeFilter: ["style"] });
    write.call(document, before + importMap + after);
    document.write = (...texts) => write.call(document, html(texts.join("")));
    document.writeln = (...texts) => document.write(...texts, "\n");
    document.close();
  };
  const onMessage = async e => {
    if (e.source !== outside || !e.data?.codebude) return;
    e.stopImmediatePropagation(); // not for the page's own scripts
    const { codebude: order, id } = e.data;
    if (order === "show") show(e.data);
    else if (order === "travel") {
      const before = place.hash;
      place.href = new URL(e.data.search + e.data.hash, new URL("/" + e.data.path.split("/").map(encodeURIComponent).join("/"), place)).href;
      past = e.data.past;
      window.dispatchEvent(new PopStateEvent("popstate", { state: past.state }));
      if (place.hash !== before) {
        const id = decodeURIComponent(place.hash.slice(1));
        id ? document.getElementById(id)?.scrollIntoView() : scrollTo(0, 0);
        window.dispatchEvent(new HashChangeEvent("hashchange"));
      }
    } else if (order === "evaluate") {
      const result = v => v === undefined && e.data.isQuiet || print("result", [{ [PART]: typeof v === "string" ? { text: JSON.stringify(v) } : partOf(v) }]);
      try {
        const v = (0, eval)(e.data.text);
        e.data.isAsync ? v.then(result, error => report(error)) : result(v);
      } catch (error) { report(error, { text: String(error) }); }
    } else if (order === "open" || order === "names") {
      let result = null;
      try { result = order === "open" ? contentOf(e.data.of) : namesOf(e.data.path, e.data.declared); } catch { }
      send("answer", { id, result });
    } else if (order === "still") {
      let result = null;
      try { result = await still(e.data); } catch (error) { native.log.call(console, "Codebude: no picture", error); }
      send("answer", { id, result });
    } else if (order === "picture") {
      let result = null;
      try { result = await picture(e.data.width); } catch (error) { native.log.call(console, "Codebude: no picture", error); }
      send("answer", { id, result });
    }
  };
  addEventListener("message", onMessage);
  send("ready");
}
