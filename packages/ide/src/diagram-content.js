// What the diagrams show: classes from the compiler's class model, objects from the running program.

const plain = type => type.replace(/<.*/s, "").split(".").at(-1);
const MANY = /^(?:List|ArrayList|LinkedList|Set|HashSet|TreeSet|LinkedHashSet|Collection|Queue|Deque|ArrayDeque|PriorityQueue|Stack|Vector|Iterable|BinaryTree|BinarySearchTree)<(.*)>$/;
const MAP = /^(?:Map|HashMap|TreeMap|LinkedHashMap)<[^,]+,\s*(.*)>$/;

/** The class a type written in `from` means; undefined if it is none of the program's. */
function find(classes, type, from) {
  const name = plain(type), all = classes.filter(c => c.simpleName === name), scope = from.name.split(/[.$]/).slice(0, -1).join(".");
  return all.find(c => c.name.startsWith(from.name + "$")) ?? all.find(c => c.name.split(/[.$]/).slice(0, -1).join(".") === scope) ?? all[0];
}

export function classDiagram(classes, { attributes = true, methods = true, library = true } = {}) {
  const boxes = [], links = [], others = new Map();
  for (const c of classes) {
    const above = (type, isInterface) => {
      const own = find(classes, type, c);
      if (own === c) return;
      if (own) links.push({ from: c.name, to: own.name, label: "", inherits: true, dashed: isInterface && c.kind !== "interface" });
      else if (library) {
        const id = "library:" + plain(type);
        others.set(id, { id, title: plain(type), stereotype: isInterface ? "interface" : null, faded: true, sections: [] });
        links.push({ from: c.name, to: id, label: "", inherits: true, dashed: isInterface && c.kind !== "interface" });
      }
    };
    if (c.superclass) above(c.superclass, false);
    for (const i of c.interfaces) above(i, true);
    for (const a of c.attributes) {
      let type = a.type, many = false;
      for (let m; (m = MANY.exec(type) ?? MAP.exec(type) ?? /^(.*)\[\]$/.exec(type)); many = true) type = m[1];
      const target = find(classes, a.target ?? type, c);
      if (target) links.push({ from: c.name, to: target.name, label: a.name + (many || a.many ? " *" : "") });
    }
    const sections = [];
    if (c.constants.length) sections.push(c.constants.map(text => ({ text })));
    if (attributes) sections.push(c.attributes.map(a => ({ text: `${a.visibility} ${a.name}${a.type ? ": " + a.type : ""}`, underlined: a.static })));
    if (methods) {
      sections.push(c.methods.map(m => ({
        text: `${m.visibility} ${m.name}(${m.parameters.map(p => p.type ? `${p.name}: ${p.type}` : p.name).join(", ")})${!m.type ? "" : ": " + m.type}`,
        underlined: m.static, italic: m.abstract,
      })));
    }
    boxes.push({ id: c.name, title: c.simpleName, abstract: c.abstract || c.kind === "interface", stereotype: c.kind === "class" ? null : c.kind, sections });
  }
  return { boxes: [...others.values(), ...boxes], links };
}

export function objectDiagram({ objects }) {
  const boxes = objects.map(o => ({
    id: String(o.id), title: `${o.name ?? ""} : ${o.className.split(/[.$]/).at(-1)}`.trim(), underlined: true, className: o.className,
    sections: [o.values, o.inherited].filter(l => l.length).map(l => l.map(v => ({ text: `${v.name} = ${v.text}` }))),
  }));
  // several references between two objects share an arrow
  const links = new Map();
  for (const o of objects) {
    for (const r of o.references) {
      const key = o.id + ">" + r.target, link = links.get(key);
      if (!link) links.set(key, { from: String(o.id), to: String(r.target), label: r.name });
      else if (!link.label.split(", ").includes(r.name)) link.label += ", " + r.name;
    }
  }
  return { boxes, links: [...links.values()] };
}
