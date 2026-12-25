// The objects of a running program, found by following references from its variables.

/** Things looked at in one go; a picture of the program must not make it stutter. */
const MAX_STEPS = 60000;
/** An object in a list or an array gets an arrow of its own, up to this many for one attribute. */
const MAX_ITEMS = 200;

export class ObjectFinder {
  #J; #isLearner; #isContainer; #text; #inherited; #ids = new WeakMap(); #next = 1;

  /** `isLearner(class name)`, `isContainer(class name)`: a data structure that only holds objects; `text(value, type)`;
   * `inherited(object)`: [name, text] of what matters in the library part of an object. */
  constructor(J, { isLearner, isContainer, text, inherited }) {
    this.#J = J;
    this.#isLearner = isLearner;
    this.#isContainer = isContainer;
    this.#text = text;
    this.#inherited = inherited;
  }

  #id(object) {
    let id = this.#ids.get(object);
    if (!id) this.#ids.set(object, id = this.#next++);
    return id;
  }

  #isOwn(value) {
    const C = value?.constructor;
    return typeof value === "object" && value !== null && !!C?.$name && this.#isLearner(C.$name) && !this.#isEnum(value);
  }

  #isEnum(value) { return "$o" in value && "$n" in value; }

  /**
   * `roots`: [[name, value]]; names come from variables. `types(class name, attribute)`: the declared type.
   * At most `max` objects of each class are listed.
   */
  find(roots, types, max) {
    const found = new Map(), names = new Map(), counts = new Map();
    let left = MAX_STEPS, more = false;
    const seen = new Set(), queue = [];
    const look = value => {
      if (typeof value === "object" && value !== null && !ArrayBuffer.isView(value) && !seen.has(value)) {
        seen.add(value);
        queue.push(value);
      }
    };
    for (const [name, value] of roots) {
      if (this.#isOwn(value) && name && !names.has(value)) names.set(value, name);
      if (name && !this.#isOwn(value)) this.#held(name, value, (at, target) => { if (this.#isOwn(target) && !names.has(target)) names.set(target, at); });
      look(value);
    }
    for (let i = 0; i < queue.length; i++) {
      if (left-- <= 0) {
        more = true;
        break;
      }
      const value = queue[i];
      if (this.#isOwn(value)) {
        const name = value.constructor.$name, count = (counts.get(name) ?? 0) + 1;
        counts.set(name, count);
        if (count <= max) found.set(value, this.#id(value));
        else more = true;
      }
      for (const inner of this.#inside(value)) look(inner);
    }

    const objects = [], byReference = new Map();
    for (const [object, id] of found) {
      const values = [], references = [];
      for (const [key, value] of this.#attributes(object)) {
        const type = types(object.constructor.$name, key);
        if (found.has(value)) references.push({ name: key, target: found.get(value) });
        else {
          const size = this.#held(key, value, (name, target) => { if (found.has(target)) references.push({ name, target: found.get(target) }); });
          values.push({ name: key, type, text: size === null ? this.#show(value, type) : `[${size}]` });
        }
      }
      for (const r of references) if (!byReference.has(r.target)) byReference.set(r.target, r.name);
      objects.push({ id, className: object.constructor.$name, values, inherited: this.#inherited(object).map(([name, text]) => ({ name, text })), references, object });
    }
    return { more, objects: objects.map(({ object, ...o }) => ({ ...o, name: names.get(object) ?? byReference.get(o.id) ?? null })) };
  }

  /** Everything an object refers to, in its own attributes and those of Java's and the libraries' classes. */
  * #inside(value) {
    if (Array.isArray(value) || value instanceof Set) yield* value;
    else if (value instanceof Map) {
      yield* value.keys();
      yield* value.values();
    } else if (value.constructor?.$name || value instanceof this.#J.$Object || Object.getPrototypeOf(value) === Object.prototype) {
      for (const key in value) if (Object.hasOwn(value, key)) yield value[key];
    }
  }

  /** The attributes the learner's classes declare: [name, value]. */
  * #attributes(object) {
    let inherited = null;
    for (let C = Object.getPrototypeOf(object.constructor); C?.$name; C = Object.getPrototypeOf(C)) {
      if (this.#isLearner(C.$name)) continue;
      inherited = new Set(Object.keys(new C()));
      break;
    }
    for (const key of Object.keys(object)) if (key[0] === "_" && !inherited?.has(key)) yield [key.slice(1).replace(/\$.*/, ""), object[key]];
  }

  /** Tells `each(name, object)` what a list, array or map holds. Returns its size, or null for anything else. */
  #held(name, value, each, depth = 0) {
    if (typeof value !== "object" || value === null || depth > 3) return null;
    const { $Collection, $Map, $items } = this.#J;
    const items = (list, label) => {
      for (let i = 0; i < list.length && i < MAX_ITEMS; i++) {
        const at = label(i, list[i]);
        each(at, list[i]);
        this.#held(at, list[i], each, depth + 1);
      }
      return list.length;
    };
    if (Array.isArray(value)) return items(value, i => `${name}[${i}]`);
    if (value instanceof $Collection) return items($items(value), i => `${name}[${i}]`);
    if (value instanceof $Map) {
      const entries = value.$es();
      items(entries.map(e => e.v), i => `${name}[${this.#show(entries[i].k)}]`);
      for (const e of entries.slice(0, MAX_ITEMS)) if (this.#isOwn(e.k)) each(name, e.k);
      return entries.length;
    }
    if (!this.#isContainer(value.constructor?.$name ?? "")) return null;
    // the inside of a data structure from a library: only the learner's objects in it matter
    const seen = new Set([value]), queue = [value], own = [];
    for (let i = 0; i < queue.length && i < 5000; i++) {
      for (const inner of this.#inside(queue[i])) {
        if (typeof inner !== "object" || inner === null || seen.has(inner)) continue;
        seen.add(inner);
        if (this.#isOwn(inner)) own.push(inner);
        else queue.push(inner);
      }
    }
    for (const o of own.slice(0, MAX_ITEMS)) each(name, o);
    return own.length;
  }

  /** Never calls the learner's toString: looking at an object must not change it. */
  #show(value, type) {
    if (typeof value !== "object" || value === null || ArrayBuffer.isView(value)) return this.#text(value, type);
    if (this.#isEnum(value)) return value.$n;
    const name = value.constructor?.$name ?? "";
    return this.#isLearner(name) || !/^java\./.test(name) ? name.split(/[.$]/).at(-1) || "?" : this.#text(value);
  }
}
