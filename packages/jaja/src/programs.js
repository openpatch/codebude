// What a program consists of, found in its text: classes to start, tests, and the libraries it uses.

export const shortName = path => path.slice(path.lastIndexOf("/") + 1);

/** The text without comments; line numbers and positions stay. */
const bare = text => text.replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, m => m.replace(/[^\n]/g, " "));

const packageOf = text => /^\s*package\s+([\w.]+)\s*;/m.exec(text)?.[1];

const qualified = (pkg, name) => (pkg ? pkg + "." : "") + name;

/** Names of the classes with a main method. */
export function findMains(files) {
  return Object.entries(files).flatMap(([path, source]) => {
    const text = bare(source);
    return /\bvoid\s+main\s*\(/.test(text) ? [qualified(packageOf(text), shortName(path).replace(/\.java$/, ""))] : [];
  });
}

/** The arguments of an annotation, for a RegExp in a template. */
const ARGUMENTS = String.raw`\((?:"(?:[^"\\]|\\.)*"|[^)"])*\)`;
/** A name in Java, such as größer. */
const NAME = String.raw`[\p{L}\p{N}_$]+`;
const unquote = text => { try { return JSON.parse(text); } catch { return text.slice(1, -1); } };

/** Test classes with the names of their methods; `names`: what @DisplayName says. */
export function findTests(files) {
  return Object.entries(files).flatMap(([path, source]) => {
    const text = bare(source);
    if (!/@Test\b/.test(text)) return [];
    const pkg = packageOf(text), classes = [];
    let depth = 0;
    for (const m of text.matchAll(/[{}]|\bclass\s+([\p{L}\p{N}_$]+)/gu)) {
      if (m[0] === "{") depth++;
      else if (m[0] === "}") depth--;
      else if (depth === 0) classes.push({ name: m[1], at: m.index });
    }
    return classes.flatMap(({ name, at }, i) => {
      const body = text.slice(at, classes[i + 1]?.at);
      const methods = annotation => [...body.matchAll(new RegExp(
        `@${annotation}\\b(?:\\s*@\\w+(?:${ARGUMENTS})?)*\\s*(?:public\\s+|static\\s+|final\\s+)*void\\s+(${NAME})\\s*\\(`, "gu"))].map(m => m[1]);
      const tests = methods("Test");
      const names = Object.fromEntries(tests.map(t => [t, new RegExp(`@DisplayName\\(\\s*("(?:[^"\\\\]|\\\\.)*")\\s*\\)(?:\\s*@\\w+(?:${ARGUMENTS})?)*\\s*(?:public\\s+|static\\s+|final\\s+)*void\\s+${t}\\s*\\(`).exec(body)?.[1]]).filter(([, n]) => n).map(([t, n]) => [t, unquote(n)]));
      return tests.length === 0 ? [] : [{
        name: qualified(pkg, name), file: path, tests, names,
        beforeEach: methods("BeforeEach"), afterEach: methods("AfterEach"),
        beforeAll: methods("BeforeAll"), afterAll: methods("AfterAll"),
      }];
    });
  });
}

/** Whether the program mentions one of these packages. */
export function mentions(files, packages) {
  const pattern = new RegExp(`\\b(?:${packages.map(p => p.replaceAll(".", "\\s*\\.\\s*")).join("|")})\\s*\\.`);
  return Object.values(files).some(text => pattern.test(bare(text)));
}
