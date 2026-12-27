// Turns a Scratch 3 project (.sb3) into Java with Scratch for Java. Follows the import of Scratch for Java Studio (MIT, by OpenPatch).
// What has no equivalent stays as a comment "TODO Scratch: …", so that nothing is lost silently.
import { toText, unzip } from "../standalone/codebude-ide.js";

const KEYWORDS = new Set("abstract assert boolean break byte case catch char class const continue default do double else enum extends final finally float for goto if implements import instanceof int interface long native new package private protected public return short static strictfp super switch synchronized this throw throws transient try void volatile while true false null var record yield".split(" "));
const CLASSES = new Set("Class Object String System Math Integer Double Boolean Character Long Float Thread Runtime Record Enum Override Exception Error Number Iterable Process Sprite Stage Window Text Pen Timer Color Random Operators KeyCode MouseCode Vector2 Shape Clock Layer RotationStyle TextStyle TextAlign Camera Group Shader Shaders Snapshot Pixels Transition Circle Rectangle Ellipse Triangle Polygon Bounds Launcher List ArrayList MyStage ScratchValues".split(" "));
const plainLetters = text => text.replace(/[äöüÄÖÜß]/g, c => ({ ä: "ae", ö: "oe", ü: "ue", Ä: "Ae", Ö: "Oe", Ü: "Ue", ß: "ss" })[c]).normalize("NFD").replace(/[\u0300-\u036f]/g, "");

/** "my score!" -> myScore or MyScore */
function javaName(name, upper, fallback = "Thing") {
  let words = plainLetters(name).split(/[^A-Za-z0-9]+/).filter(Boolean).map(w => w[0].toUpperCase() + w.slice(1)).join("");
  if (!/^[A-Za-z]/.test(words)) words = fallback + words;
  if (!upper) words = words[0].toLowerCase() + words.slice(1);
  return KEYWORDS.has(words) || CLASSES.has(words) ? words + fallback : words;
}
const unique = (name, used) => {
  let found = name;
  for (let i = 2; used.has(found.toLowerCase()); i++) found = name + i;
  used.add(found.toLowerCase());
  return found;
};
const literal = text => JSON.stringify(String(text)).replace(/[\u2028\u2029]/g, " ");
const comment = text => String(text).replaceAll("*/", "* /").replaceAll("\\u", "\\ u").replace(/\s+/g, " ");
const isNumber = text => /^\s*-?(\d+\.?\d*|\.\d+)\s*$/.test(text);
/** A number as Java writes it; "007" would be octal. */
const number = value => {
  const n = Number(value);
  return !Number.isFinite(n) ? "0" : Number.isInteger(n) ? Math.abs(n) < 2 ** 31 ? String(n) : n.toFixed(0) + ".0" : String(n).includes("e") ? n.toFixed(10).replace(/0+$/, "0") : String(n);
};
const list = json => { try { return JSON.parse(json ?? "[]"); } catch { return []; } };

const KEYS = { space: "SPACE", "left arrow": "LEFT", "right arrow": "RIGHT", "up arrow": "UP", "down arrow": "DOWN", enter: "ENTER" };
const keyCode = key => KEYS[key.toLowerCase()] ?? (/^[a-z]$/i.test(key) ? key.toUpperCase() : /^\d$/.test(key) ? "DIGIT_" + key : null);
const CURRENT = { YEAR: "getYear", MONTH: "getMonth", DATE: "getDay", DAYOFWEEK: "getDayOfWeek", HOUR: "getHour", MINUTE: "getMinute", SECOND: "getSecond" };
const EFFECTS = { color: "ColorEffect", brightness: "BrightnessEffect", ghost: "Transparency" };

/** The scripts of a sprite or of the stage as Java. `variables`: id → { java, number, list }; `classes`: name of a sprite → its class; `taken`: names of methods that exist. */
class Scripts {
  todos = 0; count = 0; needsValues = false; fields = ""; flags = [];
  #blocks; #isStage; #variables; #classes; #taken; #blocksOfOwn = new Map(); #parameters = new Map(); #helpers = ""; #timers = 0; #depth = 0; #isClone = false;

  constructor(target, variables, classes, taken) {
    this.#blocks = target.blocks ?? {};
    this.#isStage = !!target.isStage;
    this.#variables = variables;
    this.#classes = classes;
    this.#taken = new Set([...taken].map(n => n.toLowerCase()));
  }

  /** { flag, run, methods }: the body of whenGreenFlagClicked, of run, and all other methods. */
  convert() {
    const all = Object.values(this.#blocks).filter(b => b && !Array.isArray(b));
    for (const b of all) if (b.opcode === "procedures_definition") this.#declare(this.#blocks[this.#input(b, "custom_block")]);
    const flags = [], forevers = [], asClone = [], cloneForevers = [], clicked = [], keys = new Map(), messages = new Map(), backdrops = new Map();
    const into = (map, key, body) => map.set(key, [...map.get(key) ?? [], body]);
    let methods = "", other = "";
    for (const hat of all) {
      if (!hat.topLevel || hat.shadow) continue;
      const body = () => this.#statements(hat.next, "    ");
      this.count++;
      switch (hat.opcode) {
        case "event_whenflagclicked": this.#flag(hat.next, flags, forevers); break;
        case "control_start_as_clone":
          this.#isClone = true;
          this.#flag(hat.next, asClone, cloneForevers);
          this.#isClone = false;
          break;
        case "event_whenkeypressed": into(keys, field(hat, "KEY_OPTION"), body()); break;
        case "event_whenthisspriteclicked": case "event_whenstageclicked": clicked.push(body()); break;
        case "event_whenbroadcastreceived": into(messages, field(hat, "BROADCAST_OPTION"), body()); break;
        case "event_whenbackdropswitchesto": into(backdrops, field(hat, "BACKDROP"), body()); break;
        case "procedures_definition": methods += this.#procedure(hat); break;
        default:
          // blocks that hang around without a hat never ran
          if (!/when/.test(hat.opcode)) this.count--;
          else {
            this.todos++;
            other += `  // TODO Scratch: a script that starts with "${this.#describe(hat)}"\n${this.#statements(hat.next, "").split("\n").filter(Boolean).map(l => `  //   ${l.replace(/^\/\/ /, "")}\n`).join("")}`;
          }
      }
    }
    const flag = this.#together(flags, "greenFlag"), original = this.#together(forevers, "forever"), clone = this.#together(cloneForevers, "foreverAsClone");
    // run() is called for the original and all clones, but in Scratch a clone runs only its own scripts
    const isCloned = !this.#isStage && all.some(b => b.opcode === "control_create_clone_of" || b.opcode === "control_start_as_clone") || asClone.length || cloneForevers.length;
    const run = !isCloned ? original : (original && `    if (!this.isClone()) {\n${indent(original)}    }\n`) + (clone && `    if (this.isClone()) {\n${indent(clone)}    }\n`);
    const method = (heading, body) => { methods += `\n  @Override\n  public void ${heading} {\n${body}  }\n`; };
    const cases = (map, name, condition) => [...map].map(([key, bodies]) => {
      const code = this.#together(bodies, name + javaName(key, true)), test = condition(key);
      return test === null ? code : `    if (${test}) {\n${indent(code)}    }\n`;
    }).join("");
    if (asClone.length) method("whenStartsAsClone()", this.#together(asClone, "startAsClone"));
    if (keys.size) method("whenKeyPressed(KeyCode key)", cases(keys, "whenKey", key => key === "any" ? null : keyCode(key) ? `key == KeyCode.${keyCode(key)}` : `false /* TODO Scratch: key ${comment(key)} */`));
    if (clicked.length) method(this.#isStage ? "whenMouseClicked(MouseCode button)" : "whenClicked()", this.#together(clicked, "clicked"));
    if (messages.size) method("whenIReceive(String message)", cases(messages, "whenIReceive", m => `message.equals(${literal(m)})`));
    if (backdrops.size) method("whenBackdropSwitches(String name)", cases(backdrops, "whenBackdrop", b => `name.equals(${literal(b)})`));
    return { flag, run, methods: methods + this.#helpers + (other && "\n" + other) };
  }

  /** What stands before a last "forever" runs once, its content in run(). */
  #flag(first, once, forevers) {
    const chain = this.#chain(first), last = this.#blocks[chain.at(-1)], forever = last?.opcode === "control_forever" ? chain.pop() && last : null;
    const code = this.#list(chain, "    ", !forever);
    if (code) once.push(code);
    const body = forever && this.#forever(this.#input(forever, "SUBSTACK"));
    if (body) forevers.push(body);
  }

  /** One "wait" at the beginning or end of a forever loop is a timer. */
  #forever(first) {
    const chain = this.#chain(first), waits = chain.filter(id => this.#blocks[id].opcode === "control_wait");
    if (waits.length !== 1 || chain.length < 2 || waits[0] !== chain[0] && waits[0] !== chain.at(-1)) return chain.map(id => this.#statement(id, "    ", false)).join("");
    const timer = "timer" + (this.#timers++ ? this.#timers : ""), seconds = this.#num(this.#value(this.#blocks[waits[0]], "DURATION"));
    this.fields += `  private Timer ${timer} = new Timer();\n`;
    return `    if (this.${timer}.every(${seconds})) {\n${chain.filter(id => id !== waits[0]).map(id => this.#statement(id, "      ", false)).join("")}    }\n`;
  }

  /** Several scripts for one event get methods of their own, so that "return" ends only one of them. */
  #together(bodies, name) {
    if (bodies.length < 2) return bodies[0] ?? "";
    return bodies.map((body, i) => {
      const own = unique(name[0].toLowerCase() + name.slice(1) + (i + 1), this.#taken);
      this.#helpers += `\n  private void ${own}() {\n${body}  }\n`;
      return `    this.${own}();\n`;
    }).join("");
  }

  #chain(first) {
    const ids = [];
    for (let id = first; id && this.#blocks[id] && !ids.includes(id); id = this.#blocks[id].next) ids.push(id);
    return ids;
  }
  #statements(first, space) { return this.#list(this.#chain(first), space, true); }
  #list(chain, space, isEnd) {
    let out = "";
    for (const id of chain) {
      const code = this.#statement(id, space, isEnd && id === chain.at(-1)), { opcode } = this.#blocks[id];
      out += code;
      // what waits for something must not happen at once: a clone would make clones without end, a game would be lost at its start
      if ((/^control_(wait_until|repeat_until)$/.test(opcode) || opcode === "control_wait" && this.#isClone) && code.trimStart().startsWith("// TODO Scratch")) {
        const rest = this.#list(chain.slice(chain.indexOf(id) + 1), "", isEnd);
        return out + (rest && `${space}// TODO Scratch: and then\n${rest.split("\n").filter(Boolean).map(l => `${space}//   ${l.replace(/^(\s*)\/\/ /, "$1")}\n`).join("")}`);
      }
      // Java does not allow anything after it
      if (this.#blocks[id].opcode === "control_stop" && field(this.#blocks[id], "STOP_OPTION") === "this script") break;
    }
    return out;
  }

  #statement(id, space, isLast) {
    const b = this.#blocks[id], num = name => this.#num(this.#value(b, name)), str = name => this.#str(this.#value(b, name)), choice = name => this.#str(this.#menuValue(b, name));
    const inner = name => this.#statements(this.#input(b, name), space + "  "), stage = this.#isStage ? "this" : "this.getStage()";
    const waits = code => {
      if (isLast) return code;
      this.todos++;
      return `${code} // TODO Scratch: this block waited; the next ones now run at once`;
    };
    const sprite = name => this.#other(this.#menu(b, name));
    const onlySprite = code => this.#isStage ? null : code;
    const onList = make => {
      const name = this.#variables.get(id_(b, "LIST"));
      return name?.list ? make(name.java) : null;
    };
    const values = code => { this.needsValues = true; return code; };
    const code = {
      motion_movesteps: () => `this.move(${num("STEPS")});`, motion_turnright: () => `this.turnRight(${num("DEGREES")});`, motion_turnleft: () => `this.turnLeft(${num("DEGREES")});`,
      motion_gotoxy: () => `this.setPosition(${num("X")}, ${num("Y")});`, motion_changexby: () => `this.changeX(${num("DX")});`, motion_changeyby: () => `this.changeY(${num("DY")});`,
      motion_setx: () => `this.setX(${num("X")});`, motion_sety: () => `this.setY(${num("Y")});`, motion_pointindirection: () => `this.setDirection(${num("DIRECTION")});`, motion_ifonedgebounce: () => "this.ifOnEdgeBounce();",
      motion_setrotationstyle: () => `this.setRotationStyle(RotationStyle.${{ "left-right": "LEFT_RIGHT", "don't rotate": "DONT" }[field(b, "STYLE")] ?? "ALL_AROUND"});`,
      motion_goto: () => ({ _mouse_: "this.goToMousePointer();", _random_: "this.goToRandomPosition();" })[this.#menu(b, "TO")] ?? (sprite("TO") && `this.goToSprite(${sprite("TO")});`),
      motion_pointtowards: () => this.#menu(b, "TOWARDS") === "_mouse_" ? "this.pointTowardsMousePointer();" : sprite("TOWARDS") && `this.pointTowards(${sprite("TOWARDS")});`,
      motion_glidesecstoxy: () => waits(`this.glide(${num("SECS")}, ${num("X")}, ${num("Y")});`),
      motion_glideto: () => sprite("TO") && waits(`this.glide(${num("SECS")}, ${sprite("TO")}.getX(), ${sprite("TO")}.getY());`),
      looks_say: () => onlySprite(`this.say(${str("MESSAGE")});`), looks_think: () => onlySprite(`this.think(${str("MESSAGE")});`),
      looks_sayforsecs: () => onlySprite(waits(`this.say(${str("MESSAGE")}, ${num("SECS")});`)), looks_thinkforsecs: () => onlySprite(waits(`this.think(${str("MESSAGE")}, ${num("SECS")});`)),
      looks_show: () => onlySprite("this.show();"), looks_hide: () => onlySprite("this.hide();"), looks_nextcostume: () => onlySprite("this.nextCostume();"),
      looks_switchcostumeto: () => {
        const v = this.#menuValue(b, "COSTUME");
        return `this.switchCostume(${v.type === "num" ? v.code : this.#str(v)});`;
      },
      looks_switchbackdropto: () => ({ "next backdrop": `${stage}.nextBackdrop();`, "previous backdrop": `${stage}.previousBackdrop();`, "random backdrop": `${stage}.randomBackdrop();` })[this.#menu(b, "BACKDROP")] ?? `${stage}.switchBackdrop(${choice("BACKDROP")});`,
      looks_nextbackdrop: () => `${stage}.nextBackdrop();`, looks_changesizeby: () => onlySprite(`this.changeSize(${num("CHANGE")});`), looks_setsizeto: () => onlySprite(`this.setSize(${num("SIZE")});`),
      looks_gotofrontback: () => field(b, "FRONT_BACK") === "front" ? "this.goToFrontLayer();" : "this.goToBackLayer();",
      looks_goforwardbackwardlayers: () => `this.goLayers${field(b, "FORWARD_BACKWARD") === "forward" ? "Forwards" : "Backwards"}(${this.#int("NUM", b)});`,
      looks_changeeffectby: () => EFFECTS[field(b, "EFFECT").toLowerCase()] && `this.change${EFFECTS[field(b, "EFFECT").toLowerCase()]}(${num("CHANGE")});`,
      looks_seteffectto: () => EFFECTS[field(b, "EFFECT").toLowerCase()] && `this.set${EFFECTS[field(b, "EFFECT").toLowerCase()]}(${num("VALUE")});`,
      looks_cleargraphiceffects: () => ["ColorEffect", "BrightnessEffect", "Transparency"].map(e => `this.set${e}(0);`).join("\n" + space),
      sound_play: () => `this.playSound(${choice("SOUND_MENU")});`, sound_playuntildone: () => waits(`this.playSound(${choice("SOUND_MENU")});`), sound_stopallsounds: () => "this.stopAllSounds();",
      sound_setvolumeto: () => `this.setVolume(${num("VOLUME")});`, sound_changevolumeby: () => `this.changeVolume(${num("VOLUME")});`,
      event_broadcast: () => `this.broadcast(${str("BROADCAST_INPUT")});`, event_broadcastandwait: () => waits(`this.broadcast(${str("BROADCAST_INPUT")});`),
      sensing_askandwait: () => waits(`this.ask(${str("QUESTION")});`), sensing_resettimer: () => "this.getTimer().reset();", sensing_setdragmode: () => `this.setDraggable(${field(b, "DRAG_MODE") === "draggable"});`,
      control_create_clone_of: () => this.#menu(b, "CLONE_OPTION") === "_myself_" ? onlySprite("this.createClone();") : sprite("CLONE_OPTION") && `${sprite("CLONE_OPTION")}.createClone();`,
      control_delete_this_clone: () => onlySprite("this.deleteThisClone();"),
      control_if: () => `if (${this.#bool(this.#value(b, "CONDITION", "bool"))}) {\n${inner("SUBSTACK")}${space}}`,
      control_if_else: () => `if (${this.#bool(this.#value(b, "CONDITION", "bool"))}) {\n${inner("SUBSTACK")}${space}} else {\n${inner("SUBSTACK2")}${space}}`,
      control_repeat: () => {
        if (this.#waits(this.#input(b, "SUBSTACK"))) return null;
        const i = "ijkmn"[this.#depth] ?? "i" + this.#depth, times = num("TIMES");
        this.#depth++;
        const body = inner("SUBSTACK");
        this.#depth--;
        return `for (int ${i} = 0; ${i} < ${times}; ${i}++) {\n${body}${space}}`;
      },
      control_stop: () => ({ all: "Window.getInstance().exit();", "this script": "return;" })[field(b, "STOP_OPTION")],
      data_setvariableto: () => this.#assign(b, false), data_changevariableby: () => this.#assign(b, true),
      data_showvariable: () => {
        const v = this.#variables.get(id_(b, "VARIABLE"));
        return v && !v.list ? `this.showVariable(${literal(field(b, "VARIABLE"))}, () -> ${v.java});` : null;
      },
      data_hidevariable: () => `this.hideVariable(${literal(field(b, "VARIABLE"))});`,
      data_addtolist: () => onList(l => `${l}.add(${this.#value(b, "ITEM").code});`), data_deletealloflist: () => onList(l => `${l}.clear();`),
      data_deleteoflist: () => onList(l => values(`ScratchValues.delete(${l}, ${num("INDEX")});`)), data_insertatlist: () => onList(l => values(`ScratchValues.insert(${l}, ${num("INDEX")}, ${this.#value(b, "ITEM").code});`)),
      data_replaceitemoflist: () => onList(l => values(`ScratchValues.replace(${l}, ${num("INDEX")}, ${this.#value(b, "ITEM").code});`)),
      procedures_call: () => this.#call(b),
      pen_clear: () => `${stage}.eraseAll();`, pen_stamp: () => onlySprite("this.stamp();"), pen_penDown: () => onlySprite("this.getPen().down();"), pen_penUp: () => onlySprite("this.getPen().up();"),
      pen_setPenColorToColor: () => onlySprite(this.#colour(b, "COLOR") && `this.getPen().setColor(${this.#colour(b, "COLOR")});`),
      pen_setPenSizeTo: () => onlySprite(`this.getPen().setSize(${num("SIZE")});`), pen_changePenSizeBy: () => onlySprite(`this.getPen().changeSize(${num("SIZE")});`),
    }[b.opcode]?.();
    if (code) return `${space}${tidy(code)}\n`;
    this.todos++;
    // blocks inside are kept as comments
    const kept = ["SUBSTACK", "SUBSTACK2"].map(name => this.#input(b, name)).filter(Boolean).map(first => this.#statements(first, "")).join("");
    return `${space}// TODO Scratch: ${this.#describe(b)}\n${kept.split("\n").filter(Boolean).map(l => `${space}//   ${l.replace(/^(\s*)\/\/ /, "$1")}\n`).join("")}`;
  }

  #waits(first) {
    return this.#chain(first).some(id => /^control_(wait|wait_until|forever|repeat_until)$|forsecs$|^motion_glide|^sound_playuntildone$|andwait$/.test(this.#blocks[id].opcode)
      || ["SUBSTACK", "SUBSTACK2"].some(s => this.#waits(this.#input(this.#blocks[id], s))));
  }

  #assign(b, isChange) {
    const v = this.#variables.get(id_(b, "VARIABLE")), value = this.#value(b, "VALUE");
    if (!v || v.list) return null;
    if (v.number) return `${v.java} ${isChange ? "+=" : "="} ${this.#num(value)};`;
    if (!isChange) return `${v.java} = ${this.#str(value)};`;
    this.needsValues = true;
    return `${v.java} = ScratchValues.str(ScratchValues.num(${v.java}) + ${this.#num(value)});`;
  }

  // ---- custom blocks

  #declare(prototype) {
    const code = prototype?.mutation?.proccode ?? "block", kinds = [...code.matchAll(/%([snb])/g)].map(m => m[1]);
    const used = new Set(), params = list(prototype?.mutation?.argumentnames).map((name, i) => ({ name, java: unique(javaName(name, false, "Value"), used), kind: kinds[i] ?? "s" }));
    this.#blocksOfOwn.set(code, { name: unique(javaName(code.replace(/%[snb]/g, " "), false, "Block"), this.#taken), params });
  }
  #procedure(definition) {
    const code = this.#blocks[this.#input(definition, "custom_block")]?.mutation?.proccode ?? "block", { name, params } = this.#blocksOfOwn.get(code);
    this.#parameters = new Map(params.map(p => [p.name, p]));
    const body = this.#statements(definition.next, "    ");
    this.#parameters = new Map();
    return `\n  // Scratch: define ${comment(code)}\n  void ${name}(${params.map(p => `${{ n: "double", b: "boolean" }[p.kind] ?? "String"} ${p.java}`).join(", ")}) {\n${body}  }\n`;
  }
  #call(b) {
    const own = this.#blocksOfOwn.get(b.mutation?.proccode);
    if (!own) return null;
    const ids = list(b.mutation.argumentids);
    // numbers often go into fields for text
    return `this.${own.name}(${own.params.map((p, i) => ({ n: v => this.#num(v), b: v => this.#bool(v) }[p.kind] ?? (v => this.#str(v)))(this.#value(b, ids[i], p.kind === "b" ? "bool" : "num"))).join(", ")});`;
  }

  // ---- values: { code, type: "num" | "str" | "bool" | "any" }

  #input(b, name) {
    const slot = b?.inputs?.[name]?.[1];
    return typeof slot === "string" ? slot : null;
  }
  #value(b, name, empty = "num") {
    const slot = b.inputs?.[name]?.[1];
    if (slot === undefined || slot === null) return empty === "bool" ? { code: "false", type: "bool" } : { code: "0", type: "num" };
    if (Array.isArray(slot)) return this.#primitive(slot);
    const inner = this.#blocks[slot];
    if (!inner) return { code: "0", type: "num" };
    if (Array.isArray(inner)) return this.#primitive(inner);
    return inner.shadow ? this.#shadow(inner) : this.#reporter(inner);
  }
  #primitive([kind, text, id]) {
    if (kind === 12 || kind === 13) return this.#read(id);
    return kind >= 4 && kind <= 8 ? { code: isNumber(text) ? number(text) : "0", type: "num" } : { code: literal(text), type: "str" };
  }
  #shadow(b) {
    const text = Object.values(b.fields ?? {})[0]?.[0] ?? "0";
    return isNumber(text) && b.opcode !== "text" ? { code: number(text), type: "num" } : { code: literal(text), type: "str" };
  }
  /** A field with a list to choose from, in which there may also be a block. */
  #menuValue(b, name) {
    const slot = b.inputs?.[name]?.[1], inner = typeof slot === "string" && this.#blocks[slot];
    if (!inner || Array.isArray(inner)) return this.#value(b, name);
    return inner.shadow ? { code: literal(Object.values(inner.fields ?? {})[0]?.[0] ?? ""), type: "str", choice: Object.values(inner.fields ?? {})[0]?.[0] ?? "" } : this.#reporter(inner);
  }
  #menu(b, name) { return this.#menuValue(b, name).choice ?? ""; }
  /** Another sprite, by its class. */
  #other(name) { return this.#classes.has(name) ? `${this.#isStage ? "this" : "this.getStage()"}.find(${this.#classes.get(name)}.class).get(0)` : null; }
  #colour(b, name) {
    const slot = b.inputs?.[name]?.[1], text = Array.isArray(slot) ? slot[1] : null;
    return /^#[0-9a-f]{6}$/i.test(text ?? "") ? `new Color("${text}")` : null;
  }
  #read(id) {
    const v = this.#variables.get(id);
    if (!v) {
      this.todos++;
      return { code: "0 /* TODO Scratch: unknown variable */", type: "num" };
    }
    if (!v.list) return { code: v.java, type: v.number ? "num" : "str" };
    this.needsValues = true;
    return { code: `ScratchValues.join(${v.java})`, type: "str" };
  }

  #reporter(b) {
    const num = name => this.#num(this.#value(b, name)), str = name => this.#str(this.#value(b, name, "str")), bool = name => this.#bool(this.#value(b, name, "bool")), any = name => this.#value(b, name).code;
    const n = code => code && { code, type: "num" }, s = code => code && { code, type: "str" }, t = code => code && { code, type: "bool" }, values = code => { this.needsValues = true; return code; };
    const math = operator => n(`(${num("NUM1")} ${operator} ${num("NUM2")})`), stage = this.#isStage ? "this" : "this.getStage()";
    const compare = operator => {
      const a = this.#value(b, "OPERAND1"), c = this.#value(b, "OPERAND2"), isText = v => v.type === "any" || v.type === "str" && !/^"-?[\d.]+"$/.test(v.code);
      return t(isText(a) || isText(c) ? values(`(ScratchValues.compare(${a.code}, ${c.code}) ${operator} 0)`) : `(${this.#num(a)} ${operator} ${this.#num(c)})`);
    };
    const onList = make => {
      const v = this.#variables.get(id_(b, "LIST"));
      return v?.list ? make(v.java) : null;
    };
    const touched = () => this.#menu(b, "TOUCHINGOBJECTMENU"), away = () => this.#menu(b, "DISTANCETOMENU");
    const found = {
      operator_add: () => math("+"), operator_subtract: () => math("-"), operator_multiply: () => math("*"),
      // 1 / 2 is 0 in Java
      operator_divide: () => n(`(${/^-?\d+$/.test(num("NUM1")) ? num("NUM1") + ".0" : num("NUM1")} / ${num("NUM2")})`), operator_mod: () => n(values(`ScratchValues.mod(${num("NUM1")}, ${num("NUM2")})`)),
      operator_random: () => {
        const from = num("FROM"), to = num("TO");
        return n(/^-?\d+$/.test(from) && /^-?\d+$/.test(to) ? `Random.randomInt(${from}, ${to})` : `Random.random(${from}, ${to})`);
      },
      operator_gt: () => compare(">"), operator_lt: () => compare("<"),
      operator_equals: () => {
        const a = this.#value(b, "OPERAND1"), c = this.#value(b, "OPERAND2"), isPlain = v => v.type === "num" || /^"-?\d+(\.\d+)?"$/.test(v.code);
        return t(isPlain(a) && isPlain(c) ? `(${this.#num(a)} == ${this.#num(c)})` : values(`ScratchValues.equal(${a.code}, ${c.code})`));
      },
      operator_and: () => t(`(${bool("OPERAND1")} && ${bool("OPERAND2")})`), operator_or: () => t(`(${bool("OPERAND1")} || ${bool("OPERAND2")})`), operator_not: () => t("!" + bool("OPERAND")),
      operator_join: () => s(`(${str("STRING1")} + ${str("STRING2")})`), operator_letter_of: () => s(values(`ScratchValues.letter(${num("LETTER")}, ${str("STRING")})`)), operator_length: () => n(`${str("STRING")}.length()`),
      operator_contains: () => t(values(`ScratchValues.contains(${str("STRING1")}, ${str("STRING2")})`)), operator_round: () => n(`Math.round(${num("NUM")})`),
      operator_mathop: () => {
        const x = num("NUM"), rad = f => `Math.${f}(Math.toRadians(${x}))`, deg = f => `Math.toDegrees(Math.${f}(${x}))`;
        return n({ abs: `Math.abs(${x})`, floor: `Math.floor(${x})`, ceiling: `Math.ceil(${x})`, sqrt: `Math.sqrt(${x})`, sin: rad("sin"), cos: rad("cos"), tan: rad("tan"), asin: deg("asin"), acos: deg("acos"), atan: deg("atan"), ln: `Math.log(${x})`, log: `Math.log10(${x})`, "e ^": `Math.exp(${x})`, "10 ^": `Math.pow(10, ${x})` }[field(b, "OPERATOR")]);
      },
      motion_xposition: () => n("this.getX()"), motion_yposition: () => n("this.getY()"), motion_direction: () => n("this.getDirection()"), looks_size: () => n("this.getSize()"),
      looks_costumenumbername: () => field(b, "NUMBER_NAME") === "name" ? s("this.getCurrentCostumeName()") : n("(this.getCurrentCostumeIndex() + 1)"),
      looks_backdropnumbername: () => field(b, "NUMBER_NAME") === "name" ? s(`${stage}.getCurrentBackdropName()`) : n(`(${stage}.getCurrentBackdropIndex() + 1)`),
      sound_volume: () => n("this.getVolume()"), sensing_mousex: () => n("this.getMouseX()"), sensing_mousey: () => n("this.getMouseY()"), sensing_mousedown: () => t("this.isMouseDown()"),
      sensing_timer: () => n("this.getTimer().getSeconds()"), sensing_answer: () => s("this.getAnswer()"), sensing_dayssince2000: () => n("Clock.getDaysSince2000()"), sensing_current: () => CURRENT[field(b, "CURRENTMENU")] && n(`Clock.${CURRENT[field(b, "CURRENTMENU")]}()`),
      sensing_keypressed: () => keyCode(this.#menu(b, "KEY_OPTION")) && t(`this.isKeyPressed(KeyCode.${keyCode(this.#menu(b, "KEY_OPTION"))})`),
      sensing_touchingobject: () => this.#isStage ? null : t({ _mouse_: "this.isTouchingMousePointer()", _edge_: "this.isTouchingEdge()" }[touched()] ?? (this.#classes.has(touched()) ? `this.isTouchingSprite(${this.#classes.get(touched())}.class)` : null)),
      sensing_touchingcolor: () => t(this.#colour(b, "COLOR") && `this.isTouchingColor(${this.#colour(b, "COLOR")})`),
      sensing_coloristouchingcolor: () => t(this.#colour(b, "COLOR") && this.#colour(b, "COLOR2") && `this.isColorTouchingColor(${this.#colour(b, "COLOR")}, ${this.#colour(b, "COLOR2")})`),
      sensing_distanceto: () => this.#isStage ? null : n(away() === "_mouse_" ? "this.distanceToMousePointer()" : this.#other(away()) && `this.distanceToSprite(${this.#other(away())})`),
      sensing_of: () => {
        const other = this.#other(this.#menu(b, "OBJECT")), what = field(b, "PROPERTY");
        return !other ? null : what === "costume name" ? s(`${other}.getCurrentCostumeName()`) : n({ "x position": `${other}.getX()`, "y position": `${other}.getY()`, direction: `${other}.getDirection()`, size: `${other}.getSize()`, volume: `${other}.getVolume()`, "costume #": `(${other}.getCurrentCostumeIndex() + 1)` }[what]);
      },
      data_variable: () => this.#read(id_(b, "VARIABLE")), data_listcontents: () => this.#read(id_(b, "LIST")),
      data_itemoflist: () => onList(l => ({ code: values(`ScratchValues.item(${l}, ${num("INDEX")})`), type: "any" })), data_lengthoflist: () => onList(l => n(`${l}.size()`)),
      data_listcontainsitem: () => onList(l => t(values(`ScratchValues.contains(${l}, ${any("ITEM")})`))), data_itemnumoflist: () => onList(l => n(values(`ScratchValues.indexOf(${l}, ${any("ITEM")})`))),
      argument_reporter_string_number: () => {
        const p = this.#parameters.get(field(b, "VALUE"));
        return p && { code: p.java, type: { n: "num", b: "bool" }[p.kind] ?? "str" };
      },
      argument_reporter_boolean: () => this.#parameters.has(field(b, "VALUE")) ? t(this.#parameters.get(field(b, "VALUE")).java) : null,
    }[b.opcode]?.();
    if (found) return found;
    this.todos++;
    const isCondition = /touching|pressed|contains|_(gt|lt|equals|and|or|not)$|boolean/.test(b.opcode);
    return { code: `${isCondition ? "false" : "0"} /* TODO Scratch: ${this.#describe(b)} */`, type: isCondition ? "bool" : "num" };
  }

  #num(v) {
    if (v.type === "num") return v.code;
    if (v.type === "bool") return `(${v.code} ? 1 : 0)`;
    if (/^"-?\d+(\.\d+)?"$/.test(v.code)) return number(v.code.slice(1, -1));
    this.needsValues = true;
    return `ScratchValues.num(${v.code})`;
  }
  #int(name, b) {
    const code = this.#num(this.#value(b, name));
    return /^-?\d+$/.test(code) ? code : `(int) ${code}`;
  }
  #str(v) {
    if (v.type === "str") return v.code;
    if (v.type === "bool") return `String.valueOf(${v.code})`;
    if (/^-?\d+(\.\d+)?$/.test(v.code)) return `"${v.code}"`;
    this.needsValues = true;
    return `ScratchValues.str(${v.code})`;
  }
  #bool(v) {
    if (v.type === "bool") return v.code;
    this.needsValues = true;
    return `ScratchValues.bool(${v.code})`;
  }

  /** A block in words, for comments. */
  #describe(b) {
    const parts = [b.opcode.replace(/^[a-z]+_/, "").replaceAll("_", " "), ...Object.values(b.fields ?? {}).map(f => `[${f[0]}]`)];
    for (const [, slot] of Object.values(b.inputs ?? {})) {
      if (Array.isArray(slot)) parts.push(`(${slot[1]})`);
      else if (this.#blocks[slot]?.shadow) parts.push(...Object.values(this.#blocks[slot].fields ?? {}).map(f => `(${f[0]})`));
    }
    return comment(parts.join(" "));
  }
}
const field = (b, name) => String(b.fields?.[name]?.[0] ?? "");
const id_ = (b, name) => String(b.fields?.[name]?.[1] ?? "");
/** Without parentheses around a whole argument, condition or value: f((a + b)) is f(a + b). */
function tidy(code) {
  const open = [], drop = new Set();
  for (let i = 0; i < code.length; i++) {
    if (code[i] === '"') for (i++; i < code.length && code[i] !== '"'; i++) { if (code[i] === "\\") i++; }
    else if (code.startsWith("/*", i)) i = code.indexOf("*/", i) + 1;
    else if (code.startsWith("//", i)) i = (code.indexOf("\n", i) + 1 || code.length + 1) - 1;
    else if (code[i] === "(") open.push(i);
    else if (code[i] === ")") {
      const from = open.pop();
      if (/(^|[^\s!(]\(|\bif \(|, | [+*/-]?= )$/.test(code.slice(0, from)) && /^[),;]/.test(code.slice(i + 1))) drop.add(from).add(i);
    }
  }
  return [...code].length === code.length ? [...code].filter((c, i) => !drop.has(i)).join("") : code;
}
const indent = code => code.replace(/^(?=.)/gm, "  ");

const VALUES = `import java.util.List;

// Scratch's values are loose: "10" and 10 are equal, and lists start at 1.
// The imported code uses these methods where Java is stricter.
final class ScratchValues {
  static double num(Object value) {
    if (value instanceof Number) {
      return ((Number) value).doubleValue();
    }
    if (value instanceof Boolean) {
      return (Boolean) value ? 1 : 0;
    }
    try {
      return Double.parseDouble(String.valueOf(value).trim());
    } catch (NumberFormatException e) {
      return 0;
    }
  }

  static String str(Object value) {
    if (value instanceof Number) {
      double number = ((Number) value).doubleValue();
      if (number == Math.rint(number) && Math.abs(number) < 1e15) {
        return String.valueOf((long) number);
      }
    }
    return String.valueOf(value);
  }

  static boolean bool(Object value) {
    if (value instanceof Boolean) {
      return (Boolean) value;
    }
    String text = String.valueOf(value);
    return !(text.isEmpty() || text.equals("0") || text.equalsIgnoreCase("false"));
  }

  static int compare(Object a, Object b) {
    String x = str(a).trim();
    String y = str(b).trim();
    try {
      return Double.compare(Double.parseDouble(x), Double.parseDouble(y));
    } catch (NumberFormatException e) {
      return x.compareToIgnoreCase(y);
    }
  }

  static boolean equal(Object a, Object b) {
    return compare(a, b) == 0;
  }

  static double mod(double a, double b) {
    double m = a % b;
    return m != 0 && (m < 0) != (b < 0) ? m + b : m;
  }

  static String letter(double index, String text) {
    int i = (int) index - 1;
    return i >= 0 && i < text.length() ? String.valueOf(text.charAt(i)) : "";
  }

  static boolean contains(String text, String part) {
    return text.toLowerCase().contains(part.toLowerCase());
  }

  static boolean contains(List<Object> list, Object item) {
    return indexOf(list, item) > 0;
  }

  static int indexOf(List<Object> list, Object item) {
    for (int i = 0; i < list.size(); i++) {
      if (equal(list.get(i), item)) {
        return i + 1;
      }
    }
    return 0;
  }

  static Object item(List<Object> list, double index) {
    int i = (int) index - 1;
    return i >= 0 && i < list.size() ? list.get(i) : "";
  }

  static void delete(List<Object> list, double index) {
    int i = (int) index - 1;
    if (i >= 0 && i < list.size()) {
      list.remove(i);
    }
  }

  static void insert(List<Object> list, double index, Object item) {
    list.add(Math.max(0, Math.min(list.size(), (int) index - 1)), item);
  }

  static void replace(List<Object> list, double index, Object item) {
    int i = (int) index - 1;
    if (i >= 0 && i < list.size()) {
      list.set(i, item);
    }
  }

  static String join(List<Object> list) {
    String text = "";
    for (Object value : list) {
      text += (text.isEmpty() ? "" : " ") + str(value);
    }
    return text;
  }
}
`;

const FONTS = { "Sans Serif": "'Noto Sans', 'Segoe UI', Helvetica, Arial, sans-serif", Serif: "'Source Serif Pro', Georgia, serif", Handwriting: "Handlee, 'Segoe Print', 'Bradley Hand', cursive", Marker: "'Knewave', 'Marker Felt', 'Segoe Print', cursive", Curly: "Griffy, 'Segoe Script', 'Snell Roundhand', cursive", Pixel: "'Grand9K Pixel', 'Courier New', monospace", Scratch: "Scratch, 'Comic Sans MS', sans-serif" };
/** A drawing whose texts use fonts of this computer, squeezed into the place that Scratch's fonts needed. */
function withFonts(bytes) {
  const drawing = new DOMParser().parseFromString(toText(bytes), "image/svg+xml"), texts = [...drawing.querySelectorAll("text")];
  if (!texts.length) return bytes;
  const measure = document.createElement("canvas").getContext("2d"), width = Number.parseFloat(drawing.documentElement.getAttribute("width"));
  for (const e of drawing.querySelectorAll("[font-family]")) e.setAttribute("font-family", FONTS[e.getAttribute("font-family").replace(/["']/g, "")] ?? e.getAttribute("font-family"));
  for (const text of texts) {
    let x = 0, scale = 1;
    for (let e = text; e?.getAttribute; e = e.parentNode) {
      const t = e.getAttribute("transform") ?? "", zoom = Number(/scale\(\s*([-\d.e]+)/.exec(t)?.[1] ?? 1);
      if (/rotate|matrix|skew/.test(t)) scale = NaN;
      x = x * zoom + Number(/translate\(\s*([-\d.e]+)/.exec(t)?.[1] ?? 0);
      scale *= zoom;
    }
    const lines = text.children.length ? [...text.children] : [text], size = text.closest("[font-size]")?.getAttribute("font-size") ?? 40;
    measure.font = `${text.getAttribute("font-weight") ?? "normal"} ${Number.parseFloat(size)}px ${text.closest("[font-family]")?.getAttribute("font-family") ?? "sans-serif"}`;
    const room = (width - x) / scale;
    if (room > 0) for (const line of lines) if (measure.measureText(line.textContent).width > room) {
      line.setAttribute("textLength", room);
      line.setAttribute("lengthAdjust", "spacingAndGlyphs");
    }
  }
  return new TextEncoder().encode(new XMLSerializer().serializeToString(drawing));
}

/** A drawing or bitmap as PNG, as large as it is on Scratch's stage. */
async function toPng(bytes, format, resolution) {
  const type = { svg: "image/svg+xml", jpg: "image/jpeg", jpeg: "image/jpeg" }[format] ?? "image/" + format, url = URL.createObjectURL(new Blob([format === "svg" ? withFonts(bytes) : bytes], { type }));
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    // an empty drawing has no size
    const width = Math.max(1, Math.ceil((image.naturalWidth || 1) / resolution)), height = Math.max(1, Math.ceil((image.naturalHeight || 1) / resolution));
    const canvas = Object.assign(document.createElement("canvas"), { width, height }), c = canvas.getContext("2d");
    c.imageSmoothingQuality = "high";
    c.drawImage(image, 0, 0, image.naturalWidth / resolution, image.naturalHeight / resolution);
    const blob = await new Promise(done => canvas.toBlob(done, "image/png"));
    return { bytes: new Uint8Array(await blob.arrayBuffer()), width, height };
  } finally { URL.revokeObjectURL(url); }
}

const STEPS = [7, 8, 9, 10, 11, 12, 13, 14, 16, 17, 19, 21, 23, 25, 28, 31, 34, 37, 41, 45, 50, 55, 60, 66, 73, 80, 88, 97, 107, 118, 130, 143, 157, 173, 190, 209, 230, 253, 279, 307, 337, 371, 408, 449, 494, 544, 598, 658, 724, 796, 876, 963, 1060, 1166, 1282, 1411, 1552, 1707, 1878, 2066, 2272, 2499, 2749, 3024, 3327, 3660, 4026, 4428, 4871, 5358, 5894, 6484, 7132, 7845, 8630, 9493, 10442, 11487, 12635, 13899, 15289, 16818, 18500, 20350, 22385, 24623, 27086, 29794, 32767];
/** A sound as ordinary WAV, which is what Scratch for Java plays; null if it is broken. Many sounds of Scratch are ADPCM or MP3. */
export async function plainWav(bytes) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), name = at => String.fromCharCode(...bytes.subarray(at, at + 4));
  let format = null, data = null;
  if (bytes.length > 44 && name(0) === "RIFF") for (let at = 12; at + 8 <= bytes.length;) {
    const size = v.getUint32(at + 4, true);
    if (name(at) === "fmt " && at + 24 <= bytes.length) format = { kind: v.getUint16(at + 8, true), channels: v.getUint16(at + 10, true), rate: v.getUint32(at + 12, true), block: v.getUint16(at + 20, true), bits: v.getUint16(at + 22, true) };
    if (name(at) === "data") data = [at + 8, Math.min(bytes.length, at + 8 + size)];
    at += 8 + size + (size & 1);
  }
  if (data && format?.kind === 1 && (format.bits === 8 || format.bits === 16)) return bytes;
  if (data && format?.kind === 17 && format.channels === 1 && format.block > 4) return writeWav(adpcm(bytes, v, format, data), format.rate);
  try {
    const sound = await new OfflineAudioContext(1, 1, 22050).decodeAudioData(bytes.slice().buffer), all = Array.from({ length: sound.numberOfChannels }, (_, c) => sound.getChannelData(c));
    return writeWav(all[0].map((_, i) => all.reduce((sum, c) => sum + c[i], 0) / all.length * 32767), sound.sampleRate);
  } catch { return null; }
}
function adpcm(bytes, v, format, data) {
  const samples = [];
  for (let start = data[0]; start + 4 < data[1]; start += format.block) {
    let sample = v.getInt16(start, true), index = Math.min(88, bytes[start + 2]);
    samples.push(sample);
    for (let i = start + 4; i < Math.min(data[1], start + format.block); i++) for (const code of [bytes[i] & 15, bytes[i] >> 4]) {
      const step = STEPS[index], delta = (step >> 3) + (code & 1 ? step >> 2 : 0) + (code & 2 ? step >> 1 : 0) + (code & 4 ? step : 0);
      sample = Math.max(-32768, Math.min(32767, sample + (code & 8 ? -delta : delta)));
      index = Math.max(0, Math.min(88, index + [-1, -1, -1, -1, 2, 4, 6, 8][code & 7]));
      samples.push(sample);
    }
  }
  return samples;
}
function writeWav(samples, rate) {
  const out = new Uint8Array(44 + samples.length * 2), w = new DataView(out.buffer), text = (at, t) => { for (let i = 0; i < 4; i++) out[at + i] = t.charCodeAt(i); };
  text(0, "RIFF"); w.setUint32(4, out.length - 8, true); text(8, "WAVE"); text(12, "fmt "); w.setUint32(16, 16, true); w.setUint16(20, 1, true); w.setUint16(22, 1, true);
  w.setUint32(24, rate, true); w.setUint32(28, rate * 2, true); w.setUint16(32, 2, true); w.setUint16(34, 16, true); text(36, "data"); w.setUint32(40, samples.length * 2, true);
  samples.forEach((x, i) => w.setInt16(44 + i * 2, Math.max(-32768, Math.min(32767, x)), true));
  return out;
}

const WORDS = {
  en: {
    from: "Imported from Scratch", run: "Press Run to start it.", sprite: n => `The Scratch sprite "${n}"`, stage: "The stage with its sprites", todo: "Look for \"TODO Scratch\": these blocks need your help.",
    done: (n, t) => `${n === 1 ? "1 script" : `${n} scripts`} converted${t ? `, ${t === 1 ? "1 place is" : `${t} places are`} left as "TODO Scratch"` : ""}`, missing: n => `"${n}" is missing in the file`, broken: n => `"${n}" could not be read`,
    notes: "What is different", waiting: "In Scratch, a script can wait and all scripts run side by side. In Java, `run()` is called 60 times per second and must not wait: use `getTimer()` for what happens later.", repeat: "A `repeat` loop runs to its end at once; what it moves is not seen in between.",
  },
  de: {
    from: "Aus Scratch importiert", run: "Mit „Starten“ geht es los.", sprite: n => `Die Scratch-Figur „${n}“`, stage: "Die Bühne mit ihren Figuren", todo: "Suche nach \"TODO Scratch\": Diese Blöcke brauchen deine Hilfe.",
    done: (n, t) => `${n === 1 ? "1 Skript" : `${n} Skripte`} übertragen${t ? `, ${t === 1 ? "1 Stelle bleibt" : `${t} Stellen bleiben`} als "TODO Scratch"` : ""}`, missing: n => `„${n}“ fehlt in der Datei`, broken: n => `„${n}“ ist nicht lesbar`,
    notes: "Was anders ist", waiting: "In Scratch kann ein Skript warten, und alle Skripte laufen nebeneinander. In Java wird `run()` 60-mal pro Sekunde aufgerufen und darf nicht warten: Nimm `getTimer()` für das, was später passiert.", repeat: "Eine Schleife mit `wiederhole` läuft auf einmal durch; was sie bewegt, ist dazwischen nicht zu sehen.",
  },
};

/**
 * Reads an .sb3: { files, assets, todos }, or null if it is none. `methods`: names that methods of Sprite and Stage have,
 * which custom blocks must not get.
 */
export async function importScratch(bytes, { name, language = "en", methods = [] }) {
  const packed = await unzip(bytes).catch(() => []);
  // someone may have packed the folder instead of what is in it
  const at = packed.map(([file]) => file).filter(file => /^([^/]+\/)?project\.json$/.test(file) && !file.startsWith("__MACOSX/"))[0];
  if (!at) return null;
  const folder = at.slice(0, -"project.json".length), zipped = new Map(packed.filter(([file]) => file.startsWith(folder)).map(([file, content]) => [file.slice(folder.length), content]));
  const project = JSON.parse(toText(zipped.get("project.json")));
  if (!Array.isArray(project.targets)) return null; // Scratch 2 and older
  const W = WORDS[language] ?? WORDS.en, files = {}, assets = {}, used = new Set(), notes = [], stage = project.targets.find(t => t.isStage) ?? { isStage: true };
  const sprites = project.targets.filter(t => !t.isStage).sort((a, b) => (a.layerOrder ?? 0) - (b.layerOrder ?? 0));
  const classNames = new Set([...CLASSES].map(c => c.toLowerCase())), classes = new Map(sprites.map(s => [s.name, unique(javaName(s.name, true, "Sprite"), classNames)]));
  const path = (folder, owner, title, end) => `${folder}/${unique(`${plainLetters(owner)}-${plainLetters(title)}`.replace(/[^A-Za-z0-9_-]+/g, "_"), used)}.${end}`;

  const costumesOf = async (target, owner) => {
    const found = [];
    for (const c of target.costumes ?? []) {
      const from = zipped.get(c.md5ext ?? `${c.assetId}.${c.dataFormat}`), title = c.name ?? "costume";
      if (!from) {
        notes.push(`${owner}: ${W.missing(title)}`);
        continue;
      }
      try {
        const resolution = c.dataFormat === "svg" ? 1 : c.bitmapResolution || 1, image = await toPng(from, c.dataFormat, resolution), file = path("images", owner, title, "png");
        assets[file] = image.bytes;
        found.push({ title, file, x: (c.rotationCenterX ?? 0) / resolution, y: (c.rotationCenterY ?? 0) / resolution, ...image });
      } catch { notes.push(`${owner}: ${W.broken(title)}`); }
    }
    return found;
  };
  const soundsOf = async (target, owner) => {
    let code = "";
    for (const sound of target.sounds ?? []) {
      const from = zipped.get(sound.md5ext ?? `${sound.assetId}.${sound.dataFormat}`), title = sound.name ?? "sound", wav = from && await plainWav(from);
      if (!wav) {
        notes.push(`${owner}: ${from ? W.broken(title) : W.missing(title)}`);
        continue;
      }
      const file = path("sounds", owner, title, "wav");
      assets[file] = wav;
      code += `    this.addSound(${literal(title)}, ${literal(file)});\n`;
    }
    return code;
  };

  // the stage's variables are for all sprites
  const declare = (target, variables, owner) => {
    const own = new Set(methods.map(m => m.toLowerCase()));
    let code = "";
    const isShared = owner !== null, prefix = isShared ? "static " : "private ";
    for (const [id, [title, value]] of Object.entries(target.variables ?? {})) {
      const java = unique(javaName(title, false, "Variable"), own), isNum = typeof value === "number" || isNumber(String(value));
      variables.set(id, { java: isShared ? `${owner}.${java}` : `this.${java}`, number: isNum });
      code += `  ${prefix}${isNum ? "double" : "String"} ${java} = ${isNum ? number(value) : literal(value)};\n`;
    }
    for (const [id, [title, items]] of Object.entries(target.lists ?? {})) {
      const java = unique(javaName(title, false, "List"), own);
      variables.set(id, { java: isShared ? `${owner}.${java}` : `this.${java}`, list: true });
      code += `  ${prefix}List<Object> ${java} = new ArrayList<>(List.of(${(items ?? []).map(i => typeof i === "number" ? number(i) : literal(i)).join(", ")}));\n`;
    }
    return code;
  };
  const shared = new Map(), stageFields = declare(stage, shared, "MyStage");
  let needsValues = false, scripts = 0, todos = 0, fields = "", setup = "", flags = "";

  const source = (className, base, about, parts, constructor, open = 0) => {
    const body = `${about ? `// ${comment(about)}.\n` : ""}${open ? `// ${W.todo}\n` : ""}public class ${className} extends ${base} {\n${parts.fields ? parts.fields + "\n" : ""}  public ${className}() {\n${constructor}  }\n`
      + (parts.flag ? `\n  public void whenGreenFlagClicked() {\n${parts.flag}  }\n` : "") + (parts.run ? `\n  @Override\n  public void run() {\n${parts.run}  }\n` : "") + parts.methods + (parts.main ?? "") + "}\n";
    return (/\bList</.test(body) ? "import java.util.*;\n" : "") + "import org.openpatch.scratch.*;\n\n" + body;
  };
  const count = s => {
    needsValues ||= s.needsValues;
    scripts += s.count;
    todos += s.todos;
  };

  const fieldNames = new Set(methods.map(m => m.toLowerCase()));
  for (const { java } of shared.values()) fieldNames.add(java.split(".")[1].toLowerCase());
  for (const s of sprites) {
    const className = classes.get(s.name), costumes = await costumesOf(s, className), first = costumes[0], variables = new Map(shared), own = declare(s, variables, null);
    const converter = new Scripts(s, variables, classes, [...methods, "whenGreenFlagClicked"]), parts = converter.convert();
    let constructor = costumes.map(c => `    this.addCostume(${literal(c.title)}, ${literal(c.file)});\n`).join("");
    if (first && (Math.abs(first.x - first.width / 2) > 1 || Math.abs(first.y - first.height / 2) > 1)) constructor += `    this.setRotationCenter(${number(Math.round(first.x))}, ${number(Math.round(first.y))});\n`;
    constructor += await soundsOf(s, className);
    files[className + ".java"] = source(className, "Sprite", W.sprite(s.name), { ...parts, fields: own + converter.fields }, constructor, converter.todos);
    count(converter);
    // how it stood on the stage
    const name = unique(className[0].toLowerCase() + className.slice(1), fieldNames), on = `    this.${name}.`;
    fields += `  private ${className} ${name} = new ${className}();\n`;
    if (s.currentCostume > 0 && costumes[s.currentCostume]) setup += `${on}switchCostume(${literal(costumes[s.currentCostume].title)});\n`;
    if (s.x || s.y) setup += `${on}setPosition(${number(Math.round((s.x ?? 0) * 100) / 100)}, ${number(Math.round((s.y ?? 0) * 100) / 100)});\n`;
    if (s.direction !== undefined && s.direction !== 90) setup += `${on}setDirection(${number(Math.round(s.direction * 100) / 100)});\n`;
    if (s.rotationStyle && s.rotationStyle !== "all around") setup += `${on}setRotationStyle(RotationStyle.${s.rotationStyle === "left-right" ? "LEFT_RIGHT" : "DONT"});\n`;
    if (s.size !== undefined && s.size !== 100) setup += `${on}setSize(${number(Math.round(s.size * 100) / 100)});\n`;
    if (s.volume !== undefined && s.volume !== 100) setup += `${on}setVolume(${number(s.volume)});\n`;
    if (s.draggable) setup += `${on}setDraggable(true);\n`;
    if (s.visible === false) setup += `${on}hide();\n`;
    setup += `    this.add(this.${name});\n`;
    if (parts.flag) flags += `${on}whenGreenFlagClicked();\n`;
  }
  const backdrops = await costumesOf(stage, "Stage"), converter = new Scripts(stage, shared, classes, [...methods, "whenGreenFlagClicked"]), parts = converter.convert();
  count(converter);
  let constructor = backdrops.map(c => `    this.addBackdrop(${literal(c.title)}, ${literal(c.file)});\n`).join("") + await soundsOf(stage, "Stage");
  if (stage.currentCostume > 0 && backdrops[stage.currentCostume]) constructor += `    this.switchBackdrop(${literal(backdrops[stage.currentCostume].title)});\n`;
  constructor += setup && `\n${setup}`;
  const shown = (project.monitors ?? []).filter(m => m.visible && m.opcode === "data_variable" && !m.spriteName && shared.has(m.id));
  if (shown.length) constructor += "\n" + shown.map(m => `    this.showVariable(${literal(m.params?.VARIABLE ?? "")}, () -> ${shared.get(m.id).java});\n`).join("");
  if (parts.flag) flags = "    this.whenGreenFlagClicked();\n" + flags;
  if (flags) constructor += `\n${flags}`;
  files["MyStage.java"] = source("MyStage", "Stage", W.stage, { ...parts, fields: stageFields + converter.fields + fields, main: "\n  public static void main(String[] args) {\n    Window window = new Window(480, 360);\n    window.setStage(new MyStage());\n  }\n" }, constructor, converter.todos);
  if (needsValues) files["ScratchValues.java"] = VALUES;
  files["README.md"] = `# ${name}\n\n${W.from}. ${W.run}\n\n- ${W.done(scripts, todos)}\n${notes.map(n => `- ${n}\n`).join("")}\n## ${W.notes}\n\n- ${W.waiting}\n- ${W.repeat}\n`;
  return { files, assets, scripts, todos };
}
