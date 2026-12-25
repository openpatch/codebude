// Errors in the words of a beginner, in German and English. The rules and texts are those of Scratch for Java Studio.
import { de, en } from "./explain-texts.js";

/** After one of these, further errors in the same file are often only its echo. */
const SYNTAX = new Set(("expected expected2 expected3 expected4 premature.eof illegal.start.of.expr illegal.start.of.type illegal.start.of.stmt not.stmt class.method.or.field.expected unclosed.str.lit "
  + "unclosed.char.lit unclosed.comment illegal.char else.without.if orphaned invalid.meth.decl.ret.type.req variable.not.allowed").split(" ").map(c => "compiler.err." + c));
const TOKENS = { ";": "semicolon", ")": "paren.close", "(": "paren.open", "}": "brace.close", "{": "brace.open", "]": "bracket.close", "[": "bracket.open", ",": "comma", "=": "equals", ".": "dot" };
const KEYWORDS = new Set("abstract assert boolean break byte case catch char class const continue default do double else enum extends final finally float for goto if implements import instanceof int interface long native new package private protected public return short static strictfp super switch synchronized this throw throws transient try void volatile while true false null var record".split(" "));
/** Names that programs use without declaring them. */
const COMMON = {
  class: "String System Math Integer Double Boolean Character Object Random Scanner ArrayList List HashMap Map Arrays".split(" "),
  method: "println print printf length charAt substring equals equalsIgnoreCase indexOf contains toUpperCase toLowerCase trim split add remove get set size isEmpty clear put containsKey random abs sqrt round pow min max parseInt parseDouble valueOf toString nextInt nextLine nextDouble hasNext compareTo".split(" "),
  variable: ["length", "out", "PI"],
};

export function distance(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 0; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1); // two letters swapped
  }
  return d[a.length][b.length];
}

/** Names like this one: [{ name, distance }], the nearest first. */
export function similar(word, names, limit = 3) {
  if (word.length < 2) return [];
  const max = word.length <= 4 ? 1 : 2, low = word.toLowerCase();
  return [...new Set(names)].filter(n => n !== word && Math.abs(n.length - word.length) <= max)
    .map(name => ({ name, distance: distance(low, name.toLowerCase()) })).filter(s => s.distance <= max)
    .sort((a, b) => a.distance - b.distance || a.name.localeCompare(b.name)).slice(0, limit);
}

const TOKEN = /\/\/.*|\/\*[^]*?(?:\*\/|$)|"""[^]*?(?:"""|$)|"(?:[^"\\\n]|\\.)*"?|'(?:[^'\\\n]|\\.)*'?|[\p{L}_$][\p{L}\p{N}_$]*|\d[\w.]*|\S/gu;
const tokens = text => [...text.matchAll(TOKEN)].filter(m => !/^\/[/*]/.test(m[0])).map(m => ({ text: m[0], start: m.index, end: m.index + m[0].length }));
const isName = t => t && /^[\p{L}_$]/u.test(t.text) && !KEYWORDS.has(t.text);
const lineAt = (text, position) => text.slice(0, position).split("\n").length;

/** The first closing bracket that does not fit the opening one. */
function wrongBracket(list, text) {
  const open = [];
  for (const t of list) {
    if ("([{".includes(t.text)) open.push(t);
    else if (")]}".includes(t.text) && open.length) {
      const o = open.pop(), expected = ")]}"["([{".indexOf(o.text)];
      if (expected !== t.text) return { open: o.text, openLine: lineAt(text, o.start), expected, actual: t.text, line: lineAt(text, t.start) };
    }
  }
  return null;
}

const near = (word, choices) => {
  if (choices.includes(word)) return word;
  const found = choices.filter(c => Math.abs(c.length - word.length) <= 1 && distance(word.toLowerCase(), c) <= 1);
  return found.length === 1 ? found[0] : null;
};
/** A misspelled keyword in the heading of a class around this position: "publik clas Bee extens Sprite". */
function wrongKeyword(list, position) {
  for (let i = 0; i + 1 < list.length; i++) {
    const type = near(list[i].text, ["class", "interface", "enum", "record"]), name = list[i + 1];
    if (!type || !isName(name)) continue;
    const isWrong = list[i].text !== type, next = list[i + 2]?.text ?? "";
    if (isWrong && next !== "{" && next !== "<" && !near(next, ["extends", "implements", "permits"])) continue; // "cass world;" may be a field
    let first = isWrong ? { ...list[i], keyword: type } : null;
    for (let k = i - 1; k >= 0; k--) {
      const keyword = near(list[k].text, ["public", "protected", "private", "static", "abstract", "final", "sealed", "strictfp"]);
      if (!keyword) break;
      if (keyword !== list[k].text) first = { ...list[k], keyword };
    }
    if (first && position >= first.start && position <= name.end) return { ...first, name: name.text, parent: "" };
    for (let k = i + 2, end = name.end; k + 1 < list.length && list[k].text !== "{"; k++) {
      const keyword = near(list[k].text, type === "interface" ? ["extends"] : type === "class" ? ["extends", "implements"] : ["implements"]);
      if (keyword && keyword !== list[k].text && isName(list[k + 1]) && position >= end && position <= list[k].end) return { ...list[k], keyword, name: name.text, parent: list[k + 1].text };
      end = list[k].end;
    }
  }
  return null;
}

/** java.lang.String -> String */
const simple = type => type.replace(/(?:[a-z_][\w$]*\.)+(?=[A-Z])/g, "");

/**
 * The compiler's messages, each with { title, about, fixes, isEcho }. `fixes`: [{ kind, label, from, to, insert }], a change of its file.
 * `names`: { class, method, variable }: names that the libraries offer.
 */
export function explainErrors(messages, files, { german = false, names = {} } = {}) {
  const T = german ? de : en, fill = (text, args) => args.reduce((t, a, i) => t.replaceAll(`{${i}}`, a), text);
  const parsed = {}, broken = new Set();
  const source = file => parsed[file] ??= { text: files[file] ?? "", list: tokens(files[file] ?? "") };
  const known = kind => {
    const all = Object.keys(files).filter(f => f.endsWith(".java")).flatMap(f => {
      const { list } = source(f);
      return list.filter((t, i) => isName(t) && (kind === "method" ? list[i + 1]?.text === "(" : kind === "class" ? /^\p{Lu}/u.test(t.text) : list[i + 1]?.text !== "(")).map(t => t.text);
    });
    // a name that occurs once more is probably meant; the wrong one itself is left out by similar()
    return [...all, ...COMMON[kind], ...names[kind] ?? []];
  };

  return messages.map(m => {
    const { text, list } = source(m.file), lines = text.split("\n"), line = lines[m.line - 1] ?? "";
    const at = lines.slice(0, m.line - 1).reduce((n, l) => n + l.length + 1, 0) + m.column - 1, fixes = [];
    const say = (key, ...args) => ({ key, title: fill(T[`friendly.${key}.title`], args), about: T["friendly." + key] === undefined ? null : fill(T["friendly." + key], args) });
    const find = (pattern, make) => {
      const found = pattern.exec(m.text);
      return found && make(...found.slice(1));
    };
    const change = (label, from, to, insert) => { fixes.push({ label, from, to, insert }); };
    const wordAt = from => {
      if (text[from] === ".") from++;
      const word = /^[\p{L}\p{N}_$]+/u.exec(text.slice(from))?.[0];
      return word && { word, from, to: from + word.length };
    };
    const meant = (word, candidates) => {
      const found = similar(word, candidates), place = wordAt(at);
      if (place?.word === word) for (const s of found) change(german ? `Meinst du ${s.name}?` : `Do you mean ${s.name}?`, place.from, place.to, s.name);
    };
    const args = text => text === "no arguments" ? T["friendly.arguments.none"] : simple(text).replace(/,\s*/g, ", ");

    const explain = () => {
      const code = m.code?.replace("compiler.err.", "") ?? "";
      if (SYNTAX.has(m.code)) {
        const typo = wrongKeyword(list, at);
        if (typo) {
          change(german ? `${typo.keyword} schreiben` : `Write ${typo.keyword}`, typo.start, typo.end, typo.keyword);
          return say("keyword." + typo.keyword, typo.text, typo.name, typo.parent);
        }
        const wrong = wrongBracket(list, text);
        if (wrong?.line === m.line) return say("bracket.mismatch", wrong.open, wrong.openLine, wrong.expected, wrong.actual);
      }
      switch (code) {
        case "expected": {
          const token = /^'(.+)' expected$/.exec(m.text)?.[1];
          if (TOKENS[token]) {
            if (token === ";") {
              const end = text.slice(0, at).trimEnd().length;
              if (text[end - 1] !== ";") change(german ? "; einfügen" : "Insert ;", end, end, ";");
            }
            return say("expected", T["friendly.token." + TOKENS[token]]);
          }
          return m.text.startsWith("<identifier>") ? say("expected.name") : null;
        }
        case "premature.eof": return say("eof");
        case "class.method.or.field.expected": return say("outside.class");
        case "cant.resolve": case "cant.resolve.location": case "cant.resolve.args": case "cant.resolve.location.args":
          return find(/symbol:\s+(variable|method|class)\s+([\p{L}\p{N}_$]+)/u, (kind, name) => {
            if (kind === "class" && m.imports?.length) return say("import", name, m.imports[0]);
            // "bee.mvoe" and "Strin.valueOf" are variables to javac
            meant(name, kind === "variable" && /^\p{Lu}/u.test(name) ? [...known("class"), ...known("variable")] : known(kind));
            return say("unknown." + kind, name);
          });
        case "doesnt.exist": return find(/^package ([\p{L}\p{N}_$]+) does not exist$/u, name => {
          // "Sytem.out": what stands before a dot and is not known could be a package
          if (/^\s*import\b/.test(line)) return null;
          const list = tokens(line), wrong = list.filter(t => t.text === name).at(-1), start = at - (m.column - 1);
          if (wrong) for (const s of similar(name, [...known("class"), ...known("variable")])) change(german ? `Meinst du ${s.name}?` : `Do you mean ${s.name}?`, start + wrong.start, start + wrong.end, s.name);
          return say(/^\p{Lu}/u.test(name) ? "unknown.class" : "unknown.variable", name);
        });
        case "non-static.cant.be.ref": return find(/^non-static (method|variable) ([\p{L}\p{N}_$]+)/u, (kind, name) => name === "this" ? say("static.this") : say("static", name + (kind === "method" ? "()" : "")));
        case "invalid.meth.decl.ret.type.req": {
          const name = wordAt(at)?.word, own = /([^/]+)\.java$/.exec(m.file)?.[1];
          if (!name) return null;
          if (!similar(name, [own], 1).length) return say("return.type", name);
          change(own, at, at + name.length, own);
          return say("constructor", name, own);
        }
        case "method.does.not.override.superclass": {
          const from = list.findIndex(t => t.start >= at && t.text === "(") - 1, name = list[from]?.text;
          if (!name) return null;
          for (const s of similar(name, names.method ?? [])) change(german ? `Meinst du ${s.name}?` : `Do you mean ${s.name}?`, list[from].start, list[from].end, s.name);
          return say("override", name);
        }
        case "operator.cant.be.applied.1": return find(/binary operator '(.+)'\s+first type:\s+(\S+)\s+second type:\s+(\S+)/, (operator, a, b) => say(simple(a) === "String" || simple(b) === "String" ? "operator.text" : "operator", operator, simple(a), simple(b)));
        case "prob.found.req":
          if (m.text.includes("unexpected return value")) return say("return.void");
          if (m.text.includes("missing return value")) return say("return.missing");
          return find(/possible lossy conversion from (\S+) to (\S+)/, (a, b) => say("lossy", a, b))
            ?? find(/incompatible types: (\S+) cannot be converted to (\S+)/, (a, b) => {
              a = simple(a);
              b = simple(b);
              if (b === "boolean" && /\b(?:if|while)\s*\(.*[^=!<>+\-*/%&|^]=[^=].*\)/.test(line)) {
                const assignment = /[^=!<>+\-*/%&|^](=)[^=]/.exec(line.slice(line.search(/\b(?:if|while)\s*\(/))), from = at - (m.column - 1) + line.search(/\b(?:if|while)\s*\(/) + assignment.index + 1;
                change("==", from, from + 1, "==");
                return say("assign.condition");
              }
              if (b === "boolean") return say("condition", a);
              return a === "String" && /^(int|double|float|long|short|byte)$/.test(b) ? say("convert.text", b) : say("convert", a, b);
            });
        case "cant.deref": return find(/^(\S+) cannot be dereferenced/, a => say("deref", a));
        case "report.access": return find(/^(\S+) has private access in (\S+)/, (a, b) => say("private", a, simple(b)));
        case "cant.assign.val.to.var": return find(/final variable ([\p{L}\p{N}_$]+)/u, a => say("final", a));
        case "already.defined": return find(/^\S+ ([\p{L}\p{N}_$]+(?:\(.*?\))?) is already defined/u, a => say("defined", simple(a)));
        case "var.might.not.have.been.initialized": return find(/^variable ([\p{L}\p{N}_$]+) might not/u, a => say("uninitialized", a));
        case "cant.apply.symbol": return find(/^(?:method|constructor) ([\p{L}\p{N}_$]+) in \S+ \S+ cannot be applied to given types;\s+required: (.+?)\s+found:\s+(.+?)\s+reason:/su, (a, b, c) => say("arguments", a, args(b), args(c)));
        case "cant.apply.symbols": return say("arguments.any");
        case "unclosed.char.lit": return say("unclosed.character");
        case "unclosed.str.lit": return say("unclosed.string");
        case "unclosed.comment": return say("unclosed.comment");
        case "illegal.char": return find(/illegal character: '(.+)'/, c => {
          const character = c.replace(/^\\u([0-9a-f]{4})$/i, (_, n) => String.fromCharCode(parseInt(n, 16)));
          return /[\u201c-\u201f\u2018-\u201b„»«]/.test(character) ? say("smart.quotes") : say("illegal.char", character);
        });
        case "break.outside.switch.loop": return say("break");
        case "else.without.if": return say("else");
        case "missing.ret.stmt": return say("return.end");
        case "unreachable.stmt": return say("unreachable");
        case "not.stmt": return say("not.statement");
        case "illegal.start.of.expr": return say(/^(?:(?:public|private|protected|static|final)\s+)*[\p{L}\p{N}_<>[\]]+\s+[\p{L}\p{N}_]+\s*\(/u.test(text.slice(at)) ? "method.in.method" : "expression");
        case "illegal.start.of.type": return say("statement.outside");
        case "class.public.should.be.in.file": return find(/^\S+ (\S+) is public, should be declared in a file named (\S+)/, (a, b) => say("file.name", a, b));
        case "does.not.override.abstract": return find(/^(\S+) is not abstract and does not override abstract method (\S+) in (\S+)/, (a, b, c) => say("abstract.missing", simple(a), simple(b), simple(c)));
        case "abstract.cant.be.instantiated": return find(/^(\S+) is abstract; cannot be/, a => say("abstract", simple(a)));
        case "unreported.exception.need.to.catch": return find(/^unreported exception (\S+);/, a => say("exception", simple(a)));
      }
      return null;
    };

    const isEcho = broken.has(m.file), said = m.error ? explain() : null;
    if (SYNTAX.has(m.code)) broken.add(m.file);
    return { ...m, key: said?.key ?? null, title: said?.title ?? m.text.split("\n")[0], about: said?.about ?? T[m.code] ?? null, fixes, isEcho };
  });
}

/** What was null: the browser names the method or field that was used, the line of source tells on what. */
function whatWasNull(message, line = "") {
  const member = /(?:reading|setting) '([\w$]+)'|property "([\w$]+)"|evaluating '[^']*\.([\w$]+)[^']*'/.exec(message)?.slice(1).find(Boolean)?.split("$").find(Boolean);
  if (!member) return null;
  const found = [...line.matchAll(new RegExp(`((?:[\\p{L}_][\\p{L}\\p{N}_]*(?:\\([^()]*\\)|\\[[^\\[\\]]*\\])?\\.)*[\\p{L}_][\\p{L}\\p{N}_]*(?:\\([^()]*\\)|\\[[^\\[\\]]*\\])?)\\s*\\.\\s*${member}\\b`, "gu"))];
  return found.length === 1 ? found[0][1].replace(/^this\./, "") : null;
}

/** A crash in the words of a beginner: { title, about, hint }, or null. `files`: the program's source. */
export function explainCrash(error, files, { german = false } = {}) {
  const T = german ? de : en, [, name, message = ""] = /^(?:[a-z_][\w$]*\.)*([A-Z][\w$]*)(?:: ([^]*))?$/.exec(error.message ?? "") ?? [];
  if (!name || error.missing) return null;
  const place = error.stack?.find(s => s.file in files), line = place && files[place.file].split("\n")[place.line - 1];
  let key = name, args = [];
  if (name === "NullPointerException") {
    const what = whatWasNull(message, line);
    if (!what && message && !/null|undefined/.test(message)) return null; // the program's own words
    const example = what && /^\w+$/.test(what) ? `${what} = new ${what[0].toUpperCase() + what.slice(1)}();` : "x = new Player();";
    key += what ? ".named" : ".unknown";
    args = [what?.endsWith(")") ? T["runtime.null.result"].replace("{0}", what) : what ?? "", example];
  } else if (/^(Array|String)?IndexOutOfBoundsException$/.test(name)) {
    const m = /[Ii]ndex:? (-?\d+).*?(?:length|[Ss]ize):? (\d+)/.exec(message);
    key = "index" + (!m ? ".unknown" : +m[2] ? ".bounds" : ".empty");
    if (m) args = [m[1], m[2], String(m[2] - 1)];
  } else if (name === "ArithmeticException" && !message.includes("/ by zero")) return null;
  else if (name === "StackOverflowError") {
    const top = error.stack?.[0]?.name, repeated = top && error.stack.slice(0, 20).filter(s => s.name === top).length >= 3;
    key += repeated ? ".named" : ".unknown";
    args = [top + "()"];
  } else if (name === "ClassCastException") {
    const m = /class ([\w.$]+) cannot be cast to class ([\w.$]+)/.exec(message);
    key += m ? ".named" : ".unknown";
    if (m) args = [m[1], m[2]].map(c => c.split(/[.$]/).at(-1));
  } else if (name === "NumberFormatException") args = [/For input string: "(.*)"/.exec(message)?.[1] ?? message];
  else if (name === "NegativeArraySizeException") args = [message];
  if (!T[`runtime.${key}.title`]) return null;
  const say = part => args.reduce((t, a, i) => t.replaceAll(`{${i}}`, a), T[`runtime.${key}.${part}`]);
  return { title: say("title"), about: say("text"), hint: say("hint") };
}
