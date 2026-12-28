import { Children, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactElement, type ReactNode } from "react";
import { icons } from "./icons.js";
import { version } from "../version.js";

type Entry = null | { label: string } | { text: string; href?: string; checked?: boolean; action?: () => void };
type MenuItems = () => Entry[];
type Place = { text: string; icon: keyof typeof icons; href?: string; isActive: boolean; entries?: MenuItems };
interface Shell {
  name: string;
  home: string;
  user?: string;
  login?: string;
  status?: () => void;
  menuLabel: string;
  entries: MenuItems;
  nav?: Place[];
  T: { login: string; footerTagline: string; builtWith: string; byOpenPatch: string };
}

export function Icon({ name }: { name: keyof typeof icons }) {
  // The paths are static application icons, also used in the editor toolbar.
  return <svg className="icon" viewBox="0 0 24 24" aria-hidden="true"
    dangerouslySetInnerHTML={{ __html: icons[name] }} />;
}

function Menu({ entries, children, label, active }: {
  entries: MenuItems; children: ReactNode; label?: string; active?: boolean;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", outside, true);
    box.current?.querySelector<HTMLElement>(".list :is(a,button)")?.focus();
    return () => document.removeEventListener("pointerdown", outside, true);
  }, [open]);
  return <div className="dropdown" ref={box}
    onBlur={e => { if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}
    onKeyDown={e => {
      if (!open) return;
      const items = [...e.currentTarget.querySelectorAll<HTMLElement>(".list :is(a,button)")];
      if (e.key === "Escape") {
        setOpen(false);
        e.currentTarget.querySelector("button")?.focus();
      } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        const at = items.indexOf(document.activeElement as HTMLElement);
        items[(at + items.length + (e.key === "ArrowDown" ? 1 : -1)) % items.length]?.focus();
      } else return;
      e.preventDefault();
    }}>
    <button type="button" className={label ? "person" : undefined} aria-label={label}
      aria-haspopup="menu" aria-expanded={open} aria-current={active ? "page" : undefined}
      onClick={() => setOpen(!open)}>{children}<Icon name="down" /></button>
    <div className="list" role="menu" hidden={!open}>
      {open && entries().map((entry, i) => {
        if (!entry) return <hr key={i} />;
        if ("label" in entry) return <small key={i}>{entry.label}</small>;
        const props = {
          role: entry.checked === undefined ? "menuitem" : "menuitemradio",
          "aria-checked": entry.checked,
          onClick: () => { setOpen(false); entry.action?.(); },
        };
        return entry.href ? <a {...props} key={i} href={entry.href}>{entry.text}</a>
          : <button {...props} key={i} type="button">{entry.text}</button>;
      })}
    </div>
  </div>;
}

function Header({ name, home, nav, user, login, entries, menuLabel, T, status }: Shell) {
  useLayoutEffect(() => { status?.(); }, [status]);
  return <header className="top">
    <a className="home" href={home}><img src={new URL("logo-small.svg", home).href} alt="" /><span>{name}</span></a>
    {nav && <nav className="places" aria-label={menuLabel}><ul>{nav.map(place => {
      const title = <><Icon name={place.icon} /><span>{place.text}</span></>;
      return <li key={place.icon}>{place.entries
        ? <Menu entries={place.entries} active={place.isActive}>{title}</Menu>
        : <a href={place.href} aria-current={place.isActive ? "page" : undefined}>{title}</a>}</li>;
    })}</ul></nav>}
    <div className="right">
      {login && <a className="enter" href={login}>{T.login}</a>}
      {user && <span id="server-state" role="status" />}
      <Menu entries={entries} label={user || menuLabel}>
        {user ? <><span className="first" aria-hidden="true">{[...user.trim()][0]}</span><span className="name">{user}</span></>
          : <><span className="burger"><Icon name="burger" /></span><span>{menuLabel}</span></>}
      </Menu>
    </div>
  </header>;
}

function Footer({ name, T }: Shell) {
  const repo = "https://github.com/openpatch/codebude";
  return <footer className="bottom">
    <p>{name} — {T.footerTagline}</p>
    <p>{T.builtWith} <span className="heart"><Icon name="heart" /></span> {T.byOpenPatch} <span className="dot">•</span> <a href={repo}>GitHub</a>
      {version.sha && <> <span className="dot">•</span> <a className="sha" href={repo + "/commit/" + version.sha.replace("+", "")} title={version.date}>{version.sha}</a></>}
    </p>
  </footer>;
}

type Page = { shell: Shell; nodes: Node[]; children: ReactElement[]; path: string };
let page: Page | null = null;
let destination: Request | undefined;

export function beginPage(request: Request) {
  destination = request;
}
const listeners = new Set<() => void>();
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

// School tools provide interactive DOM nodes. Keep their event handlers and
// custom elements intact while React owns the shared layout and project list.
export function showShell(shell: Shell, ...parts: (Node | ReactElement)[]) {
  if (destination?.signal.aborted) return;
  page = { shell, nodes: parts.filter(p => p instanceof Node),
    children: parts.filter((p): p is ReactElement => !(p instanceof Node)), path: destination?.url ?? location.href };
  listeners.forEach(listener => listener());
}

export function clearShell() {
  page = null;
  listeners.forEach(listener => listener());
}

function PageContent({ nodes, children, path }: Page) {
  const main = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    main.current!.prepend(...nodes);
    return () => { for (const node of nodes) node.parentNode?.removeChild(node); };
  }, [nodes]);
  // The frame scrolls as a whole and stays across pages; a new page begins at its top.
  useLayoutEffect(() => { document.getElementById("start")!.scrollTop = 0; }, [path]);
  return <main className="page" ref={main}>{Children.toArray(children)}</main>;
}

export function Layout() {
  const current = useSyncExternalStore(subscribe, () => page);
  if (!current) return null;
  return <>
    <Header {...current.shell} />
    <PageContent key={current.path} {...current} />
    <Footer {...current.shell} />
  </>;
}
